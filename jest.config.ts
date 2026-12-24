import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

const config: Config = {
  coverageProvider: "v8",
  testEnvironment: "node",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testPathIgnorePatterns: ["<rootDir>/e2e/", "<rootDir>/.next/", "<rootDir>/src/generated/"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.test.{ts,tsx}",
    "!src/generated/**",
    "!src/test/**",
    "!src/components/ui/**",
  ],
  coverageReporters: ["text-summary", "lcov"],
  coverageThreshold: {
    global: { statements: 48, branches: 72, functions: 60, lines: 48 },
  },
};

export default createJestConfig(config);
