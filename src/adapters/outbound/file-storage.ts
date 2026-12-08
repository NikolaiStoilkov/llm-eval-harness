import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { DatasetSchema, type Dataset } from "../../core/domain/test-case.js";
import type { EvalRun } from "../../core/domain/run.js";
import type { DatasetSource, RunRepository } from "../../core/ports/outbound.js";

export class JsonDatasetSource implements DatasetSource {
  async load(path: string): Promise<Dataset> {
    const parsed = DatasetSchema.safeParse(JSON.parse(await readFile(path, "utf8")));
    if (!parsed.success) {
      throw new Error(`Invalid dataset ${path}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    }
    return parsed.data;
  }
}

/** Append-only JSON Lines log: one run per line, easy to diff and to commit. */
export class JsonlRunRepository implements RunRepository {
  constructor(private readonly path: string) {}

  async append(run: EvalRun) {
    await mkdir(dirname(this.path), { recursive: true });
    await appendFile(this.path, JSON.stringify(run) + "\n");
  }

  async list(): Promise<EvalRun[]> {
    try {
      const text = await readFile(this.path, "utf8");
      return text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as EvalRun);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }
}
