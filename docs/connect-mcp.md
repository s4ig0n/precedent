# Connect an MCP client

Precedent exposes its tools through a `rovo:mcp` module, which any MCP client that supports
streamable HTTP and OAuth can call. The module and third-party client access are both in Preview.

## One-time site setup

1. Rovo must be activated on the site.
2. Deploy and install the app (see the [README](../README.md#deploy)).
3. Go to **admin.atlassian.com > Apps > Sites > your site > Connected apps > Precedent > Tools** and
   turn on the tools to expose. External access is off by default, and needs a site or organisation
   admin.

## Connect

1. Copy the UUID after `ari:cloud:ecosystem::app/` from `app.id` in `manifest.yml`.
2. Add this as a remote HTTP MCP server in your client:

   ```text
   https://mcp.atlassian.com/forge/<app-uuid>
   ```

3. Authenticate when prompted, choose the site where Precedent is installed, and approve.
4. Ask the client to call the Precedent hello world tool. It should answer "Precedent is connected."

## Tools

| Tool                | Use it to                                                               |
| ------------------- | ----------------------------------------------------------------------- |
| `check-plan`        | Check a plan or PR description before starting work. Send it as `text`. |
| `check-issue`       | Check a Jira issue by key, such as `PAY-7`.                             |
| `find-decisions`    | Look up what the team decided about a `topic`.                          |
| `capture-decisions` | Read one Confluence page or Jira issue and save its decisions.          |
| `hello-world`       | Check the connection.                                                   |

## Make an agent check before it builds

Add this to the agent's project instructions, such as `AGENTS.md`:

```text
Before you add a dependency, service or piece of infrastructure, or change architecture, call the
Precedent check-plan tool with your plan. If it reports a conflict, follow the decision and say which
one you followed, or stop and ask before going against it.
```

`forge logs` shows invocations and errors.

## If it does not work

- **Site missing from the consent screen:** the app is not installed there, or no tools are on.
- **A tool is missing:** turn it on in the admin page, then reconnect the client.
- **Product calls return 401 or 403:** tools run as the signed-in user, who may need to grant consent
  under [Connected apps](https://id.atlassian.com/manage-profile/apps).
- **Scopes changed:** run `forge deploy`, then `forge install --upgrade`, and reconnect.
