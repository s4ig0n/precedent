import { findCandidates } from '../extractor/candidates';
import { captureDocument } from '../extractor/capture';
import { liveServices, checkIssue, checkText, findAbout } from '../services/decisions';
import { indexSources, type IndexSource } from '../services/indexer';
import { UserFacingError } from '../sources/client';
import { findDecisionPages, readConfluencePage } from '../sources/confluence';
import { findDecisionIssues, readJiraComments } from '../sources/jira';
import { filterVisible } from '../sources/visibility';
import { DecisionStore } from '../storage/decision-store';
import { DECISION_STATUSES, isDecisionStatus } from '../types/decision';
import { runAction } from './run-action';

const MAX_SOURCES_PER_KIND = 25;

interface ActionPayload {
  context?: { jira?: { issueKey?: unknown } };
  [input: string]: unknown;
}

/** "Check this issue against past decisions." Uses the open issue when no key is given. */
export function checkIssueAction(payload: ActionPayload) {
  return runAction(() => {
    const key = issueKeyFrom(payload.issueKey) ?? issueKeyFrom(payload.context?.jira?.issueKey);
    if (!key) throw new UserFacingError('Which issue? Give an issue key, such as PAY-42.');
    return checkIssue(key, liveServices());
  });
}

/** Checks a plan, PR description or design note before it becomes work. */
export function checkPlanAction(payload: ActionPayload) {
  return runAction(() => {
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    if (!text) throw new UserFacingError('Give the plan or change to check, as text.');
    const title = typeof payload.title === 'string' ? payload.title.trim() : 'Proposed change';
    return checkText({ title, text }, liveServices());
  });
}

/** "What did we decide about X?" */
export function findDecisionsAction(payload: ActionPayload) {
  return runAction(async () => {
    const topic = typeof payload.topic === 'string' ? payload.topic.trim() : '';
    if (!topic) throw new UserFacingError('Give a topic, such as "caching" or "database".');
    if (payload.status && !isDecisionStatus(payload.status)) {
      throw new UserFacingError(`Status must be one of: ${DECISION_STATUSES.join(', ')}.`);
    }
    const found = await findAbout(topic, liveServices());
    const decisions = payload.status
      ? found.filter(({ status }) => status === payload.status)
      : found;
    return {
      decisions,
      summary: decisions.length ? `Found ${decisions.length}.` : `Nothing recorded about ${topic}.`,
    };
  });
}

/** Reads every page and issue labelled "decision" or "adr", and saves their decisions. */
export function indexDecisionsAction() {
  return runAction(() => {
    const store = new DecisionStore();
    return indexSources({
      findSources: async () => {
        const [pages, issues] = await Promise.all([
          findDecisionPages(MAX_SOURCES_PER_KIND),
          findDecisionIssues(MAX_SOURCES_PER_KIND),
        ]);
        return [
          ...pages.map((id): IndexSource => ({ kind: 'confluence', id })),
          ...issues.map((id): IndexSource => ({ kind: 'jira', id })),
        ];
      },
      capture: async ({ kind, id }) => {
        const document =
          kind === 'confluence' ? await readConfluencePage(id) : await readJiraComments(id);
        const result = await captureDocument(document, { store, findCandidates, filterVisible });
        return { ...result, title: document.title };
      },
    });
  });
}

function issueKeyFrom(value: unknown): string | undefined {
  const key = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z][A-Z0-9_]*-\d+$/.test(key) ? key : undefined;
}
