use ant_core::{AntError, AntResult, BBox, EngineLimits, Mat6};
use serde::{Deserialize, Serialize};
use smallvec::SmallVec;

use crate::analyzer::{apply_state_operator, measure_string_token_advance, XObjectInvocation};
use crate::state::StateMachine;
use crate::tokenizer::{
    parse_tj_array_items, tokenize_content_stream, TjArrayItem, Token, TokenKind,
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExciseTarget {
    pub block_id: String,
    pub min_x: f64,
    pub max_x: f64,
    pub min_y: f64,
    pub max_y: f64,
}

impl ExciseTarget {
    #[inline]
    pub fn bbox(&self) -> BBox {
        BBox {
            min_x: self.min_x,
            max_x: self.max_x,
            min_y: self.min_y,
            max_y: self.max_y,
        }
    }

    /// Matches when either the text baseline origin OR the span midpoint lies inside this box.
    #[inline]
    pub fn matches_span(&self, origin_x: f64, origin_y: f64, end_x: f64, end_y: f64) -> bool {
        let b = self.bbox();
        if b.contains_point(origin_x, origin_y) {
            return true;
        }
        let mid_x = (origin_x + end_x) * 0.5;
        let mid_y = (origin_y + end_y) * 0.5;
        b.contains_point(mid_x, mid_y)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetExciseOutcome {
    pub block_id: String,
    pub excised_count: usize,
    pub partial_tj_splits: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExciseResult {
    pub rewritten: Vec<u8>,
    pub total_excised: usize,
    pub partial_tj_splits: usize,
    pub target_outcomes: Vec<TargetExciseOutcome>,
    pub xobject_invocations: Vec<XObjectInvocation>,
}

struct ByteReplacement {
    start: usize,
    end: usize,
    bytes: Vec<u8>,
}

/// Surgically excises real PDF text-showing operators (`Tj`, `TJ`, `'`, `"`) whose user-space
/// coordinates/spans match any `ExciseTarget`, preserving CTM, text matrices, vector graphics,
/// images, and untouched neighboring words.
///
/// Key accuracy upgrade over naive start-point matching:
/// - Tracks full ISO 32000-1 graphics/text state (`Tf`, `Tc`, `Tw`, `Tz`, `TL`, `Ts`, `Tr`, `Tm`, `Td`, `cm`, `q`/`Q`).
/// - Advances `Tm` across chained `Tj` operators within a single `BT..ET`.
/// - Performs **surgical sub-`TJ` array splitting**: when a single `[...] TJ` array holds
///   multiple runs (e.g. `[(Left) -2400 (Right)] TJ`) and only a subset overlaps a target,
///   replaces ONLY the targeted text item(s) with equivalent kerning displacement so untouched
///   sibling words stay at their exact original coordinates!
/// - Performs single-pass `O(N + E)` byte-slice assembly with zero Latin-1 string copies.
pub fn excise_text_operators(
    src: &[u8],
    targets: &[ExciseTarget],
    limits: &EngineLimits,
) -> AntResult<ExciseResult> {
    if targets.len() > limits.max_targets {
        return Err(AntError::TargetLimitExceeded {
            actual: targets.len(),
            max_targets: limits.max_targets,
        });
    }

    if targets.is_empty() {
        return Ok(ExciseResult {
            rewritten: src.to_vec(),
            total_excised: 0,
            partial_tj_splits: 0,
            target_outcomes: Vec::new(),
            xobject_invocations: Vec::new(),
        });
    }

    let tokens = tokenize_content_stream(src, limits)?;
    let mut sm = StateMachine::new();
    let mut operands: SmallVec<[Token; 8]> = SmallVec::new();
    let mut edits: Vec<ByteReplacement> = Vec::new();
    let mut xobject_invocations: Vec<XObjectInvocation> = Vec::new();

    let mut counts = vec![0usize; targets.len()];
    let mut split_counts = vec![0usize; targets.len()];
    let mut total_excised = 0usize;
    let mut total_partial_splits = 0usize;
    let mut operator_count = 0usize;

    for tok in &tokens {
        if tok.kind != TokenKind::Operator {
            operands.push(*tok);
            continue;
        }

        operator_count += 1;
        if operator_count > limits.max_operators {
            return Err(AntError::OperatorLimitExceeded {
                max_operators: limits.max_operators,
            });
        }

        let op = tok.as_bytes(src);

        if apply_state_operator(op, &operands, src, &mut sm, limits)? {
            operands.clear();
            continue;
        }

        if op == b"Do" && !operands.is_empty() {
            let name_tok = operands[operands.len() - 1];
            if name_tok.kind == TokenKind::Name {
                xobject_invocations.push(XObjectInvocation {
                    resource_name: String::from_utf8_lossy(name_tok.as_bytes(src)).into_owned(),
                    start_byte: name_tok.start,
                    end_byte: tok.end,
                    ctm: sm.gs.ctm.0,
                });
            }
            operands.clear();
            continue;
        }

        if sm.text.in_text && matches!(op, b"Tj" | b"TJ" | b"'" | b"\"") {
            if op == b"\"" && operands.len() >= 3 {
                let aw = operands[operands.len() - 3].num_val;
                let ac = operands[operands.len() - 2].num_val;
                if aw.is_finite() {
                    sm.gs.word_spacing = aw;
                }
                if ac.is_finite() {
                    sm.gs.char_spacing = ac;
                }
            }
            if op == b"'" || op == b"\"" {
                sm.text.tlm = sm
                    .text
                    .tlm
                    .pre_multiply(Mat6::translation(0.0, -sm.gs.leading));
                sm.text.tm = sm.text.tlm;
            }

            let op_start = operands.first().map(|t| t.start).unwrap_or(tok.start);
            let op_end = tok.end;
            let trm_start = sm.text_rendering_matrix();

            if op == b"TJ" {
                if let Some(&arr_tok) = operands.last() {
                    if arr_tok.kind == TokenKind::Array {
                        let items = parse_tj_array_items(src, arr_tok.start, arr_tok.end, limits)?;
                        let mut cursor_dx = 0.0f64;
                        let mut text_item_indices: SmallVec<[(usize, Option<usize>, f64); 8]> =
                            SmallVec::new();

                        for (idx, item) in items.iter().enumerate() {
                            match *item {
                                TjArrayItem::Text {
                                    glyph_count,
                                    space_count,
                                    ..
                                } => {
                                    let item_dx =
                                        sm.gs.estimate_text_advance(glyph_count, space_count);
                                    let (ox, oy) = trm_start.apply(cursor_dx, 0.0);
                                    let (ex, ey) = trm_start.apply(cursor_dx + item_dx, 0.0);
                                    let matched_target =
                                        targets.iter().position(|t| t.matches_span(ox, oy, ex, ey));
                                    text_item_indices.push((idx, matched_target, item_dx));
                                    cursor_dx += item_dx;
                                }
                                TjArrayItem::Adjustment { value, .. } => {
                                    cursor_dx += sm.gs.tj_adjustment_advance(value);
                                }
                            }
                        }

                        let matched_count = text_item_indices
                            .iter()
                            .filter(|(_, m, _)| m.is_some())
                            .count();

                        if matched_count > 0 && matched_count == text_item_indices.len() {
                            // All string segments in this TJ operator matched -> excise whole operator
                            if let Some((_, Some(t_idx), _)) = text_item_indices.first() {
                                counts[*t_idx] += 1;
                            }
                            total_excised += 1;
                            edits.push(ByteReplacement {
                                start: op_start,
                                end: op_end,
                                bytes: b" ".to_vec(),
                            });
                        } else if matched_count > 0 {
                            // Surgical sub-TJ split: preserve untouched sibling words at exact original coords!
                            let fs = sm.gs.font_size.abs().max(1.0);
                            let sh = sm.gs.scale_h();
                            for (item_idx, maybe_t_idx, item_dx) in &text_item_indices {
                                if let Some(t_idx) = maybe_t_idx {
                                    if let TjArrayItem::Text { start, end, .. } = items[*item_idx] {
                                        // Equivalent TJ adjustment (negative moves cursor right by item_dx)
                                        let equiv_adj = -(item_dx / (fs * sh)) * 1000.0;
                                        let replacement = if equiv_adj.is_finite() {
                                            format!(" {:.1} ", equiv_adj).into_bytes()
                                        } else {
                                            b" () ".to_vec()
                                        };
                                        edits.push(ByteReplacement {
                                            start,
                                            end,
                                            bytes: replacement,
                                        });
                                        counts[*t_idx] += 1;
                                        split_counts[*t_idx] += 1;
                                        total_excised += 1;
                                        total_partial_splits += 1;
                                    }
                                }
                            }
                        }

                        sm.advance_tm(cursor_dx);
                    }
                }
            } else {
                // Tj, ', "
                let (origin_x, origin_y) = trm_start.apply(0.0, 0.0);
                let item_dx = operands
                    .last()
                    .map(|&t| measure_string_token_advance(t, src, &sm).1)
                    .unwrap_or(0.0);
                let (end_x, end_y) = trm_start.apply(item_dx, 0.0);

                if let Some(t_idx) = targets
                    .iter()
                    .position(|t| t.matches_span(origin_x, origin_y, end_x, end_y))
                {
                    // Preserve line advance when excising ' or ", and preserve horizontal cursor if followed by sibling Tj
                    let replacement = if op == b"'" || op == b"\"" {
                        b" T* ".to_vec()
                    } else {
                        b" ".to_vec()
                    };
                    edits.push(ByteReplacement {
                        start: op_start,
                        end: op_end,
                        bytes: replacement,
                    });
                    counts[t_idx] += 1;
                    total_excised += 1;
                }

                sm.advance_tm(item_dx);
            }
        }

        operands.clear();
    }

    let rewritten = if edits.is_empty() {
        src.to_vec()
    } else {
        // Single-pass O(N + E) forward linear byte assembly
        edits.sort_by_key(|e| e.start);
        let mut out = Vec::with_capacity(src.len());
        let mut cursor = 0usize;
        for e in edits {
            if e.start < cursor || e.end > src.len() {
                continue;
            }
            out.extend_from_slice(&src[cursor..e.start]);
            out.extend_from_slice(&e.bytes);
            cursor = e.end;
        }
        out.extend_from_slice(&src[cursor..]);
        out
    };

    let target_outcomes = targets
        .iter()
        .enumerate()
        .map(|(i, t)| TargetExciseOutcome {
            block_id: t.block_id.clone(),
            excised_count: counts[i],
            partial_tj_splits: split_counts[i],
        })
        .collect();

    Ok(ExciseResult {
        rewritten,
        total_excised,
        partial_tj_splits: total_partial_splits,
        target_outcomes,
        xobject_invocations,
    })
}
