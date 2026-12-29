This is GPT Astra speaking for anthony.

# Start a morning promise brief

[12 Autopilot](../workflows/12-Autopilot.json) uses AI to identify commitments in approved outgoing email and record them for review. The owner does not need to write or approve individual entries. It can run on its own, even when the Jobs tab is empty. The active workflow runs on the n8n host. The offline dashboard can be closed.

## One-time setup

1. Choose a private Google spreadsheet and create an empty tab named **Autopilot** with at least 1,000 rows and 12 columns. An existing 01 workbook is suitable. Use one trusted mailbox, one workflow writer and one time zone per ledger. Give only authorized staff access to the sheet.
2. Import 12 into n8n. In **Settings**, enter the spreadsheet URL, the business time zone and the desired local morning hour from 0 through 23. The defaults are America/New_York and 8. The first successful scan at or after that hour saves the day's brief, including a late start after downtime.
3. Choose the mail scope. **ThirdEyeAI** only reads individual Sent messages carrying that Gmail user label. Apply it to approved test messages. **ALL_SENT** is the optional mailbox-wide mode for a dedicated, authorized business mailbox. It processes recent Sent messages without any per-message label. Never switch the connected mailbox, scope or time zone on a populated ledger.
4. Bind Gmail OAuth to **Mailbox labels**, **Recent sent mail** and **Read approved mail**. Bind Sheets OAuth to **Read ledger**, **Recheck ledger**, **Publish ledger** and **Save receipt**. Bind the OpenAI credential to **Write promises**. Configure **Notify operator** only for authorized internal delivery. Keep credentials in n8n.
5. Review the [data handling](#data-handling) below. Set **enableAI** to true only after the organization authorizes the selected processing and associated costs. Leave **enableSending** false. Run **Test manually** with fictional messages. Inspect C1, the source links, open commitments and any coverage warnings. A second run should skip the same IDs.
6. Optionally set **operatorEmail** to one approved internal address and enable **enableSending**. The address is set by the operator. Email content and AI output cannot choose it. Manual executions can also send. A preview already generated today does not send a second morning brief when sending is enabled.
7. Save and [publish the workflow in n8n](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.scheduletrigger/). Keep the host awake and serialize executions. Check B1 after two 15-minute intervals. Configure an independent n8n failure notification or uptime monitor. The workflow cannot report an outage while its host is offline.

## What the owner sees

The first three open items appear in the brief. Every tracked item remains visible in the ledger. For example, a message saying “I will send the quote tomorrow at 10 am. We will call Friday at 4 pm.” can create two independent rows. Under the default settings, an open 10 am commitment enters the two-hour warning window at 8 am local time. A scan after 10 am reports it as past due and unverified. The source may still show it was fulfilled.

| Location | Meaning |
| --- | --- |
| B1 | Last scan timestamp in UTC. Treat the report as stale after 30 minutes. |
| C1 | Current brief and coverage warnings |
| D1 and E1 | Morning brief and business date, retained until the next morning |
| I1 | Latest internal notification reservation or Gmail acceptance ID |
| A–K, starting at row 3 | Generated rows with AI summary, deadline, source quote, message link, stage and record type |
| L, starting at row 3 | Optional operator closure. After checking the evidence, enter `close m1.1` using that row's actual ID. Clear the cell to reopen. Closing does not certify performance. |

Enable text wrapping in C1 and D1. Use filter views without reordering or deleting ledger rows. A1–K1 and A2–K2 hold system metadata and headings. Protect A–K from manual edits. Keep personal identifiers, credentials and customer records out of this repository.

## What is automatic

- Every 15 minutes, the workflow checks for unseen messages and reevaluates existing deadlines. No new mail or model call is required for a timer change. One email can yield multiple AI-written actions with separate IDs. A message with no detected action also gets a receipt to prevent repeat processing.
- The model must supply continuous quotes. The code checks those quotes against the submitted text. A literal deadline must occur in the quote. A deterministic parser supports explicit UTC timestamps and a date, weekday, today or tomorrow paired with a clock. Repeated or skipped local hours, unsupported formats and dates without times require review. A valid quote cannot guarantee correct interpretation or prove the model found every promise.
- With delivery enabled, one internal email covers the morning brief and any new warnings in that run. Additional warnings are eligible when a promise first enters the two-hour window or passes its deadline. The workflow reserves up to 20 new warnings per scan before attempting delivery. Gmail acceptance does not prove inbox placement. This workflow cannot email customers on the basis of the extracted records, place holds, change invoices or modify calendars.
- The AI ledger tracks unverified commitments. It does not assume a subsequent reply means the promise was fulfilled. [08 Watch](CONNECT.md) separately checks approved terms and independent provider IDs. Autopilot does not fabricate those IDs or promote model output to verified Jobs.

## Data handling

Gmail supplies message metadata and selected MIME fields to n8n. The extractor takes readable plain text, removes common reply and signature markers, ignores file attachments and sends up to 8,000 characters per eligible message to OpenAI with storage disabled in the request. Text can contain private data, signatures or earlier correspondence. Header fields and message IDs are excluded from the model request. Process only material authorized for this use. The sheet contains quotes, summaries and links. Optional mail contains AI summaries and status information. Use an approved internal recipient and review retention for all providers.

## Pilot limits and recovery

- The listing covers the first 500 matches in seven days and up to 10 unseen messages per scan. A backlog or a second Gmail page triggers a warning. A busy mailbox can exceed these limits. Use a narrower authorized scope for such pilots. HTML-only bodies and unsupported parts can require manual inspection. Rejected quotes or truncated text get a review row. The workflow can miss promises, including promises outside the selected mailbox.
- Mail listing errors, unreadable batches and failed AI requests produce coverage warnings while existing timers continue when Sheets is available. An unprocessed batch is eligible for retry, potentially incurring additional charges. Repeated failures can obstruct later messages. Check the provider and the stalled batch before trusting coverage.
- The workflow reads the ledger twice and stops on conflicting changes. Google Sheets has no transaction spanning the second read, publication and Gmail. Never overlap runs. If I1 shows a reservation without a receipt, compare Gmail Sent with the ledger before taking further action. A reserved stage is suppressed on retry to avoid duplicate mail. A later notice can replace the latest receipt. Use an independent log if an audit trail of every delivery is required.
- Capacity is 998 rows, including empty-message receipts. At 900 rows, plan an archive. At capacity, existing timers continue but new items cannot be added. Pause the schedule, back up the entire tab privately, retain open rows and all receipts from the last eight days, preserve the two header rows, and update F1 to the retained data-row count. Preserve each closure with its row. Review the next manual scan with sending disabled before resuming.
- To stop, unpublish the workflow. Revoke unneeded credentials and handle the private ledger under the organization's retention policy. The published repository includes no connected account, activated schedule or customer data.

## Verification

Run `node build.cjs` and `node --test`. The Autopilot tests execute the exported JavaScript with simulated Gmail, model and Sheets responses. These tests do not establish provider availability, model accuracy, live n8n scheduling or successful mailbox delivery.
