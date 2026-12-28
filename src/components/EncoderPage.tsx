import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileCode2,
  Loader2,
  Upload,
} from 'lucide-react';
import { MAX_FILE_SIZE_BYTES, buildFastaBlob } from '../core/dnaCodec';
import {
  EncodedPackage,
  REDUNDANCY_CONFIGS,
  RedundancyLevel,
} from '../core/types';
import { StrandViewer } from './StrandViewer';

interface EncoderPageProps {
  encodedPkg: EncodedPackage | null;
  redundancy: RedundancyLevel;
  onRedundancyChange: (level: RedundancyLevel) => void;
  onEncodeFile: (fileName: string, fileType: string, bytes: Uint8Array, redundancy: RedundancyLevel) => void;
  isEncoding: boolean;
  progress: number;
  progressPhase: string;
  errorMessage: string | null;
  onClearError: () => void;
  onGoToSimulator: () => void;
  onLoadSample: (kind: 'image' | 'text') => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDensity(bytesPerGram: number): string {
  const pbPerGram = bytesPerGram / 1024 ** 5;
  return `${pbPerGram.toFixed(1)} PB/g`;
}

export function EncoderPage({
  encodedPkg,
  redundancy,
  onRedundancyChange,
  onEncodeFile,
  isEncoding,
  progress,
  progressPhase,
  errorMessage,
  onClearError,
  onGoToSimulator,
  onLoadSample,
}: EncoderPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError || errorMessage;

  const handleSelectedFile = async (file: File | undefined) => {
    setLocalError(null);
    onClearError();
    if (!file) return;

    if (file.size === 0) {
      setLocalError('This file is empty (0 bytes). Upload a file containing at least 1 byte to encode into DNA.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setLocalError(
        `"${file.name}" is ${formatBytes(file.size)}, which exceeds the 5.00 MB browser simulator limit.`
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      onEncodeFile(file.name, file.type || 'application/octet-stream', bytes, redundancy);
    } catch {
      setLocalError('Could not read the selected file in this browser.');
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleSelectedFile(file);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleSelectedFile(file);
    e.target.value = '';
  };

  const handleDownloadFasta = () => {
    if (!encodedPkg) return;
    const blob = buildFastaBlob(encodedPkg.fileName, encodedPkg.strands, encodedPkg.redundancy);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const baseName = encodedPkg.fileName.replace(/\.[^.]+$/, '') || 'helixvault';
    a.href = url;
    a.download = `${baseName}_${encodedPkg.redundancy}.fasta`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--hv-text)] [text-wrap:balance]">
            Encode Any File Into Synthetic DNA
          </h1>
          <p className="text-sm sm:text-base text-[var(--hv-text-muted)] mt-2 leading-relaxed">
            Convert raw bytes into biochemically balanced A, C, G, T strands with rotating scrambling, primer framing, and Reed-Solomon parity protection—all inside a Web Worker.
          </p>
        </div>
        {encodedPkg && !isEncoding && (
          <button
            type="button"
            onClick={onGoToSimulator}
            className="helix-cta flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Simulate Errors</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Upload + Redundancy Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            onClick={() => !isEncoding && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isEncoding) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            aria-label="Upload a file up to 5 MB to encode into DNA"
            className={`glass-panel flex-1 rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all cursor-pointer min-h-[240px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hv-accent)] ${
              isDragging
                ? 'border-[var(--hv-accent)] bg-[var(--hv-accent-soft)]'
                : 'hover:border-[var(--hv-accent-border)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              onChange={onInputChange}
              className="hidden"
              disabled={isEncoding}
            />

            {isEncoding ? (
              <div className="w-full max-w-sm space-y-4">
                <Loader2 className="w-9 h-9 text-[var(--hv-accent)] animate-spin mx-auto" />
                <div>
                  <div className="text-base font-semibold text-[var(--hv-text)]">Encoding to DNA Strands…</div>
                  <div className="text-xs font-mono text-[var(--hv-text-muted)] mt-1">{progressPhase}</div>
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--hv-track)] overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${Math.round(progress * 100)}%`,
                      background: 'linear-gradient(90deg, var(--hv-accent), var(--hv-accent-2))',
                    }}
                  />
                </div>
                <div className="text-xs font-mono tabular-nums text-[var(--hv-accent-text)]">
                  {Math.round(progress * 100)}%
                </div>
              </div>
            ) : (
              <>
                <div className="w-12 h-12 rounded-xl bg-[var(--hv-accent-soft)] border border-[var(--hv-accent-border)] flex items-center justify-center mb-4">
                  <Upload className="w-5 h-5 text-[var(--hv-accent)]" />
                </div>
                <div className="text-base font-semibold text-[var(--hv-text)]">
                  Drop any file here, or click to browse
                </div>
                <p className="text-xs text-[var(--hv-text-muted)] mt-1.5 max-w-md">
                  Images, text, PDFs, audio, or binary archives up to 5 MB. Nothing leaves your browser.
                </p>

                {encodedPkg && (
                  <div className="mt-5 pt-4 border-t border-[var(--hv-border)] w-full max-w-md flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[var(--hv-text-secondary)]">
                    <FileCode2 className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                    <span className="font-medium truncate max-w-[200px]">{encodedPkg.fileName}</span>
                    <span aria-hidden="true" className="text-[var(--hv-text-subtle)]">·</span>
                    <span className="font-mono tabular-nums text-[var(--hv-text-muted)]">
                      {formatBytes(encodedPkg.fileSize)}
                    </span>
                    <span aria-hidden="true" className="text-[var(--hv-text-subtle)]">·</span>
                    <span className="font-mono text-[var(--hv-text-muted)] truncate max-w-[140px]">
                      {encodedPkg.fileType}
                    </span>
                  </div>
                )}

                <div
                  className="mt-5 flex flex-wrap items-center justify-center gap-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onLoadSample('image')}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--hv-border-strong)] text-xs font-medium text-[var(--hv-text-secondary)] hover:border-[var(--hv-accent-border)] hover:text-[var(--hv-accent-text)] transition-colors cursor-pointer"
                  >
                    Load Sample Image
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadSample('text')}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--hv-border-strong)] text-xs font-medium text-[var(--hv-text-secondary)] hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                  >
                    Load Sample Text
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Reed-Solomon Redundancy Selector */}
        <div className="lg:col-span-5 glass-panel rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--hv-text)]">Reed-Solomon Error Correction</h2>
            <p className="text-xs text-[var(--hv-text-muted)] mt-1">
              Adds parity strands across each block so the original file survives lost or mutated strands. Changing this re-encodes the active file immediately.
            </p>

            <div className="mt-4 space-y-2.5" role="radiogroup" aria-label="Redundancy level">
              {(['low', 'medium', 'high'] as RedundancyLevel[]).map((level) => {
                const cfg = REDUNDANCY_CONFIGS[level];
                const active = redundancy === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isEncoding}
                    onClick={() => onRedundancyChange(level)}
                    className={`w-full text-left p-3.5 rounded-lg border transition-all cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[var(--hv-accent-soft)] border-[var(--hv-accent-border)] text-[var(--hv-text)]'
                        : 'bg-[var(--hv-input-bg)] border-[var(--hv-border)] text-[var(--hv-text-secondary)] hover:border-[var(--hv-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{cfg.label}</span>
                      <span className="text-xs font-mono tabular-nums text-[var(--hv-accent-text)]">
                        +{cfg.overheadPercent}% parity ({cfg.dataPerStripe}+{cfg.parityPerStripe})
                      </span>
                    </div>
                    <p className="text-xs text-[var(--hv-text-muted)] mt-1">{cfg.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--hv-border)] text-xs text-[var(--hv-text-muted)] flex flex-wrap items-center justify-between gap-2">
            <span>Chunk: 32 bytes/strand</span>
            <span className="font-mono">2-bit rotating + 64 XOR masks</span>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {activeError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3.5 flex items-start gap-3 text-sm text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">{activeError}</div>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              onClearError();
            }}
            className="text-xs font-medium text-rose-600 dark:text-rose-300 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Live Encoding Telemetry */}
      {encodedPkg ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              {
                label: 'Total Strands',
                value: encodedPkg.stats.totalStrands.toLocaleString(),
                sub: `${encodedPkg.stats.dataStrands.toLocaleString()} data · ${encodedPkg.stats.parityStrands.toLocaleString()} ECC`,
                tone: 'text-[var(--hv-text)]',
              },
              {
                label: 'Total Bases',
                value: encodedPkg.stats.totalBases.toLocaleString(),
                sub: `${encodedPkg.stats.strandLengthNt} nt / strand`,
                tone: 'text-[var(--hv-accent-text)]',
              },
              {
                label: 'GC Content',
                value: `${encodedPkg.stats.gcPercent.toFixed(2)}%`,
                sub: `Target 40%–60%`,
                tone:
                  encodedPkg.stats.gcPercent >= 40 && encodedPkg.stats.gcPercent <= 60
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-300',
              },
              {
                label: 'Max Homopolymer',
                value: `${encodedPkg.stats.longestHomopolymer} nt`,
                sub: encodedPkg.stats.longestHomopolymer <= 3 ? 'Pass (≤ 3 limit)' : 'Relaxed fallback',
                tone:
                  encodedPkg.stats.longestHomopolymer <= 3
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-300',
              },
              {
                label: 'Effective Density',
                value: formatDensity(encodedPkg.stats.densityBytesPerGram),
                sub: 'Ref: 215 PB/g theoretical',
                tone: 'text-[var(--hv-accent-text)]',
              },
              {
                label: 'Parity Overhead',
                value: `${encodedPkg.stats.redundancyOverheadPercent.toFixed(1)}%`,
                sub: `${encodedPkg.stats.totalOverheadIncludingFramingPercent.toFixed(0)}% incl. primers/CRC`,
                tone: 'text-amber-600 dark:text-amber-300',
              },
            ].map((metric) => (
              <div key={metric.label} className="glass-panel rounded-xl p-4 flex flex-col justify-between">
                <div className="text-xs font-medium text-[var(--hv-text-muted)]">{metric.label}</div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-2 ${metric.tone}`}>
                  {metric.value}
                </div>
                <div className="text-[11px] text-[var(--hv-text-subtle)] mt-1 truncate">{metric.sub}</div>
              </div>
            ))}
          </div>

          {/* SHA-256 fingerprint line */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border)] text-xs">
            <span className="text-[var(--hv-text-muted)] shrink-0">Original File SHA-256 Checksum</span>
            <code className="font-mono text-emerald-600 dark:text-emerald-300 break-all">{encodedPkg.sha256}</code>
          </div>

          <StrandViewer
            strands={encodedPkg.strands}
            fileName={encodedPkg.fileName}
            onDownloadFasta={handleDownloadFasta}
          />
        </>
      ) : (
        <div className="glass-panel-subtle rounded-xl p-8 text-center">
          <div className="text-sm font-medium text-[var(--hv-text-secondary)]">No file encoded yet</div>
          <p className="text-xs text-[var(--hv-text-subtle)] mt-1 max-w-md mx-auto">
            Upload a file above or click &ldquo;Load Sample Image&rdquo; to inspect balanced A/C/G/T DNA strands and download them as FASTA.
          </p>
        </div>
      )}
    </div>
  );
}
