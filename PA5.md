# PA5 · LeeTKOB

[Public app](https://3.106.166.85.sslip.io/app) · [Version](https://3.106.166.85.sslip.io/version) · [Operations](https://3.106.166.85.sslip.io/ops) · [Load report](load/RESULT.md) · [Post-mortem](docs/postmortem/2026-12-16-premature-publish.md)

[Vietnamese setup, rehearsal and release guide](PA5_GUIDE.md)

The private `ACCESS.md` contains dedicated marking tokens. Sign in at `/app` as the class 1
TA, student 1 and student 2 in separate tabs. Use the observer token only at `/ops`.
The version endpoint reports the full Git commit built into the running image.

## Walkthrough

1. Choose **+ New lab** as the class 1 TA. Set a deadline a few minutes ahead. Add a
   statement, matched `01.in` and `01.out` files and constraints such as the following.
   The lab view displays the detected kind and the deduction for each rule. A constraint is
   `hard` only when it starts with `Do not use` or `Do not call` and names the banned items
   in backticks. Any other wording, such as `Don't use`, goes to the model as `semantic`.

   ```json
   [
     {"text":"Do not call `std::sort`.","deduction":3},
     {"text":"Use a fixed amount of storage and avoid dynamic allocation.","deduction":2}
   ]
   ```

2. Submit two C++17 solutions that pass the tests. Use the banned call in the second one.
   Status updates without a reload. Open a submission by number to see the test results.
   No grade or constraint verdict is visible to students yet. Before publication, as student 2, select
   **← Labs** → **Appeal by submission number**. Enter your submission number, `C1`
   and a reason. Press **Submit appeal** and check for HTTP 409 `not-published`.
3. Open **review queue** as the TA. Refresh after the semantic checks finish. Decide all
   required reviews. Check the cited lines before confirming a violation. A new violation
   needs a source line and an explanation. After the deadline choose **Publish grades**.
4. Each student opens their own submission number to inspect the mark and applied
   deductions, evidence and explanation. A non-Accepted submission scores zero.
5. Student 2 appeals a deduction. Open **Appeals** as the TA and reject with a reason.
   The student sees the reason in the history. A rejection is final. To exercise acceptance,
   use a separate open appeal. Acceptance restores the applicable points. A separate staff
   correction records both marks, actor, timestamp and reason without changing the rejection.
6. As student 1, repeat the form in step 2 with student 2's submission number.
   Expect HTTP 404 `not-found`. The same form returns 201 for a valid first appeal
   by the owner on a published deduction.

[Public UI checks including 8 → 10 and both refusals](docs/evidence/pa5/public-checks.md#appeals)

[Public walkthrough log](docs/evidence/pa5/public-checks.md#walkthrough) · [Model traces](docs/evidence/pa5/public-checks.md#model-recovery) · [Appeal contract](docs/contract/appeals.md)

### Publish boundary cases

For `POST /api/labs/{labId}/publish`, the server ignores `Idempotency-Key`. Every
attempt checks authorization. An authorized repeat with the same, different or absent
key returns 200 with the original `publishedAt`. Before a scheduled deadline an
authorized attempt returns 409 `lab-open` (title `Lab open`) without publishing or
exposing pending counts. Once the deadline passes, pending work still gives 409
`reviews-pending`. A lab without a deadline skips the time check.
See [Publish §4.4](docs/contract/publish.md), [scheduled labs §9](docs/contract/labs.md)
and [HTTP regression tests](test/contract/publish.contract.test.js).
Submission creation uses its own idempotency key for safe load retries.

## Product decisions

- [FAQ 02–04](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-02) govern
  submission history, the server deadline and non-Accepted results. New labs count the
  latest eligible submission. Legacy API clients without a deadline close on publication.
- [FAQ 06](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-06) covers the
  notice before submission. [FAQ 08](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-08)
  separates immediate judge feedback from confirmed deductions after publication.
- [FAQ 09–12](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-09) require
  staff decisions on uncertain verdicts, a random 10% sample of passes rounded up,
  a score floor of zero, publication after the deadline and auditable adjustments.
- [FAQ 13](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-13) allows one
  appeal per deduction during the seven days after publication.
  [FAQ 14](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-14) makes the
  decision final. The route for a later correction is a documented staff adjustment.

## Service objective

At least **95%** of eligible submissions should receive a judge result within **60 seconds**
over a rolling **15 minutes**, including time in the queue. The monitor runs every five
seconds and counts overdue unfinished jobs and errors as misses. Open Operations, enter
the submission number and inspect the timeline and structured logs. The alert history
contains a breach during the public run at 06:17:55.724 UTC on 16 December 2026.
[Metric definitions, traces and alert evidence](docs/observability.md).

[Alert history](docs/evidence/pa5/verified-ops.png) · [Read-only role and trace checks](docs/evidence/pa5/public-checks.md#roles)

With the private marking file on the operator's machine, run
`node --env-file=.env.marking scripts/verify-pa5.mjs HEAD 3` to compare the deployment
with the current checkout and inspect the existing trace for submission 3. This does
not submit work or call the model. Use a known model-backed submission on a fresh host.

## Reproduce the burst

Use Bash in the repository root and the load credential in the private access sheet.
The script creates a new class 80 lab each time. A live run can consume model quota.

```bash
docker build -t leetkob-load load
read -rsp 'Load credential: ' LOAD_SEED
export LOAD_SEED
docker run --rm -e BASE_URL=https://3.106.166.85.sslip.io -e LOAD_SEED leetkob-load
unset LOAD_SEED
```

The runner has network access only. [Results, original output and screenshots](load/RESULT.md).

## Deploy and roll back

Run `sh deploy/deploy.sh --snapshot` in the extracted Git archive with its host configuration.
On a checkout with a published release tag use `sh deploy/deploy.sh pa5`. Re-run the same
command in the previous snapshot directory with the same Compose project to roll back.
On the marking VM add `--prepare` each time, because its Caddy container is
[shared with another site](deploy/README.md#marking-host-shared-proxy).
Compare `/version` against the intended commit after each change.
[Configuration, steps and data safeguards](deploy/README.md).

## Release status

The submitted commit is the one tagged `pa5`. [Version](https://3.106.166.85.sslip.io/version)
must report the same full SHA until 22:00 on 30 December 2026, UTC+07:00.

[Walkthrough recording](https://drive.google.com/drive/folders/12UJWMEwsG0HgKojftnLpnTjq8SmZ6so1?usp=sharing):
one continuous take of at most ten minutes on the public URL. The folder link was reserved
before the tag. The recording is made after tagging and added to it.

CI was green on all five required checks for every PA5 pull request:
[#19](https://github.com/datkrb/LeeTKOB/actions/runs/49752086088),
[#20](https://github.com/datkrb/LeeTKOB/actions/runs/49755259874),
[#21](https://github.com/datkrb/LeeTKOB/actions/runs/49758571453) and
[#22](https://github.com/datkrb/LeeTKOB/actions/runs/51134297658), and on
[`main` at 0b5cd15](https://github.com/datkrb/LeeTKOB/actions/runs/51138110054). The `eval` job
calls the real model and failed on two `main` runs on 16 December, after
[#19](https://github.com/datkrb/LeeTKOB/actions/runs/49754488050) and
[#21](https://github.com/datkrb/LeeTKOB/actions/runs/49759627530) were merged.
