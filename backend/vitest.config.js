import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        globalSetup: ['./test/globalSetup.js'],
        setupFiles: ['./test/setup.js'],
        testTimeout: 30000,
        hookTimeout: 120000,
    },
});
