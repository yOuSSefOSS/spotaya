import type { NextConfig } from "next";

/**
 * Cache Components is intentionally OFF for V1.
 * Every storefront/admin page reads live data (stock, prices, orders) from Postgres,
 * so pages are rendered per request (see `dynamic = "force-dynamic"` in the root layouts).
 */
const nextConfig: NextConfig = {
  // PGlite (local dev database) ships WASM + data files and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    globalNotFound: true,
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
