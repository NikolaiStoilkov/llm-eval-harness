# LLM Eval Harness

> "How do you know a prompt is good?" — you run it against labelled cases on every change and
> track the numbers.

A small, dependency-light eval harness for the `classifyTicket` field of
[`graphql-ai-resolver`](https://github.com/NikolaiStoilkov/graphql-ai-resolver).
It runs **30 labelled test cases**, grades each one deterministically and logs
**pass rate, latency and token cost** per prompt version to a Markdown table and an HTML chart.

## What it measures

| Metric | How |
| --- | --- |
| Pass rate | a case passes when category matches **and** priority (and sentiment, if labelled) is in the accepted set |
| Category / priority accuracy | per-check accuracy, to see *what* a prompt change affected |
| Latency | harness-measured wall clock, p50 / p95 / mean |
| Tokens & cost | from the API's `meta.usage` and `meta.costUsd` |
| Per-tag pass rate | e.g. `angry`, `ambiguous`, `prompt-injection`, `multilingual` |
| Confusion matrix | expected vs predicted category |
| Regressions / fixes | case-level diff against the previous run |

Each run records `promptVersion` (returned by the API) and, with `--prompt-file`, the sha256 of the
prompt source — so an edited prompt without a version bump is still distinguishable.

## Dataset

[`datasets/ticket-classification.json`](datasets/ticket-classification.json): 30 support tickets covering
every category and priority, angry and positive tone, ambiguous billing/how-to/access cases, spam,
a prompt-injection attempt and a Spanish ticket. Priority and sentiment accept a *set* of labels where
reasonable people would disagree; category is strict.

## Usage

Start the system under test (in `graphql-ai-resolver`):

```bash
npm run dev                     # Claude
LLM_PROVIDER=fake npm run dev   # offline keyword baseline
```

Then here:

```bash
npm install
npm run eval                                   # one run → results/report.md + results/report.html
npm run eval -- --filter adversarial           # subset by id or tag
npm run eval -- --min-pass-rate 0.9            # exit 1 if below (CI gate)
npm run eval:watch -- --prompt-file ../graphql-ai-resolver/src/core/application/prompts/classify-ticket.ts
```

`eval:watch` re-runs the whole suite every time you save the prompt file (the resolver's `tsx watch`
restarts the server; the harness waits for its `health` query before running).

`results/` contains a baseline run against the offline keyword model (40% pass rate) — the floor a real
prompt has to beat.

## Offline run (no API credits needed)

```bash
# terminal 1 — in graphql-ai-resolver
npm run dev:offline
# terminal 2 — here
npm run eval
```

This evaluates the keyword baseline (~40% pass rate). Start `graphql-ai-resolver` with `npm run dev`
instead to evaluate the real Claude prompt.

## Architecture (hexagonal)

```
src/
├── core/
│   ├── domain/        test-case schema (Zod), grading, summary metrics, run model
│   ├── ports/         TicketClassifier, DatasetSource, RunRepository, ReportWriter, Clock
│   └── application/   RunEvalUseCase (bounded concurrency), compareRuns
├── adapters/
│   ├── inbound/cli.ts      run / watch / report
│   └── outbound/           GraphQL client, JSON dataset, JSONL run log, Markdown + HTML (Chart.js) reports
└── main/cli.ts        composition root
```

Swapping the system under test (e.g. calling a prompt directly via the SDK, or another API) means
writing one `TicketClassifier` adapter; nothing else changes.

## Tests

```bash
npm test          # grading, summary, concurrency, run comparison, adapters
npm run typecheck
```
