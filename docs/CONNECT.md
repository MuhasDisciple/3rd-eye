This is GPT Astra speaking for anthony.

# Connect an existing workflow

Choose **09 Gate** when a workflow already reads its own systems. Choose **08 Watch** for the shared Calendar, Stripe and Gmail workbook. They run independently. Workflow 10 exercises the same Gate code three times with simulated reads.

## Put a check before a consequential step

1. Import [09 Gate](../workflows/09-Gate.json) and save it in a trusted n8n project. Restrict callers to the intended workflows. It starts with Execute Sub-workflow Trigger and has no public webhook.
2. In a copy of your parent workflow, read the relevant provider record. Pass one object per case using the format below. Keep checks in a trusted node. Never let an incoming request choose the rules, expected values or case mapping.
3. Add [Execute Sub-workflow](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.executeworkflow/), select the saved workflow from the database and wait for completion. Leave error handling on Stop Workflow. If an upstream node emits no items, ensure the caller still raises a missing-data alert. A node with zero inputs cannot return a review.
4. Use an IF node with a Boolean condition. Require the expected case and revision from the parent as well as a clear, unexpired decision. For example, if the trusted node is named **Build checks**, use the expression below. Send the false branch to an internal reviewer. The true branch can continue the existing approval process.
5. After any delay or authorized correction, fetch the actual record again. Evaluate fresh evidence with the correct current revision. Keep provider permissions, approvals and duplicate prevention in the parent. A decision describes a read at a point in time. It cannot lock a record, guarantee delivery, authorize payment or authenticate its own inputs.

```js
{{ $json.route === 'clear' && $json.caseId === $('Build checks').item.json.caseId &&
   $json.revision === $('Build checks').item.json.revision &&
   Date.parse($json.validUntil) > Date.now() }}
```

### Example for an existing dispatch workflow

The Code node below runs once for each item. It assumes the previous step read a dispatch ticket by trusted ID. The approved target is fixed for this example. Map the ID, revision and owner from your trusted job registry in production. The observation time must be the actual read time from the adapter. Preserve it on retries.

```js
const ticket = $json;
return {json: {
  caseId: 'job-42', revision: '3',
  checks: [{key: 'assigned', source: 'dispatch', record: 'ticket-42',
    expected: 'team-west', maxAgeSeconds: 300}],
  observations: [{
    key: 'assigned', source: 'dispatch', record: ticket.id,
    caseId: ticket.jobId, revision: ticket.termsRevision,
    ok: ticket.readSucceeded === true && !ticket.error,
    actual: ticket.assignedTeam, proofId: ticket.readId, observedAt: ticket.readAt
  }]
}};
```

Open the **Rules** tab in the [dashboard](../3rd-Eye.html) for a four-check input with current fictional timestamps. [gate.json](../examples/gate.json) uses a fixed historical clock and expires by design.

| Input | Interpretation |
| --- | --- |
| caseId, revision, key, record, source, proofId | Case-sensitive identifiers up to 160 characters. Start with a letter or digit. Remaining characters may also include dot, underscore, colon, slash and hyphen. Use opaque IDs. |
| checks | 1–100 distinct keys. Each includes source, record, expected and maxAgeSeconds from 1 through 86,400. |
| observations | 0–200 records. Include one per key with matching source, record, case and revision. Supply ok as true, a proofId, an observedAt UTC timestamp ending in Z, and actual. |
| expected and actual | Same type. Use booleans, safe integers such as USD cents, or nonblank strings up to 512 characters. Exact equality only. |
| route | clear only when all checks verify. A reliable contradiction produces mismatch. Missing, duplicated, expired or malformed evidence produces unknown. Either requires review. Bad policy or unexpected keys stop execution. |
| validUntil | Earliest evidence expiration for a clear decision. Null for review. Each decision is stateless. |

## Automatic promise capture

[12 Autopilot](AUTOPILOT.md) runs independently of 07 and 08. It writes summaries and timers in its own Autopilot tab without requiring anyone to type promises into Jobs. Use 08 separately for checks against confirmed provider references.

## Use the shared workbook

1. Follow [Setup](SETUP.md) for 01 and 02. For offline configuration open **Workflows** in the dashboard or run `npm run connect` after cloning. Enter the private workbook URL once. The command writes a new ignored folder under `private/`. Only the workbook ID is retained. Import the configured files you need and bind credentials inside n8n.
2. Start with test accounts and a complete live test job from section 3 of Setup. In 08 attach Google Sheets to **Read workbook**, **Recheck workbook** and **Publish observations and findings**. Connect the four provider nodes exactly as in 03. Keep 02 and 03 unscheduled when using 08.
3. Execute 08 manually. It collects evidence, reads the workbook again and stops on changes to jobs, evidence or generated views. It uses the latest reviews and imports, then updates five tabs in one Sheets batch. A concurrent edit after the second read is still possible. Serialize runs and avoid editing during collection.
4. Check the **Review report** node's JSON and the Health tab. Download one JSON item or the single-item array and use **Open report** in the offline dashboard. This is a historical copy. Protect it like the underlying workbook. The Changes tab compares the immediately preceding Findings view with this scan. Increment terms_revision whenever a term, ID or account changes. The comparison trusts those revisions. Save reports privately for a longer history. The dashboard does not validate the authenticity of a file. The disputed total sums approved waiver amounts for mismatched fees. It is neither a net loss nor a recovered amount.
5. Use 04 to record a decision and 05 to search. Rerun Watch to refresh the queue. Workflow 06 can send a separate opt-in internal digest. Watch only previews it. If the preview fails after a write, check Health and Notices before retrying. Workflow 07 proposes candidates. A person must verify and enter their terms in Jobs.
6. Enable the five-minute Watch schedule only after reviewing the test output. Keep a single writer. If no complete live jobs remain, switch to 02 to audit the workbook. For partial sources use 09 with your own reads.

### Coverage limits

Polling can miss a deadline. The finalization check requires a matching USD fee mismatch, a draft with automatic advancement and a usable scheduled timestamp. It escalates within 30 minutes and asks for a new read once the time passes. A disappearing warning cannot establish that a hold was placed. Missing invoice lines, partial line lists, credits and discounts need manual reconciliation. Gmail checks one candidate and can establish only a matching SENT record. A failed search leaves dispatch unverified. No customer messages or financial changes are made by Watch or Gate.
