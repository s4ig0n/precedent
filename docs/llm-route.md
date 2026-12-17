# LLM route for decision extraction

**Choice: the Forge LLM API (`@forge/llm`), using the cheapest active model by default.**

Extraction runs in a backend function, needs structured output, and reads private team content. Prices
and limits below were checked on 16 December 2026.

## Comparison

|                         | Rovo agent                                                 | Forge LLM API                        | Remote model over egress                           |
| ----------------------- | ---------------------------------------------------------- | ------------------------------------ | -------------------------------------------------- |
| Callable from a backend | No. The bridge opens a chat and returns nothing to the app | Yes, `chat()`                        | Yes, `fetch`                                       |
| Structured output       | Not guaranteed                                             | Tool calls with a JSON schema        | Yes, depends on the provider                       |
| Where content goes      | Stays with Atlassian                                       | Stays with Atlassian                 | Leaves Atlassian, so it needs an egress permission |
| Runs on Atlassian       | Eligible                                                   | Eligible                             | Not eligible: non-analytics egress is ruled out    |
| Secrets to manage       | None                                                       | None                                 | An API key                                         |
| Who pays                | The customer, in Rovo credits                              | The app developer, on the Forge bill | The app developer, to the provider                 |
| Rough cost per document | $0.10 (10 credits at the $0.01 overage rate)               | $0.006 small model, $0.023 mid-size  | $0.001 for the same small model at list price      |

A remote model is the cheapest per token, but the saving is about half a cent per document. It is not
worth sending customer content outside Atlassian. Rovo is still the right front end for people asking
questions: it is only ruled out as the extraction engine.

## Cost notes

The estimate assumes 4,000 input tokens (instructions, a typical page and known decisions) and 1,500
output tokens. It is not a measurement. Each extraction logs its real token usage, so replace these
numbers once there is traffic.

| Forge model class  | Input per 1M | Output per 1M | Per document | 1,000 documents |
| ------------------ | ------------ | ------------- | ------------ | --------------- |
| Smallest (default) | $0.50        | $2.50         | $0.006       | $6              |
| Mid-size           | $2           | $10           | $0.023       | $23             |
| Largest            | $4           | $20           | $0.046       | $46             |

- **There is no free LLM allowance.** Usage goes on the app owner's monthly Forge bill.
- **Unpaid apps are capped at $1 an hour** across all sites and environments. That is about 170
  documents an hour with the default model, so a large first import has to be spread out.
- **Unchanged documents cost nothing.** A content hash is checked before the model is called.
- Other limits: 100 requests a minute per site, and 500,000 tokens a minute per site and model.

## How it is used

- The model is picked at run time from `list()`: the active one with the lowest price. This avoids
  hard-coding a model that is later retired.
- To try a larger model, set a Forge variable: `forge variables set PRECEDENT_MODEL <model-id>`, then
  redeploy.
- `temperature` is not sent, because current models reject it. Tool choice is left on automatic with
  an explicit instruction, because larger current models reject a forced tool.
- Model output is treated as untrusted. It must point at a numbered passage that exists in the
  source, and every field is validated before it is saved.
- Adding the `llm` module is a major version change, so existing installations need admin approval.

## Revisit this if

- extraction quality is poor on real pages with the default model (try a larger one first), or
- the hourly cap blocks a real import (a paid Marketplace licence lifts it in production).

## Sources

- [Forge LLM API](https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api/),
  [pricing](https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-pricing/)
  and [limits](https://developer.atlassian.com/platform/forge/limits-llm/)
- [Rovo bridge API](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/)
- [Rovo credits](https://support.atlassian.com/rovo/docs/rovo-usage-limits/)
- [Runs on Atlassian](https://developer.atlassian.com/platform/forge/runs-on-atlassian/)
