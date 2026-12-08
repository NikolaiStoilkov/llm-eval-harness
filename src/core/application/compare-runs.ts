import type { EvalRun } from "../domain/run.js";

export interface RunComparison {
  passRateDelta: number;
  p50Delta: number;
  costDelta: number;
  /** Cases that passed in the baseline but fail now. */
  regressions: string[];
  /** Cases that failed in the baseline but pass now. */
  fixes: string[];
}

/** Diff two runs case-by-case, so a prompt change is judged on what it broke, not just the average. */
export function compareRuns(baseline: EvalRun, current: EvalRun): RunComparison {
  const before = new Map(baseline.results.map((r) => [r.caseId, r.passed]));
  const regressions: string[] = [];
  const fixes: string[] = [];
  for (const r of current.results) {
    const was = before.get(r.caseId);
    if (was === true && !r.passed) regressions.push(r.caseId);
    if (was === false && r.passed) fixes.push(r.caseId);
  }
  const round = (n: number) => Math.round(n * 1_000_000) / 1_000_000;
  return {
    passRateDelta: round(current.summary.passRate - baseline.summary.passRate),
    p50Delta: current.summary.latency.p50 - baseline.summary.latency.p50,
    costDelta: round(current.summary.costUsd - baseline.summary.costUsd),
    regressions,
    fixes,
  };
}
