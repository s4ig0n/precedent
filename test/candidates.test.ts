import { chat, list } from '@forge/llm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findCandidates, parseCandidates, renderRequest } from '../src/extractor/candidates';
import { fixture, readFixture } from './fixtures';

const call = (args: unknown, name = 'record_decisions') => ({
  id: '1',
  type: 'function' as const,
  index: 0,
  function: { name, arguments: args as object },
});
const reply = (...calls: ReturnType<typeof call>[]) => ({
  choices: [
    {
      finish_reason: 'tool_use',
      message: { role: 'assistant' as const, content: '', tool_calls: calls },
    },
  ],
});
const model = (name: string, price: number, status: 'active' | 'deprecated' = 'active') => ({
  model: name,
  status,
  class: 'haiku' as const,
  pricing: { inputCreditsPerMillionTokens: price, outputCreditsPerMillionTokens: price },
});
const request = { title: 'Page', blocks: [], known: [] };

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.mocked(chat).mockReset();
  vi.mocked(list)
    .mockReset()
    .mockResolvedValue({
      models: [model('large', 40), model('old', 1, 'deprecated'), model('small', 5)],
    });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('findCandidates', () => {
  it('uses the cheapest active model', async () => {
    vi.mocked(chat).mockResolvedValue(reply(call({ decisions: [] })));
    expect(await findCandidates(request)).toEqual([]);
    expect(vi.mocked(chat).mock.calls[0]?.[0]).toMatchObject({ model: 'small' });
  });

  it('uses PRECEDENT_MODEL when it is set', async () => {
    vi.stubEnv('PRECEDENT_MODEL', 'chosen');
    vi.mocked(chat).mockResolvedValue(reply(call({ decisions: [] })));
    await findCandidates(request);
    expect(vi.mocked(chat).mock.calls[0]?.[0]).toMatchObject({ model: 'chosen' });
    expect(list).not.toHaveBeenCalled();
  });

  it('asks again once when the reply is unusable, then gives up', async () => {
    vi.mocked(chat)
      .mockResolvedValueOnce(reply())
      .mockResolvedValueOnce(reply(call({ decisions: [] })));
    expect(await findCandidates(request)).toEqual([]);

    vi.mocked(chat).mockResolvedValue(reply());
    await expect(findCandidates(request)).rejects.toThrow(/structured decisions/);
    expect(chat).toHaveBeenCalledTimes(4);
  });

  it('does not repeat a request that the service rejected', async () => {
    vi.mocked(chat).mockRejectedValue(new Error('429'));
    await expect(findCandidates(request)).rejects.toThrow('429');
    expect(chat).toHaveBeenCalledTimes(1);
  });
});

describe('parseCandidates', () => {
  it('accepts arguments as JSON text', () => {
    const decision = { block: 'B1', statement: 'Yes', status: 'nonsense', scopeTags: ['a', 3] };
    expect(parseCandidates([call(JSON.stringify({ decisions: [decision] }))])).toMatchObject([
      { block: 'B1', statement: 'Yes', rationale: '', status: 'active', scopeTags: ['a'] },
    ]);
  });

  it('rejects a reply in the wrong shape', () => {
    expect(() => parseCandidates([call({ decisions: 'none' })])).toThrow(/unexpected shape/);
    expect(() => parseCandidates([call({ decisions: [] }, 'other_tool')])).toThrow();
  });
});

describe('renderRequest', () => {
  it('marks decision items and lists known decisions', async () => {
    const { title, blocks } = await readFixture(fixture('decision-item'));
    const known = [{ ref: 'K1', date: '2026-01-01', statement: 'Use REST' }];
    const text = renderRequest({ title, blocks, known });
    expect(text).toContain('[K1] (2026-01-01) Use REST');
    expect(text).toContain('[B2 DECISION] (written 2026-10-03, edited 2026-10-03) All public');
    expect(text).toContain('Undecided: Whether to drop XML support');
  });
});
