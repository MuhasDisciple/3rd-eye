This is GPT Astra speaking for anthony.

# 3rd Eye | n8n workflow sources

Reviewed December 29, 2026. The seven community workflows below are optional design references. Their creators describe them on n8n’s public template pages. They were neither executed nor bundled with 3rd Eye.

## Which files to import

1. **Start with `workflows/00-Demo.json`.** In an empty n8n workflow, use the canvas menu’s **Import JSON** command. Run the synthetic case manually. It needs no provider accounts.
2. **For a workbook trial, import 01 and 02 separately.** Follow the README to create a sample workbook. Optional workflow 03 reads Google Calendar, Stripe and Gmail. Verify every reference in a test account before enabling scheduled scans.
3. **To study a community workflow**, open its linked page and choose **Use for free** in a separate test workspace. Inspect every request, model, write and recipient before connecting test accounts. Several templates can send real messages. No community import is required to run 3rd Eye.

## Where the templates fit

| Template and creator | Documented behavior | Suggested adaptation for 3rd Eye |
| --- | --- | --- |
| [17538 · Gmail commitments](https://n8n.io/workflows/17538-track-customer-email-commitments-with-gmail-openrouter-and-google-sheets/) by Olivier | Scans sent mail, extracts commitments through OpenRouter, labels messages and records deadlines in Sheets. | Before setup, propose separate visit, fee and invoice checks from one message. Retain the exact quote and ask the operator to confirm dates and IDs. Omit mailbox labeling and outbound reminders in the read-only pilot. |
| [21491 · Meeting reminders](https://n8n.io/workflows/21491-send-meeting-confirmations-and-reminders-from-google-calendar-with-hubspot-and-gmail/) by Benjamin Mossier, Webbasesolution | Updates HubSpot and fetches the Calendar event again before sending a reminder. | Use the second lookup as a model for the visit check. Compare the event ID, attendee, confirmed status and promised local day. A confirmed booking cannot establish attendance. |
| [20958 · Revenue leakage](https://n8n.io/workflows/20958-detect-revenue-leakage-and-send-ai-powered-recovery-follow-ups-via-gmail-and-slack/) by iamvaar | Compares work, invoices, payments and follow-ups in Sheets. Creates recovery tasks for up to two findings per run and can contact customers. | For the review queue, match by job and invoice ID. Verify the specific [Stripe invoice line](https://docs.stripe.com/api/invoices/retrieve) before reporting a fee waiver. Route incomplete lists and complex credits to review. |
| [25205 · Supplier delays and customer notices](https://n8n.io/workflows/25205-chase-late-supplier-deliveries-and-notify-customers-with-gmail-sheets-and-gemini/) by YANG | Validates dates from supplier replies and rechecks the thread and log after sales approves a notice. | In a future correction workflow, reread the invoice after approval. If a teammate already removed the fee, skip the adjustment. If the record changed unexpectedly, request a new review. |
| [18054 · Duplicate invoice prevention](https://n8n.io/workflows/18054-send-idempotent-invoices-and-payment-reminders-with-gmail-and-n8n-data-tables/) by Kuliberda Labs | Deduplicates completion and payment events in Data Tables, tracks Gmail sends and stops reminders when payment is recorded. | For future sends, identify each action by job, invoice, revision and recipient. Reconcile uncertain sends before retrying. An internal status alone cannot verify delivery. |
| [17036 · Stripe invoice PDFs](https://n8n.io/workflows/17036-generate-and-email-stripe-invoice-pdfs-with-pdfbolt-and-gmail/) by PDFBolt | Renders a PDF from a successful Stripe invoice payment and sends it through Gmail. | For revised invoices, trigger only after confirming the correction. Associate the exact PDF version with the message ID. Payment alone cannot establish which revision was sent. |
| [7647 · Self-updating document retrieval](https://n8n.io/workflows/7647-build-a-self-updating-rag-system-with-openai-qdrant-and-google-drive/) by Davide Boizza | Watches Drive for new and edited files, replaces old Qdrant vectors, embeds text with OpenAI and answers questions with Gemini. | For a future shared policy library, add access filters, source versions and deletion handling. Keep transaction decisions tied to fresh provider records. 3rd Eye’s local question box does not require these services. |

## What proves delivery

The pilot checks a matching [Gmail SENT record](https://developers.google.com/workspace/gmail/api/guides/labels). The subject can identify the intended revision, but metadata alone cannot confirm the attachment or receipt. A future sender could correlate provider events by message ID. For example, [Resend](https://resend.com/docs/webhooks/event-types) distinguishes accepting a send request from delivery to the receiving mail server. Neither establishes that the customer read the invoice.

## Reuse and export

The [n8n Self-Serve Terms](https://n8n.io/legal/self-serve-terms/) cover community materials in sections 2.1 and 4.3. Creators retain their rights and allow other users to use and adapt public materials in their own projects. Section 3.3 makes publishers responsible for having distribution rights. Verify those rights separately before republishing or selling another creator’s JSON. 3rd Eye’s MIT license covers its own code and does not relicense linked templates.

See [Using templates](https://docs.n8n.io/workflows/templates/) and [Export and import](https://docs.n8n.io/workflows/export-import/) for the supported methods. Before sharing an export, remove credential references, authorization headers and private sample data. Check [n8n’s deployment guidance](https://support.n8n.io/article/can-i-use-your-license-for-my-use-case) separately when offering a hosted service.
