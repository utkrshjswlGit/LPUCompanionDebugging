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

    await page.setUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );
    await page.setExtraHTTPHeaders({
      "Accept-Language": "en-US,en;q=0.9",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    });

    const cookieObjects = parseCookieString(token);
    if (cookieObjects.length > 0) {
      await page.setCookie(...cookieObjects);
    }

    await page.goto(`${UMS_BASE}/StudentDashboard.aspx`, {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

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
