use ant_core::{AntError, EngineLimits};
use ant_pdf_operations::{
    extract_pages, inspect_pdf_security, merge_pdfs, optimize_pdf, rebuild_page_plan,
    sanitize_pdf_security, BlankPageSize, MergeOptions, OptimizeOptions, PagePlanItem,
};
use lopdf::{Dictionary, Document, Object, SaveOptions, Stream, StringFormat};
use proptest::prelude::*;

/// Builds a valid multi-page synthetic PDF with optional shared embedded font payload
/// and optional inherited `/MediaBox` & `/Resources` on the `/Pages` root.
fn make_synthetic_pdf(
    page_count: usize,
    inherit_attrs: bool,
    shared_font_payload_bytes: usize,
    add_orphan_blob_bytes: usize,
) -> Vec<u8> {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();

    let mut font_dict = Dictionary::new();
    font_dict.set("Type", Object::Name(b"Font".to_vec()));
    font_dict.set("Subtype", Object::Name(b"Type1".to_vec()));
    font_dict.set("BaseFont", Object::Name(b"Helvetica".to_vec()));

    if shared_font_payload_bytes > 0 {
        // Synthetic repetitive font stream payload (simulates embedded Noto Sans TTF)
        let mut payload = Vec::with_capacity(shared_font_payload_bytes);
        for i in 0..shared_font_payload_bytes {
            payload.push(((i * 31 + 17) % 251) as u8);
        }
        let mut stream_dict = Dictionary::new();
        stream_dict.set("Length", Object::Integer(payload.len() as i64));
        stream_dict.set("Length1", Object::Integer(payload.len() as i64));
        let font_file_id = doc.add_object(Object::Stream(Stream::new(stream_dict, payload)));

        let mut fd = Dictionary::new();
        fd.set("Type", Object::Name(b"FontDescriptor".to_vec()));
        fd.set("FontName", Object::Name(b"AntSyntheticSans".to_vec()));
        fd.set("FontFile2", Object::Reference(font_file_id));
        let fd_id = doc.add_object(Object::Dictionary(fd));
        font_dict.set("FontDescriptor", Object::Reference(fd_id));
    }

    let font_id = doc.add_object(Object::Dictionary(font_dict));
    let mut fonts_sub = Dictionary::new();
    fonts_sub.set("F1", Object::Reference(font_id));
    let mut resources = Dictionary::new();
    resources.set("Font", Object::Dictionary(fonts_sub));
    let resources_id = doc.add_object(Object::Dictionary(resources));

    let media_box = Object::Array(vec![
        Object::Real(0.0),
        Object::Real(0.0),
        Object::Real(595.28),
        Object::Real(841.89),
    ]);

    let mut kids = Vec::with_capacity(page_count);
    for p in 1..=page_count {
        let text = format!(
            "BT /F1 12 Tf 48 760 Td (Page {p} of {page_count} - Ant PDF Studio Benchmark Payload Line Repeated For Compression Testing 0123456789) Tj ET\n"
        );
        let content_bytes = text.repeat(4).into_bytes();
        let mut cdict = Dictionary::new();
        cdict.set("Length", Object::Integer(content_bytes.len() as i64));
        let content_id = doc.add_object(Object::Stream(Stream::new(cdict, content_bytes)));

        let mut page_dict = Dictionary::new();
        page_dict.set("Type", Object::Name(b"Page".to_vec()));
        page_dict.set("Parent", Object::Reference(pages_id));
        page_dict.set("Contents", Object::Reference(content_id));
        if !inherit_attrs {
            page_dict.set("MediaBox", media_box.clone());
            page_dict.set("Resources", Object::Reference(resources_id));
        }
        let page_id = doc.add_object(Object::Dictionary(page_dict));
        kids.push(Object::Reference(page_id));
    }

    if add_orphan_blob_bytes > 0 {
        let orphan_data = vec![b'Z'; add_orphan_blob_bytes];
        let mut odict = Dictionary::new();
        odict.set("Length", Object::Integer(orphan_data.len() as i64));
        doc.add_object(Object::Stream(Stream::new(odict, orphan_data)));
    }

    let mut pages_dict = Dictionary::new();
    pages_dict.set("Type", Object::Name(b"Pages".to_vec()));
    pages_dict.set("Kids", Object::Array(kids));
    pages_dict.set("Count", Object::Integer(page_count as i64));
    if inherit_attrs {
        pages_dict.set("MediaBox", media_box);
        pages_dict.set("Resources", Object::Reference(resources_id));
        pages_dict.set("Rotate", Object::Integer(90));
    }
    doc.objects.insert(pages_id, Object::Dictionary(pages_dict));

    let mut catalog = Dictionary::new();
    catalog.set("Type", Object::Name(b"Catalog".to_vec()));
    catalog.set("Pages", Object::Reference(pages_id));
    doc.objects.insert(catalog_id, Object::Dictionary(catalog));
    doc.trailer.set("Root", Object::Reference(catalog_id));

    let mut out = Vec::new();
    doc.save_to(&mut out).expect("synthetic pdf save");
    out
}

