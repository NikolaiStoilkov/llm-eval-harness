export interface Classification {
  category: string;
  priority: string;
  sentiment: string;
  confidence: number;
}

export interface CallMeta {
  model: string;
  promptVersion: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
}

export interface CheckResult {
  name: "category" | "priority" | "sentiment";
  passed: boolean;
  expected: string;
  actual: string;
}

export interface CaseResult {
  caseId: string;
  tags: string[];
  passed: boolean;
  checks: CheckResult[];
  output?: Classification;
  meta?: CallMeta;
  /** Wall-clock latency measured by the harness (includes network). */
  latencyMs: number;
  error?: string;
}

export interface RunSummary {
  total: number;
  passed: number;
  passRate: number;
  categoryAccuracy: number;
  priorityAccuracy: number;
  errors: number;
  latency: { p50: number; p95: number; mean: number };
  tokens: { input: number; output: number };
  costUsd: number;
  byTag: Record<string, { total: number; passed: number }>;
  /** confusion[expected][actual] = count */
  confusion: Record<string, Record<string, number>>;
}

export interface EvalRun {
  id: string;
  startedAt: string;
  durationMs: number;
  dataset: string;
  target: string;
  model: string;
  promptVersion: string;
  /** sha256 of the prompt file, when --prompt-file is given: catches edits without a version bump. */
  promptHash?: string;
  summary: RunSummary;
  results: CaseResult[];
}
