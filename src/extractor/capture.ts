import type { DecisionStore, StoredDecision } from '../storage/decision-store';
import type { CandidateFinder } from './candidates';
import type { SourceDocument } from './document';
import { extractDecisions } from './extract';
import { anchorHash, documentHash } from './ids';

export interface CaptureDependencies {
  store: Pick<
    DecisionStore,
    | 'query'
    | 'upsert'
    | 'markSuperseded'
    | 'remove'
    | 'listByDocument'
    | 'getDocumentHash'
    | 'setDocumentHash'
  >;
  findCandidates: CandidateFinder;
  /** Keeps only the decisions whose source the current user can open. */
  filterVisible: (decisions: StoredDecision[]) => Promise<StoredDecision[]>;
}

export interface CaptureResult {
  decisions: StoredDecision[];
  /** True if the document had not changed, so nothing was extracted. */
  unchanged: boolean;
  warnings: string[];
}

/** How many recent decisions from other documents a new one can be linked to. */
const MAX_KNOWN_DECISIONS = 30;

/** Extracts a document's decisions and saves them. Safe to repeat: IDs are stable. */
export async function captureDocument(
  document: SourceDocument,
  { store, findCandidates, filterVisible }: CaptureDependencies,
): Promise<CaptureResult> {
  const readable = new Set(document.sourceKeys);
  const hash = documentHash(document);
  const stored = (await store.listByDocument(document.key)).filter(({ sourceKey }) =>
    readable.has(sourceKey),
  );
  if ((await store.getDocumentHash(document.key)) === hash) {
    return { decisions: stored, unchanged: true, warnings: [] };
  }

  // The model sees these, so a page must not be able to draw out decisions its reader cannot open.
  const active = await store.query({ status: 'active', limit: MAX_KNOWN_DECISIONS });
  const known = await filterVisible(active.filter((item) => item.documentKey !== document.key));

  const result = await extractDecisions(document, known, findCandidates);
  for (const decision of result.decisions) await store.upsert(decision);
  for (const id of result.supersededIds) await store.markSuperseded(id);

  // Forget decisions whose passage was edited away. Sources this user could not read are left
  // alone, because a missing comment may only mean that it is restricted.
  const anchors = new Set(
    document.blocks.map((block) => `${block.sourceKey} ${anchorHash(block.text)}`),
  );
  for (const old of stored) {
    if (!anchors.has(`${old.sourceKey} ${old.anchorHash}`)) await store.remove(old.id);
  }

  if (result.complete) await store.setDocumentHash(document.key, hash);

  const saved = await store.listByDocument(document.key);
  return {
    decisions: saved.filter(({ sourceKey }) => readable.has(sourceKey)),
    unchanged: false,
    warnings: result.warnings,
  };
}
