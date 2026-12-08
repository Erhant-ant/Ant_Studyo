use ant_core::EngineLimits;
use ant_search::{IndexDocInput, IndexPageInput, SearchIndex, SearchQueryOptions};
use criterion::{criterion_group, criterion_main, BenchmarkId, Criterion, Throughput};

fn build_corpus(doc_count: usize, pages_per_doc: usize) -> (Vec<IndexDocInput>, usize) {
    let mut docs = Vec::with_capacity(doc_count);
    let mut total_bytes = 0usize;

    let filler = "Modern akademik araştırmalarda belge bütünlüğü, çevrim dışı güvenlik ve yapısal arşiv yönetimi kritik önem taşımaktadır. Empirical evaluation confirms modular architectures maintain strict privacy boundaries across large institutional archives. ";

    for d in 0..doc_count {
        let is_hit_doc = d % 25 == 0;
        let mut pages = Vec::with_capacity(pages_per_doc);
        for p in 1..=pages_per_doc {
            let mut text = filler.repeat(4);
            if is_hit_doc && p == pages_per_doc / 2 + 1 {
                text.push_str(" İstanbul Üniversitesi ile Işık Üniversitesi çevrim dışı araştırma bulguları ve Bilirkişi değerlendirmesi.");
            }
            total_bytes += text.len();
            pages.push(IndexPageInput {
                page_number: p as u32,
                text,
            });
        }
        docs.push(IndexDocInput {
            id: format!("doc_{d}"),
            format_id: if d % 5 == 0 {
                "docx".to_string()
            } else {
                "pdf".to_string()
            },
            title: format!("Akademik Çalışma #{d}"),
            file_name: format!("paper_{d}.pdf"),
            author: if d % 2 == 0 {
                "Ayşe Yılmaz".to_string()
            } else {
                "John Smith".to_string()
            },
            pages,
        });
    }
    (docs, total_bytes)
}

fn bench_search_index(c: &mut Criterion) {
    let limits = EngineLimits::default();

    for (label, docs_n, pages_n) in [
        ("500docs_1p", 500usize, 1usize),
        ("500docs_5p_2.5MB", 500, 5),
        ("2000docs_5p_10MB", 2000, 5),
    ] {
        let (corpus, total_bytes) = build_corpus(docs_n, pages_n);
        let mut index = SearchIndex::new();
        index
            .upsert_documents(corpus, &limits)
            .expect("build index");

        let q_tr = SearchQueryOptions {
            query: "istanbul".to_string(),
            turkish_aware: true,
            ..SearchQueryOptions::default()
        };
        let q_miss = SearchQueryOptions {
            query: "kuantumkriptografi".to_string(),
            turkish_aware: true,
            ..SearchQueryOptions::default()
        };
        let q_common = SearchQueryOptions {
            query: "araştırmalarda".to_string(),
            turkish_aware: true,
            whole_word: true,
            ..SearchQueryOptions::default()
        };

        let mut group = c.benchmark_group(format!("search_index_{label}"));
        group.sample_size(30);
        group.throughput(Throughput::Bytes(total_bytes as u64));

        group.bench_function(BenchmarkId::new("query", "turkish_hit_istanbul"), |b| {
            b.iter(|| index.search(&q_tr, &limits).expect("search"));
        });
        group.bench_function(BenchmarkId::new("query", "zero_hit_miss"), |b| {
            b.iter(|| index.search(&q_miss, &limits).expect("search"));
        });
        group.bench_function(BenchmarkId::new("query", "common_word_whole"), |b| {
            b.iter(|| index.search(&q_common, &limits).expect("search"));
        });
        group.finish();
    }
}

criterion_group!(benches, bench_search_index);
criterion_main!(benches);
