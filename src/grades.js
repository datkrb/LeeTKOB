// Pure logic: no database, no HTTP. This is what unit tests are for.

// A mark out of 10: each constraint the TA upheld as a violation takes off the
// deduction the TA declared. The mark never goes below 0.
export function appliedDeduction(verdict) {
  if (verdict.verdict !== 'violation' || verdict.decision !== 'confirm') return 0;
  return verdict.history?.at(-1)?.state === 'accepted' ? 0 : verdict.deduction;
}

export function markFor(verdicts) {
  const lost = verdicts.reduce((sum, v) => sum + appliedDeduction(v), 0);
  return Math.max(0, Number((10 - lost).toFixed(10)));
}

// What must go to the TA before publishing: every violation and every unsure.
export function needsReview(verdict) {
  return verdict === 'violation' || verdict === 'unsure';
}
