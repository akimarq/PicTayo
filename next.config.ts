import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Room APIs use the Node mongodb driver; keep default Node runtime.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
