import { runCli } from "../adapters/inbound/cli.js";
import { JsonDatasetSource, JsonlRunRepository } from "../adapters/outbound/file-storage.js";
import { GraphqlTicketClassifier } from "../adapters/outbound/graphql-ticket-classifier.js";
import { HtmlReportWriter } from "../adapters/outbound/html-report.js";
import { MarkdownReportWriter } from "../adapters/outbound/markdown-report.js";
import { RunEvalUseCase } from "../core/application/run-eval.js";

// Composition root
const classifier = new GraphqlTicketClassifier(process.env.TARGET_URL ?? "http://localhost:4000/");
const runs = new JsonlRunRepository("results/runs.jsonl");
const reports = [new MarkdownReportWriter("results/report.md"), new HtmlReportWriter("results/report.html")];
const clock = { now: () => new Date(), ms: () => performance.now() };

runCli(process.argv.slice(2), {
  runEval: new RunEvalUseCase(classifier, new JsonDatasetSource(), runs, reports, clock),
  runs,
  reports,
  isTargetHealthy: () => classifier.isHealthy(),
})
  .then((code) => process.exit(code))
  .catch((error: Error) => {
    console.error(`error: ${error.message}`);
    process.exit(1);
  });
