import type { NextConfig } from "next";

const gateway = process.env.GATEWAY_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    // The /api rewrite proxies request bodies through a buffer capped at 10 MB by default;
    // a 10 MB PDF plus multipart overhead would be truncated, so allow a little headroom.
    proxyClientMaxBodySize: "12mb",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${gateway}/v1/:path*` }];
  },
};

export default nextConfig;
