import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const isElectron = !!process.env.ELECTRON;
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
    },
    base: isElectron ? './' : '/',
  };
});

