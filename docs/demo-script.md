# Demo script (4:30)

**The story:** a team made decisions months ago. New work keeps going against them, because nobody
remembers and coding agents never knew. Precedent reads the decisions where the team already writes
them, and checks new work against them in Jira, in Rovo and inside a coding agent.

**Before recording:** create the [seed content](seed/README.md), run "Index our decision pages" once,
and connect the coding agent to the MCP server. Use a clean browser profile at 1440 x 900, with the
sidebar collapsed.

## 0:00 to 0:25 · The problem

**Screen:** the Engineering space, with the three ADR pages in the sidebar. Open ADR-2: No Redis in
checkout, and point at the decision and its date.

**Say:** "Teams make good decisions and then lose them. This one, from 3 October, says no Redis in
checkout, because nobody can run it on call. Two months later someone files a ticket to add Redis.
And when a coding agent picks it up, it has never seen this page."

## 0:25 to 1:10 · Indexing

**Screen:** open Rovo, choose the Precedent agent, and click the starter "Index our decision pages".
Wait for the answer that reads the labelled pages and the decision issue.

**Say:** "Precedent reads pages and issues labelled decision or ADR, as you, so it only sees what you
can see. A model picks out the passages that state decisions, and each one is saved with its reason,
owner, date and a link back to the exact page."

**Screen:** ask "What did we decide about the public API?"

**Say:** "It knows that the GraphQL decision was struck out and replaced by REST in November, so it
answers with the current rule and shows the old one as history."

## 1:10 to 2:10 · The Jira issue panel

**Screen:** open issue 2, "Speed up checkout price lookups". The **Past decisions** panel is open on
the right and shows the conflict with ADR-2, its reason and the link.

**Say:** "Here is the ticket. Before anyone writes code, the issue itself says it conflicts with
ADR-2, explains why in one sentence, and links to the page. That is a five second read instead of a
week of work that gets rejected in review."

**Screen:** click the ADR-2 link to show it opens the page. Go back. Open issue 4, "Fix typo on the
login page", and show "No conflicts with the 6 decisions on record."

**Say:** "And it stays quiet when there is nothing to say. A typo fix is just a typo fix."

**Screen:** open issue 3, "Store order events in MongoDB", to show the conflict with ADR-1.

## 2:10 to 2:40 · Asking the agent in Jira

**Screen:** on issue 2, open Rovo and ask "Check this issue against past decisions".

**Say:** "The same check is a Rovo action, so anyone can ask from wherever they are, and the agent
picks up the issue they are looking at."

## 2:40 to 4:00 · A coding agent with Precedent

**Screen:** a terminal in a small checkout repository, with the coding agent connected to Precedent
over MCP. Show the one line in `AGENTS.md` asking it to check plans with Precedent.

**Say:** "Now the part that matters most as agents write more of our code. This agent is connected to
Precedent's MCP server. Its only instruction is to check its plan before it builds."

**Screen:** give it issue 2's task: "Checkout is slow at peak. Add a caching layer for price lookups."
Show it calling `check-plan` with a plan that adds Redis, the conflict coming back, and the plan
changing to the Postgres `price_cache` table, citing ADR-2.

**Say:** "Its first plan adds Redis. Precedent answers that this conflicts with ADR-2 and why. The
agent changes course and uses the Postgres cache table the team agreed on, and says which decision
it followed. Nobody had to catch it in review."

## 4:00 to 4:30 · Close

**Screen:** the three surfaces side by side: the issue panel, Rovo, and the agent's plan.

**Say:** "Precedent turns the decisions your team already writes down into something every new
ticket and every coding agent checks against. It runs entirely on Forge, it reads as you, and it
never shows a decision from a page you cannot open."

## Recording notes

- Record each part for real and cut the waiting. Do not stage tool output.
- Rehearse the coding agent part five times. If its first plan does not pick Redis, make the task
  wording more specific, and keep it the same for the recording.
- If the model is slow during recording, the panel shows a short checking state. Cut it, do not
  speed it up.
- Keep the issue panel open in the Jira issue view before recording, so it loads with the page.
