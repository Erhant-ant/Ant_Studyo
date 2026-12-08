use std::io::Write;

use ant_archive::{audit_and_extract_zip, audit_zip_archive, ArchiveExtractFilter, ZipGuardLimits};
use criterion::{criterion_group, criterion_main, BenchmarkId, Criterion, Throughput};
use flate2::write::DeflateEncoder;
use flate2::Compression;

fn build_synthetic_ooxml_zip(entry_count: usize, entry_size_bytes: usize) -> Vec<u8> {
    let mut out = Vec::new();
    let mut cd = Vec::new();
    let base = "<a:p><a:r><a:t>İstanbul Üniversitesi akademik analiz raporu ve yapısal tablo hücresi 2026.</a:t></a:r></a:p>\n";

    for i in 0..entry_count {
        let name = format!("ppt/slides/slide{}.xml", i + 1);
        let mut raw = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\"?><p:sld>");
        while raw.len() < entry_size_bytes {
            raw.push_str(base);
        }
        raw.push_str("</p:sld>");
        let data = raw.as_bytes();

        let local_offset = out.len() as u32;
        let crc = crc32fast::hash(data);
        let mut enc = DeflateEncoder::new(Vec::new(), Compression::default());
        enc.write_all(data).expect("deflate");
        let comp = enc.finish().expect("finish");

        let name_b = name.as_bytes();
        let name_len = name_b.len() as u16;
        let comp_len = comp.len() as u32;
        let uncomp_len = data.len() as u32;

        out.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&8u16.to_le_bytes());
        out.extend_from_slice(&0u32.to_le_bytes());
        out.extend_from_slice(&crc.to_le_bytes());
        out.extend_from_slice(&comp_len.to_le_bytes());
        out.extend_from_slice(&uncomp_len.to_le_bytes());
        out.extend_from_slice(&name_len.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(name_b);
        out.extend_from_slice(&comp);

        cd.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        cd.extend_from_slice(&20u16.to_le_bytes());
        cd.extend_from_slice(&20u16.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&8u16.to_le_bytes());
        cd.extend_from_slice(&0u32.to_le_bytes());
        cd.extend_from_slice(&crc.to_le_bytes());
        cd.extend_from_slice(&comp_len.to_le_bytes());
        cd.extend_from_slice(&uncomp_len.to_le_bytes());
        cd.extend_from_slice(&name_len.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&0u32.to_le_bytes());
        cd.extend_from_slice(&local_offset.to_le_bytes());
        cd.extend_from_slice(name_b);
    }

    let cd_offset = out.len() as u32;
    let cd_size = cd.len() as u32;
    out.extend_from_slice(&cd);
    out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&(entry_count as u16).to_le_bytes());
    out.extend_from_slice(&(entry_count as u16).to_le_bytes());
    out.extend_from_slice(&cd_size.to_le_bytes());
    out.extend_from_slice(&cd_offset.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out
}

fn bench_archive_guard(c: &mut Criterion) {
    let limits = ZipGuardLimits::default();
    let filter_all = ArchiveExtractFilter::default();

    let small_zip = build_synthetic_ooxml_zip(20, 4_096); // ~80 KB uncompressed
    let medium_zip = build_synthetic_ooxml_zip(100, 16_384); // ~1.6 MB uncompressed
    let large_zip = build_synthetic_ooxml_zip(300, 32_768); // ~9.6 MB uncompressed

    let mut group = c.benchmark_group("ant_archive");
    group.sample_size(20);

    for (label, zip_bytes, approx_uncomp) in [
        ("20_entries_80KB", &small_zip, 20 * 4_096u64),
        ("100_entries_1.6MB", &medium_zip, 100 * 16_384u64),
        ("300_entries_9.6MB", &large_zip, 300 * 32_768u64),
    ] {
        group.throughput(Throughput::Bytes(approx_uncomp));
        group.bench_with_input(
            BenchmarkId::new("audit_verified", label),
            zip_bytes,
            |b, d| {
                b.iter(|| audit_zip_archive(d, &limits).expect("audit"));
            },
        );
        group.bench_with_input(
            BenchmarkId::new("audit_and_extract", label),
            zip_bytes,
            |b, d| {
                b.iter(|| audit_and_extract_zip(d, &filter_all, &limits).expect("extract"));
            },
        );
    }
    group.finish();
}

criterion_group!(benches, bench_archive_guard);
criterion_main!(benches);
