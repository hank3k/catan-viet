import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font-be-vietnam)", "system-ui", "sans-serif"] },
      colors: {
        sea: { 900: "#06283d", 800: "#0a3a56", 700: "#0e4d6e", 600: "#14648c" },
        sand: { 100: "#fdf3d8", 200: "#f7e3ac", 300: "#eecf7e" },
      },
    },
  },
  plugins: [],
};
export default config;
