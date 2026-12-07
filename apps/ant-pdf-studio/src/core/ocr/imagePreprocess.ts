/**
 * Pure TypeScript scanned-document preprocessing pipeline for OCR.
 * Operates directly on RGBA pixel arrays (zero external OpenCV WASM bloat, 100% offline).
 */

export interface PreprocessOptions {
  grayscale?: boolean;
  contrastEnhance?: boolean;
  shadowReduce?: boolean;
  denoise?: boolean;
  binarize?: boolean;
  autoDeskew?: boolean;
}

export interface PixelSurface {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface PreprocessResult {
  surface: PixelSurface;
  estimatedSkewDeg: number;
  otsuThreshold: number;
}

/**
 * Computes Otsu's optimal global binarization threshold from a grayscale histogram.
 */
export function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }
  const total = gray.length || 1;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestFirst = 128;
  let bestLast = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar + 1e-6) {
      maxVar = betweenVar;
      bestFirst = t;
      bestLast = t;
    } else if (Math.abs(betweenVar - maxVar) <= 1e-6) {
      bestLast = t;
    }
  }
  return Math.round((bestFirst + bestLast) / 2);
}

/**
 * Estimates small page scan skew (-6° to +6°) via horizontal ink projection variance.
 */
export function estimateSkewAngleDeg(gray: Uint8Array, width: number, height: number, threshold = 160): number {
  if (width < 32 || height < 32) return 0;
  const stepX = Math.max(1, Math.floor(width / 160));
  const stepY = Math.max(1, Math.floor(height / 160));
  const halfH = height / 2;
  const halfW = width / 2;

  let bestAngle = 0;
  let bestScore = -1;

  for (let deg = -6; deg <= 6; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const bins = new Int32Array(Math.ceil(height / stepY) + 4);

    for (let y = 0; y < height; y += stepY) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x += stepX) {
        if (gray[rowOffset + x] < threshold) {
          const ry = Math.round(((x - halfW) * sinA + (y - halfH) * cosA + halfH) / stepY);
          if (ry >= 0 && ry < bins.length) {
            bins[ry]++;
          }
        }
      }
    }

    // Higher variance of horizontal ink density means text lines are sharply aligned horizontally
    let sumSq = 0;
    for (let i = 0; i < bins.length; i++) {
      sumSq += bins[i] * bins[i];
    }
    if (sumSq > bestScore) {
      bestScore = sumSq;
      bestAngle = deg;
    }
  }

  return Math.abs(bestAngle) < 0.5 ? 0 : bestAngle;
}

/**
 * Runs modular OCR image enhancement (grayscale, shadow normalization, contrast stretch,
 * 3x3 median denoise, Otsu binarization, and optional rotation deskew).
 */
