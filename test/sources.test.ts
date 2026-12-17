import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSource } from '../src/actions/capture-decisions';
import { runAction } from '../src/actions/run-action';
import { readAdf } from '../src/extractor/adf';
import { UserFacingError } from '../src/sources/client';
import { readConfluencePage } from '../src/sources/confluence';
import { filterVisible } from '../src/sources/visibility';
import { respond } from './fixtures';
import { storedDecision } from './helpers';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('parseSource', () => {
  it.each([
    ['12345', 'confluence', '12345'],
    [12345, 'confluence', '12345'],
    ['https://x.atlassian.net/wiki/spaces/ENG/pages/987/A+title', 'confluence', '987'],
    ['https://x.atlassian.net/wiki/spaces/ENG/pages/edit-v2/987', 'confluence', '987'],
    ['pay-42', 'jira', 'PAY-42'],
    ['https://x.atlassian.net/browse/PAY-42?focusedCommentId=1', 'jira', 'PAY-42'],
  ])('reads %s', (input, product, id) => {
    expect(parseSource(input)).toEqual({ product, id });
  });

  it.each(['', 'checkout', '../../admin', undefined, {}])('rejects %s', (input) => {
    expect(() => parseSource(input)).toThrow(UserFacingError);
  });
});

describe('readAdf', () => {
  it('reads dates, mentions, links and nested lists in order', () => {
    const text = (value: string) => ({ type: 'text', text: value });
    const passages = readAdf({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'date', attrs: { timestamp: '1790985600000' } },
            text(' by '),
            { type: 'mention', attrs: { id: 'a1', text: '@Priya' } },
            { type: 'hardBreak' },
            { type: 'inlineCard', attrs: { url: 'https://example.com' } },
          ],
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [text('One')] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [text('  ')] }] },
          ],
        },
      ],
    });
    expect(passages).toEqual([
      {
        text: '2026-10-03 by @Priya https://example.com',
        isDecision: false,
        mentions: { Priya: 'a1' },
      },
      { text: 'One', isDecision: false, mentions: {} },
    ]);
  });
});

describe('reading as the user', () => {
  it.each([401, 403, 404, 429, 500])('explains a %s response', async (status) => {
    const client = { confluence: () => Promise.resolve(respond(status)), jira: vi.fn() };
    await expect(readConfluencePage('1', client)).rejects.toThrow(UserFacingError);
  });

  it('hides decisions unless access is confirmed', async () => {
    const decisions = [200, 403, 404, 500].map((status) =>
      storedDecision({ id: `${status}`, sourceKey: `confluence:page:${status}` }),
    );
    decisions.push(
      storedDecision({ id: 'comment', sourceKey: 'jira:comment:7:8' }),
      storedDecision({ id: 'offline', sourceKey: 'jira:comment:7:9' }),
    );
    const visible = await filterVisible(decisions, {
      confluence: ({ value }) => Promise.resolve(respond(Number(value.split('/').pop()))),
      jira: ({ value }) =>
        value === '/rest/api/3/issue/7/comment/8'
          ? Promise.resolve(respond(200))
          : Promise.reject(new Error('offline')),
    });
    expect(visible.map(({ id }) => id)).toEqual(['200', 'comment']);
  });
});

describe('runAction', () => {
  it('shows safe messages and hides internal ones', async () => {
    expect(await runAction(() => Promise.reject(new UserFacingError('Try again')))).toEqual({
      error: 'Try again',
    });
    const internal = await runAction(() => Promise.reject(new Error('table decisions missing')));
    expect(JSON.stringify(internal)).not.toContain('table');
  });
});
