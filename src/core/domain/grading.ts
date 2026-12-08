import type { TestCase } from "./test-case.js";
import type { CaseResult, CheckResult, Classification, RunSummary } from "./run.js";

/** Deterministic grading: category must match; priority/sentiment must be in the accepted set. */
export function gradeCase(testCase: TestCase, output: Classification): CheckResult[] {
  const checks: CheckResult[] = [
    {
      name: "category",
      passed: output.category === testCase.expected.category,
      expected: testCase.expected.category,
      actual: output.category,
    },
    {
      name: "priority",
      passed: testCase.expected.priority.includes(output.priority as never),
      expected: testCase.expected.priority.join("|"),
      actual: output.priority,
    },
  ];
  if (testCase.expected.sentiment) {
    checks.push({
      name: "sentiment",
      passed: testCase.expected.sentiment.includes(output.sentiment as never),
      expected: testCase.expected.sentiment.join("|"),
      actual: output.sentiment,
    });
  }
  return checks;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

const ratio = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 1000);

export function summarize(results: CaseResult[]): RunSummary {
  const ok = results.filter((r) => !r.error);
  const latencies = ok.map((r) => r.latencyMs);
  const check = (name: string) => results.filter((r) => r.checks.find((c) => c.name === name)?.passed).length;

  const byTag: RunSummary["byTag"] = {};
  const confusion: RunSummary["confusion"] = {};
  for (const r of results) {
    for (const tag of r.tags) {
      byTag[tag] ??= { total: 0, passed: 0 };
      byTag[tag].total++;
      if (r.passed) byTag[tag].passed++;
    }
    const cat = r.checks.find((c) => c.name === "category");
    if (cat) {
      confusion[cat.expected] ??= {};
      confusion[cat.expected]![cat.actual] = (confusion[cat.expected]![cat.actual] ?? 0) + 1;
    }
  }

  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    passRate: ratio(passed, results.length),
    categoryAccuracy: ratio(check("category"), results.length),
    priorityAccuracy: ratio(check("priority"), results.length),
    errors: results.length - ok.length,
    latency: {
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      mean: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0,
    },
    tokens: {
      input: ok.reduce((s, r) => s + (r.meta?.inputTokens ?? 0), 0),
      output: ok.reduce((s, r) => s + (r.meta?.outputTokens ?? 0), 0),
    },
    costUsd: Number(ok.reduce((s, r) => s + (r.meta?.costUsd ?? 0), 0).toFixed(6)),
    byTag,
    confusion,
  };
}
