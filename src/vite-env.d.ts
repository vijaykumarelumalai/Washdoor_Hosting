/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly REACT_APP_SUPABASE_URL?: string;
  readonly REACT_APP_SUPABASE_ANON_KEY?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_STAFF_API_BASE_URL?: string;
  readonly VITE_ENABLE_DEMO_PREVIEW?: string;
  readonly VITE_ENABLE_DEV_LOCAL_LOGIN?: string;
  readonly VITE_ENABLE_EXPENSE_PREVIEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
