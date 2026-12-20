# Decision record

The record every part of Precedent reads and writes. The type lives in
[`src/types/decision.ts`](../src/types/decision.ts); change both files together.

| Field         | Type                                                       | Notes                                                                                  |
| ------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `id`          | string                                                     | 64 hex characters derived from the source and its wording. Treat it as opaque.         |
| `statement`   | string                                                     | What was decided, as one self-contained sentence.                                      |
| `rationale`   | string                                                     | Why. Empty string when the source gives no reason.                                     |
| `owner`       | string or null                                             | Atlassian account ID, not a display name. Defaults to the author of the source.        |
| `date`        | string                                                     | `YYYY-MM-DD`. The date stated in the source, otherwise the day the source was written. |
| `scopeTags`   | string[]                                                   | Lowercase kebab-case topics, sorted and unique. May be empty.                          |
| `status`      | `active`, `superseded` or `contested`                      | See below.                                                                             |
| `sourceUrl`   | string                                                     | Opens the source page or comment.                                                      |
| `sourceTitle` | string                                                     | Page title, or `KEY: summary` for an issue. Use it to cite the source by name.         |
| `sourceType`  | `confluence_page`, `confluence_decision` or `jira_comment` | `confluence_decision` is an explicit decision item; `confluence_page` is prose.        |
| `supersedes`  | string, optional                                           | ID of the earlier decision this one replaces. Absent when there is none.               |

## Status

- `active`: in force. Check new plans against these.
- `superseded`: replaced or reversed. Keep it as history and do not enforce it.
- `contested`: recorded, but the source shows unresolved disagreement. Warn, do not block.

When a decision names another in `supersedes`, the older record becomes `superseded`. That is final:
processing the older source again does not bring it back.

## Example

```json
{
  "id": "5f0c1e0b8f0d7c5a4f6e2b9d3a1c8e7f5f0c1e0b8f0d7c5a4f6e2b9d3a1c8e7f",
  "statement": "Do not add Redis to the checkout service; use the existing Postgres cache table.",
  "rationale": "The team cannot take on another stateful service this quarter.",
  "owner": "5b10ac8d82e05b22cc7d4ef5",
  "date": "2026-10-03",
  "scopeTags": ["caching", "checkout", "redis"],
  "status": "active",
  "sourceUrl": "https://example.atlassian.net/wiki/spaces/ENG/pages/123/Checkout+caching",
  "sourceTitle": "ADR-2: No Redis in checkout",
  "sourceType": "confluence_decision"
}
```

## Rules for consumers

- Show `sourceUrl` wherever a decision is shown, so people can check it.
- Resolve `owner` to a display name at render time. Names are not stored.
- A decision can come from a restricted page. Only show a user decisions whose source they can open.
