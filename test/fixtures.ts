import { readdirSync, readFileSync } from 'node:fs';
import type { Route } from '@forge/api';
import type { CandidateFinder } from '../src/extractor/candidates';
import { parseCandidates } from '../src/extractor/candidates';
import type { SourceDocument } from '../src/extractor/document';
import type { ProductClient, ProductResponse } from '../src/sources/client';
import { readConfluencePage } from '../src/sources/confluence';
import { readJiraComments } from '../src/sources/jira';
import type { Decision } from '../src/types/decision';

interface Expected extends Partial<Decision> {
  /** Position in `expected` of the decision this one replaces. */
  supersedesIndex?: number;
  /** Position in `known` of the decision this one replaces. */
  supersedesKnown?: number;
}

/**
 * One scenario. `page`, `issue` and `comments` have the shape of the product APIs. `modelDecisions`
 * is a hand-written model reply, or null for a failed call, so these tests cover everything around
 * the model but not the quality of its answers.
 */
export interface Fixture {
  name: string;
  description: string;
  page?: { id: string };
  issue?: { id: string; key: string };
  comments?: { id: string }[];
  known?: Partial<Decision>[];
  modelDecisions: object[] | null;
  expected: Expected[];
}

const directory = new URL('./fixtures/', import.meta.url);

export const fixtures: Fixture[] = readdirSync(directory).map((file) => ({
  ...(JSON.parse(readFileSync(new URL(file, directory), 'utf8')) as Omit<Fixture, 'name'>),
  name: file.replace('.json', ''),
}));

export function fixture(name: string): Fixture {
  const found = fixtures.find((item) => item.name === name);
  if (!found) throw new Error(`No fixture called ${name}`);
  return structuredClone(found);
}

export function respond(status: number, body: unknown = {}): ProductResponse {
  return { ok: status < 400, status, json: () => Promise.resolve(body) };
}

/** Serves a fixture the way Confluence and Jira would. */
export function clientFor({ page, issue, comments = [] }: Fixture): ProductClient {
  return {
    confluence: () => Promise.resolve(page ? respond(200, page) : respond(404)),
    jira: (path: Route) => {
      if (path.value.includes('/serverInfo')) {
        return Promise.resolve(respond(200, { baseUrl: 'https://example.atlassian.net' }));
      }
      if (!path.value.includes('/comment')) return Promise.resolve(respond(200, issue));
      const startAt = Number(/startAt=(\d+)/.exec(path.value)?.[1]);
      // One comment per page, so that paging is always exercised.
      const batch = comments.slice(startAt, startAt + 1);
      return Promise.resolve(respond(200, { comments: batch, total: comments.length }));
    },
  };
}

export function readFixture(item: Fixture): Promise<SourceDocument> {
  const client = clientFor(item);
  return item.page
    ? readConfluencePage(item.page.id, client)
    : readJiraComments(item.issue?.key ?? '', client);
}

/** Replays the fixture's model reply through the real output validation. */
export function modelFor({ modelDecisions }: Fixture): CandidateFinder {
  return () => {
    if (!modelDecisions) return Promise.reject(new Error('Model unavailable'));
    const reply = { name: 'record_decisions', arguments: { decisions: modelDecisions } };
    return Promise.resolve(
      parseCandidates([{ id: '1', type: 'function', index: 0, function: reply }]),
    );
  };
}
