use ant_core::{AntError, EngineLimits};
use ant_search::{
    find_text_matches, fold_case, IndexDocInput, IndexPageInput, MatchOptions, SearchIndex,
    SearchQueryOptions,
};
use proptest::prelude::*;

#[test]
fn turkish_case_folding_and_matching_handles_dotted_and_dotless_i_strictly() {
    assert_eq!(fold_case("İSTANBUL", true), "istanbul");
    assert_eq!(fold_case("IŞIK", true), "ışık");
    assert_eq!(fold_case("ÇĞİÖŞÜ", true), "çğiöşü");

    // Decomposed NFD 'I' + combining dot above U+0307 must NFC-compose to 'İ' -> 'i'
    assert_eq!(fold_case("I\u{0307}STANBUL", true), "istanbul");

    let text = "İstanbul Üniversitesi ile Işık Üniversitesi ortak bir araştırma yürüttü.";
    assert_eq!(
        find_text_matches(text, "istanbul", MatchOptions::default()).len(),
        1
    );
    assert_eq!(
        find_text_matches(text, "İSTANBUL", MatchOptions::default()).len(),
        1
    );
    assert_eq!(
        find_text_matches(text, "ışık", MatchOptions::default()).len(),
        1
    );
    // Dotless 'I' in "Işık" must NOT match dotted 'i' in "isik" when turkish_aware = true
    assert_eq!(
        find_text_matches(text, "isik", MatchOptions::default()).len(),
        0
    );
}

#[test]
fn unicode_whole_word_boundaries_handle_turkish_letters() {
    let text = "Araştırma ve araştırmacılar yöntemleri inceledi.";
    let whole = find_text_matches(
        text,
        "araştırma",
        MatchOptions {
            whole_word: true,
            ..MatchOptions::default()
        },
    );
    let partial = find_text_matches(text, "araştırma", MatchOptions::default());
    assert_eq!(whole.len(), 1);
    assert_eq!(partial.len(), 2);
}

#[test]
fn inverted_trigram_index_matches_all_four_modes_filters_and_incremental_updates() {
    let limits = EngineLimits::default();
    let mut index = SearchIndex::new();

    index
        .upsert_documents(
            vec![
                IndexDocInput {
                    id: "doc_tr".to_string(),
                    format_id: "pdf".to_string(),
                    title: "İstanbul Akademik Raporu".to_string(),
                    file_name: "rapor.pdf".to_string(),
                    author: "Ayşe Yılmaz".to_string(),
                    pages: vec![
                        IndexPageInput {
                            page_number: 1,
                            text: "İstanbul Üniversitesi ve Işık Üniversitesi ortak nitel araştırma bulguları.".to_string(),
                        },
                        IndexPageInput {
                            page_number: 2,
                            text: "Bilirkişi raporu ve İSTANBUL değerlendirme sonuçları.".to_string(),
                        },
                    ],
                },
                IndexDocInput {
                    id: "doc_en".to_string(),
                    format_id: "markdown".to_string(),
                    title: "Research Notes".to_string(),
                    file_name: "notes.md".to_string(),
                    author: "John Smith".to_string(),
                    pages: vec![IndexPageInput {
                        page_number: 1,
                        text: "Empirical RESEARCH methodology with IŞIK reference.".to_string(),
                    }],
                },
            ],
            &limits,
        )
        .expect("upsert");

    // 1. Turkish-aware search
    let hits = index
        .search(
            &SearchQueryOptions {
                query: "istanbul".to_string(),
                turkish_aware: true,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("tr search");
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].doc_id, "doc_tr");
    assert_eq!(hits[0].match_count, 2);
    assert_eq!(hits[0].snippets.len(), 2);

    // 2. Non-Turkish search:
    //    - "Işık".to_lowercase() == "işık" -> matches doc_tr
    //    - "IŞIK".to_lowercase() == "işik" -> matches doc_en
    let non_tr_1 = index
        .search(
            &SearchQueryOptions {
                query: "işık".to_string(),
                turkish_aware: false,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("non-tr search 1");
    assert_eq!(non_tr_1.len(), 1);
    assert_eq!(non_tr_1[0].doc_id, "doc_tr");

    let non_tr_2 = index
        .search(
            &SearchQueryOptions {
                query: "işik".to_string(),
                turkish_aware: false,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("non-tr search 2");
    assert_eq!(non_tr_2.len(), 1);
    assert_eq!(non_tr_2[0].doc_id, "doc_en");

    // 3. Case-sensitive search
    let cs = index
        .search(
            &SearchQueryOptions {
                query: "RESEARCH".to_string(),
                case_sensitive: true,
                turkish_aware: true,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("cs search");
    assert_eq!(cs.len(), 1);
    assert_eq!(cs[0].doc_id, "doc_en");

    // 4. Author + file type filters
    let filtered = index
        .search(
            &SearchQueryOptions {
                query: "nitel".to_string(),
                author_filter: Some("yılmaz".to_string()),
                file_type: Some("pdf".to_string()),
                turkish_aware: true,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("filtered search");
    assert_eq!(filtered.len(), 1);
    assert_eq!(filtered[0].doc_id, "doc_tr");

    // 5. Short 2-char query fallback (bypasses trigram intersection cleanly)
    let short_q = index
        .search(
            &SearchQueryOptions {
                query: "ve".to_string(),
                whole_word: true,
                turkish_aware: true,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("short query");
    assert_eq!(short_q.len(), 1);
    assert_eq!(short_q[0].match_count, 2);

    // 6. Incremental remove & clear
    assert!(index.remove_document("doc_tr"));
    let after_remove = index
        .search(
            &SearchQueryOptions {
                query: "istanbul".to_string(),
                turkish_aware: true,
                ..SearchQueryOptions::default()
            },
            &limits,
        )
        .expect("after remove");
    assert!(after_remove.is_empty());
    assert_eq!(index.stats().document_count, 1);

    index.clear();
    assert_eq!(index.stats().document_count, 0);
    assert_eq!(index.stats().indexed_text_bytes, 0);
}

#[test]
fn enforces_strict_dos_limits_on_queries_and_index_size() {
    let tight = EngineLimits {
        max_indexed_bytes: 128,
        max_query_chars: 16,
        ..EngineLimits::default()
    };
    let mut index = SearchIndex::new();
    let too_big = vec![IndexDocInput {
        id: "big".to_string(),
        format_id: "txt".to_string(),
        title: "Big".to_string(),
        file_name: "big.txt".to_string(),
        author: String::new(),
        pages: vec![IndexPageInput {
            page_number: 1,
            text: "A".repeat(256),
        }],
    }];
    assert!(matches!(
        index.upsert_documents(too_big, &tight),
        Err(AntError::InputTooLarge { .. })
    ));

    let long_q = SearchQueryOptions {
        query: "x".repeat(64),
        ..SearchQueryOptions::default()
    };
    assert!(matches!(
        index.search(&long_q, &tight),
        Err(AntError::InputTooLarge { .. })
    ));
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(128))]

    #[test]
    fn fuzz_arbitrary_unicode_text_and_queries_never_panic(
        haystack in "\\PC{0,256}",
        query in "\\PC{0,32}",
        tr in any::<bool>(),
        cs in any::<bool>(),
        ww in any::<bool>(),
    ) {
        let _ = find_text_matches(
            &haystack,
            &query,
            MatchOptions {
                case_sensitive: cs,
                whole_word: ww,
                turkish_aware: tr,
            },
        );
    }
}
