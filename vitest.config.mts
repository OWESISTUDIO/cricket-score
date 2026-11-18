import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests import app modules that use the "@/..." path alias from tsconfig.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
