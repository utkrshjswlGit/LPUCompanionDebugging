const MIN_THRESHOLD = 75;

export function predictSubject(held, attended, remaining) {
  const currentPct = held === 0 ? 0 : (attended / held) * 100;
  const totalClasses = held + remaining;

  const classesNeededRaw = MIN_THRESHOLD / 100 * totalClasses - attended;
  const classesNeededBase = Math.max(0, Math.ceil(classesNeededRaw));
  const classesNeeded = classesNeededBase > remaining ? "Not possible" : classesNeededBase;

  const classesNeeded90Raw = (90 / 100) * totalClasses - attended;
  const classesNeeded90Base = Math.max(0, Math.ceil(classesNeeded90Raw));
  const classesNeeded90 = classesNeeded90Base > remaining ? "Not possible" : classesNeeded90Base;

  const maxBunkableRaw =
    attended + remaining - (MIN_THRESHOLD / 100) * totalClasses;
  const maxBunkable = Math.min(remaining, Math.max(0, Math.floor(maxBunkableRaw)));

  const currentRate = held === 0 ? 0 : attended / held;
  const projectedAttended = attended + Math.round(currentRate * remaining);
  const forecastPct =
    totalClasses === 0
      ? 0
      : parseFloat(((projectedAttended / totalClasses) * 100).toFixed(1));

  const maxPossiblePct =
    totalClasses === 0
      ? 0
      : parseFloat((((attended + remaining) / totalClasses) * 100).toFixed(1));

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

export function buildDashboard(subjects, remainingClasses) {
  const subjectPredictions = subjects.map((s) => {
    const remaining = remainingClasses[s.subjectCode] ?? 0;
    const prediction = predictSubject(s.held, s.attended, remaining);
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
    totalRemaining
  );


  const worstRisk = subjectPredictions.reduce((worst, s) => {
    const order = { critical: 3, high: 2, medium: 1, safe: 0 };
    return order[s.prediction.risk] > order[worst] ? s.prediction.risk : worst;
  }, "safe");

  return {
    overall: {
      ...overallPrediction,
      currentPct: totalHeld === 0 ? 0 : parseFloat(((totalAttended / totalHeld) * 100).toFixed(1)),
      detainRisk: worstRisk,
    },
    subjects: subjectPredictions,
  };
}

