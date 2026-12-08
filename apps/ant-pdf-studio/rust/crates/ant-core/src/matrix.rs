use serde::{Deserialize, Serialize};

/// ISO 32000-1 2D affine transformation matrix `[a, b, c, d, e, f]`.
/// Represents row-vector multiplication:
/// `[x y 1] * [[a, b, 0], [c, d, 0], [e, f, 1]]`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Mat6(pub [f64; 6]);

impl Mat6 {
    pub const IDENTITY: Self = Self([1.0, 0.0, 0.0, 1.0, 0.0, 0.0]);

    #[inline]
    pub fn translation(tx: f64, ty: f64) -> Self {
        Self([1.0, 0.0, 0.0, 1.0, tx, ty])
    }

    /// Computes `m2 * self` following PDF `cm` / `Td` left-multiplication semantics
    /// (`m2` is applied in local space before `self`).
    #[inline]
    pub fn pre_multiply(self, m2: Self) -> Self {
        let m1 = self.0;
        let a = m2.0;
        Self([
            a[0] * m1[0] + a[1] * m1[2],
            a[0] * m1[1] + a[1] * m1[3],
            a[2] * m1[0] + a[3] * m1[2],
            a[2] * m1[1] + a[3] * m1[3],
            a[4] * m1[0] + a[5] * m1[2] + m1[4],
            a[4] * m1[1] + a[5] * m1[3] + m1[5],
        ])
    }

    /// Transforms a 2D point `(x, y)` through this affine matrix.
    #[inline]
    pub fn apply(self, x: f64, y: f64) -> (f64, f64) {
        let m = self.0;
        (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
    }

    /// Returns the horizontal scale factor `hypot(a, b)`.
    #[inline]
    pub fn scale_x(self) -> f64 {
        self.0[0].hypot(self.0[1])
    }

    /// Returns the vertical scale factor `hypot(c, d)`.
    #[inline]
    pub fn scale_y(self) -> f64 {
        self.0[2].hypot(self.0[3])
    }

    /// Returns rotation angle in degrees (`atan2(b, a)`).
    #[inline]
    pub fn rotation_deg(self) -> f64 {
        self.0[1].atan2(self.0[0]).to_degrees()
    }

    /// Guards against NaN/Inf values from malformed PDF streams.
    #[inline]
    pub fn is_finite(self) -> bool {
        self.0.iter().all(|v| v.is_finite())
    }
}

impl Default for Mat6 {
    fn default() -> Self {
        Self::IDENTITY
    }
}

/// Axis-aligned bounding box in PDF user space (points, bottom-left origin).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BBox {
    pub min_x: f64,
    pub max_x: f64,
    pub min_y: f64,
    pub max_y: f64,
}

impl BBox {
    #[inline]
    pub fn from_points(x0: f64, y0: f64, x1: f64, y1: f64) -> Self {
        Self {
            min_x: x0.min(x1),
            max_x: x0.max(x1),
            min_y: y0.min(y1),
            max_y: y0.max(y1),
        }
    }

    #[inline]
    pub fn contains_point(self, x: f64, y: f64) -> bool {
        x >= self.min_x && x <= self.max_x && y >= self.min_y && y <= self.max_y
    }

    #[inline]
    pub fn intersects(self, other: Self) -> bool {
        self.min_x <= other.max_x
            && self.max_x >= other.min_x
            && self.min_y <= other.max_y
            && self.max_y >= other.min_y
    }

    #[inline]
    pub fn width(self) -> f64 {
        (self.max_x - self.min_x).max(0.0)
    }

    #[inline]
    pub fn height(self) -> f64 {
        (self.max_y - self.min_y).max(0.0)
    }
}
