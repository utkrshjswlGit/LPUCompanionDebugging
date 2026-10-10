import { useEffect, useState, useMemo, useRef } from "react";
import { buildDashboard } from "../lib/predictor";
import CgpaPlanner from "../components/CgpaPlanner";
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

const HOLIDAY_LABELS = {
  "2026-10-02": "Gandhi Jayanti",
  "2026-10-10": "Holiday",
  "2026-10-11": "Holiday",
  "2026-10-12": "Midterm Exam",
  "2026-10-13": "Midterm Exam",
  "2026-10-14": "Midterm Exam",
  "2026-10-15": "Midterm Exam",
  "2026-10-16": "Midterm Exam",
  "2026-10-17": "Midterm Exam",
  "2026-10-18": "Midterm Exam",
  "2026-10-20": "Dussehra",
  "2026-10-26": "Birthday of Maharishi Balmiki Ji",
  "2026-11-07": "Diwali",
  "2026-11-08": "Diwali",
  "2026-11-09": "Diwali",
  "2026-11-10": "Holiday",
  "2026-11-24": "Birthday of Sri Guru Nanak Dev Ji",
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

function SubjectRow({ subject, bonusPct }) {
  const { subjectCode, subjectName, prediction, remaining, dl, rawAttended, held } = subject;
  const color = RISK_COLOR[prediction.risk];

  return (
    <div className={styles.subjectCard}>
      
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '14px' }}>
        <div style={{ flex: 1, paddingRight: '12px' }}>
          <div className={styles.subjectCodeBadge}>{subjectCode}</div>
          <div className={styles.subjectName}>{subjectName}</div>
          {bonusPct > 0 && prediction.bonusClasses > 0 && (
            <div style={{ fontSize: '11px', color: '#F7941D', fontWeight: '600', marginTop: '3px' }}>
              +{prediction.bonusClasses} bonus classes applied
            </div>
          )}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className={styles.subjectPct} style={{ color }}>{prediction.currentPct}%</div>
          <div style={{
            fontSize: '11px', fontWeight: '700', color: 'white',
            background: color, padding: '2px 8px', borderRadius: '6px', marginTop: '4px'
          }}>
            {RISK_LABEL[prediction.risk]}
          </div>
        </div>
      </div>

      
      <div className={styles.barTrack}>
        <div className={styles.barFill} style={{ width: `${Math.min(prediction.currentPct, 100)}%`, background: color }} />
      </div>

      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px' }}>
        {[
          { label: "Attended / Delivered", value: `${rawAttended} / ${held}` },
          { label: "Duty Leave Applied", value: `${dl || 0} classes`, color: dl > 0 ? '#38a169' : null },
          { label: "Classes Left in Semester", value: `${remaining} classes` },
          { 
            label: "Max Possible Attendance", 
            value: `${prediction.maxPossiblePct}%`, 
            color: RISK_COLOR[prediction.maxPossiblePct >= 75 ? 0 : prediction.maxPossiblePct >= 65 ? 1 : 2] 
          },
          { label: "Can Bunk (to stay ≥75%)", value: `${prediction.maxBunkable} classes`, color: prediction.maxBunkable > 0 ? '#38a169' : null },
          { label: "Need for 75%", value: prediction.classesNeeded === "Not possible" ? "Not possible" : `Attend ${prediction.classesNeeded} more`, color: prediction.classesNeeded > 0 ? '#e53e3e' : null },
          { label: "Need for 90%", value: prediction.classesNeeded90 === "Not possible" ? "Not possible" : `Attend ${prediction.classesNeeded90} more`, color: '#3182ce' }
        ].map((item, idx) => (
          <div key={idx} className={styles.infoRow}>
            <span style={{ color: '#64748b', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{item.label}</span>
            <strong style={{ fontSize: '13px', color: item.color || '#1e293b', textAlign: 'right', marginLeft: '10px' }}>{item.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const [activeTab, setActiveTab] = useState("attendance");
  const [holidaysOpen, setHolidaysOpen] = useState(false);

  const [detailData, setDetailData] = useState([]);
  const [dailySchedule, setDailySchedule] = useState({});
  const [endDate, setEndDate] = useState("2026-12-11");

  const PRESET_HOLIDAYS = [
    "2026-10-02",
    "2026-10-10", "2026-10-11",
    "2026-10-12", "2026-10-13", "2026-10-14", "2026-10-15",
    "2026-10-16", "2026-10-17", "2026-10-18",
    "2026-10-20", "2026-10-26",
    "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10",
    "2026-11-24"
  ].map(d => ({ date: d, manual: false }));

  const [holidays, setHolidays] = useState(PRESET_HOLIDAYS);
  const [newHolidayDate, setNewHolidayDate] = useState("");

  const [studentInfo, setStudentInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasToken, setHasToken] = useState(true);
  const [cgpaInfo, setCgpaInfo] = useState(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [hasServerKey, setHasServerKey] = useState(true);
  const [twoCaptchaKey, setTwoCaptchaKey] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginTimer, setLoginTimer] = useState(0);
  const [loginError, setLoginError] = useState("");
  const [loadingStep, setLoadingStep] = useState(0);
  const [bonusPct, setBonusPct] = useState(0);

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



    const regNo = localStorage.getItem("lpu_reg_no") || "shared";
    const HOLIDAY_KEY = `lpu_holidays_${regNo}`;
    const savedHolidays = localStorage.getItem(HOLIDAY_KEY)
      || localStorage.getItem("lpu_holidays"); 

    if (savedHolidays) {
      try {
        const parsed = JSON.parse(savedHolidays);

        const normalised = parsed.map(item =>
          typeof item === "string"
            ? { date: item, manual: false }
            : item
        );

        
        const manualOnly = normalised.filter(h => h.manual === true);

        
        const manualDates = new Set(manualOnly.map(h => h.date));
        const merged = [
          ...manualOnly,
          ...PRESET_HOLIDAYS.filter(h => !manualDates.has(h.date)),
        ].sort((a, b) => a.date.localeCompare(b.date));

        
        const resolvedEndDate = savedEndDate || "2026-12-11";
        const cleaned = merged.filter(h => h.date <= resolvedEndDate);

        setHolidays(cleaned);
        localStorage.setItem(HOLIDAY_KEY, JSON.stringify(cleaned));
      } catch (e) {
        console.error("Failed to parse holidays", e);
      }
    } else {
      localStorage.setItem(HOLIDAY_KEY, JSON.stringify(PRESET_HOLIDAYS));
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


  const holidayDates = new Set(holidays.map(h => h.date));

  const _saveHolidays = (updated) => {
    const regNo = localStorage.getItem("lpu_reg_no") || "shared";
    localStorage.setItem(`lpu_holidays_${regNo}`, JSON.stringify(updated));
  };

  const addHoliday = (dateStr) => {
    if (!dateStr || holidayDates.has(dateStr)) return;
    const updated = [...holidays, { date: dateStr, manual: true }]
      .sort((a, b) => a.date.localeCompare(b.date));
    setHolidays(updated);
    _saveHolidays(updated);
  };

  const removeHoliday = (dateStr) => {
    const updated = holidays.filter(h => h.date !== dateStr);
    setHolidays(updated);
    _saveHolidays(updated);
  };


  const handleNativeLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    setLoadingStep(0);
    setLoginTimer(0);

    let seconds = 0;
    const interval = setInterval(() => {
      seconds++;
      setLoginTimer(seconds);
      if (seconds === 5) setLoadingStep(1);
      if (seconds === 18) setLoadingStep(2);
    }, 1000);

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
        localStorage.setItem("lpu_token_timestamp", Date.now().toString());
        if (!hasServerKey && twoCaptchaKey) {
          localStorage.setItem("lpu_2captcha_key", twoCaptchaKey);
        }
        
        if (data.dashboardData) {
          const { detail, summary, dailySchedule: ds, cgpaInfo: cgpaInfoRes } = data.dashboardData;
          setDetailData(detail);
          setDailySchedule(ds || {});
          setStudentInfo(summary);
          if (summary?.regNo) localStorage.setItem("lpu_reg_no", summary.regNo);
          if (cgpaInfoRes) setCgpaInfo(cgpaInfoRes);
          
          localStorage.setItem("lpu_cache_detail", JSON.stringify(detail));
          localStorage.setItem("lpu_cache_schedule", JSON.stringify(ds || {}));
          localStorage.setItem("lpu_cache_summary", JSON.stringify(summary));
          if (cgpaInfoRes) localStorage.setItem("lpu_cache_cgpa", JSON.stringify(cgpaInfoRes));
          
          setHasToken(true);
        } else {
          loadData();
        }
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
    try {
      const token = localStorage.getItem("lpu_token");
      const timestamp = localStorage.getItem("lpu_token_timestamp");
      
      if (!token || !timestamp || Date.now() - parseInt(timestamp) > 1200000) {
        localStorage.removeItem("lpu_token");
        localStorage.removeItem("lpu_token_timestamp");
        setHasToken(false);
        setLoading(false);
        return;
      }

      setHasToken(true);
      
      const cachedDetail = localStorage.getItem("lpu_cache_detail");
      if (cachedDetail) {
        setDetailData(JSON.parse(cachedDetail));
        setDailySchedule(JSON.parse(localStorage.getItem("lpu_cache_schedule") || "{}"));
        setStudentInfo(JSON.parse(localStorage.getItem("lpu_cache_summary") || "null"));
        const cachedCgpa = localStorage.getItem("lpu_cache_cgpa");
        if (cachedCgpa) setCgpaInfo(JSON.parse(cachedCgpa));
        setLoading(false);
      } else {
        setLoading(true);
      }

      const res = await fetch(`/api/attendance?token=${token}`);
      if (res.status === 401) {
        localStorage.removeItem("lpu_token");
        localStorage.removeItem("lpu_token_timestamp");
        setHasToken(false);
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error(`API returned ${res.status}`);

      localStorage.setItem("lpu_token_timestamp", Date.now().toString());

      const { detail, summary, dailySchedule: ds, cgpaInfo: cgpaInfoRes } = await res.json();
      setDetailData(detail);
      setDailySchedule(ds || {});
      setStudentInfo(summary);

      if (summary?.regNo) localStorage.setItem("lpu_reg_no", summary.regNo);
      if (cgpaInfoRes) setCgpaInfo(cgpaInfoRes);

      localStorage.setItem("lpu_cache_detail", JSON.stringify(detail));
      localStorage.setItem("lpu_cache_schedule", JSON.stringify(ds || {}));
      localStorage.setItem("lpu_cache_summary", JSON.stringify(summary));
      if (cgpaInfoRes) localStorage.setItem("lpu_cache_cgpa", JSON.stringify(cgpaInfoRes));

    } catch (e) {
      console.error(e.message);
      const hasCache = !!localStorage.getItem("lpu_cache_detail");
      if (!hasCache) {
        setLoginError("Failed to fetch attendance data. The session might be expired or the server is busy.");
        setHasToken(false);
        localStorage.removeItem("lpu_token");
        localStorage.removeItem("lpu_token_timestamp");
      }
    } finally {
      setLoading(false);
    }
  }




  const hasFetched = useRef(false);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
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
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const dateStr = `${yyyy}-${mm}-${dd}`;

        if (holidayDates.has(dateStr)) continue;

        const dayKey = JS_DAY_TO_KEY[d.getDay()];
        for (const [code, schedule] of Object.entries(dailySchedule)) {
          data[code] = (data[code] || 0) + (schedule[dayKey] || 0);
        }
      }
    }
    return data;
  }, [dailySchedule, endDate, holidayDates]);


  const handleBonusChange = (val) => {
    const clamped = Math.min(10, Math.max(0, Number(val)));
    setBonusPct(clamped);
  };

  const dashboard = useMemo(() => {
    if (detailData.length === 0) return null;
    return buildDashboard(detailData, remainingData, bonusPct);
  }, [detailData, remainingData, bonusPct]);

  const renderAttendancePredictor = () => {
    if (loading) return <div className={styles.centered}><div className={styles.spinner} /><p>Connecting...</p></div>;

    if (!hasToken) {
      return (
        <div className={styles.loginContainer} style={{ minHeight: 'auto', padding: '20px 0' }}>
          <div className={styles.loginHeader}>
            <h1 className={styles.loginTitle} style={{ fontSize: '24px' }}>
              Attendance Predictor
              <span style={{ display: 'block', fontSize: '18px', fontWeight: '600', color: '#718096', marginTop: '4px' }}>
                and CGPA Planner
              </span>
            </h1>
            <p className={styles.loginSubtitle}>Login to sync live attendance</p>
          </div>

          <div className={styles.loginCard}>
            {loginError && (
              <div style={{ background: '#fff5f5', color: '#e53e3e', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', fontWeight: '600', border: '1px solid #fed7d7', textAlign: 'left' }}>
                {loginError}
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
                <div style={{ 
                  marginTop: '16px', padding: '10px', background: '#f8fafc', 
                  borderRadius: '8px', border: '1px solid #edf2f7',
                  fontSize: '13px', fontWeight: '600', color: loginTimer > 20 ? '#d69e2e' : '#4a5568'
                }}>
                  ⏱️ {loginTimer}s elapsed<br />
                  <span style={{ fontSize: '11px', color: '#718096', fontWeight: '500', marginTop: '4px', display: 'inline-block' }}>
                    {loginTimer <= 20 
                      ? "Approximate time is about 20 seconds to get in." 
                      : "We need a few more seconds to bypass security. Thanks for your patience."}
                  </span>
                </div>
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

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                  <div style={{ padding: '10px 12px', background: '#fffbeb', borderRadius: '8px', border: '1px solid #fde68a' }}>
                    <div style={{ fontSize: '11px', color: '#92400e', lineHeight: 1.5 }}>
                      ⚠️ <strong>Please Note:</strong> The university portal is currently experiencing high load, which may cause initial login attempts to fail. If you are unable to log in, please try again! A successful login takes about 30 seconds.
                    </div>
                  </div>
                  
                  <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.4 }}>
                      <span style={{ fontWeight: '600', color: '#475569' }}>Privacy:</span> Credentials are only used locally to fetch your data and are never stored.
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #edf2f7', textAlign: 'center' }}>
                  <a
                    href="https://www.linkedin.com/in/utkarsh-jaiswal-58a554366/"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      padding: '9px 20px',
                      background: '#0a66c2',
                      color: '#ffffff',
                      borderRadius: '8px',
                      fontSize: '13px',
                      fontWeight: '600',
                      textDecoration: 'none',
                      boxShadow: '0 2px 6px rgba(10, 102, 194, 0.25)',
                      boxSizing: 'border-box'
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.6 1.6 0 0 0-1.6 1.6 1.6 1.6 0 0 0 1.6 1.6 1.6 1.6 0 0 0 1.6-1.6 1.6 1.6 0 0 0-1.6-1.6Z"/>
                    </svg>
                    Connect on LinkedIn
                  </a>
                </div>
              </form>
            )}
          </div>
        </div>
      );
    }

    if (!dashboard) {
      return (
        <div className={styles.centered} style={{ padding: '40px 20px', textAlign: 'center' }}>
          <h2 style={{ color: '#4a5568', marginBottom: '12px' }}>Oops! No Data Found</h2>
          <p style={{ color: '#718096', marginBottom: '20px', lineHeight: 1.5 }}>
            We couldn't load your attendance records. This usually happens if your session expired in the background or our servers were temporarily blocked by the university's security system.
          </p>
          <button
            onClick={() => {
              localStorage.removeItem("lpu_token");
              localStorage.removeItem("lpu_token_timestamp"); 
              localStorage.removeItem("lpu_cache_detail");
              localStorage.removeItem("lpu_cache_schedule");
              localStorage.removeItem("lpu_cache_summary");
              localStorage.removeItem("lpu_cache_cgpa");
              setHasToken(false);
            }}
            className={styles.loginSubmitBtn}
            style={{ width: 'auto', padding: '10px 24px' }}
          >
            Log In Again
          </button>
        </div>
      );
    }

    const { overall, subjects } = dashboard;

    return (
      <div style={{ minHeight: 'auto', padding: '0' }}>
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>Plan Your Path</h1>
            <div className={styles.subtitle}>{studentInfo?.studentName} | {studentInfo?.regNo}</div>
          </div>
          <button
            onClick={() => { 
              localStorage.removeItem("lpu_token"); 
              localStorage.removeItem("lpu_token_timestamp"); 
              localStorage.removeItem("lpu_bonus_pct"); 
              localStorage.removeItem("lpu_cache_detail");
              localStorage.removeItem("lpu_cache_schedule");
              localStorage.removeItem("lpu_cache_summary");
              localStorage.removeItem("lpu_cache_cgpa");
              setBonusPct(0); 
              setHasToken(false); 
              setActiveTab('attendance'); 
            }}
            className={styles.signOutBtn}
          >Sign Out</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', background: '#edf2f7', padding: '4px', borderRadius: '10px', marginBottom: '20px' }}>
          <button
            onClick={() => setActiveTab('attendance')}
            style={{
              flex: 1, padding: '10px 16px', borderRadius: '8px', border: 'none',
              background: activeTab === 'attendance' ? 'white' : 'transparent',
              color: activeTab === 'attendance' ? '#2d3748' : '#718096',
              fontWeight: '700', fontSize: '14px', cursor: 'pointer',
              boxShadow: activeTab === 'attendance' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              transition: 'all 0.2s',
            }}
          >Attendance Predictor</button>
          <button
            onClick={() => setActiveTab('cgpa')}
            style={{
              flex: 1, padding: '10px 16px', borderRadius: '8px', border: 'none',
              background: activeTab === 'cgpa' ? 'white' : 'transparent',
              color: activeTab === 'cgpa' ? '#2d3748' : '#718096',
              fontWeight: '700', fontSize: '14px', cursor: 'pointer',
              boxShadow: activeTab === 'cgpa' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              transition: 'all 0.2s',
            }}
          >CGPA Planner</button>
        </div>

        {activeTab === 'cgpa' ? (
          <CgpaPlanner cgpaInfo={cgpaInfo} studentInfo={studentInfo} />
        ) : (
          <>
            
            <div className={styles.heroCard}>
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '4px' }}>
                Overall Attendance
              </div>
              <div className={styles.bigPct} style={{ color: 'white' }}>{overall.currentPct}%</div>
              <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.85)', fontWeight: '500', marginBottom: '12px' }}>
                {overall.currentPct >= 75 ? '✓ You are safe' : overall.currentPct >= 65 ? '⚠ Attendance is at risk' : '✕ Critical — attend all classes'}
              </div>
              <div className={styles.barTrack} style={{ background: 'rgba(255,255,255,0.25)' }}>
                <div className={styles.barFill} style={{ width: `${Math.min(overall.currentPct, 100)}%`, background: 'white' }} />
              </div>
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
          <button
            onClick={() => setHolidaysOpen(prev => !prev)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              width: '100%', background: 'none', border: 'none', cursor: 'pointer',
              padding: 0, marginBottom: holidaysOpen ? '12px' : 0
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Academic Holidays
            </span>
            <svg
              width="16" height="16" viewBox="0 0 24 24" fill="none"
              stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
              style={{ transition: 'transform 0.2s', transform: holidaysOpen ? 'rotate(180deg)' : 'rotate(0deg)', flexShrink: 0 }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {holidaysOpen && (
            <>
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
                    background: 'linear-gradient(135deg, #F7941D 0%, #E07B10 100%)',
                    color: 'white',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    fontSize: '14px',
                    boxShadow: '0 4px 6px rgba(247, 148, 29, 0.2)',
                    transition: 'transform 0.1s'
                  }}
                >
                  Add Holiday
                </button>
              </div>

              {holidays.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {holidays.map(h => {
                    const dateObj = new Date(h.date + 'T00:00:00');
                    const formattedDate = dateObj.toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    });
                    const label = HOLIDAY_LABELS[h.date];
                    const isManual = h.manual;
                    return (
                      <div key={h.date} style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        background: isManual ? '#fff5f5' : '#f8fafc',
                        border: `1px solid ${isManual ? '#fed7d7' : '#e2e8f0'}`,
                        padding: '8px 14px',
                        borderRadius: '10px',
                      }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontSize: '13px', fontWeight: '700', color: isManual ? '#c53030' : '#1e293b' }}>
                            {formattedDate}
                          </span>
                          {isManual ? (
                            <span style={{ fontSize: '10px', fontWeight: '500', color: '#e53e3e', fontStyle: 'italic' }}>
                              Added by you — tap ✕ to remove if added by mistake
                            </span>
                          ) : label ? (
                            <span style={{ fontSize: '11px', fontWeight: '600', color: '#F7941D', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                              {label}
                            </span>
                          ) : null}
                        </div>
                        <button
                          onClick={() => removeHoliday(h.date)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: isManual ? '#e53e3e' : '#a0aec0',
                            cursor: 'pointer',
                            padding: '0 4px',
                            fontSize: '16px',
                            fontWeight: 'bold',
                            lineHeight: 1,
                            flexShrink: 0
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
            </>
          )}
        </div>

        <div className={styles.card} style={{ padding: '20px' }}>
          <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>Attendance Bonus</div>
          <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '20px' }}>Apply only if you have attended classes in the first week of the semester</div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '20px', marginBottom: '20px' }}>
            <button
              onClick={() => handleBonusChange(bonusPct - 1)}
              disabled={bonusPct === 0}
              style={{
                width: '44px', height: '44px', borderRadius: '50%',
                border: '2px solid #e2e8f0', background: bonusPct === 0 ? '#f8fafc' : 'white',
                fontSize: '22px', fontWeight: '300', color: bonusPct === 0 ? '#cbd5e0' : '#4338ca',
                cursor: bonusPct === 0 ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.15s', boxShadow: bonusPct === 0 ? 'none' : '0 2px 8px rgba(67,56,202,0.15)'
              }}
            >−</button>

            <div style={{ textAlign: 'center', minWidth: '80px' }}>
              <div style={{
                fontSize: '48px', fontWeight: '900', lineHeight: 1,
                color: bonusPct === 0 ? '#cbd5e0' : '#4338ca',
                transition: 'color 0.2s'
              }}>{bonusPct}<span style={{ fontSize: '24px', fontWeight: '700' }}>%</span></div>
              <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px', fontWeight: '600' }}>
                {bonusPct === 0 ? 'No bonus' : `+${Math.round(((subjects[0]?.remaining ?? 0) + (subjects[0]?.held ?? 0)) * bonusPct / 100)} cls/subject`}
              </div>
            </div>

            <button
              onClick={() => handleBonusChange(bonusPct + 1)}
              disabled={bonusPct === 10}
              style={{
                width: '44px', height: '44px', borderRadius: '50%',
                border: '2px solid #e2e8f0', background: bonusPct === 10 ? '#f8fafc' : 'white',
                fontSize: '22px', fontWeight: '300', color: bonusPct === 10 ? '#cbd5e0' : '#4338ca',
                cursor: bonusPct === 10 ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.15s', boxShadow: bonusPct === 10 ? 'none' : '0 2px 8px rgba(67,56,202,0.15)'
              }}
            >+</button>
          </div>

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            {[0, 2, 5, 8, 10].map(v => (
              <button
                key={v}
                onClick={() => handleBonusChange(v)}
                style={{
                  flex: 1, padding: '8px 0',
                  borderRadius: '10px', border: 'none',
                  background: bonusPct === v
                    ? 'linear-gradient(135deg, #F7941D 0%, #E07B10 100%)'
                    : '#f1f5f9',
                  color: bonusPct === v ? 'white' : '#64748b',
                  fontSize: '13px', fontWeight: '700',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  boxShadow: bonusPct === v ? '0 4px 10px rgba(118,75,162,0.3)' : 'none'
                }}
              >{v === 0 ? 'Off' : `${v}%`}</button>
            ))}
          </div>

          {bonusPct > 5 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '14px', padding: '10px 14px', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px' }}>
              <span style={{ fontSize: '12px', fontWeight: '600', color: '#15803d' }}>Note: 10% bonus is rare. Consider using 5% for safer bunk calculations.</span>
              <button
                onClick={() => handleBonusChange(5)}
                style={{ marginLeft: 'auto', background: '#16a34a', color: 'white', border: 'none', padding: '5px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
              >Use 5%</button>
            </div>
          )}
        </div>

        <div className={styles.card}>
          <div className={styles.subjectList}>
            {subjects.map((s) => (
              <SubjectRow key={s.subjectCode} subject={s} bonusPct={bonusPct} />
            ))}
          </div>
        </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className={styles.globalWrapper}>
      <header className={styles.globalTopNav}>
        <div className={styles.globalBrand}>
          LPU Companion
        </div>
      </header>

      <main className={styles.globalMainContent}>
        {renderAttendancePredictor()}
      </main>

      <footer className={styles.globalFooter}>
        © 2026 LPU Companion · Independent Student Project
      </footer>
    </div>
  );
}
