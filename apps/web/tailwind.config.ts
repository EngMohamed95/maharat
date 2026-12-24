import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0F172A",
        coral: "#4338CA",
        sand: "#F8FAFC",
        teal: "#0F766E",
      },
      boxShadow: { card: "0 18px 60px rgba(23, 50, 77, 0.12)" },
    },
  },
  plugins: [],
} satisfies Config;

