import { findCandidates } from '../extractor/candidates';
import { captureDocument } from '../extractor/capture';
import { UserFacingError } from '../sources/client';
import { readConfluencePage } from '../sources/confluence';
import { readJiraComments } from '../sources/jira';
import { filterVisible } from '../sources/visibility';
import { DecisionStore, toPublicDecision } from '../storage/decision-store';
import type { Decision } from '../types/decision';
import { runAction, type ActionError } from './run-action';

export interface CaptureDecisionsResult {
  decisions: Decision[];
  /** True if the source had not changed since it was last read. */
  unchanged: boolean;
  warnings: string[];
}

/** Reads one Confluence page or Jira issue and saves the decisions in it. */
export function captureDecisions(payload: {
  source?: unknown;
}): Promise<CaptureDecisionsResult | ActionError> {
  return runAction(async () => {
    const source = parseSource(payload.source);
    const document =
      source.product === 'confluence'
        ? await readConfluencePage(source.id)
        : await readJiraComments(source.id);
    const result = await captureDocument(document, {
      store: new DecisionStore(),
      findCandidates,
      filterVisible,
    });
    return { ...result, decisions: result.decisions.map(toPublicDecision) };
  });
}

/** Accepts a Confluence page URL or ID, or a Jira issue URL or key. */
export function parseSource(value: unknown): { product: 'confluence' | 'jira'; id: string } {
  const source = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  const pageId = /^\d+$/.exec(source)?.[0] ?? /\/pages\/(?:[^/]+\/)?(\d+)/.exec(source)?.[1];
  if (pageId) return { product: 'confluence', id: pageId };

  const issueKey =
    /^[a-z][a-z0-9_]*-\d+$/i.exec(source)?.[0] ??
    /\/browse\/([a-z][a-z0-9_]*-\d+)/i.exec(source)?.[1];
  if (issueKey) return { product: 'jira', id: issueKey.toUpperCase() };

  throw new UserFacingError('Give a Confluence page URL or ID, or a Jira issue URL or key.');
}
