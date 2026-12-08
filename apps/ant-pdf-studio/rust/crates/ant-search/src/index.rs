use std::collections::{BTreeMap, HashMap, HashSet};

use ant_core::{AntError, AntResult, EngineLimits};
use serde::{Deserialize, Serialize};

use crate::turkish::{
    count_and_snippet_matches, fold_case_nfc, fold_trigram_superset_nfc,
    is_one_to_one_turkish_fold, normalize_nfc, pack_trigram, MatchOptions,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexPageInput {
    pub page_number: u32,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexDocInput {
    pub id: String,
    pub format_id: String,
    pub title: String,
    pub file_name: String,
    #[serde(default)]
    pub author: String,
    pub pages: Vec<IndexPageInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SearchQueryOptions {
    pub query: String,
    #[serde(default)]
    pub file_type: Option<String>,
    #[serde(default)]
    pub author_filter: Option<String>,
    #[serde(default)]
    pub title_only: bool,
    #[serde(default)]
    pub case_sensitive: bool,
    #[serde(default)]
    pub whole_word: bool,
    #[serde(default = "default_true")]
    pub turkish_aware: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchSnippetOutput {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page_number: Option<u32>,
    pub snippet: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHitOutput {
    pub doc_id: String,
    pub match_count: usize,
    pub snippets: Vec<SearchSnippetOutput>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchIndexStats {
    pub document_count: usize,
    pub page_count: usize,
    pub unique_trigrams: usize,
    pub indexed_text_bytes: usize,
}

struct StoredPage {
    doc_slot: u32,
    page_number: u32,
    raw_nfc: String,
    tr_folded: String,
    is_1to1_tr: bool,
}

struct StoredDoc {
    id: String,
    format_id: String,
    title: String,
    file_name: String,
    title_and_filename_nfc: String,
    title_and_filename_tr: String,
    title_is_1to1_tr: bool,
    author_nfc: String,
    author_tr: String,
    first_page_preview: String,
    page_ids: Vec<u32>,
    total_bytes: usize,
}

/// Session-resident Turkish-aware inverted trigram full-text index.
///
/// Design invariants:
/// - Page-level `u32` posting lists keyed by 64-bit packed superset trigrams
/// - Zero false negatives across all 4 search modes (`turkishAware`, standard, `caseSensitive`, `wholeWord`)
/// - Exact verification via `memchr::memmem` + Unicode `\p{L}\p{N}_` boundaries (zero false positives)
/// - Explicit DoS memory and document count limits from `ant_core::EngineLimits`
#[derive(Default)]
pub struct SearchIndex {
    doc_id_to_slot: HashMap<String, u32>,
    docs: Vec<Option<StoredDoc>>,
    pages: Vec<Option<StoredPage>>,
    page_trigrams: HashMap<u64, Vec<u32>>,
    live_doc_count: usize,
    live_page_count: usize,
    indexed_text_bytes: usize,
    tombstone_docs: usize,
}

impl SearchIndex {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn stats(&self) -> SearchIndexStats {
        SearchIndexStats {
            document_count: self.live_doc_count,
            page_count: self.live_page_count,
            unique_trigrams: self.page_trigrams.len(),
            indexed_text_bytes: self.indexed_text_bytes,
        }
    }

    pub fn clear(&mut self) {
        self.doc_id_to_slot.clear();
        self.docs.clear();
        self.pages.clear();
        self.page_trigrams.clear();
        self.live_doc_count = 0;
        self.live_page_count = 0;
        self.indexed_text_bytes = 0;
        self.tombstone_docs = 0;
    }

    pub fn remove_document(&mut self, doc_id: &str) -> bool {
        let Some(slot) = self.doc_id_to_slot.remove(doc_id) else {
            return false;
        };
        if let Some(removed) = self.docs.get_mut(slot as usize).and_then(Option::take) {
            self.live_doc_count = self.live_doc_count.saturating_sub(1);
            self.indexed_text_bytes = self.indexed_text_bytes.saturating_sub(removed.total_bytes);
            self.tombstone_docs += 1;
            for pid in removed.page_ids {
                if let Some(p) = self.pages.get_mut(pid as usize).and_then(Option::take) {
                    self.live_page_count = self.live_page_count.saturating_sub(1);
                    let _ = p;
                }
            }
            if self.tombstone_docs > 64 && self.tombstone_docs * 3 > self.docs.len() {
                self.compact_trigrams();
            }
            true
        } else {
            false
        }
    }

    pub fn upsert_documents(
        &mut self,
        inputs: Vec<IndexDocInput>,
        limits: &EngineLimits,
    ) -> AntResult<SearchIndexStats> {
        for input in inputs {
            self.upsert_single(input, limits)?;
        }
        Ok(self.stats())
    }

    fn upsert_single(&mut self, input: IndexDocInput, limits: &EngineLimits) -> AntResult<()> {
        // Remove previous version of same doc_id cleanly before inserting.
        let _ = self.remove_document(&input.id);

        if self.live_doc_count >= limits.max_indexed_docs {
            return Err(AntError::InputTooLarge {
                actual_bytes: self.live_doc_count + 1,
                max_bytes: limits.max_indexed_docs,
            });
        }

        let estimated_bytes: usize = input.title.len()
            + input.file_name.len()
            + input.author.len()
            + input.pages.iter().map(|p| p.text.len()).sum::<usize>();
        if self.indexed_text_bytes.saturating_add(estimated_bytes) > limits.max_indexed_bytes {
            return Err(AntError::InputTooLarge {
                actual_bytes: self.indexed_text_bytes.saturating_add(estimated_bytes),
                max_bytes: limits.max_indexed_bytes,
            });
        }

        let doc_slot = self.docs.len() as u32;
        let title_and_filename_nfc = normalize_nfc(&format!("{} {}", input.title, input.file_name));
        let title_and_filename_tr = fold_case_nfc(&title_and_filename_nfc, true);
        let title_is_1to1_tr =
            is_one_to_one_turkish_fold(&title_and_filename_nfc, &title_and_filename_tr);
        let author_nfc = normalize_nfc(&input.author);
        let author_tr = fold_case_nfc(&author_nfc, true);

        let mut first_page_preview = String::new();
        let mut page_ids = Vec::with_capacity(input.pages.len());
        let mut doc_bytes = title_and_filename_nfc.len() + author_nfc.len();

        let mut seen_trigrams: HashSet<u64> = HashSet::new();

        for (idx, p) in input.pages.into_iter().enumerate() {
            let raw_nfc = normalize_nfc(&p.text);
            if idx == 0 {
                first_page_preview = raw_nfc.chars().take(140).collect();
            } else if first_page_preview.chars().count() < 140 && !raw_nfc.is_empty() {
                first_page_preview.push_str("\n\n");
                let remaining = 140usize.saturating_sub(first_page_preview.chars().count());
                first_page_preview.extend(raw_nfc.chars().take(remaining));
            }

            let tr_folded = fold_case_nfc(&raw_nfc, true);
            let is_1to1_tr = is_one_to_one_turkish_fold(&raw_nfc, &tr_folded);
            let byte_len = raw_nfc.len();
            doc_bytes = doc_bytes.saturating_add(byte_len);

            let page_id = self.pages.len() as u32;

            // Index superset trigrams for this page (deduplicated per page_id; ascending page_id
            // guarantees every posting list stays sorted without extra sorting!).
            let trigram_str = fold_trigram_superset_nfc(&raw_nfc);
            seen_trigrams.clear();
            let mut chars = trigram_str.chars();
            if let (Some(mut c0), Some(mut c1)) = (chars.next(), chars.next()) {
                for c2 in chars {
                    let key = pack_trigram(c0, c1, c2);
                    if seen_trigrams.insert(key) {
                        self.page_trigrams.entry(key).or_default().push(page_id);
                    }
                    c0 = c1;
                    c1 = c2;
                }
            }

            self.pages.push(Some(StoredPage {
                doc_slot,
                page_number: p.page_number,
                raw_nfc,
                tr_folded,
                is_1to1_tr,
            }));
            page_ids.push(page_id);
            self.live_page_count += 1;
        }

        self.doc_id_to_slot.insert(input.id.clone(), doc_slot);
        self.docs.push(Some(StoredDoc {
            id: input.id,
            format_id: input.format_id,
            title: input.title,
            file_name: input.file_name,
            title_and_filename_nfc,
            title_and_filename_tr,
            title_is_1to1_tr,
            author_nfc,
            author_tr,
            first_page_preview,
            page_ids,
            total_bytes: doc_bytes,
        }));
        self.live_doc_count += 1;
        self.indexed_text_bytes = self.indexed_text_bytes.saturating_add(doc_bytes);
        Ok(())
    }

    fn compact_trigrams(&mut self) {
        let pages = &self.pages;
        self.page_trigrams.retain(|_, list| {
            list.retain(|&pid| pages.get(pid as usize).is_some_and(Option::is_some));
            !list.is_empty()
        });
        self.tombstone_docs = 0;
    }

    /// Executes a full-text search across all indexed documents with 100% parity to
    /// `localFolderIndexer.ts::searchIndexedDocuments`.
    pub fn search(
        &self,
        opts: &SearchQueryOptions,
        limits: &EngineLimits,
    ) -> AntResult<Vec<SearchHitOutput>> {
        let trimmed_query = opts.query.trim();
        let query_nfc = normalize_nfc(trimmed_query);
        if query_nfc.chars().count() > limits.max_query_chars {
            return Err(AntError::InputTooLarge {
                actual_bytes: query_nfc.chars().count(),
                max_bytes: limits.max_query_chars,
            });
        }

        let file_type_filter = opts
            .file_type
            .as_deref()
            .filter(|ft| !ft.is_empty() && *ft != "all");

        let author_query = opts
            .author_filter
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| fold_case_nfc(&normalize_nfc(s), opts.turkish_aware));

        // 1. Empty query: return all metadata-matching docs with 140-char preview snippet.
        if query_nfc.is_empty() {
            let mut results = Vec::new();
            for doc in self.docs.iter().flatten() {
                if !self.matches_metadata(
                    doc,
                    file_type_filter,
                    author_query.as_deref(),
                    opts.turkish_aware,
                ) {
                    continue;
                }
                results.push(SearchHitOutput {
                    doc_id: doc.id.clone(),
                    match_count: 1,
                    snippets: vec![SearchSnippetOutput {
                        page_number: Some(1),
                        snippet: doc.first_page_preview.clone(),
                    }],
                });
            }
            return Ok(results);
        }

        let folded_query = if opts.case_sensitive {
            query_nfc.clone()
        } else {
            fold_case_nfc(&query_nfc, opts.turkish_aware)
        };
        let match_opts = MatchOptions {
            case_sensitive: opts.case_sensitive,
            whole_word: opts.whole_word,
            turkish_aware: opts.turkish_aware,
        };

        // 2. Title-only mode: fast scan over pre-folded doc titles (tiny strings).
        if opts.title_only {
            let mut results = Vec::new();
            for doc in self.docs.iter().flatten() {
                if !self.matches_metadata(
                    doc,
                    file_type_filter,
                    author_query.as_deref(),
                    opts.turkish_aware,
                ) {
                    continue;
                }
                let (cnt, _) = count_and_snippet_matches(
                    &doc.title_and_filename_nfc,
                    Some((&doc.title_and_filename_tr, doc.title_is_1to1_tr)),
                    &query_nfc,
                    &folded_query,
                    match_opts,
                    0,
                );
                if cnt > 0 {
                    let display_title = if doc.title.is_empty() {
                        doc.file_name.clone()
                    } else {
                        doc.title.clone()
                    };
                    results.push(SearchHitOutput {
                        doc_id: doc.id.clone(),
                        match_count: cnt,
                        snippets: vec![SearchSnippetOutput {
                            page_number: None,
                            snippet: display_title,
                        }],
                    });
                }
            }
            results.sort_by_key(|a| std::cmp::Reverse(a.match_count));
            return Ok(results);
        }

        // 3. Full-text page search: use inverted trigram posting intersection when query has >= 3 chars!
        let trigram_query = fold_trigram_superset_nfc(&query_nfc);
        let query_trigrams = extract_unique_trigrams(&trigram_query);

        let candidate_page_ids: Option<Vec<u32>> = if !query_trigrams.is_empty() {
            let mut lists: Vec<&[u32]> = Vec::with_capacity(query_trigrams.len());
            for tg in &query_trigrams {
                let Some(posting) = self.page_trigrams.get(tg) else {
                    // Instant zero-hit short-circuit!
                    return Ok(Vec::new());
                };
                lists.push(posting.as_slice());
            }
            lists.sort_unstable_by_key(|s| s.len());
            Some(intersect_sorted_postings(&lists))
        } else {
            None
        };

        // Group verified page hits by doc_slot (BTreeMap preserves deterministic document order on tie!).
        let mut hits_by_doc: BTreeMap<u32, (usize, Vec<SearchSnippetOutput>)> = BTreeMap::new();

        match candidate_page_ids {
            Some(cands) => {
                for pid in cands {
                    let Some(page) = self.pages.get(pid as usize).and_then(Option::as_ref) else {
                        continue;
                    };
                    let Some(doc) = self
                        .docs
                        .get(page.doc_slot as usize)
                        .and_then(Option::as_ref)
                    else {
                        continue;
                    };
                    if !self.matches_metadata(
                        doc,
                        file_type_filter,
                        author_query.as_deref(),
                        opts.turkish_aware,
                    ) {
                        continue;
                    }

                    let existing_snips = hits_by_doc
                        .get(&page.doc_slot)
                        .map(|(_, s)| s.len())
                        .unwrap_or(0);
                    let wanted_snips = 4usize.saturating_sub(existing_snips).min(2);

                    let (cnt, snips) = count_and_snippet_matches(
                        &page.raw_nfc,
                        Some((&page.tr_folded, page.is_1to1_tr)),
                        &query_nfc,
                        &folded_query,
                        match_opts,
                        wanted_snips,
                    );
                    if cnt > 0 {
                        let entry = hits_by_doc.entry(page.doc_slot).or_default();
                        entry.0 += cnt;
                        for s in snips {
                            if entry.1.len() < 4 {
                                entry.1.push(SearchSnippetOutput {
                                    page_number: Some(page.page_number),
                                    snippet: s,
                                });
                            }
                        }
                    }
                }
            }
            None => {
                // Short query (1–2 chars): SIMD scan directly over pre-folded pages in WASM memory.
                for (slot_idx, doc_opt) in self.docs.iter().enumerate() {
                    let Some(doc) = doc_opt else { continue };
                    if !self.matches_metadata(
                        doc,
                        file_type_filter,
                        author_query.as_deref(),
                        opts.turkish_aware,
                    ) {
                        continue;
                    }
                    let mut doc_count = 0usize;
                    let mut doc_snips: Vec<SearchSnippetOutput> = Vec::new();
                    for &pid in &doc.page_ids {
                        let Some(page) = self.pages.get(pid as usize).and_then(Option::as_ref)
                        else {
                            continue;
                        };
                        let wanted = 4usize.saturating_sub(doc_snips.len()).min(2);
                        let (cnt, snips) = count_and_snippet_matches(
                            &page.raw_nfc,
                            Some((&page.tr_folded, page.is_1to1_tr)),
                            &query_nfc,
                            &folded_query,
                            match_opts,
                            wanted,
                        );
                        if cnt > 0 {
                            doc_count += cnt;
                            for s in snips {
                                if doc_snips.len() < 4 {
                                    doc_snips.push(SearchSnippetOutput {
                                        page_number: Some(page.page_number),
                                        snippet: s,
                                    });
                                }
                            }
                        }
                    }
                    if doc_count > 0 {
                        hits_by_doc.insert(slot_idx as u32, (doc_count, doc_snips));
                    }
                }
            }
        }

        let mut results: Vec<SearchHitOutput> = hits_by_doc
            .into_iter()
            .filter_map(|(slot, (match_count, snippets))| {
                let doc = self.docs.get(slot as usize)?.as_ref()?;
                Some(SearchHitOutput {
                    doc_id: doc.id.clone(),
                    match_count,
                    snippets,
                })
            })
            .collect();

        // Stable sort descending by match_count (matches TS `results.sort((a, b) => b.matchCount - a.matchCount)`).
        results.sort_by_key(|a| std::cmp::Reverse(a.match_count));
        Ok(results)
    }

    fn matches_metadata(
        &self,
        doc: &StoredDoc,
        file_type_filter: Option<&str>,
        author_query: Option<&str>,
        turkish_aware: bool,
    ) -> bool {
        if let Some(ft) = file_type_filter {
            if doc.format_id != ft {
                return false;
            }
        }
        if let Some(aq) = author_query {
            if turkish_aware {
                if !doc.author_tr.contains(aq) {
                    return false;
                }
            } else {
                let std_author = fold_case_nfc(&doc.author_nfc, false);
                if !std_author.contains(aq) {
                    return false;
                }
            }
        }
        true
    }
}

fn extract_unique_trigrams(s: &str) -> Vec<u64> {
    let mut chars = s.chars();
    let (Some(mut c0), Some(mut c1)) = (chars.next(), chars.next()) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for c2 in chars {
        let key = pack_trigram(c0, c1, c2);
        if seen.insert(key) {
            out.push(key);
        }
        c0 = c1;
        c1 = c2;
    }
    out
}

/// Intersects sorted `u32` posting lists using shortest-first binary-search/two-pointer narrowing.
fn intersect_sorted_postings(lists: &[&[u32]]) -> Vec<u32> {
    if lists.is_empty() {
        return Vec::new();
    }
    let mut current: Vec<u32> = lists[0].to_vec();
    for &other in &lists[1..] {
        if current.is_empty() {
            break;
        }
        let mut next = Vec::with_capacity(current.len().min(other.len()));
        if other.len() > current.len() * 8 {
            // Galloping binary search when `other` is much larger than `current`.
            let mut lo = 0usize;
            for &val in &current {
                match other[lo..].binary_search(&val) {
                    Ok(idx) => {
                        next.push(val);
                        lo += idx + 1;
                    }
                    Err(idx) => {
                        lo += idx;
                    }
                }
                if lo >= other.len() {
                    break;
                }
            }
        } else {
            // Linear two-pointer merge when lists have similar sizes.
            let (mut i, mut j) = (0usize, 0usize);
            while i < current.len() && j < other.len() {
                match current[i].cmp(&other[j]) {
                    std::cmp::Ordering::Equal => {
                        next.push(current[i]);
                        i += 1;
                        j += 1;
                    }
                    std::cmp::Ordering::Less => i += 1,
                    std::cmp::Ordering::Greater => j += 1,
                }
            }
        }
        current = next;
    }
    current
}
