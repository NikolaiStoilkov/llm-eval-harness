import { describe, expect, it } from "vitest";
import { compareRuns } from "../src/core/application/compare-runs.js";
import { mapWithConcurrency, RunEvalUseCase } from "../src/core/application/run-eval.js";
import type { EvalRun } from "../src/core/domain/run.js";
import type { Dataset } from "../src/core/domain/test-case.js";
import type { ReportWriter, RunRepository, TicketClassifier } from "../src/core/ports/outbound.js";

const dataset: Dataset = {
  name: "mini",
  description: "",
  cases: [
    { id: "a", input: "charged twice", expected: { category: "BILLING", priority: ["HIGH"] }, tags: ["billing"] },
    { id: "b", input: "app crashes", expected: { category: "BUG", priority: ["HIGH"] }, tags: ["bug"] },
    { id: "c", input: "boom", expected: { category: "OTHER", priority: ["LOW"] }, tags: [] },
  ],
};

const classifier: TicketClassifier = {
  target: "test://",
  async classify(text) {
    if (text === "boom") throw new Error("upstream 500");
    return {
      output: { category: text.includes("charged") ? "BILLING" : "OTHER", priority: "HIGH", sentiment: "NEUTRAL", confidence: 0.9 },
      meta: { model: "m1", promptVersion: "p@1", latencyMs: 10, inputTokens: 100, outputTokens: 20, costUsd: 0.0008 },
    };
  },
};

class MemoryRuns implements RunRepository {
  runs: EvalRun[] = [];
  async append(r: EvalRun) { this.runs.push(r); }
  async list() { return this.runs; }
}

function setup() {
  const runs = new MemoryRuns();
  const written: number[] = [];
  const report: ReportWriter = { write: async (h) => { written.push(h.length); return "report.md"; } };
  let t = 0;
  const useCase = new RunEvalUseCase(classifier, { load: async () => dataset }, runs, [report], {
    now: () => new Date("2026-12-08T10:00:00Z"),
    ms: () => (t += 5),
  });
  return { useCase, runs, written };
}

describe("RunEvalUseCase", () => {
  it("runs every case, grades it, records errors and persists the run", async () => {
    const { useCase, runs, written } = setup();
    const { run, reportPaths } = await useCase.execute({ datasetPath: "x", concurrency: 2 });

    expect(run.results.map((r) => [r.caseId, r.passed])).toEqual([["a", true], ["b", false], ["c", false]]);
    expect(run.results[2]!.error).toBe("upstream 500");
    expect(run.summary).toMatchObject({ total: 3, passed: 1, errors: 1, costUsd: 0.0016 });
    expect(run).toMatchObject({ model: "m1", promptVersion: "p@1", dataset: "mini" });
    expect(runs.runs).toHaveLength(1);
    expect(written).toEqual([1]);
    expect(reportPaths).toEqual(["report.md"]);
  });

  it("supports filtering by id or tag", async () => {
    const { useCase } = setup();
    const { run } = await useCase.execute({ datasetPath: "x", filter: "bug" });
    expect(run.results.map((r) => r.caseId)).toEqual(["b"]);
  });
});

describe("mapWithConcurrency", () => {
  it("never exceeds the limit and keeps order", async () => {
    let inFlight = 0;
    let max = 0;
    const out = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (n) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10]);
    expect(max).toBe(2);
  });
});

describe("compareRuns", () => {
  it("lists regressions and fixes", async () => {
    const { useCase } = setup();
    const { run: base } = await useCase.execute({ datasetPath: "x" });
    const current: EvalRun = {
      ...base,
      results: base.results.map((r) => (r.caseId === "a" ? { ...r, passed: false } : r.caseId === "b" ? { ...r, passed: true } : r)),
      summary: { ...base.summary, passRate: 0.333 },
    };
    expect(compareRuns(base, current)).toMatchObject({ regressions: ["a"], fixes: ["b"] });
  });
});
