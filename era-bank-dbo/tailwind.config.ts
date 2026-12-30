import type { Config } from "tailwindcss";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const satelliteKitContent = require("@era/satellite-kit/tailwind-content") as string[];

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./src/**/*.{js,ts,jsx,tsx}", ...satelliteKitContent],
  theme: {
    extend: {
      colors: {
        dbo: {
          primary: "#0B5FFF",
          surface: "#F4F6F8",
          ink: "#1A2332",
          muted: "#6B7A90",
        },
      },
    },
  },
  plugins: [],
};

export default config;
