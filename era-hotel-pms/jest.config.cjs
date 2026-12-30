/** @type {import("jest").Config} */
const eraJestBase = require("../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  testPathIgnorePatterns: ["\\.integration\\.spec\\.ts"],
  modulePathIgnorePatterns: ["<rootDir>/.next/"],
  moduleNameMapper: {
    "^@era/satellite-kit$": "<rootDir>/__tests__/mocks/satellite-kit.ts",
    "^@era/satellite-kit/nest$": "<rootDir>/__tests__/mocks/satellite-kit-nest.ts",
    "^@era/satellite-kit/integration/folio-charge-ref$":
      "<rootDir>/../packages/satellite-kit/src/integration/folio-charge-ref.ts",
    "^jose$": "<rootDir>/__tests__/mocks/jose.cjs",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@era/satellite-kit/secrets$":
      "<rootDir>/../packages/satellite-kit/src/secrets/index.ts",
    "^@era/satellite-kit/security/pii-labels$":
      "<rootDir>/../packages/satellite-kit/src/security/pii-labels.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          esModuleInterop: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          baseUrl: ".",
          paths: {
            "@era/satellite-kit/secrets": ["../packages/satellite-kit/dist/secrets/index"],
            "@/*": ["src/*"],
          },
        },
      },
    ],
  },
};
