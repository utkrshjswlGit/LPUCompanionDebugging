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


export default function CgpaPlanner({ cgpaInfo, studentInfo }) {
  const [currentCgpa, setCurrentCgpa] = useState('');
  const [currentSem,  setCurrentSem]  = useState('');
  const [totalSems,   setTotalSems]   = useState(8);
  const [targetCgpa,  setTargetCgpa]  = useState(null);


  useEffect(() => {
    if (cgpaInfo?.currentCgpa    != null) setCurrentCgpa(String(cgpaInfo.currentCgpa));
    if (cgpaInfo?.currentSemester != null) setCurrentSem(String(cgpaInfo.currentSemester));
    if (cgpaInfo?.totalSemesters  != null) setTotalSems(cgpaInfo.totalSemesters);
  }, [cgpaInfo]);

  const isDataFromUMS = cgpaInfo?.currentCgpa != null;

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


  const trajectoryPct = useMemo(() => {
    if (!hasInputs) return 30;
    const cur = parseFloat(currentCgpa);
    const tgt = parseFloat(targetCgpa);
    const lo  = Math.min(cur, tgt) - 0.3;
    const hi  = Math.max(cur, tgt) + 0.3;
    return Math.max(5, Math.min(90, ((cur - lo) / (hi - lo)) * 100));
  }, [currentCgpa, targetCgpa, hasInputs]);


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
              Current CGPA&nbsp;
            </label>
            <input
              type="number" min="0" max="10" step="0.01"
              value={currentCgpa}
              onChange={e => setCurrentCgpa(e.target.value)}
              placeholder="e.g. 7.68"
              style={INPUT}
            />
          </div>
          
          <div>
            <label style={LABEL}>
              Current Sem&nbsp;
            </label>
            <input
              type="number" min="1" max="12" step="1"
              value={currentSem}
              onChange={e => setCurrentSem(e.target.value)}
              placeholder="e.g. 4"
              style={INPUT}
            />
          </div>
          
          <div>
            <label style={LABEL}>Total Sems</label>
            <select value={totalSems} onChange={e => setTotalSems(Number(e.target.value))} style={INPUT}>
              {[6, 7, 8, 9, 10].map(n => <option key={n} value={n}>{n}</option>)}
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

              
              <div style={CARD}>
                <div style={LABEL}>Your Trajectory</div>
                <div style={{ position: 'relative', paddingBottom: '12px', marginTop: '24px' }}>
                  <div style={{ height: '8px', background: '#edf2f7', borderRadius: '4px', position: 'relative' }}>
                    <div style={{
                      height: '100%', width: `${trajectoryPct}%`,
                      background: 'linear-gradient(90deg, #4f46e5 0%, #7c3aed 100%)',
                      borderRadius: '4px', transition: 'width 0.6s ease',
                    }} />
                    <div style={{
                      position: 'absolute', left: `${trajectoryPct}%`, top: '50%',
                      transform: 'translate(-50%,-50%)',
                      width: '20px', height: '20px', background: 'white',
                      border: '3px solid #4f46e5', borderRadius: '50%',
                      boxShadow: '0 2px 6px rgba(79,70,229,0.3)', zIndex: 2,
                    }} />
                    <div style={{
                      position: 'absolute', right: 0, top: '50%',
                      transform: 'translate(50%,-50%)',
                      width: '20px', height: '20px',
                      background: '#7c3aed',
                      borderRadius: '50%', boxShadow: '0 2px 8px rgba(124,58,237,0.35)', zIndex: 2,
                    }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '14px' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', fontWeight: '800', color: '#4f46e5', letterSpacing: '-0.5px' }}>{parseFloat(currentCgpa).toFixed(2)}</div>
                      <div style={{ fontSize: '10px', color: '#a0aec0', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Current</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', fontWeight: '800', color: '#7c3aed', letterSpacing: '-0.5px' }}>{parseFloat(targetCgpa).toFixed(1)}</div>
                      <div style={{ fontSize: '10px', color: '#a0aec0', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Graduation</div>
                    </div>
                  </div>
                </div>
                <div style={{ background: '#f5f3ff', borderRadius: '10px', padding: '13px 15px', border: '1px solid #e9d5ff', marginTop: '14px' }}>
                  <p style={{ margin: 0, fontSize: '13px', color: '#4338ca', lineHeight: 1.7, fontWeight: '500' }}>
                    You are currently at <strong>{parseFloat(currentCgpa).toFixed(2)}</strong> with{' '}
                    <strong>{calc.remainingSems}</strong> semester{calc.remainingSems !== 1 ? 's' : ''} remaining.
                    Maintaining approximately <strong>{recommended}+ SGPA</strong> over your remaining semesters
                    should bring you to your <strong>{parseFloat(targetCgpa).toFixed(1)}</strong> final CGPA target,
                    assuming similar credit loads each semester.
                  </p>
                </div>
              </div>

              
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



      
