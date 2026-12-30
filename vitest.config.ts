import { defineConfig } from 'vitest/config';

// Whole-crowd simulations take a few seconds each.
export default defineConfig({ test: { testTimeout: 30_000 } });
