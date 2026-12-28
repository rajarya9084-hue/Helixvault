import { useMemo, useRef, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { MASK_ID_NT, PRIMER_3, PRIMER_5 } from '../core/dnaCodec';
import { EncodedStrand } from '../core/types';

interface StrandViewerProps {
  strands: EncodedStrand[];
  fileName: string;
  onDownloadFasta: () => void;
}

const ROW_HEIGHT = 44;
const VIEWPORT_HEIGHT = 360;
const OVERSCAN = 6;

const BASE_COLOR: Record<string, string> = {
  A: 'text-emerald-600 dark:text-emerald-400',
  C: 'text-sky-600 dark:text-cyan-400',
  G: 'text-amber-600 dark:text-amber-300',
  T: 'text-rose-600 dark:text-rose-400',
};

function ColorizedBases({ seq }: { seq: string }) {
  return (
    <>
      {seq.split('').map((base, idx) => (
        <span key={idx} className={BASE_COLOR[base] ?? 'text-[var(--hv-text-muted)]'}>
          {base}
        </span>
      ))}
    </>
  );
}

/**
 * High-performance virtualized scrolling viewer for DNA strands.
 * Uses semantic theme tokens + dual-mode base colors for crisp contrast
 * on both light (Clean Lab) and dark themes.
 */
export function StrandViewer({ strands, fileName, onDownloadFasta }: StrandViewerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [roleFilter, setRoleFilter] = useState<'all' | 'data' | 'parity'>('all');
  const [searchIdx, setSearchIdx] = useState('');

  const filtered = useMemo(() => {
    const trimmed = searchIdx.trim();
    const numeric = trimmed !== '' ? Number(trimmed) : null;
    return strands.filter((s) => {
      if (roleFilter === 'data' && s.isParity) return false;
      if (roleFilter === 'parity' && !s.isParity) return false;
      if (numeric !== null && Number.isFinite(numeric)) {
        return String(s.index).includes(trimmed);
      }
      return true;
    });
  }, [strands, roleFilter, searchIdx]);

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
  const endIdx = Math.min(filtered.length, startIdx + visibleCount);
  const visibleRows = filtered.slice(startIdx, endIdx);

  return (
    <section className="glass-panel rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-[var(--hv-border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--hv-text)]">DNA Strand Sequence Inspector</h3>
          <p className="text-xs text-[var(--hv-text-muted)] mt-1 flex flex-wrap items-center gap-2">
            <span>{fileName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{filtered.length.toLocaleString()} shown</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              <span className="text-emerald-600 dark:text-emerald-400">A</span> Adenine{' '}
              <span className="text-sky-600 dark:text-cyan-400">C</span> Cytosine{' '}
              <span className="text-amber-600 dark:text-amber-300">G</span> Guanine{' '}
              <span className="text-rose-600 dark:text-rose-400">T</span> Thymine
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg">
            {(['all', 'data', 'parity'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setRoleFilter(tab);
                  setScrollTop(0);
                  if (scrollRef.current) scrollRef.current.scrollTop = 0;
                }}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap cursor-pointer ${
                  roleFilter === tab
                    ? 'bg-[var(--hv-accent-soft)] text-[var(--hv-accent-text)]'
                    : 'text-[var(--hv-text-muted)] hover:text-[var(--hv-text)]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <label className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[var(--hv-text-subtle)] absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              inputMode="numeric"
              value={searchIdx}
              onChange={(e) => {
                setSearchIdx(e.target.value);
                setScrollTop(0);
                if (scrollRef.current) scrollRef.current.scrollTop = 0;
              }}
              placeholder="Strand #"
              aria-label="Filter by strand index"
              className="pl-8 pr-2.5 py-1.5 w-28 text-xs font-mono bg-[var(--hv-input-bg)] border border-[var(--hv-border)] rounded-lg text-[var(--hv-text)] placeholder:text-[var(--hv-text-subtle)] focus:outline-none focus:border-[var(--hv-accent)]"
            />
          </label>

          <button
            type="button"
            onClick={onDownloadFasta}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[var(--hv-accent-soft)] border border-[var(--hv-accent-border)] text-[var(--hv-accent-text)] hover:brightness-110 text-xs font-medium transition-all whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download FASTA</span>
          </button>
        </div>
      </div>

      {/* Structural legend bar */}
      <div className="px-4 sm:px-5 py-2 bg-[var(--hv-surface-subtle)] border-b border-[var(--hv-border)] text-[11px] font-mono text-[var(--hv-text-muted)] flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-[var(--hv-text-secondary)]">Layout (188 nt):</span>
        <span>[{PRIMER_5.length} nt 5&prime; Primer]</span>
        <span className="text-[var(--hv-accent-text)]">[{MASK_ID_NT} nt Mask ID]</span>
        <span className="text-emerald-600 dark:text-emerald-300">[152 nt Scrambled Header + 32B Payload + CRC-16]</span>
        <span>[{PRIMER_3.length} nt 3&prime; Primer]</span>
      </div>

      {/* Virtualized scrolling viewport */}
      <div
        ref={scrollRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="overflow-y-auto overflow-x-auto bg-[var(--hv-input-bg)]"
        style={{ height: VIEWPORT_HEIGHT }}
      >
        {filtered.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-[var(--hv-text-subtle)]">
            No strands match the current filter.
          </div>
        ) : (
          <div className="relative min-w-[920px]" style={{ height: totalHeight }}>
            {visibleRows.map((strand, offset) => {
              const rowIdx = startIdx + offset;
              const p5 = strand.sequence.slice(0, PRIMER_5.length);
              const mask = strand.sequence.slice(PRIMER_5.length, PRIMER_5.length + MASK_ID_NT);
              const body = strand.sequence.slice(
                PRIMER_5.length + MASK_ID_NT,
                strand.sequence.length - PRIMER_3.length
              );
              const p3 = strand.sequence.slice(strand.sequence.length - PRIMER_3.length);

              return (
                <div
                  key={strand.index}
                  className="absolute left-0 right-0 flex items-center gap-4 px-4 sm:px-5 border-b border-[var(--hv-border)] hover:bg-[var(--hv-surface-hover)] transition-colors"
                  style={{ top: rowIdx * ROW_HEIGHT, height: ROW_HEIGHT }}
                >
                  <div className="w-28 shrink-0 flex items-center gap-2 text-xs font-mono tabular-nums">
                    <span className="text-[var(--hv-text-muted)]">#{String(strand.index).padStart(5, '0')}</span>
                    <span
                      className={
                        strand.isParity
                          ? 'text-amber-600 dark:text-amber-300 font-medium'
                          : 'text-[var(--hv-accent-text)] font-medium'
                      }
                    >
                      {strand.isParity ? 'ECC' : 'DAT'}
                    </span>
                  </div>

                  <div className="w-24 shrink-0 text-[11px] font-mono tabular-nums text-[var(--hv-text-muted)]">
                    GC {strand.gcPercent.toFixed(0)}% · HP {strand.maxHomopolymer}
                  </div>

                  <div className="font-mono text-xs tracking-wider whitespace-nowrap select-all">
                    <span className="text-[var(--hv-text-subtle)]">{p5}</span>
                    <span className="px-1 mx-0.5 bg-[var(--hv-accent-soft)] rounded text-[var(--hv-accent-text)]">{mask}</span>
                    <ColorizedBases seq={body} />
                    <span className="text-[var(--hv-text-subtle)] ml-0.5">{p3}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
