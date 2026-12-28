import { Cloud, CloudOff, Github, Loader2, LogOut, UserCircle2 } from 'lucide-react';
import { AuthUser } from '../core/auth';

interface CloudStatusBarProps {
  isCloudUser: boolean;
  user: AuthUser;
  onGitHubSignIn: () => void;
  onSignOut: () => void;
  isGithubLoading: boolean;
  cloudError: string | null;
  isOffline: boolean;
  isSupabaseConfigured: boolean;
}

/**
 * Compact header bar above the main workspace:
 * - When signed in with Supabase (GitHub): shows user's avatar, name, sync state, and Sign out.
 * - When browsing locally (guest / not cloud signed in): displays the gentle cloud banner.
 */
export function CloudStatusBar({
  isCloudUser,
  user,
  onGitHubSignIn,
  onSignOut,
  isGithubLoading,
  cloudError,
  isOffline,
  isSupabaseConfigured,
}: CloudStatusBarProps) {
  if (isCloudUser) {
    return (
      <div className="mb-6 rounded-xl px-4 py-2.5 glass-panel flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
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
          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-semibold text-[var(--hv-text)] truncate max-w-[180px]">
              {user.name}
            </span>
            <span aria-hidden="true" className="text-[var(--hv-text-subtle)]">·</span>
            {isOffline || cloudError ? (
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300">
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
                <span>{isOffline ? 'Offline — using local fallback' : 'Cloud sync issue'}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>Cloud history enabled</span>
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--hv-border-strong)] text-xs font-medium text-[var(--hv-text-secondary)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-xl px-4 py-2.5 bg-[var(--hv-accent-soft)] border border-[var(--hv-accent-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[var(--hv-text-secondary)]">
        <Cloud className="w-4 h-4 text-[var(--hv-accent)] shrink-0" />
        <span>
          Sign in to save your history to the cloud
          {!isSupabaseConfigured && (
            <span className="text-[var(--hv-text-subtle)] text-xs ml-1.5">
              (Configure Supabase env vars to enable)
            </span>
          )}
        </span>
      </div>

      <button
        type="button"
        disabled={isGithubLoading}
        onClick={onGitHubSignIn}
        className="flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg bg-[var(--hv-surface-solid)] border border-[var(--hv-border-strong)] hover:border-[var(--hv-accent)] text-xs font-semibold text-[var(--hv-text)] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
      >
        {isGithubLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Github className="w-3.5 h-3.5" />
        )}
        <span>Sign in with GitHub</span>
      </button>
    </div>
  );
}
