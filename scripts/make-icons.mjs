#!/usr/bin/env node
// Generates the toolbar/store icons (16/32/48/128 PNG) with no dependencies.
// Design: an ink square with a paper-white check mark, in the Markwise tokens (ink oklch 18% 0.014 262,
// paper oklch 99.5% 0.004 250). Neutral on purpose: colour in Markwise means status. Not Crowdmark's logo.
//   node scripts/make-icons.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = 'public/icons';
const BG = [14, 18, 24]; // ink
const FG = [251, 254, 255]; // paper

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Signed distance helpers in unit coordinates (0..1).
function roundedRectDist(x, y, r) {
  const qx = Math.abs(x - 0.5) - (0.5 - r), qy = Math.abs(y - 0.5) - (0.5 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function render(size) {
  const ss = 4; // supersampling
  const buf = Buffer.alloc(size * size * 4);
  const stroke = size <= 16 ? 0.085 : 0.065;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let bg = 0, fg = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      // Chrome Web Store: the 128 px icon is 96 px of artwork inside a 16 px transparent margin.
      const pad = size === 128 ? 16 / 128 : 0, k = 1 / (1 - 2 * pad);
      const u = ((x + (sx + 0.5) / ss) / size - pad) * k, v = ((y + (sy + 0.5) / ss) / size - pad) * k;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      if (roundedRectDist(u, v, 0.22) <= 0) {
        bg++;
        const d = Math.min(segDist(u, v, 0.27, 0.53, 0.43, 0.69), segDist(u, v, 0.43, 0.69, 0.74, 0.33));
        if (d <= stroke) fg++;
      }
    }
    const n = ss * ss, a = bg / n, f = bg ? fg / bg : 0, i = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) buf[i + c] = Math.round(BG[c] * (1 - f) + FG[c] * f);
    buf[i + 3] = Math.round(a * 255);
  }
  return png(size, buf);
}

mkdirSync(OUT, { recursive: true });
for (const s of [16, 32, 48, 128]) {
  writeFileSync(`${OUT}/icon-${s}.png`, render(s));
  console.log(`${OUT}/icon-${s}.png`);
}
