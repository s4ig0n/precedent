import Resolver from '@forge/resolver';
import { runAction } from '../actions/run-action';
import { checkIssue, liveServices } from '../services/decisions';
import { UserFacingError } from '../sources/client';

const resolver = new Resolver();

// The issue comes from the panel's context, which the page cannot change, and not from the payload.
resolver.define('checkIssue', ({ context }) =>
  runAction(() => {
    const extension = context.extension as { issue?: { key?: unknown } } | undefined;
    const key = extension?.issue?.key;
    if (typeof key !== 'string') throw new UserFacingError('Open this panel from a Jira issue.');
    return checkIssue(key, liveServices());
  }),
);

export const issuePanelResolver = resolver.getDefinitions();
