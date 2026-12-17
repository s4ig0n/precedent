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
