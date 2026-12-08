import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JsonDatasetSource, JsonlRunRepository } from "../src/adapters/outbound/file-storage.js";
import { GraphqlTicketClassifier } from "../src/adapters/outbound/graphql-ticket-classifier.js";
import { MarkdownReportWriter } from "../src/adapters/outbound/markdown-report.js";
import { summarize } from "../src/core/domain/grading.js";
import type { EvalRun } from "../src/core/domain/run.js";

const run = (id: string, passed: boolean): EvalRun => {
  const results = [{ caseId: "a", tags: ["x"], passed, checks: [{ name: "category" as const, passed, expected: "BUG", actual: passed ? "BUG" : "OTHER" }], latencyMs: 100 }];
  return { id, startedAt: "2026-12-08T10:00:00.000Z", durationMs: 1, dataset: "d", target: "t", model: "m", promptVersion: "p@1", summary: summarize(results), results };
};

describe("GraphqlTicketClassifier", () => {
  it("maps the GraphQL response to output + meta", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ data: { classifyTicket: { category: "BUG", priority: "HIGH", sentiment: "NEUTRAL", confidence: 0.8, meta: { model: "m", promptVersion: "p", latencyMs: 5, costUsd: 0.001, usage: { inputTokens: 10, outputTokens: 2 } } } } }))) as typeof fetch;
    const r = await new GraphqlTicketClassifier("http://x", 1000, fetchImpl).classify("t");
    expect(r.output.category).toBe("BUG");
    expect(r.meta).toMatchObject({ inputTokens: 10, outputTokens: 2, costUsd: 0.001 });
  });

  it("surfaces GraphQL error codes", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ errors: [{ message: "bad", extensions: { code: "MODEL_REFUSED" } }] }))) as typeof fetch;
    await expect(new GraphqlTicketClassifier("http://x", 1000, fetchImpl).classify("t")).rejects.toThrow("MODEL_REFUSED: bad");
  });
});

describe("file storage and reports", () => {
  it("appends runs to JSONL and renders a Markdown history with regressions", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eval-"));
    const repo = new JsonlRunRepository(join(dir, "runs.jsonl"));
    expect(await repo.list()).toEqual([]);
    await repo.append(run("1", true));
    await repo.append(run("2", false));
    const runs = await repo.list();
    expect(runs).toHaveLength(2);

    const path = await new MarkdownReportWriter(join(dir, "report.md")).write(runs);
    const md = await readFile(path, "utf8");
    expect(md).toContain("| Run | Prompt |");
    expect(md).toContain("Regressions: `a`");
    expect(md).toContain("category: expected BUG, got OTHER");
  });

  it("loads and validates the bundled dataset", async () => {
    const ds = await new JsonDatasetSource().load("datasets/ticket-classification.json");
    expect(ds.cases).toHaveLength(30);
  });
});
