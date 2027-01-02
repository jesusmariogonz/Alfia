import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/screener", destination: "/smart-chart", permanent: false },
      { source: "/chart-smart", destination: "/smart-chart", permanent: false },
      { source: "/chart-scan", destination: "/smart-chart", permanent: false },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.pexels.com",
      },
    ],
  },
};

export default nextConfig;
