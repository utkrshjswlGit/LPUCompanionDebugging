const MIN_THRESHOLD = 75;

export function predictSubject(held, attended, remaining, bonusPct = 0) {
  const totalClasses = held + remaining;
  
  // Current bonus classes based on classes held so far
  const bonusClasses = held === 0 ? 0 : Math.round((held * bonusPct) / 100);
  const effectiveAttendedCurrent = attended + bonusClasses;

  // Semester bonus classes based on total classes in semester
  const semesterBonusClasses = totalClasses === 0 ? 0 : Math.round((totalClasses * bonusPct) / 100);
  const effectiveAttended = attended + semesterBonusClasses;

  const rawPct = held === 0 ? 0 : (attended / held) * 100;
  const currentPct = held === 0 ? 0 : Math.min(100, (effectiveAttendedCurrent / held) * 100);

  const classesNeededRaw = (MIN_THRESHOLD / 100) * totalClasses - effectiveAttended;
  const classesNeededBase = Math.max(0, Math.ceil(classesNeededRaw));
  const classesNeeded = classesNeededBase > remaining ? "Not possible" : classesNeededBase;

  const classesNeeded90Raw = (90 / 100) * totalClasses - effectiveAttended;
  const classesNeeded90Base = Math.max(0, Math.ceil(classesNeeded90Raw));
  const classesNeeded90 = classesNeeded90Base > remaining ? "Not possible" : classesNeeded90Base;

  const maxBunkableRaw = effectiveAttended + remaining - (MIN_THRESHOLD / 100) * totalClasses;
  const maxBunkable = Math.min(remaining, Math.max(0, Math.floor(maxBunkableRaw)));

  const currentRate = held === 0 ? 0 : attended / held;
  const projectedEffective = effectiveAttended + Math.round(currentRate * remaining);
  const forecastPct = totalClasses === 0
    ? 0
    : parseFloat(Math.min(100, (projectedEffective / totalClasses) * 100).toFixed(1));

  const maxPossiblePct = totalClasses === 0
    ? 0
    : parseFloat(Math.min(100, ((effectiveAttended + remaining) / totalClasses) * 100).toFixed(1));

  const risk =
    currentPct < 60
      ? "critical"
      : currentPct < MIN_THRESHOLD
      ? "high"
      : currentPct < 80
      ? "medium"
      : "safe";

  const consecutiveNeeded = Math.min(classesNeededBase, remaining);

  return {
    currentPct: parseFloat(currentPct.toFixed(1)),
    rawPct: parseFloat(rawPct.toFixed(1)),
    bonusClasses,
    semesterBonusClasses,
    forecastPct,
    maxPossiblePct,
    classesNeeded,
    classesNeeded90,
    maxBunkable,
    consecutiveNeeded,
    risk,
    canRecover: classesNeededBase <= remaining,
  };
}

export function buildDashboard(subjects, remainingClasses, bonusPct = 0) {
  const subjectPredictions = subjects.map((s) => {
    const remaining = remainingClasses[s.subjectCode] ?? 0;
    const prediction = predictSubject(s.held, s.attended, remaining, bonusPct);
    return { ...s, remaining, prediction };
  });

  const totalHeld = subjects.reduce((sum, s) => sum + s.held, 0);
  const totalAttended = subjects.reduce((sum, s) => sum + s.attended, 0);
  const totalRemaining = Object.values(remainingClasses).reduce(
    (sum, r) => sum + r,
    0
  );

  const overallPrediction = predictSubject(
    totalHeld,
    totalAttended,
    totalRemaining,
    bonusPct
  );

  const worstRisk = subjectPredictions.reduce((worst, s) => {
    const order = { critical: 3, high: 2, medium: 1, safe: 0 };
    return order[s.prediction.risk] > order[worst] ? s.prediction.risk : worst;
  }, "safe");

  return {
    overall: {
      ...overallPrediction,
      detainRisk: worstRisk,
    },
    subjects: subjectPredictions,
  };
}