#[test]
fn merge_deduplicates_identical_embedded_fonts_and_preserves_page_count() {
    let pdf_a = make_synthetic_pdf(3, false, 65_536, 0);
    let pdf_b = make_synthetic_pdf(3, false, 65_536, 0);

    let without_dedup = merge_pdfs(
        &[pdf_a.as_slice(), pdf_b.as_slice()],
        MergeOptions {
            deduplicate_resources: false,
            compress_streams: false,
            use_object_streams: false,
        },
        &EngineLimits::default(),
    )
    .expect("merge without dedup");

    let with_dedup = merge_pdfs(
        &[pdf_a.as_slice(), pdf_b.as_slice()],
        MergeOptions {
            deduplicate_resources: true,
            compress_streams: true,
            use_object_streams: false,
        },
        &EngineLimits::default(),
    )
    .expect("merge with dedup");

    assert_eq!(with_dedup.page_count, 6);
    assert!(
        with_dedup.deduplicated_objects >= 2,
        "expected font stream + descriptor/font deduplication, got {}",
        with_dedup.deduplicated_objects
    );
    assert!(
        with_dedup.output_bytes + 60_000 < without_dedup.output_bytes,
        "expected >=60 KB reduction from font deduplication: dedup={} vs raw={}",
        with_dedup.output_bytes,
        without_dedup.output_bytes
    );

    let reloaded = Document::load_mem(&with_dedup.bytes).expect("merged pdf must reload cleanly");
    assert_eq!(reloaded.get_pages().len(), 6);
}

#[test]
fn extract_pages_preserves_inherited_attributes_and_drops_unused_pages() {
    let pdf = make_synthetic_pdf(50, true, 0, 16_384);
    let extracted =
        extract_pages(&pdf, &[50, 1, 25], &EngineLimits::default()).expect("extract 3 pages");

    assert_eq!(extracted.page_count, 3);
    assert!(
        extracted.output_bytes < pdf.len() / 2,
        "extracted 3p PDF ({}) should be far smaller than 50p+orphan PDF ({})",
        extracted.output_bytes,
        pdf.len()
    );

    let reloaded = Document::load_mem(&extracted.bytes).expect("reloaded extracted pdf");
    let pages = reloaded.get_pages();
    assert_eq!(pages.len(), 3);

    // Every extracted page must have inherited MediaBox, Resources, and Rotate=90 materialized.
    for page_id in pages.values() {
        let dict = reloaded.get_dictionary(*page_id).expect("page dict");
        assert!(
            dict.get(b"MediaBox").is_ok(),
            "MediaBox must be materialized"
        );
        assert!(
            dict.get(b"Resources").is_ok(),
            "Resources must be materialized"
        );
        assert_eq!(
            dict.get(b"Rotate").and_then(Object::as_i64).unwrap_or(0),
            90
        );
    }
}

