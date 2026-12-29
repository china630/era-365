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
    "^@era/satellite-kit/tenancy$":
      "<rootDir>/../packages/satellite-kit/src/tenancy/satellite-tenant-extension.ts",
    "^@era/satellite-kit/secrets$": "<rootDir>/../packages/satellite-kit/src/secrets/index.ts",
    "^@era/satellite-kit/nest$": "<rootDir>/../packages/satellite-kit/src/nest/index.ts",
    "^@era/satellite-kit/auth/(.*)$": "<rootDir>/../packages/satellite-kit/src/auth/$1.ts",
    "^@era/satellite-kit/nest/(.*)$": "<rootDir>/../packages/satellite-kit/src/nest/$1.ts",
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
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          useDefineForClassFields: false,
          baseUrl: ".",
        },
      },
    ],
  },
};