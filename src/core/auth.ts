/**
 * Authentication types & Guest-mode helper for HelixVault
 * ---------------------------------------------------------------------------
 * Email/password and GitHub authentication run strictly through Supabase Auth.
 * Local email/password accounts have been removed completely; this module only
 * defines the shared AuthUser shape and manages the optional Guest / Demo session.
 */

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  isGuest: boolean;
  createdAt: string;
  avatarUrl?: string | null;
  provider?: 'email' | 'github' | 'guest';
}

const GUEST_SESSION_KEY = 'helixvault_session_v1';
const LEGACY_ACCOUNTS_KEY = 'helixvault_accounts_v1';
const LEGACY_TEMP_SESSION_KEY = 'helixvault_session_temp_v1';

/** Clean up any legacy local-only account store left over from older versions. */
function purgeLegacyLocalAccounts(): void {
  try {
    window.localStorage.removeItem(LEGACY_ACCOUNTS_KEY);
    window.sessionStorage.removeItem(LEGACY_TEMP_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Restore an active session ONLY if it is explicitly a Guest / Demo session.
 * Non-guest email or OAuth sessions must always come from Supabase Auth.
 */
export function loadGuestSession(): AuthUser | null {
  purgeLegacyLocalAccounts();
  try {
    const raw = window.localStorage.getItem(GUEST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (parsed && parsed.isGuest === true && typeof parsed.id === 'string') {
      return {
        id: parsed.id,
        name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'Guest Researcher',
        email: typeof parsed.email === 'string' ? parsed.email : 'guest@helixvault.local',
        isGuest: true,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
        provider: 'guest',
      };
    }
    // Remove any stale non-guest local session entry
    window.localStorage.removeItem(GUEST_SESSION_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearGuestSession(): void {
  try {
    window.localStorage.removeItem(GUEST_SESSION_KEY);
    window.sessionStorage.removeItem(LEGACY_TEMP_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function signInAsGuest(): AuthUser {
  const user: AuthUser = {
    id: 'guest_demo',
    name: 'Guest Researcher',
    email: 'guest@helixvault.local',
    isGuest: true,
    createdAt: new Date().toISOString(),
    provider: 'guest',
  };
  try {
    window.localStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
  return user;
}
