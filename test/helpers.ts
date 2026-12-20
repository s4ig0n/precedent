import type { StoredDecision } from '../src/storage/decision-store';

export function storedDecision(overrides: Partial<StoredDecision> = {}): StoredDecision {
  return {
    id: 'a'.repeat(64),
    statement: 'Do not add Redis to checkout',
    rationale: 'No capacity for another stateful service',
    owner: 'account-1',
    date: '2026-10-03',
    scopeTags: ['checkout', 'redis'],
    status: 'active',
    sourceUrl: 'https://example.atlassian.net/wiki/spaces/ENG/pages/1',
    sourceTitle: 'ADR-2: No Redis in checkout',
    sourceType: 'confluence_page',
    documentKey: 'confluence:page:1',
    sourceKey: 'confluence:page:1',
    anchorHash: 'b'.repeat(64),
    ...overrides,
  };
}
