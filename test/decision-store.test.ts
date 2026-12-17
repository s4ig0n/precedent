import type { Connection } from 'mysql2/promise';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DecisionStore, toPublicDecision } from '../src/storage/decision-store';
import { MIGRATIONS } from '../src/storage/schema';
import { storedDecision } from './helpers';
import { databaseUrl, openDatabase } from './tidb';

const ID_A = 'a'.repeat(64);
const ID_B = 'b'.repeat(64);
const ID_C = 'c'.repeat(64);

describe.skipIf(!databaseUrl)('DecisionStore on TiDB', () => {
  let connection: Connection;
  let store: DecisionStore;

  beforeAll(async () => {
    const database = await openDatabase('precedent_store_test');
    connection = database.connection;
    store = new DecisionStore(database.db);
  }, 60_000);

  beforeEach(async () => {
    await connection.query('DELETE FROM decisions');
    await connection.query('DELETE FROM processed_documents');
  });

  afterAll(async () => {
    await connection?.end();
  });

  it('can apply every migration twice', async () => {
    for (const { statement } of MIGRATIONS) await connection.query(statement);
  });

  it('returns exactly what was inserted', async () => {
    const decision = storedDecision({ owner: null, supersedes: ID_B, rationale: "It's 100% no" });
    await store.insert(decision);
    expect(await store.get(decision.id)).toEqual(decision);
    expect(await store.get(ID_C)).toBeUndefined();
  });

  it('rejects a second insert with the same ID', async () => {
    await store.insert(storedDecision());
    await expect(store.insert(storedDecision())).rejects.toThrow(/Duplicate entry/);
  });

  it('upserts in place', async () => {
    await store.upsert(storedDecision());
    await store.upsert(storedDecision({ statement: 'Reworded', status: 'contested' }));
    expect(await store.query()).toEqual([
      storedDecision({ statement: 'Reworded', status: 'contested' }),
    ]);
  });

  it('keeps a superseded decision superseded when it is upserted again', async () => {
    await store.upsert(storedDecision());
    await store.markSuperseded(ID_A);
    await store.upsert(storedDecision({ rationale: 'Updated' }));
    expect(await store.get(ID_A)).toMatchObject({ status: 'superseded', rationale: 'Updated' });
  });

  it('keeps the link to a replaced decision when a later upsert omits it', async () => {
    await store.upsert(storedDecision({ supersedes: ID_B }));
    await store.upsert(storedDecision());
    expect(await store.get(ID_A)).toMatchObject({ supersedes: ID_B });
  });

  it('filters by words, tags, status and document, newest first', async () => {
    await store.insert(storedDecision({ id: ID_A, date: '2026-10-03' }));
    await store.insert(
      storedDecision({
        id: ID_B,
        date: '2026-11-01',
        statement: 'Use Postgres for sessions',
        rationale: '',
        scopeTags: ['postgres'],
        documentKey: 'jira:issue:9',
      }),
    );
    await store.insert(storedDecision({ id: ID_C, date: '2026-09-01', status: 'superseded' }));

    const ids = async (...args: Parameters<DecisionStore['query']>) =>
      (await store.query(...args)).map((decision) => decision.id);

    expect(await ids()).toEqual([ID_B, ID_A, ID_C]);
    expect(await ids({ text: 'REDIS checkout' })).toEqual([ID_A, ID_C]);
    expect(await ids({ text: 'redis postgres' })).toEqual([]);
    expect(await ids({ scopeTags: ['redis', 'postgres'], status: 'active' })).toEqual([ID_B, ID_A]);
    expect(await ids({ scopeTags: ['red'] })).toEqual([]);
    expect(await ids({ documentKey: 'jira:issue:9' })).toEqual([ID_B]);
    expect(await ids({ limit: 1 })).toEqual([ID_B]);
    expect(await ids({ limit: -5 })).toEqual([ID_B]);
  });

  it('treats wildcards and quotes in a search as plain text', async () => {
    await store.insert(storedDecision({ statement: 'Cap usage at 50%' }));
    expect(await store.query({ text: '50%' })).toHaveLength(1);
    expect(await store.query({ text: '5_%' })).toHaveLength(0);
    expect(await store.query({ text: "' OR 1=1 --" })).toHaveLength(0);
  });

  it('lists and removes by document, and remembers the document hash', async () => {
    await store.insert(storedDecision());
    expect(await store.listByDocument('confluence:page:1')).toHaveLength(1);
    await store.remove(ID_A);
    expect(await store.listByDocument('confluence:page:1')).toEqual([]);

    expect(await store.getDocumentHash('confluence:page:1')).toBeUndefined();
    await store.setDocumentHash('confluence:page:1', ID_A);
    await store.setDocumentHash('confluence:page:1', ID_B);
    expect(await store.getDocumentHash('confluence:page:1')).toBe(ID_B);
  });
});

describe('toPublicDecision', () => {
  it('drops the storage-only fields', () => {
    expect(toPublicDecision(storedDecision())).not.toHaveProperty('documentKey');
    expect(toPublicDecision(storedDecision())).not.toHaveProperty('sourceKey');
    expect(toPublicDecision(storedDecision())).not.toHaveProperty('anchorHash');
  });
});
