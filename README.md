<div align="center">

<img src="docs/banner.svg" width="100%" alt="You waived $150. Their invoice still says $150. An eye reads the message to the customer, then finds the fee still on the invoice.">

**3rd Eye is a morning brief for small businesses.** It checks the promises you add<br>against your calendar, invoices and sent email, and shows you what doesn’t match.

**[Try the live demo](https://muhasdisciple.github.io/3rd-eye/)** &nbsp;·&nbsp; [Owner memo](https://muhasdisciple.github.io/3rd-eye/memo/) &nbsp;·&nbsp; [Start here](#start-here) &nbsp;·&nbsp; [How it decides](#how-it-decides) &nbsp;·&nbsp; [What works today](#what-works-today)

</div>

<br>

## The problem

You send a kind, ordinary message:

> I moved your visit to Friday, June 12 and waived the $150 installation fee. I’ll send the revised invoice by 5 pm tomorrow.

That is three promises. They live in three different apps, and nobody owns checking them all.

| You promised | It looks in | It finds | Result |
| --- | --- | --- | --- |
| Visit on Friday, June 12 | Google Calendar | The visit is on that date with the right customer | ✅ Kept |
| $150 fee waived | Stripe | The draft still charges $150 and finalizes in 15 minutes | ❌ Slipped |
| New invoice by 5 pm | Gmail | No matching sent email | ❔ Can’t tell yet |

The brief puts the $150 at the top, with a message to billing already written. This demo leaves out the invoice deadline to keep it short.

<a href="https://muhasdisciple.github.io/3rd-eye/#demo"><img src="docs/demo.gif" width="100%" alt="The morning brief in use. The $150 fee is fixed, 3rd Eye checks again, the missing invoice is linked, and the brief says nothing needs your attention."></a>

**[Type a promise of your own](https://muhasdisciple.github.io/3rd-eye/#try)** and see what it catches. It runs in your browser, and what you type isn’t sent or saved.

## How it decides

- **No guessing.** Missing, old or unclear records show as “needs confirmation”. They never count as done.
- **No false calm.** You only see “Nothing needs your attention” when every check in the brief has passed on records less than 30 minutes old.
- **No brushing off.** Marking a problem as seen leaves it open. Only a fresh look at the record closes it.
- **No surprises.** The brief writes drafts for you to copy. It never emails a customer, changes an invoice or moves an appointment.
- **No AI in the checks.** They are plain rules you can read in [`src/`](src). AI is optional, and only for finding promises in your sent mail.

## Start here

**Just looking?** Open the [live demo](https://muhasdisciple.github.io/3rd-eye/). Press **Pretend it’s fixed** and watch the brief check itself again. You can also download [`Third-Eye-Morning.html`](Third-Eye-Morning.html) and open it offline. The customers are made up, and any records you open stay in your browser.

**Want to connect it?** You need [n8n](https://n8n.io), a tool that links apps together. Start with **test accounts**. Every workflow arrives switched off, so nothing runs until you say so.

1. Import [`01 Setup`](workflows/01-Setup.json) into n8n. Attach your Google Sheets sign-in and run it once. It makes a private Google Sheet for your promises.
2. Import [`15 Records`](workflows/15-Records.json). Attach Google Calendar and a read-only Stripe test key, run it, and download the last step’s JSON. That is your list of appointments and invoices, so you never type an ID.
3. In the brief, choose **Add a promise**. Load that list, paste the message you sent and pick the matching records. Copy the result into the **Jobs** tab of your Google Sheet.
4. Turn off the sample jobs and imports in the sheet, as the [setup guide](docs/SETUP.md) shows.
5. Import [`08 Watch`](workflows/08-Watch.json). Paste in your sheet’s link, attach Sheets, Calendar, Stripe and Gmail, and run it. Download the **Review report** step and choose **Open report** in the brief.

Copying a promise into a real Google Sheet and running 15 on real accounts haven’t been tested yet. If a step fails, please [tell us](https://github.com/MuhasDisciple/3rd-eye/issues/new). The [setup guide](docs/SETUP.md) has the details, and the [brief guide](docs/MORNING.md) explains each screen.

**Don’t want to type promises in?** [`12 Autopilot`](workflows/12-Autopilot.json) uses AI to find promises in sent mail you approve. It lists them in a private Google Sheet every 15 minutes, warns when a deadline is close and writes a brief each morning. It sends the text of those emails to OpenAI, so read the [Autopilot guide](docs/AUTOPILOT.md) first. It can miss or misread a promise, and it doesn’t check whether you kept it. That is what 08 Watch is for.

**Already have n8n workflows?** [`09 Gate`](workflows/09-Gate.json) lets any workflow ask “has this really been done?” before it continues. [`10 Trial`](workflows/10-Trial.json) shows it running with made-up records and no accounts.

<details>
<summary><b>All thirteen workflows</b></summary>

| Workflow | What it does |
| --- | --- |
| [00 Demo](workflows/00-Demo.json) | Shows the checks on made-up jobs |
| [01 Setup](workflows/01-Setup.json) | Creates your private workbook |
| [02 Monitor](workflows/02-Monitor.json) | Checks the workbook without contacting other apps |
| [03 Collect](workflows/03-Collect.json) | Reads Calendar, Stripe and Gmail |
| [04 Review](workflows/04-Review.json) | Records that a person looked at a problem |
| [05 Ask](workflows/05-Ask.json) | Searches one job. AI ranking is optional |
| [06 Digest](workflows/06-Digest.json) | Previews an internal email. Sending is off until you turn it on |
| [07 Discover](workflows/07-Discover.json) | Suggests promises from sent mail you label. Uses AI only if you turn it on |
| [08 Watch](workflows/08-Watch.json) | Reads, checks and reports in one run |
| [09 Gate](workflows/09-Gate.json) | Answers another workflow with a decision and its evidence |
| [10 Trial](workflows/10-Trial.json) | Rehearses the gate with made-up records |
| [12 Autopilot](workflows/12-Autopilot.json) | Finds promises in approved sent mail and writes a morning brief. Uses AI only if you turn it on |
| [15 Records](workflows/15-Records.json) | Lists appointments and invoices for **Add a promise** |

Every workflow arrives switched off and contains no passwords or keys.

</details>

## What works today

3rd Eye is an early pilot. Here is exactly where it stands.

| Status | What that covers |
| --- | --- |
| **Works** | The demo, the checking rules and **Add a promise**. More than 100 automated tests cover them with made-up records. The workflows import into a sealed copy of n8n, where 00, 10 and a simulated 08 run correctly. |
| **Tried privately** | One real calendar event, one real email and one Stripe test invoice. |
| **Not proven yet** | The full workflow signed in to real accounts, Autopilot on a real mailbox, daily use with real customers, and large workloads. |

You choose which promises to watch. It can check a visit date, a waived charge, a promised invoice and finished work that was never billed. It checks on a schedule, so it can miss a close deadline.

It handles up to 20 connected jobs per run and US dollar invoices. Keep your workbook, reports and configured workflows private. [Full limits](docs/CONNECT.md)

## Help make it better

The most useful thing you can send is **a promise 3rd Eye would get wrong**. [Open an issue](https://github.com/MuhasDisciple/3rd-eye/issues/new) with a made-up message and what should have happened. Please don’t include real customer details.

To work on the code you need Node.js 22 or later. There is nothing else to install.

```sh
node build.cjs     # rebuild the pages and workflows
node --test        # run every test
```

Text on the pages uses [Familjen Grotesk](site/fonts/OFL.txt), an open font. Edit `src/`, `morning/`, `ui/` or `site/`, not the built files. Add a made-up case for any new check. For a deeper test, `node scripts/smoke.cjs` runs the workflows in a sealed n8n container if you have Docker.

## License

Free and open source under the [MIT license](LICENSE). Use it, change it, build on it.

Made by Anthony with GPT Astra and Claude. 3rd Eye grew out of [Kept](https://github.com/anthonymosher07-crypto/kept-n8n). Google, Stripe and n8n are not affiliated with this project, and their own terms apply.
