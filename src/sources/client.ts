import api, { type Route } from '@forge/api';

export interface ProductResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

/** Read access to Confluence and Jira as the signed-in user, so product permissions always apply. */
export interface ProductClient {
  confluence(path: Route): Promise<ProductResponse>;
  jira(path: Route): Promise<ProductResponse>;
}

const OPTIONS = { headers: { Accept: 'application/json' } };

export const userClient: ProductClient = {
  confluence: (path) => api.asUser().requestConfluence(path, OPTIONS),
  jira: (path) => api.asUser().requestJira(path, OPTIONS),
};

/** A problem whose message is safe and useful to show to the user. */
export class UserFacingError extends Error {
  override name = 'UserFacingError';
}

export async function readJson<T>(response: ProductResponse, what: string): Promise<T> {
  if (response.ok) return (await response.json()) as T;
  switch (response.status) {
    case 401:
      throw new UserFacingError(`Precedent needs your permission to read ${what}.`);
    case 403:
    case 404:
      throw new UserFacingError(`Cannot read ${what}. Check that it exists and you can open it.`);
    case 429:
      throw new UserFacingError('Atlassian is limiting requests. Wait a minute and try again.');
    default:
      throw new UserFacingError(`Could not read ${what} (status ${response.status}).`);
  }
}
