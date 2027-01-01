'use strict';

/*
 * Erzeugt build/icon.png (512x512) aus der Pixel-Art-Katze in app.js.
 * Aufruf:  npm run icon
 * Die Katze wird dabei direkt aus app.js gelesen, damit es nur eine Quelle gibt.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const SIZE = 512;

/* ---------- Katze aus app.js lesen ---------- */
function readCatFromApp() {
  const src = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  const rowsMatch = src.match(/const CAT_ROWS = \[([\s\S]*?)\];/);
  if (!rowsMatch) throw new Error('CAT_ROWS nicht in app.js gefunden');
  const rows = [];
  rowsMatch[1].replace(/'([^']*)'/g, (_, r) => { rows.push(r); return ''; });

  const palMatch = src.match(/const PALETTE = \{([\s\S]*?)\};/);
  if (!palMatch) throw new Error('PALETTE nicht in app.js gefunden');
  const palette = {};
  palMatch[1].replace(/([a-z]):\s*'(#[0-9a-fA-F]{6})'/g, (_, k, hex) => {
    palette[k] = hexToRgb(hex);
    return '';
  });

  return { rows, palette };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* ---------- Zeichnen auf RGBA-Puffer ---------- */
function makeCanvas(size) {
  return { w: size, h: size, px: new Uint8Array(size * size * 4) };
}

function setPx(c, x, y, rgb, a) {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return;
  const i = (y * c.w + x) * 4;
  const alpha = a === undefined ? 1 : a;
  const sa = alpha;
  const da = c.px[i + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  for (let k = 0; k < 3; k++) {
    c.px[i + k] = Math.round((rgb[k] * sa + c.px[i + k] * da * (1 - sa)) / outA);
  }
  c.px[i + 3] = Math.round(outA * 255);
}

function fillRect(c, x, y, w, h, rgb, a) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPx(c, xx, yy, rgb, a);
  }
}

function fillRoundRect(c, x, y, w, h, r, rgb, a) {
  const x0 = x, y0 = y, x1 = x + w, y1 = y + h;
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const cx = xx < x0 + r ? x0 + r : xx >= x1 - r ? x1 - r - 1 : xx;
      const cy = yy < y0 + r ? y0 + r : yy >= y1 - r ? y1 - r - 1 : yy;
      const dx = xx - cx, dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(c, xx, yy, rgb, a);
    }
  }
}

/* ---------- PNG schreiben ---------- */
let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(c) {
  const stride = c.w * 4 + 1;
  const raw = Buffer.alloc(stride * c.h);
  for (let y = 0; y < c.h; y++) {
    raw[y * stride] = 0;
    Buffer.from(c.px.buffer, y * c.w * 4, c.w * 4).copy(raw, y * stride + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(c.w, 0);
  ihdr.writeUInt32BE(c.h, 4);
  ihdr[8] = 8;  // 8 Bit pro Kanal
  ihdr[9] = 6;  // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- Icon zusammensetzen ---------- */
function build() {
  const { rows, palette } = readCatFromApp();
  const c = makeCanvas(SIZE);

  const ink = [0x4a, 0x32, 0x26];
  const cream = [0xf3, 0xe3, 0xc3];
  const cream2 = [0xec, 0xd7, 0xae];

  // Hintergrund: abgerundete Karte mit dunklem Rand und hellem Innenfeld
  fillRoundRect(c, 20, 20, SIZE - 40, SIZE - 40, 104, ink);
  fillRoundRect(c, 40, 40, SIZE - 80, SIZE - 80, 86, cream);
  fillRoundRect(c, 62, 62, SIZE - 124, SIZE - 124, 68, cream2, 0.6);

  // Katze
  const scale = 16;
  const artW = rows[0].length * scale;
  const artH = rows.length * scale;
  const ox = Math.round((SIZE - artW) / 2);
  const oy = Math.round((SIZE - artH) / 2) + 6;

  // Schatten
  fillRoundRect(c, ox + 40, oy + artH - 30, artW - 80, 26, 12, ink, 0.18);

  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      const rgb = palette[ch];
      if (!rgb) continue;
      fillRect(c, ox + x * scale, oy + y * scale, scale, scale, rgb);
    }
  }

  // Herz oben rechts
  const heart = ['h.h', 'hhh', '.h.'];
  const hs = 13;
  const hx = 404, hy = 76;
  for (let y = 0; y < heart.length; y++) {
    for (let x = 0; x < heart[y].length; x++) {
      if (heart[y][x] === 'h') fillRect(c, hx + x * hs, hy + y * hs, hs, hs, [0xe5, 0x6b, 0x7a]);
    }
  }

  const out = path.join(ROOT, 'build', 'icon.png');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, encodePng(c));
  console.log('Icon geschrieben:', path.relative(ROOT, out), '(' + SIZE + 'x' + SIZE + ')');
}

build();
