import { chat, list } from '@forge/llm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkProposal,
  judgeWithModel,
  parseFindings,
  renderJudgeRequest,
  type Judge,
} from '../src/checker/check';
import { keywords, sharedTerms } from '../src/checker/keywords';
import { searchDecisions } from '../src/checker/search';
import { storedDecision } from './helpers';

const redis = storedDecision({
  id: 'r'.repeat(64),
  statement: 'Do not add Redis to the checkout service.',
  rationale: 'Nobody is on call for another stateful service.',
  scopeTags: ['caching', 'checkout', 'redis'],
  sourceTitle: 'ADR-2: No Redis in checkout',
});
const postgres = storedDecision({
  id: 'p'.repeat(64),
  statement: 'All transactional data is stored in Postgres.',
  rationale: 'Orders need transactions across tables.',
  scopeTags: ['database', 'mongodb', 'postgres'],
  sourceTitle: 'ADR-1: Postgres is our primary database',
  date: '2026-08-12',
});
const graphql = storedDecision({
  id: 'g'.repeat(64),
  statement: 'The public API uses GraphQL.',
  scopeTags: ['api', 'graphql'],
  status: 'superseded',
  date: '2026-09-02',
});
const redisIssue = {
  title: 'PAY-7: Speed up checkout price lookups',
  text: 'Add a Redis cache in front of the price service.',
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('checkProposal', () => {
  it('maps model findings back to decisions, conflicts first, ignoring unknown refs', async () => {
    const judge = vi.fn<Judge>(({ decisions }) => {
      expect(decisions.map(({ decision }) => decision.id)).toEqual([redis.id, postgres.id]);
      return Promise.resolve([
        { ref: 'D2', verdict: 'related', reason: 'Also about storage.' },
        { ref: 'D1', verdict: 'conflict', reason: 'Adds Redis, which ADR-2 rules out.' },
        { ref: 'D1', verdict: 'related', reason: 'Duplicate' },
        { ref: 'D9', verdict: 'conflict', reason: 'Invented' },
      ]);
    });
    const result = await checkProposal(redisIssue, [redis, postgres, graphql], judge);
    expect(result.method).toBe('model');
    expect(result.checkedAgainst).toBe(2);
    expect(result.findings.map(({ decision, verdict }) => [decision.id, verdict])).toEqual([
      [redis.id, 'conflict'],
      [postgres.id, 'related'],
    ]);
  });

  it('replaces decision refs in reasons with source titles', async () => {
    const judge: Judge = () =>
      Promise.resolve([
        { ref: 'D1', verdict: 'conflict', reason: 'D1 rules out Redis, unlike D2 or D7.' },
      ]);
    const result = await checkProposal(redisIssue, [redis, postgres], judge);
    expect(result.findings[0]?.reason).toBe(
      'ADR-2: No Redis in checkout rules out Redis, unlike ADR-1: Postgres is our primary database or D7.',
    );
  });

  it('falls back to keywords without claiming a conflict', async () => {
    const result = await checkProposal(redisIssue, [redis, postgres], () =>
      Promise.reject(new Error('quota')),
    );
    expect(result.method).toBe('keyword');
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ verdict: 'related', decision: { id: redis.id } });
    expect(result.findings[0]?.reason).toMatch(/redis/);
  });

  it('does not call the model when there is nothing to check against', async () => {
    const judge = vi.fn<Judge>();
    const result = await checkProposal(redisIssue, [graphql], judge);
    expect(result).toEqual({ findings: [], checkedAgainst: 0, method: 'none' });
    expect(judge).not.toHaveBeenCalled();
  });

  it('sends the most relevant 40 decisions when there are more', async () => {
    const filler = Array.from({ length: 60 }, (_, index) =>
      storedDecision({
        id: String(index).padStart(64, '0'),
        statement: `Rule ${index} about billing`,
        rationale: '',
        scopeTags: ['billing'],
        sourceTitle: 'Billing',
      }),
    );
    const judge = vi.fn<Judge>(() => Promise.resolve([]));
    await checkProposal(redisIssue, [...filler, redis], judge);
    const sent = judge.mock.calls[0]?.[0].decisions ?? [];
    expect(sent).toHaveLength(40);
    expect(sent[0]?.decision.id).toBe(redis.id);
  });
});

describe('judgeWithModel', () => {
  it('replies through report_findings with validated entries', async () => {
    vi.mocked(list).mockResolvedValue({ models: [] });
    vi.stubEnv('PRECEDENT_MODEL', 'test-model');
    vi.mocked(chat).mockResolvedValue({
      choices: [
        {
          finish_reason: 'tool_use',
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [
              {
                id: '1',
                type: 'function',
                index: 0,
                function: {
                  name: 'report_findings',
                  arguments: {
                    findings: [
                      { decision: 'D1', verdict: 'conflict', reason: 'Adds Redis.' },
                      { decision: 'D2', verdict: 'maybe', reason: 'Bad verdict' },
                    ],
                  },
                },
              },
            ],
          },
        },
      ],
    });
    const findings = await judgeWithModel({
      proposal: redisIssue,
      decisions: [{ ref: 'D1', decision: redis }],
    });
    expect(findings).toEqual([{ ref: 'D1', verdict: 'conflict', reason: 'Adds Redis.' }]);
    vi.unstubAllEnvs();
  });

  it('rejects a reply without the tool', () => {
    expect(() => parseFindings([])).toThrow(/report_findings/);
  });

  it('shows the rationale, source and contested state to the model', () => {
    const text = renderJudgeRequest({
      proposal: redisIssue,
      decisions: [{ ref: 'D1', decision: { ...redis, status: 'contested' } }],
    });
    expect(text).toContain('[D1] 2026-10-03 (contested) Do not add Redis');
    expect(text).toContain('Rationale: Nobody is on call');
    expect(text).toContain('Source: ADR-2: No Redis in checkout');
  });
});

describe('keywords', () => {
  it('drops short and common words, and keeps technical terms', () => {
    expect([...keywords('We will add a Redis cache to the C++ node.js service')]).toEqual([
      'redis',
      'cache',
      'c++',
      'node.js',
      'service',
    ]);
  });

  it('matches tags written as separate words', () => {
    const flags = storedDecision({ scopeTags: ['feature-flags'], statement: 'Use LaunchDarkly' });
    expect(sharedTerms('Move our feature flags elsewhere', flags)).toContain('feature-flags');
  });
});

describe('searchDecisions', () => {
  it('ranks by relevance and puts superseded decisions lower', () => {
    const rest = storedDecision({
      id: 'x'.repeat(64),
      statement: 'The public API is REST with JSON.',
      scopeTags: ['api', 'rest'],
      date: '2026-11-20',
    });
    expect(searchDecisions('public api', [graphql, rest, redis]).map(({ id }) => id)).toEqual([
      rest.id,
      graphql.id,
    ]);
    expect(searchDecisions('kubernetes', [graphql, rest, redis])).toEqual([]);
  });
});
