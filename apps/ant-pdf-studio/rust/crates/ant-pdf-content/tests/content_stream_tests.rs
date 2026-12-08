use ant_core::{AntError, EngineLimits};
use ant_pdf_content::{
    analyze_content_stream, excise_text_operators, tokenize_content_stream, ExciseTarget,
    TextOperatorKind,
};
use proptest::prelude::*;

#[test]
fn preserves_adjacent_table_cells_and_vectors() {
    let stream = br#"q 1 0 0 1 0 0 cm
50 690 m 540 690 l S
BT /F1 12 Tf 72 700 Td (Left Cell) Tj 240 0 Td (Right Cell) Tj ET
BT /F1 10 Tf 1 0 0 1 72 660 Tm [(Bottom ) -20 (Line)] TJ ET
Q"#;

    let targets = vec![ExciseTarget {
        block_id: "left".into(),
        min_x: 66.0,
        max_x: 150.0,
        min_y: 695.0,
        max_y: 706.0,
    }];

    let res = excise_text_operators(stream, &targets, &EngineLimits::default()).unwrap();
    let out = String::from_utf8(res.rewritten).unwrap();

    assert_eq!(res.total_excised, 1);
    assert_eq!(res.target_outcomes[0].excised_count, 1);
    assert!(!out.contains("(Left Cell) Tj"));
    assert!(out.contains("50 690 m 540 690 l S"));
    assert!(out.contains("240 0 Td (Right Cell) Tj"));
    assert!(out.contains("[(Bottom ) -20 (Line)] TJ"));
}

#[test]
fn surgical_sub_tj_split_preserves_untouched_sibling_word_in_same_operator() {
    // Two distinct words inside ONE TJ array separated by kerning gap (-2500 thousandths = +30pt at 12pt)
    let stream = b"BT /F1 12 Tf 72 700 Td [(LeftWord) -8000 (RightWord)] TJ ET";

    // Target ONLY LeftWord (starts at x=72, width ~48pt -> ends ~120pt; RightWord starts ~216pt)
    let targets = vec![ExciseTarget {
        block_id: "left_only".into(),
        min_x: 68.0,
        max_x: 140.0,
        min_y: 695.0,
        max_y: 706.0,
    }];

    let res = excise_text_operators(stream, &targets, &EngineLimits::default()).unwrap();
    let out = String::from_utf8(res.rewritten).unwrap();

    assert_eq!(res.total_excised, 1);
    assert_eq!(res.partial_tj_splits, 1);
    assert!(!out.contains("(LeftWord)"));
    assert!(out.contains("(RightWord)"));
    assert!(out.contains("TJ"));
}

#[test]
fn chained_tj_operators_without_td_advance_text_matrix_accurately() {
    // Two consecutive Tj operators in one BT..ET without Td between them
    let stream = b"BT /F1 12 Tf 72 700 Td (FirstWord ) Tj (SecondWord) Tj ET";
    // Target ONLY SecondWord (starts around x = 72 + 10*6 = 132pt)
    let targets = vec![ExciseTarget {
        block_id: "second_only".into(),
        min_x: 125.0,
        max_x: 210.0,
        min_y: 695.0,
        max_y: 706.0,
    }];

    let res = excise_text_operators(stream, &targets, &EngineLimits::default()).unwrap();
    let out = String::from_utf8(res.rewritten).unwrap();

    assert_eq!(res.total_excised, 1);
    assert!(out.contains("(FirstWord ) Tj"));
    assert!(!out.contains("(SecondWord) Tj"));
}

