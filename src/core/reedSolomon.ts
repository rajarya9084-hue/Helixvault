/**
 * Systematic Reed-Solomon Erasure Coding over GF(2^8)
 * ---------------------------------------------------------------------------
 * How this works in plain English:
 * - Each byte (0–255) is treated as a number in a finite field GF(2^8) where
 *   addition is XOR and multiplication/division wrap safely inside 0..255.
 * - We group data strands into stripes of `K` strands and generate `M` parity
 *   strands using a systematic Vandermonde matrix (top K rows = identity matrix,
 *   bottom M rows = parity equations).
 * - Because every DNA strand also carries a CRC-16 checksum and fixed primer
 *   framing, damaged or missing strands are flagged as "erasures" (we know
 *   which slots failed).
 * - With `K` surviving strands out of ANY `N = K + M` strands in a stripe,
 *   Gaussian elimination inverts the `K × K` submatrix of surviving rows and
 *   mathematically reconstructs every missing strand byte-for-byte.
 */

// Standard AES / QR / Reed-Solomon primitive polynomial: x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  // Duplicate the table to avoid modulo operations inside inner loops
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

export function gfDiv(a: number, b: number): number {
  if (b === 0) throw new Error('Division by zero in GF(2^8)');
  if (a === 0) return 0;
  return GF_EXP[(GF_LOG[a] + 255 - GF_LOG[b]) % 255];
}

export function gfInv(a: number): number {
  if (a === 0) throw new Error('Inverse of zero in GF(2^8)');
  return GF_EXP[255 - GF_LOG[a]];
}

function gfPow(base: number, exp: number): number {
  if (exp === 0) return 1;
  if (base === 0) return 0;
  return GF_EXP[(GF_LOG[base] * exp) % 255];
}

/**
 * Invert an n × n matrix over GF(2^8) using Gauss-Jordan elimination.
 * Returns null if the matrix is singular (should not happen for distinct Vandermonde rows).
 */
function invertMatrix(matrix: Uint8Array[], n: number): Uint8Array[] | null {
  const aug: Uint8Array[] = new Array(n);
  for (let r = 0; r < n; r++) {
    const row = new Uint8Array(n * 2);
    row.set(matrix[r], 0);
    row[n + r] = 1;
    aug[r] = row;
  }

  for (let col = 0; col < n; col++) {
    // Find a row with a non-zero pivot at or below the diagonal
    let pivot = -1;
    for (let r = col; r < n; r++) {
      if (aug[r][col] !== 0) {
        pivot = r;
        break;
      }
    }
    if (pivot === -1) return null;

    if (pivot !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivot];
      aug[pivot] = tmp;
    }

    // Scale pivot row so diagonal element becomes 1
    const invPivot = gfInv(aug[col][col]);
    const pivotRow = aug[col];
    for (let c = col; c < n * 2; c++) {
      if (pivotRow[c] !== 0) {
        pivotRow[c] = gfMul(pivotRow[c], invPivot);
      }
    }

    // Eliminate column entries in all other rows
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor === 0) continue;
      const targetRow = aug[r];
      for (let c = col; c < n * 2; c++) {
        if (pivotRow[c] !== 0) {
          targetRow[c] ^= gfMul(factor, pivotRow[c]);
        }
      }
    }
  }

  const inverse: Uint8Array[] = new Array(n);
  for (let r = 0; r < n; r++) {
    inverse[r] = aug[r].slice(n);
  }
  return inverse;
}

/**
 * Cache of systematic encoding matrices per (k, m).
 * Matrix has `n = k + m` rows and `k` columns:
 * - First k rows form the identity matrix (data strands stay unmodified).
 * - Last m rows produce the parity strands.
 */
const matrixCache = new Map<string, Uint8Array[]>();

export function getSystematicMatrix(k: number, m: number): Uint8Array[] {
  const key = `${k}:${m}`;
  const cached = matrixCache.get(key);
  if (cached) return cached;

  const n = k + m;
  if (n > 255) {
    throw new Error(`GF(2^8) Reed-Solomon supports at most 255 strands per stripe (got ${n}).`);
  }

  // Build standard Vandermonde matrix V[r][c] = r^c (with row 0 = [1, 0, 0, ...])
  const v: Uint8Array[] = new Array(n);
  for (let r = 0; r < n; r++) {
    const row = new Uint8Array(k);
    for (let c = 0; c < k; c++) {
      row[c] = r === 0 ? (c === 0 ? 1 : 0) : gfPow(r, c);
    }
    v[r] = row;
  }

  // Multiply V on the right by (top k×k of V)^(-1) to make top k rows the identity matrix.
  // Any subset of k rows remains invertible because V is a Vandermonde matrix (MDS property).
  const topInv = invertMatrix(v.slice(0, k), k);
  if (!topInv) {
    throw new Error('Failed to build systematic Reed-Solomon matrix.');
  }

  const sys: Uint8Array[] = new Array(n);
  for (let r = 0; r < n; r++) {
    if (r < k) {
      const id = new Uint8Array(k);
      id[r] = 1;
      sys[r] = id;
    } else {
      const row = new Uint8Array(k);
      for (let c = 0; c < k; c++) {
        let sum = 0;
        for (let j = 0; j < k; j++) {
          if (v[r][j] !== 0 && topInv[j][c] !== 0) {
            sum ^= gfMul(v[r][j], topInv[j][c]);
          }
        }
        row[c] = sum;
      }
      sys[r] = row;
    }
  }

  matrixCache.set(key, sys);
  return sys;
}

