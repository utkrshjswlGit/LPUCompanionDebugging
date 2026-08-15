import { useEffect, useState, useMemo } from "react";
import { buildDashboard } from "../lib/predictor";
import CgpaCalculator from "../components/CgpaCalculator";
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
  const [activeTab, setActiveTab] = useState("attendance");

  const [detailData, setDetailData] = useState([]);
  const [dailySchedule, setDailySchedule] = useState({});
  const [endDate, setEndDate] = useState("2026-12-11");
  const [holidays, setHolidays] = useState([
    "2026-10-02",
    "2026-10-20",
    "2026-10-26",
    "2026-11-07",
    "2026-11-08",
    "2026-11-09",
    "2026-11-10",
    "2026-11-24",
    "2026-12-25"
  ]);
  const [newHolidayDate, setNewHolidayDate] = useState("");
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
    if (savedKey) setTwoCaptchaKey(savedKey);

    const savedEndDate = localStorage.getItem("lpu_sem_end_date");
    if (savedEndDate) setEndDate(savedEndDate);

    const savedHolidays = localStorage.getItem("lpu_holidays");
    if (savedHolidays) {
      try {
        setHolidays(JSON.parse(savedHolidays));
      } catch (e) {
        console.error("Failed to parse holidays", e);
      }
    } else {
      localStorage.setItem("lpu_holidays", JSON.stringify([
        "2026-10-02",
        "2026-10-20",
        "2026-10-26",
        "2026-11-07",
        "2026-11-08",
        "2026-11-09",
        "2026-11-10",
        "2026-11-24",
        "2026-12-25"
      ]));
    }

    async function checkServerKey() {
      try {
        const res = await fetch('/api/auth/start');
        const data = await res.json();
        if (data.hasServerKey !== undefined) setHasServerKey(data.hasServerKey);
      } catch (e) {
        console.error("Failed to check server key state", e);
      }
    }
    checkServerKey();
  }, []);

  const handleEndDateChange = (e) => {
    setEndDate(e.target.value);
    localStorage.setItem("lpu_sem_end_date", e.target.value);
  };

  const addHoliday = (dateStr) => {
    if (!dateStr || holidays.includes(dateStr)) return;
    const updated = [...holidays, dateStr].sort();
    setHolidays(updated);
    localStorage.setItem("lpu_holidays", JSON.stringify(updated));
  };

  const removeHoliday = (dateStr) => {
    const updated = holidays.filter(h => h !== dateStr);
    setHolidays(updated);
    localStorage.setItem("lpu_holidays", JSON.stringify(updated));
  };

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
    const holidaySet = new Set(holidays);

    if (Object.keys(dailySchedule).length > 0) {
      const now = new Date();
      const startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);
      if (now.getHours() >= 17) startDate.setDate(startDate.getDate() + 1);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      for (const code of Object.keys(dailySchedule)) data[code] = 0;
      for (let d = new Date(startDate); d <= end; d.setDate(d.getDate() + 1)) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const dateStr = `${yyyy}-${mm}-${dd}`;

        if (holidaySet.has(dateStr)) continue;

        const dayKey = JS_DAY_TO_KEY[d.getDay()];
        for (const [code, schedule] of Object.entries(dailySchedule)) {
          data[code] = (data[code] || 0) + (schedule[dayKey] || 0);
        }
      }
    }
    return data;
  }, [dailySchedule, endDate, holidays]);

  const dashboard = useMemo(() => {
    if (detailData.length === 0) return null;
    return buildDashboard(detailData, remainingData);
  }, [detailData, remainingData]);

  const renderAttendancePredictor = () => {
    if (loading) return <div className={styles.centered}><div className={styles.spinner} /><p>Connecting...</p></div>;

    if (!hasToken) {
      return (
        <div className={styles.loginContainer} style={{ minHeight: 'auto', padding: '20px 0' }}>
          <div className={styles.loginHeader}>
            <h1 className={styles.loginTitle}>Attendance Predictor</h1>
            <p className={styles.loginSubtitle}>Login to sync live attendance</p>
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
          </div>
        </div>
      );
    }
  
    if (!dashboard) return null;
    const { overall, subjects } = dashboard;
  
    return (
      <div className={styles.page} style={{ minHeight: 'auto', padding: '0' }}>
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

        <div className={styles.card} style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Semester End Date</div>
              <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>Used to calculate remaining classes</div>
            </div>
            <input
              type="date"
              value={endDate}
              onChange={handleEndDateChange}
              style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e0', fontSize: '14px', fontWeight: '600', color: '#2d3748', outline: 'none', cursor: 'pointer' }}
            />
          </div>
        </div>

        <div className={styles.card} style={{ padding: '20px' }}>
          <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>
            Academic Holidays
          </div>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '16px' }}>
            Add any upcoming holidays (no classes) to subtract them from predictions:
          </div>
          
          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
            <input
              type="date"
              value={newHolidayDate}
              onChange={(e) => setNewHolidayDate(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e0', fontSize: '14px', fontWeight: '600', color: '#2d3748', outline: 'none', cursor: 'pointer', flex: 1 }}
            />
            <button
              onClick={() => {
                if (newHolidayDate) {
                  addHoliday(newHolidayDate);
                  setNewHolidayDate("");
                }
              }}
              style={{
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                color: 'white',
                border: 'none',
                padding: '8px 16px',
                borderRadius: '8px',
                fontWeight: 'bold',
                cursor: 'pointer',
                fontSize: '14px',
                boxShadow: '0 4px 6px rgba(118, 75, 162, 0.2)',
                transition: 'transform 0.1s'
              }}
            >
              Add Holiday
            </button>
          </div>

          {holidays.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {holidays.map(h => {
                const formattedDate = new Date(h).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric'
                });
                return (
                  <div key={h} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: '#edf2f7',
                    padding: '6px 12px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: '600',
                    color: '#4a5568'
                  }}>
                    <span>{formattedDate}</span>
                    <button
                      onClick={() => removeHoliday(h)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#a0aec0',
                        cursor: 'pointer',
                        padding: '0 2px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        lineHeight: 1
                      }}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic', textAlign: 'center', padding: '10px 0' }}>
              No holidays added yet
            </div>
          )}
        </div>
  
        <div className={styles.card}>
          <div className={styles.subjectList}>
            {subjects.map((s) => (
              <SubjectRow key={s.subjectCode} subject={s} />
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={styles.globalWrapper}>
      <header className={styles.globalTopNav}>
        <div className={styles.globalBrand}>
          LPU Companion
        </div>
        <div className={styles.tabsContainer}>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'cgpa' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('cgpa')}
          >
            CGPA Calculator
          </button>
          <button 
            className={`${styles.tabBtn} ${activeTab === 'attendance' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            Attendance Predictor
          </button>
        </div>
      </header>

      <main className={styles.globalMainContent}>
        {activeTab === 'cgpa' ? <CgpaCalculator /> : renderAttendancePredictor()}
      </main>
      
      <footer className={styles.globalFooter}>
        © 2026 LPU Companion · Independent Student Project
      </footer>
    </div>
  );
}
