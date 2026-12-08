use std::io::Write;

use ant_core::{AntError, AntResult};
use crc32fast::Hasher as Crc32Hasher;
use flate2::write::DeflateEncoder;
use flate2::Compression;

const SIG_LOCAL_FILE: u32 = 0x0403_4b50;
const SIG_CENTRAL_DIR: u32 = 0x0201_4b50;
const SIG_EOCD: u32 = 0x0605_4b50;
const METHOD_DEFLATE: u16 = 8;
const FLAG_UTF8: u16 = 0x0800;

/// Writes a standards-compliant PKWARE ZIP 2.0 archive containing a single DEFLATE-compressed
/// UTF-8 entry (100% compatible with UYAP Doküman Editörü, Java ZipInputStream, JSZip & ant-archive).
pub fn write_single_entry_zip(entry_name: &str, uncompressed: &[u8]) -> AntResult<Vec<u8>> {
    let name_bytes = entry_name.as_bytes();
    if name_bytes.is_empty() || name_bytes.len() > u16::MAX as usize {
        return Err(AntError::InvalidInput {
            message: "Invalid ZIP entry filename length.".to_string(),
        });
    }
    if uncompressed.len() > u32::MAX as usize {
        return Err(AntError::InputTooLarge {
            actual_bytes: uncompressed.len(),
            max_bytes: u32::MAX as usize,
        });
    }

    let mut hasher = Crc32Hasher::new();
    hasher.update(uncompressed);
    let crc32 = hasher.finalize();

    let mut encoder = DeflateEncoder::new(
        Vec::with_capacity((uncompressed.len() / 3).max(256)),
        Compression::default(),
    );
    encoder
        .write_all(uncompressed)
        .map_err(|e| AntError::InvalidArchive {
            message: format!("DEFLATE write error: {e}"),
        })?;
    let compressed = encoder.finish().map_err(|e| AntError::InvalidArchive {
        message: format!("DEFLATE finish error: {e}"),
    })?;

    if compressed.len() > u32::MAX as usize {
        return Err(AntError::InputTooLarge {
            actual_bytes: compressed.len(),
            max_bytes: u32::MAX as usize,
        });
    }

    let uncomp_u32 = uncompressed.len() as u32;
    let comp_u32 = compressed.len() as u32;
    let name_len_u16 = name_bytes.len() as u16;

    let total_size = 30 + name_bytes.len() + compressed.len() + 46 + name_bytes.len() + 22;
    let mut out = Vec::with_capacity(total_size);

    // 1. Local File Header (30 bytes + filename)
    out.extend_from_slice(&SIG_LOCAL_FILE.to_le_bytes());
    out.extend_from_slice(&20u16.to_le_bytes()); // version needed: 2.0
    out.extend_from_slice(&FLAG_UTF8.to_le_bytes()); // general purpose bit flag: UTF-8
    out.extend_from_slice(&METHOD_DEFLATE.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes()); // mod time
    out.extend_from_slice(&0x5821u16.to_le_bytes()); // mod date (2024-01-01)
    out.extend_from_slice(&crc32.to_le_bytes());
    out.extend_from_slice(&comp_u32.to_le_bytes());
    out.extend_from_slice(&uncomp_u32.to_le_bytes());
    out.extend_from_slice(&name_len_u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes()); // extra len
    out.extend_from_slice(name_bytes);

    // 2. Compressed payload
    out.extend_from_slice(&compressed);

    // 3. Central Directory File Header (46 bytes + filename)
    let cd_offset = out.len() as u32;
    out.extend_from_slice(&SIG_CENTRAL_DIR.to_le_bytes());
    out.extend_from_slice(&20u16.to_le_bytes()); // version made by
    out.extend_from_slice(&20u16.to_le_bytes()); // version needed: 2.0
    out.extend_from_slice(&FLAG_UTF8.to_le_bytes());
    out.extend_from_slice(&METHOD_DEFLATE.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&0x5821u16.to_le_bytes());
    out.extend_from_slice(&crc32.to_le_bytes());
    out.extend_from_slice(&comp_u32.to_le_bytes());
    out.extend_from_slice(&uncomp_u32.to_le_bytes());
    out.extend_from_slice(&name_len_u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes()); // extra len
    out.extend_from_slice(&0u16.to_le_bytes()); // comment len
    out.extend_from_slice(&0u16.to_le_bytes()); // disk number start
    out.extend_from_slice(&0u16.to_le_bytes()); // internal file attrs
    out.extend_from_slice(&0u32.to_le_bytes()); // external file attrs
    out.extend_from_slice(&0u32.to_le_bytes()); // local header offset = 0
    out.extend_from_slice(name_bytes);
    let cd_size = (out.len() as u32) - cd_offset;

    // 4. End of Central Directory Record (22 bytes)
    out.extend_from_slice(&SIG_EOCD.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes()); // disk number
    out.extend_from_slice(&0u16.to_le_bytes()); // disk with CD
    out.extend_from_slice(&1u16.to_le_bytes()); // entries on this disk
    out.extend_from_slice(&1u16.to_le_bytes()); // total entries
    out.extend_from_slice(&cd_size.to_le_bytes());
    out.extend_from_slice(&cd_offset.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes()); // comment len

    Ok(out)
}
