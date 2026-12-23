import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const AuthContext = createContext(null);
const LOCAL_SESSION_KEY = 'rosterflow_local_session_v1';

function buildProfileFromUser(u) {
  if (!u) return null;
  const meta = u.user_metadata || {};
  return {
    full_name: meta.full_name || meta.name || u.email?.split('@')[0] || 'Operations Manager',
    email: u.email,
    role: meta.role || 'admin',
    avatar_url: meta.avatar_url || meta.picture || null,
    provider: u.app_metadata?.provider || 'email',
  };
}

export function formatAuthError(err) {
  const msg = String(err?.message || err || 'Authentication failed.');
  const lower = msg.toLowerCase();
  if (lower.includes('invalid path')) {
    return 'Supabase URL has an extra path (like /rest/v1/). Use only https://<project-ref>.supabase.co in .env and restart npm run dev.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email inbox before signing in (or enable Auto Confirm User in Supabase Authentication → Users).';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Double-check your credentials or create an account.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  return msg;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function init() {
      if (isSupabaseConfigured && supabase) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (mounted) {
          setUser(session?.user || null);
          setProfile(buildProfileFromUser(session?.user));
          setLoading(false);
        }

        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
          setUser(session?.user || null);
          setProfile(buildProfileFromUser(session?.user));
        });

        return () => subscription.unsubscribe();
      } else {
        try {
          const saved = localStorage.getItem(LOCAL_SESSION_KEY);
          if (saved && mounted) {
            const parsed = JSON.parse(saved);
            setUser(parsed.user);
            setProfile(parsed.profile);
          }
        } catch {
          // ignore corrupted session
        }
        if (mounted) setLoading(false);
      }
    }

    const cleanupPromise = init();
    return () => {
      mounted = false;
      if (cleanupPromise && typeof cleanupPromise.then === 'function') {
        cleanupPromise.then((fn) => typeof fn === 'function' && fn());
      }
    };
  }, []);

  async function signIn(email, password) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw new Error(formatAuthError(error));
      return data;
    }

    if (!email || !password) {
      throw new Error('Please enter both email and password.');
    }
    const demoUser = {
      id: 'local-admin-01',
      email: email.trim().toLowerCase(),
      isLocalDemo: true,
    };
    const demoProfile = {
      full_name: email.toLowerCase().includes('palak') ? 'Palak Budhwani' : 'Operations Admin',
      email: demoUser.email,
      role: 'admin',
      avatar_url: null,
      provider: 'local',
      isLocalDemo: true,
    };
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ user: demoUser, profile: demoProfile }));
    setUser(demoUser);
    setProfile(demoProfile);
    return { user: demoUser };
  }

  async function signUp(email, password, fullName = 'Operations Manager') {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: fullName.trim() || 'Operations Manager', role: 'ops_manager' },
        },
      });
      if (error) throw new Error(formatAuthError(error));
      return {
        ...data,
        needsEmailConfirmation: Boolean(data?.user && !data?.session),
      };
    }
    return signIn(email, password);
  }

  async function resetPassword(email) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Password reset requires Supabase Auth to be configured.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw new Error(formatAuthError(error));
    return true;
  }

  async function signOut() {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    }
    setUser(null);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isSupabaseConfigured,
        signIn,
        signUp,
        resetPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
