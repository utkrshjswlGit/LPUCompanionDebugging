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
  const safeColor =
    color || (pct >= 75 ? "#38a169" : pct >= 65 ? "#d69e2e" : "#e53e3e");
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

function RecommendationItem({ rec }) {
  const icons = { danger: "●", warning: "●", success: "●" };
  const colors = {
    danger: "#e53e3e",
    warning: "#d69e2e",
    success: "#38a169",
  };
  return (
    <div className={styles.recItem}>
      <span style={{ color: colors[rec.level], flexShrink: 0 }}>
        {icons[rec.level]}
      </span>
      <span>{rec.text}</span>
    </div>
  );
}


export default function Home() {
  const [bonusActive, setBonusActive] = useState(false);
  const [detailData, setDetailData] = useState([]);
  const [weeklyData, setWeeklyData] = useState({});
  const [dailySchedule, setDailySchedule] = useState({});
  const [endDate, setEndDate] = useState("2026-05-13");
  const [dutyLeaves, setDutyLeaves] = useState({});
  const [studentInfo, setStudentInfo] = useState(null);
  const [error, setError] = useState(null);

  // Native Login States
  const [loginState, setLoginState] = useState(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastSynced, setLastSynced] = useState(null);
  const [tokenInput, setTokenInput] = useState("");
  const [hasToken, setHasToken] = useState(true);

  function signOut() {
    localStorage.removeItem("lpu_token");
    setHasToken(false);
    setDetailData([]);
  }

  function updateDL(subjectCode, delta) {
    setDutyLeaves(prev => ({
      ...prev,
      [subjectCode]: Math.max(0, (prev[subjectCode] || 0) + delta)
    }));
  }

  async function loadData() {
    setLoading(true);
    try {
      const params = new URLSearchParams(window.location.search);
      let token = params.get("token");

      if (token) {
        localStorage.setItem("lpu_token", token);
        window.history.replaceState({}, document.title, window.location.pathname);
      } else {
        token = localStorage.getItem("lpu_token");
      }

      if (!token) {
        setHasToken(false);
        setLoading(false);
        return;
      }
      
      setHasToken(true);
      const res = await fetch(`/api/attendance?token=${token}`);
      if (res.status === 401) {
        // Token is invalid or expired
        localStorage.removeItem("lpu_token");
        setHasToken(false);
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error(`API returned ${res.status}`);

      const { detail, summary, weeklyClasses, dailySchedule: ds } = await res.json();
      setDetailData(detail);
      setWeeklyData(weeklyClasses || {});
      setDailySchedule(ds || {});
      setStudentInfo(summary);
      setLastSynced(new Date());

      console.log("Raw Basic Info from LPU:", summary.rawBasicInfo);

    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const remainingData = useMemo(() => {
    const data = {};
    const JS_DAY_TO_KEY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

    if (Object.keys(dailySchedule).length > 0) {
      const now = new Date();
      const startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);

      if (now.getHours() >= 17) {
        startDate.setDate(startDate.getDate() + 1);
      }

      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      for (const code of Object.keys(dailySchedule)) {
        data[code] = 0;
      }

      for (let d = new Date(startDate); d <= end; d.setDate(d.getDate() + 1)) {
        const dayKey = JS_DAY_TO_KEY[d.getDay()];
        for (const [code, schedule] of Object.entries(dailySchedule)) {
          data[code] = (data[code] || 0) + (schedule[dayKey] || 0);
        }
      }
    } else {
      const end = new Date(endDate);
      const now = new Date();
      let daysDiff = (end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      if (daysDiff < 0) daysDiff = 0;
      const weeksDiff = daysDiff / 7;
      for (const [subject, count] of Object.entries(weeklyData)) {
        data[subject] = Math.round(count * weeksDiff);
      }
    }

    for (const d of detailData) {
      if (data[d.subjectCode] === undefined) data[d.subjectCode] = 0;
    }

    return data;
  }, [dailySchedule, weeklyData, endDate, detailData]);

  const dashboard = useMemo(() => {
    if (detailData.length === 0) return null;
    
    // Convert Absences to Presents based on Duty Leaves and Bonus
    const adjustedDetail = detailData.map(d => {
       const dlCount = dutyLeaves[d.subjectCode] || 0;
       const remaining = remainingData[d.subjectCode] || 0;
       
       // Calculate the true final total of classes (Current + DLs + Future Remaining)
       const projectedTotalHeld = d.held + dlCount + remaining;
       
       // The 10% bonus should be calculated based on the final end-of-semester total
       const bonusClasses = bonusActive ? (0.10 * projectedTotalHeld) : 0;
       
       // Increase the delivered (held) classes by the amount of future DLs added
       const newHeld = d.held + dlCount;
       
       // Calculate mathematically boosted attendance natively
       const baseAttended = d.attended + dlCount + bonusClasses;
       
       // We cap newAttended at 'newHeld' so attendance mathematically never exceeds 100%
       const newAttended = Math.min(newHeld, baseAttended);
       return {
          ...d,
          held: newHeld,
          attended: newAttended,
          percentage: newHeld > 0 ? parseFloat(((newAttended / newHeld) * 100).toFixed(1)) : 0
       };
    });
    
    return buildDashboard(adjustedDetail, remainingData);
  }, [detailData, dutyLeaves, remainingData, bonusActive]);

  useEffect(() => {
    loadData();
    // Auto-refresh every 5 minutes
    const interval = setInterval(loadData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchLoginState = async () => {
    try {
      const res = await fetch('/api/auth/start');
      const data = await res.json();
      setLoginState(data);
    } catch (e) {
      setLoginError("Failed to connect to LPU. Server may be down.");
    }
  };

  useEffect(() => {
    if (!hasToken) {
      fetchLoginState();
    }
  }, [hasToken]);

  if (loading) {
    return (
      <div className={styles.centered}>
        <div className={styles.spinner} />
        <p>Fetching your attendance…</p>
      </div>
    );
  }

  const handleNativeLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username, password, captcha,
          sessionId: loginState?.sessionId,
          stateParams: loginState?.stateParams
        })
      });
      const data = await res.json();
      if (data.success) {
        localStorage.setItem("lpu_token", data.token);
        loadData();
      } else {
        setLoginError(data.error || "Login failed.");
        fetchLoginState(); // Refresh captcha on failure
        setCaptcha("");
        setPassword("");
      }
    } catch (err) {
      setLoginError("Network error. Try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  if (!hasToken) {
    return (
      <div className={styles.loginContainer}>
        <div className={styles.loginHeader}>
          <h1 className={styles.loginTitle}>Attendance Predictor</h1>
          <p className={styles.loginSubtitle}>
            Smartly track and predict your LPU attendance. Know exactly how many classes you can bunk or need to attend.
          </p>
        </div>

        <div className={styles.loginCard}>
          <h3 style={{ marginTop: 0, marginBottom: '20px', color: '#2d3748', fontSize: '1.2rem' }}>Sign In to UMS</h3>
          
          {loginError && (
            <div style={{ background: '#fed7d7', color: '#c53030', padding: '10px', borderRadius: '6px', marginBottom: '16px', fontSize: '13px', fontWeight: '500' }}>
              ⚠ {loginError}
            </div>
          )}
          
          {!loginState ? (
            <div style={{ color: '#718096', padding: '20px 0' }}>
              <div className={styles.spinner} style={{ margin: '0 auto 10px auto' }} />
              Connecting securely to LPU...
            </div>
          ) : (
            <form onSubmit={handleNativeLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className={styles.inputField}>
                <input 
                  type="text" 
                  placeholder="Registration Number" 
                  value={username} 
                  onChange={e => setUsername(e.target.value)}
                  required
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '15px', outline: 'none' }}
                />
              </div>
              <div className={styles.inputField}>
                <input 
                  type="password" 
                  placeholder="Password" 
                  value={password} 
                  onChange={e => setPassword(e.target.value)}
                  required
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '15px', outline: 'none' }}
                />
              </div>
              
              {loginState.captchaBase64 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
                  <img src={loginState.captchaBase64} alt="CAPTCHA" style={{ border: '1px solid #cbd5e0', borderRadius: '4px', width: '160px' }} />
                  <input 
                    type="text" 
                    placeholder="Enter CAPTCHA" 
                    value={captcha} 
                    onChange={e => setCaptcha(e.target.value)}
                    required
                    style={{ padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '15px', width: '100%', textAlign: 'center', outline: 'none' }}
                  />
                </div>
              )}
              
              <button 
                type="submit" 
                disabled={loginLoading}
                className={styles.loginSubmitBtn}
              >
                {loginLoading ? 'Authenticating...' : 'Login to UMS'}
              </button>
            </form>
          )}

          <div className={styles.infoSection}>
            <div className={styles.infoItem}>Live UMS Sync</div>
            <div className={styles.infoItem}>Bunk Predictor</div>
            <div className={styles.infoItem}>DL Management</div>
          </div>

          <div className={styles.privacyNote}>
            <strong>Privacy & Security:</strong> We do not store your credentials. This is an independent 
            <a href="https://github.com/utkrshjswlGit/AttendancePredictor" target="_blank" rel="noopener noreferrer" style={{ color: '#3182ce', textDecoration: 'underline', marginLeft: '4px', marginRight: '4px' }}>open-source</a> 
            project designed for student convenience and is not officially affiliated with LPU. 
            Please cross-check with the official UMS portal for final academic records.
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
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                </svg>
                @utkrshjswl
              </a>
            </div>
          </details>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.centered}>
        <p className={styles.errorText}>⚠ {error}</p>
        <button className={styles.retryBtn} onClick={loadData}>
          Retry
        </button>
      </div>
    );
  }

  const { overall, subjects, recommendations } = dashboard;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Attendance Predictor</h1>
          <div className={styles.subtitle} style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '14px' }}>
            <span style={{ fontWeight: '600', color: '#2d3748' }}>{studentInfo?.studentName}</span>
            <span style={{ color: '#cbd5e0', fontWeight: '300' }}>|</span>
            <span style={{ color: '#4a5568' }}>{studentInfo?.program}</span>
            <span style={{ color: '#cbd5e0', fontWeight: '300' }}>|</span>
            <span style={{ color: '#718096', fontFamily: 'monospace', letterSpacing: '0.5px' }}>{studentInfo?.regNo}</span>
          </div>
          <div style={{ 
            marginTop: '10px', 
            fontSize: '11px', 
            background: '#ebf8ff', 
            color: '#2b6cb0', 
            padding: '4px 10px', 
            borderRadius: '20px', 
            display: 'inline-flex', 
            alignItems: 'center', 
            gap: '5px',
            fontWeight: '600',
            border: '1px solid #bee3f8'
          }}>
            <span style={{ fontSize: '14px' }}>📅</span>
            {new Date().getHours() >= 17 
              ? "Predictions starting from tomorrow (Today's schedule finished)" 
              : "Predictions including today's remaining classes"}
          </div>
        </div>
        <div style={{display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'8px'}}>
          <div style={{display:'flex', alignItems:'center', gap:'8px', fontSize:'13px'}}>
            <span style={{color:'#4a5568', fontWeight:'600'}}>End of Semester:</span>
            <input 
              type="date" 
              value={endDate} 
              onChange={e => setEndDate(e.target.value)}
              style={{padding:'4px 8px', borderRadius:'4px', border:'1px solid #cbd5e0', cursor:'pointer', fontFamily:'inherit'}}
            />
          </div>
          <span
            className={styles.liveBadge}
            style={{
              background:
                overall.detainRisk === "safe" ? "#c6f6d5" : "#fed7d7",
              color:
                overall.detainRisk === "safe" ? "#276749" : "#822727",
            }}
          >
            {overall.detainRisk === "safe" ? "Safe" : "At Risk"}
          </span>
          <div style={{display:'flex', gap:'8px'}}>
            <button 
               onClick={() => setBonusActive(!bonusActive)}
               style={{ 
                 background: bonusActive ? "#38a169" : "#e2e8f0", 
                 color: bonusActive ? "white" : "#1a202c", 
                 border: "none", 
                 padding: "6px 12px", 
                 borderRadius: "6px", 
                 cursor: "pointer", 
                 fontWeight: "bold", 
                 fontSize: "12px",
                 transition: "all 0.2s"
               }}
            >
               {bonusActive ? "✨ 10% Bonus" : "Apply 10% Bonus"}
            </button>
            <button 
               onClick={signOut}
               style={{ 
                 background: "#fc8181", 
                 color: "white", 
                 border: "none", 
                 padding: "6px 12px", 
                 borderRadius: "6px", 
                 cursor: "pointer", 
                 fontWeight: "bold", 
                 fontSize: "12px",
                 transition: "all 0.2s"
               }}
            >
               Sign Out
            </button>
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardLabel}>Overall attendance</div>
        <div className={styles.bigPct} style={{ color: RISK_COLOR[overall.risk] }}>
          {overall.currentPct}%
        </div>
        {overall.currentPct < 75 && (
          <div className={styles.warningText}>
            ⚠ Below 75% minimum threshold
          </div>
        )}
        <ProgressBar pct={overall.currentPct} />
        <div className={styles.barLabels}>
          <span>0%</span>
          <span>75% min</span>
          <span>100%</span>
        </div>
      </div>

      <div className={styles.statGrid}>
        <StatCard
          label="Classes needed (75%)"
          value={overall.classesNeeded}
          sub="to meet threshold"
          color={overall.classesNeeded === "Not possible" ? "#a0aec0" : (overall.classesNeeded > 0 ? RISK_COLOR["high"] : RISK_COLOR["safe"])}
        />
        <StatCard
          label="Max bunkable"
          value={overall.maxBunkable}
          sub="classes remaining"
        />
        <StatCard
          label="End-of-sem forecast"
          value={`${overall.forecastPct}%`}
          sub="at current rate"
          color={RISK_COLOR[overall.risk]}
        />
        <StatCard
          label="Detain risk"
          value={RISK_LABEL[overall.detainRisk]}
          sub={
            overall.detainRisk !== "safe"
              ? subjects.find(
                  (s) => s.prediction.risk === overall.detainRisk
                )?.subjectName
              : "All subjects OK"
          }
          color={RISK_COLOR[overall.detainRisk]}
        />
      </div>

      <div className={styles.card}>
        <div className={styles.cardLabel}>Subject breakdown</div>
        <div className={styles.subjectList}>
          {subjects.map((s) => (
            <SubjectRow key={s.subjectCode} subject={s} />
          ))}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardLabel}>Detailed predictions</div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Remaining DL's</th>
                <th>Now</th>
                <th>Forecast</th>
                <th>Max Possible</th>
                <th>Left</th>
                <th>Need (75%)</th>
                <th>Need (90%)</th>
                <th>Can skip</th>
                <th>Risk</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => {
                const dlCount = dutyLeaves[s.subjectCode] || 0;
                return (
                <tr key={s.subjectCode}>
                  <td>{s.subjectName}</td>
                  <td>
                    <div style={{display:'flex', alignItems:'center', gap:'6px'}}>
                       <button 
                         onClick={() => updateDL(s.subjectCode, -1)} 
                         disabled={dlCount === 0}
                         style={{cursor: dlCount===0?'not-allowed':'pointer', padding:'2px 8px', borderRadius:'4px', border:'1px solid #ccc', background:'#f7f7f7', fontSize:'14px', fontWeight:'bold'}}
                       >-</button>
                       <span style={{width:'20px', textAlign:'center', fontSize:'15px', fontWeight:'500'}}>{dlCount}</span>
                       <button 
                         onClick={() => updateDL(s.subjectCode, 1)}
                         style={{cursor: 'pointer', padding:'2px 8px', borderRadius:'4px', border:'1px solid #ccc', background:'#f7f7f7', fontSize:'14px', fontWeight:'bold'}}
                       >+</button>
                    </div>
                  </td>
                  <td>{s.prediction.currentPct}%</td>
                  <td>{s.prediction.forecastPct}%</td>
                  <td style={{ color: "#805ad5", fontWeight: "600" }}>{s.prediction.maxPossiblePct}%</td>
                  <td>{s.remaining}</td>
                  <td style={{ color: s.prediction.classesNeeded === "Not possible" ? "#a0aec0" : "inherit" }}>{s.prediction.classesNeeded}</td>
                  <td style={{ color: s.prediction.classesNeeded90 === "Not possible" ? "#a0aec0" : "inherit" }}>{s.prediction.classesNeeded90}</td>
                  <td>{s.prediction.maxBunkable}</td>
                  <td>
                    <span
                      className={styles.riskBadge}
                      style={{
                        background: RISK_COLOR[s.prediction.risk] + "22",
                        color: RISK_COLOR[s.prediction.risk],
                      }}
                    >
                      {RISK_LABEL[s.prediction.risk]}
                    </span>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardLabel}>Recommendations</div>
        <div className={styles.recList}>
          {recommendations.map((r, i) => (
            <RecommendationItem key={i} rec={r} />
          ))}
        </div>
      </div>

      <div className={styles.footer}>
        <div>© 2026 Utkarsh Jaiswal. All rights reserved.</div>
        <div style={{ marginTop: '8px' }}>
          Last synced:{" "}
          {lastSynced
            ? lastSynced.toLocaleTimeString()
            : "never"}{" "}
          · Auto-refreshes every 5 min ·{" "}
          <button className={styles.refreshLink} onClick={loadData}>
            Refresh now
          </button>
        </div>
      </div>
    </div>
  );
}
