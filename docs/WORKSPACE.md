This is GPT Astra speaking for anthony.

# Connect a local n8n workspace

The workspace shows retained runs, recent failures and workflow versions. It reads only metadata for the workflows you choose. It does not modify them or retrieve their execution payloads. Provider verification is separate from workflow health.

## Prepare a local view

Use the full repository with Node.js 22 or later, Docker Desktop and a local container named `n8n`. This adapter targets n8n 3.7.6 with SQLite at `/home/node/.n8n/database.sqlite` and the container's built-in Node SQLite module. It depends on internal schema details that may change. Cloud, Postgres and remote Docker hosts are outside its scope.

Use a trusted single-user machine. Review the [read-only query](../workspace/read.cjs) and [Docker invocation](../workspace/monitor.cjs) before granting local Docker access. Other local processes may read the dashboard. Keep it on loopback and never expose it to the internet.

1. Run `docker exec n8n n8n list:workflow` to identify the workflows you want to monitor.
2. Run `npm run workspace:init -- FIRST_ID SECOND_ID` with your selected IDs. This creates a local folder named `private/` containing identity mappings and configured imports. It refuses to overwrite a workspace.
3. Run `npm run workspace`. Open [the dashboard](http://127.0.0.1:41731/). Stop with Ctrl+C. Run the same command again to reopen.

Keep `private/` outside Git, backups intended for sharing and cloud sync. The full repository is required. The standalone HTML demo has no Docker connection.

**Recovered** means the latest run succeeded after retained errors. **Older version** means that success used another workflow version. **Changed** means the original has changed since linking. Missing history can result from retention settings. Review the original before deciding on a remedy.

## Optional connected scan

The local view works without importing anything. The links to generated workflows require the following one-time setup.

1. Inspect the files in `private/import/`. Verify that none of their generated IDs exist in n8n. An ID collision could overwrite a workflow.
2. Copy this directory to a new temporary location inside the container. Use the [n8n CLI](https://docs.n8n.io/hosting/cli-commands/) to import the directory with `import:workflow --separate --input=/path/to/directory/`. This preserves the IDs. Retire the temporary copy after verification.
3. Publish the generated **09 Gate** and restrict callers to the trusted project. It has no webhook, schedule or provider writes. Leave **10 Trial**, **11 Connected workspace** and **13 Morning brief** manual.
4. Execute 11 and inspect **Review monitored runs**. The HTTP node contacts a private loopback route via Docker Desktop's host gateway. Its random path is stored in `private/reader.txt`. Treat the configured workflow and all execution dumps as private.

## Test provider evidence

The initial provider checks should be unverified. The [test fixture](../tests/workspace.test.cjs) and [matching code](../workspace/proof.cjs) describe one private self-test. For customer attendees and n8n Google OAuth, see [08 Watch](CONNECT.md).

**Google.** In `private/google.json`, enter the independently approved `terms` and a trusted `google` snapshot containing the original UTC `observedAt`, `event`, `searchHits` and `message`. The private appointment uses an ISO start string, matching organizer, confirmed status, transparent availability, no guests and no reminders. The Gmail adapter expects one matching message ID, SENT, To, Subject and internalDate. Only INBOX on that same message verifies the self-inbox check. This cannot establish delivery to another person. Browser refreshes never renew evidence. Repeat authorized Google reads before the 30-minute expiration.

**Stripe.** Use a fictional USD draft in a sandbox. Set invoice metadata `third_eye_case` to the case ID and `third_eye_ref` to the internal invoice reference. Put the approved identifiers in `private/stripe.json`. Replace the example values below.

```json
{
  "terms": {
    "invoiceId": "in_example",
    "lineId": "il_example",
    "testCustomer": "billing@example.com"
  },
  "stripe": null
}
```

Set `THIRD_EYE_STRIPE_CONFIG` to the path of a protected, single-profile Stripe CLI configuration with a test key. Prefer invoice-read-only access. Keep keys out of commands, workflows and Git. Run the local server with this environment and execute 11. It requests a [Stripe invoice read](https://docs.stripe.com/api/invoices/retrieve). Calls within five seconds may share a read.

The connector allows GET for one fixed invoice and rejects redirects and live-mode responses. It stores the invoice locally in `private/stripe.json`. A failed refresh invalidates the old observation. The browser reads the local snapshot. The connector cannot send, finalize or adjust an invoice. Verify a separate sandbox correction with a fresh scan.

## Stop

Stop the local server, unpublish the new Gate and retire only the generated workflows. Apply your retention policy to local records and revoke unused test credentials. The originals need no rollback.
