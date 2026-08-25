const nextConfig = {
  reactStrictMode: true,

  // Keep Puppeteer + Chromium as external server-side packages.
  experimental: {
    serverComponentsExternalPackages: [
      "@sparticuz/chromium",
    ],
    outputFileTracingIncludes: {
      "/api/**/*": [
        "./node_modules/@sparticuz/chromium/**/*",
        "./node_modules/puppeteer-extra-plugin-stealth/**/*",
        "./node_modules/puppeteer-extra-plugin-user-preferences/**/*",
        "./node_modules/puppeteer-extra-plugin-user-data-dir/**/*"
      ],
    },
  },

  webpack: (config, { isServer }) => {
    if (isServer) {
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
