export type RedundancyLevel = 'low' | 'medium' | 'high';

export interface RedundancyConfig {
  id: RedundancyLevel;
  label: string;
  dataPerStripe: number;
  parityPerStripe: number;
  overheadPercent: number;
  description: string;
}

export const REDUNDANCY_CONFIGS: Record<RedundancyLevel, RedundancyConfig> = {
  low: {
    id: 'low',
    label: 'Low',
    dataPerStripe: 20,
    parityPerStripe: 2,
    overheadPercent: 10,
    description: 'Recovers up to 2 lost or corrupted strands per 22-strand block.',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    dataPerStripe: 16,
    parityPerStripe: 4,
    overheadPercent: 25,
    description: 'Balanced protection: recovers up to 4 lost or corrupted strands per 20-strand block.',
  },
  high: {
    id: 'high',
    label: 'High',
    dataPerStripe: 12,
    parityPerStripe: 6,
    overheadPercent: 50,
    description: 'Archive-grade: recovers up to 6 lost or corrupted strands per 18-strand block.',
  },
};

export interface EncodedStrand {
  index: number;
  isParity: boolean;
  stripeIndex: number;
  slotIndex: number;
  maskId: number;
  gcPercent: number;
  maxHomopolymer: number;
  sequence: string; // Full strand: 5' primer + maskId(4nt) + inner(152nt) + 3' primer = 188 nt
}

export interface EncodingStats {
  totalStrands: number;
  dataStrands: number;
  parityStrands: number;
  totalBases: number;
  gcPercent: number;
  minGcPercent: number;
  maxGcPercent: number;
  longestHomopolymer: number;
  /** Effective information density in bytes per gram compared to 215 PB/g theoretical DNA */
  densityBytesPerGram: number;
  theoreticalDensityBytesPerGram: number;
  /** Total redundancy + framing overhead percentage vs raw payload bytes */
  redundancyOverheadPercent: number;
  totalOverheadIncludingFramingPercent: number;
  encodingDurationMs: number;
  chunkBytes: number;
  strandLengthNt: number;
  stripeCount: number;
  dataPerStripe: number;
  parityPerStripe: number;
}

export interface EncodedPackage {
  fileName: string;
  fileType: string;
  fileSize: number;
  sha256: string;
  redundancy: RedundancyLevel;
  strands: EncodedStrand[];
  stats: EncodingStats;
  /** Original raw bytes for side-by-side comparison and checksum checks */
  originalBytes: Uint8Array;
  createdAt: string;
}

export interface SimulationParams {
  substitutionRate: number; // 0 to 0.05 (0% to 5%)
  indelRate: number; // 0 to 0.03 (0% to 3%)
  strandLossRate: number; // 0 to 1.0 (0% to 30% slider, 100% edge-case test supported)
  storageYears: number; // 0 to 1000
}

export interface DecayBreakdown {
  years: number;
  addedSubstitutionRate: number;
  addedStrandBreakRate: number;
  effectiveSubstitutionRate: number;
  effectiveIndelRate: number;
  effectiveStrandLossRate: number;
}

export type RecoveryStatus = 'perfect' | 'partial' | 'failed';

export interface SimulationResult {
  status: RecoveryStatus;
  recoveredBytes: Uint8Array;
  recoveredSha256: string;
  sha256Match: boolean;
  byteAccuracyPercent: number;
  matchingBytes: number;
  totalOriginalBytes: number;
  strandsSent: number;
  strandsLost: number;
  strandsDamagedSubstitutions: number;
  strandsDamagedIndels: number;
  strandsCrcFailed: number;
  strandsRecoveredByEcc: number;
  strandsUnrecoverable: number;
  stripesTotal: number;
  stripesRecoveredPerfectly: number;
  stripesFailed: number;
  totalSubstitutionEvents: number;
  totalIndelEvents: number;
  decay: DecayBreakdown;
  durationMs: number;
}

export interface RecoveryCurvePoint {
  errorRatePercent: number;
  low: number;
  medium: number;
  high: number;
}

export type AppPage = 'encoder' | 'simulator' | 'sustainability' | 'history';

export interface HistoryRecord {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
  redundancy: RedundancyLevel;
  totalStrands: number;
  totalBases: number;
  gcPercent: number;
  longestHomopolymer: number;
  originalSha256: string;
  simulation?: {
    params: SimulationParams;
    status: RecoveryStatus;
    sha256Match: boolean;
    byteAccuracyPercent: number;
    strandsRecoveredByEcc: number;
    strandsUnrecoverable: number;
  };
  /** Small demo/sample files can be flagged so Re-open restores exact live bytes */
  sampleKind?: 'demo-text' | 'demo-image';
  /** Optional base64 payload saved only for tiny files (< 16 KB) within localStorage budget */
  inlineBase64?: string;
}

export interface SelfTestCheck {
  name: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

export interface SelfTestReport {
  allPassed: boolean;
  checks: SelfTestCheck[];
  totalDurationMs: number;
}
