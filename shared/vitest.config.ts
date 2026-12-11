import { defineConfig } from 'vitest/config';

// The tests use Jest-style globals (describe, test, expect).
export default defineConfig({ test: { globals: true } });
