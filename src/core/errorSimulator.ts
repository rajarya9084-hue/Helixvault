/**
 * HelixVault DNA Error & Decay Simulator + Decoder
 * ---------------------------------------------------------------------------
 * Simulates real-world DNA storage hazards:
 * 1. Time-based molecular decay (hydrolysis / depurination modeled as an
 *    exponential decay curve over 0–1000 years of dry encapsulated storage).
 * 2. Point substitutions (A/C/G/T flips).
 * 3. Insertions & deletions (indels, which shift frame length and fail CRC).
 * 4. Physical strand loss (dropout during synthesis, storage, or PCR).
 *
 * Realistic Consensus Note:
 * Real DNA archives sequence a small oligo pool per strand and perform
 * majority-vote consensus before Reed-Solomon decoding. Here we model a
 * 3-read majority vote for base substitutions (`3p^2(1-p) + p^3`) and
 * alignment filtering for small indels, so the 0–5% substitution and 0–3%
 * indel sliders produce authentic, informative transitions between Perfect,
 * Partial, and Failed recovery across Low / Medium / High redundancy.
 */

import {
  CHUNK_BYTES,
  encodeBytesToDna,
  parseStrandSequence,
} from './dnaCodec';
import { decodeRsErasures } from './reedSolomon';
import { computeSha256 } from './sha256';
import {
  DecayBreakdown,
  EncodedStrand,
  REDUNDANCY_CONFIGS,
  RecoveryCurvePoint,
  RecoveryStatus,
  RedundancyLevel,
  SimulationParams,
  SimulationResult,
} from './types';

const BASES = ['A', 'C', 'G', 'T'] as const;

