const nextConfig = {
  reactStrictMode: true,

  // Keep Puppeteer + Chromium as external server-side packages.
  // They cannot be bundled by webpack — they rely on native binaries.
  // Note: Next.js 14 uses `experimental.serverComponentsExternalPackages` for App Router.
  //       For Pages Router API routes we must also use webpack `externals`.
  experimental: {
    serverComponentsExternalPackages: [
      "puppeteer-extra",
      "puppeteer-extra-plugin-stealth",
      "puppeteer-core",
      "@sparticuz/chromium",
    ],
    outputFileTracingIncludes: {
      "/api/**/*": [
        "./node_modules/@sparticuz/chromium/**/*",
        "./node_modules/puppeteer-extra/**/*",
        "./node_modules/puppeteer-extra-plugin-*/**/*"
      ],
    },
  },

  webpack: (config, { isServer }) => {
    if (isServer) {
      // Prevent webpack from bundling these packages so their
      // native binaries stay in place on Vercel's Lambda filesystem.
      config.externals = [
        ...(Array.isArray(config.externals) ? config.externals : [config.externals]),
        "@sparticuz/chromium",
        "puppeteer-core",
        "puppeteer-extra",
        "puppeteer-extra-plugin-stealth",
      ];
    }
    return config;
  },
};

module.exports = nextConfig;
