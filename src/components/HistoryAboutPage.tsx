import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Database,
  FileCode2,
  FlaskConical,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { DEMO_IMAGE_URL } from '../core/demoAssets';
import { HistoryRecord, SelfTestReport } from '../core/types';

interface HistoryAboutPageProps {
  history: HistoryRecord[];
  onReopen: (record: HistoryRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  selfTest: SelfTestReport | null;
  isTesting: boolean;
  onRunSelfTests: () => void;
  isCloudUser: boolean;
  isLoadingHistory: boolean;
  cloudError: string | null;
  onRefreshCloud: () => void;
  pendingLocalRunsCount: number;
  isImportingLocal: boolean;
  onImportLocalRuns: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function HistoryAboutPage({
  history,
  onReopen,
  onDelete,
  onClearAll,
  selfTest,
  isTesting,
  onRunSelfTests,
  isCloudUser,
  isLoadingHistory,
  cloudError,
  onRefreshCloud,
  pendingLocalRunsCount,
  isImportingLocal,
  onImportLocalRuns,
}: HistoryAboutPageProps) {
  const pipelineSteps = [
    {
      step: '01',
      title: 'Binary Chunking',
      desc: 'Any file is split into fixed 32-byte chunks with an exact length header so order and size never drift.',
      icon: FileCode2,
      accent: 'text-[var(--hv-accent-text)] border-[var(--hv-accent-border)]',
    },
    {
      step: '02',
      title: 'DNA Mapping',
      desc: 'Pairs of bits map to A, C, G, T with XOR scrambling and rotating offsets to avoid homopolymers > 3 and keep GC at 40%–60%.',
      icon: Database,
      accent: 'text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
    },
    {
      step: '03',
      title: 'Reed-Solomon ECC',
      desc: 'Algebraic parity strands are added across blocks so entire lost or corrupted molecules can be rebuilt mathematically.',
      icon: ShieldCheck,
      accent: 'text-amber-600 dark:text-amber-300 border-amber-500/30',
    },
    {
      step: '04',
      title: 'Dry Capsule Archive',
      desc: 'Encapsulated DNA sits passively without spinning disks, cooling towers, or decade-by-decade hardware swaps.',
      icon: FlaskConical,
      accent: 'text-[var(--hv-accent-text)] border-[var(--hv-accent-border)]',
    },
    {
      step: '05',
      title: 'Verify & Restore',
      desc: 'Read strands, catch indels via CRC-16, solve erasures with RS, and confirm byte-for-byte fidelity via SHA-256.',
      icon: CheckCircle2,
      accent: 'text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
    },
  ];

  return (
    <div className="space-y-10">
      {/* History Section */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--hv-text)] [text-wrap:balance]">
              Project History &amp; Architecture
            </h1>
            <p className="text-sm text-[var(--hv-text-muted)] mt-2 flex flex-wrap items-center gap-2">
              {isCloudUser ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                  <span>Synced to Supabase (newest first)</span>
                </>
              ) : (
                <span>Past encoding and simulation runs saved locally in your browser via localStorage.</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isCloudUser && (
              <button
                type="button"
                disabled={isLoadingHistory}
                onClick={onRefreshCloud}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--hv-border-strong)] text-xs font-medium text-[var(--hv-text-secondary)] hover:border-[var(--hv-accent-border)] hover:text-[var(--hv-text)] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--hv-border-strong)] text-xs font-medium text-[var(--hv-text-secondary)] hover:border-rose-500/50 hover:text-rose-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Clear All History
              </button>
            )}
          </div>
        </div>

        {/* Cloud error / offline fallback notice */}
        {cloudError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{cloudError}</span>
          </div>
        )}

        {/* First-login localStorage -> Supabase migration prompt */}
        {isCloudUser && pendingLocalRunsCount > 0 && (
          <div className="rounded-xl border border-[var(--hv-accent-border)] bg-[var(--hv-accent-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-[var(--hv-text)]">
                Found {pendingLocalRunsCount} local {pendingLocalRunsCount === 1 ? 'run' : 'runs'} in this browser
              </div>
              <p className="text-xs text-[var(--hv-text-muted)]">
                Import your old localStorage history into your Supabase cloud account. Local copies are cleared after a successful upload.
              </p>
            </div>
            <button
              type="button"
              disabled={isImportingLocal}
              onClick={onImportLocalRuns}
              className="helix-cta flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isImportingLocal ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UploadCloud className="w-3.5 h-3.5" />
              )}
              <span>
                {isImportingLocal
                  ? 'Importing…'
                  : `Import ${pendingLocalRunsCount} ${pendingLocalRunsCount === 1 ? 'Run' : 'Runs'}`}
              </span>
            </button>
          </div>
        )}

        {isLoadingHistory ? (
          <div className="glass-panel rounded-xl p-10 flex items-center justify-center gap-3 text-sm text-[var(--hv-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--hv-accent)]" />
            <span>Loading run history from Supabase…</span>
          </div>
        ) : history.length === 0 ? (
          <div className="glass-panel rounded-xl p-10 text-center space-y-2">
            <div className="text-sm font-semibold text-[var(--hv-text)]">No saved runs yet</div>
            <p className="text-xs text-[var(--hv-text-muted)] max-w-md mx-auto">
              Encode a file, run the error simulator, or click &ldquo;Run Full Demo&rdquo; to automatically record runs here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {history.map((rec) => {
              const dateLabel = new Date(rec.createdAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              const canReopen = Boolean(rec.sampleKind || rec.inlineBase64);

              return (
                <article
                  key={rec.id}
                  className="glass-panel rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className="text-sm sm:text-base font-semibold text-[var(--hv-text)] truncate">
                        {rec.fileName}
                      </h3>
                      <span className="text-xs text-[var(--hv-text-subtle)]">·</span>
                      <span className="text-xs font-mono tabular-nums text-[var(--hv-text-muted)]">
                        {formatSize(rec.fileSize)}
                      </span>
                      <span className="text-xs text-[var(--hv-text-subtle)]">·</span>
                      <span className="text-xs text-[var(--hv-text-muted)]">{dateLabel}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[var(--hv-text-muted)]">
                      <span className="capitalize text-[var(--hv-accent-text)]">{rec.redundancy} ECC</span>
                      <span>·</span>
                      <span>{rec.totalStrands.toLocaleString()} strands</span>
                      <span>·</span>
                      <span>GC {rec.gcPercent.toFixed(1)}%</span>
                      <span>·</span>
                      <span>HP {rec.longestHomopolymer}</span>
                      {rec.simulation && (
                        <>
                          <span>·</span>
                          <span
                            className={
                              rec.simulation.status === 'perfect'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : rec.simulation.status === 'partial'
                                  ? 'text-amber-600 dark:text-amber-300 font-semibold'
                                  : 'text-rose-600 dark:text-rose-400 font-semibold'
                            }
                          >
                            {rec.simulation.status === 'perfect'
                              ? 'Recovered 100% (SHA-256 Match)'
                              : rec.simulation.status === 'partial'
                                ? `Partial (${rec.simulation.byteAccuracyPercent.toFixed(1)}%)`
                                : 'Failed'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReopen(rec)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--hv-accent-soft)] border border-[var(--hv-accent-border)] text-[var(--hv-accent-text)] hover:brightness-110 text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{canReopen ? 'Re-open' : 'Restore Settings'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(rec.id)}
                      aria-label={`Delete ${rec.fileName} from history`}
                      className="p-2 rounded-lg border border-[var(--hv-border)] text-[var(--hv-text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* About Section with Editorial Visual */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-4">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--hv-text)]">
              Why Store Digital Data in DNA?
            </h2>
            <p className="text-sm text-[var(--hv-text-secondary)] leading-relaxed">
              Humanity is generating data faster than silicon factories and water-cooled warehouses can store it. Hard drives wear out every five years, consume continuous electricity, and evaporate millions of liters of clean water for cooling.
            </p>
            <p className="text-sm text-[var(--hv-text-secondary)] leading-relaxed">
              DNA is nature&apos;s archival medium—it has preserved blueprints for life across millennia without a single power cord. Using the exact same four-letter alphabet (<strong>A, C, G, T</strong>), HelixVault demonstrates how files can be encoded into synthetic molecules, protected mathematically with Reed-Solomon codes, and recovered perfectly even after damage.
            </p>
            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-[var(--hv-border)] text-xs">
              <div>
                <div className="text-lg font-bold font-mono text-[var(--hv-accent-text)]">215 PB/g</div>
                <div className="text-[var(--hv-text-muted)] mt-0.5">Theoretical density</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-300">500+ yrs</div>
                <div className="text-[var(--hv-text-muted)] mt-0.5">Dry capsule shelf life</div>
              </div>
              <div>
                <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-300">~0 W</div>
                <div className="text-[var(--hv-text-muted)] mt-0.5">Passive archival power</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] bg-[#071120]">
            <img
              src={DEMO_IMAGE_URL}
              alt="Glowing DNA double helix molecular storage illustration"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* HTML/CSS How It Works Diagram */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[var(--hv-text)]">How HelixVault Works</h2>
          <p className="text-xs text-[var(--hv-text-muted)] mt-1">
            End-to-end molecular storage pipeline executing locally in your browser
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3 items-stretch">
          {pipelineSteps.map((s, idx) => {
            const Icon = s.icon;
            return (
              <div key={s.step} className="relative flex items-stretch gap-2">
                <div className={`glass-panel rounded-xl p-5 flex-1 flex flex-col justify-between gap-3 border ${s.accent}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[var(--hv-text-subtle)]">{s.step}</span>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[var(--hv-text)]">{s.title}</h3>
                    <p className="text-xs text-[var(--hv-text-muted)] leading-relaxed">{s.desc}</p>
                  </div>
                </div>
                {idx < pipelineSteps.length - 1 && (
                  <div className="hidden xl:flex items-center justify-center shrink-0 text-[var(--hv-text-subtle)] -mx-1">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Codec Round-Trip Self-Test Panel */}
      <section className="glass-panel rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--hv-text)]">
              Encoder / Decoder Self-Verification Checks
            </h2>
            <p className="text-xs text-[var(--hv-text-muted)] mt-0.5">
              Automated unit-style tests confirming lossless round-trips, GC/homopolymer limits, Reed-Solomon recovery, and 100% loss handling.
            </p>
          </div>
          <button
            type="button"
            disabled={isTesting}
            onClick={onRunSelfTests}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[var(--hv-border-strong)] hover:border-[var(--hv-accent-border)] text-xs font-medium text-[var(--hv-text)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isTesting ? 'Running Checks…' : 'Run Self-Tests'}</span>
          </button>
        </div>

        {selfTest && (
          <div className="divide-y divide-[var(--hv-border)] border border-[var(--hv-border)] rounded-lg overflow-hidden bg-[var(--hv-input-bg)]">
            {selfTest.checks.map((c) => (
              <div
                key={c.name}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                  )}
                  <span className="font-medium text-[var(--hv-text)]">{c.name}</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[var(--hv-text-muted)] pl-6 sm:pl-0">
                  <span>{c.detail}</span>
                  <span className="text-[var(--hv-text-subtle)]">{c.durationMs.toFixed(1)} ms</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
