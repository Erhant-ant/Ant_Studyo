use ant_core::EngineLimits;
use ant_pdf_content::{
    analyze_content_stream, excise_text_operators, tokenize_content_stream, ExciseTarget,
};
use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion, Throughput};

fn build_synthetic_stream(lines: usize, use_tj_arrays: bool) -> Vec<u8> {
    let mut s = String::with_capacity(lines * 96);
    s.push_str("q 1 0 0 1 0 0 cm\n");
    s.push_str("0.2 w 48 40 m 548 40 l S\n");
    for i in 0..lines {
        let y = 780.0 - ((i % 45) as f64) * 16.0;
        let x = if i % 2 == 0 { 48.0 } else { 310.0 };
        if use_tj_arrays {
            s.push_str(&format!(
                "BT /F1 10.5 Tf 1 0 0 1 {:.1} {:.1} Tm [(Academic ) -20 (Line ) -15 ({}) -1800 (ColB)] TJ ET\n",
                x, y, i
            ));
        } else {
            s.push_str(&format!(
                "BT /F1 10.5 Tf {:.1} {:.1} Td (Academic research paragraph line {} — Istanbul 2026) Tj ET\n",
                x, y, i
            ));
        }
    }
    s.push_str("Q\n");
    s.into_bytes()
}

fn bench_pdf_content(c: &mut Criterion) {
    let limits = EngineLimits::default();
    let mut group = c.benchmark_group("pdf_content_stream");

    for &(label, lines, tj) in &[
        ("small_40lines_tj", 40usize, false),
        ("medium_400lines_tj", 400usize, false),
        ("complex_400lines_TJ_arrays", 400usize, true),
        ("large_4000lines_mixed", 4000usize, true),
    ] {
        let stream = build_synthetic_stream(lines, tj);
        group.throughput(Throughput::Bytes(stream.len() as u64));

        group.bench_with_input(BenchmarkId::new("tokenize", label), &stream, |b, data| {
            b.iter(|| tokenize_content_stream(black_box(data), &limits).unwrap())
        });

        group.bench_with_input(BenchmarkId::new("analyze", label), &stream, |b, data| {
            b.iter(|| analyze_content_stream(black_box(data), &limits).unwrap())
        });

        let targets = vec![
            ExciseTarget {
                block_id: "t1".into(),
                min_x: 42.0,
                max_x: 200.0,
                min_y: 775.0,
                max_y: 786.0,
            },
            ExciseTarget {
                block_id: "t2".into(),
                min_x: 304.0,
                max_x: 460.0,
                min_y: 615.0,
                max_y: 626.0,
            },
        ];

        group.bench_with_input(BenchmarkId::new("excise", label), &stream, |b, data| {
            b.iter(|| excise_text_operators(black_box(data), black_box(&targets), &limits).unwrap())
        });
    }

    group.finish();
}

criterion_group!(benches, bench_pdf_content);
criterion_main!(benches);
