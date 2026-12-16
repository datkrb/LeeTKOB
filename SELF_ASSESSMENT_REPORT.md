# PA5 · Provisional self-assessment

Team 23120225 · 23120226 · 23120229. [Walkthrough and operating instructions](PA5.md).
The previous assessment is in `git show pa4:SELF_ASSESSMENT_REPORT.md`.

These provisional marks cover the work visible before tagging. The public run used
commit `351fb70`. The scheduling change in `a2fe90a` has a separate isolated replay.
The release tag and checks during the marking window remain outstanding.

| # | Criterion | Maximum | Provisional | Evidence |
| --- | --- | ---: | ---: | --- |
| 1 | Public deployment of the tagged release | 10 | 0 | [App](https://3.106.166.85.sslip.io/app), [version](https://3.106.166.85.sslip.io/version), [accounts](docs/evidence/pa5/public-smoke.txt) and [rollback](deploy/README.md) verified in part. The `pa5` tag is pending. |
| 2 | Publishing, appeals and live results | 20 | 20 | [Two student sessions](docs/evidence/pa5/verified-walkthrough.txt), [student view](docs/evidence/pa5/verified-student.png), [accepted appeal and audit tests](test/contract/appeals.contract.test.js). [Both UI refusals, acceptance and mark history](docs/evidence/pa5/public-accept.txt). |
| 3 | Logs, metrics and traces | 20 | 20 | [Operations](https://3.106.166.85.sslip.io/ops), [trace](docs/evidence/pa5/verified-traces.txt), [alert and dashboard](docs/evidence/pa5/public-slo-trace.png), [matching server log](docs/evidence/pa5/public-audit.txt#L2), [alert history](docs/evidence/pa5/verified-ops.png), [observer permissions](docs/evidence/pa5/roles-check.txt). |
| 4 | 80 concurrent submissions | 20 | 19 | [Public original output](docs/evidence/pa5/public-load.txt), [analysis and change](load/RESULT.md). All 80 completed. The faster replay used simulated inference. |
| 5 | Incident report | 20 | 20 | [Controlled rehearsal](docs/postmortem/2026-12-16-premature-publish.md), reproducible before and after `41569a5`. |
| 6 | AI use and measured cost | 10 | 10 | [PA5 entries](AI-LOG.md), [lab 3 cost](docs/evidence/pa5/public-audit.txt#L1) and [client failure](docs/evidence/pa5/public-traces.txt). |
| | Total | 100 | **89** | Reassess at release before naming the submission archive. |

Deployment points are held back until release. The load row leaves one point open for the independent rerun. The 60-second objective is our own SLO. The rubric allows 15 minutes for all 80 results.

## What remains

No remote CI result, final release tag, continuous post-tag video or marking-window
availability claim. The public burst crossed the judge SLO. After the scheduling change
only the sandbox and simulated reviewer were exercised at that scale. We have not
validated a second live-model burst. The configured token prices give a reference cost.
The last call can take the total slightly above the pre-call limit.