#[test]
fn rebuild_page_plan_supports_duplicate_independent_rotations_and_blank_sizes() {
    let pdf = make_synthetic_pdf(3, false, 0, 0);
    let plan = vec![
        PagePlanItem {
            source_page: Some(3),
            rotate_delta: 90,
            blank_size: None,
        },
        PagePlanItem {
            source_page: None,
            rotate_delta: 0,
            blank_size: Some(BlankPageSize::A5),
        },
        PagePlanItem {
            source_page: Some(1),
            rotate_delta: 180,
            blank_size: None,
        },
        PagePlanItem {
            source_page: Some(1),
            rotate_delta: 270,
            blank_size: None,
        },
        PagePlanItem {
            source_page: None,
            rotate_delta: 0,
            blank_size: Some(BlankPageSize::Letter),
        },
    ];

    let rebuilt = rebuild_page_plan(&pdf, &plan, &EngineLimits::default()).expect("rebuild");
    assert_eq!(rebuilt.page_count, 5);

    let doc = Document::load_mem(&rebuilt.bytes).expect("reload rebuilt");
    let pages = doc.get_pages();
    assert_eq!(pages.len(), 5);

    let p1 = doc.get_dictionary(pages[&1]).expect("p1");
    let p2 = doc.get_dictionary(pages[&2]).expect("p2");
    let p3 = doc.get_dictionary(pages[&3]).expect("p3");
    let p4 = doc.get_dictionary(pages[&4]).expect("p4");
    let p5 = doc.get_dictionary(pages[&5]).expect("p5");

    assert_eq!(p1.get(b"Rotate").and_then(Object::as_i64).unwrap_or(0), 90);
    assert_eq!(p3.get(b"Rotate").and_then(Object::as_i64).unwrap_or(0), 180);
    assert_eq!(p4.get(b"Rotate").and_then(Object::as_i64).unwrap_or(0), 270);

    // Duplicated source page 1 must have isolated `/Contents` stream IDs (zero aliasing!).
    let c3 = p3.get(b"Contents").and_then(Object::as_reference).ok();
    let c4 = p4.get(b"Contents").and_then(Object::as_reference).ok();
    assert!(c3.is_some() && c4.is_some() && c3 != c4);

    // Blank A5 & Letter MediaBox dimensions check
    let mb2 = p2
        .get(b"MediaBox")
        .and_then(Object::as_array)
        .expect("A5 mediabox");
    assert!((mb2[2].as_float().unwrap() - 419.53).abs() < 0.1);
    let mb5 = p5
        .get(b"MediaBox")
        .and_then(Object::as_array)
        .expect("Letter mediabox");
    assert!((mb5[2].as_float().unwrap() - 612.0).abs() < 0.1);
}

#[test]
fn optimize_pdf_compresses_streams_and_prunes_orphans() {
    let pdf = make_synthetic_pdf(10, false, 0, 32_768);
    let opt =
        optimize_pdf(&pdf, OptimizeOptions::default(), &EngineLimits::default()).expect("optimize");

    assert_eq!(opt.page_count, 10);
    assert!(opt.compressed_streams >= 10);
    assert!(opt.removed_orphans >= 1);
    assert!(
        opt.output_bytes < pdf.len() / 2,
        "optimized ({}) must be much smaller than unoptimized ({})",
        opt.output_bytes,
        pdf.len()
    );

    let reloaded = Document::load_mem(&opt.bytes).expect("reload optimized pdf");
    assert_eq!(reloaded.get_pages().len(), 10);
}

#[test]
fn rejects_encrypted_pdf_and_dos_limits_cleanly() {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();
    let encrypt_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Filter", Object::Name(b"Standard".to_vec())),
        ("V", Object::Integer(2)),
        ("R", Object::Integer(3)),
    ])));
    doc.objects.insert(
        pages_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Pages".to_vec())),
            ("Kids", Object::Array(vec![])),
            ("Count", Object::Integer(0)),
        ])),
    );
    doc.objects.insert(
        catalog_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Catalog".to_vec())),
            ("Pages", Object::Reference(pages_id)),
        ])),
    );
    doc.trailer.set("Root", Object::Reference(catalog_id));
    doc.trailer.set("Encrypt", Object::Reference(encrypt_id));
    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).expect("save fake encrypted");

    let err = extract_pages(&bytes, &[1], &EngineLimits::default()).unwrap_err();
    assert!(
        matches!(err, AntError::EncryptedPdf),
        "expected EncryptedPdf, got {err:?}"
    );

    // Out-of-range page selection rejected cleanly
    let valid = make_synthetic_pdf(2, false, 0, 0);
    let sel_err = extract_pages(&valid, &[99], &EngineLimits::default()).unwrap_err();
    assert!(matches!(sel_err, AntError::InvalidPageSelection { .. }));

    // Size limit rejected cleanly
    let tight = EngineLimits {
        max_pdf_bytes: 128,
        ..EngineLimits::default()
    };
    let size_err = optimize_pdf(&valid, OptimizeOptions::default(), &tight).unwrap_err();
    assert!(matches!(size_err, AntError::InputTooLarge { .. }));
}

