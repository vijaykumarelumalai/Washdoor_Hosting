// src/services/supabase/supabaseClient.ts
// Supabase Client Initialization

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface RuntimeEnvLike {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  [key: string]: string | boolean | undefined;
}

const env: RuntimeEnvLike = (typeof import.meta !== 'undefined' && import.meta.env)
  ? (import.meta.env as unknown as RuntimeEnvLike)
  : ((typeof process !== 'undefined' ? process.env : {}) as RuntimeEnvLike);

export const supabaseUrl: string = env.VITE_SUPABASE_URL || 'https://bpnruunbdxxwadtrswao.supabase.co';
export const supabaseKey: string =
  env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_Rtq6GiRcraUJ2J5QByB9UQ_7QcRyX1Y';

export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabaseKey
);

export const isSupabaseConfigured = (): boolean => {
  return Boolean(supabaseUrl && supabaseKey && !supabaseUrl.includes('YOUR_PROJECT_REF'));
};

export const hasSupabaseCredentials: boolean = isSupabaseConfigured();
export const supabaseAnonKey: string = supabaseKey;
export const supabaseConfigurationError: string | null = null;

export default supabase;
