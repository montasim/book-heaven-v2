import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { globalSetup: './tests/setup.ts', setupFiles: './tests/env.ts', fileParallelism: true, include: ['tests/*.test.ts'] },
})
