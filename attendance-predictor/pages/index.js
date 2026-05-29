import { useEffect, useState, useMemo } from "react";
import { buildDashboard } from "../lib/predictor";
import styles from "../styles/Home.module.css";

const RISK_COLOR = {
  critical: "#e53e3e",
  high: "#dd6b20",
  medium: "#d69e2e",
  safe: "#38a169",
};

const RISK_LABEL = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  safe: "Safe",
};

function ProgressBar({ pct, color }) {
  const safeColor = color || (pct >= 75 ? "#38a169" : pct >= 65 ? "#d69e2e" : "#e53e3e");
  return (
    <div className={styles.barTrack}>
      <div
        className={styles.barFill}
        style={{ width: `${Math.min(pct, 100)}%`, background: safeColor }}
      />
    </div>
  );
}

function StatCard({ label, value, sub, color }) {
  return (
    <div className={styles.statCard}>
      <div className={styles.statLabel}>{label}</div>
      <div className={styles.statValue} style={{ color: color || "inherit" }}>
        {value}
      </div>
      {sub && <div className={styles.statSub}>{sub}</div>}
    </div>
  );
}

function SubjectRow({ subject }) {
  const { subjectCode, subjectName, prediction, remaining, dl, rawAttended, held } = subject;
  const color = RISK_COLOR[prediction.risk];
  return (
    <div className={styles.subjectRow} style={{ marginBottom: "24px", paddingBottom: "24px", borderBottom: "1px solid #e2e8f0" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "10px", marginBottom: "20px", paddingBottom: "15px", borderBottom: "1px solid #edf2f7" }}>
        <div style={{
          background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          color: "white",
          padding: "4px 16px",
          borderRadius: "20px",
          fontSize: "11px",
          fontWeight: "bold",
          letterSpacing: "0.5px",
          boxShadow: "0 4px 6px rgba(118, 75, 162, 0.2)"
        }}>
          {subjectCode}
        </div>
        <div className={styles.subjectName} style={{ fontWeight: "700", fontSize: "16px", color: "#1a202c", margin: "4px 0" }}>{subjectName}</div>
        <div className={styles.subjectPct} style={{ color, fontWeight: "900", fontSize: "36px" }}>
          {prediction.currentPct}%
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {[
          { label: "Attended / Delivered", value: `${rawAttended} / ${held}` },
          { label: "Duty Leave Applied", value: `${dl || 0} classes`, color: dl > 0 ? "#3182ce" : null },
          { label: "Classes Left in Semester", value: `${remaining} classes` },
          { label: "Max Possible Attendance", value: `${prediction.maxPossiblePct}%`, color: "#805ad5" },
          { label: "Can Bunk (to stay >75%)", value: `${prediction.maxBunkable} classes`, color: prediction.maxBunkable > 0 ? "#38a169" : null },
          { label: "Requirement for 75%", value: prediction.classesNeeded === "Not possible" ? "Not possible" : `Attend ${prediction.classesNeeded} classes`, color: prediction.classesNeeded > 0 ? "#e53e3e" : null },
          { label: "Requirement for 90%", value: prediction.classesNeeded90 === "Not possible" ? "Not possible" : `Attend ${prediction.classesNeeded90} classes`, color: "#3182ce" }
        ].map((item, idx) => (
          <div key={idx} style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "12px 14px",
            background: "#f8fafc",
            borderRadius: "10px",
            border: "1px solid #f1f5f9"
          }}>
            <span style={{ color: "#64748b", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>{item.label}</span>
            <strong style={{ fontSize: "13px", color: item.color || "#1e293b", textAlign: "right", marginLeft: "10px" }}>{item.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}



export default function Home() {
  const [detailData, setDetailData] = useState([]);
  const [dailySchedule, setDailySchedule] = useState({});
  const [endDate, setEndDate] = useState("2026-05-13");
  const [studentInfo, setStudentInfo] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasToken, setHasToken] = useState(true);
  const [lastSynced, setLastSynced] = useState(null);


  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [hasServerKey, setHasServerKey] = useState(true);
  const [twoCaptchaKey, setTwoCaptchaKey] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loadingStep, setLoadingStep] = useState(0);

  const loadingMessages = [
    "Connecting securely to UMS portal...",
    "Solving Cloudflare Turnstile CAPTCHA (takes ~10-15s)...",
    "Authenticating credentials and fetching attendance records..."
  ];

  useEffect(() => {
    const savedKey = localStorage.getItem("lpu_2captcha_key");
    if (savedKey) {
      setTwoCaptchaKey(savedKey);
    }

    async function checkServerKey() {
      try {
        const res = await fetch('/api/auth/start');
        const data = await res.json();
        if (data.hasServerKey !== undefined) {
          setHasServerKey(data.hasServerKey);
        }
      } catch (e) {
        console.error("Failed to check server key state", e);
      }
    }
    checkServerKey();
  }, []);

  const handleNativeLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    setLoadingStep(0);

    const interval = setInterval(() => {
      setLoadingStep(prev => Math.min(prev + 1, 2));
    }, 4500);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          twoCaptchaKey: !hasServerKey ? twoCaptchaKey : undefined
        })
      });

      const data = await res.json();
      clearInterval(interval);

      if (data.success) {
        localStorage.setItem("lpu_token", data.token);
        if (!hasServerKey && twoCaptchaKey) {
          localStorage.setItem("lpu_2captcha_key", twoCaptchaKey);
        }
        loadData();
      } else {
        setLoginError(data.error || "Login failed. Please verify credentials.");
        setPassword("");
      }
    } catch (err) {
      clearInterval(interval);
      setLoginError("Network connection error. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };


  async function loadData() {
    setLoading(true);
    try {
      const token = localStorage.getItem("lpu_token");
      if (!token) {
        setHasToken(false);
        setLoading(false);
        return;
      }

      setHasToken(true);
      const res = await fetch(`/api/attendance?token=${token}`);
      if (res.status === 401) {
        localStorage.removeItem("lpu_token");
        setHasToken(false);
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error(`API returned ${res.status}`);

      const { detail, summary, dailySchedule: ds } = await res.json();
      setDetailData(detail);
      setDailySchedule(ds || {});
      setStudentInfo(summary);
      setLastSynced(new Date());

    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const remainingData = useMemo(() => {
    const data = {};
    const JS_DAY_TO_KEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    if (Object.keys(dailySchedule).length > 0) {
      const now = new Date();
      const startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);
      if (now.getHours() >= 17) startDate.setDate(startDate.getDate() + 1);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      for (const code of Object.keys(dailySchedule)) data[code] = 0;
      for (let d = new Date(startDate); d <= end; d.setDate(d.getDate() + 1)) {
        const dayKey = JS_DAY_TO_KEY[d.getDay()];
        for (const [code, schedule] of Object.entries(dailySchedule)) {
          data[code] = (data[code] || 0) + (schedule[dayKey] || 0);
        }
      }
    }
    return data;
  }, [dailySchedule, endDate]);

  const dashboard = useMemo(() => {
    if (detailData.length === 0) return null;
    return buildDashboard(detailData, remainingData);
  }, [detailData, remainingData]);

  if (loading) return <div className={styles.centered}><div className={styles.spinner} /><p>Connecting...</p></div>;

  if (!hasToken) {
    return (
      <div className={styles.loginContainer}>
        <div className={styles.loginHeader}>
          <h1 className={styles.loginTitle}>Attendance Predictor</h1>
          <p className={styles.loginSubtitle}>LPU Student Companion</p>
        </div>

        <div className={styles.loginCard}>
          {loginError && (
            <div style={{ background: '#fff5f5', color: '#e53e3e', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', fontWeight: '600', border: '1px solid #fed7d7', textAlign: 'left' }}>
              ⚠ {loginError}
            </div>
          )}

          {loginLoading ? (
            <div style={{ color: '#4a5568', padding: '30px 10px', textAlign: 'center' }}>
              <div className={styles.spinner} style={{ margin: '0 auto 20px auto' }} />
              <p style={{ fontWeight: '700', fontSize: '16px', color: '#2d3748', margin: '0 0 8px 0' }}>
                Authenticating Session
              </p>
              <p style={{ color: '#718096', fontSize: '14px', margin: 0, minHeight: '40px', transition: 'all 0.3s' }}>
                {loadingMessages[loadingStep]}
              </p>
            </div>
          ) : (
            <form onSubmit={handleNativeLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#4a5568', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Registration Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. 12015099"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  required
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e0', fontSize: '15px', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#4a5568', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Password
                </label>
                <input
                  type="password"
                  placeholder="UMS Portal Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e0', fontSize: '15px', outline: 'none' }}
                />
              </div>



              <button
                type="submit"
                className={styles.loginSubmitBtn}
                style={{ marginTop: '10px' }}
              >
                Log In & Sync Attendance
              </button>
            </form>
          )}

          <div className={styles.infoSection}>
            <div className={styles.infoItem}>Live UMS Sync</div>
            <div className={styles.infoItem}>Bunk Predictor</div>
            <div className={styles.infoItem}>DL Management</div>
          </div>

          <div className={styles.privacyNote}>
            <strong>Privacy & Security:</strong> We do not store your credentials. This is an independent open-source project designed for student convenience and is not officially affiliated with LPU. Please cross-check with the official UMS portal for final academic records.
          </div>

          <details className={styles.loginDevDetails}>
            <summary>Developed by Utkarsh Jaiswal <span className={styles.arrow}>▾</span></summary>
            <div className={styles.devContent}>
              <p className={styles.devEmail}>utkrshjswl@gmail.com</p>
              <a
                href="https://www.instagram.com/utkrshjswl/"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.instaLink}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{ verticalAlign: 'middle', marginRight: '4px' }}>
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
                @utkrshjswl
              </a>
            </div>
          </details>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;
  const { overall, subjects } = dashboard;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Attendance Predictor</h1>
          <div className={styles.subtitle}>{studentInfo?.studentName} | {studentInfo?.regNo}</div>
        </div>
        <button onClick={() => { localStorage.removeItem("lpu_token"); setHasToken(false); }} className={styles.signOutBtn}>Sign Out</button>
      </div>

      <div className={styles.card}>
        <div className={styles.bigPct} style={{ color: RISK_COLOR[overall.risk] }}>{overall.currentPct}%</div>
        <ProgressBar pct={overall.currentPct} />
      </div>

      <div className={styles.statGrid}>
        <StatCard label="Max bunkable" value={overall.maxBunkable} sub="classes" />
        <StatCard label="Forecast" value={`${overall.forecastPct}%`} sub="at current rate" color={RISK_COLOR[overall.risk]} />
      </div>

      <div className={styles.card}>
        <div className={styles.subjectList}>
          {subjects.map((s) => (
            <SubjectRow key={s.subjectCode} subject={s} />
          ))}
        </div>
      </div>

      <div className={styles.footer}>© 2026 Attendance Predictor · Independent Student Project</div>
    </div>
  );
}
