# LPU Companion

A web app for LPU students that automatically fetches live attendance data from the UMS portal, predicts future attendance, and includes a CGPA planner.

## Features

- Live attendance sync from UMS (bypasses Cloudflare using headless Chrome + stealth)
- Per-subject bunk calculator — how many classes you can skip / need to attend
- Semester-end attendance forecast
- Academic holiday manager with per-user local storage
- CGPA planner with auto-detected current CGPA and semester
- Attendance bonus support (up to 10%)

## Tech stack

- **Next.js 14** (Pages Router)
- **Puppeteer Core + puppeteer-extra-plugin-stealth** — bypasses Cloudflare WAF
- **@sparticuz/chromium** — serverless Chromium for Vercel
- **2Captcha** — solves Cloudflare Turnstile on the login page
- **Vercel** — deployment target

## Project structure

```
attendance-predictor/
├── pages/
│   ├── index.js              ← Dashboard UI + login form
│   ├── _app.js
│   └── api/
│       ├── attendance.js     ← Fetches UMS data via headless browser
│       └── auth/
│           ├── login.js      ← Puppeteer Stealth login + 2Captcha
│           └── start.js      ← Checks if server 2Captcha key exists
├── lib/
│   ├── browser.js            ← Shared Puppeteer launcher (dev/prod split)
│   └── predictor.js          ← Attendance prediction math
├── components/
│   └── CgpaPlanner.js        ← CGPA planning tab
├── styles/
│   ├── Home.module.css
│   └── globals.css
├── public/
├── next.config.js
├── vercel.json               ← 60s timeout + 1024 MB RAM for API routes
└── package.json
```

## Local development

**Requirements:** Google Chrome installed (used instead of @sparticuz/chromium in dev)

```bash
cd attendance-predictor
npm install
```

Create `.env.local`:
```
TWOCAPTCHA_API_KEY=your_key_here
```

```bash
npm run dev
```

Open http://localhost:3000, enter your LPU registration number and password.

If you do not set `TWOCAPTCHA_API_KEY` in `.env.local`, the login form will prompt the user to enter their own 2Captcha key.

## How login works

1. Puppeteer launches a real Chrome instance (dev) or @sparticuz/chromium (prod)
2. Navigates to `ums.lpu.in` — stealth patches hide automation fingerprints
3. Scrapes live ASP.NET form fields (`__VIEWSTATE`, etc.)
4. Sends the Cloudflare Turnstile widget to 2Captcha and waits for the solution (~10-15s)
5. Injects credentials + CAPTCHA token and submits the form inside the browser
6. Extracts the full session cookie string and returns it to the frontend
7. Frontend stores the cookie in `localStorage` as `lpu_token`

## How attendance fetch works

1. Puppeteer launches and injects the stored session cookies
2. Navigates to `StudentDashboard.aspx` — Cloudflare managed challenge auto-clears inside a real browser
3. All UMS API calls (`StudentAttendanceSummary`, `GetStudentBasicInformation`, `GetTimeTable`) are made from inside `page.evaluate()` so they carry the full cookie jar and Cloudflare clearance
4. Response is parsed server-side and returned as `{ detail, summary, dailySchedule, cgpaInfo }`

## How prediction math works

Given `held`, `attended`, `remaining` classes per subject:

- **Current %** = `attended / held x 100`
- **Classes needed to reach 75%** = `ceil(0.75 x (held + remaining) - attended)`
- **Max bunkable** = `floor(attended + remaining - 0.75 x (held + remaining))`
- **Semester-end forecast** = projects forward at the current attendance rate

All logic is in `lib/predictor.js` — pure math, no ML.

## Deployment (Vercel)

1. Push to GitHub
2. Import the repo in vercel.com
3. Set the root directory to `attendance-predictor`
4. Add environment variable:
   ```
   TWOCAPTCHA_API_KEY = your_key_here
   ```
5. Deploy

`vercel.json` already configures 60s timeout and 1024 MB RAM for the login and attendance routes (required for Puppeteer).

## Per-user data

Holiday lists are stored in `localStorage` under a per-user key (`lpu_holidays_<regNo>`) so multiple students sharing a device each get their own holiday list. Manually added holidays are shown in red with a removal hint; preset academic holidays appear in the default style.
