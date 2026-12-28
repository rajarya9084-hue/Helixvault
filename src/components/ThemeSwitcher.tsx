import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { THEMES, ThemeId, getThemeDefinition } from '../core/theme';

interface ThemeSwitcherProps {
  activeTheme: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  /** Compact icon/button mode for mobile header or login corner; full mode shows label */
  compact?: boolean;
  /** Align popover menu left or right */
  align?: 'left' | 'right' | 'up';
}

export function ThemeSwitcher({
  activeTheme,
  onSelectTheme,
  compact = false,
  align = 'right',
}: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current = getThemeDefinition(activeTheme);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const popoverPos =
    align === 'up'
      ? 'bottom-full left-0 mb-2'
      : align === 'left'
        ? 'top-full left-0 mt-2'
        : 'top-full right-0 mt-2';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Change color theme"
        className={`flex items-center gap-2 rounded-lg border border-[var(--hv-border)] bg-[var(--hv-surface-subtle)] hover:border-[var(--hv-accent-border)] text-[var(--hv-text-secondary)] hover:text-[var(--hv-text)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hv-accent)] ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'w-full justify-between px-3 py-2 text-xs font-medium'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {current.isDark ? (
            <Moon className="w-3.5 h-3.5 shrink-0 text-[var(--hv-accent)]" />
          ) : (
            <Sun className="w-3.5 h-3.5 shrink-0 text-[var(--hv-accent)]" />
          )}
          {!compact && <span className="truncate">Theme: {current.name}</span>}
          {compact && <span className="hidden sm:inline">{current.name}</span>}
        </span>
        {!compact && <Palette className="w-3.5 h-3.5 shrink-0 text-[var(--hv-text-subtle)]" />}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${popoverPos} z-50 w-60 rounded-xl border border-[var(--hv-border-strong)] bg-[var(--hv-surface-solid)] shadow-2xl p-2 space-y-1`}
        >
          <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--hv-text-subtle)]">
            Choose Workspace Theme
          </div>
          {THEMES.map((theme) => {
            const active = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onSelectTheme(theme.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--hv-accent-soft)] border border-[var(--hv-accent-border)]'
                    : 'border border-transparent hover:bg-[var(--hv-surface-hover)]'
                }`}
              >
                {/* Dual-swatch theme preview */}
                <span
                  className="w-8 h-6 rounded-md border border-slate-500/30 flex items-center justify-center gap-0.5 shrink-0 overflow-hidden"
                  style={{ backgroundColor: theme.previewBg }}
                  aria-hidden="true"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: theme.previewAccent }}
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: theme.previewAccent2 }}
                  />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-[var(--hv-text)] leading-tight">
                    {theme.name}
                  </span>
                  <span className="block text-[11px] text-[var(--hv-text-muted)] truncate mt-0.5">
                    {theme.description}
                  </span>
                </span>

                {active && <Check className="w-3.5 h-3.5 shrink-0 text-[var(--hv-accent)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
