import { useState, useMemo, useEffect } from 'react';


function calcRequired(currentCgpa, currentSem, totalSems, targetCgpa) {


  const completedSems = currentSem - 1;
  const rem = totalSems - completedSems;
  if (rem <= 0) {
    return {
      possible: currentCgpa >= targetCgpa,
      requiredAvg: 0,
      remainingSems: 0,
      maxAchievable: parseFloat(currentCgpa.toFixed(2)),
      alreadyAchieved: currentCgpa >= targetCgpa,
    };
  }
  const earnedPts = currentCgpa * completedSems;
  const neededPts = targetCgpa * totalSems;
  const reqAvg    = (neededPts - earnedPts) / rem;

  if (reqAvg > 10) {
    return {
      possible: false,
      requiredAvg: parseFloat(reqAvg.toFixed(2)),
      remainingSems: rem,
      maxAchievable: parseFloat(((earnedPts + 10 * rem) / totalSems).toFixed(2)),
    };
  }
  if (reqAvg <= 0) {
    return { possible: true, requiredAvg: 0, remainingSems: rem, alreadyAchieved: true };
  }
  return { possible: true, requiredAvg: parseFloat(reqAvg.toFixed(2)), remainingSems: rem };
}


const QUICK_TARGETS = [7.5, 8.0, 8.5, 9.0];