#[test]
fn handles_rotated_text_and_complex_ctm_and_single_double_quote_operators() {
    // 90-degree rotated text matrix + scaled CTM + ' and " quote operators
    let stream = br#"q 2 0 0 2 10 20 cm
BT /F2 10 Tf 14 TL 0 1 -1 0 50 100 Tm (VerticalText) Tj ET
Q
BT /F1 12 Tf 16 TL 72 500 Td (Line1) Tj (Line2) ' 1.5 0.5 (Line3) " ET"#;

    let analysis = analyze_content_stream(stream, &EngineLimits::default()).unwrap();
    assert!(analysis.has_rotated_text);
    assert_eq!(analysis.text_operators.len(), 4);
    assert_eq!(analysis.text_operators[0].origin_x, 110.0); // 50*2 + 10
    assert_eq!(analysis.text_operators[0].origin_y, 220.0); // 100*2 + 20
    assert_eq!(
        analysis.text_operators[2].kind,
        TextOperatorKind::SingleQuote
    );
    assert_eq!(analysis.text_operators[2].origin_y, 484.0); // 500 - 16
    assert_eq!(
        analysis.text_operators[3].kind,
        TextOperatorKind::DoubleQuote
    );
    assert_eq!(analysis.text_operators[3].origin_y, 468.0); // 484 - 16

    // Excise Line2 (' operator) -> must emit T* so Line3 stays at y=468!
    let targets = vec![ExciseTarget {
        block_id: "line2".into(),
        min_x: 68.0,
        max_x: 150.0,
        min_y: 480.0,
        max_y: 488.0,
    }];
    let res = excise_text_operators(stream, &targets, &EngineLimits::default()).unwrap();
    let out = String::from_utf8(res.rewritten.clone()).unwrap();
    assert!(!out.contains("(Line2) '"));
    assert!(out.contains("T*"));
    assert!(out.contains("(Line3) \""));

    // Re-analyze rewritten stream: Line3 must STILL be at exact y=468!
    let re = analyze_content_stream(&res.rewritten, &EngineLimits::default()).unwrap();
    let line3 = re.text_operators.last().unwrap();
    assert!((line3.origin_y - 468.0).abs() < 0.01);
}

#[test]
fn detects_xobject_invocations_and_invisible_ocr_text_layer() {
    let stream = b"q 1 0 0 1 0 0 cm /Fm0 Do Q\nBT /F1 10 Tf 3 Tr 40 700 Td <004900730074> Tj ET";
    let analysis = analyze_content_stream(stream, &EngineLimits::default()).unwrap();

    assert_eq!(analysis.xobject_invocations.len(), 1);
    assert_eq!(analysis.xobject_invocations[0].resource_name, "/Fm0");
    assert!(analysis.has_invisible_text);
    assert_eq!(analysis.text_operators[0].render_mode, 3);
    assert_eq!(analysis.text_operators[0].glyph_count, 3); // 2-byte CID hex string
}

#[test]
fn handles_inline_images_without_misinterpreting_binary_payload() {
    let mut stream = Vec::new();
    stream.extend_from_slice(b"BI /W 2 /H 2 /BPC 8 /CS /G ID \x00\xffEI\x10\x20 EI ");
    stream.extend_from_slice(b"BT /F1 12 Tf 72 700 Td (AfterImage) Tj ET");

    let analysis = analyze_content_stream(&stream, &EngineLimits::default()).unwrap();
    assert_eq!(analysis.text_operators.len(), 1);
    assert!((analysis.text_operators[0].origin_x - 72.0).abs() < 0.01);
}

#[test]
fn enforces_strict_dos_limits_on_malformed_and_adversarial_streams() {
    let tiny_limits = EngineLimits {
        max_stream_bytes: 64,
        max_nesting_depth: 4,
        max_graphics_stack_depth: 3,
        max_tokens: 20,
        max_operators: 10,
        max_targets: 5,
        max_handles: 4,
        ..EngineLimits::default()
    };

    // 1. Oversized stream
    let huge = vec![b' '; 100];
    assert!(matches!(
        tokenize_content_stream(&huge, &tiny_limits),
        Err(AntError::InputTooLarge { .. })
    ));

    // 2. Deep parenthesis nesting bomb
    let deep_parens = b"((((((((((boom))))))))))";
    assert!(matches!(
        tokenize_content_stream(deep_parens, &tiny_limits),
        Err(AntError::NestingDepthExceeded { .. })
    ));

    // 3. Graphics state stack overflow
    let deep_q = b"q q q q q";
    assert!(matches!(
        analyze_content_stream(deep_q, &tiny_limits),
        Err(AntError::GraphicsStackOverflow { .. })
    ));

    // 4. Truncated strings, unbalanced Q, binary garbage never panic
    let broken = b"Q Q Q BT /F1 12 Tf (unterminated \\";
    let res = analyze_content_stream(broken, &EngineLimits::default());
    assert!(res.is_ok());
}

proptest! {
    #[test]
    fn fuzz_arbitrary_untrusted_bytes_never_panic(data in proptest::collection::vec(any::<u8>(), 0..2048)) {
        let limits = EngineLimits::default();
        let _ = tokenize_content_stream(&data, &limits);
        let _ = analyze_content_stream(&data, &limits);
        let targets = vec![ExciseTarget {
            block_id: "fuzz".into(),
            min_x: 0.0,
            max_x: 500.0,
            min_y: 0.0,
            max_y: 800.0,
        }];
        let _ = excise_text_operators(&data, &targets, &limits);
    }
}
