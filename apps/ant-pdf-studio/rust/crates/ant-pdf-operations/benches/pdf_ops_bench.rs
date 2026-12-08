use ant_core::EngineLimits;
use ant_pdf_operations::{
    extract_pages, inspect_pdf_security, merge_pdfs, optimize_pdf, rebuild_page_plan,
    sanitize_pdf_security, BlankPageSize, MergeOptions, OptimizeOptions, PagePlanItem,
};
use criterion::{criterion_group, criterion_main, BenchmarkId, Criterion, Throughput};
use lopdf::{Dictionary, Document, Object, Stream};

fn build_bench_pdf(page_count: usize, font_bytes: usize) -> Vec<u8> {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();

    let mut font_dict = Dictionary::new();
    font_dict.set("Type", Object::Name(b"Font".to_vec()));
    font_dict.set("Subtype", Object::Name(b"Type1".to_vec()));
    font_dict.set("BaseFont", Object::Name(b"Helvetica".to_vec()));

    if font_bytes > 0 {
        let payload: Vec<u8> = (0..font_bytes)
            .map(|i| ((i * 29 + 13) % 251) as u8)
            .collect();
        let mut sdict = Dictionary::new();
        sdict.set("Length", Object::Integer(payload.len() as i64));
        let ff_id = doc.add_object(Object::Stream(Stream::new(sdict, payload)));
        let mut fd = Dictionary::new();
        fd.set("Type", Object::Name(b"FontDescriptor".to_vec()));
        fd.set("FontName", Object::Name(b"BenchSans".to_vec()));
        fd.set("FontFile2", Object::Reference(ff_id));
        let fd_id = doc.add_object(Object::Dictionary(fd));
        font_dict.set("FontDescriptor", Object::Reference(fd_id));
    }

    let font_id = doc.add_object(Object::Dictionary(font_dict));
    let mut fonts = Dictionary::new();
    fonts.set("F1", Object::Reference(font_id));
    let mut resources = Dictionary::new();
    resources.set("Font", Object::Dictionary(fonts));
    let res_id = doc.add_object(Object::Dictionary(resources));

    let media_box = Object::Array(vec![
        Object::Real(0.0),
        Object::Real(0.0),
        Object::Real(595.28),
        Object::Real(841.89),
    ]);

    let mut kids = Vec::with_capacity(page_count);
    for p in 1..=page_count {
        let body = format!(
            "BT /F1 11 Tf 48 760 Td (Ant PDF Studio Benchmark Page {p} / {page_count} - Academic Manuscript Text) Tj ET\n"
        )
        .repeat(3)
        .into_bytes();
        let mut cdict = Dictionary::new();
        cdict.set("Length", Object::Integer(body.len() as i64));
        let cid = doc.add_object(Object::Stream(Stream::new(cdict, body)));

        let mut pdict = Dictionary::new();
        pdict.set("Type", Object::Name(b"Page".to_vec()));
        pdict.set("Parent", Object::Reference(pages_id));
        pdict.set("MediaBox", media_box.clone());
        pdict.set("Resources", Object::Reference(res_id));
        pdict.set("Contents", Object::Reference(cid));
        kids.push(Object::Reference(doc.add_object(Object::Dictionary(pdict))));
    }

    let mut pages_dict = Dictionary::new();
    pages_dict.set("Type", Object::Name(b"Pages".to_vec()));
    pages_dict.set("Kids", Object::Array(kids));
    pages_dict.set("Count", Object::Integer(page_count as i64));
    doc.objects.insert(pages_id, Object::Dictionary(pages_dict));

    let mut catalog = Dictionary::new();
    catalog.set("Type", Object::Name(b"Catalog".to_vec()));
    catalog.set("Pages", Object::Reference(pages_id));
    doc.objects.insert(catalog_id, Object::Dictionary(catalog));
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("bench pdf save");
    out
}

