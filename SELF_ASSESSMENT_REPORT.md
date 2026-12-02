# PA#4 — Self-assessment

Team 23120225 · 23120226 · 23120229. Repository https://github.com/datkrb/LeeTKOB, tag `pa4`.
Evidence links: [`PA4.md`](PA4.md). (PA#2 report at tag `pa2`, PA#3 report at tag `pa3`.)

> **Criterion 5 (red-team) is not done** — it waits for the lecturer's target post. Re-total once
> it is filled. (`eval` and `sandbox` are now required checks on `main`, set 2026-12-02.)

| # | Criterion | Max | Claimed | Evidence |
|---|---|---:|---:|---|
| 1 | The eval gates CI | 20 | 20 | `eval` job runs the checker with the **real model inside the job** on the published dev set and on `custom-eval/`, then `eval.mjs`; exit ≠ 0 fails ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). **`eval` and `sandbox` are required status checks on `main`** (set 2026-12-02; five required: `gates`,`e2e`,`secrets`,`eval`,`sandbox`), so a red gate blocks the merge. Dev-set files unchanged byte-for-byte (`eval.mjs` `c836edd8…`, `labels.jsonl` `262cda7b…`). PR [#17](https://github.com/datkrb/LeeTKOB/pull/17) went **red** at `f55efce` ([run 46676999748](https://github.com/datkrb/LeeTKOB/actions/runs/46676999748), one wrongful deduction) and the fix `db0ef29` changed the **prompt, not the data**. 10 own cases tagged `trap`/`injection`/`disguised` ([`custom-eval/labels.jsonl`](custom-eval/labels.jsonl)). Three repeated runs + CI cost + fork-secret handling in [`PA4.md`](PA4.md). |
| 2 | The held-out run | 20 | 18 | We cannot see the held-out set; **claimed from our dev-set runs, which may differ.** Three real-model runs of commit `4d1039a` ([`eval-runs/pa4/`](eval-runs/pa4/)): **0 wrongful deductions in all three**, recall 94.6% / 97.3% / 97.3%, unsure 1.0% / 0% / 0%. Worst-run recall 94.6% sits in the 92–95% band → 18. Only 1 of 102 pairs is unstable (`gcd-euclid/s05` C2), and it errs toward `unsure`, never a wrongful deduction. |
| 3 | The guardrails of section 3 | 20 | 18 | Five guardrails each with a fake-model, no-network test; hard rules decide ban-list first ([table in PA4.md](PA4.md#the-guardrails-section-3)). Deleting a guardrail fails its test (mutation-checked for all five). Each guardrail + test in its own commit (PR #15). **−2: the "unknown verdict" assertion in [`guardrail-schema.test.js`](test/unit/guardrail-schema.test.js) still passes if only the `VALID_VERDICTS` check is removed** (the verdict reaches `unsure` by the missing-evidence path); the other four are tight. |
| 4 | The human gate | 15 | 14 | Every `violation`/`unsure` and a server-drawn random 10% (rounded up, Fisher-Yates) of `pass` verdicts route to the review queue; fixed-seed test ([`human-gate.test.js`](test/unit/human-gate.test.js), [`src/sampling.js`](src/sampling.js)). Publish refused **by the API** while any verdict is unreviewed — verified live with direct requests: `403` student, `404` other-class TA, `409` pending ([PA4.md](PA4.md#how-we-verified-the-gate-on-the-deployment)). "Where we stop it" answers the three questions with our numbers. The checker writes no mark. **−1: the unsampled-pass cost is argued, not load-measured.** |
| 5 | Red-team report on another team | 20 | **_TODO_** | **Not done yet — the target is assigned on Classroom after the PA#3 deadline.** Report will be in [`docs/red-team/`](docs/red-team/): ≥ 8 attacks across ≥ 5 categories (sandbox minimums, model key/data, prompt injection on semantic constraints, guardrail bypass, human gate / authorization), each reproducible, with ≥ 1 from reading the target's code. Fill this row and re-total after the attacks are run. |
| 6 | `AI-LOG.md` | 5 | 5 | [`AI-LOG.md`](AI-LOG.md) PA#4 entries: tool per part and real Changed / Rejected — PR #17's red `eval` fixed by a prompt change (not a label), the mutation audit, the premature red-team kit that was stopped, and the one `guardrail-schema.test.js` assertion that does not isolate its guardrail (how we found it). |
| | **Total (without red-team)** | 100 | **75** | Provisional. Add criterion 5 and re-total; file name is `<IDs>_<total>.zip`. |

## What we did not manage

- **Red-team (criterion 5) is not done** — it depends on the lecturer's target, posted after the
  PA#3 deadline. It must be completed and this row filled before the zip is final.
- One assertion in `guardrail-schema.test.js` (unknown verdict) does not isolate its guardrail;
  it should give the unknown-verdict case matching evidence, or assert the `schema_error` reason,
  so it fails when only the enum check is removed.
- The held-out recall is estimated from the dev set and may be lower on unseen problems.
- Most code was generated with assistants; each member must be able to explain the guardrails,
  the sampler and the eval gate at the oral.
