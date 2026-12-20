import {
  checkProposal,
  judgeWithModel,
  type CheckResult,
  type Judge,
  type Proposal,
  type Verdict,
} from '../checker/check';
import { searchDecisions } from '../checker/search';
import { readJiraIssue } from '../sources/jira';
import { filterVisible as filterVisibleToUser } from '../sources/visibility';
import { DecisionStore, toPublicDecision, type StoredDecision } from '../storage/decision-store';
import type { Decision } from '../types/decision';

export interface Services {
  store: Pick<DecisionStore, 'query'>;
  filterVisible: (decisions: StoredDecision[]) => Promise<StoredDecision[]>;
  judge: Judge;
}

export const liveServices = (): Services => ({
  store: new DecisionStore(),
  filterVisible: filterVisibleToUser,
  judge: judgeWithModel,
});

export interface PublicFinding {
  verdict: Verdict;
  reason: string;
  decision: Decision;
}

export interface CheckResponse {
  /** One sentence that sums up the result, for agents and screen readers. */
  summary: string;
  findings: PublicFinding[];
  checkedAgainst: number;
  method: CheckResult['method'];
}

/** The most decisions read per request. Enough for a team's record, kept small for speed. */
const MAX_DECISIONS = 100;

/** Every decision the signed-in user is allowed to see. */
export async function visibleDecisions({
  store,
  filterVisible,
}: Services): Promise<StoredDecision[]> {
  return filterVisible(await store.query({ limit: MAX_DECISIONS }));
}

export async function checkText(proposal: Proposal, services: Services): Promise<CheckResponse> {
  const result = await checkProposal(proposal, await visibleDecisions(services), services.judge);
  return {
    summary: summarise(result),
    findings: result.findings.map(({ decision, verdict, reason }) => ({
      verdict,
      reason,
      decision: toPublicDecision(decision),
    })),
    checkedAgainst: result.checkedAgainst,
    method: result.method,
  };
}

export async function checkIssue(
  issueKey: string,
  services: Services,
  readIssue = readJiraIssue,
): Promise<CheckResponse & { issueKey: string }> {
  const issue = await readIssue(issueKey);
  const proposal = { title: `${issue.key}: ${issue.summary}`, text: issue.description };
  return { issueKey: issue.key, ...(await checkText(proposal, services)) };
}

export async function findAbout(topic: string, services: Services): Promise<Decision[]> {
  return searchDecisions(topic, await visibleDecisions(services)).map(toPublicDecision);
}

function summarise({ findings, checkedAgainst, method }: CheckResult): string {
  if (method === 'none')
    return 'No decisions are on record yet, so there is nothing to check against.';
  const conflicts = findings.filter(({ verdict }) => verdict === 'conflict');
  const related = findings.length - conflicts.length;
  const recorded = `${checkedAgainst} decision${checkedAgainst === 1 ? '' : 's'} on record`;
  if (method === 'keyword') {
    return related
      ? `The model was unavailable, so only shared words were matched: ${related} possibly related decision${related === 1 ? '' : 's'}.`
      : `The model was unavailable, and no decisions share words with this. Checked ${recorded}.`;
  }
  if (conflicts.length === 0) {
    return related
      ? `No conflicts with the ${recorded}. ${related} related decision${related === 1 ? ' is' : 's are'} worth reading.`
      : `No conflicts with the ${recorded}.`;
  }
  const titles = [...new Set(conflicts.map(({ decision }) => decision.sourceTitle))].join('; ');
  return `Conflicts with ${conflicts.length} decision${conflicts.length === 1 ? '' : 's'}: ${titles}.`;
}