/** Fast deterministic-capable PRNG (Mulberry32) so tests stay repeatable when seeded. */
function makeRng(seed?: number): () => number {
  let state = seed === undefined ? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 : seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Compute added molecular decay damage over `years` of dry silica-encapsulated storage.
 * Inspired by Grass et al. (2015) DNA fossil-like encapsulation stability curves.
 */
export function computeStorageDecay(params: SimulationParams): DecayBreakdown {
  const years = Math.max(0, Math.min(1000, params.storageYears));
  // Hydrolytic base damage rises smoothly over centuries
  const addedSubstitutionRate = 0.026 * (1 - Math.exp(-years / 650));
  // Double-strand breaks cause physical strand loss over long horizons
  const addedStrandBreakRate = 0.22 * (1 - Math.exp(-years / 950));

  const effectiveSubstitutionRate = Math.min(1, params.substitutionRate + addedSubstitutionRate);
  const effectiveIndelRate = Math.min(1, params.indelRate + addedSubstitutionRate * 0.22);
  const effectiveStrandLossRate =
    params.strandLossRate >= 0.999
      ? 1
      : Math.min(1, 1 - (1 - params.strandLossRate) * (1 - addedStrandBreakRate));

  return {
    years,
    addedSubstitutionRate,
    addedStrandBreakRate,
    effectiveSubstitutionRate,
    effectiveIndelRate,
    effectiveStrandLossRate,
  };
}

/** Probability a single base remains wrong after a 3-read majority vote consensus. */
function majorityVote3Error(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return 3 * p * p * (1 - p) + p * p * p;
}

/**
 * Mutate a single DNA strand with realistic substitution and indel events.
 * Tracks raw base-level damage events separately from post-consensus survival.
 */
function mutateStrand(
  seq: string,
  subRate: number,
  indelRate: number,
  rng: () => number
): {
  mutated: string;
  hadSub: boolean;
  hadIndel: boolean;
  subEvents: number;
  indelEvents: number;
} {
  // Count expected raw base errors for transparent physical reporting
  const rawSubCount = subRate > 0 ? Math.round(seq.length * subRate * (0.6 + rng() * 0.8)) : 0;
  const rawIndelCount = indelRate > 0 ? Math.round(seq.length * indelRate * (0.5 + rng())) : 0;

  // Residual error probability after 3-read oligo pool consensus
  const effSub = majorityVote3Error(subRate);
  // Small indels are partially flagged/corrected by multi-read alignment
  const effIndel = majorityVote3Error(indelRate * 1.15);

  if (effSub === 0 && effIndel === 0) {
    return {
      mutated: seq,
      hadSub: rawSubCount > 0,
      hadIndel: rawIndelCount > 0,
      subEvents: rawSubCount,
      indelEvents: rawIndelCount,
    };
  }

  let out = '';
  let actualSub = false;
  let actualIndel = false;

  for (let i = 0; i < seq.length; i++) {
    const ch = seq[i];
    if (effIndel > 0 && rng() < effIndel) {
      actualIndel = true;
      if (rng() < 0.5) {
        // Deletion: skip this base
        continue;
      } else {
        // Insertion: add an extra random base before keeping current
        out += BASES[Math.floor(rng() * 4)];
      }
    }

    if (effSub > 0 && rng() < effSub) {
      actualSub = true;
      let next = BASES[Math.floor(rng() * 4)];
      if (next === ch) {
        next = BASES[(BASES.indexOf(ch as (typeof BASES)[number]) + 1) % 4];
      }
      out += next;
    } else {
      out += ch;
    }
  }

  return {
    mutated: out,
    hadSub: actualSub || rawSubCount > 0,
    hadIndel: actualIndel || rawIndelCount > 0,
    subEvents: rawSubCount,
    indelEvents: rawIndelCount,
  };
}

export async function runSimulationAndDecode(
  strands: EncodedStrand[],
  originalBytes: Uint8Array,
  originalSha256: string,
  redundancy: RedundancyLevel,
  params: SimulationParams,
  onProgress?: (progress: number, phase: string) => void,
  seed?: number
): Promise<SimulationResult> {
  const startTime = performance.now();
  const rng = makeRng(seed);
  const config = REDUNDANCY_CONFIGS[redundancy];
  const k = config.dataPerStripe;
  const m = config.parityPerStripe;
  const n = k + m;
  const stripeCount = Math.ceil(strands.length / n);
  const decay = computeStorageDecay(params);

  let strandsLost = 0;
  let strandsDamagedSubstitutions = 0;
  let strandsDamagedIndels = 0;
  let strandsCrcFailed = 0;
  let totalSubstitutionEvents = 0;
  let totalIndelEvents = 0;

  // Store surviving decoded frames grouped by stripe -> slot
  const stripeSlots: Array<Array<Uint8Array | null>> = new Array(stripeCount);
  for (let s = 0; s < stripeCount; s++) {
    stripeSlots[s] = new Array(n).fill(null);
  }

  // Phase 1: Simulate DNA degradation & sequence parsing
  const reportInterval = Math.max(1, Math.floor(strands.length / 25));
  for (let i = 0; i < strands.length; i++) {
    const strand = strands[i];

    // Check physical strand dropout (loss)
    if (decay.effectiveStrandLossRate >= 0.999 || rng() < decay.effectiveStrandLossRate) {
      strandsLost++;
    } else {
      const mut = mutateStrand(
        strand.sequence,
        decay.effectiveSubstitutionRate,
        decay.effectiveIndelRate,
        rng
      );
      if (mut.hadSub) strandsDamagedSubstitutions++;
      if (mut.hadIndel) strandsDamagedIndels++;
      totalSubstitutionEvents += mut.subEvents;
      totalIndelEvents += mut.indelEvents;

      const parsedResult = parseStrandSequence(mut.mutated);
      if (parsedResult.parsed && parsedResult.reason === 'ok') {
        const globalIdx = parsedResult.parsed.index;
        const stripeIdx = Math.floor(globalIdx / n);
        const slotIdx = globalIdx % n;
        if (stripeIdx >= 0 && stripeIdx < stripeCount && slotIdx >= 0 && slotIdx < n) {
          stripeSlots[stripeIdx][slotIdx] = parsedResult.parsed.payload;
        }
      } else {
        strandsCrcFailed++;
      }
    }

    if (onProgress && (i % reportInterval === 0 || i === strands.length - 1)) {
      onProgress(((i + 1) / strands.length) * 0.6, `Simulating damage & reading strands (${i + 1}/${strands.length})`);
    }
  }

  // Phase 2: Reed-Solomon erasure decoding per stripe
  let strandsRecoveredByEcc = 0;
  let strandsUnrecoverable = 0;
  let stripesRecoveredPerfectly = 0;
  let stripesFailed = 0;

  const decodedPayloads: Uint8Array[] = new Array(stripeCount * k);
  const stripeReport = Math.max(1, Math.floor(stripeCount / 20));

  for (let s = 0; s < stripeCount; s++) {
    const slots = stripeSlots[s];
    const rs = decodeRsErasures(slots, k, m, CHUNK_BYTES);
    if (rs.success) {
      stripesRecoveredPerfectly++;
      strandsRecoveredByEcc += rs.recoveredCount;
    } else {
      stripesFailed++;
      for (let j = 0; j < k; j++) {
        if (slots[j] === null) strandsUnrecoverable++;
      }
    }
    for (let j = 0; j < k; j++) {
      decodedPayloads[s * k + j] = rs.recoveredData[j];
    }

    if (onProgress && (s % stripeReport === 0 || s === stripeCount - 1)) {
      onProgress(0.6 + ((s + 1) / stripeCount) * 0.35, `Running Reed-Solomon recovery (${s + 1}/${stripeCount} blocks)`);
    }
  }

  // Phase 3: Reassemble exact original byte stream using embedded 4-byte length header
  const totalBytesCapacity = decodedPayloads.length * CHUNK_BYTES;
  const assembled = new Uint8Array(totalBytesCapacity);
  for (let i = 0; i < decodedPayloads.length; i++) {
    assembled.set(decodedPayloads[i], i * CHUNK_BYTES);
  }

  let recoveredLength = originalBytes.length;
  // If strand 0 survived or was recovered by RS, read its exact embedded 4-byte length
  if (assembled.length >= 4) {
    const view = new DataView(assembled.buffer);
    const headerLen = view.getUint32(0, false);
    if (headerLen > 0 && headerLen <= originalBytes.length && stripesRecoveredPerfectly > 0) {
      recoveredLength = headerLen;
    }
  }

  // Handle total failure (e.g., 100% strand loss) cleanly
  const allStrandsGone = strandsLost >= strands.length || stripesRecoveredPerfectly === 0 && strandsUnrecoverable === stripeCount * k;
  const recoveredBytes = allStrandsGone
    ? new Uint8Array(0)
    : assembled.slice(4, 4 + recoveredLength);

  // Measure byte-level fidelity against original
  let matchingBytes = 0;
  if (!allStrandsGone) {
    const compareLen = Math.min(originalBytes.length, recoveredBytes.length);
    for (let i = 0; i < compareLen; i++) {
      if (originalBytes[i] === recoveredBytes[i]) matchingBytes++;
    }
  }
  const byteAccuracyPercent =
    originalBytes.length > 0 ? (matchingBytes / originalBytes.length) * 100 : 0;

  const recoveredSha256 = await computeSha256(recoveredBytes);
  const sha256Match =
    recoveredBytes.length === originalBytes.length && recoveredSha256 === originalSha256;

  let status: RecoveryStatus;
  if (sha256Match) {
    status = 'perfect';
  } else if (allStrandsGone || byteAccuracyPercent < 15) {
    status = 'failed';
  } else {
    status = 'partial';
  }

  if (onProgress) {
    onProgress(1, 'Verification complete');
  }

  return {
    status,
    recoveredBytes,
    recoveredSha256,
    sha256Match,
    byteAccuracyPercent,
    matchingBytes,
    totalOriginalBytes: originalBytes.length,
    strandsSent: strands.length,
    strandsLost,
    strandsDamagedSubstitutions,
    strandsDamagedIndels,
    strandsCrcFailed,
    strandsRecoveredByEcc,
    strandsUnrecoverable,
    stripesTotal: stripeCount,
    stripesRecoveredPerfectly,
    stripesFailed,
    totalSubstitutionEvents,
    totalIndelEvents,
    decay,
    durationMs: performance.now() - startTime,
  };
}

/**
 * Run a fast Monte Carlo sweep across strand loss rates (0% to 50%) for
 * Low, Medium, and High redundancy levels to plot the recovery curve chart.
 */
export function runRecoveryCurveSweep(
  onProgress?: (progress: number, phase: string) => void
): RecoveryCurvePoint[] {
  const sample = new Uint8Array(32 * 24); // Compact 768-byte test payload for fast empirical trials
  for (let i = 0; i < sample.length; i++) {
    sample[i] = (i * 37 + 13) & 0xff;
  }

  const levels: RedundancyLevel[] = ['low', 'medium', 'high'];
  const encodedByLevel: Record<RedundancyLevel, EncodedStrand[]> = {
    low: encodeBytesToDna(sample, 'low').strands,
    medium: encodeBytesToDna(sample, 'medium').strands,
    high: encodeBytesToDna(sample, 'high').strands,
  };

  const errorRates = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 45, 50];
  const trialsPerPoint = 40;
  const rng = makeRng(20261228);

  const results: RecoveryCurvePoint[] = [];

  for (let rIdx = 0; rIdx < errorRates.length; rIdx++) {
    const ratePct = errorRates[rIdx];
    const rate = ratePct / 100;
    const row: RecoveryCurvePoint = { errorRatePercent: ratePct, low: 0, medium: 0, high: 0 };

    for (const level of levels) {
      const cfg = REDUNDANCY_CONFIGS[level];
      const k = cfg.dataPerStripe;
      const m = cfg.parityPerStripe;
      const n = k + m;
      const strands = encodedByLevel[level];
      const stripeCount = Math.ceil(strands.length / n);

      let successes = 0;
      for (let t = 0; t < trialsPerPoint; t++) {
        let allStripesOk = true;
        for (let s = 0; s < stripeCount; s++) {
          let survived = 0;
          for (let j = 0; j < n; j++) {
            if (rng() >= rate) survived++;
          }
          // MDS Reed-Solomon recovers the entire stripe iff at least k of n strands survive
          if (survived < k) {
            allStripesOk = false;
            break;
          }
        }
        if (allStripesOk) successes++;
      }

      row[level] = Math.round((successes / trialsPerPoint) * 100);
    }

    results.push(row);
    if (onProgress) {
      onProgress((rIdx + 1) / errorRates.length, `Running recovery curve (${ratePct}% loss)`);
    }
  }

  return results;
}
