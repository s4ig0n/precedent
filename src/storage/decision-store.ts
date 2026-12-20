import {
  isDecisionStatus,
  isSourceType,
  type Decision,
  type DecisionStatus,
} from '../types/decision';
import { forgeSqlExecutor, type SqlExecutor, type SqlParam } from './executor';

/** A decision plus where it came from. The extra fields are internal to storage and extraction. */
export interface StoredDecision extends Decision {
  /** The page or issue it was read from, such as "confluence:page:123". */
  documentKey: string;
  /** The exact page or comment, used to check that a user may see it. */
  sourceKey: string;
  /** Hash of the passage it was read from. */
  anchorHash: string;
}

export interface DecisionQuery {
  /** Words that must all appear in the statement, rationale or tags. */
  text?: string;
  /** Matches decisions carrying any of these tags. */
  scopeTags?: string[];
  status?: DecisionStatus;
  documentKey?: string;
  /** Number of results, from 1 to 100. Defaults to 25. */
  limit?: number;
}

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const MAX_SEARCH_WORDS = 10;

const COLUMNS = [
  'id',
  'statement',
  'rationale',
  'owner',
  'decided_on',
  'scope_tags',
  'status',
  'source_url',
  'source_title',
  'source_type',
  'supersedes',
  'document_key',
  'source_key',
  'anchor_hash',
] as const;

type DecisionRow = Record<(typeof COLUMNS)[number], string | null>;

const INSERT = `INSERT INTO decisions (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`;

// Superseded is final: processing an older source again must not put its decision back in force. A
// link to the decision it replaced is kept too, because that one is no longer offered as a match.
const UPSERT_RULES: Partial<Record<(typeof COLUMNS)[number], string>> = {
  status: "IF(status = 'superseded', status, VALUES(status))",
  supersedes: 'COALESCE(VALUES(supersedes), supersedes)',
};
const UPSERT = `${INSERT} ON DUPLICATE KEY UPDATE ${COLUMNS.filter((column) => column !== 'id')
  .map((column) => `${column} = ${UPSERT_RULES[column] ?? `VALUES(${column})`}`)
  .join(', ')}`;

export class DecisionStore {
  constructor(private readonly db: SqlExecutor = forgeSqlExecutor) {}

  /** Adds a new decision. Rejects if the ID already exists. */
  async insert(decision: StoredDecision): Promise<void> {
    await this.db.run(INSERT, toParams(decision));
  }

  /** Adds a decision, or updates the one with the same ID. */
  async upsert(decision: StoredDecision): Promise<void> {
    await this.db.run(UPSERT, toParams(decision));
  }

  async get(id: string): Promise<StoredDecision | undefined> {
    const rows = await this.db.query<DecisionRow>(
      `SELECT ${COLUMNS.join(', ')} FROM decisions WHERE id = ?`,
      [id],
    );
    return rows[0] && fromRow(rows[0]);
  }

  /** Returns matching decisions, newest first. Does not check permissions: see filterVisible. */
  async query(query: DecisionQuery = {}): Promise<StoredDecision[]> {
    const conditions: string[] = [];
    const params: SqlParam[] = [];

    if (query.status) {
      conditions.push('status = ?');
      params.push(query.status);
    }
    if (query.documentKey) {
      conditions.push('document_key = ?');
      params.push(query.documentKey);
    }
    if (query.scopeTags?.length) {
      conditions.push(`(${query.scopeTags.map(() => 'scope_tags LIKE ?').join(' OR ')})`);
      params.push(...query.scopeTags.map((tag) => `%"${escapeLike(tag.toLowerCase())}"%`));
    }
    const words = query.text?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
    for (const word of words.slice(0, MAX_SEARCH_WORDS)) {
      conditions.push(
        '(LOWER(statement) LIKE ? OR LOWER(rationale) LIKE ? OR LOWER(scope_tags) LIKE ?)',
      );
      const pattern = `%${escapeLike(word)}%`;
      params.push(pattern, pattern, pattern);
    }

    const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.db.query<DecisionRow>(
      `SELECT ${COLUMNS.join(', ')} FROM decisions${where} ORDER BY decided_on DESC, id LIMIT ${clampLimit(query.limit)}`,
      params,
    );
    return rows.map(fromRow);
  }

  async markSuperseded(id: string): Promise<void> {
    await this.db.run("UPDATE decisions SET status = 'superseded' WHERE id = ?", [id]);
  }

  async remove(id: string): Promise<void> {
    await this.db.run('DELETE FROM decisions WHERE id = ?', [id]);
  }

  /** Every decision read from one page or issue. */
  async listByDocument(documentKey: string): Promise<StoredDecision[]> {
    const rows = await this.db.query<DecisionRow>(
      `SELECT ${COLUMNS.join(', ')} FROM decisions WHERE document_key = ? ORDER BY id`,
      [documentKey],
    );
    return rows.map(fromRow);
  }

  /** Hash of the document when it was last fully processed. */
  async getDocumentHash(documentKey: string): Promise<string | undefined> {
    const rows = await this.db.query<{ content_hash: string }>(
      'SELECT content_hash FROM processed_documents WHERE document_key = ?',
      [documentKey],
    );
    return rows[0]?.content_hash;
  }

  async setDocumentHash(documentKey: string, contentHash: string): Promise<void> {
    await this.db.run(
      `INSERT INTO processed_documents (document_key, content_hash) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE content_hash = VALUES(content_hash)`,
      [documentKey, contentHash],
    );
  }
}

/** Drops the storage-only fields, leaving the shared contract. */
export function toPublicDecision(stored: StoredDecision): Decision {
  const decision: Partial<StoredDecision> = { ...stored };
  delete decision.documentKey;
  delete decision.sourceKey;
  delete decision.anchorHash;
  return decision as Decision;
}

function toParams(decision: StoredDecision): SqlParam[] {
  const row: Record<(typeof COLUMNS)[number], SqlParam> = {
    id: decision.id,
    statement: decision.statement,
    rationale: decision.rationale,
    owner: decision.owner,
    decided_on: decision.date,
    scope_tags: JSON.stringify(decision.scopeTags),
    status: decision.status,
    source_url: decision.sourceUrl,
    source_title: decision.sourceTitle.slice(0, 512),
    source_type: decision.sourceType,
    supersedes: decision.supersedes ?? null,
    document_key: decision.documentKey,
    source_key: decision.sourceKey,
    anchor_hash: decision.anchorHash,
  };
  return COLUMNS.map((column) => row[column]);
}

function fromRow(row: DecisionRow): StoredDecision {
  const { id, status, source_type: sourceType } = row;
  if (!id || !isDecisionStatus(status) || !isSourceType(sourceType)) {
    throw new Error(`Decision row ${id ?? '(no id)'} is malformed`);
  }
  return {
    id,
    statement: row.statement ?? '',
    rationale: row.rationale ?? '',
    owner: row.owner,
    date: (row.decided_on ?? '').slice(0, 10),
    scopeTags: JSON.parse(row.scope_tags ?? '[]') as string[],
    status,
    sourceUrl: row.source_url ?? '',
    sourceTitle: row.source_title ?? '',
    sourceType,
    ...(row.supersedes ? { supersedes: row.supersedes } : {}),
    documentKey: row.document_key ?? '',
    sourceKey: row.source_key ?? '',
    anchorHash: row.anchor_hash ?? '',
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function clampLimit(limit = DEFAULT_LIMIT): number {
  if (!Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT);
}
