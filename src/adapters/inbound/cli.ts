import { createHash } from "node:crypto";
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import type { RunEvalUseCase } from "../../core/application/run-eval.js";
import type { EvalRun } from "../../core/domain/run.js";
import type { ReportWriter, RunRepository } from "../../core/ports/outbound.js";

export interface CliDeps {
  runEval: RunEvalUseCase;
  runs: RunRepository;
  reports: ReportWriter[];
  isTargetHealthy: () => Promise<boolean>;
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function printRun(run: EvalRun) {
  const s = run.summary;
  console.log(`\n${run.promptVersion} on ${run.model}`);
  console.log(
    `  pass rate   ${pct(s.passRate)} (${s.passed}/${s.total})   category ${pct(s.categoryAccuracy)}   priority ${pct(s.priorityAccuracy)}   errors ${s.errors}`,
  );
  console.log(`  latency     p50 ${s.latency.p50} ms   p95 ${s.latency.p95} ms`);
  console.log(`  tokens      ${s.tokens.input} in / ${s.tokens.output} out   cost $${s.costUsd.toFixed(4)}`);
  const failed = run.results.filter((r) => !r.passed);
  if (failed.length) {
    console.log("  failures:");
    for (const f of failed) {
      const why = f.error ?? f.checks.filter((c) => !c.passed).map((c) => `${c.name} ${c.actual} ≠ ${c.expected}`).join(", ");
      console.log(`    ✗ ${f.caseId}: ${why}`);
    }
  }
}

async function hashFile(path?: string) {
  if (!path) return undefined;
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

async function waitForTarget(isHealthy: () => Promise<boolean>, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isHealthy()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Target did not become healthy in time.");
}

/** Driving adapter: `run`, `watch` and `report` commands. */
export async function runCli(argv: string[], deps: CliDeps): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      dataset: { type: "string", default: "datasets/ticket-classification.json" },
      concurrency: { type: "string", default: process.env.CONCURRENCY ?? "4" },
      filter: { type: "string" },
      "prompt-file": { type: "string" },
      "min-pass-rate": { type: "string" },
    },
  });
  const command = positionals[0] ?? "run";

  const once = async () => {
    if (!(await deps.isTargetHealthy())) throw new Error("Target is not reachable. Start graphql-ai-resolver first.");
    const { run, reportPaths } = await deps.runEval.execute({
      datasetPath: values.dataset!,
      concurrency: Number(values.concurrency),
      filter: values.filter,
      promptHash: await hashFile(values["prompt-file"]),
      onCaseDone: (r, done, total) => process.stdout.write(`\r  ${done}/${total} ${r.passed ? "✓" : "✗"} ${r.caseId.padEnd(24)}`),
    });
    printRun(run);
    console.log(`\n  reports: ${reportPaths.join(", ")}`);
    return run;
  };

  if (command === "run") {
    const run = await once();
    const min = values["min-pass-rate"] ? Number(values["min-pass-rate"]) : undefined;
    if (min !== undefined && run.summary.passRate < min) {
      console.error(`\nPass rate ${pct(run.summary.passRate)} is below the required ${pct(min)}.`);
      return 1;
    }
    return 0;
  }

  if (command === "report") {
    const history = await deps.runs.list();
    for (const r of deps.reports) console.log(`wrote ${await r.write(history)}`);
    return 0;
  }

  if (command === "watch") {
    const file = values["prompt-file"];
    if (!file) throw new Error("watch needs --prompt-file <path to the prompt source>");
    console.log(`Watching ${file}: every change re-runs the eval.`);
    let lastHash = await hashFile(file);
    let running = false;
    let timer: NodeJS.Timeout | undefined;
    await once();
    watch(file, () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const hash = await hashFile(file);
        if (hash === lastHash || running) return;
        lastHash = hash;
        running = true;
        console.log(`\nPrompt changed (${hash!.slice(0, 7)}), waiting for the target to reload…`);
        try {
          await new Promise((r) => setTimeout(r, 1500)); // give `tsx watch` time to restart the server
          await waitForTarget(deps.isTargetHealthy);
          await once();
        } catch (error) {
          console.error((error as Error).message);
        } finally {
          running = false;
        }
      }, 300);
    });
    return new Promise<number>(() => {}); // run until Ctrl+C
  }

  throw new Error(`Unknown command "${command}". Use run, watch or report.`);
}
