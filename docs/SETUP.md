This is GPT Astra speaking for anthony.

# Set up a 3rd Eye pilot

This guide covers provider verification using approved job records. For automatic capture from sent email, follow the [Autopilot setup guide](AUTOPILOT.md). Autopilot runs independently of the review queue.

For the verification pilot, start with a spreadsheet and an n8n workspace. Use one private workbook per company and one trusted group per workbook. Everyone with access to the workbook can see the records in it. Use fictional data throughout setup.

## 1. Create the review queue

1. Download [01-Setup.json](../workflows/01-Setup.json) and [02-Monitor.json](../workflows/02-Monitor.json). For each file, open a new n8n workflow and choose **Import JSON** in the [workflow menu](https://docs.n8n.io/workflows/export-import/). Keep both unpublished.
2. In 01, select **Create a new spreadsheet**. Attach a [Google Sheets OAuth2 credential](https://docs.n8n.io/integrations/builtin/credentials/google/). Run once. Each run creates a new file in that account. Open **Copy this workbook URL**, copy `spreadsheetUrl` and verify the document's sharing settings.
3. In 02, paste that link in **Workbook**. Set the same credential on **Read workbook** and **Refresh the audit**. Execute manually. The final node should show two jobs and five open alerts.
4. Open **Alerts** and locate `JOB-104:fee`. Compare the corresponding **Findings** entry with the approved promise in **Jobs**. Check **Health** for the audit time. The sample clock stays fixed in June 2026 so the example remains repeatable.

**Try a change.** In **Imports**, set the `the_machine` row's `enabled` value to `no` and run 02 again. The imported concern disappears, leaving four alerts. Change it back to `yes` to restore the original case.

## 2. Monitor missed billing with Sheets alone

Use a fresh workbook for an actual pilot. Set every sample **Imports** flag to `no` and both sample **Jobs** modes to `off`. Leave the headers and tab order intact. Format new input rows as plain text before entering anything, especially dates, timestamps and IDs.

Add the following fictional row to **Jobs** to exercise the 24-hour billing rule. Leave all other fields blank. Keep 06 disabled throughout this test.

| Column | Example |
| --- | --- |
| job_id | TEST-201 |
| mode | live |
| customer | Sample Workshop |
| owner | Billing |
| terms_revision | 1 |
| promise | Invoice the completed installation. |
| source | Signed work order 201 |
| customer_email | billing@example.com |
| billable_completed_at | 2026-06-07T15:00:00Z |

Run 02. For a completion more than 24 hours ago, the operator should see **Completed billable work has no linked invoice after 24 hours.** This identifies a missing reference. Check for bundled or exempt work before invoicing. Entering an invoice ID without fresh provider evidence leaves the link unverified. Turn the test job `off` after the exercise.

## 3. Connect test accounts for a full check

[03-Collect.json](../workflows/03-Collect.json) polls live jobs that have an appointment or an invoice. Use separate test accounts and a restricted Stripe test key. Put secrets in n8n credentials. Do not paste keys into nodes, the workbook or Git.

| Node | Connection | Required data |
| --- | --- | --- |
| Workbook | Paste the URL from 01 | One authorized workbook |
| Read workbook and Store observations | Google Sheets OAuth2 | Read the workbook and write Evidence |
| Check visit | Google Calendar OAuth2 | Read the primary calendar and attendees |
| Check invoice | Header Auth with name `Authorization` and value `Bearer <restricted-test-key>` | Read [Stripe invoices](https://docs.stripe.com/api/invoices/retrieve) only |
| Find sent record and Read candidate headers | Gmail OAuth2 | Search the authorized sender's sent mail and read headers. The Gmail metadata-only authorization scope cannot run search queries. |

Enter the first eight fields from step 2 using actual test references. Use a new job ID for each job. Increment `terms_revision` whenever the agreement changes. Complete the remaining fields as follows.

| Fields | Input and verification |
| --- | --- |
| `expected_date`, `event_id` | Enter a date such as `2026-06-12` and the Calendar event ID. The date at the event's recorded offset and a matching attendee are required. A confirmed appointment does not establish attendance. |
| `invoice_id`, `fee_line_id`, `fee_cents` | Supply the exact Stripe invoice ID, its installation line ID and the original charge in positive USD cents. For $150 use `15000`. The rule checks whether that specific line now reads zero. A removed line, incomplete list, credits, discounts or complex adjustments require separate review. |
| `promised_at`, `deadline` | Use complete timestamps with seconds and an offset, such as `2026-06-09T15:00:00Z` and `2026-06-10T17:00:00-04:00`. The deadline must follow the promise. |
| `revision_token` | Use a separate subject token such as `REV-2`. The message subject must include both identifiers, for example `Revised invoice in_104 REV-2`. |
| `billable_completed_at` | Optional timestamp for the 24-hour check. Supply only when work is billable and complete. |

Execute **03**, then **02**. Confirm the correct customer, source IDs and timestamps on **Evidence** and **Findings**. A changed job row invalidates its linked observation. Refresh after each change. Only a confirmed, matching Stripe record in an open or paid state qualifies as a linked invoice under the completion rule.

The Gmail check inspects one search candidate. It requires the correct recipient in To, a SENT label, both subject tokens and a timestamp after the promise. An empty search may yield a handled lookup error. A match establishes a sent-folder record only. Verify attachment contents and receipt separately. A missing or ambiguous match remains unknown.

## 4. Give staff access

The optional [Review](../workflows/04-Review.json) and [Ask](../workflows/05-Ask.json) forms require an n8n installation with Form Trigger and Form version 2.6, **n8n User Auth**, **Require Execute Access** and **Include User in Output**. Keep the forms private. Confirm that an unauthorized account cannot access either form before using actual records. If your instance lacks these controls, use the workbook directly.

- **04** — Set **Workbook** and connect Google Sheets on **Read findings**, **Refresh findings** and **Append review**. Search for `JOB-104:fee` in the sample workbook. Acknowledge it, rerun 02 and check **Reviews** and **Alerts**. A recheck request is an operator task. It does not execute 03. A change during review requires reopening the form.
- **05** — Set **Workbook** and assign a Google Sheets viewer account to **Read findings** and **Read memory**. Enter `JOB-104` and ask “What is still open?” A historical warning is expected for the samples. For optional semantic retrieval, assign an OpenAI credential to both disabled HTTP nodes and enable them together. Typing `YES` sends the question and up to 16 recent excerpts for embedding. The selector receives up to eight ranked references and excerpts. The result quotes workbook records.

## 5. Optional notifications and discovery

- **[06 · Digest](../workflows/06-Digest.json)** — Set **Digest settings**, connect Google Sheets on all three sheet nodes and Gmail on **Send internal digest**. Leave `enableSending` off and inspect **Prepare digest** first. Samples are excluded. For a delivery trial, choose one authorized internal address in `operatorEmail` and explicitly enable sending. A manual execution can now send up to 20 findings in one message. A Gmail message ID enables logging to **Notices**. If logging fails, pause the workflow, inspect Sent and restore missing log entries before retrying.
- **[07 · Discover](../workflows/07-Discover.json)** — This manual workflow starts with `enableAI` off. Set the workbook URL in **Discovery settings**, connect all three Gmail and three Sheets nodes and assign an OpenAI credential to **Extract candidate**. Use one mailbox per workbook. Label only approved test messages in Sent with `ThirdEyeAI`. A whole thread may contain several messages. Turn on `enableAI` only if sending those snippets to OpenAI is authorized. The first 25 matches from seven days yield at most ten unseen snippets per run and one proposal per snippet. Compare the quoted text in **Candidates** with the original, record your decision and enter approved terms in **Jobs** manually. Remove the label from processed mail.

Optional AI requests can incur charges. Review n8n execution retention, account permissions and the use of external services with the operator. Keep private information out of exported workflows. **Imports** is for [authorized snapshots](BRIDGES.md) only.

## 6. Schedule and recover

After controlled tests, publish only the workflows you intend to run. The default intervals are 15 minutes for 03, five minutes for 02 and 15 minutes for 06. These are independent schedules. A provider update may wait for the next poll, audit and digest. An imminent charge requires direct intervention.

Keep one writer per workflow and avoid overlapping runs. Sheets and Gmail cannot guarantee an atomic send and log. One workbook supports up to 50 active jobs, 20 connected live jobs per poll and 999 rows in each generated view. Archive older logs outside the active workbook according to the company's retention policy.

If **Health** is over 30 minutes old, treat the queue as unavailable. Inspect the failed execution, credentials and headers. Correct conflicting IDs and malformed inputs. Rerun 03 for connected jobs, then 02. To retire a job, disable its imports, change its mode to `off` and rerun 02. Historical reviews, notices, candidates and evidence require separate retention management. Unpublish schedules and forms to stop the pilot.
