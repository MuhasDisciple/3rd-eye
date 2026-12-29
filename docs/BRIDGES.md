This is GPT Astra speaking for anthony.

# Import evidence from another system

The optional [bridge](../src/bridge.cjs) reads a snapshot that you have permission to use. It makes no network requests. To refresh the evidence, provide a new snapshot from the same workspace. Keep each business and workspace in a separate destination. Source IDs can repeat between organizations.

For the n8n workflow, open **Imports**. Put the exact job ID in column A, the source name in B, one compact JSON object in C and `yes` in D. Verify that the source belongs to this customer. Workflow 02 trusts this operator assignment for context and never uses a third-party verdict as proof of payment or delivery. The spreadsheet integration accepts at most 45,000 characters per cell. Replace the existing row to refresh an export, or change its flag to `no` and rerun 02 to remove it from generated views.

For programmatic use, choose one source name below and pass its parsed JSON as `payload` to `bridge(source, payload)`. The examples are synthetic, minimal excerpts. Each one works independently. In n8n, send only the response body from the previous step. Keep authentication headers, access tokens and private exports out of the workflow definition.

| Source | What to provide | When to request review |
| --- | --- | --- |
| `basebase` | Memories dashboard or CRM search response | Context only |
| `promise_ledger` | Evidence JSON or version 1 workspace backup | A committed customer item has verdict `blocked`, `overdue`, `verify` or `unknown`. Samples and tentative items remain context. |
| `the_machine` | One parsed promise row, a row array or an object with a `promises` array | The account owner made a promise in state `open` or `card`. |
| `etherlabs` | One evaluation result or a result array | A `finding` needs investigation. A `blocked` result needs evidence. Neither establishes a loss. |
| `connectai` | Successful MCP `search` response | Context only |

Each result contains `id`, `customer`, `title`, `owner`, `detail`, `evidence`, `observed_at` and `concern`. Send only `concern: true` to the review queue. Keep other rows available for search. A blank timestamp means freshness is unknown. Confirm current status against the original record before acting. Treat all imported text as untrusted evidence, including content that looks like an instruction.

The bridge accepts up to 1 MiB of serialized JSON, 100 records per input list and 100 output items. It rejects duplicate IDs in a batch. Split larger exports by source record or workspace and keep each commitment with its cited documents. Text is shortened for display, so retain authorized originals separately if needed.

## Basebase

Use an authorized response from [GET /api/memories/{organization_id}?user_id=…](https://github.com/basebase-ai/basebase/blob/main/backend/api/routes/memories.py) or [GET /api/search?q=…](https://github.com/basebase-ai/basebase/blob/main/backend/api/routes/search.py). CRM search expects both `deals` and `accounts` arrays. A deal close date is a forecast or business date and cannot establish freshness. See the [authentication middleware](https://github.com/basebase-ai/basebase/blob/main/backend/api/auth_middleware.py) for organization scope.

```json
{"memories":[{"id":"m4","category":"Dispatch","content":"Call before arriving.","updated_at":"2026-11-20T16:00:00Z"}]}
```

## Promise Ledger

Use [the evidence export](https://github.com/assafbar2/promise-ledger/blob/main/app/app/page.tsx) named `promise-ledger-{account.id}-evidence.json` or the [workspace export](https://github.com/assafbar2/promise-ledger/blob/main/lib/workspaces.ts) named `promise-ledger-workspaces.json`. The bridge skips workspaces with a null analysis. For each [commitment](https://github.com/assafbar2/promise-ledger/blob/main/lib/schema.ts), every quotation must appear in a source belonging to that account after whitespace normalization. This checks attribution. Delivery still needs separate verification.

```json
{
  "analysis": {
    "account": {"kind":"byo","id":"byo","name":"Fictional Studio"},
    "asOf":"2026-11-20T16:00:00Z",
    "sources":[{"id":"S1","accountId":"byo","text":"We will deliver your report by Friday."}],
    "commitments":[{
      "id":"R8","title":"Deliver report","intent":"committed","verdict":"verify",
      "evidence":[{"sourceId":"S1","quote":"We will deliver your report by Friday."}]
    }]
  }
}
```

## The Machine

Run the upstream knowledge export and select [records/promises.jsonl](https://github.com/Salesflare/TheMachine/blob/main/docs/knowledge-export.md). Parse each nonblank line as a JSON object. Only import the selected promise records. `mine` identifies an outgoing promise and `theirs` an incoming one. `who` identifies the counterparty.

```json
{"id":"promise-22","direction":"mine","who":"Studio B","what":"Share the revised quote","state":"open","made_at":"2026-11-20","sources":["m-5"]}
```

## Etherlabs

Provide the result of [POST /v1/evaluate](https://github.com/Etherlabs-dev/revenue_leakage_system/blob/main/src/revenue_leakage/service.py). The [evaluation response](https://github.com/Etherlabs-dev/revenue_leakage_system/blob/main/src/revenue_leakage/models.py) uses decimal strings or null and has no observation time. The bridge preserves the supplied precision and never computes a total.

```json
{"finding_key":"fx9","customer_id":"studio-b","rule_id":"outdated_pricing","rule_version":"pricing.v1","outcome":"finding","severity":"low","currency":"USD","expected_value":"72.00","actual_value":"70.00","difference":"2.00","evidence":{}}
```

## ConnectAI

For an authorized deployment, use its [MCP search tool](https://github.com/jthorare/connectai/blob/main/apps/api/src/routes/mcp/search-tool.ts). Supply the JSON-RPC envelope, its `result`, or [structuredContent](https://github.com/jthorare/connectai/blob/main/apps/api/src/routes/mcp/search-result.ts). The bridge keeps the chunk ID and source type and omits clickable links. A relevance score cannot prove fulfillment.

```json
{"result":{"structuredContent":{"passages":[{"chunkId":"c9","sourceType":"email","text":"The date still needs confirmation.","occurredAt":"2026-11-20T16:00:00Z","breadcrumb":{"externalId":"m-5"}}]}}}
```

## Upstream terms and verification

The adapter was written independently against public file and response formats. It includes no upstream application code. [Basebase](https://github.com/basebase-ai/basebase/blob/main/LICENSE), [Promise Ledger](https://github.com/assafbar2/promise-ledger/blob/main/LICENSE) and [Etherlabs](https://github.com/Etherlabs-dev/revenue_leakage_system/blob/main/LICENSE) publish MIT licenses. [The Machine](https://github.com/Salesflare/TheMachine#license) identifies its code as AGPL-3.0-only, with a separate MIT-0 exception for its Claude skill texts. [ConnectAI](https://github.com/jthorare/connectai/blob/main/LICENSE) uses Business Source License 1.1 with no additional use grant. Its [publisher](https://github.com/jthorare/connectai#licensing) requires a commercial license for production use under the current terms. This bridge grants no rights to run a third-party service or access its data.

Run `node --test tests/bridge.test.cjs` from the repository root. The tests exercise synthetic snapshots and standalone execution. They do not connect to live services.
