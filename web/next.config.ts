import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Builds a self-contained server in .next/standalone so the Docker image stays small (Cloud Run or anywhere that runs Docker).
  output: "standalone",
};

export default nextConfig;
