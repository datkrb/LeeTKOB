# PA5 · Self-assessment

Team 23120225 · 23120226 · 23120229. [Walkthrough and operating instructions](PA5.md).
The previous assessment is in `git show pa4:SELF_ASSESSMENT_REPORT.md`.

This report is part of the commit tagged `pa5`, so it cannot contain checks made after
tagging. Row 1 is claimed on the condition that `/version` reports the `pa5` commit during
the marking window. The public load run used commit `351fb70`. The scheduling change in
`a2fe90a` has a separate isolated replay.

| # | Criterion | Maximum | Claimed | Evidence |
| --- | --- | ---: | ---: | --- |
| 1 | Public deployment of the tagged release | 10 | 9 | [App](https://3.106.166.85.sslip.io/app), [version](https://3.106.166.85.sslip.io/version), [accounts](docs/evidence/pa5/public-checks.md#roles) and [rollback](deploy/README.md) with a [local rollback check](docs/evidence/pa5/rollback.txt). One point is held back because rollback was not exercised on the public host. |
| 2 | Publishing, appeals and live results | 20 | 20 | [Two student sessions](docs/evidence/pa5/public-checks.md#walkthrough), [accepted appeal and audit tests](test/contract/appeals.contract.test.js). [Both UI refusals, acceptance and mark history](docs/evidence/pa5/public-checks.md#appeals). |
| 3 | Logs, metrics and traces | 20 | 20 | [Operations](https://3.106.166.85.sslip.io/ops), [trace](docs/evidence/pa5/public-checks.md#model-recovery), [alert and dashboard](docs/evidence/pa5/public-slo-trace.png), [matching server log](docs/evidence/pa5/public-audit.txt#L2), [alert history](docs/evidence/pa5/verified-ops.png), [observer permissions](docs/evidence/pa5/public-checks.md#roles). |
| 4 | 80 concurrent submissions | 20 | 19 | [Public original output](docs/evidence/pa5/public-load.txt), [analysis and change](load/RESULT.md). All 80 completed. The faster replay used simulated inference. |
| 5 | Incident report | 20 | 20 | [Controlled rehearsal](docs/postmortem/2026-12-16-premature-publish.md), reproducible before and after `41569a5`. |
| 6 | AI use and measured cost | 10 | 10 | [PA5 entries](AI-LOG.md), [lab 3 cost](docs/evidence/pa5/public-audit.txt#L1) and [client failure](docs/evidence/pa5/public-checks.md#model-failure). |
| | Total | 100 | **98** | File name: `23120225-23120226-23120229_98.zip`. |

The load row leaves one point open for the independent rerun. The 60-second objective is our own SLO. The rubric allows 15 minutes for all 80 results.

## What we did not manage

- The public burst crossed the judge SLO. After the scheduling change
  only the sandbox and simulated reviewer were exercised at that scale. We have not
  validated a second live-model burst. The configured token prices give a reference cost.
  The last call can take the total slightly above the pre-call limit.
- The real-model `eval` job failed on two `main` runs on 16 December
  ([first](https://github.com/datkrb/LeeTKOB/actions/runs/49754488050),
  [second](https://github.com/datkrb/LeeTKOB/actions/runs/49759627530)) and passed on the
  [latest one](https://github.com/datkrb/LeeTKOB/actions/runs/51138110054). A model verdict can
  still change between runs.
- Three ways to disguise a banned call still pass the hard rule, checked on 23 December: a
  backslash-newline inside the name, `(qsort)(...)` and macro token pasting. We left the checker
  unchanged on release day. A TA can still override the verdict before publishing.
