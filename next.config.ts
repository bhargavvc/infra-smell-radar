import type { NextConfig } from "next";

const ghPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  // Disable Next.js telemetry (no outbound network calls at runtime)
  // Run `pnpm next telemetry disable` too for persistent opt-out
  turbopack: {
    root: __dirname,
  },
  output: "export",
  basePath: ghPages ? "/infra-smell-radar" : undefined,
  assetPrefix: ghPages ? "/infra-smell-radar/" : undefined,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
