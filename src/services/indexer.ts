import type { CaptureResult } from '../extractor/capture';

export interface IndexSource {
  kind: 'confluence' | 'jira';
  id: string;
}

export interface IndexDependencies {
  findSources: () => Promise<IndexSource[]>;
  capture: (source: IndexSource) => Promise<CaptureResult & { title: string }>;
  now?: () => number;
}

export interface IndexSummary {
  /** One sentence that sums up the run. */
  summary: string;
  sources: { title: string; decisions: number; unchanged: boolean }[];
  failed: number;
  /** Sources not reached in this run. Running again continues with them. */
  remaining: number;
}

const CONCURRENCY = 3;
/** Stop starting new work after this, to finish inside the function time limit. */
const TIME_BUDGET_MS = 35_000;

/** Captures every labelled page and issue. Unchanged sources are skipped cheaply. */
export async function indexSources({
  findSources,
  capture,
  now = Date.now,
}: IndexDependencies): Promise<IndexSummary> {
  const started = now();
  const queue = await findSources();
  const total = queue.length;
  const sources: IndexSummary['sources'] = [];
  let failed = 0;

  const worker = async () => {
    for (let source = queue.shift(); source; source = queue.shift()) {
      try {
        const result = await capture(source);
        sources.push({
          title: result.title,
          decisions: result.decisions.length,
          unchanged: result.unchanged,
        });
      } catch (error) {
        failed++;
        console.error(`Indexing ${source.kind} ${source.id} failed`, error);
      }
      if (now() - started > TIME_BUDGET_MS) return;
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const decisions = sources.reduce((sum, { decisions: count }) => sum + count, 0);
  const parts = [
    `Read ${sources.length} of ${total} labelled sources and found ${decisions} decisions.`,
  ];
  if (failed) parts.push(`${failed} could not be read.`);
  if (queue.length) parts.push(`Run it again to continue with the other ${queue.length}.`);
  if (total === 0) parts.splice(0, 1, 'No pages or issues are labelled "decision" or "adr" yet.');
  return { summary: parts.join(' '), sources, failed, remaining: queue.length };
}
