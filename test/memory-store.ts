import type { CaptureDependencies } from '../src/extractor/capture';
import type { DecisionQuery, StoredDecision } from '../src/storage/decision-store';

/** In-memory stand-in for DecisionStore, with the same upsert rules. */
export class MemoryStore {
  readonly decisions = new Map<string, StoredDecision>();
  readonly hashes = new Map<string, string>();

  query({ status, limit = 25 }: DecisionQuery = {}): Promise<StoredDecision[]> {
    const matches = [...this.decisions.values()].filter((d) => !status || d.status === status);
    return Promise.resolve(matches.slice(0, limit));
  }

  upsert(decision: StoredDecision): Promise<void> {
    const old = this.decisions.get(decision.id);
    const supersedes = decision.supersedes ?? old?.supersedes;
    this.decisions.set(decision.id, {
      ...decision,
      status: old?.status === 'superseded' ? 'superseded' : decision.status,
      ...(supersedes ? { supersedes } : {}),
    });
    return Promise.resolve();
  }

  markSuperseded(id: string): Promise<void> {
    const decision = this.decisions.get(id);
    if (decision) this.decisions.set(id, { ...decision, status: 'superseded' });
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.decisions.delete(id);
    return Promise.resolve();
  }

  listByDocument(documentKey: string): Promise<StoredDecision[]> {
    return Promise.resolve(
      [...this.decisions.values()].filter((decision) => decision.documentKey === documentKey),
    );
  }

  getDocumentHash(documentKey: string): Promise<string | undefined> {
    return Promise.resolve(this.hashes.get(documentKey));
  }

  setDocumentHash(documentKey: string, hash: string): Promise<void> {
    this.hashes.set(documentKey, hash);
    return Promise.resolve();
  }
}

// Fails to compile if the stand-in drifts from what capture needs.
new MemoryStore() satisfies CaptureDependencies['store'];
