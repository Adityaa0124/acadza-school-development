// One jest run for both test sets: tests/prototype.smoke.test.js (school app) and tests/coaching/** (coaching module).
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  setupFiles: ['<rootDir>/tests/coaching/helpers/env.js'],
  globalSetup: '<rootDir>/tests/coaching/helpers/globalSetup.js',
  globalTeardown: '<rootDir>/tests/coaching/helpers/globalTeardown.js',
  testTimeout: 30000,
  maxWorkers: 2,
};
