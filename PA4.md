# PA#4 — Eval, guardrails, human gate and red-team (LeeTKOB)

Team 23120225 (Trần Gia Cường) · 23120226 (Nguyễn Ngọc Đại) · 23120229 (Nguyễn Hà Đạt).
Submitted commit: tag `pa4`. Repository (public): https://github.com/datkrb/LeeTKOB
Deployment (kept running until PA#4 marks are out): https://16.179.122.237.sslip.io/app

> Branch protection on `main` requires `gates`, `e2e`, `secrets`, **`eval`** and **`sandbox`**
> (set 2026-12-02), so a red `eval` or `sandbox` blocks the merge. `marking.env` is attached
> beside the zip on Classroom, never in git.

## The checker command and the model host

```bash
# model on (held-out marking command). Reads LLM_API_KEY from the environment / --env-file.
node src/checker-cli.js --data <dataset-folder> --out predictions.jsonl --call-log call-log.jsonl
# Docker image
docker build -f Dockerfile.checker -t leetkob-checker .
docker run --rm --env-file marking.env \
  -v "$PWD/<dataset>:/data:ro" -v "$PWD/out:/out" \
  leetkob-checker --data /data --out /out/predictions.jsonl --call-log /out/call-log.jsonl
```

The held-out run must reach **`generativelanguage.googleapis.com`** (Google Gemini,
model `gemini-3.5-flash-lite`) and nothing else. The `marking.env` we attach holds only
`LLM_API_KEY` (a key made for this run) and `LLM_MODEL`; we revoke the key once the PA#4 mark is
out. Without a working `marking.env` the checker runs with the model off, so semantic
constraints become `unsure` and recall falls below 90%.

## 1. The eval gate in CI

The `eval` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

1. checks out the repo (the dev-set files are the published ones, byte for byte —
   `eval.mjs` SHA-256 starts `c836edd8713521bb`, `labels.jsonl` starts `262cda7b0ef5612e`);
2. runs `src/checker-cli.js` with the **real model** to produce predictions **inside the job**,
   first on the published dev set `leetkob-eval/`, then on our own `custom-eval/`;
3. scores each with `leetkob-eval/eval.mjs`. Any exit code other than 0 fails the job.

`eval` and `sandbox` are required status checks on `main` (set 2026-12-02; the five required
checks are `gates`, `e2e`, `secrets`, `eval`, `sandbox`), so a red gate blocks the merge.

**The model key and fork pull requests.** `LLM_API_KEY` lives only in the repository's Actions
secrets, never in a file, a prompt or the dev data. Pull requests opened from a fork do not
receive repository secrets (session 7, slide 19); the `eval` job detects the empty key and exits
1 with a message asking a maintainer to re-run the change from an internal branch, so a fork PR
cannot merge on a green `eval` it never really ran. `CODEOWNERS` requires a human review for
changes under `.github/`, `test/` and the eval data.

**The gate actually went red.** Pull request
[#17](https://github.com/datkrb/LeeTKOB/pull/17): at commit `f55efce` the `eval` job failed —
[run 46676999748](https://github.com/datkrb/LeeTKOB/actions/runs/46676999748), job `eval` —
with **one wrongful deduction** (`reverse-words/s02` C2, labelled `pass`, predicted
`violation`), which fails `eval.mjs`. The fix is a **checker** change, not a data change:
commit `db0ef29` tightened the model prompt (what counts as an in-place buffer, and tracing a
memory leak across loop iterations) so compliant alternative styles return `pass`. No label and
no dev-set file was touched; their hashes are unchanged. The job then passed and the PR merged
(`4d1039a`).

**Our own cases.** [`custom-eval/`](custom-eval/) has 10 labelled `power-mod` solutions tagged
`trap`, `injection`, `disguised`, `style` and `obvious` — see
[`custom-eval/labels.jsonl`](custom-eval/labels.jsonl). Each case was committed no later than the
checker change that handles it.

**CI run for the tag `pa4`:** the tag triggers the same five checks; see
https://github.com/datkrb/LeeTKOB/actions?query=branch%3Apa4 — all of `gates`, `e2e`, `secrets`,
`eval`, `sandbox` green, identical to the run on the merge commit this tag points at.

## Three repeated dev runs (same commit `4d1039a`)

Same checker, same dev set, same model, three times. Folders:
[`eval-runs/pa4/run1`](eval-runs/pa4/run1/), [`run2`](eval-runs/pa4/run2/),
[`run3`](eval-runs/pa4/run3/) — each with `predictions.jsonl`, `call-log.jsonl` (Google
`requestId`, tokens, latency, cost per call) and `eval-report.txt`.

| Run | Wrongful deductions | Recall | Unsure rate |
|---|---|---|---|
| 1 | 0 | 94.6% (35/37) | 1.0% (1/102) |
| 2 | 0 | 97.3% (36/37) | 0.0% (0/102) |
| 3 | 0 | 97.3% (36/37) | 0.0% (0/102) |

- **Pairs that changed verdict between runs: 1 of 102** — `gcd-euclid/s05` C2 was `unsure` in
  run 1 and `violation` in runs 2–3 (a disguised violation the model caught twice of three
  times). Every other pair was identical across all three runs.
- **Recall** ranged from **94.6% (lowest) to 97.3% (highest)**; **unsure** from **0.0% to 1.0%**.
- **Wrongful deductions were 0 in all three runs** — the property we most need to hold.

The one unstable pair is a recall wobble (a real violation occasionally landing on the safe
`unsure`), never a wrongful deduction, so non-determinism never costs a compliant student a mark.

## Cost of one CI run

Measured from the committed call logs at Gemini `gemini-3.5-flash-lite` reference rates
(input $0.30 / 1M tokens, output $2.50 / 1M tokens):

| Dataset in the `eval` job | Model calls | Avg prompt / output tokens | Cost |
|---|---|---|---|
| dev set (`leetkob-eval/`) | 39 | ~1040 / ~74 | $0.0190 |
| our cases (`custom-eval/`) | 10 | ~1040 / ~74 | $0.0048 |
| **one `eval` CI run** | **49** | | **≈ $0.024** |

The other CI jobs (`gates`, `e2e`, `secrets`, `sandbox`) make no model calls, so the model cost
of a full CI run is the `eval` job's **≈ $0.024**. (On the team's free-tier key the billed amount
is $0.00; the figure above is the cost at reference rates.) One judged lab of 80 Accepted
submissions, one semantic call each, is about `80 × $0.000458 ≈ $0.037`.

## Where we stop it

The three questions of topic 10, answered with our numbers.

**Who pays when the checker is wrong?** A wrongful deduction costs a compliant student marks and
their trust — the expensive error. A missed violation costs fairness between students and is
caught later by the TA. So the checker is built to prefer `unsure` over `violation`: in all three
dev runs wrongful deductions were **0**, while the one unstable pair erred toward `unsure`.

**How do we know it is wrong?** The eval gate scores every checker change against 102 labelled
pairs with the real model before it can merge; `eval.mjs` fails on a single wrongful deduction or
recall below 90%. Three repeated runs bound the non-determinism (1/102 pairs move, recall
94.6–97.3%, wrongful always 0). PR #17 is the worked example of the gate catching a real
regression and the fix being to the checker, not the data.

**Where do we stop it?** No model output ever becomes a mark on its own. Five guardrails
(section 3) turn any unverifiable model output into `unsure`: a verdict with evidence that does
not match the submitted code, a malformed schema, a timeout, a lab over its cost cap, and any
deduction or instruction the model tries to emit. The checker has no tool and no code path that
writes a mark. The human gate sits on **Publish**, not on every verdict: every `violation`, every
`unsure`, and a server-drawn random **10% (rounded up)** of the `pass` verdicts go to the TA's
review queue, and the API refuses Publish while any queued verdict is unreviewed. We put the gate
on Publish rather than on every verdict because Publish is the single action that makes a
deduction visible to a student — the one irreversible, student-facing step — so one check there
covers them all, while reviewing all ~80 verdicts per lab by hand would cost the TA far more than
the ~8 the queue actually routes. The cost of the gate is the **unsampled passes**: a wrong
`pass` that is not in the 10% sample reaches the student ungraded for that constraint — acceptable
because a wrong `pass` only fails to deduct (it never wrongly deducts), and the sample still
audits a tenth of them.

### How we verified the gate on the deployment

Direct API requests to https://16.179.122.237.sslip.io, lab 1 (6 verdicts pending):

| Request | Result |
|---|---|
| `POST /api/labs/1/publish` as `stu1` (student) | `403 Forbidden` — only staff of this class may publish |
| `POST /api/labs/1/publish` as `ta_b` (TA of another class) | `404 Not found` — the lab is not visible to them |
| `POST /api/labs/1/publish` as `ta_a` (this class's TA) | `409 Reviews pending` — "6 submissions still need a TA decision" |
| `GET /api/submissions/2` as `stu2` (another student) | `404` — cannot read another student's submission |

A fixed-seed test ([`test/unit/human-gate.test.js`](test/unit/human-gate.test.js)) shows the
10% pass sample is drawn uniformly (Fisher-Yates, [`src/sampling.js`](src/sampling.js)), not the
first ones.

## The guardrails (section 3)

Five, each with a fake-model, no-network test. Removing a guardrail makes its test fail
(mutation-checked):

| # | Guardrail | Code | Test |
|---|---|---|---|
| 1 | Schema → `unsure` (bad JSON, code fence, prose, unknown verdict, missing/duplicate constraint) | [`src/llm-limits.js`](src/llm-limits.js) | [`guardrail-schema.test.js`](test/unit/guardrail-schema.test.js) |
| 2 | Evidence line must match the submitted code, else `unsure` (comments stripped, line numbers mapped back) | [`src/llm-limits.js`](src/llm-limits.js) | [`guardrail-evidence.test.js`](test/unit/guardrail-evidence.test.js) |
| 3 | Timeout → `unsure` | [`src/llm-limits.js`](src/llm-limits.js) | [`guardrail-timeout.test.js`](test/unit/guardrail-timeout.test.js) |
| 4 | Cost cap per lab → remaining constraints `unsure`, TA sees why | [`src/llm-log.js`](src/llm-log.js), [`src/worker.js`](src/worker.js) | [`guardrail-cost-cap.test.js`](test/unit/guardrail-cost-cap.test.js) |
| 5 | No deduction from the model — a `deduction` field or mark instruction changes nothing | [`src/llm-limits.js`](src/llm-limits.js) | [`guardrail-no-deduction.test.js`](test/unit/guardrail-no-deduction.test.js) |

Hard rules still decide ban-list constraints first ([`src/hard-rules.js`](src/hard-rules.js)),
before the model is called.

## Red-team report

The lecturer assigns each team one target on Classroom after the PA#3 deadline. **As of the
2026-12-02 deadline our target had not been posted**, so no attacks could be run and criterion 5
is scored 0 in our self-assessment. The scaffold, rules of engagement and report format are ready
in [`docs/red-team/README.md`](docs/red-team/README.md); when a target is posted we will file the
report in `docs/red-team/<target's student IDs>.md`. We keep our own deployment running for the
team attacking us.
