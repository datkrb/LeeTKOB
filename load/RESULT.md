# Load report · 16 December 2026

## Public run

[HTTPS target](https://3.106.166.85.sslip.io) · build `351fb706f6dbd99edfee51cd7ed60b5d488267f9`
· lab 3 · 06:16:53.171 UTC · [live dashboard](https://3.106.166.85.sslip.io/ops)
· [repeat the run](../PA5.md#reproduce-the-burst).

**80 different students submitted once. All 80 reached Accepted, with zero duplicates,
refusals or HTTP 5xx.** The 95th percentile was 92.366 seconds. The queue drained within
the 15-minute rubric limit. The stricter 60-second judge objective was missed.

The host had 2 vCPUs, 1.9 GiB RAM and no swap. The load container ran off-host with
network access only. Each request sent the same [C++17 fixture](fixtures/sum.cpp) to
one lab with one test, a hard prohibition on `std::accumulate` and a semantic loop and
storage constraint. The [sandbox](../src/sandbox.js) ran throughout. We used two judge
slots, no host mounts or network in student containers, a read-only root, UID 10001,
one CPU and 256 MiB per sandbox. The OpenAI-compatible model ID was `all-models`.

![Public operations at 06:18:10 UTC while 21 submissions were queued](../docs/evidence/pa5/public-slo-trace.png)

[Dashboard snapshots](../docs/evidence/pa5/public-load-metrics.txt) ·
[lab aggregates and SLO event](../docs/evidence/pa5/public-audit.txt).

The dashboard covers all traffic including negative checks and earlier lab 1 errors.
The runner's own HTTP status counts appear below. Percentiles use nearest rank over
unique students' server timestamps from receipt to final judge result. Drain measures
first receipt to last finished job, including constraint review. The server's 1.289 s
arrival spread includes network and admission overhead. Client dispatch took 33 ms.

### Original container output

[Captured stdout](../docs/evidence/pa5/public-load.txt)

```text
{"base":"https://3.106.166.85.sslip.io","commit":"351fb706f6dbd99edfee51cd7ed60b5d488267f9","lab":3,"startTime":"2026-12-16T06:16:53.171Z","students":80}
{
  "accepted": 80,
  "refused": {},
  "failed": 0,
  "dispatchMs": 33,
  "created": 80,
  "unique": 80,
  "duplicates": 0,
  "final": 80,
  "failures": {},
  "p50Ms": 51487,
  "p95Ms": 92366,
  "arrivalSpreadMs": 1289,
  "queueDrainMs": 94941,
  "reachedModel": 71,
  "modelCalls": 71,
  "costUsd": 0.0505078,
  "statuses": {
    "200": 66,
    "201": 1,
    "202": 80
  },
  "elapsedMs": 96026
}
```

### What saturated first

The worker waited for an entire semantic check before reusing a judge slot. Per-lab
calls run one at a time to protect the cost cap. The 71 successful calls averaged
1,274 ms versus roughly 0.5 s for the sandbox. At 06:18:10 UTC the oldest waiting job
was 76 s old. The [trace of submission 26](../docs/evidence/pa5/public-slo-trace.png)
shows 26,118 ms queued, 414 ms in the sandbox and 1,079 ms in the model. There was
no provider timeout in this lab. The evidence points to worker scheduling as the
first bottleneck. CPU and memory utilization were not continuously sampled.

[Commit a2fe90a](https://github.com/datkrb/LeeTKOB/commit/a2fe90aca915312c8d09e3965ca108202efa1fa1)
lets each sandbox slot take another submission while a separate [review queue](../src/review-queue.js)
serializes spending within a lab. The worker caps outstanding work at 80. Publication
still waits for all counted jobs and TA decisions. The
[regression test](../test/unit/worker.test.js) holds the first model call open while
four submissions reach a judge result with a single slot.

### Model spend

The [lab 3 audit](../docs/evidence/pa5/public-audit.txt#L1) recorded 144,926 input and
2,812 output tokens. At the configured reference rates of $0.30 and $2.50 per million,
the recorded cost was **$0.0505078**. The cap is checked before each call. Call 71 took
the lab $0.0005078 over the $0.05 threshold. The remaining nine semantic verdicts became
`unsure` for manual review. These are application cost metrics, not a provider invoice.

The semantic prompt became longer on 22–23 December. The same two programs cost a third more
on the new build ([$0.0023280 for submissions 86 and 87](../docs/evidence/pa5/release-check.txt)
against $0.0017449 in lab 2). A new burst should therefore reach the $0.05 cap after fewer
than 71 calls and leave more than nine verdicts `unsure`. That is the cap working as intended.
It does not affect the judge results. We have not run a second live-model burst.

## Comparison runs

| Run and UTC start | Build | Final | Arrival spread | p50 | p95 | Drain |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Local, one slot 05:20:24.041 | `7df3707` | 80 | 2.018 s | 22.411 s | 41.496 s | 45.459 s |
| Local, two slots 05:21:54.555 | `e7317f9` | 80 | 1.830 s | 14.614 s | 26.226 s | 29.309 s |
| Public, real model 06:16:53.171 | [351fb70](../docs/evidence/pa5/public-load.txt) | 80 | 1.289 s | 51.487 s | 92.366 s | 94.941 s |
| EC2 isolated replay 06:23:31.531 | [05d4adb](../docs/evidence/pa5/ec2-replay.txt) | 80 | 1.018 s | 11.073 s | 20.498 s | 92.840 s |

Both local runs used Docker Desktop and `http://web:3007` with real sandboxes and
`MODEL_OFF=1`. Neither contacted a provider. The baseline dashboard
showed 66 waiting and one running. [Commit e2ac6ab](https://github.com/datkrb/LeeTKOB/commit/e2ac6abbb02f71d966eb92c293d3e80f7441b879)
enabled two slots. Use `git show 5cf770f:docs/evidence/pa5/baseline.txt` for the first run
and substitute `two-slots.txt` for the second. The matching screenshots use `.png`.

**The last row is a controlled simulation.** The same EC2 machine ran a separate web
instance, fresh volume and internal Docker network. The worker had no network, used the
real sandbox and a local test double. The double waited for each recorded lab 3 latency
in call order, replayed token counts and cost, and returned a valid semantic pass.
The $0.0505078 in that output is replayed data. No additional model call was billed.
The load client was on the same host. The run tests scheduling and cap behavior.
The new public p95 with live inference remains unmeasured. Host contention, a cold
compiler, different models and remote latency can all change it.
