/** @type {import("jest").Config} */
const eraJestBase = require("../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  testPathIgnorePatterns: ["<rootDir>/__tests__/integration/"],
  modulePathIgnorePatterns: ["<rootDir>/.next/"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@era/satellite-kit/secrets$":
      "<rootDir>/../packages/satellite-kit/src/secrets/index.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          esModuleInterop: true,
          jsx: "react-jsx",
          baseUrl: ".",
          paths: {
            "@era/satellite-kit/secrets": ["../packages/satellite-kit/dist/secrets/index"],
          },
        },
      },
    ],
  },
};
