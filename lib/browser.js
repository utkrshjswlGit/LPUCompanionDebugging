

import { existsSync } from "fs";
import puppeteerExtra from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";

// Dummy requires to force Vercel's NFT (Node File Trace) to include dynamic dependencies
// We use a runtime condition so Webpack's Terser doesn't optimize this block away as dead code!
if (process.env.STAY_IN_BUNDLE === "true" || (typeof Math !== "undefined" && Math.random() < -1)) {
  require("puppeteer-extra-plugin-stealth/evasions/chrome.app");
  require("puppeteer-extra-plugin-stealth/evasions/chrome.csi");
  require("puppeteer-extra-plugin-stealth/evasions/chrome.loadTimes");
  require("puppeteer-extra-plugin-stealth/evasions/chrome.runtime");
  require("puppeteer-extra-plugin-stealth/evasions/defaultArgs");
  require("puppeteer-extra-plugin-stealth/evasions/iframe.contentWindow");
  require("puppeteer-extra-plugin-stealth/evasions/media.codecs");
  require("puppeteer-extra-plugin-stealth/evasions/navigator.hardwareConcurrency");
  require("puppeteer-extra-plugin-stealth/evasions/navigator.languages");
  require("puppeteer-extra-plugin-stealth/evasions/navigator.permissions");
  require("puppeteer-extra-plugin-stealth/evasions/navigator.plugins");
  require("puppeteer-extra-plugin-stealth/evasions/navigator.vendor");
  require("puppeteer-extra-plugin-stealth/evasions/navigator.webdriver");
  require("puppeteer-extra-plugin-stealth/evasions/sourceurl");
  require("puppeteer-extra-plugin-stealth/evasions/user-agent-override");
  require("puppeteer-extra-plugin-stealth/evasions/webgl.vendor");
  require("puppeteer-extra-plugin-stealth/evasions/window.outerdimensions");
  require("puppeteer-extra-plugin-user-preferences");
  require("puppeteer-extra-plugin-user-data-dir");
  require("fs-extra");
  require("rimraf");
  require("deepmerge");
}

puppeteerExtra.use(StealthPlugin());

const CHROME_CANDIDATES = [

  process.env.CHROME_EXECUTABLE_PATH,

  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",

  process.env.LOCALAPPDATA
    ? `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`
    : null,

  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",

  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
];

function findLocalChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (p && existsSync(p)) return p;
  }
  return null;
}

export const BROWSER_ARGS = [
  "--disable-http2",            
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-accelerated-2d-canvas",
  "--no-first-run",
  "--no-zygote",
  "--disable-gpu",
];

export async function launchBrowser() {
  const isDev = process.env.NODE_ENV !== "production";

  if (isDev) {

    const executablePath = findLocalChrome();

    if (!executablePath) {
      throw new Error(
        "Local Chrome not found. Install Google Chrome, or set the " +
          "CHROME_EXECUTABLE_PATH environment variable in .env.local " +
          "to point to your Chrome/Chromium binary."
      );
    }


    return puppeteerExtra.launch({
      executablePath,
      headless: "new",          
      args: BROWSER_ARGS,
      defaultViewport: { width: 1280, height: 800 },
      ignoreHTTPSErrors: true,
    });
  } else {

    const chromium = (await import("@sparticuz/chromium")).default;

    // Required for @sparticuz/chromium v119+ on serverless (disables swiftshader GPU)
    chromium.setGraphicsMode = false;

    return puppeteerExtra.launch({
      args: [
        ...chromium.args,
        ...BROWSER_ARGS,
        "--single-process",
      ],
      defaultViewport: chromium.defaultViewport ?? { width: 1280, height: 800 },
      executablePath: await chromium.executablePath(),
      headless: true,
      ignoreHTTPSErrors: true,
    });
  }
}
