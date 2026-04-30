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

  const recommendations = buildRecommendations(subjectPredictions);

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
    recommendations,
  };
}

function buildRecommendations(subjects) {
  const recs = [];

  for (const s of subjects) {
    const { prediction, subjectName } = s;

    if (prediction.risk === "critical") {
      recs.push({
        level: "danger",
        text: `${subjectName}: CRITICAL — attend all ${s.remaining} remaining classes immediately. Recovery ${prediction.canRecover ? "is still possible" : "is no longer possible"}.`,
      });
    } else if (prediction.risk === "high") {
      recs.push({
        level: "warning",
        text: `${subjectName}: Attend next ${prediction.consecutiveNeeded} classes in a row to reach 75%.`,
      });
    } else if (prediction.risk === "medium") {
      recs.push({
        level: "warning",
        text: `${subjectName}: Safe for now but can skip at most ${prediction.maxBunkable} more class${prediction.maxBunkable === 1 ? "" : "es"}.`,
      });
    } else {
      recs.push({
        level: "success",
        text: `${subjectName}: Healthy at ${prediction.currentPct}% — ${prediction.maxBunkable} skips still available.`,
      });
    }
  }

  const order = { danger: 0, warning: 1, success: 2 };
  recs.sort((a, b) => order[a.level] - order[b.level]);
  return recs;
}
