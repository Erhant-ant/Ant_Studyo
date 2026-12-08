use ant_core::{AntError, AntResult, EngineLimits, Mat6};

/// ISO 32000-1 Graphics & Text parameters saved/restored by `q` / `Q`.
#[derive(Debug, Clone)]
pub struct GraphicsState {
    pub ctm: Mat6,
    pub font_name: Option<String>,
    pub font_size: f64,
    /// `Tc` — Character spacing in unscaled text space units
    pub char_spacing: f64,
    /// `Tw` — Word spacing applied to ASCII space (0x20)
    pub word_spacing: f64,
    /// `Tz` — Horizontal scaling percentage (default 100.0)
    pub horiz_scaling: f64,
    /// `TL` — Text leading
    pub leading: f64,
    /// `Ts` — Text rise
    pub text_rise: f64,
    /// `Tr` — Text rendering mode (0=fill, 3=invisible OCR layer)
    pub render_mode: i32,
}

impl Default for GraphicsState {
    fn default() -> Self {
        Self {
            ctm: Mat6::IDENTITY,
            font_name: None,
            font_size: 12.0,
            char_spacing: 0.0,
            word_spacing: 0.0,
            horiz_scaling: 100.0,
            leading: 0.0,
            text_rise: 0.0,
            render_mode: 0,
        }
    }
}

impl GraphicsState {
    /// Horizontal scaling factor `Tz / 100.0`, clamped safely against degenerate zero/negative values.
    #[inline]
    pub fn scale_h(&self) -> f64 {
        let s = self.horiz_scaling / 100.0;
        if s.is_finite() && s.abs() > 1e-4 {
            s
        } else {
            1.0
        }
    }

    /// Estimates text-space horizontal advance for a run of `glyph_count` glyphs and `space_count` spaces.
    #[inline]
    pub fn estimate_text_advance(&self, glyph_count: usize, space_count: usize) -> f64 {
        let fs = if self.font_size.is_finite() && self.font_size.abs() > 1e-3 {
            self.font_size.abs()
        } else {
            1.0
        };
        let base_em = 0.50;
        let advance = (glyph_count as f64) * (fs * base_em + self.char_spacing)
            + (space_count as f64) * self.word_spacing;
        advance * self.scale_h()
    }

    /// Computes ISO 32000-1 `TJ` numeric adjustment displacement in text space units.
    /// Per ISO 32000-1 Section 9.4.3, a negative number moves the glyph position to the RIGHT.
    #[inline]
    pub fn tj_adjustment_advance(&self, adj_thousandths: f64) -> f64 {
        let fs = if self.font_size.is_finite() && self.font_size.abs() > 1e-3 {
            self.font_size.abs()
        } else {
            1.0
        };
        (-adj_thousandths / 1000.0) * fs * self.scale_h()
    }
}

/// Active PDF Text Object state inside `BT ... ET`.
#[derive(Debug, Clone)]
pub struct TextState {
    pub in_text: bool,
    pub tm: Mat6,
    pub tlm: Mat6,
}

impl Default for TextState {
    fn default() -> Self {
        Self {
            in_text: false,
            tm: Mat6::IDENTITY,
            tlm: Mat6::IDENTITY,
        }
    }
}

/// Combined PDF graphics + text state machine with bounded stack depth.
#[derive(Debug, Default)]
pub struct StateMachine {
    pub gs: GraphicsState,
    pub stack: Vec<GraphicsState>,
    pub text: TextState,
}

impl StateMachine {
    pub fn new() -> Self {
        Self {
            gs: GraphicsState::default(),
            stack: Vec::with_capacity(16),
            text: TextState::default(),
        }
    }

    #[inline]
    pub fn push_gs(&mut self, limits: &EngineLimits) -> AntResult<()> {
        if self.stack.len() >= limits.max_graphics_stack_depth {
            return Err(AntError::GraphicsStackOverflow {
                max_depth: limits.max_graphics_stack_depth,
            });
        }
        self.stack.push(self.gs.clone());
        Ok(())
    }

    #[inline]
    pub fn pop_gs(&mut self) {
        if let Some(prev) = self.stack.pop() {
            self.gs = prev;
        }
    }

    #[inline]
    pub fn begin_text(&mut self) {
        self.text.in_text = true;
        self.text.tm = Mat6::IDENTITY;
        self.text.tlm = Mat6::IDENTITY;
    }

    #[inline]
    pub fn end_text(&mut self) {
        self.text.in_text = false;
    }

    /// Computes combined Text Rendering Matrix `TRM = Tm * CTM` (plus vertical `Ts` rise).
    #[inline]
    pub fn text_rendering_matrix(&self) -> Mat6 {
        let tm_with_rise = if self.gs.text_rise.abs() > 1e-6 {
            self.text
                .tm
                .pre_multiply(Mat6::translation(0.0, self.gs.text_rise))
        } else {
            self.text.tm
        };
        self.gs.ctm.pre_multiply(tm_with_rise)
    }

    /// Effective rendered font size in PDF user-space points (`|Tf| * scale_y(TRM)`).
    #[inline]
    pub fn effective_font_size(&self) -> f64 {
        let trm = self.text_rendering_matrix();
        let fs = self.gs.font_size.abs();
        let eff = if fs > 1e-3 {
            fs * trm.scale_y()
        } else {
            trm.scale_y()
        };
        if eff.is_finite() && eff > 0.5 {
            eff
        } else {
            10.0
        }
    }

    /// Advances the active text matrix `tm` horizontally (without mutating `tlm`!) after showing text.
    #[inline]
    pub fn advance_tm(&mut self, dx_text: f64) {
        if dx_text.is_finite() && dx_text.abs() > 1e-6 {
            self.text.tm = self.text.tm.pre_multiply(Mat6::translation(dx_text, 0.0));
        }
    }
}
