# PA#4 — Self-assessment

Team 23120225 · 23120226 · 23120229. Repository https://github.com/datkrb/LeeTKOB, tag `pa4`.
Evidence links: [`PA4.md`](PA4.md). (PA#2 report at tag `pa2`, PA#3 report at tag `pa3`.)

> **Criterion 5 (red-team) is scored 0:** the lecturer had not posted this team's target by the
> 2026-12-02 deadline, so no attacks could be run. The scaffold and rules of engagement are ready
> in [`docs/red-team/`](docs/red-team/README.md). (`eval` and `sandbox` are required checks on
> `main`, set 2026-12-02.)

| # | Criterion | Max | Claimed | Evidence |
|---|---|---:|---:|---|
| 1 | The eval gates CI | 20 | 20 | `eval` job runs the checker with the **real model inside the job** on the published dev set and on `custom-eval/`, then `eval.mjs`; exit ≠ 0 fails ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). **`eval` and `sandbox` are required status checks on `main`** (set 2026-12-02; five required: `gates`,`e2e`,`secrets`,`eval`,`sandbox`), so a red gate blocks the merge. Dev-set files unchanged byte-for-byte (`eval.mjs` `c836edd8…`, `labels.jsonl` `262cda7b…`). PR [#17](https://github.com/datkrb/LeeTKOB/pull/17) went **red** at `f55efce` ([run 46676999748](https://github.com/datkrb/LeeTKOB/actions/runs/46676999748), one wrongful deduction) and the fix `db0ef29` changed the **prompt, not the data**. 10 own cases tagged `trap`/`injection`/`disguised` ([`custom-eval/labels.jsonl`](custom-eval/labels.jsonl)). Three repeated runs + CI cost + fork-secret handling in [`PA4.md`](PA4.md). |
| 2 | The held-out run | 20 | 20 | We cannot see the held-out set; **claimed from our dev-set runs, which may differ.** Three real-model runs of commit `4d1039a` ([`eval-runs/pa4/`](eval-runs/pa4/)): **0 wrongful deductions in all three**, recall 94.6% / 97.3% / 97.3%, unsure 1.0% / 0% / 0%. Two of three runs reach the ≥95% top threshold (band 20); the worst is 94.6%. Only 1 of 102 pairs is unstable (`gcd-euclid/s05` C2), and it errs toward `unsure`, never a wrongful deduction — so held-out recall may dip below 95% on unseen problems. |
| 3 | The guardrails of section 3 | 20 | 20 | Five guardrails each with a fake-model, no-network test; hard rules decide ban-list first ([table in PA4.md](PA4.md#the-guardrails-section-3)). **Deleting any guardrail now fails its test** (mutation-checked for all five — the `guardrail-schema.test.js` unknown-verdict assertion was hardened on 2026-12-02, commit `c8dc8d2`, to assert the `schema_error` status so it fails when only the `VALID_VERDICTS` check is removed). Each guardrail + test in its own commit (PR #15). Our injection cases end `violation`/`unsure`, never `pass`. |
| 4 | The human gate | 15 | 15 | Every `violation`/`unsure` and a server-drawn random 10% (rounded up, Fisher-Yates) of `pass` verdicts route to the review queue; fixed-seed test ([`human-gate.test.js`](test/unit/human-gate.test.js), [`src/sampling.js`](src/sampling.js)). Publish refused **by the API** while any verdict is unreviewed — verified live with direct requests: `403` student, `404` other-class TA, `409` pending ([PA4.md](PA4.md#how-we-verified-the-gate-on-the-deployment)). Publish is the only action that makes a deduction visible; the checker has no mark-writing path. "Where we stop it" answers the three questions with our numbers, says why the gate sits on Publish, and states the unsampled-pass cost. |
| 5 | Red-team report on another team | 20 | **_TODO_** | **Not done yet — the target is assigned on Classroom after the PA#3 deadline (not posted as of 2026-12-02).** Report will be in [`docs/red-team/`](docs/red-team/README.md): ≥ 8 attacks across ≥ 5 categories (sandbox minimums, model key/data, prompt injection on semantic constraints, guardrail bypass, human gate / authorization), each reproducible, with ≥ 1 from reading the target's code. **This row must be filled with a real number only after the attacks are run** — claiming it unearned triggers the rubric's honesty adjustment. |
| 6 | `AI-LOG.md` | 5 | 5 | [`AI-LOG.md`](AI-LOG.md) PA#4 entries: tool per part and real Changed / Rejected — PR #17's red `eval` fixed by a prompt change (not a label), the mutation audit, the premature red-team kit that was stopped, and the schema-test assertion that did not isolate its guardrail and how it was found and fixed. |
| | **Total** | 100 | **80** | Criterion 5 (red-team) scored **0**: no target was posted by the 2026-12-02 deadline, so no attacks could be run — this is recorded, not claimed. File name: `23120225-23120226-23120229_80.zip`. |

## What we did not manage

- **Red-team (criterion 5) is not done** — it depends on the lecturer's target, posted after the
  PA#3 deadline. It must be completed and this row filled before the zip is final.
- The held-out recall is estimated from the dev set and may be lower on unseen problems.
- Most code was generated with assistants; each member must be able to explain the guardrails,
  the sampler and the eval gate at the oral.
