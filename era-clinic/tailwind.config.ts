import { createRequire } from "node:module";
import type { Config } from "tailwindcss";

const require = createRequire(import.meta.url);
const satelliteKitContent = require("@era/satellite-kit/tailwind-content") as string[];

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./src/**/*.{js,ts,jsx,tsx}", ...satelliteKitContent],
  theme: { extend: {} },
  plugins: [],
};

export default config;
