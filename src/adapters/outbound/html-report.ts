import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { EvalRun } from "../../core/domain/run.js";
import type { ReportWriter } from "../../core/ports/outbound.js";

/** Self-contained HTML dashboard with Chart.js: pass rate, latency and cost per run. */
export class HtmlReportWriter implements ReportWriter {
  constructor(private readonly path: string) {}

  async write(runs: EvalRun[]): Promise<string> {
    const points = runs.map((r) => ({
      label: `${r.promptVersion} · ${r.startedAt.slice(5, 16).replace("T", " ")}`,
      model: r.model,
      passRate: +(r.summary.passRate * 100).toFixed(1),
      categoryAccuracy: +(r.summary.categoryAccuracy * 100).toFixed(1),
      p50: r.summary.latency.p50,
      p95: r.summary.latency.p95,
      cost: r.summary.costUsd,
      tokens: r.summary.tokens.input + r.summary.tokens.output,
    }));
    const latest = runs.at(-1);
    const confusion = latest?.summary.confusion ?? {};
    const cats = [...new Set([...Object.keys(confusion), ...Object.values(confusion).flatMap((r) => Object.keys(r))])].sort();
    const matrix = cats
      .map((e) => `<tr><th>${e}</th>${cats.map((a) => {
        const n = confusion[e]?.[a] ?? 0;
        return `<td class="${n ? (a === e ? "hit" : "miss") : ""}">${n || ""}</td>`;
      }).join("")}</tr>`)
      .join("");

    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Eval Report</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<style>
  :root{--bg:#fafafa;--fg:#18181b;--muted:#71717a;--card:#fff;--line:#e4e4e7}
  @media (prefers-color-scheme:dark){:root{--bg:#0b0b0d;--fg:#f4f4f5;--muted:#a1a1aa;--card:#18181b;--line:#27272a}}
  body{margin:0;padding:24px;font-family:system-ui,sans-serif;background:var(--bg);color:var(--fg)}
  h1{margin:0 0 4px} p{color:var(--muted);margin:0 0 20px}
  .grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(360px,1fr))}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
  table{border-collapse:collapse;font-size:13px} th,td{border:1px solid var(--line);padding:4px 8px;text-align:center}
  td.hit{background:#16a34a33} td.miss{background:#dc262633}
</style></head><body>
<h1>Eval report</h1>
<p>${runs.length} run(s)${latest ? ` · latest: ${latest.promptVersion} on ${latest.model}, ${latest.summary.passed}/${latest.summary.total} passed` : ""}</p>
<div class="grid">
  <div class="card"><canvas id="quality"></canvas></div>
  <div class="card"><canvas id="latency"></canvas></div>
  <div class="card"><canvas id="cost"></canvas></div>
  <div class="card"><h3>Category confusion (latest run)</h3><p>rows = expected, columns = predicted</p>
    <table><tr><th></th>${cats.map((c) => `<th>${c}</th>`).join("")}</tr>${matrix}</table></div>
</div>
<script>
const d = ${JSON.stringify(points)};
const labels = d.map(p => p.label);
const opts = (title, y) => ({ responsive: true, plugins: { title: { display: true, text: title } }, scales: { y: { beginAtZero: true, title: { display: true, text: y } } } });
new Chart(quality, { type: "line", data: { labels, datasets: [
  { label: "Pass rate %", data: d.map(p => p.passRate), tension: .2 },
  { label: "Category accuracy %", data: d.map(p => p.categoryAccuracy), tension: .2 } ] }, options: { ...opts("Quality", "%"), scales: { y: { min: 0, max: 100 } } } });
new Chart(latency, { type: "bar", data: { labels, datasets: [
  { label: "p50 ms", data: d.map(p => p.p50) }, { label: "p95 ms", data: d.map(p => p.p95) } ] }, options: opts("Latency", "ms") });
new Chart(cost, { type: "bar", data: { labels, datasets: [{ label: "Cost per run (USD)", data: d.map(p => p.cost) }] }, options: opts("Cost", "USD") });
</script></body></html>`;

    await mkdir(dirname(this.path), { recursive: true });
    await writeFile(this.path, html);
    return this.path;
  }
}
