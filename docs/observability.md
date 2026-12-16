# Inspect a submission

Open [Operations](https://3.106.166.85.sslip.io/ops) and enter the read-only credential
from the private access sheet. Copy the numeric ID from the student's submission row,
enter it in **Submission ID** and click **Find trace**. Expand **Structured logs** to see
each event with UTC epoch milliseconds, level, service, outcome and submission ID.
The observer can read metrics and traces only. The token cannot grade, submit or publish.

## Trace and metrics

The trace key is the durable submission ID in SQLite. The HTTP span is committed with the
submission and job. The worker carries the same key from queue admission through the sandbox,
review wait, hard rules, any model call and the final transaction. A retried request adds `http.retry`.
An unsuccessful judge result ends before the hard rules. Hard-only labs and calls skipped
by the cost cap have no model span. Timeouts and errors are visible. Only model name, total
tokens, latency, outcome and calculated cost appear in the trace. Runtime traces omit source,
prompts, response bodies, account identifiers and credentials.

- `GET /api/ops/submissions/{id}` returns the same timeline as JSON. Intervals can overlap.
- `GET /api/ops` shows counts and rates for the current and four preceding minute buckets.
  Errors include HTTP 4xx and 5xx. Server errors count 5xx separately. The current queue
  depth excludes running jobs. Judging and reviewing are shown separately. Oldest age uses the earliest waiting submission.
- Sandbox durations, model call counts, latency, errors, timeouts, verdict mix and lab
  spend are cumulative for the database. Unsure share uses all stored constraint verdicts.
  Spend uses observed token counts and configured reference rates. It is not a billing export.
- The page refreshes every three seconds. Times use UTC. Check the alert history before and
  after a drill. It shows the latest 100 state changes.

## Judge SLO

At least 95% of eligible submissions in a rolling 15-minute window should have a judge
result within 60 seconds. Count time from `submission_details.created_at` to `judged_at`,
including queue wait and sandbox time. Exclude pending work younger than 60 seconds.
Overdue jobs without a result and internal errors count as misses. Later model processing
and staff review are outside the judge interval.

Every five seconds the web process [evaluates the objective](../src/ops/metrics.js).
Below 95% it writes a `fired` transition to SQLite and emits a structured `judge-slo` warning.
A ratio of at least 95% or an empty window clears the alert. A silent worker therefore
cannot hide an expired job. The web process and database must themselves be available.

## Controlled local drill

On 16 December 2026, build `e7317f9`, we queued one submission with the worker stopped,
then started the worker and submitted 20 more. The [capture](evidence/pa5/slo.txt#L3-L8)
includes the observer snapshots, trace and two actual web log entries.

| UTC | Evidence |
| --- | --- |
| 05:22:08.446 | HTTP submission 1 began. Its queue span lasted 64,987 ms. |
| 05:23:12.532 | Alert fired with 1 miss out of 1. The oldest job exceeded 60 seconds. |
| 05:23:22.535 | Alert resolved at 20/21 within target (95.24%). |

[Dashboard during the breach](evidence/pa5/slo.png) · [Test with a timed-out model, model error, cost cap and redaction checks](../test/unit/telemetry.test.js).
The isolated drill used the real sandbox with model calls disabled. It has its own database.

## Public burst

On 16 December at 06:17:55.724 UTC the public web monitor recorded 32 misses among
84 eligible submissions (61.90% on time). Match epoch `1797401875724` in the
[web log](evidence/pa5/public-audit.txt#L2) to the third [dashboard snapshot](evidence/pa5/public-load-metrics.txt#L3)
and [alert screenshot](evidence/pa5/public-slo.png). The [load report](../load/RESULT.md)
explains the scheduling change. The alert remains visible in the deployment's alert history.

### Public alert history on 16 December 2026

[Observer view](evidence/pa5/verified-ops.png) and [recorded transitions](evidence/pa5/public-accept.txt#L8)
show 32 misses out of 84 at 06:17:55.724 UTC. At 06:31:54.713 UTC the rolling
window emptied (0/0) and the monitor resolved the alert. This transition alone
cannot establish performance under a new burst.
