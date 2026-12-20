/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        era: {
          canvas: "#EBEDF0",
          text: "#34495E",
          muted: "#7F8C8D",
          border: "#D5DADF",
          primary: "#2980B9",
          primaryHover: "#2471A3",
          success: "#27AE60",
          price: "#1E8449",
          danger: "#E74C3C",
          dangerHover: "#C0392B",
          occupied: "#EAF3FB",
        },
      },
      fontFamily: {
        sans: ['"Segoe UI"', "system-ui", "sans-serif"],
      },
      fontSize: {
        era: ["13px", "18px"],
        micro: ["11px", "14px"],
      },
    },
  },
  plugins: [],
};
