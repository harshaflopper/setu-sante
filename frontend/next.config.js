/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: false,
  // a second build folder lets a production check run while the dev server uses .next
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: { serverActions: { bodySizeLimit: '8mb' } },
};
