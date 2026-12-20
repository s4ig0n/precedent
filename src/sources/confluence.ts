import { route } from '@forge/api';
import { readAdf, type AdfNode } from '../extractor/adf';
import type { SourceDocument } from '../extractor/document';
import { readJson, UserFacingError, userClient, type ProductClient } from './client';

interface PageResponse {
  id: string;
  title: string;
  authorId?: string;
  ownerId?: string | null;
  createdAt: string;
  version?: { createdAt?: string };
  body?: { atlas_doc_format?: { value?: string } };
  _links: { webui?: string; base?: string };
}

export async function readConfluencePage(
  pageId: string,
  client: ProductClient = userClient,
): Promise<SourceDocument> {
  const page = await readJson<PageResponse>(
    await client.confluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`),
    `Confluence page ${pageId}`,
  );
  const key = `confluence:page:${page.id}`;
  const created = page.createdAt.slice(0, 10);
  const blocks = readAdf(parseBody(page)).map((passage, index) => ({
    ...passage,
    ref: `B${index + 1}`,
    sourceKey: key,
    sourceUrl: `${page._links.base ?? ''}${page._links.webui ?? ''}`,
    sourceTitle: page.title,
    sourceType: passage.isDecision
      ? ('confluence_decision' as const)
      : ('confluence_page' as const),
    author: page.ownerId ?? page.authorId ?? null,
    created,
    updated: page.version?.createdAt?.slice(0, 10) ?? created,
  }));
  return { key, title: page.title, sourceKeys: [key], blocks };
}

function parseBody(page: PageResponse): AdfNode {
  const value = page.body?.atlas_doc_format?.value;
  if (!value) return { type: 'doc' };
  try {
    return JSON.parse(value) as AdfNode;
  } catch {
    throw new UserFacingError(`Confluence page ${page.id} has content that could not be read.`);
  }
}

/** IDs of pages labelled as decisions, most recently edited first. */
export async function findDecisionPages(
  limit: number,
  client: ProductClient = userClient,
): Promise<string[]> {
  const cql = 'type = page AND label in ("decision", "adr") ORDER BY lastmodified DESC';
  const result = await readJson<{ results?: { content?: { id?: string } }[] }>(
    await client.confluence(route`/wiki/rest/api/search?cql=${cql}&limit=${limit}`),
    'Confluence search',
  );
  return (result.results ?? []).flatMap(({ content }) => (content?.id ? [content.id] : []));
}
