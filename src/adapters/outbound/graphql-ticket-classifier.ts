import { z } from "zod";
import type { TicketClassifier } from "../../core/ports/outbound.js";

const QUERY = /* GraphQL */ `
  query Eval($text: String!) {
    classifyTicket(text: $text) {
      category
      priority
      sentiment
      confidence
      meta {
        model
        promptVersion
        latencyMs
        costUsd
        usage { inputTokens outputTokens }
      }
    }
  }
`;

const ResponseSchema = z.object({
  data: z
    .object({
      classifyTicket: z.object({
        category: z.string(),
        priority: z.string(),
        sentiment: z.string(),
        confidence: z.number(),
        meta: z.object({
          model: z.string(),
          promptVersion: z.string(),
          latencyMs: z.number(),
          costUsd: z.number().nullable(),
          usage: z.object({ inputTokens: z.number(), outputTokens: z.number() }),
        }),
      }),
    })
    .nullable()
    .optional(),
  errors: z.array(z.object({ message: z.string(), extensions: z.record(z.string(), z.unknown()).optional() })).optional(),
});

/** Driven adapter: calls graphql-ai-resolver's classifyTicket over HTTP. */
export class GraphqlTicketClassifier implements TicketClassifier {
  constructor(
    readonly target: string,
    private readonly timeoutMs = 120_000,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async classify(text: string) {
    const res = await this.fetchImpl(this.target, {
      method: "POST",
      headers: { "content-type": "application/json", "apollo-require-preflight": "true" },
      body: JSON.stringify({ query: QUERY, variables: { text } }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const json = ResponseSchema.parse(await res.json());
    if (json.errors?.length) {
      const e = json.errors[0]!;
      throw new Error(`${e.extensions?.code ?? "GRAPHQL_ERROR"}: ${e.message}`);
    }
    const r = json.data?.classifyTicket;
    if (!r) throw new Error(`Empty response (HTTP ${res.status})`);
    return {
      output: { category: r.category, priority: r.priority, sentiment: r.sentiment, confidence: r.confidence },
      meta: {
        model: r.meta.model,
        promptVersion: r.meta.promptVersion,
        latencyMs: r.meta.latencyMs,
        inputTokens: r.meta.usage.inputTokens,
        outputTokens: r.meta.usage.outputTokens,
        costUsd: r.meta.costUsd,
      },
    };
  }

  /** True when the server answers the cheap `health` query (used by watch mode after a restart). */
  async isHealthy(): Promise<boolean> {
    try {
      const res = await this.fetchImpl(this.target, {
        method: "POST",
        headers: { "content-type": "application/json", "apollo-require-preflight": "true" },
        body: JSON.stringify({ query: "{ health }" }),
        signal: AbortSignal.timeout(2000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
