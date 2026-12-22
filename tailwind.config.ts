import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        royal: "#1E3A8A",
        crimson: "#B91C1C",
        gold: "#D97706",
        cream: "#FFFDF7",
      },
      fontFamily: {
        sans: ["var(--font-anek-bangla)", "var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-inter)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
