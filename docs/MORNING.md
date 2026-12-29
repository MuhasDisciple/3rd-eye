# Third Eye morning brief

This local update adds a personal review screen, prepared internal messages and a briefing in the output of 08 Watch. The screen never delivers a message, changes an invoice, calls a model or activates a schedule.

## Try the offline version

Open **Third-Eye-Morning.html** in a browser. The fictional example has two verified appointments, a disputed $150 fee and a completed job without a linked invoice. The clock is fixed so the deadline stays reproducible.

1. Select **Review draft** on the first card. Read and edit the text. Copying a draft puts plain text on the clipboard. Close the dialog to discard edits. The saved brief contains the generated drafts, excluding temporary edits.
2. Select **Simulate waiver**. The next fictional read verifies the fee, retires the timing warning and leaves the unbilled job open.
3. Select **Simulate linked invoice**. The all-clear appears only after the remaining check passes.
4. Use **Reset demo** to repeat. **Save brief** exports a private text summary. Protect any exported material containing case or customer information.

If a billing deadline passes during review, the copy button checks the current advice and blocks the outdated draft. In the connected view it also rereads the local workspace before copying. Close the dialog to see the updated brief. A completed job still missing an invoice link moves from pending to review at 24 hours, provided the report is still fresh. Check for an invoice created after the last scan.

## Add a promise without typing IDs

Select **Add a promise** under the brief. The example uses made-up records. For real records, import [15 Records](../workflows/15-Records.json), attach Google Calendar and the restricted Stripe key, run it manually and download the final node's JSON. Then choose **Load my calendar and invoices**.

1. Paste the message you sent, with the time you sent it. Plain rules look for a visit date, a waived charge and an invoice deadline. No AI is used. Conditional, negative or repeated wording is shown with the reason. Rules cannot judge intent, so nothing is ticked for you.
2. Confirm each promise. Pick the appointment, invoice and charge from the lists. The promised date and amount always come from you, never from the calendar or Stripe.
3. Read what will and will not be watched, confirm that the email belongs to that customer, then copy the row into the first empty row of **Jobs**. The screen does not write to the workbook. Watching starts at the next successful scan.

Watch now accepts a job with only an appointment or only an invoice. A job with an event ID but no promised date stops the scan with an error. Pasting into an actual Google Sheet and reading actual accounts through 15 have not been tested.

## Use a Watch report

For an isolated pilot, import [08 Watch](../workflows/08-Watch.json) into a new unpublished n8n workflow. Configure its workbook and restricted test credentials following [Connect](CONNECT.md). Avoid concurrent workbook writers. The local export is inactive. Importing a separate copy avoids overwriting existing credentials or edits.

After a confirmed workbook update the last node returns a `briefing` field alongside `cases`, `events` and a digest preview. The data includes prepared messages with `send` set to false. No new delivery node is included. Download the complete Review report item or a one-item JSON array. Open it with **Open report** in the morning brief. The browser recomputes freshness and urgency from the source findings. Get a new report to recheck a correction. Imported files never grant permission to act.

## Use the connected view

For an existing [local workspace](WORKSPACE.md), run `npm run workspace` and open [the morning page](http://127.0.0.1:41731/morning). It reads local snapshots and workflow history while visible. **Refresh brief** requests the latest local state. Only a new provider read can renew a provider timestamp. If Docker or n8n is offline, the page flags the missing history while displaying any remaining fresh provider checks. No original workflow is modified. The workspace self-test and the customer workbook are separate scopes.

To be greeted by name, set `THIRD_EYE_NAME` before you rebuild. Keep that build private. Rebuild with `node build.cjs`, then run `node --test`. The optional Docker smoke test uses a disposable container with simulated HTTP nodes. No credentials are needed for the offline demonstration.

New local workspaces also generate a private, manual **13 Morning brief** workflow. It reads the same fixed sources as 11 and checks the Gate receipt before showing the brief. Open **Read morning brief** after executing it. If a successful run predates the current version, the connector can compare HTTP query field names from saved versions. It does not retrieve the values of those fields. A changed field is a reason to review, not proof of a defect.

## Interpretation

- A disputed fee and its automatic finalization time are presented together. The deadline can elevate the issue without creating a second draft.
- A missing invoice link warrants a lookup before creating an invoice. A missing sent record does not prove non-delivery.
- Unknown, missing, expired or pending evidence prevents an all-clear. The brief covers only the selected inputs.
- Acknowledging a concern cannot close it. Only a later source check can verify the correction.
- Dashboard and workflow outputs can include sensitive evidence. Keep the configured imports, snapshots and generated messages private.
