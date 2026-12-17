import { route } from '@forge/api';
import type { StoredDecision } from '../storage/decision-store';
import { userClient, type ProductClient } from './client';

/**
 * Keeps only the decisions whose source the signed-in user can open right now. Every path that
 * shows stored decisions to someone must go through this.
 */
export async function filterVisible(
  decisions: StoredDecision[],
  client: ProductClient = userClient,
): Promise<StoredDecision[]> {
  const sourceKeys = [...new Set(decisions.map(({ sourceKey }) => sourceKey))];
  const visible = new Set<string>();
  await Promise.all(
    sourceKeys.map(async (sourceKey) => {
      if (await canView(sourceKey, client)) visible.add(sourceKey);
    }),
  );
  return decisions.filter(({ sourceKey }) => visible.has(sourceKey));
}

async function canView(sourceKey: string, client: ProductClient): Promise<boolean> {
  try {
    const [product, , id = '', commentId = ''] = sourceKey.split(':');
    const response =
      product === 'confluence'
        ? await client.confluence(route`/wiki/api/v2/pages/${id}`)
        : await client.jira(route`/rest/api/3/issue/${id}/comment/${commentId}`);
    if (!response.ok && ![401, 403, 404].includes(response.status)) {
      console.warn(`Hid ${sourceKey}: access check returned ${response.status}`);
    }
    return response.ok;
  } catch (error) {
    // If access cannot be confirmed, do not show it.
    console.error(`Hid ${sourceKey}: access check failed`, error);
    return false;
  }
}
