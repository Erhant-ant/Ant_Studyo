use ant_archive::ZipGuardLimits;
use ant_formats::{
    build_udf_archive, inspect_docx_archive, parse_udf_archive, write_single_entry_zip,
    PageSetupConfig,
};
use proptest::prelude::*;

const TINY_PNG_BASE64: &str =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

fn sample_petition_json() -> &'static str {
    r##"{
      "type": "doc",
      "content": [
        {
          "type": "heading",
          "attrs": { "level": 1, "textAlign": "center" },
          "content": [{ "type": "text", "text": "İSTANBUL ASLİYE HUKUK MAHKEMESİ SAYIN HAKİMLİĞİNE" }]
        },
        {
          "type": "paragraph",
          "attrs": { "textAlign": "justify" },
          "content": [
            { "type": "text", "text": "Davacı: ", "marks": [{ "type": "bold" }] },
            {
              "type": "text",
              "text": "Şükrü Çağlar — Türkçe harfler ğüşiöçĞÜŞİÖÇ, emoji ⚖️ ve CDATA güvenliği ]]> testi.",
              "marks": [{ "type": "italic" }, { "type": "underline" }, { "type": "textStyle", "attrs": { "color": "#1d4ed8", "fontSize": "11pt" } }]
            }
          ]
        },
        {
          "type": "table",
          "content": [
            {
              "type": "tableRow",
              "content": [
                { "type": "tableHeader", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Delil No" }] }] },
                { "type": "tableHeader", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Açıklama" }] }] }
              ]
            },
            {
              "type": "tableRow",
              "content": [
                { "type": "tableCell", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "1" }] }] },
                { "type": "tableCell", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Bilirkişi Raporu — Öğünç" }] }] }
              ]
            }
          ]
        }
      ]
    }"##
}

#[test]
fn udf_export_and_import_round_trip_preserves_turkish_utf16_offsets_cdata_and_tables() {
    let custom_setup = PageSetupConfig {
        size: "A4".to_string(),
        orientation: "landscape".to_string(),
        margin_top_mm: 22.0,
        margin_bottom_mm: 18.0,
        margin_left_mm: 25.0,
        margin_right_mm: 20.0,
        line_spacing: 1.5,
    };
    let setup_json = serde_json::to_string(&custom_setup).expect("serialize setup");
    let udf_bytes = build_udf_archive(sample_petition_json(), &setup_json).expect("build udf");
    assert!(udf_bytes.len() > 200);

    let parsed = parse_udf_archive(&udf_bytes, &ZipGuardLimits::default()).expect("parse udf");
    assert_eq!(parsed.format_id, "1.8");
    assert!(!parsed.has_electronic_signature);
    assert!(parsed.warnings.is_empty());
    assert_eq!(parsed.page_setup.orientation, "landscape");
    assert_eq!(parsed.page_setup.margin_left_mm, 25.0);
    assert_eq!(parsed.page_setup.margin_top_mm, 22.0);
    assert!(parsed
        .plain_text
        .contains("İSTANBUL ASLİYE HUKUK MAHKEMESİ"));
    assert!(parsed.plain_text.contains("ğüşiöçĞÜŞİÖÇ"));
    assert!(parsed.plain_text.contains("⚖️"));
    assert!(parsed.plain_text.contains("]]>"));
    assert!(parsed.html.contains("<table>"));
    assert!(parsed.html.contains("Bilirkişi Raporu — Öğünç"));
    assert!(parsed.html.contains("<strong>"));
    assert!(parsed.html.contains("<em>"));
    assert!(parsed.html.contains("<u>"));
    assert!(parsed.html.contains("color: #1d4ed8"));
    assert!(parsed.html.contains("font-size: 11pt"));
    assert!(parsed.html.contains("text-align: center"));
    assert!(parsed.html.contains("text-align: justify"));
}

