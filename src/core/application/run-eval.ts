import { gradeCase, summarize } from "../domain/grading.js";
import type { CaseResult, EvalRun } from "../domain/run.js";
import type { TestCase } from "../domain/test-case.js";
import type { Clock, DatasetSource, ReportWriter, RunRepository, TicketClassifier } from "../ports/outbound.js";

export interface RunEvalOptions {
  datasetPath: string;
  concurrency?: number;
  promptHash?: string;
  /** Only run cases whose id or tags match. */
  filter?: string;
  onCaseDone?: (result: CaseResult, done: number, total: number) => void;
}

export class RunEvalUseCase {
  constructor(
    private readonly classifier: TicketClassifier,
    private readonly datasets: DatasetSource,
    private readonly runs: RunRepository,
    private readonly reports: ReportWriter[],
    private readonly clock: Clock,
  ) {}

  async execute(options: RunEvalOptions): Promise<{ run: EvalRun; reportPaths: string[] }> {
    const dataset = await this.datasets.load(options.datasetPath);
    const cases = options.filter
      ? dataset.cases.filter((c) => c.id.includes(options.filter!) || c.tags.includes(options.filter!))
      : dataset.cases;
    if (cases.length === 0) throw new Error(`No cases match filter "${options.filter}".`);

    const startedAt = this.clock.now();
    const t0 = this.clock.ms();
    let done = 0;
    const results = await mapWithConcurrency(cases, options.concurrency ?? 4, async (testCase) => {
      const result = await this.runCase(testCase);
      options.onCaseDone?.(result, ++done, cases.length);
      return result;
    });

    const firstMeta = results.find((r) => r.meta)?.meta;
    const run: EvalRun = {
      id: `${startedAt.toISOString().replace(/[:.]/g, "-")}`,
      startedAt: startedAt.toISOString(),
      durationMs: Math.round(this.clock.ms() - t0),
      dataset: dataset.name,
      target: this.classifier.target,
      model: firstMeta?.model ?? "unknown",
      promptVersion: firstMeta?.promptVersion ?? "unknown",
      promptHash: options.promptHash,
      summary: summarize(results),
      results,
    };

    await this.runs.append(run);
    const history = await this.runs.list();
    const reportPaths = await Promise.all(this.reports.map((r) => r.write(history)));
    return { run, reportPaths };
  }

  private async runCase(testCase: TestCase): Promise<CaseResult> {
    const start = this.clock.ms();
    try {
      const { output, meta } = await this.classifier.classify(testCase.input);
      const checks = gradeCase(testCase, output);
      return {
        caseId: testCase.id,
        tags: testCase.tags,
        passed: checks.every((c) => c.passed),
        checks,
        output,
        meta,
        latencyMs: Math.round(this.clock.ms() - start),
      };
    } catch (error) {
      return {
        caseId: testCase.id,
        tags: testCase.tags,
        passed: false,
        checks: [],
        latencyMs: Math.round(this.clock.ms() - start),
        error: (error as Error).message,
      };
    }
  }
}

/** Runs `fn` over items with at most `limit` in flight, preserving input order. */
export async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return results;
}
