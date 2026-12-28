/**
 * HelixVault DNA Codec
 * ---------------------------------------------------------------------------
 * Binary-to-DNA strand layout (fixed 188 nucleotides per strand):
 *
 *   [5' Primer: 16 nt] [Mask ID: 4 nt] [Masked Frame: 152 nt (38 bytes)] [3' Primer: 16 nt]
 *
 * Inside the 38-byte frame (before masking):
 *   - Bytes 0..2  : 24-bit global strand index (supports up to 16.7 million strands)
 *   - Byte  3     : Flags (bit 0 = isParity, bits 1..7 reserved)
 *   - Bytes 4..35 : 32-byte payload (data chunk or Reed-Solomon parity bytes)
 *   - Bytes 36..37: CRC-16/CCITT checksum over bytes 0..35
 *
 * Note: The raw input byte stream is prefixed with a 4-byte unsigned file size
 * before splitting into 32-byte chunks, so exact original length is preserved
 * even when the final strand is lost and reconstructed via Reed-Solomon.
 *
 * How homopolymer avoidance & GC balancing work (plain English):
 * - Direct 2-bit mapping (00→A, 01→C, 10→G, 11→T) can create long runs like
 *   "AAAAAAAA" or extreme GC%, which break DNA synthesis and sequencing.
 * - For each strand we test up to 64 deterministic pseudo-random XOR + base
 *   rotation masks (identified by a 4-nt balanced Mask ID stored right after
 *   the 5' primer). We stop as soon as we find one whose FULL 188-nt strand
 *   has GC content between 40%–60% and no homopolymer run longer than 3.
 * - During decoding, we simply look up the 4-nt Mask ID and reverse the XOR
 *   and rotation — 100% lossless and fast.
 */

import { DNA_STORAGE_CONSTANTS } from '../config/sustainabilityModel';
import { encodeRsParity } from './reedSolomon';
import {
  EncodedStrand,
  EncodingStats,
  REDUNDANCY_CONFIGS,
  RedundancyLevel,
} from './types';

export const CHUNK_BYTES = 32;
export const FRAME_BYTES = 38; // 3B index + 1B flags + 32B payload + 2B CRC-16
export const FRAME_NT = FRAME_BYTES * 4; // 152 nt
export const PRIMER_5 = 'ACGTCAGTCATGCGTA'; // 16 nt, 50% GC, max run 1
export const PRIMER_3 = 'TGCAATCGATCAGTAC'; // 16 nt, 50% GC, max run 2
export const MASK_ID_NT = 4;
export const STRAND_LENGTH_NT = PRIMER_5.length + MASK_ID_NT + FRAME_NT + PRIMER_3.length; // 188 nt
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB hard limit

const BASES = ['A', 'C', 'G', 'T'] as const;
const BASE_TO_BITS: Record<string, number> = {
  A: 0,
  C: 1,
  G: 2,
  T: 3,
};

/**
 * Generate 64 strictly balanced 4-mers (exact 50% GC = 2 G/C, max homopolymer ≤ 2)
 * to encode the maskId (0..63) right after the 5' primer without introducing bias.
 */
const MASK_4MERS: string[] = [];
const MASK_4MER_TO_ID = new Map<string, number>();

(() => {
  for (let a = 0; a < 4 && MASK_4MERS.length < 64; a++) {
    for (let b = 0; b < 4 && MASK_4MERS.length < 64; b++) {
      for (let c = 0; c < 4 && MASK_4MERS.length < 64; c++) {
        for (let d = 0; d < 4 && MASK_4MERS.length < 64; d++) {
          const gc =
            (a === 1 || a === 2 ? 1 : 0) +
            (b === 1 || b === 2 ? 1 : 0) +
            (c === 1 || c === 2 ? 1 : 0) +
            (d === 1 || d === 2 ? 1 : 0);
          if (gc !== 2) continue;
          // Also avoid runs of 3 inside the 4-mer itself
          if ((a === b && b === c) || (b === c && c === d)) continue;
          const seq = BASES[a] + BASES[b] + BASES[c] + BASES[d];
          MASK_4MER_TO_ID.set(seq, MASK_4MERS.length);
          MASK_4MERS.push(seq);
        }
      }
    }
  }
})();

export function decodeMaskId(fourMer: string): number | null {
  const id = MASK_4MER_TO_ID.get(fourMer);
  return id === undefined ? null : id;
}

/**
 * Precompute 64 deterministic 38-byte XOR masks using Mulberry32 PRNG.
 * Using precomputed tables makes both encoding and decoding extremely fast.
 */
