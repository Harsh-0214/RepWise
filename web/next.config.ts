import type { NextConfig } from "next";

// Where the FastAPI service lives. Browser code never calls it directly: it calls /api/...
// on this site, and the rewrite below forwards the request. That keeps the session cookie
// "first-party" (same site as the page), which every browser accepts, and means the API URL
// is a server setting rather than something baked into the JavaScript bundle.
const API_URL =
  process.env.API_URL ??
  (process.env.VERCEL
    ? "https://repwise-api-849004478098.us-central1.run.app" // the live API on Cloud Run
    : "http://localhost:8000"); // docker compose locally

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Builds a self-contained server in .next/standalone so the Docker image stays small (Cloud Run or anywhere that runs Docker).
  output: "standalone",
  async headers() {
    // The browser must always check for a new service worker, or a fix could take days to land.
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
