import "dotenv/config";
import express from "express";
import { launchBrowser } from "./lib/browser.js";
import { scrapeDashboardData } from "./lib/scraper.js";

// ── Bootstrap ──────────────────────────────────────────────────────────────
const app  = express();
const PORT = process.env.PORT || 3001;
const SERVICE_SECRET = process.env.SERVICE_SECRET;

app.use(express.json());

// ── Auth middleware ────────────────────────────────────────────────────────
// Vercel sends x-service-key on every request; reject anything else.
function requireServiceKey(req, res, next) {
  if (!SERVICE_SECRET) {
    console.error("[auth] SERVICE_SECRET is not set — refusing all requests.");
    return res.status(500).json({ error: "Service is not configured correctly." });
  }
  if (req.headers["x-service-key"] !== SERVICE_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// ── Helpers ────────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function solveTurnstile(apiKey, sitekey, pageUrl) {
  const submitRes = await fetch("https://2captcha.com/in.php", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      key: apiKey, method: "turnstile", sitekey, pageurl: pageUrl, json: "1",
    }).toString(),
  });
  const submitJson = await submitRes.json();
  if (submitJson.status !== 1) {
    throw new Error(`2Captcha submission failed: ${submitJson.request || JSON.stringify(submitJson)}`);
  }

  const taskId = submitJson.request;
  for (let attempt = 1; attempt <= 24; attempt++) {
    await sleep(5000);
    const pollRes  = await fetch(`https://2captcha.com/res.php?key=${apiKey}&action=get&id=${taskId}&json=1`);
    const pollJson = await pollRes.json();
    if (pollJson.status === 1)                     return pollJson.request;
    if (pollJson.request === "CAPCHA_NOT_READY")   continue;
    throw new Error(`2Captcha solver error: ${pollJson.request}`);
  }
  throw new Error("2Captcha timed out (2 min). Please try again.");
}

// ── Routes ─────────────────────────────────────────────────────────────────

