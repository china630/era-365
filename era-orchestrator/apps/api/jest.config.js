/** @type {import("jest").Config} */
const eraJestBase = require("../../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  transform: {
    "^.+\\.(t|j)s$": [
      "ts-jest",
      {
        // Avoid whole-program typecheck failures in unrelated modules blocking unit specs.
        isolatedModules: true,
      },
    ],
  },
  testEnvironment: "node",
  moduleNameMapper: {
    "^@era/ai-guardrails$":
      "<rootDir>/../../../../packages/ai-guardrails/dist/index.js",
    "^@era/satellite-kit/security/(.*)$":
      "<rootDir>/../../../../packages/satellite-kit/dist/security/$1.js",
    "^@era/satellite-kit/auth/guest-identity-token$":
      "<rootDir>/../../../../packages/satellite-kit/dist/auth/guest-identity-token.js",
    "^@era/satellite-kit/auth/staff-credential-class$":
      "<rootDir>/../../../../packages/satellite-kit/dist/auth/staff-credential-class.js",
    "^@era/satellite-kit/auth/staff-session-revocation$":
      "<rootDir>/auth/orch-staff-session-revocation.jest.ts",
    "^\\.\\/orch-staff-session-revocation$":
      "<rootDir>/auth/orch-staff-session-revocation.jest.ts",
    "^@era/satellite-kit/integration/person-name$":
      "<rootDir>/../../../../packages/satellite-kit/src/integration/person-name.ts",
    "^@era/satellite-kit/secrets$":
      "<rootDir>/../../../../packages/satellite-kit/src/secrets/index.ts",
    "^@era/fiscal$":
      "<rootDir>/../../../../packages/era-fiscal/dist/index.js",
    "^@era/satellite-kit$":
      "<rootDir>/../../../../packages/satellite-kit/dist/auth/staff-pin.js",
    "^@era/satellite-kit/auth/staff-pin$":
      "<rootDir>/../../../../packages/satellite-kit/dist/auth/staff-pin.js",
  },
};
