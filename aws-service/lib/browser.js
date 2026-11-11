import { existsSync } from "fs";
import puppeteerExtra from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";

puppeteerExtra.use(StealthPlugin());

const BROWSER_ARGS = [
  "--disable-http2",
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-accelerated-2d-canvas",
  "--no-first-run",
  "--no-zygote",
  "--disable-gpu",
];

const CHROME_CANDIDATES = [
  process.env.CHROME_EXECUTABLE_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
  "/snap/bin/chromium",
];

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (p && existsSync(p)) return p;
  }
  return null;
}

export async function launchBrowser() {
  const executablePath = findChrome();
  if (!executablePath) {
    throw new Error(
      "Chrome/Chromium not found on this machine. Install it with: sudo yum install -y chromium  (or apt-get install chromium-browser)"
    );
  }

  return puppeteerExtra.launch({
    executablePath,
    headless: "new",
    args: BROWSER_ARGS,
    defaultViewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: true,
  });
}
