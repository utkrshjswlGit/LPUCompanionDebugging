import { launchBrowser } from "../../lib/browser";
import { scrapeDashboardData } from "../../lib/scraper";

const UMS_ORIGIN = "https://ums.lpu.in";
const UMS_BASE   = `${UMS_ORIGIN}/lpuums`;

function parseCookieString(cookieStr, domain = "ums.lpu.in") {
  let decoded = cookieStr;
  try { decoded = decodeURIComponent(cookieStr); } catch (_) {}

  return decoded
    .split(";")
    .map((c) => {
      const idx = c.indexOf("=");
      if (idx === -1) return null;
      const name  = c.slice(0, idx).trim();
      const value = c.slice(idx + 1).trim();
      return { name, value, domain, path: "/" };
    })
    .filter(Boolean)
    .filter((c) => c.name && c.value);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token =
    req.query.token ||
    (req.headers.authorization || "").replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ error: "No session token provided" });
  }

  let browser = null;

  try {

    browser = await launchBrowser();

    const page = await browser.newPage();

    const cookieObjects = parseCookieString(token);
    if (cookieObjects.length > 0) {
      await page.setCookie(...cookieObjects);
    }

    await page.goto(`${UMS_BASE}/StudentDashboard.aspx`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    try {
      await page.waitForFunction(
        () => document.title !== "Just a moment..." && document.title !== "Attention Required! | Cloudflare",
        { timeout: 25000 }
      );
      await new Promise(r => setTimeout(r, 2000));
    } catch (e) {
      throw new Error("Cloudflare challenge blocked the request. Please log in again.");
    }

    const currentUrl = page.url();

    if (
      currentUrl.toLowerCase().includes("frmlogin") ||
      currentUrl.toLowerCase().includes("login.aspx")
    ) {
      return res.status(401).json({ error: "Session expired or invalid token" });
    }


    const dashboardData = await scrapeDashboardData(page);

    return res.status(200).json(dashboardData);

  } catch (err) {
    console.error("[Attendance] Error:", err.message);
    return res.status(502).json({ error: err.message });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
