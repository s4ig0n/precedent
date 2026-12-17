import type { Connection } from 'mysql2/promise';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureDocument, type CaptureDependencies } from '../src/extractor/capture';
import { DecisionStore } from '../src/storage/decision-store';
import { fixture, fixtures, modelFor, readFixture, type Fixture } from './fixtures';
import { storedDecision } from './helpers';
import { MemoryStore } from './memory-store';
import { databaseUrl, openDatabase } from './tidb';

type Store = CaptureDependencies['store'];

const everythingVisible: CaptureDependencies['filterVisible'] = (items) => Promise.resolve(items);

async function capture(store: Store, item: Fixture, overrides: Partial<CaptureDependencies> = {}) {
  return captureDocument(await readFixture(item), {
    store,
    findCandidates: modelFor(item),
    filterVisible: everythingVisible,
    ...overrides,
  });
}

/** Edits a fixture page's text in place. */
function editPage(item: Fixture, from: string, to: string): Fixture {
  return {
    ...item,
    page: JSON.parse(JSON.stringify(item.page).replace(from, to)) as { id: string },
  };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const stores = [
  { name: 'memory', enabled: true },
  { name: 'TiDB', enabled: Boolean(databaseUrl) },
];

describe.each(stores)('captureDocument with $name', ({ name, enabled }) => {
  describe.skipIf(!enabled)('store', () => {
    let store: Store;
    let connection: Connection | undefined;

    beforeAll(async () => {
      if (name !== 'TiDB') return;
      const database = await openDatabase('precedent_capture_test');
      connection = database.connection;
      store = new DecisionStore(database.db);
    }, 60_000);

    beforeEach(async () => {
      if (!connection) {
        store = new MemoryStore();
        return;
      }
      await connection.query('DELETE FROM decisions');
      await connection.query('DELETE FROM processed_documents');
    });

    afterAll(async () => {
      await connection?.end();
    });

    it.each(fixtures)('$name: running twice creates no duplicates', async (item) => {
      const first = await capture(store, item);
      const second = await capture(store, item);
      expect(first.decisions).toHaveLength(item.expected.length);
      expect(second.decisions).toEqual(first.decisions);
      expect(await store.query()).toHaveLength(item.expected.length);
    });

    it('does not call the model again when nothing changed', async () => {
      const item = fixture('clear-decision');
      const findCandidates = vi.fn(modelFor(item));
      await capture(store, item, { findCandidates });
      const again = await capture(store, item, { findCandidates });
      expect(again.unchanged).toBe(true);
      expect(findCandidates).toHaveBeenCalledTimes(1);
    });

    it('tries again after a failed model call, without duplicating what was saved', async () => {
      const item = fixture('model-unavailable');
      await capture(store, item);
      const agreed = {
        block: 'B1',
        statement: 'Drop Node 20.',
        rationale: '',
        scopeTags: ['node'],
        status: 'active',
      };
      const retried = await capture(store, { ...item, modelDecisions: [agreed] });
      expect(retried.unchanged).toBe(false);
      expect(retried.decisions).toHaveLength(3);
    });

    it('replaces a decision when its passage is edited', async () => {
      const item = fixture('clear-decision');
      const [before] = (await capture(store, item)).decisions;
      const edited = editPage(item, 'not to add Redis', 'never to add Redis');
      const { decisions } = await capture(store, edited);
      expect(decisions).toHaveLength(1);
      expect(decisions[0]?.id).not.toBe(before?.id);
      expect(await store.query()).toHaveLength(1);
    });

    it('keeps the same record when another part of the page is edited', async () => {
      const item = fixture('clear-decision');
      const first = await capture(store, item);
      const edited = editPage(item, 'this quarter', 'this year');
      const second = await capture(store, edited);
      expect(second.unchanged).toBe(false);
      expect(second.decisions).toEqual(first.decisions);
    });

    it('marks a decision from another source as superseded, and keeps it that way', async () => {
      const october = fixture('clear-decision');
      const [old] = (await capture(store, october)).decisions;
      const review = editPage(fixture('supersedes-known-decision'), '"id":"1001"', '"id":"1002"');
      const [replacement] = (await capture(store, review)).decisions;
      expect(replacement?.supersedes).toBe(old?.id);
      expect(await store.query({ status: 'superseded' })).toMatchObject([{ id: old?.id }]);

      await capture(store, editPage(october, 'this quarter', 'this year'));
      expect(await store.query({ status: 'superseded' })).toMatchObject([{ id: old?.id }]);
    });

    it('keeps decisions from comments that this user cannot see', async () => {
      const item = fixture('reversed-in-thread');
      await capture(store, item);
      const restricted = { ...item, comments: item.comments?.slice(1), modelDecisions: [] };
      const result = await capture(store, restricted);
      expect(result.decisions.map(({ sourceKey }) => sourceKey)).toEqual([
        'jira:comment:2001:3003',
      ]);
      expect(await store.query()).toHaveLength(2);
    });

    it('never shows the model a decision that the user cannot open', async () => {
      const secret = storedDecision({ statement: 'Acquire Initech', documentKey: 'other' });
      await store.upsert(secret);
      const item = fixture('clear-decision');
      const findCandidates = vi.fn(modelFor(item));
      await capture(store, item, { findCandidates, filterVisible: () => Promise.resolve([]) });
      expect(findCandidates.mock.calls[0]?.[0].known).toEqual([]);
    });
  });
});
