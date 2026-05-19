import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: [
      'tests/unit/**/*.test.ts',
      'tests/integration/invite-validation.test.ts',
      'tests/integration/firestore-mapping.test.ts',
      'tests/integration/invitation-flow.test.ts',
      'tests/integration/security_audit.test.ts'
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/tests/e2e/**',
      '**/*.spec.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      include: [
        'src/services/**',
        'src/repositories/**',
        'src/validators/**',
        'src/lib/**',
      ],
      exclude: [
        '**/*.d.ts',
        '**/*.config.*',
        'src/lib/firebase.ts',
        'src/lib/firebase-admin.ts',
      ],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});