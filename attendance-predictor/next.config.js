const nextConfig = {
  reactStrictMode: true,
  // Keep Puppeteer + Chromium as external server-side packages.
  // They cannot be bundled by webpack — they rely on native binaries.
  // Note: Next.js 14 uses `experimental.serverComponentsExternalPackages`.
  //       Next.js 15+ uses the top-level `serverExternalPackages`.
  experimental: {
    serverComponentsExternalPackages: [
      "puppeteer-extra",
      "puppeteer-extra-plugin-stealth",
      "puppeteer-core",
      "@sparticuz/chromium",
    ],
  },
};

module.exports = nextConfig;
