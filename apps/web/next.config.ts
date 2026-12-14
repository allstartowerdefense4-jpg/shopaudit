import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright", "axe-core", "pdfkit", "cheerio"],
  transpilePackages: ["@shopaudit/shared"],
};

export default nextConfig;