#[test]
fn rejects_cyclic_page_tree_without_stack_overflow() {
    let mut doc = Document::with_version("1.5");
    let pages_a = doc.new_object_id();
    let pages_b = doc.new_object_id();
    let catalog = doc.new_object_id();

    doc.objects.insert(
        pages_a,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Pages".to_vec())),
            ("Kids", Object::Array(vec![Object::Reference(pages_b)])),
            ("Count", Object::Integer(1)),
        ])),
    );
    doc.objects.insert(
        pages_b,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Pages".to_vec())),
            ("Parent", Object::Reference(pages_a)),
            ("Kids", Object::Array(vec![Object::Reference(pages_a)])),
            ("Count", Object::Integer(1)),
        ])),
    );
    doc.objects.insert(
        catalog,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Catalog".to_vec())),
            ("Pages", Object::Reference(pages_a)),
        ])),
    );
    doc.trailer.set("Root", Object::Reference(catalog));

    let mut bytes = Vec::new();
    doc.save_to(&mut bytes).expect("save cyclic pdf");

    let err = extract_pages(&bytes, &[1], &EngineLimits::default()).unwrap_err();
    assert!(
        matches!(
            err,
            AntError::CyclicReferenceDetected | AntError::NestingDepthExceeded { .. }
        ),
        "expected cycle/depth error, got {err:?}"
    );
}

