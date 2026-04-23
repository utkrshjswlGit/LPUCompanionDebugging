# Attendance Predictor

A web app that fetches university attendance data and shows predictions, embedded inside your university mobile app via WebView.

## Project structure

```
attendance-predictor/
├── pages/
│   ├── index.js              ← Step 4: Dashboard UI
│   ├── _app.js
│   └── api/
│       └── attendance.js     ← Step 2: Proxy API (calls university servers)
├── lib/
│   └── predictor.js          ← Step 3: Prediction math engine
├── styles/
│   ├── Home.module.css
│   └── globals.css
├── AttendancePredictorScreen.js  ← Step 6: React Native WebView tab
├── next.config.js
├── TESTING.sh                ← Step 5: Testing guide
└── package.json
```

## Quick start

```bash
npm install
npm run dev
# Open http://localhost:3000?token=TEST123
```

Mock data is returned automatically in development — no real token needed.

## Configuration

Create `.env.local`:
```
UNIVERSITY_API_BASE=https://your-real-university-api.com/api
```

## Deployment (Vercel)

```bash
npx vercel
```

Set `UNIVERSITY_API_BASE` in Vercel environment variables.

## Mobile integration (React Native)

1. Copy `AttendancePredictorScreen.js` into your RN project
2. `npm install react-native-webview`
3. Change `PREDICTOR_URL` to your deployed URL
4. Add to your Tab Navigator (see comments inside the file)

## How the prediction math works

Given: `held`, `attended`, `remaining` classes per subject

- **Current %** = `attended / held × 100`
- **Classes needed** = `ceil(0.75 × (held + remaining) − attended)`
- **Max bunkable** = `floor(attended + remaining − 0.75 × (held + remaining))`
- **Forecast** = project forward at current attendance rate

All logic is in `lib/predictor.js` — pure math, no ML library needed.

## Adapting to your university's API

Edit `pages/api/attendance.js`:
- Change `UNIVERSITY_API_BASE`
- Adjust the auth header (Bearer token vs cookie vs basic auth)
- Map the real API response shape to the fields the UI expects
- Update `getMockData()` to match your API's real response shape
