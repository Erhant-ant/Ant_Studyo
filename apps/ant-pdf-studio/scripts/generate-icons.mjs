import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const r = size * 0.22;
  const pad = Math.max(0.5, size * 0.05);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Signed distance for rounded square badge
      const cx = Math.abs(x + 0.5 - size / 2) - (size / 2 - pad - r);
      const cy = Math.abs(y + 0.5 - size / 2) - (size / 2 - pad - r);
      const dist = Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) - r;
      const alpha = Math.max(0, Math.min(1, 0.5 - dist));

      if (alpha <= 0) {
        buf[idx + 3] = 0;
        continue;
      }

      // Rich deep indigo-teal gradient background
      let cr = Math.round(20 + nx * 24 + ny * 10);
      let cg = Math.round(52 + nx * 58 + (1 - ny) * 28);
      let cb = Math.round(115 + (1 - nx) * 55 + ny * 22);

      // Draw crisp white document sheet + coral research accent fold
      const inDoc = nx >= 0.24 && nx <= 0.76 && ny >= 0.18 && ny <= 0.82;
      const inFold = nx >= 0.58 && nx <= 0.76 && ny >= 0.18 && ny <= 0.36;
      const aboveFoldDiag = (nx - 0.58) + (0.36 - ny) > 0.18;

      if (inDoc && !(inFold && aboveFoldDiag)) {
        // Document sheet
        cr = 248;
        cg = 250;
        cb = 253;

        // Folded corner triangle (accent coral-amber)
        if (inFold && !aboveFoldDiag) {
          cr = 234;
          cg = 88;
          cb = 60;
        } else {
          // Stylized text lines + highlighted research line
          const line1 = ny >= 0.36 && ny <= 0.42 && nx >= 0.32 && nx <= 0.54;
          const line2 = ny >= 0.48 && ny <= 0.55 && nx >= 0.32 && nx <= 0.68;
          const line3 = ny >= 0.61 && ny <= 0.67 && nx >= 0.32 && nx <= 0.64;
          const line4 = ny >= 0.71 && ny <= 0.76 && nx >= 0.32 && nx <= 0.52;
          if (line2) {
            // Research highlight bar (amber/coral)
            cr = 245;
            cg = 158;
            cb = 11;
          } else if (line1 || line3 || line4) {
            // Crisp dark slate text lines
            cr = 30;
            cg = 58;
            cb = 95;
          }
        }
      }

      buf[idx] = cr;
      buf[idx + 1] = cg;
      buf[idx + 2] = cb;
      buf[idx + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, size, buf);
}

for (const size of [16, 32, 48, 128]) {
  const png = renderIcon(size);
  const filePath = join(outDir, `icon-${size}.png`);
  writeFileSync(filePath, png);
  console.log(`Generated ${filePath} (${size}x${size}, ${png.length} bytes)`);
}
