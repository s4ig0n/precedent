# Codegeist plan

Deadline: **Tue 22 Dec, 12:00 PT**. Feature freeze: **Mon 21 Dec, 18:00 PT**. Submit by Tue 10:00 PT
to leave two hours of slack.

Each increment ends with `forge deploy` and, when scopes changed, `forge install --upgrade` on the dev
site, then a check on the live site. If an increment is not working on the site by its end time, cut
it and move on.

## Timeline (all times PT)

| When          | Increment                                                                                      | Done when                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Sun afternoon | **0. Base app live.** Register, deploy, install in Confluence and Jira. Seed the site.         | `hello-world` answers in Rovo and from the coding agent. Tables are created. |
| Sun evening   | **1. Indexing.** Find pages and issues labelled `decision` or `adr` and store their decisions. | Running the index on the seed space stores every seeded decision once.       |
| Sun night     | **2. Conflict check and Rovo actions.** Check an issue or a plan against stored decisions.     | In Rovo, "check this issue" cites ADR-2 on the Redis issue.                  |
| Mon morning   | **3. Jira issue panel.** Shows conflicts on the issue itself.                                  | Panel shows the ADR-2 conflict, and "no conflicts" on the typo issue.        |
| Mon midday    | **4. MCP tools.** Check and search from the coding agent.                                      | The coding agent finds ADR-2 and changes its plan, recorded once end to end. |
| Mon afternoon | Hardening on the seeded site. Fix only what the demo touches.                                  | Full demo run twice in a row with no fixes in between.                       |
| **Mon 18:00** | **Feature freeze.**                                                                            |                                                                              |
| Mon evening   | Rehearse and record the demo.                                                                  | A usable take under five minutes.                                            |
| Tue 08:00     | Edit video, finish the Devpost text, screenshots.                                              |                                                                              |
| **Tue 10:00** | **Submit.**                                                                                    |                                                                              |

## Cut list, in order

1. Teamwork Graph and the Marketplace listing: not started, and stay that way unless everything else is
   frozen early.
2. Indexing Jira comments in bulk. Single issues can still be captured on request.
3. The keyword fallback's wording polish. It must exist, but it can be plain.
4. The issue panel's related-decisions section. Conflicts alone are enough.

## By hand, and when

| When          | What                                                                                                  | Time   |
| ------------- | ----------------------------------------------------------------------------------------------------- | ------ |
| Now           | Log in to Forge in the terminal tab I opened, with an Atlassian API token.                            | 2 min  |
| Now           | Tell me the dev site URL, such as `your-site.atlassian.net`.                                          | -      |
| Now           | Check Rovo is on for the site: Ask Rovo should appear in Confluence.                                  | 1 min  |
| Sun afternoon | Approve the install prompts, and the major-version upgrade if one appears.                            | 2 min  |
| Sun afternoon | Create the seed pages and issues in [docs/seed](seed/README.md).                                      | 20 min |
| Sun afternoon | Turn on the MCP tools: admin.atlassian.com, Apps, Sites, your site, Connected apps, Precedent, Tools. | 2 min  |
| Sun afternoon | Connect the coding agent (docs/connect-mcp.md) and approve the sign-in.                               | 3 min  |
| Mon morning   | Open the panel on a seed issue and click **Allow access** the first time.                             | 1 min  |
| Mon evening   | Record the demo.                                                                                      | 1-2 h  |
| Tue morning   | Submit on Devpost: video link, text, repository link.                                                 | 30 min |

## Decisions already made

- **Storage is Forge SQL**, not the key-value store. It is a Forge storage option, it is built and
  tested against the same engine, and it can search.
- **Reads as the user, always.** Every result is filtered to sources the viewer can open, so a
  decision from a restricted page never reaches someone who cannot see that page.
- **The model is the Forge LLM API.** Content stays inside Atlassian, there are no keys to manage, and
  the app keeps its Runs on Atlassian eligibility. When the model is unavailable, a keyword match
  still runs and says that it is a keyword match.
- **Coding agents' PRs are checked through MCP**: the agent sends its plan or PR description to
  `check-plan` before opening the PR. No GitHub integration.
