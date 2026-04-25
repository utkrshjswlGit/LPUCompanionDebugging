// lib/predictor.js
// Step 3: Prediction engine
// Pure math — no ML library needed for v1.
// All formulas are explained inline.

const MIN_THRESHOLD = 75; // university's minimum attendance %

/**
 * Core prediction for a single subject.
 *
 * @param {number} held       - Classes held so far
 * @param {number} attended   - Classes attended so far
 * @param {number} remaining  - Classes still left this semester
 * @returns {object}          - Full prediction object
 */
export function predictSubject(held, attended, remaining) {
  const currentPct = held === 0 ? 0 : (attended / held) * 100;
  const totalClasses = held + remaining;

  // ── How many classes must be attended from now to hit MIN_THRESHOLD?
  // Solve: (attended + x) / totalClasses >= 0.75
  // => x >= 0.75 * totalClasses - attended
  const classesNeededRaw = MIN_THRESHOLD / 100 * totalClasses - attended;
  const classesNeededBase = Math.max(0, Math.ceil(classesNeededRaw));
  const classesNeeded = classesNeededBase > remaining ? "Not possible" : classesNeededBase;

  // ── How many classes to reach 90% for full marks?
  const classesNeeded90Raw = (90 / 100) * totalClasses - attended;
  const classesNeeded90Base = Math.max(0, Math.ceil(classesNeeded90Raw));
  const classesNeeded90 = classesNeeded90Base > remaining ? "Not possible" : classesNeeded90Base;

  // ── How many of the remaining classes can be skipped and still stay safe?
  // We need: (attended + (remaining - skipped)) / totalClasses >= 0.75
  // => skipped <= attended + remaining - 0.75 * totalClasses
  const maxBunkableRaw =
    attended + remaining - (MIN_THRESHOLD / 100) * totalClasses;
  const maxBunkable = Math.max(0, Math.floor(maxBunkableRaw));

  // ── End-of-semester forecast: assume current attendance rate continues
  const currentRate = held === 0 ? 0 : attended / held;
  const projectedAttended = attended + Math.round(currentRate * remaining);
  const forecastPct =
    totalClasses === 0
      ? 0
      : parseFloat(((projectedAttended / totalClasses) * 100).toFixed(1));

  // ── Maximum Possible Attendance (if all remaining classes are attended)
  const maxPossiblePct =
    totalClasses === 0
      ? 0
      : parseFloat((((attended + remaining) / totalClasses) * 100).toFixed(1));

  // ── Risk level
  const risk =
    currentPct < 60
      ? "critical"
      : currentPct < MIN_THRESHOLD
      ? "high"
      : currentPct < 80
      ? "medium"
      : "safe";

  // ── Consecutive classes needed to recover (attend all remaining back-to-back)
  // This is the same as classesNeeded but capped at remaining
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

/**
 * Aggregate predictions across all subjects.
 *
 * @param {Array}  subjects         - Array of { subjectCode, subjectName, held, attended, percentage }
 * @param {object} remainingClasses - Map of subjectCode -> remaining class count
 * @returns {object}                - Full dashboard data
 */
export function buildDashboard(subjects, remainingClasses) {
  const subjectPredictions = subjects.map((s) => {
    const remaining = remainingClasses[s.subjectCode] ?? 0;
    const prediction = predictSubject(s.held, s.attended, remaining);
    return { ...s, remaining, prediction };
  });

  // Overall stats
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

  // Recommendations (sorted by urgency)
  const recommendations = buildRecommendations(subjectPredictions);

  // Overall detain risk: any subject in critical/high = overall high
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

/**
 * Generate human-readable recommendation strings sorted by urgency.
 */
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

  // Sort: danger first, then warning, then success
  const order = { danger: 0, warning: 1, success: 2 };
  recs.sort((a, b) => order[a.level] - order[b.level]);
  return recs;
}
