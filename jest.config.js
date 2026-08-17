/**
 * Tests cover the domain layer — the energy model, the safety rails, the
 * forecast simulation and the text parser. That's where the product's claims
 * live, and it's all pure TypeScript, so it runs in plain Node without a
 * React Native environment.
 */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'], caller: { platform: 'node' } }],
  },
  globals: { __DEV__: true },
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/services/nutrition.ts'],
};
