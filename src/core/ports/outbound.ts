import type { CallMeta, Classification, EvalRun } from "../domain/run.js";
import type { Dataset } from "../domain/test-case.js";

/** The system under test: anything that classifies a ticket and reports call metadata. */
export interface TicketClassifier {
  readonly target: string;
  classify(text: string): Promise<{ output: Classification; meta: CallMeta }>;
}

export interface DatasetSource {
  load(path: string): Promise<Dataset>;
}

export interface RunRepository {
  append(run: EvalRun): Promise<void>;
  list(): Promise<EvalRun[]>;
}

/** Renders the run history (e.g. Markdown table, HTML chart) and returns where it was written. */
export interface ReportWriter {
  write(runs: EvalRun[]): Promise<string>;
}

export interface Clock {
  now(): Date;
  /** High-resolution milliseconds for latency measurement. */
  ms(): number;
}
