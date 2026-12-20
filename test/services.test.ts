import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Judge } from '../src/checker/check';
import { checkIssue, checkText, findAbout, type Services } from '../src/services/decisions';
import { indexSources, type IndexSource } from '../src/services/indexer';
import { storedDecision } from './helpers';

const redis = storedDecision({ statement: 'Do not add Redis to checkout', sourceTitle: 'ADR-2' });
const hidden = storedDecision({
  id: 'h'.repeat(64),
  statement: 'Secret Redis plan',
  sourceKey: 'hidden',
});

function services(judge: Judge = () => Promise.resolve([])): Services {
  return {
    store: { query: () => Promise.resolve([redis, hidden]) },
    filterVisible: (items) =>
      Promise.resolve(items.filter(({ sourceKey }) => sourceKey !== 'hidden')),
    judge,
  };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('checkText', () => {
  it('only judges against decisions the user can see, and returns the public shape', async () => {
    const judge = vi.fn<Judge>(() =>
      Promise.resolve([{ ref: 'D1', verdict: 'conflict', reason: 'Adds Redis.' }]),
    );
    const result = await checkText({ title: 'Cache', text: 'Add Redis' }, services(judge));
    expect(judge.mock.calls[0]?.[0].decisions).toHaveLength(1);
    expect(result.summary).toBe('Conflicts with 1 decision: ADR-2.');
    expect(result.findings[0]?.decision).not.toHaveProperty('sourceKey');
  });

  it.each([
    [[], 'No conflicts with the 1 decision on record.'],
    [
      [{ ref: 'D1', verdict: 'related', reason: 'Same area.' }],
      '1 related decision is worth reading.',
    ],
  ] as const)('summarises %j', async (findings, expected) => {
    const result = await checkText(
      { title: 'X', text: 'Y' },
      services(() => Promise.resolve([...findings])),
    );
    expect(result.summary).toContain(expected);
  });

  it('says when it fell back to keywords', async () => {
    const result = await checkText(
      { title: 'Cache', text: 'Redis checkout cache' },
      services(() => Promise.reject(new Error('down'))),
    );
    expect(result.method).toBe('keyword');
    expect(result.summary).toMatch(/model was unavailable/);
  });
});

describe('checkIssue', () => {
  it('checks the summary and description', async () => {
    const judge = vi.fn<Judge>(() => Promise.resolve([]));
    const readIssue = () =>
      Promise.resolve({ key: 'PAY-7', summary: 'Speed up', description: 'Add Redis' });
    const result = await checkIssue('pay-7', services(judge), readIssue);
    expect(result.issueKey).toBe('PAY-7');
    expect(judge.mock.calls[0]?.[0].proposal).toEqual({
      title: 'PAY-7: Speed up',
      text: 'Add Redis',
    });
  });
});

describe('findAbout', () => {
  it('never returns decisions the user cannot see', async () => {
    expect((await findAbout('redis', services())).map(({ id }) => id)).toEqual([redis.id]);
  });
});

describe('indexSources', () => {
  const sources = (count: number): IndexSource[] =>
    Array.from({ length: count }, (_, index) => ({ kind: 'confluence', id: String(index) }));

  it('captures everything, reporting failures without stopping', async () => {
    const summary = await indexSources({
      findSources: () => Promise.resolve(sources(5)),
      capture: ({ id }) =>
        id === '3'
          ? Promise.reject(new Error('gone'))
          : Promise.resolve({
              title: `Page ${id}`,
              decisions: [redis],
              unchanged: id === '0',
              warnings: [],
            }),
    });
    expect(summary.sources).toHaveLength(4);
    expect(summary.failed).toBe(1);
    expect(summary.remaining).toBe(0);
    expect(summary.summary).toBe(
      'Read 4 of 5 labelled sources and found 4 decisions. 1 could not be read.',
    );
  });

  it('stops starting new work when time runs short, and says how to continue', async () => {
    let clock = 0;
    const summary = await indexSources({
      findSources: () => Promise.resolve(sources(10)),
      capture: () => {
        clock += 20_000;
        return Promise.resolve({ title: 'Page', decisions: [], unchanged: false, warnings: [] });
      },
      now: () => clock,
    });
    expect(summary.remaining).toBeGreaterThan(0);
    expect(summary.summary).toMatch(/Run it again/);
  });

  it('explains what to do when nothing is labelled', async () => {
    const summary = await indexSources({
      findSources: () => Promise.resolve([]),
      capture: vi.fn(),
    });
    expect(summary.summary).toMatch(/labelled "decision" or "adr"/);
  });
});
