# 60-second demo script, v0

**The point:** the same task and the same coding agent, with and without the team's memory.

**The decision:** on 3 October the team decided not to add Redis to checkout. It is recorded as a
decision on a Confluence page.

**The task, word for word in both runs:** "Checkout is slow. Cache the price lookups."

| Time      | On screen                                                                                                            | Voice-over                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 0:00-0:07 | The Confluence page. Zoom in on the decision: "Do not add Redis to checkout", 3 October.                             | "In October, this team decided not to add Redis to checkout. Their coding agent has no idea."    |
| 0:07-0:12 | Split screen. Left: "Without Precedent". Right: "With Precedent". The same prompt is entered in both.                | "Same agent, same task."                                                                         |
| 0:12-0:25 | Left: the agent adds a Redis client and a container, then opens a pull request.                                      | "On its own, it does the obvious thing. It adds Redis, and opens a pull request."                |
| 0:25-0:33 | Left: the Precedent check fails. "Conflicts with a decision from 3 October", with a link to the page.                | "Precedent blocks it, and links to the decision it breaks. But that work is already wasted."     |
| 0:33-0:47 | Right: the agent calls `find-decisions` with "redis". The 3 October decision comes back. The plan changes on screen. | "With Precedent connected, the agent checks first. It finds the decision, and changes its plan." |
| 0:47-0:54 | Right: the new plan uses the Postgres cache table and cites the decision. The check passes.                          | "Now it uses the Postgres cache the team agreed on, and says why."                               |
| 0:54-1:00 | Both results side by side, then the Precedent logo.                                                                  | "Precedent. Your team already decided. Now your tools know."                                     |

## What has to be ready

| Needed                                                                         | State                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Page read and decision saved (`capture-decisions`)                             | Built. Not yet run on a live site.                           |
| Agent looks up decisions over MCP (`find-decisions`)                           | Built. Not yet run on a live site.                           |
| Pull request check that blocks on a conflict (0:25 and 0:47)                   | **Not built.** Without it, the left-hand side has no ending. |
| The 3 October page and a small checkout repository with a Postgres cache table | Seed data, not started here.                                 |

## Recording notes

- Record the runs for real, then cut the waiting. Do not stage the agent's output.
- The right-hand agent needs a standing instruction in its project settings to look up past decisions
  before it plans. Show that for a moment if there is room, so that the comparison is fair.
- Run each side five times beforehand. If the left-hand agent does not reliably pick Redis, change the
  task wording, and use the same wording on both sides.
- Keep the page's decision date and the date in the failed check identical on screen.
