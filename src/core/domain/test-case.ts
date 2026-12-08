import { z } from "zod";

export const CATEGORIES = ["BILLING", "BUG", "ACCOUNT_ACCESS", "FEATURE_REQUEST", "HOW_TO", "OTHER"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const SENTIMENTS = ["NEGATIVE", "NEUTRAL", "POSITIVE"] as const;

/** One labelled example. Priority/sentiment accept a set because reasonable graders disagree. */
export const TestCaseSchema = z.object({
  id: z.string().min(1),
  input: z.string().min(1),
  expected: z.object({
    category: z.enum(CATEGORIES),
    priority: z.array(z.enum(PRIORITIES)).min(1),
    sentiment: z.array(z.enum(SENTIMENTS)).min(1).optional(),
  }),
  tags: z.array(z.string()).default([]),
});

export const DatasetSchema = z.object({
  name: z.string(),
  description: z.string(),
  cases: z.array(TestCaseSchema).min(1),
}).superRefine((d, ctx) => {
  const seen = new Set<string>();
  for (const c of d.cases) {
    if (seen.has(c.id)) ctx.addIssue({ code: "custom", message: `duplicate case id ${c.id}` });
    seen.add(c.id);
  }
});

export type TestCase = z.infer<typeof TestCaseSchema>;
export type Dataset = z.infer<typeof DatasetSchema>;
