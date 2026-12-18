import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "utfs.io" },
      { protocol: "https", hostname: "*.ufs.sh" },
      { protocol: "https", hostname: "image.mux.com" },
      { protocol: "https", hostname: "img.clerk.com" },
    ],
  },
  // @react-pdf/renderer must run in Node, not be bundled for the edge.
  serverExternalPackages: ["@react-pdf/renderer"],
};

export default nextConfig;
