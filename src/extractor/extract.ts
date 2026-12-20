import type { StoredDecision } from '../storage/decision-store';
import type { Candidate, CandidateFinder } from './candidates';
import type { SourceBlock, SourceDocument } from './document';
import { anchorHash, decisionId } from './ids';

export interface ExtractionResult {
  decisions: StoredDecision[];
  /** IDs of decisions from other documents that these ones replace. */
  supersededIds: string[];
  /** False if a model call failed, so the document should be tried again. */
  complete: boolean;
  warnings: string[];
}

const MAX_CHUNK_CHARS = 40_000;
const MAX_CHUNKS = 5;
const MAX_STATEMENT_CHARS = 1_000;
const MAX_RATIONALE_CHARS = 2_000;
const MAX_TAGS = 8;
const MAX_TAG_CHARS = 40;

/**
 * Finds the decisions in a document. Items the author marked as decisions are always kept, even if
 * the model misses them or is unavailable.
 */
export async function extractDecisions(
  document: SourceDocument,
  known: StoredDecision[],
  findCandidates: CandidateFinder,
): Promise<ExtractionResult> {
  const warnings: string[] = [];
  const knownByRef = new Map(known.map((decision, index) => [`K${index + 1}`, decision]));
  const knownForModel = [...knownByRef].map(([ref, { statement, date }]) => ({
    ref,
    statement,
    date,
  }));

  const chunks = chunkBlocks(document.blocks);
  if (chunks.length > MAX_CHUNKS) {
    warnings.push(
      'The source is too long to analyse in full. Beyond the first part, only items marked as decisions were read.',
    );
  }
  const results = await Promise.allSettled(
    chunks
      .slice(0, MAX_CHUNKS)
      .map((blocks) => findCandidates({ title: document.title, blocks, known: knownForModel })),
  );
  const failures = results.filter((result) => result.status === 'rejected');
  if (failures.length > 0) {
    for (const { reason } of failures) console.error('Extraction call failed', reason);
    warnings.push(
      'Some of the source could not be analysed, so only items marked as decisions were read there. Try again later.',
    );
  }
  const candidates = results.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : [],
  );

  const blocksByRef = new Map(document.blocks.map((block) => [block.ref, block]));
  const byId = new Map<string, StoredDecision>();
  const byBlockRef = new Map<string, StoredDecision>();
  const countByBlock = new Map<string, number>();
  const links: { decision: StoredDecision; block: SourceBlock; target: string }[] = [];

  const add = (candidate: Candidate, block: SourceBlock): void => {
    const ordinal = countByBlock.get(block.ref) ?? 0;
    countByBlock.set(block.ref, ordinal + 1);
    const decision = toDecision(candidate, block, document.key, ordinal);
    // The same passage repeated within one source is a single decision.
    const existing = byId.get(decision.id);
    if (!existing) byId.set(decision.id, decision);
    if (ordinal === 0) byBlockRef.set(block.ref, existing ?? decision);
    if (!existing && candidate.supersedes) {
      links.push({ decision, block, target: candidate.supersedes });
    }
  };

  for (const candidate of candidates) {
    const block = blocksByRef.get(candidate.block);
    if (block) add(candidate, block);
    else warnings.push('A suggested decision was dropped because it did not match the source.');
  }
  for (const block of document.blocks) {
    if (block.isDecision && !countByBlock.has(block.ref)) add(explicitCandidate(block), block);
  }

  const supersededIds = new Set<string>();
  for (const { decision, block, target } of links) {
    const local = byBlockRef.get(target);
    const external = knownByRef.get(target);
    if (local && local.id !== decision.id) {
      decision.supersedes = local.id;
      local.status = 'superseded';
    } else if (external && block.updated >= external.date) {
      // A source last edited before the other decision was made cannot have replaced it.
      decision.supersedes = external.id;
      supersededIds.add(external.id);
    }
  }

  return {
    decisions: [...byId.values()],
    supersededIds: [...supersededIds],
    complete: failures.length === 0,
    warnings: [...new Set(warnings)],
  };
}

function toDecision(
  candidate: Candidate,
  block: SourceBlock,
  documentKey: string,
  ordinal: number,
): StoredDecision {
  const anchor = anchorHash(block.text);
  const ownerName = candidate.ownerName?.replace(/^@/, '');
  return {
    id: decisionId(block.sourceKey, anchor, ordinal),
    statement: candidate.statement.slice(0, MAX_STATEMENT_CHARS),
    rationale: candidate.rationale.slice(0, MAX_RATIONALE_CHARS),
    owner: (ownerName && block.mentions[ownerName]) || block.author,
    date: isPlausibleDate(candidate.date, block.updated) ? candidate.date : block.created,
    scopeTags: normaliseTags(candidate.scopeTags),
    status: candidate.status,
    sourceUrl: block.sourceUrl,
    sourceTitle: block.sourceTitle,
    sourceType: block.sourceType,
    documentKey,
    sourceKey: block.sourceKey,
    anchorHash: anchor,
  };
}

function explicitCandidate(block: SourceBlock): Candidate {
  return {
    block: block.ref,
    statement: block.text.replaceAll('~~', ''),
    rationale: '',
    scopeTags: [],
    status: /^~~[^~]*~~$/.test(block.text) ? 'superseded' : 'active',
  };
}

function chunkBlocks(blocks: SourceBlock[]): SourceBlock[][] {
  const chunks: SourceBlock[][] = [];
  let size = Infinity;
  for (const block of blocks) {
    if (size + block.text.length > MAX_CHUNK_CHARS) {
      chunks.push([]);
      size = 0;
    }
    chunks.at(-1)?.push(block);
    size += block.text.length;
  }
  return chunks;
}

/** A real date, no later than the last edit of the source. */
function isPlausibleDate(date: string | undefined, latest: string): date is string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > latest) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

export function normaliseTags(tags: string[]): string[] {
  const normalised = tags.map((tag) =>
    tag
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, MAX_TAG_CHARS)
      .replace(/^-|-$/g, ''),
  );
  return [...new Set(normalised.filter(Boolean))].slice(0, MAX_TAGS).sort();
}
