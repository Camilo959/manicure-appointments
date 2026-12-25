/** @type {import("jest").Config} */

// Aquí solo se transpila (los tipos los revisa `npm run typecheck`). Se usa CommonJS
// porque Jest no admite los `import()` dinámicos que conserva Node16.
const tsconfig = {
  ...require('./tsconfig.json').compilerOptions,
  module: 'CommonJS',
  moduleResolution: 'Node10',
};

module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // Todas las suites comparten una base que se vacía en cada test: deben ir en serie.
  maxWorkers: 1,
  testMatch: ['**/__tests__/**/*.test.ts'],
  setupFiles: ['<rootDir>/src/__tests__/setup/test-env.ts'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  globalSetup: '<rootDir>/src/__tests__/setup/global-setup.ts',
  testTimeout: 30000,
  coverageDirectory: '<rootDir>/coverage',
  collectCoverageFrom: ['src/**/*.{ts,js}', '!src/**/*.d.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig }],
  },
};
