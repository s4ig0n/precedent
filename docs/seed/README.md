# Seed content for the demo site

Create these in a Confluence space called **Engineering** and a Jira project of your choice. Copy
the text as written: the demo script refers to it.

Every Confluence page gets the label `decision`. Lines starting with **Decision:** are made with
Confluence's decision element: type `/decision`, then the text.

## Confluence

### ADR-1: Postgres is our primary database

Created by you. Label: `decision`.

> Status: Accepted, 12 August 2026
>
> We compared Postgres and MongoDB for orders, payments and inventory. Every one of these needs
> transactions across tables, and the team already runs Postgres in production.
>
> **Decision:** All transactional data is stored in Postgres. New services do not add MongoDB or
> another document database.
>
> Consequences: reporting reads from a Postgres read replica.

### ADR-2: No Redis in checkout

Label: `decision`.

> Status: Accepted, 3 October 2026
>
> Checkout price lookups are slow at peak. Redis was proposed as a cache. We cannot take on another
> stateful service this quarter: nobody is on call for it, and it would need its own failover plan.
>
> **Decision:** Do not add Redis to the checkout service. Cache price lookups in the existing Postgres
> `price_cache` table, with a five minute expiry.

### ADR-3: Public API style

Label: `decision`.

> Status: Accepted, 2 September 2026
>
> ~~**Decision:** The public API uses GraphQL.~~ (Type the decision, then strike it through.)
>
> Update, 20 November 2026: partners asked for something simpler to integrate with and cache. This
> replaces the GraphQL decision above.
>
> **Decision:** The public API is REST with JSON, versioned in the URL path (`/v1/`).

### Team offsite notes (not a decision page)

No label. This shows that ordinary pages are not indexed.

> We talked about maybe moving to Kubernetes next year, and whether to try a new on-call tool. No
> conclusions yet.

## Jira

Use any project. Give the first issue the label `decision`.

### Issue 1: Choose a queue for invoice jobs (label `decision`)

Add these as three separate comments, in this order:

1. "Decision: we will use RabbitMQ for invoice jobs."
2. "Any update on this?"
3. "We are reversing this. Invoice jobs will use SQS, because nobody can run RabbitMQ on call."

### Issue 2: Speed up checkout price lookups (the demo issue)

Description:

> Checkout is slow at peak. Add a Redis cache in front of the price service so price lookups come
> from memory instead of the database.

### Issue 3: Store order events in MongoDB

Description:

> Order events are awkward to model in tables. Move them to a MongoDB collection.

### Issue 4: Fix typo on the login page

Description:

> The login button says "Sing in". It should say "Sign in".