#[test]
fn detects_compressed_objstm_javascript_launch_and_deeply_sanitizes_page_actions() {
    // Build a PDF 1.5 with JavaScript + /Launch + /URI + page-level /AA + /Info metadata
    // saved inside Flate-compressed Object Streams (/ObjStm) where raw-byte regexes are BLIND!
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let catalog_id = doc.new_object_id();

    let js_action_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Action".to_vec())),
        ("S", Object::Name(b"JavaScript".to_vec())),
        (
            "JS",
            Object::String(
                b"app.alert('hidden in ObjStm')".to_vec(),
                StringFormat::Literal,
            ),
        ),
    ])));
    let launch_action_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Action".to_vec())),
        ("S", Object::Name(b"Launch".to_vec())),
        (
            "F",
            Object::String(b"cmd.exe".to_vec(), StringFormat::Literal),
        ),
    ])));
    let uri_action_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Action".to_vec())),
        ("S", Object::Name(b"URI".to_vec())),
        (
            "URI",
            Object::String(
                b"https://phishing.example.org/hidden".to_vec(),
                StringFormat::Literal,
            ),
        ),
    ])));
    let annot_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Annot".to_vec())),
        ("Subtype", Object::Name(b"Link".to_vec())),
        ("A", Object::Reference(launch_action_id)),
    ])));
    let uri_annot_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Annot".to_vec())),
        ("Subtype", Object::Name(b"Link".to_vec())),
        ("A", Object::Reference(uri_action_id)),
    ])));

    let page_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        ("Type", Object::Name(b"Page".to_vec())),
        ("Parent", Object::Reference(pages_id)),
        (
            "MediaBox",
            Object::Array(vec![
                Object::Real(0.0),
                Object::Real(0.0),
                Object::Real(595.28),
                Object::Real(841.89),
            ]),
        ),
        (
            "AA",
            Object::Dictionary(Dictionary::from_iter(vec![(
                "O",
                Object::Reference(js_action_id),
            )])),
        ),
        (
            "Annots",
            Object::Array(vec![
                Object::Reference(annot_id),
                Object::Reference(uri_annot_id),
            ]),
        ),
    ])));

    doc.objects.insert(
        pages_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Pages".to_vec())),
            ("Kids", Object::Array(vec![Object::Reference(page_id)])),
            ("Count", Object::Integer(1)),
        ])),
    );

    let xmp = b"<x:xmpmeta>Secret Producer</x:xmpmeta>".to_vec();
    let xmp_id = doc.add_object(Object::Stream(Stream::new(
        Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Metadata".to_vec())),
            ("Length", Object::Integer(xmp.len() as i64)),
        ]),
        xmp,
    )));

    doc.objects.insert(
        catalog_id,
        Object::Dictionary(Dictionary::from_iter(vec![
            ("Type", Object::Name(b"Catalog".to_vec())),
            ("Pages", Object::Reference(pages_id)),
            ("OpenAction", Object::Reference(js_action_id)),
            ("Metadata", Object::Reference(xmp_id)),
        ])),
    );

    let info_id = doc.add_object(Object::Dictionary(Dictionary::from_iter(vec![
        (
            "Author",
            Object::String(b"Secret Author".to_vec(), StringFormat::Literal),
        ),
        (
            "Title",
            Object::String(b"Confidential".to_vec(), StringFormat::Literal),
        ),
    ])));
    doc.trailer.set("Root", Object::Reference(catalog_id));
    doc.trailer.set("Info", Object::Reference(info_id));

    let mut objstm_bytes = Vec::new();
    let opts = SaveOptions::builder()
        .use_object_streams(true)
        .use_xref_streams(true)
        .compression_level(6)
        .build();
    doc.save_with_options(&mut objstm_bytes, opts)
        .expect("save objstm pdf");

    // Verify raw bytes do NOT contain cleartext `/JavaScript` (it is compressed inside /ObjStm!)
    assert!(
        !objstm_bytes.windows(11).any(|w| w == b"/JavaScript"),
        "expected /JavaScript to be compressed inside /ObjStm"
    );

    // Structural inspector MUST still catch JS, /OpenAction, /Launch, /AA, hidden URI & Info!
    let report = inspect_pdf_security(&objstm_bytes, &EngineLimits::default()).expect("inspect");
    assert_eq!(report.page_count, 1);
    assert!(report.has_embedded_javascript);
    assert!(report
        .javascript_evidence
        .iter()
        .any(|e| e == "/JavaScript"));
    assert!(report
        .javascript_evidence
        .iter()
        .any(|e| e == "/OpenAction"));
    assert!(report.suspicious_actions.iter().any(|a| a == "/Launch"));
    assert!(report.suspicious_actions.iter().any(|a| a == "/AA"));
    assert!(report.has_xmp_metadata);
    assert!(report
        .external_links
        .iter()
        .any(|u| u == "https://phishing.example.org/hidden"));
    assert_eq!(
        report.metadata_fields.get("Author").map(String::as_str),
        Some("Secret Author")
    );

    // Deep structural sanitizer MUST eliminate JS, /Launch, /AA, Info, XMP Metadata & prune orphans!
    let sanitized =
        sanitize_pdf_security(&objstm_bytes, &EngineLimits::default()).expect("sanitize");
    assert_eq!(sanitized.page_count, 1);
    assert!(sanitized.removed_orphans >= 2);

    let after =
        inspect_pdf_security(&sanitized.bytes, &EngineLimits::default()).expect("re-inspect");
    assert!(!after.has_embedded_javascript);
    assert!(after.suspicious_actions.is_empty());
    assert!(!after.has_xmp_metadata);
    assert!(after.metadata_fields.is_empty());
    // Benign URI link annotation stays intact while /Launch was stripped
    assert!(after
        .external_links
        .iter()
        .any(|u| u == "https://phishing.example.org/hidden"));
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(128))]

    #[test]
    fn fuzz_untrusted_bytes_never_panic(data in proptest::collection::vec(any::<u8>(), 0..4096)) {
        let limits = EngineLimits::default();
        let _ = extract_pages(&data, &[1], &limits);
        let _ = optimize_pdf(&data, OptimizeOptions::default(), &limits);
        let _ = merge_pdfs(&[data.as_slice()], MergeOptions::default(), &limits);
        let _ = inspect_pdf_security(&data, &limits);
        let _ = sanitize_pdf_security(&data, &limits);
    }
}
