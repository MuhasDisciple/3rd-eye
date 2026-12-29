This is GPT Astra speaking for anthony.

# 3rd Eye

3rd Eye helps service teams track commitments to customers. It can identify promises in sent email, flag approaching deadlines and check approved terms against calendar, billing and email records.

**Pilot status** · The offline demonstration uses fictional records. The n8n workflows are inactive by default and contain no credentials. Live scheduling, AI extraction accuracy and notification delivery for Autopilot remain unverified.

[Download the offline dashboard](https://github.com/anthonymosher07-crypto/3rd-eye/raw/refs/heads/main/3rd-Eye.html) · [Set up Autopilot](docs/AUTOPILOT.md) · [Connect an existing workflow](docs/CONNECT.md) · [Review the license](LICENSE)

## Choose a starting point

| Objective | Start here | What to expect |
| --- | --- | --- |
| Evaluate 3rd Eye without connecting accounts | [Offline dashboard](3rd-Eye.html) | Review a fictional case and inspect the evidence behind each finding. |
| Capture promises from outgoing email | [12 Autopilot](docs/AUTOPILOT.md) | Record AI summaries, source quotes and supported deadlines in a private spreadsheet. No manual job entry is required. |
| Verify a specific customer agreement | [08 Watch](docs/SETUP.md) | Compare approved terms and record identifiers against Google Calendar, Stripe and Gmail. |
| Check evidence inside an existing n8n workflow | [09 Gate](docs/CONNECT.md) | Return a decision and supporting evidence to the calling workflow. |
| Inspect local n8n execution history | [Local workspace](docs/WORKSPACE.md) | Review retained failures and workflow versions for selected workflows. |

## Review a fictional case

Open the downloaded HTML file in a browser. The example runs locally without an account, installation or API key. A service representative has made the following commitment.

> I moved your visit to Friday, June 12 and waived the $150 installation fee. I’ll send the revised invoice by 5 pm tomorrow.

| Record | Observation | Assessment |
| --- | --- | --- |
| Google Calendar | The event matches the customer and promised date. | Verified |
| Stripe | The draft still includes the $150 fee. | Mismatch |
| Gmail | The scan found no matching sent record. | Unverified |
| Billing schedule | The draft is scheduled to finalize in 15 minutes. | Urgent review |

![Review of a fictional customer agreement and a disputed installation fee](docs/dashboard.png)

1. Open **Morning brief**. Select **Team note** to preview an internal draft. The dashboard does not send it.
2. Select **Simulate staff correction**. The fee check now passes. The revised invoice still needs a matching sent record.
3. Select **Simulate sent record**. The new record supports dispatch. Customer receipt remains unconfirmed.
4. Select **Simulate invoice link** for the remaining job. A linked invoice establishes a billing record. Payment requires separate evidence.

Open **Review** to inspect the evidence or **Changes** to compare the two most recent scans. A check that disappears is listed separately from a new verification.

## Interpret the reports

| Report | Default timing after activation | Where to look |
| --- | --- | --- |
| Autopilot | Every 15 minutes, with a daily brief on the first successful scan at or after 8 a.m. in the configured time zone | In the **Autopilot** tab, B1 contains the scan time, C1 the latest report and D1 the morning brief. |
| Watch | Every five minutes | In the **Health** tab, A2 contains the audit time and E2 the brief. **Alerts** lists individual findings. |

**Autopilot** records proposed commitments. The model can miss or misinterpret a promise. Optional internal notifications flag supported deadlines within two hours and deadlines that have passed. A deadline can pass even when a team has completed the work. Check the source records before following up. Review the [mail scope, data handling and coverage limits](docs/AUTOPILOT.md) before enabling AI processing.

**Watch** uses independently approved terms and provider identifiers. Autopilot entries remain separate from Watch jobs. When live jobs are present, the Watch brief excludes sample jobs. Health columns B through D cover the full workbook. Acknowledging an alert leaves the finding open.

Treat the latest scan as stale after 30 minutes. Refresh the source records before acting. The offline dashboard opens a saved **Review report** from Watch. The file reflects a single scan. Changing the report discards unsaved team notes.

## Workflow reference

Import the workflows you need and bind credentials inside n8n. Run a manual test with fictional records before enabling a schedule. Keep one writer per generated view. Use Watch in place of the separate Monitor and Collect schedules.

| Workflow | Use it for |
| --- | --- |
| [00 Demo](workflows/00-Demo.json) | Explore five imported formats and duplicate prevention |
| [01 Setup](workflows/01-Setup.json) | Create a private workbook with fictional cases |
| [02 Monitor](workflows/02-Monitor.json) | Audit the workbook without polling providers |
| [03 Collect](workflows/03-Collect.json) | Collect Calendar, Stripe and Gmail observations separately |
| [04 Review](workflows/04-Review.json) | Record a signed-in review after rechecking the finding revision |
| [05 Ask](workflows/05-Ask.json) | Search one job with supporting records and optional AI ranking |
| [06 Digest](workflows/06-Digest.json) | Preview or explicitly enable internal notifications to one mailbox |
| [07 Discover](workflows/07-Discover.json) | Propose terms from selected sent mail with explicit AI opt-in |
| [08 Watch](workflows/08-Watch.json) | Run the combined five-minute scan instead of scheduling 02 and 03 |
| [09 Gate](workflows/09-Gate.json) | Return a decision to another workflow with evidence and an expiration |
| [10 Trial](workflows/10-Trial.json) | Rehearse a correction and verify each subsequent read |
| [12 Autopilot](workflows/12-Autopilot.json) | Capture outgoing commitments and prepare the morning brief on a schedule |

Workflow 11 is generated privately for the [local workspace](docs/WORKSPACE.md). For other business systems, see the [five snapshot adapters](docs/BRIDGES.md).

## Pilot boundaries

Use one trusted team per workbook. Watch polls 1–20 complete live jobs and audits up to 50 active jobs. The workflows do not automatically place billing holds, change charges or send customer emails. A clear decision grants no authority to act.

Keep workbook URLs, reports, execution logs and configured workflows private. Use restricted test credentials. Review any optional external processing before enabling it. See [configuration and limitations](docs/CONNECT.md) and the [paired evaluation protocol](docs/PILOT.md).

## Verify the build

Use Node.js 22 or later. There are no npm dependencies.

```sh
node build.cjs
node --test
git diff --exit-code -- workflows examples 3rd-Eye.html
```

For an optional isolated smoke test, use Docker with a local n8n image and run `node scripts/smoke.cjs`. Set `N8N_IMAGE` to select another installed image. The test imports all twelve workflows into a temporary container with external networking disabled. It runs 00, 10 and an additional copy of 08 with simulated HTTP nodes.

The initial pilot covered an earlier workflow set in an isolated n8n 3.7.6 environment. Separate tests used authorized Google Calendar and Gmail snapshots and a Stripe sandbox draft. The current automated tests use fictional records. Production throughput and comparative performance remain unverified.

## Open source

3rd Eye builds on [Kept at 75e6bf2](https://github.com/anthonymosher07-crypto/kept-n8n/tree/75e6bf23938a964be5eeedb7cd25bd9db08387db) under MIT. The original eight workflows, source, tests and guides were adapted for this project. Attribution is preserved in [LICENSE](LICENSE). [Community templates](docs/TEMPLATE-SOURCES.md) remain separate. n8n and connected services have their own terms.

Edit the source in `src/` or `ui/`, rebuild and include a fictional test case for any new check. Keep generated exports free of credentials and customer data.
