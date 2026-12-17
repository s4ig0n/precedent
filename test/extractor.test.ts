import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CandidateFinder } from '../src/extractor/candidates';
import { extractDecisions, normaliseTags } from '../src/extractor/extract';
import { fixture, fixtures, modelFor, readFixture } from './fixtures';
import { storedDecision } from './helpers';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('extractor fixtures', () => {
  it('has 10 scenarios', () => {
    expect(fixtures).toHaveLength(10);
  });

  it.each(fixtures)('$name: $description', async (item) => {
    const document = await readFixture(item);
    const known = (item.known ?? []).map((decision, index) =>
      storedDecision({ ...decision, id: String(index).repeat(64) }),
    );
    const { decisions, supersededIds } = await extractDecisions(document, known, modelFor(item));

    expect(decisions).toHaveLength(item.expected.length);
    item.expected.forEach(({ supersedesIndex, supersedesKnown, ...fields }, index) => {
      const decision = decisions[index];
      expect(decision).toMatchObject(fields);
      expect(decision?.id).toMatch(/^[0-9a-f]{64}$/);
      const replaced =
        supersedesIndex !== undefined
          ? decisions[supersedesIndex]?.id
          : known[supersedesKnown ?? -1]?.id;
      expect(decision?.supersedes).toBe(replaced);
    });
    expect(supersededIds).toEqual(
      item.expected.flatMap(({ supersedesKnown }) => known[supersedesKnown ?? -1]?.id ?? []),
    );
  });
});

describe('extractDecisions', () => {
  it('reports the document as incomplete when the model fails', async () => {
    const item = fixture('model-unavailable');
    const result = await extractDecisions(await readFixture(item), [], modelFor(item));
    expect(result.complete).toBe(false);
    expect(result.warnings).toHaveLength(1);
  });

  it('keeps a marked decision that the model missed', async () => {
    const document = await readFixture(fixture('decision-item'));
    const { decisions } = await extractDecisions(document, [], () => Promise.resolve([]));
    expect(decisions.map(({ statement }) => statement)).toEqual([
      'All public APIs use cursor pagination',
    ]);
  });

  it('gives the same ID when the model words a decision differently', async () => {
    const item = fixture('clear-decision');
    const document = await readFixture(item);
    const first = await extractDecisions(document, [], modelFor(item));
    const reworded = { ...item.modelDecisions?.[0], statement: 'Checkout must not use Redis.' };
    const second = await extractDecisions(
      document,
      [],
      modelFor({ ...item, modelDecisions: [reworded] }),
    );
    expect(second.decisions[0]?.statement).not.toBe(first.decisions[0]?.statement);
    expect(second.decisions[0]?.id).toBe(first.decisions[0]?.id);
  });

  it('separates two decisions stated in one passage', async () => {
    const item = fixture('clear-decision');
    const [only] = item.modelDecisions ?? [];
    const { decisions } = await extractDecisions(
      await readFixture(item),
      [],
      modelFor({ ...item, modelDecisions: [{ ...only }, { ...only, statement: 'Another' }] }),
    );
    expect(new Set(decisions.map(({ id }) => id)).size).toBe(2);
  });

  it('does not let an older source replace a newer decision', async () => {
    const item = fixture('supersedes-known-decision');
    const newer = storedDecision({ date: '2026-12-10' });
    const result = await extractDecisions(await readFixture(item), [newer], modelFor(item));
    expect(result.supersededIds).toEqual([]);
    expect(result.decisions[0]).not.toHaveProperty('supersedes');
  });

  it('splits long documents, and says so when it cannot read everything', async () => {
    const document = await readFixture(fixture('clear-decision'));
    const [block] = document.blocks;
    if (!block) throw new Error('The fixture has no passages');
    document.blocks = Array.from({ length: 12 }, (_, index) => ({
      ...block,
      ref: `B${index + 1}`,
      text: `${index} ${'x'.repeat(30_000)}`,
    }));
    const findCandidates = vi.fn<CandidateFinder>(() => Promise.resolve([]));
    const result = await extractDecisions(document, [], findCandidates);
    expect(findCandidates).toHaveBeenCalledTimes(5);
    expect(result.warnings[0]).toMatch(/too long/);
  });
});

describe('normaliseTags', () => {
  it('makes tags lowercase, hyphenated, unique and sorted', () => {
    expect(normaliseTags(['Redis', ' Checkout API ', 'redis', '!!!'])).toEqual([
      'checkout-api',
      'redis',
    ]);
  });
});
