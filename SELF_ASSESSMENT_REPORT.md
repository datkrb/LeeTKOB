# PA#3 — Self-assessment

Team 23120225 · 23120226 · 23120229. Repository https://github.com/datkrb/LeeTKOB, tag `pa3`.
Evidence links: [`PA3.md`](PA3.md). (The PA#2 report is at tag `pa2`.)

> **Draft written 2026-11-29 from what is verified now.** Rows 1, 4 and 6 are claimed at their
> current level: no public deployment and no committed real-model run exist yet. When the team
> finishes those (see [`docs/pa3-handoff.md`](docs/pa3-handoff.md)), raise those rows, put the
> evidence in the last column, and rename the zip to the new total.

| # | Criterion | Max | Claimed | Evidence |
|---|---|---:|---:|---|
| 1 | The flow, end to end, on your deployment | 15 | 10 | The whole flow runs through the product's own API and `/app` screens ([contract](docs/contract/labs.md), [tests](test/unit/lab-flow.test.js)): TA creates the sort-merge lab from its files, student submits s01/s04/s09, each goes queued → judged 7/7 in real sandbox containers, the review queue shows verdict, evidence line and the TA's deduction, `ta_b` gets 404. Verified with `docker compose` locally, not yet on a public URL → 8–12 band. **13–15 once deployed** and walked through. |
| 2 | Queue and sandbox | 20 | 18 | Nine minimums, one attack each in [`test/sandbox/attacks/`](test/sandbox/attacks/), run by the `sandbox` CI job: green on PR #13 ([run 46265294823](https://github.com/datkrb/LeeTKOB/actions/runs/46265294823)) and locally 10/10. Compiling happens in the sandbox. Queue in SQLite ([`src/queue.js`](src/queue.js)), separate worker process ([`src/worker.js`](src/worker.js)); stop/start exactly-once is a test in [`test/unit/worker.test.js`](test/unit/worker.test.js). Below 20 because the markers' own attacks on the deployment are not yet tested. |
| 3 | Hard rules first | 15 | 15 | [`src/hard-rules.js`](src/hard-rules.js) tokenizes C++ (comments and strings are not code); traps tested in [`test/unit/hard-rules.test.js`](test/unit/hard-rules.test.js). Model-off run on the dev set: **0 wrongful deductions**, and all **55 of 55** ban-list pairs decided (none `unsure`); the model is not called for a constraint a hard rule decided ([`src/checker.js`](src/checker.js)). |
| 4 | The model judges the semantic constraints | 20 | 8 | Real Gemini call for the semantic constraints ([`src/llm.js`](src/llm.js)); prompt holds statement, constraints and code with comments and the student's name stripped ([`src/strip.js`](src/strip.js)); output is pass/violation/unsure + evidence lines, no deduction; call log with request id, model, tokens, time, cost ([`src/llm-log.js`](src/llm-log.js)). **Missing: the committed real dev-set run and the cost of one lab**, so this is in the 4–10 band at best. 17–20 once `eval-runs/dev-run/` is committed with genuine request ids and PA3.md has the cost arithmetic. |
| 5 | First limits, and the review queue | 10 | 8 | Schema/evidence check and timeout both become `unsure`, tested with a fake model and no network ([`test/unit/llm-limits.test.js`](test/unit/llm-limits.test.js)). Verdicts land only in the TA's review queue; Publish refuses while anything is queued, judging or unreviewed ([contract §7](docs/contract/labs.md), tests). Below 10: what the student sees before publishing (judge result only) is not yet backed by a cited product-owner FAQ entry. |
| 6 | The checker command and a first eval | 10 | 7 | One command + [`Dockerfile.checker`](Dockerfile.checker) (README); the image with `MODEL_OFF=1` and `--network none` on the dev set writes a valid file, `eval.mjs` exits 1 (never 2); works from `statement.md`/`constraints.json` alone; dev set byte-identical to the published one (git blob ids match); own cases in [`custom-eval/`](custom-eval/) (6, with trap and injection). Below 9: no committed real-model run to re-score yet. |
| 7 | Tests first, one part per commit | 5 | 4 | Tests land before their code: sandbox `a983539` → `3dcce8d`, queue `e217ddd` → `44157ee`, limits `f84ad51` → `2f17f3f`, flow `7c254e3` → `f3154b5`, seed `946ffc3` → `708c4b9`. One test fix `0ce2cb4` (the "no token" call really sent a token; assertion unchanged) is its own commit before the code. −1: a few team commits mix a part with its wiring (e.g. `f324ecc` hard rules + MODEL_OFF in the checker). |
| 8 | `AI-LOG.md` | 5 | 5 | [`AI-LOG.md`](AI-LOG.md): tool per part and real Changed / Rejected entries, e.g. the assistant's wrong claim that the worker never called the model, the blocked `taskkill`, the publish bug the flow test caught. |
| | **Total** | **100** | **75** | File name: `23120225-23120226-23120229_75.zip` (update if rows change) |

## What we did not manage

- No public deployment yet at the time of this draft (criterion 1 and the PA#4 red team need it).
- No committed real-model dev-set run, so recall and unsure rate with the model, and the cost of
  one lab of 80 submissions, are not measured.
- No screen recording yet.
- The student-visible behaviour before publishing follows our own choice (judge result only), not
  a cited product-owner FAQ entry.
- Most code was generated with assistants (Claude Code, Gemini); each member must read the
  contract, the worker and the sandbox runner before the oral.
