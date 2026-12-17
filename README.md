# Precedent

Decision memory for software teams. Precedent collects the decisions a team has already made in
Confluence and Jira, stores them with links to their sources, and lets people and coding agents check
new plans against them.

Built on [Atlassian Forge](https://developer.atlassian.com/platform/forge/).

## Setup

Requires Node 22.23.4+ or 24.22.1+ (the Forge CLI refuses older releases) and npm.

```sh
npm install -g @forge/cli
npm install
npm run check
```

| Command             | What it does                 |
| ------------------- | ---------------------------- |
| `npm run check`     | Lint, type check and tests   |
| `npm run lint`      | ESLint and Prettier          |
| `npm run typecheck` | TypeScript, without emitting |
| `npm test`          | Vitest                       |
| `npm run format`    | Rewrite files with Prettier  |

### Database tests

Forge SQL runs on TiDB, so the storage tests run against a real one. They are skipped locally unless
`TEST_DATABASE_URL` is set. CI always runs them.

```sh
docker run -d --name precedent-tidb -p 127.0.0.1:4000:4000 pingcap/tidb:v8.5.3
TEST_DATABASE_URL=mysql://root@127.0.0.1:4000/ npm test
```

## Deploy

```sh
forge login
forge register precedent   # first time only; writes app.id to manifest.yml
forge deploy
forge install              # choose Confluence, then your site
forge install              # choose Jira, to connect it to the same installation
```

To call Precedent from a coding agent, see [Connect an MCP client](docs/connect-mcp.md).

Confluence is the required product and Jira is optional. Both share one installation, and so one
decision database.

## Building on this

| To do this                             | Use                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| Know what a decision looks like        | `Decision` in `src/types/decision.ts`, described in [docs](docs/decision-record.md)    |
| Give the Rovo agent a tool             | Add `find-decisions` or `capture-decisions` to the agent's `actions` in `manifest.yml` |
| Read decisions from a resolver or page | `findDecisions({ text, scopeTag, status })` in `src/actions/find-decisions.ts`         |
| Load decisions from a page or issue    | `captureDecisions({ source })` in `src/actions/capture-decisions.ts`                   |
| Query storage directly                 | `DecisionStore`, then always `filterVisible` before showing results to anyone          |

Both actions return `{ error }` with a message that is safe to show when something goes wrong.

How extraction works, in short: a page or issue is split into numbered passages, a model cites the
passages that state decisions, and each record's ID is a hash of its source and passage. Running it
again on the same source updates records instead of duplicating them. See
[the LLM route](docs/llm-route.md) for the model choice and costs, and
[the demo script](docs/demo-script.md) for the story.
