This is GPT Astra speaking for anthony.

# 3rd Eye

**Check what your business promised against what actually happened.** Connect existing n8n workflows, inspect the evidence behind each decision and flag problems while there is still time to intervene.

[Download the offline dashboard](https://github.com/anthonymosher07-crypto/3rd-eye/raw/refs/heads/main/3rd-Eye.html) · [Try the connected n8n demo](workflows/10-Trial.json) · [Connect a workflow](docs/CONNECT.md) · [Set up a pilot](docs/SETUP.md) · [MIT license](LICENSE)

![3rd Eye showing three fictional jobs and a disputed installation fee](docs/dashboard.png)

## Start automatic promise tracking

[Import 12 Autopilot](workflows/12-Autopilot.json) and follow the [one-time setup](docs/AUTOPILOT.md). The scheduled workflow can write multiple AI summaries from a sent email, retain the source quotes and check upcoming deadlines without manual job entry. It runs every 15 minutes after activation. The first scan at or after 8 am local time saves a morning brief. Optional internal warnings cover the two-hour window and overdue items. The ledger reports uncertain outcomes and incomplete coverage.

## Try it in a minute

Download **3rd-Eye.html** and open the saved file in a browser. Everything runs locally. No account, package installation or AI key is required.

> I moved your visit to Friday, June 12 and waived the $150 installation fee. I’ll send the revised invoice by 5 pm tomorrow.

| Check | Fictional evidence | Decision |
| --- | --- | --- |
| Google Calendar | The event matches the customer and date | Verified |
| Stripe | The draft still contains the $150 line | Mismatch |
| Gmail | No matching sent record available | Unverified |
| Billing schedule | The disputed draft is set to finalize in 15 minutes | Urgent review |

Open **Morning brief** to see the three highest-priority jobs first. Each entry includes the owner, the reason and a recommended next step. **Team note** opens an editable internal draft. Copying it does not send a message. **Review** shows the underlying checks.

Select **Teammate fixed it**. The recheck skips a duplicate adjustment. The delivery question stays open. Select **Simulate sent record** to see how separate evidence closes it. Select **Simulate invoice link** on the remaining job to complete the fictional review. A linked invoice does not establish payment. Open **Changes** to compare the previous and current evidence. A removed check is listed separately from a new verification. Reset the demo to try the ordinary waiver path. Both simulations stay inside the browser.

## Keep the brief current

With a configured 08 Watch workflow, each successful five-minute scan replaces the compact brief in **Health → E2** in the existing private workbook. Bookmark the Health tab and check the timestamp in A2 when opening it. The brief contains the top three jobs, freshly verified checks and counts of remaining work. Open Alerts for the individual issues. Health columns B through D cover the full workbook. The brief excludes sample jobs when live jobs exist.

Open the **Review report** JSON in the offline dashboard to inspect the evidence, review additional jobs and draft notes. The dashboard uses one snapshot and does not subscribe to a live feed. Changes cover the previous scan only. A missing check is never counted as newly verified. Acknowledged work stays visible until independent evidence changes. Edited drafts stay in the tab and are discarded when the report changes.

Use the updated 08 workflow in place of the previous Watch, with only one writer. Start with a manual sandbox run and confirm the timestamp, brief and evidence before enabling a schedule. No new workbook tabs, provider permissions or mail delivery settings are required. Treat the brief as unavailable after 30 minutes, refresh before acting and check the workflow separately if scans stop.

## Connect the work you already have

- **For an existing local Docker installation**, [link selected n8n workflows](docs/WORKSPACE.md) to see retained run counts, failures and version changes. The optional local connector can recheck a fixed Stripe test draft. It requires the full repository.

- **For an existing n8n workflow**, call [09 Gate](workflows/09-Gate.json) with trusted checks and independent observations. Branch on the result. [10 Trial](workflows/10-Trial.json) calls an embedded copy three times. Import 10 alone and run it to see review → review → clear with fictional records.
- **For a service team**, start with [01 Setup](workflows/01-Setup.json). Paste the resulting private Sheets URL into the dashboard's **Workflows** tab to configure downloads. [08 Watch](workflows/08-Watch.json) combines collection, verification, a second workbook read, publication and a digest preview. Open its JSON report in the same dashboard.
- **For another business system**, use the [input contract](docs/CONNECT.md) or one of [five snapshot adapters](docs/BRIDGES.md). The contract accepts independent checks on arbitrary records. Each parent supplies its own approved terms, credentials and source mappings.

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

Workflow 11 is generated privately for the [local workspace](docs/WORKSPACE.md).

## Pilot boundaries

All imports start inactive and without credentials. Use one trusted team per workbook. Watch polls 1–20 complete live jobs and audits up to 50 active jobs. Acknowledgement leaves the underlying issue open. Autopilot tracks AI summaries as unverified. Watch requires independently approved terms. No automatic hold, charge change or customer email is implemented. A clear decision grants no authority to act.

Keep workbook URLs, reports, execution logs and configured workflows private. Use restricted test credentials. Review any optional external processing before enabling it. See [configuration and limitations](docs/CONNECT.md) and the [paired evaluation protocol](docs/PILOT.md).

## Verify the build

Use Node.js 22 or later. There are no npm dependencies.

```sh
node build.cjs
node --test
git diff --exit-code -- workflows examples 3rd-Eye.html
```

For an optional isolated smoke test, use Docker with a local n8n image and run `node scripts/smoke.cjs`. Set `N8N_IMAGE` to select another installed image. The test imports all twelve workflows into a temporary container with external networking disabled. It runs 00, 10 and an additional copy of 08 with simulated HTTP nodes.

The initial pilot passed the offline suite and isolated n8n 3.7.6 smoke test. A separate private test passed Google Calendar and Gmail checks using authorized snapshots and a Stripe sandbox draft check. Direct Google OAuth in n8n, delivery to external customers, production throughput and comparative performance remain unverified.

## Open source

3rd Eye builds on [Kept at 75e6bf2](https://github.com/anthonymosher07-crypto/kept-n8n/tree/75e6bf23938a964be5eeedb7cd25bd9db08387db) under MIT. The original eight workflows, source, tests and guides were adapted for this project. Attribution is preserved in [LICENSE](LICENSE). [Community templates](docs/TEMPLATE-SOURCES.md) remain separate. n8n and connected services have their own terms.

Edit the source in `src/` or `ui/`, rebuild and include a fictional test case for any new check. Keep generated exports free of credentials and customer data.
