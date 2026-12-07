import type { NextConfig } from "next";
const nextConfig: NextConfig = { output: "export", trailingSlash: true, images: { unoptimized: true }, basePath: process.env.GITHUB_ACTIONS ? "/indoor-golf-solutions-quote-builder" : "", turbopack: { root: process.cwd() } };
export default nextConfig;