fn bench_pdf_operations(c: &mut Criterion) {
    let limits = EngineLimits::default();

    let pdf_10 = build_bench_pdf(10, 0);
    let pdf_100 = build_bench_pdf(100, 0);
    let pdf_500 = build_bench_pdf(500, 0);
    let pdf_1000 = build_bench_pdf(1000, 0);
    let pdf_font_50 = build_bench_pdf(50, 262_144);

    {
        let mut group = c.benchmark_group("extract_5_pages");
        group.sample_size(20);
        for (label, data, pages) in [
            ("10p", &pdf_10, vec![1, 2, 5, 8, 10]),
            ("100p", &pdf_100, vec![1, 25, 50, 75, 100]),
            ("500p", &pdf_500, vec![1, 100, 250, 400, 500]),
            ("1000p", &pdf_1000, vec![1, 250, 500, 750, 1000]),
        ] {
            group.throughput(Throughput::Bytes(data.len() as u64));
            group.bench_with_input(BenchmarkId::from_parameter(label), data, |b, bytes| {
                b.iter(|| extract_pages(bytes, &pages, &limits).expect("extract"));
            });
        }
        group.finish();
    }

    {
        let mut group = c.benchmark_group("merge_pdfs");
        group.sample_size(15);
        for (label, data) in [
            ("2x100p", &pdf_100),
            ("2x500p", &pdf_500),
            ("2x50p_256KB_font_dedup", &pdf_font_50),
        ] {
            group.throughput(Throughput::Bytes((data.len() * 2) as u64));
            group.bench_with_input(BenchmarkId::from_parameter(label), data, |b, bytes| {
                b.iter(|| {
                    merge_pdfs(
                        &[bytes.as_slice(), bytes.as_slice()],
                        MergeOptions::default(),
                        &limits,
                    )
                    .expect("merge")
                });
            });
        }
        group.finish();
    }

    {
        let mut group = c.benchmark_group("rebuild_page_plan");
        group.sample_size(15);
        let plan_500: Vec<PagePlanItem> = (1..=500)
            .rev()
            .map(|p| PagePlanItem {
                source_page: Some(p),
                rotate_delta: if p % 2 == 0 { 90 } else { 0 },
                blank_size: None,
            })
            .chain(std::iter::once(PagePlanItem {
                source_page: None,
                rotate_delta: 0,
                blank_size: Some(BlankPageSize::A4),
            }))
            .collect();
        group.throughput(Throughput::Bytes(pdf_500.len() as u64));
        group.bench_function("500p_reverse_rotate_blank", |b| {
            b.iter(|| rebuild_page_plan(&pdf_500, &plan_500, &limits).expect("rebuild"));
        });
        group.finish();
    }

    {
        let mut group = c.benchmark_group("optimize_pdf");
        group.sample_size(15);
        group.throughput(Throughput::Bytes(pdf_font_50.len() as u64));
        group.bench_function("50p_256KB_font_compress_objstm", |b| {
            b.iter(|| {
                optimize_pdf(&pdf_font_50, OptimizeOptions::default(), &limits).expect("opt")
            });
        });
        group.finish();
    }

    {
        let mut group = c.benchmark_group("security_inspector");
        group.sample_size(20);
        for (label, data) in [("100p", &pdf_100), ("500p", &pdf_500), ("1000p", &pdf_1000)] {
            group.throughput(Throughput::Bytes(data.len() as u64));
            group.bench_with_input(BenchmarkId::new("inspect", label), data, |b, bytes| {
                b.iter(|| inspect_pdf_security(bytes, &limits).expect("inspect"));
            });
            group.bench_with_input(BenchmarkId::new("sanitize", label), data, |b, bytes| {
                b.iter(|| sanitize_pdf_security(bytes, &limits).expect("sanitize"));
            });
        }
        group.finish();
    }
}

criterion_group!(benches, bench_pdf_operations);
criterion_main!(benches);
