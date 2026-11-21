/** Byte-mode QR (versions 1–5, EC M) for membership numbers. */

const EC_M: Record<number, { blocks: number; dataPerBlock: number; ecPerBlock: number }> = {
  1: { blocks: 1, dataPerBlock: 16, ecPerBlock: 10 },
  2: { blocks: 1, dataPerBlock: 28, ecPerBlock: 16 },
  3: { blocks: 1, dataPerBlock: 44, ecPerBlock: 26 },
  4: { blocks: 2, dataPerBlock: 32, ecPerBlock: 18 },
  5: { blocks: 2, dataPerBlock: 43, ecPerBlock: 24 },
};

const ALIGNMENT: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
};

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  let p = 0;
  while (b > 0) {
    if (b & 1) p ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11d;
    b >>= 1;
  }
  return p;
}

function rsRemainder(data: number[], ecCount: number): number[] {
  const gen = [1];
  let root = 1;
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], root);
    }
    gen.splice(0, gen.length, ...next);
    root = gfMul(root, 2);
  }
  const rest = data.concat(new Array(ecCount).fill(0));
  for (let i = 0; i < data.length; i++) {
    const factor = rest[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) {
      rest[i + j] ^= gfMul(gen[j], factor);
    }
  }
  return rest.slice(data.length);
}

function bitsToBytes(bits: number[]): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let b = 0; b < 8 && i + b < bits.length; b++) v = (v << 1) | bits[i + b];
    if (bits.length - i < 8) v <<= 8 - (bits.length - i);
    bytes.push(v);
  }
  return bytes;
}

function encodeData(text: string, version: number): number[] {
  const data = EC_M[version].blocks * EC_M[version].dataPerBlock;
  const bits: number[] = [];
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  const bytes = Array.from(new TextEncoder().encode(text));
  push(0b0100, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const capacity = data * 8;
  const term = Math.min(4, capacity - bits.length);
  push(0, term);
  while (bits.length % 8 !== 0) bits.push(0);
  const pad = [0b11101100, 0b00010001];
  let p = 0;
  const payload = bitsToBytes(bits);
  while (payload.length < data) payload.push(pad[p++ % 2]);
  return payload.slice(0, data);
}

function sizeOf(version: number): number {
  return 17 + 4 * version;
}

function placeFinders(m: number[][], n: number): void {
  const draw = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const on =
          r === -1 || c === -1 || r === 7 || c === 7
            ? 0
            : r === 0 || c === 0 || r === 6 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        m[rr][cc] = on ? 1 : 0;
      }
    }
  };
  draw(0, 0);
  draw(0, n - 7);
  draw(n - 7, 0);
}

function placeAlignments(m: number[][], version: number): void {
  const n = m.length;
  const coords = ALIGNMENT[version];
  for (const r of coords) {
    for (const c of coords) {
      if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          m[r + dr][c + dc] = Math.max(Math.abs(dr), Math.abs(dc)) !== 1 ? 1 : 0;
        }
      }
    }
  }
}

function placeTiming(m: number[][]): void {
  const n = m.length;
  for (let i = 8; i < n - 8; i++) {
    m[6][i] = i % 2 === 0 ? 1 : 0;
    m[i][6] = i % 2 === 0 ? 1 : 0;
  }
}

function reserved(n: number, r: number, c: number, version: number): boolean {
  if (r <= 8 && c <= 8) return true;
  if (r <= 8 && c >= n - 8) return true;
  if (r >= n - 8 && c <= 8) return true;
  if (r === 6 || c === 6) return true;
  const coords = ALIGNMENT[version];
  for (const ar of coords) {
    for (const ac of coords) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === n - 7) || (ar === n - 7 && ac === 6)) continue;
      if (Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2) return true;
    }
  }
  return false;
}

function maskFn(id: number, r: number, c: number): boolean {
  switch (id) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function formatBits(mask: number): number {
  const data = (0b00 << 3) | mask; // EC M = 00
  let rem = data << 10;
  const gen = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= gen << (i - 10);
  }
  return (data << 10 | rem) ^ 0b101010000010010;
}

