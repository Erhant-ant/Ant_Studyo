use std::io::Write;

use ant_archive::{
    audit_and_extract_zip, audit_zip_archive, is_safe_archive_entry_path, ArchiveExtractFilter,
    ZipGuardLimits,
};
use ant_core::AntError;
use flate2::write::DeflateEncoder;
use flate2::Compression;
use proptest::prelude::*;

struct RawEntrySpec<'a> {
    name: &'a str,
    data: &'a [u8],
    deflate: bool,
    spoof_uncompressed: Option<u32>,
    corrupt_crc: bool,
}

fn build_pkware_zip(entries: &[RawEntrySpec<'_>]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut cd = Vec::new();

    for e in entries {
        let local_offset = out.len() as u32;
        let real_crc = crc32fast::hash(e.data);
        let crc = if e.corrupt_crc {
            real_crc ^ 0xDEAD_BEEF
        } else {
            real_crc
        };
        let compressed = if e.deflate {
            let mut enc = DeflateEncoder::new(Vec::new(), Compression::best());
            enc.write_all(e.data).expect("deflate write");
            enc.finish().expect("deflate finish")
        } else {
            e.data.to_vec()
        };
        let method: u16 = if e.deflate { 8 } else { 0 };
        let comp_len = compressed.len() as u32;
        let uncomp_len = e.spoof_uncompressed.unwrap_or(e.data.len() as u32);
        let name_bytes = e.name.as_bytes();
        let name_len = name_bytes.len() as u16;

        // Local File Header
        out.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&method.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&crc.to_le_bytes());
        out.extend_from_slice(&comp_len.to_le_bytes());
        out.extend_from_slice(&uncomp_len.to_le_bytes());
        out.extend_from_slice(&name_len.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(name_bytes);
        out.extend_from_slice(&compressed);

        // Central Directory Header
        cd.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        cd.extend_from_slice(&20u16.to_le_bytes());
        cd.extend_from_slice(&20u16.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&method.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes());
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
        cd.extend_from_slice(name_bytes);
    }

    let cd_offset = out.len() as u32;
    let cd_size = cd.len() as u32;
    out.extend_from_slice(&cd);

    // EOCD
    out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&(entries.len() as u16).to_le_bytes());
    out.extend_from_slice(&(entries.len() as u16).to_le_bytes());
    out.extend_from_slice(&cd_size.to_le_bytes());
    out.extend_from_slice(&cd_offset.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out
}

#[test]
fn path_guard_matches_typescript_security_rules() {
    assert!(is_safe_archive_entry_path("word/document.xml"));
    assert!(is_safe_archive_entry_path("META-INF/manifest.xml"));
    assert!(!is_safe_archive_entry_path("../../etc/passwd"));
    assert!(!is_safe_archive_entry_path(
        "..\\Windows\\system32\\cmd.exe"
    ));
    assert!(!is_safe_archive_entry_path("/absolute/path.txt"));
    assert!(!is_safe_archive_entry_path("C:\\evil.txt"));
    assert!(!is_safe_archive_entry_path("foo/CON.txt"));
    assert!(!is_safe_archive_entry_path("file\0.pdf"));
}

#[test]
fn audits_and_extracts_valid_turkish_ooxml_archive_in_single_pass() {
    let xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><doc>İstanbul ve Işık Üniversitesi</doc>";
    let zip = build_pkware_zip(&[
        RawEntrySpec {
            name: "mimetype",
            data: b"application/vnd.oasis.opendocument.text",
            deflate: false,
            spoof_uncompressed: None,
            corrupt_crc: false,
        },
        RawEntrySpec {
            name: "content.xml",
            data: xml.as_bytes(),
            deflate: true,
            spoof_uncompressed: None,
            corrupt_crc: false,
        },
        RawEntrySpec {
            name: "media/logo.bin",
            data: &[1, 2, 3, 4, 5, 6],
            deflate: true,
            spoof_uncompressed: None,
            corrupt_crc: false,
        },
    ]);

    let summary = audit_zip_archive(&zip, &ZipGuardLimits::default()).expect("valid zip audit");
    assert_eq!(summary.entry_count, 3);
    assert!(summary.verified_decompression);

    let extracted = audit_and_extract_zip(
        &zip,
        &ArchiveExtractFilter {
            exact_names: vec!["content.xml".to_string()],
            prefixes: vec![],
            suffixes: vec![],
        },
        &ZipGuardLimits::default(),
    )
    .expect("single pass extract");

    assert_eq!(extracted.extracted_meta.len(), 1);
    assert_eq!(extracted.extracted_meta[0].name, "content.xml");
    assert_eq!(extracted.packed_bytes, xml.as_bytes());
}

#[test]
fn catches_both_declared_and_spoofed_header_zip_bombs() {
    let zeros = vec![0u8; 3 * 1024 * 1024]; // 3 MiB zeros -> ~3 KiB Deflate (~1000:1)

    // 1. Standard declared zip bomb
    let declared_bomb = build_pkware_zip(&[RawEntrySpec {
        name: "bomb.txt",
        data: &zeros,
        deflate: true,
        spoof_uncompressed: None,
        corrupt_crc: false,
    }]);
    let err1 = audit_zip_archive(&declared_bomb, &ZipGuardLimits::default()).unwrap_err();
    assert!(
        matches!(err1, AntError::ZipBombDetected { .. }),
        "got {err1:?}"
    );

    // 2. Spoofed-header zip bomb (lies that uncompressed_size = 64 bytes while inflating to 3 MiB!)
    let spoofed_bomb = build_pkware_zip(&[RawEntrySpec {
        name: "spoofed.txt",
        data: &zeros,
        deflate: true,
        spoof_uncompressed: Some(64),
        corrupt_crc: false,
    }]);
    let err2 = audit_zip_archive(&spoofed_bomb, &ZipGuardLimits::default()).unwrap_err();
    assert!(
        matches!(err2, AntError::ZipBombDetected { .. }),
        "got {err2:?}"
    );
}

#[test]
fn rejects_overlapping_zip_entries_path_traversal_xxe_and_corrupt_crc() {
    // 1. Path traversal
    let trav = build_pkware_zip(&[RawEntrySpec {
        name: "../escape.txt",
        data: b"evil",
        deflate: false,
        spoof_uncompressed: None,
        corrupt_crc: false,
    }]);
    assert!(matches!(
        audit_zip_archive(&trav, &ZipGuardLimits::default()),
        Err(AntError::UnsafeArchivePath { .. })
    ));

    // 2. XML <!ENTITY bomb split across a 16 KiB boundary!
    let mut xxe_xml = vec![b' '; 16_380];
    xxe_xml.extend_from_slice(b"<!DOCTYPE lolz [<!ENTITY lol \"lol\">]><root/>");
    let xxe_zip = build_pkware_zip(&[RawEntrySpec {
        name: "word/document.xml",
        data: &xxe_xml,
        deflate: true,
        spoof_uncompressed: None,
        corrupt_crc: false,
    }]);
    assert!(matches!(
        audit_zip_archive(&xxe_zip, &ZipGuardLimits::default()),
        Err(AntError::XmlEntityBombDetected { .. })
    ));

    // 3. Corrupt CRC-32
    let bad_crc = build_pkware_zip(&[RawEntrySpec {
        name: "data.txt",
        data: b"tampered payload",
        deflate: true,
        spoof_uncompressed: None,
        corrupt_crc: true,
    }]);
    assert!(matches!(
        audit_zip_archive(&bad_crc, &ZipGuardLimits::default()),
        Err(AntError::InvalidArchive { .. })
    ));

    // 4. Overlapping local entry ranges (zbsm.zip style: two CD entries sharing local_offset = 0)
    let single = build_pkware_zip(&[RawEntrySpec {
        name: "a.xml",
        data: b"<ok>payload</ok>",
        deflate: true,
        spoof_uncompressed: None,
        corrupt_crc: false,
    }]);
    // Craft a 2-entry CD where both point to local offset 0 ("a.xml")
    let eocd_pos = single.len() - 22;
    let cd_off =
        u32::from_le_bytes(single[eocd_pos + 16..eocd_pos + 20].try_into().unwrap()) as usize;
    let cd_sz =
        u32::from_le_bytes(single[eocd_pos + 12..eocd_pos + 16].try_into().unwrap()) as usize;
    let cd_entry = single[cd_off..cd_off + cd_sz].to_vec();
    let mut overlapping = single[..cd_off].to_vec();
    overlapping.extend_from_slice(&cd_entry);
    overlapping.extend_from_slice(&cd_entry);
    let new_cd_sz = (cd_sz * 2) as u32;
    overlapping.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    overlapping.extend_from_slice(&0u16.to_le_bytes());
    overlapping.extend_from_slice(&0u16.to_le_bytes());
    overlapping.extend_from_slice(&2u16.to_le_bytes());
    overlapping.extend_from_slice(&2u16.to_le_bytes());
    overlapping.extend_from_slice(&new_cd_sz.to_le_bytes());
    overlapping.extend_from_slice(&(cd_off as u32).to_le_bytes());
    overlapping.extend_from_slice(&0u16.to_le_bytes());
    let _ = single.len();

    assert!(matches!(
        audit_zip_archive(&overlapping, &ZipGuardLimits::default()),
        Err(AntError::ZipBombDetected { .. })
    ));
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(128))]

    #[test]
    fn fuzz_untrusted_archive_bytes_never_panic(data in proptest::collection::vec(any::<u8>(), 0..4096)) {
        let _ = audit_zip_archive(&data, &ZipGuardLimits::default());
        let _ = audit_and_extract_zip(&data, &ArchiveExtractFilter::default(), &ZipGuardLimits::default());
    }
}
