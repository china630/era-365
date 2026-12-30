/** Postgres integration: real Prisma tenant extension + ALS (not the default mocked unit suite). */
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
    "^@/(.*)$": "<rootDir>/src/$1",
    "^jose$": "<rootDir>/__tests__/integration/jose-stub.cjs",
    "^@era/satellite-kit$": "<rootDir>/../packages/satellite-kit/src/index.ts",
    "^@era/satellite-kit/auth/(.*)$": "<rootDir>/../packages/satellite-kit/src/auth/$1.ts",
    "^@era/satellite-kit/billing/status-route$":
      "<rootDir>/../packages/satellite-kit/src/billing/billing-status-route.ts",
    "^@era/satellite-kit/billing/gate$":
      "<rootDir>/../packages/satellite-kit/src/billing/satellite-billing-gate.ts",
    "^@era/satellite-kit/billing/(.*)$": "<rootDir>/../packages/satellite-kit/src/billing/$1.ts",
    "^@era/satellite-kit/tenancy/boot$":
      "<rootDir>/../packages/satellite-kit/src/tenancy/organization-bind-core.ts",
    "^@era/satellite-kit/tenancy/(.*)$": "<rootDir>/../packages/satellite-kit/src/tenancy/$1.ts",
    "^@era/contracts$": "<rootDir>/../packages/era-contracts/src/index.ts",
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
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          useDefineForClassFields: false,
          baseUrl: ".",
          paths: { "@/*": ["./src/*"] },
        },
      },
    ],
  },
};