/**
 * Compute `m` parity strands (each of length `strandBytes`) for `k` data strands.
 */
export function encodeRsParity(dataStrands: Uint8Array[], k: number, m: number): Uint8Array[] {
  const strandBytes = dataStrands[0].length;
  const sys = getSystematicMatrix(k, m);
  const parity: Uint8Array[] = new Array(m);

  for (let p = 0; p < m; p++) {
    const coeffs = sys[k + p];
    const out = new Uint8Array(strandBytes);
    for (let j = 0; j < k; j++) {
      const c = coeffs[j];
      if (c === 0) continue;
      const src = dataStrands[j];
      for (let b = 0; b < strandBytes; b++) {
        if (src[b] !== 0) {
          out[b] ^= gfMul(c, src[b]);
        }
      }
    }
    parity[p] = out;
  }

  return parity;
}

/**
 * Reconstruct all `k` data strands from a sparse array of `k + m` strands
 * (where `null` indicates a lost or CRC-failed strand).
 *
 * Returns `{ recoveredData, recoveredCount, success }`:
 * - If at least `k` strands survive: perfectly reconstructs all missing data strands!
 * - If fewer than `k` survive: leaves missing data slots filled with zeros and flags `success: false`.
 */
export function decodeRsErasures(
  slots: Array<Uint8Array | null>,
  k: number,
  m: number,
  strandBytes: number
): { recoveredData: Uint8Array[]; recoveredCount: number; success: boolean } {
  // Fast path: check if all k data strands already survived intact
  let missingDataCount = 0;
  for (let i = 0; i < k; i++) {
    if (slots[i] === null) missingDataCount++;
  }
  if (missingDataCount === 0) {
    return {
      recoveredData: slots.slice(0, k) as Uint8Array[],
      recoveredCount: 0,
      success: true,
    };
  }

  // Gather the first k surviving slot indices (mix of data + parity)
  const presentIndices: number[] = [];
  for (let i = 0; i < k + m; i++) {
    if (slots[i] !== null) {
      presentIndices.push(i);
      if (presentIndices.length === k) break;
    }
  }

  // Not enough surviving strands to invert the system -> partial recovery only
  if (presentIndices.length < k) {
    const partial: Uint8Array[] = new Array(k);
    for (let i = 0; i < k; i++) {
      partial[i] = slots[i] ? slots[i]! : new Uint8Array(strandBytes);
    }
    return { recoveredData: partial, recoveredCount: 0, success: false };
  }

  // Build k × k submatrix from the surviving rows and invert it
  const sys = getSystematicMatrix(k, m);
  const subMatrix: Uint8Array[] = presentIndices.map((idx) => sys[idx]);
  const inv = invertMatrix(subMatrix, k);

  if (!inv) {
    const partial: Uint8Array[] = new Array(k);
    for (let i = 0; i < k; i++) {
      partial[i] = slots[i] ? slots[i]! : new Uint8Array(strandBytes);
    }
    return { recoveredData: partial, recoveredCount: 0, success: false };
  }

  // Solve for each missing data strand using the corresponding row of inv
  const recoveredData: Uint8Array[] = new Array(k);
  const presentPayloads = presentIndices.map((idx) => slots[idx]!);

  for (let d = 0; d < k; d++) {
    if (slots[d] !== null) {
      recoveredData[d] = slots[d]!;
      continue;
    }
    const row = inv[d];
    const out = new Uint8Array(strandBytes);
    for (let j = 0; j < k; j++) {
      const c = row[j];
      if (c === 0) continue;
      const src = presentPayloads[j];
      for (let b = 0; b < strandBytes; b++) {
        if (src[b] !== 0) {
          out[b] ^= gfMul(c, src[b]);
        }
      }
    }
    recoveredData[d] = out;
  }

  return {
    recoveredData,
    recoveredCount: missingDataCount,
    success: true,
  };
}