// Health check — no auth, used for EC2 uptime monitoring
app.get("/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));

// POST /login
// Body: { username, password, twoCaptchaKey? }
// Returns: { success, token, dashboardData }
app.post("/login", requireServiceKey, async (req, res) => {
  const { username, password, twoCaptchaKey } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Registration number and password are required." });
  }

  const apiKey = process.env.TWOCAPTCHA_API_KEY || twoCaptchaKey;
  if (!apiKey) {
    return res.status(400).json({
      error: "2Captcha API Key is missing. Set TWOCAPTCHA_API_KEY on the server or pass twoCaptchaKey in the request.",
    });
  }

  const UMS_URL          = "https://ums.lpu.in/lpuums/";
  const TURNSTILE_SITEKEY = "0x4AAAAAABqizXa69CuLKKuQ";
  let browser = null;

  try {
    browser = await launchBrowser();
    const page = await browser.newPage();

    await page.goto(UMS_URL, { waitUntil: "domcontentloaded", timeout: 30000 });

    try {
      await page.waitForSelector('input[type="password"], #TxtpwdAutoId_8767', { timeout: 25000 });
    } catch {
      const title   = await page.title();
      const snippet = (await page.content()).substring(0, 300).replace(/\n/g, "");
      throw new Error(`Login form did not appear. Title: "${title}". Snippet: ${snippet}`);
    }

    const formFields = await page.evaluate(() => {
      const getVal = (name) => {
        const el = document.querySelector(`[name="${name}"]`) || document.querySelector(`#${name}`);
        return el ? el.value : "";
      };
      const pwdField  = document.querySelector('input[type="password"]');
      const submitBtn = document.querySelector('input[type="submit"][value="Login"], input[type="submit"][value="LOGIN"]');
      const ddl       = document.querySelector('select[name="DropDownList1"]');
      return {
        __VIEWSTATE:          getVal("__VIEWSTATE"),
        __VIEWSTATEGENERATOR: getVal("__VIEWSTATEGENERATOR"),
        __EVENTVALIDATION:    getVal("__EVENTVALIDATION"),
        __SCROLLPOSITIONX:    getVal("__SCROLLPOSITIONX") || "0",
        __SCROLLPOSITIONY:    getVal("__SCROLLPOSITIONY") || "0",
        pwdName: pwdField  ? pwdField.name  : "TxtpwdAutoId_8767",
        btnName: submitBtn ? submitBtn.name : "iBtnLogins150203125",
        ddlValue: ddl ? (ddl.options[ddl.selectedIndex]?.value || "1") : "1",
      };
    });

    const turnstileToken = await solveTurnstile(apiKey, TURNSTILE_SITEKEY, UMS_URL);

    await page.evaluate(({ fields, user, pwd, token }) => {
      const set = (name, value) => {
        const el = document.querySelector(`[name="${name}"]`);
        if (el) el.value = value;
      };
      set("__VIEWSTATE",          fields.__VIEWSTATE);
      set("__VIEWSTATEGENERATOR", fields.__VIEWSTATEGENERATOR);
      set("__EVENTVALIDATION",    fields.__EVENTVALIDATION);
      set("__SCROLLPOSITIONX",    fields.__SCROLLPOSITIONX);
      set("__SCROLLPOSITIONY",    fields.__SCROLLPOSITIONY);
      set("DropDownList1",        fields.ddlValue);
      set("txtU",                 user);
      set(fields.pwdName,         pwd);
      set("cf-turnstile-response", token);
    }, { fields: formFields, user: username, pwd: password, token: turnstileToken });

    // Register navigation listener BEFORE clicking to avoid detached-frame race.
    try {
      const navigationPromise = page.waitForNavigation({
        waitUntil: "domcontentloaded",
        timeout: 20000,
      });
      await page.evaluate((btnName) => {
        const btn = document.querySelector(`[name="${btnName}"]`);
        if (btn) btn.click();
        else { const form = document.querySelector("form"); if (form) form.submit(); }
      }, formFields.btnName);
      await navigationPromise;
    } catch (navErr) {
      if (navErr.name === "TimeoutError" || navErr.message.includes("detached")) {
        console.warn("[login] Navigation timeout/detach — checking page state...");
      } else {
        throw navErr;
      }
    }

    const finalUrl = page.url();
    if (finalUrl.includes("lpuums/") && !finalUrl.includes("Dashboard")) {
      const errorMsg = await page.evaluate(() => {
        const scripts = Array.from(document.querySelectorAll("script"));
        for (const s of scripts) {
          const m = s.textContent?.match(/DisplayAlert\('([^']+)'\)/i);
          if (m) return m[1];
        }
        return document.querySelector(".error-message,.alert,#lblError")?.innerText
          || "Login failed. Please verify your credentials.";
      });
      return res.status(401).json({ success: false, error: errorMsg });
    }

    const cookies = await page.cookies();
    const token   = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    if (!token) throw new Error("Login appeared to succeed but no session cookie was found.");

    let dashboardData = null;
    try { dashboardData = await scrapeDashboardData(page); }
    catch (e) { console.error("[login] Scrape error:", e.message); }

    return res.status(200).json({ success: true, token, dashboardData });

  } catch (err) {
    console.error("[login] Error:", err.message);
    return res.status(500).json({ success: false, error: err.message || "Server error during login." });
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
});

// GET /attendance
// Header: x-session-token: <cookie string>
// Returns: dashboardData
app.get("/attendance", requireServiceKey, async (req, res) => {
  const token = req.headers["x-session-token"];
  if (!token) return res.status(401).json({ error: "No session token provided" });

  const UMS_BASE = "https://ums.lpu.in/lpuums";
  let browser = null;

  try {
    browser = await launchBrowser();
    const page = await browser.newPage();

    const cookieObjects = parseCookieString(token);
    if (cookieObjects.length > 0) await page.setCookie(...cookieObjects);

    await page.goto(`${UMS_BASE}/StudentDashboard.aspx`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    try {
      await page.waitForFunction(
        () => document.title !== "Just a moment..." && document.title !== "Attention Required! | Cloudflare",
        { timeout: 25000 }
      );
      await sleep(2000);
    } catch {
      throw new Error("Cloudflare challenge blocked the request. Please log in again.");
    }

    const currentUrl = page.url();
    if (currentUrl.toLowerCase().includes("frmlogin") || currentUrl.toLowerCase().includes("login.aspx")) {
      return res.status(401).json({ error: "Session expired or invalid token" });
    }

    const dashboardData = await scrapeDashboardData(page);
    return res.status(200).json(dashboardData);

  } catch (err) {
    console.error("[attendance] Error:", err.message);
    return res.status(502).json({ error: err.message });
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
});

// ── Start ──────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[aws-service] Puppeteer service running on port ${PORT}`);
  if (!SERVICE_SECRET) console.warn("[aws-service] WARNING: SERVICE_SECRET is not set!");
});
