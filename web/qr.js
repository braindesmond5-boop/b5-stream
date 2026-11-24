// Compact ISO/IEC 18004 QR Code SVG Generator (Byte mode, ECC Level L, Versions 1..6, up to 134 bytes).
// Zero external dependencies — generates crisp, scannable QR SVGs for iPhone & Android Mobile Cam pairing.

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(ecLen);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.copyWithin(0, 1);
    res[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let i = 0; i < ecLen; i++) res[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return Array.from(res);
}

// Version 1..6 ECC Level L parameters: [totalDataBytes, ecBytesPerBlock, blocks, alignmentCenters]
const VER_SPECS = [
  null,
  { size: 21, data: 19,  ec: 7,  blocks: 1, align: [] },
  { size: 25, data: 34,  ec: 10, blocks: 1, align: [6, 18] },
  { size: 29, data: 55,  ec: 15, blocks: 1, align: [6, 22] },
  { size: 33, data: 80,  ec: 20, blocks: 1, align: [6, 26] },
  { size: 37, data: 108, ec: 26, blocks: 1, align: [6, 30] },
  { size: 41, data: 136, ec: 18, blocks: 2, align: [6, 34] }
];

// Format info bits for ECC Level L (01) and Mask 0 (000) -> 0x77C4 (15 bits, MSB first)
const FORMAT_BITS_L_M0 = 0x77c4;

export function buildQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text || "")));
  let ver = 1;
  while (ver <= 6 && bytes.length + 2 > VER_SPECS[ver].data) ver++;
  if (ver > 6) throw new Error("QR URL too long");
  const spec = VER_SPECS[ver];
  const N = spec.size;

  // Build data bit stream: Mode 0100 (Byte), Length (8 bits), Data bytes, Terminator 0000
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, spec.data * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }
  const padCycle = [0xec, 0x11];
  let pi = 0;
  while (dataBytes.length < spec.data) dataBytes.push(padCycle[pi++ % 2]);

  // Split into blocks and interleave data + ECC
  const blockSize = Math.floor(spec.data / spec.blocks);
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataBytes.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ec));
  }
  const finalBytes = [];
  for (let i = 0; i < blockSize; i++) for (const blk of dataBlocks) finalBytes.push(blk[i]);
  for (let i = 0; i < spec.ec; i++) for (const blk of ecBlocks) finalBytes.push(blk[i]);

  const grid = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
  const isFunc = Array.from({ length: N }, () => new Uint8Array(N));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      grid[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if (isFunc[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Reserve format info strips, then place ISO/IEC 18004 Section 7.9 mandatory dark module (N-8, 8)
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { setFunc(8, i, 0); setFunc(i, 8, 0); }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, N - 1 - i, 0);
  }
  for (let i = 0; i < 7; i++) {
    setFunc(N - 1 - i, 8, 0);
  }
  setFunc(N - 8, 8, 1);

  // Place data bits (zigzag right-to-left) with Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  const totalBits = finalBytes.length * 8;
  let upward = true;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < N; step++) {
      const r = upward ? (N - 1 - step) : step;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (finalBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) bit ^= 1;
        grid[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // Write format info (ECC L + Mask 0)
  const fBit = (i) => (FORMAT_BITS_L_M0 >> (14 - i)) & 1;
  const coords1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  const coords2 = [[N-1,8],[N-2,8],[N-3,8],[N-4,8],[N-5,8],[N-6,8],[N-7,8],[8,N-8],[8,N-7],[8,N-6],[8,N-5],[8,N-4],[8,N-3],[8,N-2],[8,N-1]];
  for (let i = 0; i < 15; i++) {
    const b = fBit(i);
    grid[coords1[i][0]][coords1[i][1]] = b;
    grid[coords2[i][0]][coords2[i][1]] = b;
  }

  return grid;
}

export function renderQrSvg(text, sizePx = 176) {
  const grid = buildQrMatrix(text);
  const N = grid.length;
  const quiet = 4; // ISO/IEC 18004 Section 6.3.10 mandatory 4-module quiet zone
  const total = N + quiet * 2;
  let paths = "";
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c] === 1) {
        paths += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#000000">${paths}</g></svg>`;
}
