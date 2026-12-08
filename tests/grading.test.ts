import { describe, expect, it } from "vitest";
import { gradeCase, percentile, summarize } from "../src/core/domain/grading.js";
import { DatasetSchema, type TestCase } from "../src/core/domain/test-case.js";
import type { CaseResult } from "../src/core/domain/run.js";

const tc: TestCase = {
  id: "t1",
  input: "charged twice",
  expected: { category: "BILLING", priority: ["HIGH", "MEDIUM"], sentiment: ["NEGATIVE"] },
  tags: ["billing"],
};

describe("grading", () => {
  it("passes when category matches and priority/sentiment are accepted", () => {
    const checks = gradeCase(tc, { category: "BILLING", priority: "MEDIUM", sentiment: "NEGATIVE", confidence: 0.9 });
    expect(checks.every((c) => c.passed)).toBe(true);
  });

  it("fails the category check on mismatch", () => {
    const checks = gradeCase(tc, { category: "BUG", priority: "HIGH", sentiment: "NEGATIVE", confidence: 0.9 });
    expect(checks.find((c) => c.name === "category")).toMatchObject({ passed: false, expected: "BILLING", actual: "BUG" });
  });

  it("computes nearest-rank percentiles", () => {
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 50)).toBe(50);
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 95)).toBe(100);
    expect(percentile([], 50)).toBe(0);
  });

  it("summarizes pass rate, latency, cost, tags and confusion", () => {
    const base = { tags: ["billing"], checks: [], latencyMs: 100 };
    const results: CaseResult[] = [
      { ...base, caseId: "a", passed: true, checks: [{ name: "category", passed: true, expected: "BILLING", actual: "BILLING" }], meta: { model: "m", promptVersion: "v", latencyMs: 90, inputTokens: 100, outputTokens: 10, costUsd: 0.001 } },
      { ...base, caseId: "b", passed: false, latencyMs: 300, checks: [{ name: "category", passed: false, expected: "BILLING", actual: "BUG" }], meta: { model: "m", promptVersion: "v", latencyMs: 290, inputTokens: 100, outputTokens: 10, costUsd: 0.001 } },
      { ...base, caseId: "c", passed: false, error: "timeout" },
    ];
    const s = summarize(results);
    expect(s).toMatchObject({ total: 3, passed: 1, passRate: 0.333, errors: 1, costUsd: 0.002, tokens: { input: 200, output: 20 } });
    expect(s.latency.p95).toBe(300);
    expect(s.byTag.billing).toEqual({ total: 3, passed: 1 });
    expect(s.confusion.BILLING).toEqual({ BILLING: 1, BUG: 1 });
  });

  it("rejects datasets with duplicate ids", () => {
    expect(DatasetSchema.safeParse({ name: "d", description: "", cases: [tc, tc] }).success).toBe(false);
  });
});
