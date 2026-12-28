import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { bytesToDataUrl, isImageFile, isTextFile } from '../core/demoAssets';
import { computeStorageDecay } from '../core/errorSimulator';
import { ThemeDefinition } from '../core/theme';
import {
  EncodedPackage,
  REDUNDANCY_CONFIGS,
  RecoveryCurvePoint,
  SimulationParams,
  SimulationResult,
} from '../core/types';

interface SimulatorPageProps {
  encodedPkg: EncodedPackage | null;
  params: SimulationParams;
  onParamsChange: (next: SimulationParams) => void;
  simResult: SimulationResult | null;
  onRunSimulation: (overrideParams?: SimulationParams) => void;
  isSimulating: boolean;
  progress: number;
  progressPhase: string;
  curveData: RecoveryCurvePoint[] | null;
  isSweeping: boolean;
  sweepProgress: number;
  onRunSweep: () => void;
  onGoToEncoder: () => void;
  onLoadSampleImage: () => void;
  theme: ThemeDefinition;
}

export function SimulatorPage({
  encodedPkg,
  params,
  onParamsChange,
  simResult,
  onRunSimulation,
  isSimulating,
  progress,
  progressPhase,
  curveData,
  isSweeping,
  sweepProgress,
  onRunSweep,
  onGoToEncoder,
  onLoadSampleImage,
  theme,
}: SimulatorPageProps) {
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const decay = useMemo(() => computeStorageDecay(params), [params]);

  const origImgUrl = useMemo(() => {
    if (!encodedPkg || !isImageFile(encodedPkg.fileName, encodedPkg.fileType)) return null;
    return bytesToDataUrl(encodedPkg.originalBytes, encodedPkg.fileType);
  }, [encodedPkg]);

  const recImgUrl = useMemo(() => {
    if (
      !encodedPkg ||
      !simResult ||
      simResult.recoveredBytes.length === 0 ||
      !isImageFile(encodedPkg.fileName, encodedPkg.fileType)
    ) {
      return null;
    }
    return bytesToDataUrl(simResult.recoveredBytes, encodedPkg.fileType);
  }, [encodedPkg, simResult]);

  useEffect(() => {
    setImageLoadFailed(false);
    return () => {
      if (origImgUrl) URL.revokeObjectURL(origImgUrl);
    };
  }, [origImgUrl]);

  useEffect(() => {
    setImageLoadFailed(false);
    return () => {
      if (recImgUrl) URL.revokeObjectURL(recImgUrl);
    };
  }, [recImgUrl]);

  const origText = useMemo(() => {
    if (!encodedPkg || !isTextFile(encodedPkg.fileName, encodedPkg.fileType)) return null;
    try {
      return new TextDecoder('utf-8', { fatal: false }).decode(encodedPkg.originalBytes.slice(0, 2400));
    } catch {
      return null;
    }
  }, [encodedPkg]);

  const recText = useMemo(() => {
    if (!encodedPkg || !simResult || !isTextFile(encodedPkg.fileName, encodedPkg.fileType)) return null;
    if (simResult.recoveredBytes.length === 0) return '';
    try {
      return new TextDecoder('utf-8', { fatal: false }).decode(simResult.recoveredBytes.slice(0, 2400));
    } catch {
      return '';
    }
  }, [encodedPkg, simResult]);

  const handleDownloadRecovered = () => {
    if (!encodedPkg || !simResult || simResult.recoveredBytes.length === 0) return;
    const copy = simResult.recoveredBytes.slice();
    const blob = new Blob([copy.buffer], { type: encodedPkg.fileType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recovered_${encodedPkg.fileName}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!encodedPkg) {
    return (
      <div className="space-y-6">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--hv-text)] [text-wrap:balance]">
            Error &amp; Storage Decay Simulator
          </h1>
          <p className="text-sm sm:text-base text-[var(--hv-text-muted)] mt-2">
            Encode a file first so we can inject realistic mutations, strand loss, and centuries of molecular decay, then verify recovery with Reed-Solomon and SHA-256.
          </p>
        </div>

        <div className="glass-panel rounded-xl p-10 text-center space-y-4">
          <div className="text-base font-semibold text-[var(--hv-text)]">No encoded DNA strands loaded</div>
          <p className="text-sm text-[var(--hv-text-muted)] max-w-md mx-auto">
            Head to the Encoder to upload any file up to 5 MB, or load our sample uncompressed DNA image to watch Reed-Solomon recovery in action immediately.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onLoadSampleImage}
              className="helix-cta px-5 py-2.5 rounded-lg font-semibold text-sm transition-all cursor-pointer"
            >
              Load Sample Image &amp; Encode
            </button>
            <button
              type="button"
              onClick={onGoToEncoder}
              className="px-5 py-2.5 rounded-lg border border-[var(--hv-border-strong)] text-[var(--hv-text-secondary)] hover:text-[var(--hv-text)] text-sm font-medium transition-colors cursor-pointer"
            >
              Go to Encoder
            </button>
          </div>
        </div>
      </div>
    );
  }

  const eccCfg = REDUNDANCY_CONFIGS[encodedPkg.redundancy];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--hv-text)] [text-wrap:balance]">
            Error &amp; Storage Decay Simulator
          </h1>
          <p className="text-sm text-[var(--hv-text-muted)] mt-2 flex flex-wrap items-center gap-2">
            <span>{encodedPkg.fileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{encodedPkg.stats.totalStrands.toLocaleString()} strands</span>
            <span aria-hidden="true">·</span>
            <span>{eccCfg.label} ECC (+{eccCfg.overheadPercent}% parity)</span>
          </p>
        </div>

        <button
          type="button"
          disabled={isSimulating}
          onClick={() => onRunSimulation()}
          className="helix-cta flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm transition-all disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isSimulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
          <span>{isSimulating ? 'Simulating…' : 'Run Simulation & Decode'}</span>
        </button>
      </div>

      {/* Controls + Result Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Damage Sliders Column */}
        <section className="xl:col-span-5 glass-panel rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--hv-text)]">Inject Realistic DNA Damage</h2>
            <button
              type="button"
              onClick={() =>
                onParamsChange({
                  substitutionRate: 0.008,
                  indelRate: 0.003,
                  strandLossRate: 0.1,
                  storageYears: 100,
                })
              }
              className="flex items-center gap-1 text-xs text-[var(--hv-text-muted)] hover:text-[var(--hv-accent-text)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="sub-rate" className="text-[var(--hv-text-secondary)] font-medium">
                  Substitution Error Rate
                </label>
                <span className="font-mono tabular-nums text-[var(--hv-accent-text)]">
                  {(params.substitutionRate * 100).toFixed(2)}%
                </span>
              </div>
              <input
                id="sub-rate"
                type="range"
                min={0}
                max={0.05}
                step={0.001}
                value={params.substitutionRate}
                onChange={(e) =>
                  onParamsChange({ ...params, substitutionRate: Number(e.target.value) })
                }
                className="helix-slider"
              />
              <div className="flex justify-between text-[11px] font-mono text-[var(--hv-text-subtle)]">
                <span>0%</span>
                <span>Base flips (A/C/G/T)</span>
                <span>5.0%</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="indel-rate" className="text-[var(--hv-text-secondary)] font-medium">
                  Insertion &amp; Deletion (Indel) Rate
                </label>
                <span className="font-mono tabular-nums text-amber-600 dark:text-amber-300">
                  {(params.indelRate * 100).toFixed(2)}%
                </span>
              </div>
              <input
                id="indel-rate"
                type="range"
                min={0}
                max={0.03}
                step={0.001}
                value={params.indelRate}
                onChange={(e) => onParamsChange({ ...params, indelRate: Number(e.target.value) })}
                className="helix-slider amber"
              />
              <div className="flex justify-between text-[11px] font-mono text-[var(--hv-text-subtle)]">
                <span>0%</span>
                <span>Shifts strand length (CRC catch)</span>
                <span>3.0%</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="loss-rate" className="text-[var(--hv-text-secondary)] font-medium">
                  Physical Strand Loss Rate
                </label>
                <span className="font-mono tabular-nums text-rose-600 dark:text-rose-300">
                  {(params.strandLossRate * 100).toFixed(1)}%
                </span>
              </div>
              <input
                id="loss-rate"
                type="range"
                min={0}
                max={0.3}
                step={0.005}
                value={Math.min(0.3, params.strandLossRate)}
                onChange={(e) =>
                  onParamsChange({ ...params, strandLossRate: Number(e.target.value) })
                }
                className="helix-slider rose"
              />
              <div className="flex justify-between text-[11px] font-mono text-[var(--hv-text-subtle)]">
                <span>0%</span>
                <span>Missing molecules</span>
                <span>30.0%</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="years-slider" className="text-[var(--hv-text-secondary)] font-medium">
                  Storage Duration
                </label>
                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
                  {params.storageYears} yrs
                </span>
              </div>
              <input
                id="years-slider"
                type="range"
                min={0}
                max={1000}
                step={10}
                value={params.storageYears}
                onChange={(e) =>
                  onParamsChange({ ...params, storageYears: Number(e.target.value) })
                }
                className="helix-slider emerald"
              />
              <div className="flex justify-between text-[11px] font-mono text-[var(--hv-text-subtle)]">
                <span>0 yrs</span>
                <span>Hydrolytic decay model</span>
                <span>1,000 yrs</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--hv-border)] space-y-2">
            <div className="text-xs font-medium text-[var(--hv-text-secondary)]">
              Combined Effective Rates (incl. {params.storageYears}-yr decay)
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div className="bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg p-2.5">
                <div className="text-[var(--hv-text-subtle)] text-[10px]">Substitutions</div>
                <div className="text-[var(--hv-accent-text)] mt-0.5">
                  {(decay.effectiveSubstitutionRate * 100).toFixed(2)}%
                </div>
              </div>
              <div className="bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg p-2.5">
                <div className="text-[var(--hv-text-subtle)] text-[10px]">Indels</div>
                <div className="text-amber-600 dark:text-amber-300 mt-0.5">
                  {(decay.effectiveIndelRate * 100).toFixed(2)}%
                </div>
              </div>
              <div className="bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg p-2.5">
                <div className="text-[var(--hv-text-subtle)] text-[10px]">Total Loss</div>
                <div className="text-rose-600 dark:text-rose-300 mt-0.5">
                  {(decay.effectiveStrandLossRate * 100).toFixed(1)}%
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[var(--hv-text-subtle)] leading-relaxed">
              Consensus note: models a 3-read oligo pool majority vote before CRC-16 checks and Reed-Solomon erasure recovery.
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--hv-border)]">
            <div className="text-xs text-[var(--hv-text-muted)] mb-2">Quick stress tests</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isSimulating}
                onClick={() => {
                  const p = { substitutionRate: 0.008, indelRate: 0.003, strandLossRate: 0.12, storageYears: 100 };
                  onParamsChange(p);
                  onRunSimulation(p);
                }}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-xs font-medium cursor-pointer"
              >
                Recoverable Damage
              </button>
              <button
                type="button"
                disabled={isSimulating}
                onClick={() => {
                  const p = { substitutionRate: 0.015, indelRate: 0.008, strandLossRate: 0.25, storageYears: 500 };
                  onParamsChange(p);
                  onRunSimulation(p);
                }}
                className="px-3 py-1.5 rounded-lg border border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 text-xs font-medium cursor-pointer"
              >
                Partial Damage (500 yr)
              </button>
              <button
                type="button"
                disabled={isSimulating}
                onClick={() => {
                  const p = { substitutionRate: 0, indelRate: 0, strandLossRate: 1.0, storageYears: 0 };
                  onParamsChange(p);
                  onRunSimulation(p);
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
              >
                100% Loss Test
              </button>
            </div>
          </div>
        </section>

        {/* Results & Side-by-Side Column */}
        <section className="xl:col-span-7 space-y-6">
          {isSimulating && (
            <div className="glass-panel rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-[var(--hv-text)] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-[var(--hv-accent)] animate-spin" />
                  <span>{progressPhase || 'Running Web Worker simulation…'}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--hv-accent-text)]">
                  {Math.round(progress * 100)}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[var(--hv-track)] overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.round(progress * 100)}%`,
                    background: 'linear-gradient(90deg, var(--hv-accent), var(--hv-accent-2))',
                  }}
                />
              </div>
            </div>
          )}

          {!simResult && !isSimulating && (
            <div className="glass-panel rounded-xl p-8 text-center space-y-3">
              <div className="text-base font-semibold text-[var(--hv-text)]">Ready to simulate</div>
              <p className="text-sm text-[var(--hv-text-muted)] max-w-md mx-auto">
                Adjust the damage sliders on the left and click &ldquo;Run Simulation &amp; Decode&rdquo; to verify Reed-Solomon repair and SHA-256 integrity.
              </p>
            </div>
          )}

          {simResult && !isSimulating && (
            <>
              {/* Outcome Banner */}
              <div
                className={`rounded-xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  simResult.status === 'perfect'
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : simResult.status === 'partial'
                      ? 'bg-amber-500/10 border-amber-500/35'
                      : 'bg-rose-500/10 border-rose-500/35'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {simResult.status === 'perfect' ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : simResult.status === 'partial' ? (
                    <AlertTriangle className="w-6 h-6 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-6 h-6 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-lg font-bold text-[var(--hv-text)]">
                      {simResult.status === 'perfect'
                        ? 'Recovered Perfectly'
                        : simResult.status === 'partial'
                          ? 'Recovered Partially'
                          : 'Recovery Failed'}
                    </div>
                    <p className="text-xs text-[var(--hv-text-secondary)] mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums">
                        {simResult.byteAccuracyPercent.toFixed(2)}% byte accuracy
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        SHA-256 {simResult.sha256Match ? 'MATCH' : 'MISMATCH'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {simResult.durationMs.toFixed(0)} ms
                      </span>
                    </p>
                  </div>
                </div>

                {simResult.recoveredBytes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadRecovered}
                    className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--hv-surface-solid)] border border-[var(--hv-border-strong)] hover:border-[var(--hv-accent-border)] text-xs font-medium text-[var(--hv-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Recovered</span>
                  </button>
                )}
              </div>

              {/* SHA-256 Comparison */}
              <div className="glass-panel rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-[var(--hv-text-muted)] mb-1">Original SHA-256</div>
                  <code className="font-mono text-[var(--hv-text)] break-all block bg-[var(--hv-input-bg)] rounded-md px-3 py-2 border border-[var(--hv-border)]">
                    {encodedPkg.sha256}
                  </code>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[var(--hv-text-muted)]">Recovered SHA-256</span>
                    <span
                      className={`font-semibold ${
                        simResult.sha256Match
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {simResult.sha256Match ? '✓ Exact Match' : '✕ Mismatch'}
                    </span>
                  </div>
                  <code
                    className={`font-mono break-all block bg-[var(--hv-input-bg)] rounded-md px-3 py-2 border ${
                      simResult.sha256Match
                        ? 'text-emerald-600 dark:text-emerald-300 border-emerald-500/35'
                        : 'text-rose-600 dark:text-rose-300 border-rose-500/35'
                    }`}
                  >
                    {simResult.recoveredSha256}
                  </code>
                </div>
              </div>

              {/* Metrics Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {[
                  {
                    label: 'Strands Lost',
                    val: simResult.strandsLost.toLocaleString(),
                    sub: `of ${simResult.strandsSent.toLocaleString()}`,
                    color: 'text-rose-600 dark:text-rose-300',
                  },
                  {
                    label: 'CRC / Indel Flagged',
                    val: simResult.strandsCrcFailed.toLocaleString(),
                    sub: `${simResult.totalSubstitutionEvents.toLocaleString()} raw flips`,
                    color: 'text-amber-600 dark:text-amber-300',
                  },
                  {
                    label: 'Repaired by ECC',
                    val: simResult.strandsRecoveredByEcc.toLocaleString(),
                    sub: `${simResult.stripesRecoveredPerfectly}/${simResult.stripesTotal} blocks ok`,
                    color: 'text-emerald-600 dark:text-emerald-400',
                  },
                  {
                    label: 'Unrecoverable',
                    val: simResult.strandsUnrecoverable.toLocaleString(),
                    sub: `${simResult.stripesFailed} failed blocks`,
                    color:
                      simResult.strandsUnrecoverable > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[var(--hv-text-secondary)]',
                  },
                ].map((m) => (
                  <div key={m.label} className="glass-panel rounded-xl p-4">
                    <div className="text-[11px] text-[var(--hv-text-muted)]">{m.label}</div>
                    <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${m.color}`}>
                      {m.val}
                    </div>
                    <div className="text-[11px] text-[var(--hv-text-subtle)] mt-0.5">{m.sub}</div>
                  </div>
                ))}
              </div>

              {/* Side-by-Side Comparison */}
              {(origImgUrl || origText !== null) && (
                <div className="glass-panel rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--hv-text)]">
                      Original vs. Recovered Side-by-Side
                    </h3>
                    <span className="text-xs text-[var(--hv-text-muted)]">
                      {simResult.status === 'perfect'
                        ? 'Identical output verified'
                        : 'Damage is directly visible below'}
                    </span>
                  </div>

                  {origImgUrl ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-[var(--hv-text-muted)]">Original Image</div>
                        <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[var(--hv-input-bg)] border border-[var(--hv-border)] flex items-center justify-center">
                          <img
                            src={origImgUrl}
                            alt={`Original ${encodedPkg.fileName}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain [image-rendering:pixelated]"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-[var(--hv-text-muted)]">Recovered Image</div>
                        <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[var(--hv-input-bg)] border border-[var(--hv-border)] flex items-center justify-center">
                          {recImgUrl && !imageLoadFailed ? (
                            <img
                              src={recImgUrl}
                              alt={`Recovered ${encodedPkg.fileName}`}
                              referrerPolicy="no-referrer"
                              onError={() => setImageLoadFailed(true)}
                              className="w-full h-full object-contain [image-rendering:pixelated]"
                            />
                          ) : (
                            <div className="p-4 text-center space-y-2">
                              <ShieldAlert className="w-7 h-7 text-rose-500 dark:text-rose-400 mx-auto" />
                              <div className="text-xs font-medium text-[var(--hv-text-secondary)]">
                                {simResult.status === 'failed'
                                  ? 'No image data survived'
                                  : 'Image header damaged beyond preview'}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-[var(--hv-text-muted)]">Original Text</div>
                        <pre className="h-56 overflow-auto rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border)] p-3.5 text-xs font-mono text-emerald-700 dark:text-emerald-200 whitespace-pre-wrap break-words">
                          {origText}
                        </pre>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-[var(--hv-text-muted)]">Recovered Text</div>
                        <pre className="h-56 overflow-auto rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border)] p-3.5 text-xs font-mono text-[var(--hv-text)] whitespace-pre-wrap break-words">
                          {recText || '[No text data survived 100% strand loss]'}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Monte Carlo Recovery Success vs Error Rate Chart */}
      <section className="glass-panel rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--hv-text)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--hv-accent)]" />
              <span>Recovery Success Rate vs. Strand Loss Rate</span>
            </h2>
            <p className="text-xs text-[var(--hv-text-muted)] mt-1">
              Empirical Monte Carlo curve (40 trials per point × 3 redundancy levels) computed in a Web Worker using real Reed-Solomon block survival thresholds.
            </p>
          </div>
          <button
            type="button"
            disabled={isSweeping}
            onClick={onRunSweep}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[var(--hv-accent-border)] bg-[var(--hv-accent-soft)] text-[var(--hv-accent-text)] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSweeping && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isSweeping
                ? `Running Sweep (${Math.round(sweepProgress * 100)}%)`
                : curveData
                  ? 'Re-run Trials'
                  : 'Run Trial Sweep'}
            </span>
          </button>
        </div>

        <div className="h-[300px] w-full">
          {curveData ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curveData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.chartGrid} />
                <XAxis
                  dataKey="errorRatePercent"
                  stroke={theme.chartAxis}
                  fontSize={12}
                  tickFormatter={(v) => `${v}%`}
                  label={{
                    value: 'Strand Loss Rate',
                    position: 'insideBottom',
                    offset: -5,
                    fill: theme.chartAxis,
                    fontSize: 11,
                  }}
                />
                <YAxis
                  stroke={theme.chartAxis}
                  fontSize={12}
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme.chartTooltipBg,
                    border: `1px solid ${theme.chartTooltipBorder}`,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: theme.chartTooltipText,
                  }}
                  formatter={(value: unknown, name: unknown) => [`${value}%`, String(name)]}
                  labelFormatter={(label) => `Strand loss: ${label}%`}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Line
                  type="monotone"
                  dataKey="low"
                  name="Low (+10% parity)"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="medium"
                  name="Medium (+25% parity)"
                  stroke={theme.previewAccent}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="high"
                  name="High (+50% parity)"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center border border-dashed border-[var(--hv-border-strong)] rounded-lg text-sm text-[var(--hv-text-muted)]">
              {isSweeping
                ? 'Running Monte Carlo trials in Web Worker…'
                : 'Click "Run Trial Sweep" to measure empirical Reed-Solomon recovery curves.'}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
