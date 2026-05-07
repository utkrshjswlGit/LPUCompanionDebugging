import { useEffect, useState, useMemo } from "react";
import Script from "next/script";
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
  const [loading, setLoading] = useState(true);
  const [hasToken, setHasToken] = useState(true);
  const [lastSynced, setLastSynced] = useState(null);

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

      const { detail, summary, weeklyClasses, dailySchedule: ds } = await res.json();
      setDetailData(detail);
      setWeeklyData(weeklyClasses || {});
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

        <div className={styles.loginCard} style={{ textAlign: 'center', padding: '40px 20px' }}>
          <div style={{ 
            display: 'inline-block', 
            padding: '6px 12px', 
            background: '#fff5f5', 
            color: '#e53e3e', 
            borderRadius: '20px', 
            fontSize: '12px', 
            fontWeight: '700', 
            textTransform: 'uppercase',
            letterSpacing: '1px',
            marginBottom: '20px',
            border: '1px solid #feb2b2'
          }}>
            ● System Maintenance
          </div>
          
          <h2 style={{ color: '#2d3748', marginBottom: '16px', fontSize: '1.5rem' }}>Service Interruption</h2>
          
          <p style={{ color: '#718096', lineHeight: '1.6', marginBottom: '24px', fontSize: '15px' }}>
            LPU has recently updated the <b>UMS Portal Security</b> (Cloudflare Turnstile). 
            We are actively working to enhance your experience, and a fully optimized version featuring perfected bunk prediction will be deployed for the upcoming semester.
          </p>

          <div style={{ 
            background: '#f7fafc', 
            padding: '16px', 
            borderRadius: '12px', 
            border: '1px solid #edf2f7',
            marginBottom: '30px'
          }}>
            <p style={{ margin: 0, color: '#4a5568', fontSize: '14px', fontWeight: '500' }}>
              Status: <span style={{ color: '#3182ce' }}>Updating Prediction Engine</span>
            </p>
          </div>

          <p style={{ color: '#a0aec0', fontSize: '13px' }}>
            Predictor is temporarily unavailable. Please check back soon.
          </p>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;
  const { overall, subjects, recommendations } = dashboard;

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
