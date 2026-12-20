import type { SourceType } from '../types/decision';

/** One passage of a page or comment: the unit a decision is traced back to. */
export interface SourceBlock {
  /** Position in the document, such as "B12". */
  ref: string;
  text: string;
  /** True for an item the author marked as a decision. */
  isDecision: boolean;
  /** Names mentioned in the passage, mapped to Atlassian account IDs. */
  mentions: Record<string, string>;
  sourceKey: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceType: SourceType;
  author: string | null;
  /** Days the source was written and last edited, as YYYY-MM-DD. */
  created: string;
  updated: string;
}

/** A Confluence page, or a Jira issue with its comments, as the current user sees it. */
export interface SourceDocument {
  key: string;
  title: string;
  /** Every page or comment that was read, including any with no text. */
  sourceKeys: string[];
  blocks: SourceBlock[];
}
