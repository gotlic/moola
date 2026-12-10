import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Import de relevés CSV (5 Mo max, vérifié aussi côté serveur).
    serverActions: { bodySizeLimit: "6mb" },
  },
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
