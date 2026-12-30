/** Postgres integration: real Prisma tenant extension + ALS. */
const eraJestBase = require("../jest.base.cjs");

/** @type {import("jest").Config} */
module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  testMatch: ["**/__tests__/integration/**/*.integration.spec.ts"],
  modulePathIgnorePatterns: ["<rootDir>/.next/"],
  globalSetup: "<rootDir>/jest.integration.global-setup.cjs",
  testTimeout: 120000,
  transformIgnorePatterns: ["/node_modules/(?!jose/)"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^jose$": "<rootDir>/__tests__/integration/jose-stub.cjs",
    "^@era/satellite-kit$": "<rootDir>/../packages/satellite-kit/src/index.ts",
    "^@era/satellite-kit/auth/(.*)$": "<rootDir>/../packages/satellite-kit/src/auth/$1.ts",
    "^@era/satellite-kit/secrets$": "<rootDir>/../packages/satellite-kit/src/secrets/index.ts",
    "^@era/satellite-kit/secrets/(.*)$": "<rootDir>/../packages/satellite-kit/src/secrets/$1.ts",
    "^@era/satellite-kit/tenancy/boot$":
      "<rootDir>/../packages/satellite-kit/src/tenancy/organization-bind-core.ts",
    "^@era/satellite-kit/tenancy/(.*)$": "<rootDir>/../packages/satellite-kit/src/tenancy/$1.ts",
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
        },
      },
    ],
  },
};