#[test]
fn udf_parser_handles_colspan_safe_images_and_escapes_script_payloads() {
    let line1 = "Mahkeme Kararı <script>alert(1)</script>";
    let line2 = "Tablo Başlığı";
    let payload = format!("{line1}\n{line2}\n");
    let len1 = line1.encode_utf16().count();
    let off2 = format!("{line1}\n").encode_utf16().count();
    let len2 = line2.encode_utf16().count();

    let xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<template format_id="1.8">
  <content><![CDATA[{payload}]]></content>
  <properties><pageFormat leftMargin="70.87" rightMargin="70.87" topMargin="56.69" bottomMargin="56.69" paperOrientation="1" /></properties>
  <elements resolver="hvl-default">
    <paragraph Alignment="1">
      <content startOffset="0" length="{len1}" bold="true" foreground="-16776961" />
      <image imageData="{TINY_PNG_BASE64}" />
      <image imageData="PHN2Zz48c2NyaXB0Pjwvc2NyaXB0Pjwvc3ZnPg==" />
    </paragraph>
    <table columnCount="2" columnSpans="240,240" border="borderCell">
      <row>
        <cell colspan="2">
          <paragraph Alignment="0"><content startOffset="{off2}" length="{len2}" /></paragraph>
        </cell>
      </row>
    </table>
  </elements>
</template>"#
    );

    let udf_bytes = write_single_entry_zip("content.xml", xml.as_bytes()).expect("zip");
    let parsed = parse_udf_archive(&udf_bytes, &ZipGuardLimits::default()).expect("parse");

    assert!(parsed.html.contains("colspan=\"2\""));
    assert!(parsed.html.contains("data:image/png;base64,"));
    // Untrusted non-PNG/JPEG/GIF base64 SVG payload must be dropped
    assert!(!parsed.html.contains("PHN2Zz4"));
    assert!(parsed.html.contains("Mahkeme Kararı"));
    assert!(!parsed.html.to_ascii_lowercase().contains("<script>"));
    assert!(parsed.html.contains("&lt;script&gt;"));
    assert!(parsed.html.contains("color: #0000ff"));
}

#[test]
fn docx_inspector_flags_track_changes_vml_and_rejects_missing_document_xml() {
    let doc_xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>İstanbul Raporu</w:t></w:r></w:p>
    <w:ins w:id="1" w:author="Tester"><w:p><w:r><w:t>Tracked</w:t></w:r></w:p></w:ins>
    <w:p><w:r><w:pict><v:shape id="s1"/></w:pict></w:r></w:p>
  </w:body>
</w:document>"#;

    let docx_bytes = write_single_entry_zip("word/document.xml", doc_xml.as_bytes()).expect("zip");
    let report =
        inspect_docx_archive(&docx_bytes, &ZipGuardLimits::default()).expect("inspect docx");
    assert!(report.has_track_changes);
    assert!(report.has_drawing_shapes);
    assert!(!report.has_vba_macros);
    assert_eq!(report.warnings.len(), 2);

    let invalid_zip =
        write_single_entry_zip("other.xml", b"<root/>").expect("zip without document.xml");
    let err = inspect_docx_archive(&invalid_zip, &ZipGuardLimits::default())
        .expect_err("missing document.xml must fail");
    assert!(err.to_string().contains("word/document.xml"));
}

#[test]
fn rejects_xxe_entities_and_malformed_xml_cleanly() {
    let xxe_xml = r#"<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe "boom">]><template><content>&xxe;</content></template>"#;
    let xxe_zip = write_single_entry_zip("content.xml", xxe_xml.as_bytes()).expect("zip");
    assert!(parse_udf_archive(&xxe_zip, &ZipGuardLimits::default()).is_err());

    let broken_xml = b"<template><content>unclosed";
    let broken_zip = write_single_entry_zip("content.xml", broken_xml).expect("zip");
    assert!(parse_udf_archive(&broken_zip, &ZipGuardLimits::default()).is_err());
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(128))]

    #[test]
    fn fuzz_untrusted_udf_and_docx_bytes_never_panic(data in proptest::collection::vec(any::<u8>(), 0..2048)) {
        let limits = ZipGuardLimits::default();
        let _ = parse_udf_archive(&data, &limits);
        let _ = inspect_docx_archive(&data, &limits);
    }
}
