import {
  Activity,
  Binary,
  History,
  Leaf,
  Loader2,
  LogOut,
  Play,
  UserCircle2,
} from 'lucide-react';
import { AuthUser } from '../core/auth';
import { ThemeId } from '../core/theme';
import { AppPage } from '../core/types';
import { DnaHelixLogo } from './DnaHelixLogo';
import { ThemeSwitcher } from './ThemeSwitcher';

interface SidebarNavProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onRunDemo: (mode: 'image' | 'text') => void;
  isDemoRunning: boolean;
  hasEncodedData: boolean;
  historyCount: number;
  activeTheme: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  user: AuthUser;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{
  id: AppPage;
  label: string;
  shortLabel: string;
  icon: typeof Binary;
  description: string;
}> = [
  {
    id: 'encoder',
    label: 'DNA Encoder',
    shortLabel: 'Encoder',
    icon: Binary,
    description: 'File bytes to A/C/G/T strands',
  },
  {
    id: 'simulator',
    label: 'Error Simulator',
    shortLabel: 'Simulator',
    icon: Activity,
    description: 'Decay, loss & ECC recovery',
  },
  {
    id: 'sustainability',
    label: 'Sustainability',
    shortLabel: 'Impact',
    icon: Leaf,
    description: 'Water, energy & carbon model',
  },
  {
    id: 'history',
    label: 'History & About',
    shortLabel: 'History',
    icon: History,
    description: 'Saved runs & architecture',
  },
];

export function SidebarNav({
  activePage,
  onNavigate,
  onRunDemo,
  isDemoRunning,
  hasEncodedData,
  historyCount,
  activeTheme,
  onSelectTheme,
  user,
  onSignOut,
}: SidebarNavProps) {
  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 shrink-0 border-r border-[var(--hv-border)] bg-[var(--hv-sidebar)] backdrop-blur-md sticky top-0 h-screen">
        {/* Brand Header */}
        <div className="px-6 py-5 border-b border-[var(--hv-border)]">
          <button
            type="button"
            onClick={() => onNavigate('encoder')}
            className="flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hv-accent)] rounded-lg cursor-pointer"
          >
            <DnaHelixLogo size={36} />
            <span className="text-xl font-bold tracking-tight text-[var(--hv-text)] whitespace-nowrap">
              Helix<span className="text-[var(--hv-accent)]">Vault</span>
            </span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hv-accent)] ${
                  isActive
                    ? 'bg-[var(--hv-accent-soft)] text-[var(--hv-text)] border border-[var(--hv-accent-border)]'
                    : 'text-[var(--hv-text-muted)] border border-transparent hover:text-[var(--hv-text)] hover:bg-[var(--hv-surface-hover)]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[var(--hv-accent)]' : 'text-[var(--hv-text-subtle)]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium leading-tight whitespace-nowrap truncate flex items-center justify-between gap-2">
                    <span>{item.label}</span>
                    {item.id === 'history' && historyCount > 0 && (
                      <span className="text-xs font-mono tabular-nums text-[var(--hv-text-subtle)]">
                        {historyCount}
                      </span>
                    )}
                    {item.id === 'simulator' && hasEncodedData && (
                      <span className="text-[11px] font-mono text-emerald-500 dark:text-emerald-400">
                        Ready
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--hv-text-subtle)] truncate mt-0.5">
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Bottom controls: Theme + Demo + Account */}
        <div className="p-4 border-t border-[var(--hv-border)] space-y-3">
          <ThemeSwitcher activeTheme={activeTheme} onSelectTheme={onSelectTheme} align="up" />

          <div className="space-y-2">
            <button
              type="button"
              disabled={isDemoRunning}
              onClick={() => onRunDemo('image')}
              className="helix-cta w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {isDemoRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{isDemoRunning ? 'Running Demo...' : 'Run Full Demo'}</span>
            </button>
            <button
              type="button"
              disabled={isDemoRunning}
              onClick={() => onRunDemo('text')}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[var(--hv-border-strong)] text-[var(--hv-text-secondary)] hover:text-[var(--hv-text)] hover:border-[var(--hv-accent-border)] text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              Try Sample Text Document
            </button>
          </div>

          {/* Account footer */}
          <div className="pt-3 border-t border-[var(--hv-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-[var(--hv-accent-border)] shrink-0"
                />
              ) : (
                <UserCircle2 className="w-7 h-7 text-[var(--hv-accent)] shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--hv-text)] truncate">
                  {user.name}
                </div>
                <div className="text-[11px] text-[var(--hv-text-subtle)] truncate">
                  {user.provider === 'github'
                    ? 'Cloud synced (GitHub)'
                    : user.provider === 'email'
                      ? 'Cloud synced'
                      : 'Local guest session'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-lg border border-[var(--hv-border)] text-[var(--hv-text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[var(--hv-sidebar)] backdrop-blur-md border-b border-[var(--hv-border)]">
        <button
          type="button"
          onClick={() => onNavigate('encoder')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <DnaHelixLogo size={26} />
          <span className="text-base font-bold tracking-tight text-[var(--hv-text)]">
            Helix<span className="text-[var(--hv-accent)]">Vault</span>
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeSwitcher activeTheme={activeTheme} onSelectTheme={onSelectTheme} compact align="right" />
          <button
            type="button"
            disabled={isDemoRunning}
            onClick={() => onRunDemo('image')}
            className="helix-cta flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isDemoRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3 h-3 fill-current" />
            )}
            <span>Demo</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className="p-1.5 rounded-lg border border-[var(--hv-border)] text-[var(--hv-text-muted)]"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 bg-[var(--hv-sidebar)] backdrop-blur-md border-t border-[var(--hv-border)]"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 min-h-[52px] transition-colors ${
                isActive ? 'text-[var(--hv-accent)]' : 'text-[var(--hv-text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[11px] font-medium whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
