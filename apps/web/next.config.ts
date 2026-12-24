import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // Optional override so a second local instance (e.g. a preview on another port) does not share build output.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@maharat/shared"],
};

export default nextConfig;

