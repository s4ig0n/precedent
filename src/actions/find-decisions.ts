import { normaliseTags } from '../extractor/extract';
import { UserFacingError } from '../sources/client';
import { filterVisible } from '../sources/visibility';
import { DecisionStore, toPublicDecision } from '../storage/decision-store';
import { DECISION_STATUSES, isDecisionStatus, type Decision } from '../types/decision';
import { runAction, type ActionError } from './run-action';

const MAX_RESULTS = 20;
/** Fetch extra, because some may be hidden from this user. */
const MAX_CHECKED = 50;

/** Searches stored decisions, returning only those whose source the user can open. */
export function findDecisions(payload: {
  text?: unknown;
  scopeTag?: unknown;
  status?: unknown;
}): Promise<{ decisions: Decision[] } | ActionError> {
  return runAction(async () => {
    const { text, scopeTag, status } = payload;
    if (status && !isDecisionStatus(status)) {
      throw new UserFacingError(`Status must be one of: ${DECISION_STATUSES.join(', ')}.`);
    }
    const matches = await new DecisionStore().query({
      text: typeof text === 'string' ? text : undefined,
      scopeTags: typeof scopeTag === 'string' ? normaliseTags([scopeTag]) : undefined,
      status: isDecisionStatus(status) ? status : undefined,
      limit: MAX_CHECKED,
    });
    const visible = await filterVisible(matches);
    return { decisions: visible.slice(0, MAX_RESULTS).map(toPublicDecision) };
  });
}
