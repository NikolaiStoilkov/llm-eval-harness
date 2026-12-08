import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { compareRuns } from "../../core/application/compare-runs.js";
import type { EvalRun } from "../../core/domain/run.js";
import type { ReportWriter } from "../../core/ports/outbound.js";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const usd = (n: number) => `$${n.toFixed(4)}`;

export class MarkdownReportWriter implements ReportWriter {
  constructor(private readonly path: string) {}

  async write(runs: EvalRun[]): Promise<string> {
    const lines: string[] = ["# Eval history", "", `_${runs.length} run(s). Newest first._`, ""];
    lines.push(
      "| Run | Prompt | Model | Pass rate | Category acc. | Priority acc. | Errors | p50 latency | p95 latency | Tokens in/out | Cost |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    for (const r of [...runs].reverse()) {
      const s = r.summary;
      lines.push(
        `| ${r.startedAt.slice(0, 16).replace("T", " ")} | \`${r.promptVersion}\`${r.promptHash ? ` (${r.promptHash.slice(0, 7)})` : ""} | ${r.model} | **${pct(s.passRate)}** (${s.passed}/${s.total}) | ${pct(s.categoryAccuracy)} | ${pct(s.priorityAccuracy)} | ${s.errors} | ${s.latency.p50} ms | ${s.latency.p95} ms | ${s.tokens.input}/${s.tokens.output} | ${usd(s.costUsd)} |`,
      );
    }

    const latest = runs.at(-1);
    if (latest) {
      lines.push("", `## Latest run — ${latest.promptVersion} on ${latest.model}`, "");
      const prev = runs.at(-2);
      if (prev) {
        const c = compareRuns(prev, latest);
        lines.push(
          `Compared with the previous run: pass rate ${c.passRateDelta >= 0 ? "+" : ""}${pct(c.passRateDelta)}, ` +
            `p50 ${c.p50Delta >= 0 ? "+" : ""}${c.p50Delta} ms, cost ${c.costDelta >= 0 ? "+" : ""}${usd(c.costDelta)}.`,
          "",
          `- Regressions: ${c.regressions.length ? c.regressions.map((id) => `\`${id}\``).join(", ") : "none"}`,
          `- Fixes: ${c.fixes.length ? c.fixes.map((id) => `\`${id}\``).join(", ") : "none"}`,
          "",
        );
      }
      lines.push("### Pass rate by tag", "", "| Tag | Passed |", "| --- | --- |");
      for (const [tag, t] of Object.entries(latest.summary.byTag).sort()) lines.push(`| ${tag} | ${t.passed}/${t.total} |`);

      const failures = latest.results.filter((r) => !r.passed);
      lines.push("", "### Failures", "");
      if (failures.length === 0) lines.push("None 🎉");
      else {
        lines.push("| Case | Failed checks |", "| --- | --- |");
        for (const f of failures) {
          const why = f.error ?? f.checks.filter((c) => !c.passed).map((c) => `${c.name}: expected ${c.expected}, got ${c.actual}`).join("; ");
          lines.push(`| \`${f.caseId}\` | ${why.replace(/\|/g, "\\|")} |`);
        }
      }
    }

    await mkdir(dirname(this.path), { recursive: true });
    await writeFile(this.path, lines.join("\n") + "\n");
    return this.path;
  }
}
