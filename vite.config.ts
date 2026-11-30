import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const prodAuthStub = fileURLToPath(new URL('./src/services/devLocalAuthService.prod.ts', import.meta.url));
  const prodAuthAliases = mode === 'production'
    ? [
      { find: /^\.\.\/services\/devLocalAuthService(?:\.ts)?$/, replacement: prodAuthStub },
      { find: /\/src\/services\/devLocalAuthService(?:\.ts)?$/, replacement: prodAuthStub },
    ]
    : [];
  return {
    plugins: [react()],
    resolve: {
      alias: prodAuthAliases,
    },
    define: {
      'process.env.REACT_APP_SUPABASE_URL': JSON.stringify(env.REACT_APP_SUPABASE_URL || env.VITE_SUPABASE_URL || ''),
      'process.env.REACT_APP_SUPABASE_ANON_KEY': JSON.stringify(env.REACT_APP_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || ''),
    },
    server: {
      port: 3000,
      open: false,
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
        },
      },
      watch: {
        ignored: ['**/dist/**', '**/build/**'],
      },
    },
    build: {
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom'],
            supabase: ['@supabase/supabase-js'],
          },
        },
      },
    },
  };
});