const XOR_MASKS: Uint8Array[] = new Array(64);
(() => {
  for (let m = 0; m < 64; m++) {
    let state = (0x9e3779b9 ^ ((m + 1) * 0x85ebca6b)) >>> 0;
    const mask = new Uint8Array(FRAME_BYTES);
    for (let i = 0; i < FRAME_BYTES; i++) {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      mask[i] = ((t ^ (t >>> 14)) >>> 0) & 0xff;
    }
    XOR_MASKS[m] = mask;
  }
})();

/** Standard CRC-16/CCITT-FALSE checksum for fast per-strand error detection. */
export function crc16(bytes: Uint8Array, length = bytes.length): number {
  let crc = 0xffff;
  for (let i = 0; i < length; i++) {
    crc ^= bytes[i] << 8;
    for (let b = 0; b < 8; b++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

/** Compute GC% and longest homopolymer run for a DNA string. */
export function analyzeSequence(seq: string): { gcPercent: number; maxHomopolymer: number } {
  if (seq.length === 0) return { gcPercent: 0, maxHomopolymer: 0 };
  let gcCount = 0;
  let maxRun = 1;
  let curRun = 1;
  let prev = seq.charCodeAt(0);
  if (prev === 71 || prev === 67) gcCount++; // 'G' = 71, 'C' = 67

  for (let i = 1; i < seq.length; i++) {
    const ch = seq.charCodeAt(i);
    if (ch === 71 || ch === 67) gcCount++;
    if (ch === prev) {
      curRun++;
      if (curRun > maxRun) maxRun = curRun;
    } else {
      curRun = 1;
      prev = ch;
    }
  }

  return {
    gcPercent: (gcCount / seq.length) * 100,
    maxHomopolymer: maxRun,
  };
}

/**
 * Convert a 38-byte frame + maskId into a 152-nt DNA body using
 * XOR scrambling + rotating 2-bit base mapping:
 *   base[i] = (dibit[i] + i + maskId) % 4
 */
function frameToBodyNt(frame: Uint8Array, maskId: number): string {
  const mask = XOR_MASKS[maskId];
  let out = '';
  let pos = 0;
  for (let byteIdx = 0; byteIdx < FRAME_BYTES; byteIdx++) {
    const b = frame[byteIdx] ^ mask[byteIdx];
    const d0 = (b >>> 6) & 3;
    const d1 = (b >>> 4) & 3;
    const d2 = (b >>> 2) & 3;
    const d3 = b & 3;
    out += BASES[(d0 + pos + maskId) & 3];
    pos++;
    out += BASES[(d1 + pos + maskId) & 3];
    pos++;
    out += BASES[(d2 + pos + maskId) & 3];
    pos++;
    out += BASES[(d3 + pos + maskId) & 3];
    pos++;
  }
  return out;
}

/**
 * Strictly reverse `frameToBodyNt` back into the 38-byte unmasked frame.
 * Returns null if any invalid nucleotide character appears.
 */
export function bodyNtToFrame(body: string, maskId: number): Uint8Array | null {
  if (body.length !== FRAME_NT || maskId < 0 || maskId >= 64) return null;
  const mask = XOR_MASKS[maskId];
  const frame = new Uint8Array(FRAME_BYTES);
  let pos = 0;
  for (let byteIdx = 0; byteIdx < FRAME_BYTES; byteIdx++) {
    let b = 0;
    for (let k = 0; k < 4; k++) {
      const code = BASE_TO_BITS[body[pos]];
      if (code === undefined) return null;
      const dibit = (code - ((pos + maskId) & 3) + 4) & 3;
      b = (b << 2) | dibit;
      pos++;
    }
    frame[byteIdx] = b ^ mask[byteIdx];
  }
  return frame;
}

/**
 * Pack a 32-byte payload + header + CRC-16, choose the best scrambling mask
 * from 0..63 so GC stays in [40%, 60%] and longest homopolymer <= 3.
 */
function encodeSingleStrand(
  globalIndex: number,
  isParity: boolean,
  stripeIndex: number,
  slotIndex: number,
  payload: Uint8Array
): EncodedStrand {
  const frame = new Uint8Array(FRAME_BYTES);
  frame[0] = (globalIndex >>> 16) & 0xff;
  frame[1] = (globalIndex >>> 8) & 0xff;
  frame[2] = globalIndex & 0xff;
  frame[3] = isParity ? 1 : 0;
  frame.set(payload, 4);

  const checksum = crc16(frame, 36);
  frame[36] = (checksum >>> 8) & 0xff;
  frame[37] = checksum & 0xff;

  let bestMaskId = 0;
  let bestSeq = '';
  let bestGc = 50;
  let bestMaxRun = 999;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let maskId = 0; maskId < 64; maskId++) {
    const body = frameToBodyNt(frame, maskId);
    const fullSeq = PRIMER_5 + MASK_4MERS[maskId] + body + PRIMER_3;
    const { gcPercent, maxHomopolymer } = analyzeSequence(fullSeq);

    // Ideal biochemical target achieved: stop immediately for fast large-file encoding
    if (maxHomopolymer <= 3 && gcPercent >= 40 && gcPercent <= 60) {
      return {
        index: globalIndex,
        isParity,
        stripeIndex,
        slotIndex,
        maskId,
        gcPercent,
        maxHomopolymer,
        sequence: fullSeq,
      };
    }

    // Fallback penalty if none hit strict ideal (extremely rare)
    const gcPenalty = gcPercent < 40 ? (40 - gcPercent) * 2 : gcPercent > 60 ? (gcPercent - 60) * 2 : 0;
    const runPenalty = maxHomopolymer > 3 ? (maxHomopolymer - 3) * 18 : 0;
    const score = gcPenalty + runPenalty + Math.abs(gcPercent - 50) * 0.1;

    if (score < bestScore) {
      bestScore = score;
      bestMaskId = maskId;
      bestSeq = fullSeq;
      bestGc = gcPercent;
      bestMaxRun = maxHomopolymer;
    }
  }

  return {
    index: globalIndex,
    isParity,
    stripeIndex,
    slotIndex,
    maskId: bestMaskId,
    gcPercent: bestGc,
    maxHomopolymer: bestMaxRun,
    sequence: bestSeq,
  };
}

export interface DecodedStrandFrame {
  index: number;
  isParity: boolean;
  payload: Uint8Array;
  crcValid: boolean;
}

/**
 * Parse a received (potentially mutated) DNA strand string back into its
 * header + payload bytes, flagging length mismatches (indels), primer errors,
 * or CRC-16 failures.
 */
export function parseStrandSequence(seq: string): {
  parsed: DecodedStrandFrame | null;
  reason: 'ok' | 'indel' | 'primer' | 'mask' | 'crc';
} {
  if (seq.length !== STRAND_LENGTH_NT) {
    return { parsed: null, reason: 'indel' };
  }

  const p5 = seq.slice(0, PRIMER_5.length);
  const p3 = seq.slice(seq.length - PRIMER_3.length);
  // Allow at most 1 mismatch in each primer when locating boundaries? Strict check catches corruption early
  // while Reed-Solomon erasure decoding repairs the entire strand cleanly.
  if (p5 !== PRIMER_5 || p3 !== PRIMER_3) {
    return { parsed: null, reason: 'primer' };
  }

  const maskMer = seq.slice(PRIMER_5.length, PRIMER_5.length + MASK_ID_NT);
  const maskId = decodeMaskId(maskMer);
  if (maskId === null) {
    return { parsed: null, reason: 'mask' };
  }

  const body = seq.slice(PRIMER_5.length + MASK_ID_NT, seq.length - PRIMER_3.length);
  const frame = bodyNtToFrame(body, maskId);
  if (!frame) {
    return { parsed: null, reason: 'mask' };
  }

  const expectedCrc = (frame[36] << 8) | frame[37];
  const actualCrc = crc16(frame, 36);
  if (expectedCrc !== actualCrc) {
    return { parsed: null, reason: 'crc' };
  }

  const index = (frame[0] << 16) | (frame[1] << 8) | frame[2];
  const isParity = (frame[3] & 1) === 1;
  const payload = frame.slice(4, 36);

  return {
    parsed: { index, isParity, payload, crcValid: true },
    reason: 'ok',
  };
}

/**
 * Encode raw file bytes into DNA strands with systematic Reed-Solomon stripes.
 */
export function encodeBytesToDna(
  rawBytes: Uint8Array,
  redundancy: RedundancyLevel,
  onProgress?: (progress: number, phase: string) => void
): { strands: EncodedStrand[]; stats: EncodingStats; dataStrandCount: number } {
  const startTime = performance.now();
  if (rawBytes.length === 0) {
    throw new Error('Cannot encode an empty file (0 bytes).');
  }
  if (rawBytes.length > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File exceeds the 5 MB browser simulator limit.`);
  }

  const config = REDUNDANCY_CONFIGS[redundancy];
  const k = config.dataPerStripe;
  const m = config.parityPerStripe;
  const n = k + m;

  // Prefix raw data with its exact 4-byte file size (big-endian)
  const prefixed = new Uint8Array(4 + rawBytes.length);
  const view = new DataView(prefixed.buffer);
  view.setUint32(0, rawBytes.length, false);
  prefixed.set(rawBytes, 4);

  const rawChunkCount = Math.ceil(prefixed.length / CHUNK_BYTES);
  // Pad to full stripes of K data strands so every RS block is uniform
  const stripeCount = Math.ceil(rawChunkCount / k);
  const totalDataStrands = stripeCount * k;
  const totalStrands = stripeCount * n;

  const strands: EncodedStrand[] = new Array(totalStrands);
  let totalGc = 0;
  let minGc = 100;
  let maxGc = 0;
  let longestHomopolymer = 0;

  let reportInterval = Math.max(1, Math.floor(stripeCount / 30));

  for (let s = 0; s < stripeCount; s++) {
    const dataPayloads: Uint8Array[] = new Array(k);

    for (let j = 0; j < k; j++) {
      const dataIdx = s * k + j;
      const payload = new Uint8Array(CHUNK_BYTES);
      const start = dataIdx * CHUNK_BYTES;
      if (start < prefixed.length) {
        const end = Math.min(prefixed.length, start + CHUNK_BYTES);
        payload.set(prefixed.subarray(start, end), 0);
      }
      dataPayloads[j] = payload;

      const globalIndex = s * n + j;
      const encoded = encodeSingleStrand(globalIndex, false, s, j, payload);
      strands[globalIndex] = encoded;

      totalGc += encoded.gcPercent;
      if (encoded.gcPercent < minGc) minGc = encoded.gcPercent;
      if (encoded.gcPercent > maxGc) maxGc = encoded.gcPercent;
      if (encoded.maxHomopolymer > longestHomopolymer) {
        longestHomopolymer = encoded.maxHomopolymer;
      }
    }

    // Generate M Reed-Solomon parity strands across this stripe
    const parityPayloads = encodeRsParity(dataPayloads, k, m);
    for (let p = 0; p < m; p++) {
      const globalIndex = s * n + k + p;
      const encoded = encodeSingleStrand(globalIndex, true, s, k + p, parityPayloads[p]);
      strands[globalIndex] = encoded;

      totalGc += encoded.gcPercent;
      if (encoded.gcPercent < minGc) minGc = encoded.gcPercent;
      if (encoded.gcPercent > maxGc) maxGc = encoded.gcPercent;
      if (encoded.maxHomopolymer > longestHomopolymer) {
        longestHomopolymer = encoded.maxHomopolymer;
      }
    }

    if (onProgress && (s % reportInterval === 0 || s === stripeCount - 1)) {
      onProgress((s + 1) / stripeCount, `Encoding block ${s + 1} of ${stripeCount}`);
    }
  }

  const totalBases = totalStrands * STRAND_LENGTH_NT;
  const theoreticalTotalBytes = totalBases / 4; // 2 bits per nucleotide
  const densityRatio = rawBytes.length / theoreticalTotalBytes;
  const effectiveBytesPerGram = DNA_STORAGE_CONSTANTS.theoreticalBytesPerGram * densityRatio;
  const totalOverheadIncludingFramingPercent =
    ((theoreticalTotalBytes - rawBytes.length) / rawBytes.length) * 100;

  return {
    strands,
    dataStrandCount: totalDataStrands,
    stats: {
      totalStrands,
      dataStrands: totalDataStrands,
      parityStrands: stripeCount * m,
      totalBases,
      gcPercent: totalGc / totalStrands,
      minGcPercent: minGc,
      maxGcPercent: maxGc,
      longestHomopolymer,
      densityBytesPerGram: effectiveBytesPerGram,
      theoreticalDensityBytesPerGram: DNA_STORAGE_CONSTANTS.theoreticalBytesPerGram,
      redundancyOverheadPercent: (m / k) * 100,
      totalOverheadIncludingFramingPercent,
      encodingDurationMs: performance.now() - startTime,
      chunkBytes: CHUNK_BYTES,
      strandLengthNt: STRAND_LENGTH_NT,
      stripeCount,
      dataPerStripe: k,
      parityPerStripe: m,
    },
  };
}

/**
 * Format all encoded strands into standard bioinformatics FASTA format.
 */
export function buildFastaBlob(fileName: string, strands: EncodedStrand[], redundancy: RedundancyLevel): Blob {
  const chunks: string[] = [];
  const safeName = fileName.replace(/\s+/g, '_');
  const batchSize = 500;
  let buffer = '';

  for (let i = 0; i < strands.length; i++) {
    const s = strands[i];
    const role = s.isParity ? 'PARITY' : 'DATA';
    buffer += `>HelixVault|file=${safeName}|idx=${s.index}|stripe=${s.stripeIndex}|slot=${s.slotIndex}|role=${role}|ecc=${redundancy}|gc=${s.gcPercent.toFixed(1)}|hp=${s.maxHomopolymer}\n${s.sequence}\n`;
    if ((i + 1) % batchSize === 0) {
      chunks.push(buffer);
      buffer = '';
    }
  }
  if (buffer.length > 0) {
    chunks.push(buffer);
  }

  return new Blob(chunks, { type: 'text/plain;charset=utf-8' });
}
