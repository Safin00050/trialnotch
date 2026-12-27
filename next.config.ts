import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@primuslabs/zktls-core-sdk"],
  outputFileTracingIncludes: {
    "/api/**": [
      "./node_modules/@primuslabs/zktls-core-sdk/dist/**/*",
      "./node_modules/tslib/**/*",
    ],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
