import { defineConfig } from 'vitest/config';

// Unit tests for the coaching module only (ported from LMS_integration/frontend).
export default defineConfig({ test: { include: ['coaching/**/*.test.js'], environment: 'node' } });
