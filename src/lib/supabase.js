import { createClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed || !trimmed.startsWith('http')) return '';
  try {
    // Always extract the pure project origin so accidental suffixes like /rest/v1/ never break Auth
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed.replace(/\/+(rest|auth|storage|functions)\/v\d+\/?$/i, '').replace(/\/+$/, '');
  }
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('your-project-ref')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const STORAGE_MODE = isSupabaseConfigured ? 'supabase' : 'local';
export { supabaseUrl as normalizedSupabaseUrl };
