use std::io::Read;

use ant_core::{AntError, AntResult};
use crc32fast::Hasher as Crc32Hasher;
use flate2::read::DeflateDecoder;
use serde::{Deserialize, Serialize};

use crate::path_guard::assert_safe_archive_entry_path;
use crate::xml_guard::{contains_xml_entity_decl, is_xml_like_entry, StreamingEntityScanner};

const SIG_EOCD: u32 = 0x0605_4b50;
const SIG_ZIP64_EOCD_LOCATOR: u32 = 0x0706_4b50;
const SIG_ZIP64_EOCD: u32 = 0x0606_4b50;
const SIG_CENTRAL_DIR: u32 = 0x0201_4b50;
const SIG_LOCAL_FILE: u32 = 0x0403_4b50;

const METHOD_STORE: u16 = 0;
const METHOD_DEFLATE: u16 = 8;

/// Security bounds enforced on every untrusted ZIP archive (DOCX, UDF, ODT, EPUB, XLSX, PPTX, .antstudio.zip).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipGuardLimits {
    #[serde(default = "default_max_entries")]
    pub max_entries: usize,
    #[serde(default = "default_max_total_uncompressed")]
    pub max_total_uncompressed_bytes: u64,
    #[serde(default = "default_max_single_entry")]
    pub max_single_entry_bytes: u64,
    #[serde(default = "default_max_ratio")]
    pub max_compression_ratio: f64,
    /// When true (default), performs constant-RAM (16 KiB) streaming real Deflate verification
    /// and CRC-32 integrity validation to defeat spoofed-header Zip Bombs.
    #[serde(default = "default_true")]
    pub verify_decompression: bool,
    /// When true (default), rejects XML entries containing `<!ENTITY` (XXE / Billion Laughs).
    #[serde(default = "default_true")]
    pub reject_xml_entities: bool,
}

fn default_max_entries() -> usize {
    2_000
}
fn default_max_total_uncompressed() -> u64 {
    100 * 1024 * 1024
}
fn default_max_single_entry() -> u64 {
    50 * 1024 * 1024
}
fn default_max_ratio() -> f64 {
    100.0
}
fn default_true() -> bool {
    true
}

