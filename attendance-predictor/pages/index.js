// pages/index.js
// Step 4: Dashboard UI
// Reads ?token= from URL (passed by the mobile app WebView) and fetches data.

import { useEffect, useState, useMemo } from "react";
import { buildDashboard } from "../lib/predictor";
import styles from "../styles/Home.module.css";

// ── Risk colour mapping ────────────────────────────────────────────────────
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

// ── Sub-components ─────────────────────────────────────────────────────────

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
  const { subjectName, prediction, remaining, dl, rawAttended, held } = subject;
  const color = RISK_COLOR[prediction.risk];
  return (
    <div className={styles.subjectRow} style={{ marginBottom: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
        <div className={styles.subjectName} style={{ fontWeight: "600" }}>{subjectName}</div>
        <div className={styles.subjectPct} style={{ color, fontWeight: "bold" }}>
          {prediction.currentPct}%
        </div>
      </div>
      <ProgressBar pct={prediction.currentPct} color={color} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(80px, 1fr))", gap: "12px", fontSize: "13px", marginTop: "12px", padding: "12px", background: "#f7fafc", borderRadius: "8px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Att/Del</span>
          <strong style={{ fontSize: "14px" }}>{rawAttended}/{held}</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Duty Leave</span>
          <strong style={{ fontSize: "14px", color: dl > 0 ? "#3182ce" : "inherit" }}>{dl || 0}</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Left</span>
          <strong style={{ fontSize: "14px" }}>{remaining}</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Max Cap</span>
          <strong style={{ color: "#805ad5", fontSize: "14px" }}>{prediction.maxPossiblePct}%</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Can Bunk</span>
          <strong style={{ color: prediction.maxBunkable > 0 ? "#38a169" : "inherit", fontSize: "14px" }}>{prediction.maxBunkable}</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Need 75%</span>
          <strong style={{ color: prediction.classesNeeded > 0 ? "#e53e3e" : "inherit", fontSize: "14px" }}>{prediction.classesNeeded}</strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ color: "#718096", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: "600" }}>Need 90%</span>
          <strong style={{ color: prediction.classesNeeded90 === "Not possible" ? "#a0aec0" : "#3182ce", fontSize: "14px" }}>{prediction.classesNeeded90}</strong>
        </div>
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

// ── Main Page ──────────────────────────────────────────────────────────────

export default function Home() {
  const [bonusActive, setBonusActive] = useState(false);
  const [detailData, setDetailData] = useState([]);
  const [weeklyData, setWeeklyData] = useState({});
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21); // Default to 3 weeks away
    return d.toISOString().split('T')[0];
  });
  const [dutyLeaves, setDutyLeaves] = useState({});
  const [studentInfo, setStudentInfo] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastSynced, setLastSynced] = useState(null);
  const [tokenInput, setTokenInput] = useState("");
  const [hasToken, setHasToken] = useState(true);

  function clearToken() {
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
      if (!res.ok) throw new Error(`API returned ${res.status}`);

      const { detail, summary, weeklyClasses } = await res.json();
      setDetailData(detail);
      setWeeklyData(weeklyClasses || {});
      setStudentInfo(summary);
      setLastSynced(new Date());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const remainingData = useMemo(() => {
    const data = {};
    const end = new Date(endDate);
    const now = new Date();
    
    // Calculate exact difference in days
    let daysDiff = (end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff < 0) daysDiff = 0;
    
    const weeksDiff = daysDiff / 7;

    for (const [subject, count] of Object.entries(weeklyData)) {
      data[subject] = Math.round(count * weeksDiff);
    }
    return data;
  }, [weeklyData, endDate]);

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

  if (loading) {
    return (
      <div className={styles.centered}>
        <div className={styles.spinner} />
        <p>Fetching your attendance…</p>
      </div>
    );
  }

  if (!hasToken) {
    return (
      <div className={styles.centered} style={{gap: '24px', maxWidth: '500px', textAlign: 'center'}}>
        <h2>Welcome to Attendance Predictor</h2>
        <div style={{background: '#ebf8ff', border: '1px solid #bee3f8', padding: '24px', borderRadius: '8px', textAlign: 'left'}}>
          <h3 style={{marginTop: 0, color: '#2b6cb0'}}>1-Click Extension Setup</h3>
          <p style={{color: '#2d3748', fontSize: '15px'}}>Because LPU uses a secure login, you must install the tiny <b>LPU Predictor Companion</b> Chrome Extension to log in automatically.</p>
          <ol style={{color: '#4a5568', paddingLeft: '20px', lineHeight: '1.6'}}>
            <li>Open Chrome and go to <code>chrome://extensions</code></li>
            <li>Turn on <strong>Developer mode</strong> (top right).</li>
            <li>Click <strong>Load unpacked</strong> and select the <code>extension</code> folder located inside this project.</li>
            <li>Go to <a href="https://ums.lpu.in" target="_blank" rel="noreferrer" style={{color: '#3182ce'}}>ums.lpu.in</a> and log in normally.</li>
            <li>Click the new Extension icon in your toolbar to instantly launch your dashboard!</li>
          </ol>
        </div>
        
        {/* Hidden Fallback */}
        <details style={{fontSize: '13px', color: '#718096', cursor: 'pointer', outline: 'none'}}>
          <summary>Using a mobile device? Enter token manually.</summary>
          <div style={{marginTop: '12px', display: 'flex', gap: '8px', justifyContent: 'center'}}>
            <input 
              type="text" 
              value={tokenInput} 
              onChange={e => setTokenInput(e.target.value)} 
              placeholder="Paste session token here..."
              style={{padding: '8px', width: '250px', borderRadius: '4px', border: '1px solid #cbd5e0'}}
            />
            <button 
              onClick={() => {
                 if(tokenInput) {
                   localStorage.setItem("lpu_token", tokenInput);
                   loadData();
                 }
              }}
              style={{padding: '8px 16px', background: '#e2e8f0', color: '#1a202c', border: 'none', borderRadius: '4px', cursor: 'pointer'}}
            >
              Login
            </button>
          </div>
        </details>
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
      {/* ── Header ── */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Attendance Predictor</h1>
          <p className={styles.subtitle}>
            {studentInfo?.studentName} · Sem {studentInfo?.semester} ·{" "}
            {studentInfo?.regNo}
          </p>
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
               onClick={clearToken}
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
               Clear Token
            </button>
          </div>
        </div>
      </div>

      {/* ── Overall % ── */}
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

      {/* ── Stat cards ── */}
      <div className={styles.statGrid}>
        <StatCard
          label="Classes needed (75%)"
          value={overall.classesNeeded}
          sub="to meet threshold"
          color={overall.classesNeeded > 0 ? RISK_COLOR["high"] : RISK_COLOR["safe"]}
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

      {/* ── Subject breakdown ── */}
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
                  <td>{s.prediction.classesNeeded}</td>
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

      {/* ── Recommendations ── */}
      <div className={styles.card}>
        <div className={styles.cardLabel}>Recommendations</div>
        <div className={styles.recList}>
          {recommendations.map((r, i) => (
            <RecommendationItem key={i} rec={r} />
          ))}
        </div>
      </div>

      {/* ── Footer ── */}
      <div className={styles.footer}>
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
  );
}
