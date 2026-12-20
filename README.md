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

## What it does

| Where            | What                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Jira issue panel | **Past decisions** shows the decisions an issue conflicts with, each with a reason and link |
| Rovo agent       | Checks the open issue, answers "what did we decide about X?", and indexes decision pages    |
| MCP tools        | `check-plan`, `check-issue`, `find-decisions` and `capture-decisions`, for coding agents    |

Decisions come from Confluence pages and Jira issues labelled `decision` or `adr`. Ask the agent to
"index our decision pages", or capture one page or issue by name.

## How it works

1. **Extraction.** A page or issue is split into numbered passages, a model cites the passages that
   state decisions, and each record's ID is a hash of its source and passage. Running it again
   updates records instead of duplicating them. Decisions recorded with Confluence's decision
   element are always kept, and struck-through ones are marked superseded.
2. **Checking.** The issue or plan is compared with every decision in force that the user can see.
   The model reports conflicts and related decisions with a reason. If the model is unavailable, a
   keyword match runs instead and only reports decisions as possibly related.
3. **Permissions.** Everything is read as the signed-in user, and every result is checked against
   its source before it is shown. A decision from a page someone cannot open never reaches them.

See [the LLM route](docs/llm-route.md) for the model choice and costs, and
[the decision record](docs/decision-record.md) for the stored shape.

| Code             | Purpose                                                    |
| ---------------- | ---------------------------------------------------------- |
| `src/extractor/` | Passages, model extraction, stable IDs, saving             |
| `src/checker/`   | Conflict check, keyword fallback, topic search             |
| `src/services/`  | Check, search and index, filtered to what the user can see |
| `src/actions/`   | Rovo actions and MCP tools                                 |
| `src/resolvers/` | Backend for the issue panel                                |
| `src/frontend/`  | The issue panel (UI Kit)                                   |
| `src/storage/`   | Forge SQL schema, migrations and queries                   |
