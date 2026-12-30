/** @type {import("jest").Config} */
const eraJestBase = require("../../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  moduleNameMapper: {
    "^@era/satellite-kit/security/(.*)$":
      "<rootDir>/../../../packages/satellite-kit/dist/security/$1.js",
    "^@era/satellite-kit/tenancy$":
      "<rootDir>/../../../packages/satellite-kit/src/tenancy/satellite-tenant-extension.ts",
    "^@era/satellite-kit/tenancy/runtime-config-memory$":
      "<rootDir>/../../../packages/satellite-kit/dist/tenancy/runtime-config-memory.js",
    "^@era/satellite-kit/tenancy/organization-bind-runtime$":
      "<rootDir>/../../../packages/satellite-kit/dist/tenancy/organization-bind-runtime.js",
    "^@era/satellite-kit/tenancy/satellite-tenant-context$":
      "<rootDir>/../../../packages/satellite-kit/dist/tenancy/satellite-tenant-context.js",
    "^@era/satellite-kit/tenancy/runtime-config$":
      "<rootDir>/../../../packages/satellite-kit/dist/tenancy/runtime-config.js",
    "^@era/satellite-kit/tenancy/boot$":
      "<rootDir>/../../../packages/satellite-kit/src/tenancy/organization-bind-core.ts",
    "^@era/satellite-kit/time$":
      "<rootDir>/../../../packages/satellite-kit/src/time/baku.ts",
    "^@era/satellite-kit/secrets$":
      "<rootDir>/../../../packages/satellite-kit/src/secrets/index.ts",
    "^@era/satellite-kit$":
      "<rootDir>/../../../packages/satellite-kit/src/index.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          esModuleInterop: true,
        },
        diagnostics: false,
      },
    ],
  },
};
