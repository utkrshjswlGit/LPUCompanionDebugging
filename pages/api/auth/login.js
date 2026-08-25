import { launchBrowser } from "../../../lib/browser";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function solveTurnstile(apiKey, sitekey, pageUrl) {

  const submitRes = await fetch("https://2captcha.com/in.php", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      key: apiKey,
      method: "turnstile",
      sitekey,
      pageurl: pageUrl,
      json: "1",
    }).toString(),
  });

  const submitJson = await submitRes.json();
  if (submitJson.status !== 1) {
    throw new Error(
      `2Captcha task submission failed: ${submitJson.request || JSON.stringify(submitJson)}`
    );
  }

  const taskId = submitJson.request;
  const maxAttempts = 24; 

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await sleep(5000);
    const pollRes = await fetch(
      `https://2captcha.com/res.php?key=${apiKey}&action=get&id=${taskId}&json=1`
    );
    const pollJson = await pollRes.json();

    if (pollJson.status === 1) return pollJson.request;          
    if (pollJson.request === "CAPCHA_NOT_READY") continue;       
    throw new Error(`2Captcha solver error: ${pollJson.request}`); 
  }

  throw new Error("2Captcha timed out (2 min). Please try again.");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { username, password, twoCaptchaKey } = req.body;

  if (!username || !password) {
    return res
      .status(400)
      .json({ error: "Registration number and password are required." });
  }

  const apiKey = process.env.TWOCAPTCHA_API_KEY || twoCaptchaKey;
  if (!apiKey) {
    return res.status(400).json({
      error:
        "2Captcha API Key is missing. Please set TWOCAPTCHA_API_KEY in your .env file or enter it in the form.",
    });
  }

  const UMS_URL = "https://ums.lpu.in/lpuums/";
  const TURNSTILE_SITEKEY = "0x4AAAAAABqizXa69CuLKKuQ";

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

    await page.goto(UMS_URL, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    // On Vercel IPs, Cloudflare might throw a full-page challenge BEFORE the login page.
    // Wait up to 25s for the actual login form (or the password field) to appear.
    try {
      await page.waitForSelector('input[type="password"], #TxtpwdAutoId_8767', { timeout: 25000 });
    } catch (e) {
      const pageTitle = await page.title();
      const pageHtml = await page.content();
      const snippet = pageHtml.substring(0, 300).replace(/\n/g, "");
      throw new Error(`Login form did not appear. Title: "${pageTitle}". HTML snippet: ${snippet}... Vercel IP might be blocked by Cloudflare.`);
    }

    const formFields = await page.evaluate(() => {
      const getVal = (name) => {
        const el =
          document.querySelector(`[name="${name}"]`) ||
          document.querySelector(`#${name}`);
        return el ? el.value : "";
      };

      const pwdField = document.querySelector('input[type="password"]');
      const pwdName = pwdField ? pwdField.name : "TxtpwdAutoId_8767";

      const submitBtn = document.querySelector('input[type="submit"][value="Login"], input[type="submit"][value="LOGIN"]');
      const btnName = submitBtn ? submitBtn.name : "iBtnLogins150203125";

      const ddl = document.querySelector('select[name="DropDownList1"]');
      const ddlValue = ddl
        ? (ddl.options[ddl.selectedIndex]?.value || "1")
        : "1";

      return {
        __VIEWSTATE: getVal("__VIEWSTATE"),
        __VIEWSTATEGENERATOR: getVal("__VIEWSTATEGENERATOR"),
        __EVENTVALIDATION: getVal("__EVENTVALIDATION"),
        __SCROLLPOSITIONX: getVal("__SCROLLPOSITIONX") || "0",
        __SCROLLPOSITIONY: getVal("__SCROLLPOSITIONY") || "0",
        pwdName,
        btnName,
        ddlValue,
      };
    });


    const turnstileToken = await solveTurnstile(apiKey, TURNSTILE_SITEKEY, UMS_URL);



    await page.evaluate(
      ({ fields, user, pwd, token }) => {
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
      },
      {
        fields: formFields,
        user: username,
        pwd: password,
        token: turnstileToken,
      }
    );

    try {
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }),
        page.evaluate((btnName) => {
          const btn = document.querySelector(`[name="${btnName}"]`);
          if (btn) btn.click();
          else {
            const form = document.querySelector("form");
            if (form) form.submit();
          }
        }, formFields.btnName),
      ]);
    } catch (navErr) {
      if (navErr.name === 'TimeoutError') {
        console.warn("[Login] Navigation timeout, proceeding to check page state for errors...");
      } else {
        throw navErr;
      }
    }

    const finalUrl = page.url();

    if (finalUrl.includes("lpuums/") && !finalUrl.includes("Dashboard")) {

      const errorMsg = await page.evaluate(() => {

        const alertPatterns = [
          () => {
            const scripts = Array.from(document.querySelectorAll("script"));
            for (const s of scripts) {
              const m = s.textContent?.match(/DisplayAlert\('([^']+)'\)/i);
              if (m) return m[1];
            }
            return null;
          },
          () => document.querySelector(".error-message, .alert, #lblError")?.innerText || null,
          () => {
            const body = document.body?.innerText || "";
            if (body.includes("Invalid")) return "Invalid username or password.";
            if (body.includes("verification")) return "Cloudflare verification failed.";
            return null;
          },
        ];

        for (const fn of alertPatterns) {
          const msg = fn();
          if (msg) return msg;
        }
        return "Login failed. Please verify your credentials.";
      });

      return res.status(401).json({ success: false, error: errorMsg });
    }

    const cookies = await page.cookies();
    const sessionCookie = cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");

    if (!sessionCookie) {
      throw new Error("Login appeared to succeed but no session cookie was found.");
    }

    return res.status(200).json({ success: true, token: sessionCookie });


  } catch (err) {
    console.error("[Login] Error:", err.message);
    return res.status(500).json({
      success: false,
      error: err.message || "Server error during login.",
    });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
