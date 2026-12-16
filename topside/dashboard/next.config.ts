import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: the topside FastAPI serves the built `out/` folder on localhost.
  output: "export",
  // Emit dive/index.html instead of dive.html so any static server
  // (FastAPI StaticFiles, python -m http.server) serves /dive/ directly.
  trailingSlash: true,
  // Cache Components and Partial Prefetching are not supported with static exports.
  cacheComponents: false,
  partialPrefetching: false,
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