function applyFormat(m: number[][], mask: number): void {
  const n = m.length;
  const bits = formatBits(mask);
  const set = (r: number, c: number, i: number) => {
    m[r][c] = (bits >> i) & 1;
  };
  for (let i = 0; i <= 5; i++) set(i, 8, i);
  set(7, 8, 6);
  set(8, 8, 7);
  set(8, 7, 8);
  for (let i = 9; i <= 14; i++) set(8, 14 - i, i);
  for (let i = 0; i <= 7; i++) set(8, n - 1 - i, i);
  for (let i = 8; i <= 14; i++) set(n - 15 + i, 8, i);
}

function zigzag(n: number, version: number): [number, number][] {
  const cells: [number, number][] = [];
  let dirUp = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < n; i++) {
      const row = dirUp ? n - 1 - i : i;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (!reserved(n, row, c, version)) cells.push([row, c]);
      }
    }
    dirUp = !dirUp;
  }
  return cells;
}


export function penalty(m: number[][]): number {
  const n = m.length;
  let score = 0;
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c <= n; c++) {
      if (c < n && m[r][c] === m[r][c - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r <= n; r++) {
      if (r < n && m[r][c] === m[r - 1][c]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }
  const scoreFinderRuns = (read: (idx: number) => number): number => {
    if (n === 0) return 0;
    const vals: number[] = [];
    const lens: number[] = [];
    let cur = read(0);
    let len = 1;
    for (let i = 1; i < n; i++) {
      const v = read(i);
      if (v === cur) len++;
      else {
        vals.push(cur);
        lens.push(len);
        cur = v;
        len = 1;
      }
    }
    vals.push(cur);
    lens.push(len);

    let lineScore = 0;
    for (let i = 0; i <= vals.length - 5; i++) {
      if (vals[i] !== 1) continue;
      const s = lens[i];
      if (
        lens[i + 1] === s &&
        lens[i + 2] === 3 * s &&
        lens[i + 3] === s &&
        lens[i + 4] === s &&
        ((i > 0 && lens[i - 1] >= 4) || (i + 5 < vals.length && lens[i + 5] >= 4))
      ) {
        lineScore += 40;
      }
    }
    return lineScore;
  };
  for (let i = 0; i < n; i++) {
    score += scoreFinderRuns((c) => m[i][c]);
    score += scoreFinderRuns((r) => m[r][i]);
  }
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (m[r][c] === 1) dark++;
    }
  }
  const total = n * n;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
}

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

export function encodeQr(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= 5) {
    const cap = EC_M[version].blocks * EC_M[version].dataPerBlock * 8;
    const need = 4 + (version < 10 ? 8 : 16) + bytes.length * 8;
    if (need <= cap) break;
    version++;
  }
  if (version > 5) throw new Error('QR payload too long');

  const { blocks, dataPerBlock, ecPerBlock } = EC_M[version];
  const data = encodeData(text, version);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < blocks; b++) {
    const chunk = data.slice(b * dataPerBlock, (b + 1) * dataPerBlock);
    dataBlocks.push(chunk);
    ecBlocks.push(rsRemainder(chunk, ecPerBlock));
  }
  const code: number[] = [];
  for (let i = 0; i < dataPerBlock; i++) {
    for (let b = 0; b < blocks; b++) code.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < blocks; b++) code.push(ecBlocks[b][i]);
  }
  const n = sizeOf(version);
  const base = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  placeFinders(base, n);
  placeAlignments(base, version);
  placeTiming(base);
  base[n - 8][8] = 1;

  const cells = zigzag(n, version);
  const bitstream: number[] = [];
  for (const b of code) {
    for (let i = 7; i >= 0; i--) bitstream.push((b >> i) & 1);
  }
  for (let i = 0; i < cells.length; i++) {
    const [r, c] = cells[i];
    base[r][c] = bitstream[i] ?? 0;
  }

  let best: number[][] | null = null;
  let bestScore = Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const cand = base.map((row) => row.slice());
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (reserved(n, r, c, version)) continue;
        if (cand[r][c] < 0) continue;
        if (maskFn(mask, r, c)) cand[r][c] ^= 1;
      }
    }
    applyFormat(cand, mask);
    const s = penalty(cand);
    if (s < bestScore) {
      bestScore = s;
      best = cand;
      bestMask = mask;
    }
  }
  applyFormat(best!, bestMask);
  return {
    size: n,
    modules: best!.map((row) => row.map((v) => v === 1)),
  };
}
