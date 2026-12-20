import { route } from '@forge/api';
import { readAdf, type AdfNode } from '../extractor/adf';
import type { SourceBlock, SourceDocument } from '../extractor/document';
import { readJson, userClient, type ProductClient } from './client';

interface IssueResponse {
  id: string;
  key: string;
  fields: { summary?: string };
}

interface CommentResponse {
  id: string;
  author?: { accountId?: string };
  body?: AdfNode;
  created: string;
  updated?: string;
}

interface CommentPage {
  comments: CommentResponse[];
  total: number;
}

const PAGE_SIZE = 100;

/** Reads an issue's comments, oldest first, as one document so that later ones can reverse earlier. */
export async function readJiraComments(
  issueKey: string,
  client: ProductClient = userClient,
): Promise<SourceDocument> {
  const what = `Jira issue ${issueKey}`;
  const [issue, server] = await Promise.all([
    client
      .jira(route`/rest/api/3/issue/${issueKey}?fields=summary`)
      .then((response) => readJson<IssueResponse>(response, what)),
    client
      .jira(route`/rest/api/3/serverInfo`)
      .then((response) => readJson<{ baseUrl: string }>(response, what)),
  ]);

  const comments: CommentResponse[] = [];
  for (;;) {
    const page = await readJson<CommentPage>(
      await client.jira(
        route`/rest/api/3/issue/${issue.id}/comment?startAt=${comments.length}&maxResults=${PAGE_SIZE}&orderBy=created`,
      ),
      `the comments on ${issueKey}`,
    );
    comments.push(...page.comments);
    if (page.comments.length === 0 || comments.length >= page.total) break;
  }

  const title = `${issue.key}: ${issue.fields.summary ?? ''}`;

  // Keyed by issue ID, because the issue key changes when an issue moves project.
  const sourceKeyOf = (comment: CommentResponse) => `jira:comment:${issue.id}:${comment.id}`;
  const blocks: SourceBlock[] = comments
    .flatMap((comment) =>
      readAdf(comment.body ?? { type: 'doc' }).map((passage) => ({ comment, passage })),
    )
    .map(({ comment, passage }, index) => ({
      ...passage,
      ref: `B${index + 1}`,
      sourceKey: sourceKeyOf(comment),
      sourceUrl: `${server.baseUrl}/browse/${issue.key}?focusedCommentId=${comment.id}`,
      sourceTitle: title,
      sourceType: 'jira_comment' as const,
      author: comment.author?.accountId ?? null,
      created: comment.created.slice(0, 10),
      updated: (comment.updated ?? comment.created).slice(0, 10),
    }));

  return {
    key: `jira:issue:${issue.id}`,
    title,
    sourceKeys: comments.map(sourceKeyOf),
    blocks,
  };
}

export interface IssueText {
  key: string;
  summary: string;
  description: string;
}

/** Reads an issue's summary and description as plain text. */
export async function readJiraIssue(
  issueKey: string,
  client: ProductClient = userClient,
): Promise<IssueText> {
  const issue = await readJson<{
    key: string;
    fields: { summary?: string; description?: AdfNode | null };
  }>(
    await client.jira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`),
    `Jira issue ${issueKey}`,
  );
  const description = issue.fields.description
    ? readAdf(issue.fields.description)
        .map(({ text }) => text)
        .join('\n')
    : '';
  return { key: issue.key, summary: issue.fields.summary ?? '', description };
}

/** Keys of issues labelled as decisions, most recently updated first. */
export async function findDecisionIssues(
  limit: number,
  client: ProductClient = userClient,
): Promise<string[]> {
  const jql = 'labels in (decision, adr) ORDER BY updated DESC';
  const result = await readJson<{ issues?: { key: string }[] }>(
    await client.jira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=${limit}`),
    'Jira search',
  );
  return (result.issues ?? []).map(({ key }) => key);
}
