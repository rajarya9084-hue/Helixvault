import { FormEvent, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Github,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { AuthUser, signInAsGuest } from '../core/auth';
import { DEMO_IMAGE_URL } from '../core/demoAssets';
import { ThemeId } from '../core/theme';
import { getAppRedirectUrl, isSupabaseConfigured, supabase } from '../lib/supabase';
import { DnaHelixLogo } from './DnaHelixLogo';
import { ThemeSwitcher } from './ThemeSwitcher';

interface LoginPageProps {
  activeTheme: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  onSupabaseSession: (session: Session) => void;
  onGuestAuthenticated: (user: AuthUser) => void;
}

function formatSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address is not confirmed yet. Check your inbox and click the confirmation link before signing in.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('load failed')) {
    return 'Unable to reach Supabase right now. Check your internet connection and try again.';
  }
  return message;
}

export function LoginPage({
  activeTheme,
  onSelectTheme,
  onSupabaseSession,
  onGuestAuthenticated,
}: LoginPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGithubLoading, setIsGithubLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isResetLoading, setIsResetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const anyBusy = isSubmitting || isGithubLoading || isGoogleLoading || isResetLoading;

  const ensureSupabaseReady = (): boolean => {
    if (!isSupabaseConfigured || !supabase) {
      setError(
        'Supabase authentication is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or continue as Guest.'
      );
      return false;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError('You appear to be offline. Connect to the internet to sign in with Supabase.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
    } else if (password.length === 0) {
      setError('Please enter your password.');
      return;
    }

    if (!ensureSupabaseReady() || !supabase) return;

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        const cleanName = name.trim();
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: getAppRedirectUrl(),
            data: cleanName ? { full_name: cleanName } : undefined,
          },
        });

        if (signUpError) {
          setError(formatSupabaseAuthError(signUpError.message));
          return;
        }

        if (data.session) {
          onSupabaseSession(data.session);
          return;
        }

        // Sign-up succeeded but Supabase requires email confirmation before issuing a session
        setNotice('Check your email and click the confirmation link, then sign in.');
        setPassword('');
        setMode('signin');
        return;
      }

      // Sign In with Supabase email + password
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (signInError) {
        setError(formatSupabaseAuthError(signInError.message));
        return;
      }

      if (!data.session) {
        setError('Sign-in did not return a valid session. Please confirm your email and try again.');
        return;
      }

      onSupabaseSession(data.session);
    } catch (err) {
      setError(
        formatSupabaseAuthError(
          err instanceof Error ? err.message : 'Unable to reach Supabase authentication.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter your email address above first, then click "Forgot password?".');
      return;
    }

    if (!ensureSupabaseReady() || !supabase) return;

    setIsResetLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: getAppRedirectUrl(),
      });
      if (resetError) {
        setError(formatSupabaseAuthError(resetError.message));
        return;
      }
      setNotice('Password reset link sent. Check your email inbox.');
    } catch (err) {
      setError(
        formatSupabaseAuthError(
          err instanceof Error ? err.message : 'Could not send password reset email.'
        )
      );
    } finally {
      setIsResetLoading(false);
    }
  };

  const handleGitHubSignIn = async () => {
    setError(null);
    setNotice(null);
    if (!ensureSupabaseReady() || !supabase) return;

    setIsGithubLoading(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: getAppRedirectUrl(),
        },
      });
      if (oauthError) {
        setError(formatSupabaseAuthError(`GitHub sign-in failed: ${oauthError.message}`));
        setIsGithubLoading(false);
      }
    } catch (err) {
      setError(
        formatSupabaseAuthError(
          err instanceof Error ? err.message : 'Could not start GitHub sign-in.'
        )
      );
      setIsGithubLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    if (!ensureSupabaseReady() || !supabase) return;

    setIsGoogleLoading(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getAppRedirectUrl(),
        },
      });
      if (oauthError) {
        setError(formatSupabaseAuthError(`Google sign-in failed: ${oauthError.message}`));
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setError(
        formatSupabaseAuthError(
          err instanceof Error ? err.message : 'Could not start Google sign-in.'
        )
      );
      setIsGoogleLoading(false);
    }
  };

  const handleGuestLogin = () => {
    const guest = signInAsGuest();
    onGuestAuthenticated(guest);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean top bar */}
      <header className="w-full max-w-[1320px] mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <DnaHelixLogo size={34} />
          <span className="text-xl font-bold tracking-tight text-[var(--hv-text)]">
            Helix<span className="text-[var(--hv-accent)]">Vault</span>
          </span>
        </div>

        <ThemeSwitcher activeTheme={activeTheme} onSelectTheme={onSelectTheme} compact align="right" />
      </header>

      {/* Main split card */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6 pb-12">
        <div className="w-full max-w-5xl glass-panel rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Visual / Editorial Left Panel */}
          <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[560px] flex flex-col justify-end p-7 sm:p-10 bg-[#071120] overflow-hidden">
            <img
              src={DEMO_IMAGE_URL}
              alt="Glowing DNA double helix illustration"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050a14]/95 via-[#050a14]/55 to-[#050a14]/25" />

            <div className="relative z-10 space-y-4">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                Archive digital files in synthetic DNA.
              </h1>
              <p className="text-sm text-slate-200/90 leading-relaxed max-w-md">
                Encode any file into balanced A, C, G, T strands with Reed-Solomon recovery, simulate centuries of molecular decay, and compare sustainability against data centers.
              </p>

              <div className="pt-3 border-t border-white/15 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="font-mono font-bold text-cyan-300 text-base">215 PB/g</div>
                  <div className="text-slate-300 mt-0.5">Theoretical density</div>
                </div>
                <div>
                  <div className="font-mono font-bold text-emerald-300 text-base">RS(N,K)</div>
                  <div className="text-slate-300 mt-0.5">GF(2⁸) recovery</div>
                </div>
                <div>
                  <div className="font-mono font-bold text-amber-300 text-base">Cloud Sync</div>
                  <div className="text-slate-300 mt-0.5">Supabase Auth</div>
                </div>
              </div>
            </div>
          </div>

          {/* Auth Form Right Panel */}
          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
            <div className="max-w-sm w-full mx-auto space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[var(--hv-text)]">
                  {mode === 'signin' ? 'Sign in to HelixVault' : 'Create your account'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--hv-text-muted)] mt-1">
                  {mode === 'signin'
                    ? 'Sign in with Supabase to access your workspace and cloud run history.'
                    : 'Register a Supabase account to save your DNA runs across devices.'}
                </p>
              </div>

              {/* Missing Supabase config notice */}
              {!isSupabaseConfigured && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    Supabase environment variables are missing. Set{' '}
                    <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                    <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> to enable account sign-in, or use Guest / Demo mode below.
                  </span>
                </div>
              )}

              {/* Segmented tab switcher */}
              <div className="grid grid-cols-2 p-1 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border)]">
                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 ${
                    mode === 'signin'
                      ? 'bg-[var(--hv-accent-soft)] text-[var(--hv-accent-text)] border border-[var(--hv-accent-border)]'
                      : 'text-[var(--hv-text-muted)] border border-transparent hover:text-[var(--hv-text)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 ${
                    mode === 'signup'
                      ? 'bg-[var(--hv-accent-soft)] text-[var(--hv-accent-text)] border border-[var(--hv-accent-border)]'
                      : 'text-[var(--hv-text-muted)] border border-transparent hover:text-[var(--hv-text)]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {/* Error alert */}
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              {/* Success / confirmation notice */}
              {notice && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-200"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-name" className="text-xs font-medium text-[var(--hv-text-secondary)] block">
                      Full Name (optional)
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--hv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Dr. Aisha Verma"
                        disabled={anyBusy}
                        className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm text-[var(--hv-text)] placeholder:text-[var(--hv-text-subtle)] focus:outline-none focus:border-[var(--hv-accent)] disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="text-xs font-medium text-[var(--hv-text-secondary)] block">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--hv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@lab.org"
                      required
                      disabled={anyBusy}
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm text-[var(--hv-text)] placeholder:text-[var(--hv-text-subtle)] focus:outline-none focus:border-[var(--hv-accent)] disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="text-xs font-medium text-[var(--hv-text-secondary)] block">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void handleForgotPassword()}
                        className="text-xs text-[var(--hv-accent-text)] hover:underline cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {isResetLoading ? 'Sending…' : 'Forgot password?'}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--hv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signin' ? 'Enter password' : 'Minimum 6 characters'}
                      required
                      minLength={mode === 'signup' ? 6 : undefined}
                      disabled={anyBusy}
                      className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] text-sm text-[var(--hv-text)] placeholder:text-[var(--hv-text-subtle)] focus:outline-none focus:border-[var(--hv-accent)] disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--hv-text-subtle)] hover:text-[var(--hv-text)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="helix-cta w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{mode === 'signin' ? 'Signing in…' : 'Creating account…'}</span>
                    </>
                  ) : (
                    <>
                      <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[var(--hv-border)]" />
                <span className="px-3 text-[11px] text-[var(--hv-text-subtle)]">or</span>
                <div className="flex-1 border-t border-[var(--hv-border)]" />
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleGitHubSignIn()}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] hover:border-[var(--hv-accent-border)] text-xs sm:text-sm font-semibold text-[var(--hv-text)] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isGithubLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Redirecting…</span>
                      </>
                    ) : (
                      <>
                        <Github className="w-4 h-4" />
                        <span className="truncate">Sign in with GitHub</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[var(--hv-input-bg)] border border-[var(--hv-border-strong)] hover:border-[var(--hv-accent-border)] text-xs sm:text-sm font-semibold text-[var(--hv-text)] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isGoogleLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Redirecting…</span>
                      </>
                    ) : (
                      <>
                        <svg viewBox="0 0 24 24" aria-hidden="true" className="w-4 h-4 shrink-0">
                          <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.3h5.4a4.6 4.6 0 0 1-2 3v2.6h3.2c1.9-1.7 3-4.3 3-7.7Z" />
                          <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.6c-.9.6-2 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3.1v2.7A10 10 0 0 0 12 22Z" />
                          <path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.4H3.1a10 10 0 0 0 0 9.2l3.3-2.7Z" />
                          <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4l3.3 2.7C7.2 7.6 9.4 5.9 12 5.9Z" />
                        </svg>
                        <span className="truncate">Sign in with Google</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={anyBusy}
                  onClick={handleGuestLogin}
                  className="w-full py-2.5 px-4 rounded-lg border border-[var(--hv-border-strong)] hover:border-[var(--hv-accent-border)] text-sm font-medium text-[var(--hv-text-secondary)] hover:text-[var(--hv-text)] transition-colors cursor-pointer disabled:opacity-60"
                >
                  Continue as Guest / Demo User
                </button>
              </div>

              <p className="text-[11px] text-center text-[var(--hv-text-subtle)] leading-relaxed">
                Email, GitHub and Google sign-in sync run history to Supabase. Guest mode keeps runs in this browser only.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
