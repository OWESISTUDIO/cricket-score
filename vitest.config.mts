import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

// Tests import app modules that use the "@/..." path alias from tsconfig. tests-manual/ talks to
// the real public brokers, so it runs only on purpose: `npx vitest run tests-manual`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { exclude: [...configDefaults.exclude, 'tests-manual/**'] },
});
