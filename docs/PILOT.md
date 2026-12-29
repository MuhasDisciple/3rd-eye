This is GPT Astra speaking for anthony.

# 3rd Eye | Offline comparison pilot

## Reproduce the reference cases

Run `node --test tests/hazards.test.cjs` from the repository root. The [test file](../tests/hazards.test.cjs) sends synthetic records through the job selector, evidence collector and audit rules. It uses a fixed clock and requires no accounts. The live flag selects the stricter verification rules. All inputs remain in memory.

The fictional customer expects a June 12 visit, a $150 fee waiver and a revised invoice by June 10 at 21:00 UTC. Start at 20:45 UTC. A matching sent message supports dispatch only. Receipt requires separate evidence.

| Case | Evidence supplied | Visit | Fee | Dispatch |
| --- | --- | --- | --- | --- |
| A | Draft due to finalize in 15 minutes. Fee remains. Wrong mailbox. | Verified | Mismatch | Unknown |
| B | Repeat A five minutes later. Preserve all three alert revisions. | Verified | Mismatch | Unknown |
| C | Ten minutes after A the fee is zero. The intended address appears only in the display name. | Verified | Verified | Unknown |
| D | Correct records throughout | Verified | Verified | Verified |
| E | Zero fee on an incomplete invoice page | Verified | Unknown | Verified |
| F | Wrong visit date and fee still present. Automatic finalization is disabled. | Mismatch | Mismatch | Verified |
| G | Reuse D after 31 minutes without refreshing the evidence. | Unknown | Unknown | Unknown |

## Run a paired comparison

1. Freeze the candidate version, the existing review procedure and the evidence rules. Give each process identical approved terms, record identifiers, timestamps and synthetic provider responses. Withhold the expected classifications from reviewers until scoring.
2. Replay A, B and C in order, retaining prior findings. Start D, E and F independently. Derive G from D. Keep every system in observation mode. Use an offline copy or the existing manual checklist if a system cannot ingest fixtures.
3. Record one row per process, case and check. Capture the decision, cited record, review time in seconds, new notifications and any critical warning. Count distinct alert revisions separately from the open queue. Record unavailable features as untested.
4. Have an independent reviewer grade the 21 decisions against the table. For timing, swap reviewer assignments on a second run with fresh fictional identifiers. Record setup time separately.

## Score both processes

| Measure | Calculation |
| --- | --- |
| Decision agreement | Correct classifications divided by 21. Report missing decisions separately. |
| False clearance | Mismatch or unknown checks marked verified, out of 11 |
| Unnecessary reviews | Verified checks flagged for review, out of 10 |
| Duplicate alerts | New alert revisions for unchanged issues in B, out of two |
| Warning time | Minutes between the first documented warning in A and automatic finalization. Mark a missing warning as missed. |
| Operator effort | Median active review seconds per case, with the number of timed cases |

Before widening a trial, investigate every false clearance, missed deadline warning and unsupported claim that a hold or email was executed. Record missed cases even if the process was faster. A passing offline test establishes behavior on these fixtures only. No head-to-head result, operating savings or production reliability estimate has been measured here.
