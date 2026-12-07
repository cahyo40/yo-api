import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["quicktype-core"],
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
