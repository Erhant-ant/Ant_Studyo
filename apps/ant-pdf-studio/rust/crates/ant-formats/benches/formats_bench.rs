use ant_archive::ZipGuardLimits;
use ant_formats::{
    build_udf_archive, inspect_docx_archive, parse_udf_archive, write_single_entry_zip,
};
use criterion::{criterion_group, criterion_main, BenchmarkId, Criterion, Throughput};
use std::hint::black_box;

fn build_large_tiptap_json(paragraphs: usize, table_rows: usize) -> String {
    let mut nodes: Vec<serde_json::Value> = Vec::with_capacity(paragraphs + 2);
    nodes.push(serde_json::json!({
        "type": "heading",
        "attrs": { "level": 1, "textAlign": "center" },
        "content": [{ "type": "text", "text": "İSTANBUL BÖLGE ADLİYE MAHKEMESİ BİLİRKİŞİ RAPORU" }]
    }));
    for i in 0..paragraphs {
        nodes.push(serde_json::json!({
            "type": "paragraph",
            "attrs": { "textAlign": "justify" },
            "content": [
                { "type": "text", "text": format!("Madde {}: ", i + 1), "marks": [{ "type": "bold" }] },
                {
                    "type": "text",
                    "text": "Türkçe karakter bütünlüğü (ç, ğ, ı, İ, ö, ş, ü), çevrim dışı belge doğruluğu ve akademik analiz sonuçları eksiksiz biçimde kayıt altına alınmıştır.",
                    "marks": [{ "type": "italic" }, { "type": "textStyle", "attrs": { "color": "#1e3a8a", "fontSize": "11pt" } }]
                }
            ]
        }));
    }
    let mut rows = Vec::with_capacity(table_rows);
    for r in 0..table_rows {
        rows.push(serde_json::json!({
            "type": "tableRow",
            "content": [
                { "type": "tableCell", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": format!("Kayıt {}", r + 1) }] }] },
                { "type": "tableCell", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "İstanbul Üniversitesi — Bilirkişi İncelemesi" }] }] },
                { "type": "tableCell", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "%99.8 Doğruluk" }] }] }
            ]
        }));
    }
    nodes.push(serde_json::json!({ "type": "table", "content": rows }));
    serde_json::json!({ "type": "doc", "content": nodes }).to_string()
}

fn build_synthetic_docx_zip(paragraphs: usize) -> Vec<u8> {
    let mut xml = String::with_capacity(paragraphs * 160 + 256);
    xml.push_str(
        r#"<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>"#,
    );
    for i in 0..paragraphs {
        xml.push_str(&format!(
            "<w:p><w:r><w:t>Paragraf {}: İstanbul akademik rapor metni ve Türkçe karakter doğrulama.</w:t></w:r></w:p>",
            i + 1
        ));
    }
    xml.push_str(
        "<w:ins w:id=\"1\"><w:p><w:r><w:t>Revizyon</w:t></w:r></w:p></w:ins></w:body></w:document>",
    );
    write_single_entry_zip("word/document.xml", xml.as_bytes()).expect("docx zip")
}

fn bench_udf_and_docx(c: &mut Criterion) {
    let mut group = c.benchmark_group("formats_codec");
    group.sample_size(20);
    let limits = ZipGuardLimits::default();

    for (label, paras, rows) in [
        ("small_40p_10r", 40, 10),
        ("medium_400p_80r", 400, 80),
        ("large_2000p_300r", 2000, 300),
    ] {
        let doc_json = build_large_tiptap_json(paras, rows);
        let udf_bytes = build_udf_archive(&doc_json, "").expect("build udf");

        group.throughput(Throughput::Bytes(doc_json.len() as u64));
        group.bench_with_input(BenchmarkId::new("udf_export", label), &doc_json, |b, j| {
            b.iter(|| build_udf_archive(black_box(j), "").unwrap());
        });

        group.throughput(Throughput::Bytes(udf_bytes.len() as u64));
        group.bench_with_input(
            BenchmarkId::new("udf_import", label),
            &udf_bytes,
            |b, bytes| {
                b.iter(|| parse_udf_archive(black_box(bytes), &limits).unwrap());
            },
        );
    }

    for (label, paras) in [
        ("small_100p", 100),
        ("medium_1000p", 1000),
        ("large_5000p", 5000),
    ] {
        let docx_bytes = build_synthetic_docx_zip(paras);
        group.throughput(Throughput::Bytes(docx_bytes.len() as u64));
        group.bench_with_input(
            BenchmarkId::new("docx_inspect", label),
            &docx_bytes,
            |b, bytes| {
                b.iter(|| inspect_docx_archive(black_box(bytes), &limits).unwrap());
            },
        );
    }

    group.finish();
}

criterion_group!(benches, bench_udf_and_docx);
criterion_main!(benches);
