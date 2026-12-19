import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17324d",
        coral: "#ff6b5e",
        sand: "#fff8ed",
        teal: "#177e89",
      },
      boxShadow: { card: "0 18px 60px rgba(23, 50, 77, 0.12)" },
    },
  },
  plugins: [],
} satisfies Config;