impl Default for ZipGuardLimits {
    fn default() -> Self {
        Self {
            max_entries: default_max_entries(),
            max_total_uncompressed_bytes: default_max_total_uncompressed(),
            max_single_entry_bytes: default_max_single_entry(),
            max_compression_ratio: default_max_ratio(),
            verify_decompression: true,
            reject_xml_entities: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipAuditSummary {
    pub entry_count: usize,
    pub total_compressed_bytes: u64,
    pub total_uncompressed_bytes: u64,
    pub verified_decompression: bool,
    pub entries: Vec<String>,
}

/// Filter selecting which entries to extract during single-pass `audit_and_extract_zip`.
/// Empty `exact_names`, `prefixes`, and `suffixes` extracts ALL non-directory entries.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveExtractFilter {
    #[serde(default)]
    pub exact_names: Vec<String>,
    #[serde(default)]
    pub prefixes: Vec<String>,
    #[serde(default)]
    pub suffixes: Vec<String>,
}

impl ArchiveExtractFilter {
    pub fn matches(&self, name: &str) -> bool {
        if self.exact_names.is_empty() && self.prefixes.is_empty() && self.suffixes.is_empty() {
            return true;
        }
        if self.exact_names.iter().any(|e| e == name) {
            return true;
        }
        if self.prefixes.iter().any(|p| name.starts_with(p.as_str())) {
            return true;
        }
        let lower = name.to_ascii_lowercase();
        if self
            .suffixes
            .iter()
            .any(|s| lower.ends_with(&s.to_ascii_lowercase()))
        {
            return true;
        }
        false
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedEntryMeta {
    pub name: String,
    pub byte_len: usize,
    pub compressed_bytes: u64,
}

#[derive(Debug, Clone)]
pub struct ArchiveExtractResult {
    pub audit: ZipAuditSummary,
    pub extracted_meta: Vec<ExtractedEntryMeta>,
    /// All extracted entry payloads packed contiguously (zero Base64 / JSON byte overhead).
    pub packed_bytes: Vec<u8>,
}

#[derive(Debug)]
struct ParsedCdEntry {
    name: String,
    is_dir: bool,
    method: u16,
    expected_crc32: u32,
    compressed_size: u64,
    declared_uncompressed: u64,
    data_start: usize,
    data_end: usize,
}

#[inline]
fn read_u16_le(data: &[u8], offset: usize) -> AntResult<u16> {
    let slice = data
        .get(offset..offset + 2)
        .ok_or_else(|| AntError::InvalidArchive {
            message: format!("Truncated ZIP u16 at offset {offset}"),
        })?;
    Ok(u16::from_le_bytes([slice[0], slice[1]]))
}

#[inline]
fn read_u32_le(data: &[u8], offset: usize) -> AntResult<u32> {
    let slice = data
        .get(offset..offset + 4)
        .ok_or_else(|| AntError::InvalidArchive {
            message: format!("Truncated ZIP u32 at offset {offset}"),
        })?;
    Ok(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

#[inline]
fn read_u64_le(data: &[u8], offset: usize) -> AntResult<u64> {
    let slice = data
        .get(offset..offset + 8)
        .ok_or_else(|| AntError::InvalidArchive {
            message: format!("Truncated ZIP u64 at offset {offset}"),
        })?;
    Ok(u64::from_le_bytes([
        slice[0], slice[1], slice[2], slice[3], slice[4], slice[5], slice[6], slice[7],
    ]))
}

struct EocdInfo {
    total_entries: u64,
    cd_size: u64,
    cd_offset: u64,
}

fn find_eocd(data: &[u8]) -> AntResult<EocdInfo> {
    if data.len() < 22 {
        return Err(AntError::InvalidArchive {
            message: "Archive too small to be a valid ZIP file".to_string(),
        });
    }

    let max_back = data.len().saturating_sub(22 + 65_535);
    let mut eocd_pos = None;
    let mut pos = data.len() - 22;
    loop {
        if read_u32_le(data, pos)? == SIG_EOCD {
            let comment_len = read_u16_le(data, pos + 20)? as usize;
            if pos + 22 + comment_len == data.len() {
                eocd_pos = Some(pos);
                break;
            }
        }
        if pos == max_back {
            break;
        }
        pos -= 1;
    }

    let eocd = eocd_pos.ok_or_else(|| AntError::InvalidArchive {
        message: "Missing ZIP End of Central Directory (EOCD) record".to_string(),
    })?;

    let mut total_entries = read_u16_le(data, eocd + 10)? as u64;
    let mut cd_size = read_u32_le(data, eocd + 12)? as u64;
    let mut cd_offset = read_u32_le(data, eocd + 16)? as u64;

    if total_entries == 0xFFFF || cd_size == 0xFFFF_FFFF || cd_offset == 0xFFFF_FFFF {
        if eocd < 20 {
            return Err(AntError::InvalidArchive {
                message: "Missing ZIP64 EOCD locator".to_string(),
            });
        }
        let loc_pos = eocd - 20;
        if read_u32_le(data, loc_pos)? == SIG_ZIP64_EOCD_LOCATOR {
            let z64_off = usize::try_from(read_u64_le(data, loc_pos + 8)?).map_err(|_| {
                AntError::InvalidArchive {
                    message: "ZIP64 EOCD offset overflow".to_string(),
                }
            })?;
            if z64_off.checked_add(56).is_none_or(|end| end > data.len())
                || read_u32_le(data, z64_off)? != SIG_ZIP64_EOCD
            {
                return Err(AntError::InvalidArchive {
                    message: "Invalid ZIP64 EOCD record".to_string(),
                });
            }
            total_entries = read_u64_le(data, z64_off + 32)?;
            cd_size = read_u64_le(data, z64_off + 40)?;
            cd_offset = read_u64_le(data, z64_off + 48)?;
        }
    }

    Ok(EocdInfo {
        total_entries,
        cd_size,
        cd_offset,
    })
}

fn parse_zip64_extra(
    extra: &[u8],
    need_uncomp: bool,
    need_comp: bool,
    need_offset: bool,
) -> (Option<u64>, Option<u64>, Option<u64>) {
    let mut pos = 0usize;
    while pos + 4 <= extra.len() {
        let header_id = u16::from_le_bytes([extra[pos], extra[pos + 1]]);
        let data_size = u16::from_le_bytes([extra[pos + 2], extra[pos + 3]]) as usize;
        pos += 4;
        if pos + data_size > extra.len() {
            break;
        }
        if header_id == 0x0001 {
            let mut cursor = pos;
            let end = pos + data_size;
            let mut u = None;
            let mut c = None;
            let mut o = None;
            if need_uncomp && cursor + 8 <= end {
                u = Some(u64::from_le_bytes(
                    extra[cursor..cursor + 8].try_into().unwrap_or([0; 8]),
                ));
                cursor += 8;
            }
            if need_comp && cursor + 8 <= end {
                c = Some(u64::from_le_bytes(
                    extra[cursor..cursor + 8].try_into().unwrap_or([0; 8]),
                ));
                cursor += 8;
            }
            if need_offset && cursor + 8 <= end {
                o = Some(u64::from_le_bytes(
                    extra[cursor..cursor + 8].try_into().unwrap_or([0; 8]),
                ));
            }
            return (u, c, o);
        }
        pos += data_size;
    }
    (None, None, None)
}

fn parse_and_validate_directory(
    data: &[u8],
    limits: &ZipGuardLimits,
) -> AntResult<Vec<ParsedCdEntry>> {
    let eocd = find_eocd(data)?;

    // Enforce max_entries BEFORE allocating entry metadata!
    if eocd.total_entries > limits.max_entries as u64 {
        return Err(AntError::ZipBombDetected {
            message: format!(
                "Archive rejected: contains {} entries (limit: {})",
                eocd.total_entries, limits.max_entries
            ),
        });
    }

    let cd_start = usize::try_from(eocd.cd_offset).map_err(|_| AntError::InvalidArchive {
        message: "Central directory offset overflow".to_string(),
    })?;
    let cd_len = usize::try_from(eocd.cd_size).map_err(|_| AntError::InvalidArchive {
        message: "Central directory size overflow".to_string(),
    })?;
    let cd_end = cd_start
        .checked_add(cd_len)
        .ok_or_else(|| AntError::InvalidArchive {
            message: "Central directory range overflow".to_string(),
        })?;
    if cd_end > data.len() {
        return Err(AntError::InvalidArchive {
            message: "Central directory extends past end of ZIP archive".to_string(),
        });
    }

    let entry_count = eocd.total_entries as usize;
    let mut entries = Vec::with_capacity(entry_count);
    let mut cursor = cd_start;
    let mut declared_total: u64 = 0;
    let mut ranges: Vec<(usize, usize)> = Vec::with_capacity(entry_count);

    for _ in 0..entry_count {
        if cursor + 46 > cd_end {
            return Err(AntError::InvalidArchive {
                message: "Truncated Central Directory entry".to_string(),
            });
        }
        if read_u32_le(data, cursor)? != SIG_CENTRAL_DIR {
            return Err(AntError::InvalidArchive {
                message: format!("Invalid Central Directory signature at offset {cursor}"),
            });
        }

        let flags = read_u16_le(data, cursor + 8)?;
        if (flags & 0x0001) != 0 {
            return Err(AntError::InvalidArchive {
                message: "Encrypted ZIP entries are not supported".to_string(),
            });
        }

        let method = read_u16_le(data, cursor + 10)?;
        if method != METHOD_STORE && method != METHOD_DEFLATE {
            return Err(AntError::InvalidArchive {
                message: format!("Unsupported ZIP compression method: {method}"),
            });
        }

        let expected_crc32 = read_u32_le(data, cursor + 16)?;
        let raw_comp = read_u32_le(data, cursor + 20)?;
        let raw_uncomp = read_u32_le(data, cursor + 24)?;
        let name_len = read_u16_le(data, cursor + 28)? as usize;
        let extra_len = read_u16_le(data, cursor + 30)? as usize;
        let comment_len = read_u16_le(data, cursor + 32)? as usize;
        let raw_local_off = read_u32_le(data, cursor + 42)?;

        let name_start = cursor + 46;
        let name_end = name_start + name_len;
        let extra_end = name_end + extra_len;
        let next_cursor = extra_end + comment_len;
        if next_cursor > cd_end {
            return Err(AntError::InvalidArchive {
                message: "Central Directory entry extends past directory end".to_string(),
            });
        }

        let name = String::from_utf8_lossy(&data[name_start..name_end]).into_owned();
        assert_safe_archive_entry_path(&name)?;

        let mut compressed_size = raw_comp as u64;
        let mut declared_uncompressed = raw_uncomp as u64;
        let mut local_offset = raw_local_off as u64;

        if raw_uncomp == 0xFFFF_FFFF || raw_comp == 0xFFFF_FFFF || raw_local_off == 0xFFFF_FFFF {
            let (u64_u, u64_c, u64_o) = parse_zip64_extra(
                &data[name_end..extra_end],
                raw_uncomp == 0xFFFF_FFFF,
                raw_comp == 0xFFFF_FFFF,
                raw_local_off == 0xFFFF_FFFF,
            );
            if let Some(v) = u64_u {
                declared_uncompressed = v;
            }
            if let Some(v) = u64_c {
                compressed_size = v;
            }
            if let Some(v) = u64_o {
                local_offset = v;
            }
        }

        let is_dir = name.ends_with('/') || name.ends_with('\\');

        if !is_dir {
            if declared_uncompressed > limits.max_single_entry_bytes {
                return Err(AntError::ZipBombDetected {
                    message: format!(
                        "Archive rejected: entry \"{name}\" declares {declared_uncompressed} bytes (limit: {})",
                        limits.max_single_entry_bytes
                    ),
                });
            }
            if declared_uncompressed > 1024 * 1024
                && compressed_size > 0
                && (declared_uncompressed as f64 / compressed_size as f64)
                    > limits.max_compression_ratio
            {
                return Err(AntError::ZipBombDetected {
                    message: format!(
                        "entry \"{name}\" compression ratio {:.1}:1 exceeds {:.1}:1",
                        declared_uncompressed as f64 / compressed_size as f64,
                        limits.max_compression_ratio
                    ),
                });
            }
            declared_total = declared_total.saturating_add(declared_uncompressed);
            if declared_total > limits.max_total_uncompressed_bytes {
                return Err(AntError::ZipBombDetected {
                    message: format!(
                        "Archive rejected: total uncompressed size {declared_total} exceeds {} bytes",
                        limits.max_total_uncompressed_bytes
                    ),
                });
            }
        }

        // Validate Local File Header consistency & compute exact compressed data slice bounds.
        let lfh = usize::try_from(local_offset).map_err(|_| AntError::InvalidArchive {
            message: "Local file header offset overflow".to_string(),
        })?;
        if lfh.checked_add(30).is_none_or(|e| e > data.len())
            || read_u32_le(data, lfh)? != SIG_LOCAL_FILE
        {
            return Err(AntError::InvalidArchive {
                message: format!("Invalid Local File Header for \"{name}\" at offset {lfh}"),
            });
        }
        let lfh_name_len = read_u16_le(data, lfh + 26)? as usize;
        let lfh_extra_len = read_u16_le(data, lfh + 28)? as usize;
        let lfh_name_end = lfh + 30 + lfh_name_len;
        let data_start =
            lfh_name_end
                .checked_add(lfh_extra_len)
                .ok_or_else(|| AntError::InvalidArchive {
                    message: "Local header length overflow".to_string(),
                })?;
        let comp_usize =
            usize::try_from(compressed_size).map_err(|_| AntError::InvalidArchive {
                message: "Compressed entry size overflow".to_string(),
            })?;
        let data_end =
            data_start
                .checked_add(comp_usize)
                .ok_or_else(|| AntError::InvalidArchive {
                    message: "Compressed entry end overflow".to_string(),
                })?;
        if data_end > data.len() {
            return Err(AntError::InvalidArchive {
                message: format!("Entry \"{name}\" payload extends past EOF"),
            });
        }

        // Defend against Local vs Central Directory filename spoofing.
        let lfh_name = String::from_utf8_lossy(&data[lfh + 30..lfh_name_end]);
        if lfh_name != name {
            return Err(AntError::InvalidArchive {
                message: format!(
                    "Header mismatch: Central Directory \"{name}\" != Local Header \"{lfh_name}\""
                ),
            });
        }

        if !is_dir && compressed_size > 0 {
            ranges.push((data_start, data_end));
        }

        entries.push(ParsedCdEntry {
            name,
            is_dir,
            method,
            expected_crc32,
            compressed_size,
            declared_uncompressed,
            data_start,
            data_end,
        });

        cursor = next_cursor;
    }

    // Defend against overlapping non-recursive zip bombs (`zbsm.zip` attack!).
    ranges.sort_unstable_by_key(|r| r.0);
    for pair in ranges.windows(2) {
        if pair[0].1 > pair[1].0 {
            return Err(AntError::ZipBombDetected {
                message: "Overlapping compressed ZIP entry payload ranges detected".to_string(),
            });
        }
    }

    Ok(entries)
}

fn check_real_budget(
    entry: &ParsedCdEntry,
    actual_entry_bytes: u64,
    actual_total_bytes: u64,
    limits: &ZipGuardLimits,
) -> AntResult<()> {
    if actual_entry_bytes > limits.max_single_entry_bytes {
        return Err(AntError::ZipBombDetected {
            message: format!(
                "entry \"{}\" inflated past {} bytes (spoofed header or zip bomb)",
                entry.name, limits.max_single_entry_bytes
            ),
        });
    }
    if actual_total_bytes > limits.max_total_uncompressed_bytes {
        return Err(AntError::ZipBombDetected {
            message: format!(
                "archive total inflated bytes exceeded {} bytes",
                limits.max_total_uncompressed_bytes
            ),
        });
    }
    if actual_entry_bytes > 1024 * 1024
        && entry.compressed_size > 0
        && (actual_entry_bytes as f64 / entry.compressed_size as f64) > limits.max_compression_ratio
    {
        return Err(AntError::ZipBombDetected {
            message: format!(
                "entry \"{}\" real compression ratio {:.1}:1 exceeds {:.1}:1",
                entry.name,
                actual_entry_bytes as f64 / entry.compressed_size as f64,
                limits.max_compression_ratio
            ),
        });
    }
    Ok(())
}

/// Audits a ZIP archive strictly without allocating full uncompressed entry buffers in RAM.
/// When `limits.verify_decompression` is true, streams every Deflate entry through a fixed
/// 16 KiB scratch buffer to defeat spoofed-header Zip Bombs and validate CRC-32 + XML `<!ENTITY`.
pub fn audit_zip_archive(data: &[u8], limits: &ZipGuardLimits) -> AntResult<ZipAuditSummary> {
    let parsed = parse_and_validate_directory(data, limits)?;

    let mut total_compressed_bytes: u64 = 0;
    let mut total_uncompressed_bytes: u64 = 0;
    let mut names = Vec::with_capacity(parsed.len());
    let mut scratch = [0u8; 16 * 1024];

    for entry in &parsed {
        names.push(entry.name.clone());
        if entry.is_dir {
            continue;
        }
        total_compressed_bytes = total_compressed_bytes.saturating_add(entry.compressed_size);

        if !limits.verify_decompression {
            total_uncompressed_bytes =
                total_uncompressed_bytes.saturating_add(entry.declared_uncompressed);
            continue;
        }

        let payload = &data[entry.data_start..entry.data_end];
        let check_xml = limits.reject_xml_entities && is_xml_like_entry(&entry.name);

        if entry.method == METHOD_STORE {
            let actual = payload.len() as u64;
            total_uncompressed_bytes = total_uncompressed_bytes.saturating_add(actual);
            check_real_budget(entry, actual, total_uncompressed_bytes, limits)?;
            let crc = crc32fast::hash(payload);
            if entry.expected_crc32 != 0 && crc != entry.expected_crc32 {
                return Err(AntError::InvalidArchive {
                    message: format!("CRC-32 mismatch on STORE entry \"{}\"", entry.name),
                });
            }
            if check_xml && contains_xml_entity_decl(payload) {
                return Err(AntError::XmlEntityBombDetected {
                    entry: entry.name.clone(),
                });
            }
        } else {
            let mut decoder = DeflateDecoder::new(payload);
            let mut hasher = Crc32Hasher::new();
            let mut xml_scanner = StreamingEntityScanner::new();
            let mut actual_entry: u64 = 0;

            loop {
                let n = decoder
                    .read(&mut scratch)
                    .map_err(|e| AntError::InvalidArchive {
                        message: format!("Deflate decompression failed on \"{}\": {e}", entry.name),
                    })?;
                if n == 0 {
                    break;
                }
                let chunk = &scratch[..n];
                actual_entry = actual_entry.saturating_add(n as u64);
                total_uncompressed_bytes = total_uncompressed_bytes.saturating_add(n as u64);
                check_real_budget(entry, actual_entry, total_uncompressed_bytes, limits)?;
                hasher.update(chunk);
                if check_xml && xml_scanner.feed(chunk) {
                    return Err(AntError::XmlEntityBombDetected {
                        entry: entry.name.clone(),
                    });
                }
            }

            let crc = hasher.finalize();
            if entry.expected_crc32 != 0 && crc != entry.expected_crc32 {
                return Err(AntError::InvalidArchive {
                    message: format!("CRC-32 mismatch on DEFLATE entry \"{}\"", entry.name),
                });
            }
        }
    }

    Ok(ZipAuditSummary {
        entry_count: names.len(),
        total_compressed_bytes,
        total_uncompressed_bytes,
        verified_decompression: limits.verify_decompression,
        entries: names,
    })
}

/// Single-pass security audit + bounded extraction of selected ZIP entries into a packed binary buffer.
/// Every entry in the archive is path/overlap/budget-audited; entries matching `filter` are inflated
/// directly into `packed_bytes` without double decompression.
pub fn audit_and_extract_zip(
    data: &[u8],
    filter: &ArchiveExtractFilter,
    limits: &ZipGuardLimits,
) -> AntResult<ArchiveExtractResult> {
    let parsed = parse_and_validate_directory(data, limits)?;

    let mut total_compressed_bytes: u64 = 0;
    let mut total_uncompressed_bytes: u64 = 0;
    let mut names = Vec::with_capacity(parsed.len());
    let mut extracted_meta = Vec::new();
    let mut packed_bytes = Vec::new();
    let mut scratch = [0u8; 16 * 1024];

    for entry in &parsed {
        names.push(entry.name.clone());
        if entry.is_dir {
            continue;
        }
        total_compressed_bytes = total_compressed_bytes.saturating_add(entry.compressed_size);
        let want_extract = filter.matches(&entry.name);
        let check_xml = limits.reject_xml_entities && is_xml_like_entry(&entry.name);

        if !want_extract && !limits.verify_decompression {
            total_uncompressed_bytes =
                total_uncompressed_bytes.saturating_add(entry.declared_uncompressed);
            continue;
        }

        let payload = &data[entry.data_start..entry.data_end];
        let start_packed_len = packed_bytes.len();

        if entry.method == METHOD_STORE {
            let actual = payload.len() as u64;
            total_uncompressed_bytes = total_uncompressed_bytes.saturating_add(actual);
            check_real_budget(entry, actual, total_uncompressed_bytes, limits)?;
            let crc = crc32fast::hash(payload);
            if entry.expected_crc32 != 0 && crc != entry.expected_crc32 {
                return Err(AntError::InvalidArchive {
                    message: format!("CRC-32 mismatch on STORE entry \"{}\"", entry.name),
                });
            }
            if check_xml && contains_xml_entity_decl(payload) {
                return Err(AntError::XmlEntityBombDetected {
                    entry: entry.name.clone(),
                });
            }
            if want_extract {
                packed_bytes.extend_from_slice(payload);
            }
        } else {
            let mut decoder = DeflateDecoder::new(payload);
            let mut hasher = Crc32Hasher::new();
            let mut xml_scanner = StreamingEntityScanner::new();
            let mut actual_entry: u64 = 0;

            loop {
                let n = decoder
                    .read(&mut scratch)
                    .map_err(|e| AntError::InvalidArchive {
                        message: format!("Deflate decompression failed on \"{}\": {e}", entry.name),
                    })?;
                if n == 0 {
                    break;
                }
                let chunk = &scratch[..n];
                actual_entry = actual_entry.saturating_add(n as u64);
                total_uncompressed_bytes = total_uncompressed_bytes.saturating_add(n as u64);
                check_real_budget(entry, actual_entry, total_uncompressed_bytes, limits)?;
                hasher.update(chunk);
                if check_xml && xml_scanner.feed(chunk) {
                    return Err(AntError::XmlEntityBombDetected {
                        entry: entry.name.clone(),
                    });
                }
                if want_extract {
                    packed_bytes.extend_from_slice(chunk);
                }
            }

            let crc = hasher.finalize();
            if entry.expected_crc32 != 0 && crc != entry.expected_crc32 {
                return Err(AntError::InvalidArchive {
                    message: format!("CRC-32 mismatch on DEFLATE entry \"{}\"", entry.name),
                });
            }
        }

        if want_extract {
            extracted_meta.push(ExtractedEntryMeta {
                name: entry.name.clone(),
                byte_len: packed_bytes.len() - start_packed_len,
                compressed_bytes: entry.compressed_size,
            });
        }
    }

    Ok(ArchiveExtractResult {
        audit: ZipAuditSummary {
            entry_count: names.len(),
            total_compressed_bytes,
            total_uncompressed_bytes,
            verified_decompression: limits.verify_decompression,
            entries: names,
        },
        extracted_meta,
        packed_bytes,
    })
}
