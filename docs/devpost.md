# Devpost submission draft

## Name

Precedent

## Tagline

Your team already decided. Precedent makes sure new tickets and coding agents know it.

## Inspiration

Every team we have worked on has the same problem. A decision gets made carefully, with a good
reason, and written up in Confluence. Months later a ticket arrives that quietly undoes it, and
nobody notices until review, or until production. Coding agents make this worse. They are quick and
confident, and they have never read the page where the team said no.

## What it does

Precedent is decision memory for software teams, built on Forge.

- **Collects decisions where teams already write them.** It reads Confluence pages and Jira issues
  labelled `decision` or `adr`, including Confluence's decision element, and saves each decision
  with its reason, owner, date, status and a link to the source.
- **Flags conflicts on the Jira issue.** A Past decisions panel on every issue lists the decisions it
  conflicts with, each with a one sentence reason and a link. When nothing conflicts, it says so.
- **Answers in Rovo.** The Precedent agent can check the issue you are viewing, answer "what did we
  decide about caching?", and index new decision pages.
- **Keeps coding agents in line.** The same checks are exposed as MCP tools, so an agent can call
  `check-plan` before it builds, and change its plan when it would break a decision.

## How we built it

- **Forge** for everything: a `rovo:agent` with five actions, a `rovo:mcp` server exposing the same
  actions as tools, a UI Kit `jira:issuePanel`, and Forge SQL for storage.
- **Forge LLM API** for both extracting decisions and judging conflicts. The model replies through a
  tool with a fixed shape, and only cites numbered passages from the source, so every saved decision
  points at real text. If the model is unavailable, a keyword match runs instead and only labels
  decisions as possibly related, never as conflicts.
- **Stable records.** Each decision's ID is a hash of its source and passage, so indexing the same
  page again updates it instead of duplicating it. Unchanged pages skip the model entirely.
- **Permissions first.** Content is read as the signed-in user, and every result is checked against
  its source before it is shown, so a decision from a restricted page never reaches someone who
  cannot open that page. The same filter applies to the decisions shown to the model.
- TypeScript throughout, with unit tests and storage tests that run against TiDB, the engine behind
  Forge SQL, in CI.

## Challenges we ran into

- Telling a decision apart from discussion. "We should maybe look at Kafka" is not a decision, and a
  reversal three comments later replaces the first one. We had the model cite passages rather than
  rewrite them, and treated struck-through decisions as superseded.
- Getting the check to stay quiet. A conflict checker that flags everything gets ignored, so it
  reports conflicts only when the proposal goes against a decision, and lists related ones
  separately.
- Making re-indexing safe. Edited pages, deleted passages and pages someone else cannot see all had
  to be handled without losing or leaking decisions.

## Accomplishments that we are proud of

- One check, three places: the Jira issue, Rovo and a coding agent all use the same code path.
- A coding agent that changes its own plan because of a decision made months earlier, without anyone
  reviewing it.
- No external services, no keys to manage, and no data leaving Atlassian.

## What we learned

The hard part of decision memory is not storage. It is trust: links to the source, honest labels
when the model is unavailable, and never showing someone a decision they are not allowed to see.

## What's next

- Check pull requests directly, alongside the plan an agent sends.
- Use Teamwork Graph to link decisions to the services and people they affect.
- Let teams confirm or dismiss a flagged conflict, and learn from it.
- A Marketplace listing.

## Built with

Atlassian Forge, Rovo, Forge LLM API, Forge SQL, UI Kit, TypeScript, Model Context Protocol, Vitest

## Try it

- Repository: (add the GitHub URL)
- Demo video: (add the link)
- Installation link: (add after `forge install`, from the developer console)
