import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable Next.js telemetry (no outbound network calls at runtime)
  // Run `pnpm next telemetry disable` too for persistent opt-out
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
