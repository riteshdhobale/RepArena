import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (email: string, password: string, username: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInAsGuest: (username?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const GUEST_STORAGE_KEY = 'reparena_guest';
const LEGACY_STORAGE_KEY = 'pushup_boss_guest';

function getStoredGuest() {
  if (typeof window !== 'undefined' && window.location.search.includes('guest=true')) {
    const demoGuest = {
      user: {
        id: 'guest-prime',
        email: 'warrior@reparena.game',
        app_metadata: {},
        user_metadata: {},
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      },
      profile: {
        id: 'guest-prime',
        username: 'Warrior_Prime',
        avatar_url: null,
        total_reps: 184,
        total_workouts: 14,
        best_form_score: 96,
        current_streak: 6,
        created_at: new Date().toISOString(),
      },
    };
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(demoGuest));
    } catch {}
    return demoGuest;
  }
  const data = localStorage.getItem(GUEST_STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function clearStoredGuest() {
  localStorage.removeItem(GUEST_STORAGE_KEY);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialGuest = getStoredGuest();
  const [user, setUser] = useState<User | null>(initialGuest?.user ?? null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(initialGuest?.profile ?? null);
  const [loading, setLoading] = useState(initialGuest ? false : true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        loadProfile(session.user.id);
      } else {
        const guest = getStoredGuest();
        if (guest) {
          setUser(guest.user);
          setProfile(guest.profile);
        }
        setLoading(false);
      }
    }).catch(() => {
      const guest = getStoredGuest();
      if (guest) {
        setUser(guest.user);
        setProfile(guest.profile);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        (async () => {
          await loadProfile(session.user.id);
        })();
      } else {
        const guest = getStoredGuest();
        if (guest) {
          setUser(guest.user);
          setProfile(guest.profile);
        } else {
          setProfile(null);
        }
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error loading profile:', error);
    }
    setProfile(data as Profile | null);
    setLoading(false);
  }

  async function signUp(email: string, password: string, username: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) return { error: error.message };
    if (!data.user) return { error: 'Failed to create account.' };

    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ id: data.user.id, username });

    if (profileError) {
      if (profileError.code === '23505') {
        return { error: 'That username is already taken.' };
      }
      return { error: profileError.message };
    }

    return { error: null };
  }

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  }

  async function signInAsGuest(username = 'Player_One') {
    const guestUser: any = {
      id: 'guest-' + Math.random().toString(36).substring(2, 9),
      email: 'guest@reparena.game',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const guestProfile: Profile = {
      id: guestUser.id,
      username,
      avatar_url: null,
      total_reps: 45,
      total_workouts: 3,
      best_form_score: 92,
      current_streak: 2,
      created_at: new Date().toISOString(),
    };
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify({ user: guestUser, profile: guestProfile }));
    setUser(guestUser);
    setProfile(guestProfile);
    setLoading(false);
  }

  async function signOut() {
    clearStoredGuest();
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    setUser(null);
    setProfile(null);
  }

  async function refreshProfile() {
    if (user && !user.id.startsWith('guest-')) await loadProfile(user.id);
  }

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signUp, signIn, signInAsGuest, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
