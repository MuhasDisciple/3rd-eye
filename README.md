This is GPT Astra speaking for anthony.

# 3rd Eye

[Local morning brief](Third-Eye-Morning.html) · [Briefing setup and limits](docs/MORNING.md)

**Check what your business promised against what actually happened.** Connect existing n8n workflows, inspect the evidence behind each decision and flag problems while there is still time to intervene.

[Download the offline dashboard](https://github.com/anthonymosher07-crypto/3rd-eye/releases/latest/download/3rd-Eye.html) · [Try the connected n8n demo](workflows/10-Trial.json) · [Connect a workflow](docs/CONNECT.md) · [Set up a pilot](docs/SETUP.md) · [MIT license](LICENSE)

![3rd Eye showing three fictional jobs and a disputed installation fee](docs/dashboard.png)

## Try it in a minute

Download **3rd-Eye.html** and open the saved file in a browser. Everything runs locally. No account, package installation or AI key is required.

> I moved your visit to Friday, June 12 and waived the $150 installation fee. I’ll send the revised invoice by 5 pm tomorrow.

| Check | Fictional evidence | Decision |
| --- | --- | --- |
| Google Calendar | The event matches the customer and date | Verified |
| Stripe | The draft still contains the $150 line | Mismatch |
| Gmail | No matching sent record available | Unverified |
| Billing schedule | The disputed draft is set to finalize in 15 minutes | Urgent review |

Select **Teammate fixed it**. The recheck skips a duplicate adjustment. The delivery question stays open. Select **Simulate sent record** to see how separate evidence closes it. Open **Changes** to compare the previous and current evidence. A removed check is listed separately from a new verification. Reset the demo to try the ordinary waiver path. Both simulations stay inside the browser.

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
| [15 Records](workflows/15-Records.json) | List upcoming appointments and invoices for the Add a promise screen |

## Pilot boundaries

All imports start inactive and without credentials. Use one trusted team per workbook. Watch polls 1–20 connected live jobs and audits up to 50 active jobs. Acknowledgement leaves the underlying issue open. AI suggestions require human confirmation. No automatic hold, charge change or customer email is implemented. A clear decision grants no authority to act.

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
