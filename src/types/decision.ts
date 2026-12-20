/** Shared contract for a stored decision. Documented in docs/decision-record.md. */

export const DECISION_STATUSES = ['active', 'superseded', 'contested'] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export const SOURCE_TYPES = ['confluence_page', 'confluence_decision', 'jira_comment'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export interface Decision {
  /** 64 hex characters, derived from the source and its wording. Stable across re-runs. */
  id: string;
  /** What was decided, as one self-contained sentence. */
  statement: string;
  /** Why it was decided. Empty when the source gives no reason. */
  rationale: string;
  /** Atlassian account ID of the person accountable, or null when unknown. */
  owner: string | null;
  /** Day the decision was made, as YYYY-MM-DD. */
  date: string;
  /** Lowercase kebab-case topics, sorted and unique, such as "redis" or "checkout-api". */
  scopeTags: string[];
  status: DecisionStatus;
  /** Link that opens the source in Confluence or Jira. */
  sourceUrl: string;
  /** Title of the page, or the issue key and summary, for citing the source by name. */
  sourceTitle: string;
  sourceType: SourceType;
  /** ID of the earlier decision that this one replaces. */
  supersedes?: string;
}

export function isDecisionStatus(value: unknown): value is DecisionStatus {
  return DECISION_STATUSES.some((status) => status === value);
}

export function isSourceType(value: unknown): value is SourceType {
  return SOURCE_TYPES.some((type) => type === value);
}
