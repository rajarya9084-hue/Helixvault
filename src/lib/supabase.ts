import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Single Supabase client shared across HelixVault.
 * Reads ONLY the public project URL and publishable key from Vite env vars.
 * Never use or expose a secret or service_role key in browser code.
 */
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function getAppRedirectUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).toString();
}

function buildClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  try {
    return createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient | null = buildClient();

/** Validate OAuth avatar URLs so only http/https image URLs can be rendered. */
export function getSafeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