export function preprocessImageSurface(
  input: PixelSurface,
  options: PreprocessOptions = {},
): PreprocessResult {
  const { width, height, data } = input;
  const pixelCount = width * height;
  const gray = new Uint8Array(pixelCount);

  // 1. Luminance grayscale extraction
  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    gray[i] = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
  }

  // 2. Shadow reduction via coarse local max illumination normalization
  if (options.shadowReduce) {
    const cell = Math.max(16, Math.round(Math.min(width, height) / 18));
    const gridW = Math.max(1, Math.ceil(width / cell));
    const gridH = Math.max(1, Math.ceil(height / cell));
    const bgGrid = new Uint8Array(gridW * gridH);

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        let maxLum = 128;
        const yEnd = Math.min(height, (gy + 1) * cell);
        const xEnd = Math.min(width, (gx + 1) * cell);
        for (let y = gy * cell; y < yEnd; y += 2) {
          const row = y * width;
          for (let x = gx * cell; x < xEnd; x += 2) {
            if (gray[row + x] > maxLum) maxLum = gray[row + x];
          }
        }
        bgGrid[gy * gridW + gx] = maxLum;
      }
    }

    for (let y = 0; y < height; y++) {
      const gy = Math.min(gridH - 1, Math.floor(y / cell));
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const gx = Math.min(gridW - 1, Math.floor(x / cell));
        const localBg = bgGrid[gy * gridW + gx] || 255;
        gray[row + x] = Math.min(255, Math.round((gray[row + x] * 255) / Math.max(96, localBg)));
      }
    }
  }

  // 3. Contrast stretch (0.1st..99.5th percentile — safe for sparse-ink white document pages!)
  if (options.contrastEnhance) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < pixelCount; i++) hist[gray[i]]++;
    const lowTarget = Math.max(1, Math.floor(pixelCount * 0.001));
    const highTarget = Math.floor(pixelCount * 0.995);
    let acc = 0;
    let lo = 0;
    let hi = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= lowTarget) {
        lo = v;
        break;
      }
    }
    acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= highTarget) {
        hi = v;
        break;
      }
    }
    // Only stretch when there is genuine dynamic range to expand without collapsing ink or paper
    if (hi - lo >= 25 && (lo > 12 || hi < 245)) {
      const span = hi - lo;
      for (let i = 0; i < pixelCount; i++) {
        const stretched = ((gray[i] - lo) * 255) / span;
        gray[i] = stretched < 0 ? 0 : stretched > 255 ? 255 : Math.round(stretched);
      }
    }
  }

  // 4. Fast 3x3 median denoise (removes salt-and-pepper scanner dust while preserving edges)
  if (options.denoise && width >= 3 && height >= 3) {
    const denoised = new Uint8Array(gray);
    const win = new Uint8Array(9);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let k = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const r = (y + dy) * width;
          for (let dx = -1; dx <= 1; dx++) {
            win[k++] = gray[r + x + dx];
          }
        }
        win.sort();
        denoised[y * width + x] = win[4];
      }
    }
    gray.set(denoised);
  }

  const otsuThreshold = computeOtsuThreshold(gray);
  const estimatedSkewDeg = options.autoDeskew
    ? estimateSkewAngleDeg(gray, width, height, otsuThreshold)
    : 0;

  if (options.binarize) {
    for (let i = 0; i < pixelCount; i++) {
      gray[i] = gray[i] < otsuThreshold ? 0 : 255;
    }
  }

  // Write processed grayscale or binarized pixels back into RGBA output surface
  const out = new Uint8ClampedArray(data.length);
  const useGray = Boolean(
    options.grayscale || options.contrastEnhance || options.shadowReduce || options.denoise || options.binarize,
  );
  if (useGray) {
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      const v = gray[i];
      out[p] = v;
      out[p + 1] = v;
      out[p + 2] = v;
      out[p + 3] = 255;
    }
  } else {
    out.set(data);
  }

  return {
    surface: { width, height, data: out },
    estimatedSkewDeg,
    otsuThreshold,
  };
}

/**
 * Applies preprocessing directly onto an HTMLCanvasElement (including deskew rotation if detected).
 */
export function preprocessCanvasForOcr(
  sourceCanvas: HTMLCanvasElement,
  options: PreprocessOptions,
): { canvas: HTMLCanvasElement; estimatedSkewDeg: number; otsuThreshold: number } {
  const work = document.createElement('canvas');
  work.width = sourceCanvas.width;
  work.height = sourceCanvas.height;
  const ctx = work.getContext('2d');
  if (!ctx) {
    return { canvas: sourceCanvas, estimatedSkewDeg: 0, otsuThreshold: 128 };
  }
  ctx.drawImage(sourceCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, work.width, work.height);
  const processed = preprocessImageSurface(
    { width: imgData.width, height: imgData.height, data: imgData.data },
    options,
  );
  const outImg = new ImageData(new Uint8ClampedArray(processed.surface.data), work.width, work.height);
  ctx.putImageData(outImg, 0, 0);

  if (options.autoDeskew && Math.abs(processed.estimatedSkewDeg) >= 0.5) {
    const rotated = document.createElement('canvas');
    rotated.width = work.width;
    rotated.height = work.height;
    const rCtx = rotated.getContext('2d');
    if (rCtx) {
      rCtx.fillStyle = '#ffffff';
      rCtx.fillRect(0, 0, rotated.width, rotated.height);
      rCtx.translate(rotated.width / 2, rotated.height / 2);
      rCtx.rotate((-processed.estimatedSkewDeg * Math.PI) / 180);
      rCtx.drawImage(work, -work.width / 2, -work.height / 2);
      return {
        canvas: rotated,
        estimatedSkewDeg: processed.estimatedSkewDeg,
        otsuThreshold: processed.otsuThreshold,
      };
    }
  }

  return {
    canvas: work,
    estimatedSkewDeg: processed.estimatedSkewDeg,
    otsuThreshold: processed.otsuThreshold,
  };
}
