use ant_core::{AntError, AntResult, BBox, EngineLimits, Mat6};
use serde::{Deserialize, Serialize};
use smallvec::SmallVec;

use crate::state::StateMachine;
use crate::tokenizer::{
    count_hex_string_glyphs, count_literal_string_glyphs, parse_tj_array_items,
    tokenize_content_stream, TjArrayItem, Token, TokenKind,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TextOperatorKind {
    Tj,
    TJ,
    SingleQuote,
    DoubleQuote,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextOperatorSpan {
    pub kind: TextOperatorKind,
    pub start_byte: usize,
    pub end_byte: usize,
    pub origin_x: f64,
    pub origin_y: f64,
    pub end_x: f64,
    pub end_y: f64,
    pub bbox: BBox,
    pub font_name: Option<String>,
    pub font_size: f64,
    pub rotation_deg: f64,
    pub render_mode: i32,
    pub glyph_count: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct XObjectInvocation {
    pub resource_name: String,
    pub start_byte: usize,
    pub end_byte: usize,
    pub ctm: [f64; 6],
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamAnalysis {
    pub input_bytes: usize,
    pub token_count: usize,
    pub operator_count: usize,
    pub text_object_count: usize,
    pub text_operators: Vec<TextOperatorSpan>,
    pub xobject_invocations: Vec<XObjectInvocation>,
    pub has_rotated_text: bool,
    pub has_invisible_text: bool,
    pub warnings: Vec<String>,
}

/// Applies non-text-showing graphics/text state operators cleanly onto `StateMachine`.
pub(crate) fn apply_state_operator(
    op: &[u8],
    operands: &[Token],
    src: &[u8],
    sm: &mut StateMachine,
    limits: &EngineLimits,
) -> AntResult<bool> {
    let num_at = |idx: usize| -> f64 { operands.get(idx).map(|t| t.num_val).unwrap_or(0.0) };

    match op {
        b"q" => {
            sm.push_gs(limits)?;
            Ok(true)
        }
        b"Q" => {
            sm.pop_gs();
            Ok(true)
        }
        b"cm" if operands.len() >= 6 => {
            let m = Mat6([
                num_at(0),
                num_at(1),
                num_at(2),
                num_at(3),
                num_at(4),
                num_at(5),
            ]);
            if m.is_finite() {
                sm.gs.ctm = sm.gs.ctm.pre_multiply(m);
            }
            Ok(true)
        }
        b"BT" => {
            sm.begin_text();
            Ok(true)
        }
        b"ET" => {
            sm.end_text();
            Ok(true)
        }
        b"Tf" if operands.len() >= 2 => {
            let name_tok = operands[operands.len() - 2];
            if name_tok.kind == TokenKind::Name {
                sm.gs.font_name =
                    Some(String::from_utf8_lossy(name_tok.as_bytes(src)).into_owned());
            }
            let sz = operands[operands.len() - 1].num_val;
            if sz.is_finite() {
                sm.gs.font_size = sz;
            }
            Ok(true)
        }
        b"Tc" if !operands.is_empty() => {
            let v = num_at(operands.len() - 1);
            if v.is_finite() {
                sm.gs.char_spacing = v;
            }
            Ok(true)
        }
        b"Tw" if !operands.is_empty() => {
            let v = num_at(operands.len() - 1);
            if v.is_finite() {
                sm.gs.word_spacing = v;
            }
            Ok(true)
        }
        b"Tz" if !operands.is_empty() => {
            let v = num_at(operands.len() - 1);
            if v.is_finite() {
                sm.gs.horiz_scaling = v;
            }
            Ok(true)
        }
        b"TL" if !operands.is_empty() => {
            let v = num_at(operands.len() - 1);
            if v.is_finite() {
                sm.gs.leading = v;
            }
            Ok(true)
        }
        b"Ts" if !operands.is_empty() => {
            let v = num_at(operands.len() - 1);
            if v.is_finite() {
                sm.gs.text_rise = v;
            }
            Ok(true)
        }
        b"Tr" if !operands.is_empty() => {
            let v = num_at(operands.len() - 1);
            if v.is_finite() {
                sm.gs.render_mode = v as i32;
            }
            Ok(true)
        }
        b"Tm" if sm.text.in_text && operands.len() >= 6 => {
            let m = Mat6([
                num_at(0),
                num_at(1),
                num_at(2),
                num_at(3),
                num_at(4),
                num_at(5),
            ]);
            if m.is_finite() {
                sm.text.tm = m;
                sm.text.tlm = m;
            }
            Ok(true)
        }
        b"Td" | b"TD" if sm.text.in_text && operands.len() >= 2 => {
            let tx = num_at(operands.len() - 2);
            let ty = num_at(operands.len() - 1);
            if tx.is_finite() && ty.is_finite() {
                if op == b"TD" {
                    sm.gs.leading = -ty;
                }
                sm.text.tlm = sm.text.tlm.pre_multiply(Mat6::translation(tx, ty));
                sm.text.tm = sm.text.tlm;
            }
            Ok(true)
        }
        b"T*" if sm.text.in_text => {
            sm.text.tlm = sm
                .text
                .tlm
                .pre_multiply(Mat6::translation(0.0, -sm.gs.leading));
            sm.text.tm = sm.text.tlm;
            Ok(true)
        }
        _ => Ok(false),
    }
}

/// Computes glyph count and text-space horizontal advance for a single `Tj`/`'`/`"` string operand.
pub(crate) fn measure_string_token_advance(
    tok: Token,
    src: &[u8],
    sm: &StateMachine,
) -> (usize, f64) {
    let raw = tok.as_bytes(src);
    let (glyphs, spaces) = match tok.kind {
        TokenKind::String => count_literal_string_glyphs(raw),
        TokenKind::Hex => count_hex_string_glyphs(raw),
        _ => (0, 0),
    };
    (glyphs, sm.gs.estimate_text_advance(glyphs, spaces))
}

/// Analyzes a decompressed PDF content stream and extracts exact operator spans,
/// font/rotation/render-mode diagnostics, and Form XObject (`Do`) invocations.
pub fn analyze_content_stream(src: &[u8], limits: &EngineLimits) -> AntResult<StreamAnalysis> {
    let tokens = tokenize_content_stream(src, limits)?;
    let mut sm = StateMachine::new();
    let mut operands: SmallVec<[Token; 8]> = SmallVec::new();

    let mut operator_count = 0usize;
    let mut text_object_count = 0usize;
    let mut text_operators = Vec::new();
    let mut xobject_invocations = Vec::new();
    let mut has_rotated_text = false;
    let mut has_invisible_text = false;
    let mut warnings = Vec::new();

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
        if op == b"BT" {
            text_object_count += 1;
        }

        if apply_state_operator(op, &operands, src, &mut sm, limits)? {
            operands.clear();
            continue;
        }

        // Detect Form/Image XObject invocation (`Do`)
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
                // ISO 32000-1 Table 109: aw ac string " sets Tw=aw, Tc=ac, moves to next line, shows string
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

            let kind = match op {
                b"Tj" => TextOperatorKind::Tj,
                b"TJ" => TextOperatorKind::TJ,
                b"'" => TextOperatorKind::SingleQuote,
                _ => TextOperatorKind::DoubleQuote,
            };

            let start_byte = operands.first().map(|t| t.start).unwrap_or(tok.start);
            let end_byte = tok.end;
            let trm_start = sm.text_rendering_matrix();
            let (origin_x, origin_y) = trm_start.apply(0.0, 0.0);
            let font_size = sm.effective_font_size();
            let rot = trm_start.rotation_deg();
            if rot.abs() > 1.0 {
                has_rotated_text = true;
            }
            if sm.gs.render_mode == 3 {
                has_invisible_text = true;
            }

            let mut total_glyphs = 0usize;
            let mut total_dx_text = 0.0f64;

            if kind == TextOperatorKind::TJ {
                if let Some(&arr_tok) = operands.last() {
                    if arr_tok.kind == TokenKind::Array {
                        let items = parse_tj_array_items(src, arr_tok.start, arr_tok.end, limits)?;
                        for item in items {
                            match item {
                                TjArrayItem::Text {
                                    glyph_count,
                                    space_count,
                                    ..
                                } => {
                                    total_glyphs += glyph_count;
                                    total_dx_text +=
                                        sm.gs.estimate_text_advance(glyph_count, space_count);
                                }
                                TjArrayItem::Adjustment { value, .. } => {
                                    total_dx_text += sm.gs.tj_adjustment_advance(value);
                                }
                            }
                        }
                    }
                }
            } else if let Some(&str_tok) = operands.last() {
                let (g, dx) = measure_string_token_advance(str_tok, src, &sm);
                total_glyphs = g;
                total_dx_text = dx;
            }

            let (end_x, end_y) = trm_start.apply(total_dx_text, 0.0);
            let (top_x, top_y) = trm_start.apply(0.0, sm.gs.font_size.abs().max(1.0) * 0.85);
            let (top_end_x, top_end_y) =
                trm_start.apply(total_dx_text, sm.gs.font_size.abs().max(1.0) * 0.85);

            let min_x = origin_x.min(end_x).min(top_x).min(top_end_x);
            let max_x = origin_x.max(end_x).max(top_x).max(top_end_x);
            let min_y = origin_y.min(end_y).min(top_y).min(top_end_y);
            let max_y = origin_y.max(end_y).max(top_y).max(top_end_y);

            text_operators.push(TextOperatorSpan {
                kind,
                start_byte,
                end_byte,
                origin_x,
                origin_y,
                end_x,
                end_y,
                bbox: BBox {
                    min_x,
                    max_x,
                    min_y,
                    max_y,
                },
                font_name: sm.gs.font_name.clone(),
                font_size,
                rotation_deg: rot,
                render_mode: sm.gs.render_mode,
                glyph_count: total_glyphs,
            });

            sm.advance_tm(total_dx_text);
        }

        operands.clear();
    }

    if !sm.stack.is_empty() {
        warnings.push(format!(
            "Unbalanced graphics state stack: {} unclosed 'q' operator(s).",
            sm.stack.len()
        ));
    }

    Ok(StreamAnalysis {
        input_bytes: src.len(),
        token_count: tokens.len(),
        operator_count,
        text_object_count,
        text_operators,
        xobject_invocations,
        has_rotated_text,
        has_invisible_text,
        warnings,
    })
}
