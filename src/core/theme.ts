/**
 * HelixVault Theme Definitions & Persistence
 * Supports 3 curated dark scientific themes plus a crisp Light Mode ("Clean Lab").
 */

export type ThemeId = 'bio-navy' | 'clean-lab' | 'emerald-forest' | 'solar-amber';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
  previewAccent2: string;
  /** Chart palette tuned for legibility in this theme */
  chartGrid: string;
  chartAxis: string;
  chartTooltipBg: string;
  chartTooltipBorder: string;
  chartTooltipText: string;
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'bio-navy',
    name: 'Bio Navy',
    description: 'Deep navy with cyan & emerald accents',
    isDark: true,
    previewBg: '#050911',
    previewSurface: '#0c1626',
    previewAccent: '#22d3ee',
    previewAccent2: '#10b981',
    chartGrid: 'rgba(148,163,184,0.12)',
    chartAxis: '#94a3b8',
    chartTooltipBg: '#08111f',
    chartTooltipBorder: 'rgba(34,211,238,0.35)',
    chartTooltipText: '#e2e8f0',
  },
  {
    id: 'clean-lab',
    name: 'Clean Lab',
    description: 'Bright clinical light mode with crisp slate',
    isDark: false,
    previewBg: '#f3f6fb',
    previewSurface: '#ffffff',
    previewAccent: '#0284c7',
    previewAccent2: '#059669',
    chartGrid: 'rgba(15,23,42,0.1)',
    chartAxis: '#475569',
    chartTooltipBg: '#ffffff',
    chartTooltipBorder: 'rgba(2,132,199,0.3)',
    chartTooltipText: '#0f172a',
  },
  {
    id: 'emerald-forest',
    name: 'Emerald Bio',
    description: 'Obsidian pine with luminous mint highlights',
    isDark: true,
    previewBg: '#040d0a',
    previewSurface: '#0b1d17',
    previewAccent: '#34d399',
    previewAccent2: '#2dd4bf',
    chartGrid: 'rgba(110,231,183,0.12)',
    chartAxis: '#86a89b',
    chartTooltipBg: '#071712',
    chartTooltipBorder: 'rgba(52,211,153,0.35)',
    chartTooltipText: '#ecfdf5',
  },
  {
    id: 'solar-amber',
    name: 'Amber Lab',
    description: 'Graphite slate with warm amber instrumentation',
    isDark: true,
    previewBg: '#0c0b0f',
    previewSurface: '#18151d',
    previewAccent: '#f59e0b',
    previewAccent2: '#38bdf8',
    chartGrid: 'rgba(251,191,36,0.12)',
    chartAxis: '#a8a29e',
    chartTooltipBg: '#141118',
    chartTooltipBorder: 'rgba(245,158,11,0.35)',
    chartTooltipText: '#fef3c7',
  },
];

const THEME_KEY = 'helixvault_theme_v1';

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function loadStoredTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (raw && THEMES.some((t) => t.id === raw)) {
      return raw as ThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return 'clean-lab';
}

export function applyTheme(id: ThemeId): void {
  const def = getThemeDefinition(id);
  const root = document.documentElement;
  root.setAttribute('data-theme', def.id);
  if (def.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(THEME_KEY, def.id);
  } catch {
    // ignore storage errors
  }
}