const GUIDANCE = [
  { range: '6.0+', label: 'Eligible for some opportunities',       color: '#475569', bg: '#f8fafc', border: '#e2e8f0', badgeBg: '#f1f5f9', badgeBorder: '#cbd5e1' },
  { range: '7.0+', label: 'Comfortable academic standing',          color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd', badgeBg: '#e0f2fe', badgeBorder: '#7dd3fc' },
  { range: '7.5–8.0+', label: 'Opens more placement opportunities', color: '#0e7490', bg: '#ecfeff', border: '#a5f3fc', badgeBg: '#cffafe', badgeBorder: '#67e8f9' },
  { range: '8.5+', label: 'Strong academic profile',                color: '#047857', bg: '#f0fdf4', border: '#bbf7d0', badgeBg: '#dcfce7', badgeBorder: '#86efac' },
];



function inferTotalSems(program) {
  if (!program) return 8;
  const p = program.toLowerCase();
  if (p.includes('m.tech') || p.includes('mtech') || p.includes('mca') || p.includes('m.sc') || p.includes('mba')) return 4;
  if (p.includes('b.sc') || p.includes('bsc') || p.includes('bca') || p.includes('b.ca')) return 6;
  if (p.includes('phd') || p.includes('ph.d')) return 10;
  return 8; 
}

export default function CgpaPlanner({ cgpaInfo, studentInfo }) {
  const [currentCgpa, setCurrentCgpa] = useState('');
  const [currentSem,  setCurrentSem]  = useState('');
  const [totalSems,   setTotalSems]   = useState(8);
  const [targetCgpa,  setTargetCgpa]  = useState(null);
  const [autoFilled,  setAutoFilled]  = useState({ cgpa: false, sem: false, totalSems: false });

  useEffect(() => {
    if (!cgpaInfo) return;
    const filled = { cgpa: false, sem: false, totalSems: false };

    if (cgpaInfo.currentCgpa != null && cgpaInfo.currentCgpa !== 0) {
      setCurrentCgpa(String(cgpaInfo.currentCgpa));
      filled.cgpa = true;
    }
    if (cgpaInfo.currentSemester != null) {
      setCurrentSem(String(cgpaInfo.currentSemester));
      filled.sem = true;
    }


    const inferredTotal = inferTotalSems(studentInfo?.program);
    const apiTotal = cgpaInfo.totalSemesters;
    const finalTotal = inferredTotal !== 8 ? inferredTotal : (apiTotal ?? 8);
    setTotalSems(finalTotal);
    filled.totalSems = true;

    setAutoFilled(filled);
  }, [cgpaInfo, studentInfo]);


  const hasInputs = currentCgpa !== '' && currentSem !== '' && targetCgpa !== null
    && parseFloat(currentCgpa) >= 0 && parseInt(currentSem) >= 1;


  const calc = useMemo(() => {
    if (!hasInputs) return null;
    return calcRequired(
      parseFloat(currentCgpa),
      parseInt(currentSem),
      parseInt(totalSems),
      parseFloat(targetCgpa)
    );
  }, [hasInputs, currentCgpa, currentSem, totalSems, targetCgpa]);


  const recommended = useMemo(() => {
    if (!calc?.possible || calc.alreadyAchieved) return null;
    return Math.min(10, parseFloat((Math.ceil((calc.requiredAvg + 0.1) * 10) / 10).toFixed(1)));
  }, [calc]);


  const threeTargets = useMemo(() => {
    if (!hasInputs) return null;
    const t = parseFloat(targetCgpa);
    return [
      { label: 'Minimum',     cgpa: parseFloat(Math.max(0,  t - 0.5).toFixed(1)) },
      { label: 'Target',      cgpa: t },
      { label: 'Safe Target', cgpa: parseFloat(Math.min(10, t + 0.5).toFixed(1)) },
    ].map(item => ({
      ...item,
      ...calcRequired(parseFloat(currentCgpa), parseInt(currentSem), parseInt(totalSems), item.cgpa),
    }));
  }, [hasInputs, targetCgpa, currentCgpa, currentSem, totalSems]);


  const semPlan = useMemo(() => {
    if (!calc?.possible || !recommended || calc.alreadyAchieved) return [];
    const cur = parseInt(currentSem);

    return Array.from({ length: calc.remainingSems }, (_, i) => ({
      sem: cur + i,
      sgpa: i < Math.ceil(calc.remainingSems / 2) ? recommended : Math.max(calc.requiredAvg, recommended - 0.1),
    }));
  }, [calc, recommended, currentSem]);


  const feasibility = useMemo(() => {
    if (!hasInputs || !calc) return null;
    if (calc.alreadyAchieved) return 100;
    if (!calc.possible) return 0;
    const req = calc.requiredAvg;
    const score = Math.max(0, Math.min(100, ((10 - req) / (10 - 7.5)) * 100));
    return Math.round(score);
  }, [hasInputs, calc]);

  const feasibilityMeta = useMemo(() => {
    if (feasibility === null) return null;
    if (feasibility >= 80) return { label: 'Easy',        barColor: 'linear-gradient(90deg, #22c55e, #16a34a)', badgeBg: '#dcfce7', badgeText: '#15803d', insightBg: '#f0fdf4', insightBorder: '#bbf7d0', insightText: '#15803d' };
    if (feasibility >= 55) return { label: 'Manageable',  barColor: 'linear-gradient(90deg, #facc15, #f59e0b)', badgeBg: '#fef3c7', badgeText: '#92400e', insightBg: '#fffbeb', insightBorder: '#fcd34d', insightText: '#92400e' };
    if (feasibility >= 25) return { label: 'Challenging', barColor: 'linear-gradient(90deg, #fb923c, #ea580c)', badgeBg: '#ffedd5', badgeText: '#c2410c', insightBg: '#fff7ed', insightBorder: '#fed7aa', insightText: '#c2410c' };
    return                         { label: 'Very Hard',  barColor: 'linear-gradient(90deg, #f87171, #dc2626)', badgeBg: '#fee2e2', badgeText: '#991b1b', insightBg: '#fef2f2', insightBorder: '#fecaca', insightText: '#991b1b' };
  }, [feasibility]);


  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif',
      backgroundColor: '#f7f8fa',
      color: '#1a202c',
      animation: 'fadeIn 0.4s ease-out',
    }}>


      <div style={CARD}>
        <div style={{ marginBottom: '20px' }}>
          <h2 style={{ margin: '0 0 6px 0', fontSize: '20px', fontWeight: '700', color: '#1a202c', letterSpacing: '-0.3px' }}>
            Academic Trajectory
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: '#718096', lineHeight: 1.6 }}>
            Many opportunities set a minimum CGPA cutoff, so maintaining a good CGPA keeps more doors open.
          </p>
        </div>


        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', marginBottom: '24px' }}>
          {GUIDANCE.map(g => (
            <div key={g.range} style={{
              padding: '14px 16px',
              background: g.bg,
              borderRadius: '12px',
              border: `1px solid ${g.border}`,
              display: 'flex', flexDirection: 'column', gap: '5px',
            }}>
              <span style={{
                display: 'inline-block',
                fontSize: '12px', fontWeight: '700',
                color: g.color,
                background: g.badgeBg,
                border: `1px solid ${g.badgeBorder}`,
                borderRadius: '6px',
                padding: '2px 8px',
                letterSpacing: '0.2px',
                width: 'fit-content',
              }}>{g.range}</span>
              <div style={{ fontSize: '12.5px', color: '#4a5568', fontWeight: '500', lineHeight: 1.4 }}>{g.label}</div>
            </div>
          ))}
        </div>


        <div style={{ marginBottom: '20px' }}>
          <div style={LABEL}>Select Target CGPA</div>
          <div style={{ display: 'flex', gap: '10px' }}>
            {QUICK_TARGETS.map(t => {
              const active = targetCgpa === t;
              return (
                <button
                  key={t}
                  onClick={() => setTargetCgpa(t)}
                  style={{
                    flex: 1, padding: '13px 8px', borderRadius: '10px',
                    border: `1.5px solid ${active ? '#4f46e5' : '#e2e8f0'}`,
                    background: active ? '#4f46e5' : 'white',
                    color: active ? 'white' : '#1a202c',
                    fontSize: '15px', fontWeight: '700', cursor: 'pointer',
                    transition: 'all 0.15s',
                    boxShadow: active ? '0 4px 12px rgba(79,70,229,0.25)' : '0 1px 3px rgba(0,0,0,0.06)',
                    transform: active ? 'translateY(-1px)' : 'none',
                    fontFamily: 'inherit',
                  }}
                >{t.toFixed(1)}</button>
              );
            })}
          </div>
        </div>


        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>

          <div>
            <label style={LABEL}>
              Current CGPA{' '}
              {autoFilled.cgpa && (
                <span style={{ background: '#dcfce7', color: '#15803d', borderRadius: '4px', padding: '1px 6px', fontSize: '9px', fontWeight: '700', letterSpacing: '0.3px', textTransform: 'uppercase' }}>
                  Auto ✓
                </span>
              )}
            </label>
            <input
              type="number" min="0" max="10" step="0.01"
              value={currentCgpa}
              onChange={e => { setCurrentCgpa(e.target.value); setAutoFilled(p => ({ ...p, cgpa: false })); }}
              placeholder="e.g. 7.68"
              style={{ ...INPUT, borderColor: autoFilled.cgpa ? '#86efac' : '#e2e8f0' }}
            />
          </div>

          <div>
            <label style={LABEL}>
              Current Sem{' '}
              {autoFilled.sem && (
                <span style={{ background: '#dcfce7', color: '#15803d', borderRadius: '4px', padding: '1px 6px', fontSize: '9px', fontWeight: '700', letterSpacing: '0.3px', textTransform: 'uppercase' }}>
                  Auto ✓
                </span>
              )}
            </label>
            <input
              type="number" min="1" max="12" step="1"
              value={currentSem}
              onChange={e => { setCurrentSem(e.target.value); setAutoFilled(p => ({ ...p, sem: false })); }}
              placeholder="e.g. 4"
              style={{ ...INPUT, borderColor: autoFilled.sem ? '#86efac' : '#e2e8f0' }}
            />
          </div>

          <div>
            <label style={LABEL}>
              Total Sems{' '}
              {autoFilled.totalSems && studentInfo?.program && (
                <span style={{ background: '#e0f2fe', color: '#0369a1', borderRadius: '4px', padding: '1px 6px', fontSize: '9px', fontWeight: '700', letterSpacing: '0.3px', textTransform: 'uppercase' }}>
                  Inferred
                </span>
              )}
            </label>
            <select value={totalSems} onChange={e => setTotalSems(Number(e.target.value))} style={INPUT}>
              {[4, 6, 7, 8, 9, 10].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      </div>



      {hasInputs && calc && (
        <>

          {!calc.possible && (
            <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '14px', padding: '22px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: '700', color: '#92400e', marginBottom: '8px' }}>
                    This target cannot be realistically achieved in the remaining semesters
                  </div>
                  <div style={{ fontSize: '13px', color: '#b45309', lineHeight: 1.6 }}>
                    Reaching <strong>{parseFloat(targetCgpa).toFixed(1)}</strong> would require an average SGPA of{' '}
                    <strong>{calc.requiredAvg.toFixed(2)}</strong>, which exceeds the maximum possible grade of 10.
                  </div>
                  <div style={{ marginTop: '14px', padding: '14px', background: 'white', borderRadius: '10px', border: '1px solid #fcd34d' }}>
                    <div style={LABEL}>Maximum achievable final CGPA (assuming 10.0 every remaining semester)</div>
                    <div style={{ fontSize: '36px', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>
                      {calc.maxAchievable?.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}


          {calc.possible && !calc.alreadyAchieved && (
            <>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
                {[
                  { label: 'Target CGPA',       value: parseFloat(targetCgpa).toFixed(1),    sub: 'Your goal',               color: '#4f46e5' },
                  { label: 'Current CGPA',       value: parseFloat(currentCgpa).toFixed(2),   sub: `After ${Math.max(0, parseInt(currentSem)-1)} completed sem${parseInt(currentSem)-1 !== 1 ? 's' : ''}`,   color: '#0284c7' },
                  {
                    label: 'Required Avg SGPA',
                    value: calc.requiredAvg.toFixed(2),
                    sub: 'per remaining semester',
                    color: calc.requiredAvg >= 9 ? '#dc2626' : calc.requiredAvg >= 8 ? '#d97706' : '#059669',
                  },
                  { label: 'Recommended Target', value: `${recommended}+`,                     sub: 'with a safety buffer',     color: '#7c3aed' },
                ].map(card => (
                  <div key={card.label} style={{
                    background: 'white', borderRadius: '12px', padding: '16px',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.06)', border: '1px solid #e8edf3',
                    display: 'flex', flexDirection: 'column', gap: '4px',
                  }}>
                    <div style={LABEL}>{card.label}</div>
                    <div style={{ fontSize: '28px', fontWeight: '800', color: card.color, lineHeight: 1, letterSpacing: '-0.5px' }}>{card.value}</div>
                    <div style={{ fontSize: '11px', color: '#a0aec0', fontWeight: '500' }}>{card.sub}</div>
                  </div>
                ))}
              </div>


              {feasibility !== null && feasibilityMeta && (
              <div style={CARD}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <div style={LABEL}>How Easy Is Your Target?</div>
                  <span style={{
                    fontSize: '12px', fontWeight: '700',
                    background: feasibilityMeta.badgeBg, color: feasibilityMeta.badgeText,
                    borderRadius: '20px', padding: '3px 12px',
                    letterSpacing: '0.3px',
                  }}>{feasibilityMeta.label}</span>
                </div>

                <div style={{ position: 'relative', height: '10px', background: '#edf2f7', borderRadius: '5px', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: `${Math.max(4, feasibility)}%`,
                    background: feasibilityMeta.barColor,
                    borderRadius: '5px',
                    transition: 'width 0.7s cubic-bezier(0.4,0,0.2,1)',
                  }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
                  <span style={{ fontSize: '10px', color: '#dc2626', fontWeight: '600' }}>Very Hard</span>
                  <span style={{ fontSize: '10px', color: '#16a34a', fontWeight: '600' }}>Easy</span>
                </div>

                <div style={{ textAlign: 'center', margin: '10px 0 4px' }}>
                  <span style={{ fontSize: '36px', fontWeight: '800', color: feasibilityMeta.badgeText, letterSpacing: '-1px' }}>{feasibility}</span>
                  <span style={{ fontSize: '14px', color: '#a0aec0', fontWeight: '600' }}> / 100</span>
                </div>

                <div style={{ background: feasibilityMeta.insightBg, borderRadius: '10px', padding: '13px 15px', border: `1px solid ${feasibilityMeta.insightBorder}`, marginTop: '10px' }}>
                  <p style={{ margin: 0, fontSize: '13px', color: feasibilityMeta.insightText, lineHeight: 1.7, fontWeight: '500' }}>
                    You need a <strong>{recommended}+ SGPA</strong> each remaining semester to reach{' '}
                    <strong>{parseFloat(targetCgpa).toFixed(1)}</strong> in{' '}
                    <strong>{calc.remainingSems}</strong> semester{calc.remainingSems !== 1 ? 's' : ''}.{' '}
                    {feasibility >= 80 && 'This is very achievable — stay consistent!'}
                    {feasibility >= 55 && feasibility < 80 && 'This is doable with consistent effort each semester.'}
                    {feasibility >= 25 && feasibility < 55 && 'This will require serious focus and strong performance every semester.'}
                    {feasibility < 25 && 'This is a very steep climb — consider adjusting your target or plan for exceptional performance.'}
                  </p>
                </div>
              </div>
              )}


              {semPlan.length > 0 && (
                <div style={CARD}>
                  <div style={LABEL}>Your Plan</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
                    {semPlan.map((row, i) => (
                      <div key={row.sem} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '11px 14px',
                        background: i === 0 ? '#f5f3ff' : '#f7f8fa',
                        borderRadius: '9px',
                        border: `1px solid ${i === 0 ? '#e9d5ff' : '#e8edf3'}`,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{
                            width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                            background: i === 0 ? '#4f46e5' : '#e2e8f0',
                            color: i === 0 ? 'white' : '#718096',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '12px', fontWeight: '700',
                          }}>{row.sem}</div>
                          <span style={{ fontSize: '13.5px', fontWeight: '600', color: '#2d3748' }}>Semester {row.sem}</span>
                        </div>
                        <div style={{
                          background: i === 0 ? '#4f46e5' : '#edf2f7',
                          color: i === 0 ? 'white' : '#4a5568',
                          padding: '4px 14px', borderRadius: '20px',
                          fontSize: '12.5px', fontWeight: '700',
                        }}>
                          {row.sgpa.toFixed(1)}+
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}


          {calc.possible && calc.alreadyAchieved && (
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '14px', padding: '22px', textAlign: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: '700', color: '#15803d', marginBottom: '6px' }}>
                You've already reached your target!
              </div>
              <div style={{ fontSize: '13px', color: '#16a34a' }}>
                Your current CGPA of <strong>{parseFloat(currentCgpa).toFixed(2)}</strong> already meets or exceeds your goal of <strong>{parseFloat(targetCgpa).toFixed(1)}</strong>. Keep it up!
              </div>
            </div>
          )}


          {threeTargets && (
            <div style={CARD}>
              <div style={LABEL}>Scenario Breakdown</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
                {threeTargets.map(t => {
                  const icon = !t.possible ? '!' : t.alreadyAchieved ? '✓' : t.requiredAvg >= 9 ? '!' : '✓';
                  const txtColor = !t.possible ? '#ef4444' : t.alreadyAchieved ? '#16a34a' : t.requiredAvg >= 9 ? '#d97706' : '#059669';
                  const txt = !t.possible
                    ? `Not achievable (max: ${t.maxAchievable?.toFixed(2)})`
                    : t.alreadyAchieved
                    ? 'Already achieved!'
                    : `${t.requiredAvg.toFixed(2)} avg SGPA required`;
                  return (
                    <div key={t.label} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '13px 15px', background: '#f7f8fa',
                      borderRadius: '10px', border: '1px solid #e8edf3', gap: '12px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={{ fontSize: '18px', fontWeight: 'bold', color: txtColor }}>{icon}</span>
                        <div>
                          <div style={{ fontSize: '11px', fontWeight: '700', color: '#718096', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{t.label}</div>
                          <div style={{ fontSize: '20px', fontWeight: '800', color: '#1a202c', letterSpacing: '-0.3px' }}>{t.cgpa.toFixed(1)}</div>
                        </div>
                      </div>
                      <div style={{ fontSize: '12.5px', fontWeight: '700', color: txtColor, textAlign: 'right' }}>{txt}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}


const CARD = {
  background: 'white', borderRadius: '14px', padding: '22px',
  boxShadow: '0 1px 4px rgba(0,0,0,0.06)', border: '1px solid #e8edf3',
};
const LABEL = {
  fontSize: '11px', fontWeight: '700', color: '#718096',
  textTransform: 'uppercase', letterSpacing: '0.5px',
  display: 'block', marginBottom: '6px',
};
const INPUT = {
  width: '100%', padding: '10px 12px',
  borderRadius: '8px', border: '1.5px solid #e2e8f0',
  fontSize: '14px', fontWeight: '600', outline: 'none',
  boxSizing: 'border-box', color: '#1a202c', background: 'white',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif',
};




