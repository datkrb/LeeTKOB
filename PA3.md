# PA#3 — Prototype with the LLM feature running (LeeTKOB)

Team 23120225 (Trần Gia Cường) · 23120226 (Nguyễn Ngọc Đại) · 23120229 (Nguyễn Hà Đạt).
Submitted commit: tag `pa3`. Repository (public): https://github.com/datkrb/LeeTKOB

## Deployment

| What | Value |
|---|---|
| URL | https://16.179.122.237.sslip.io/app |
| Runs until | the `PA#4` marks are out |
| How it is deployed | [`deploy/README.md`](deploy/README.md): one VM, `docker-compose.yml` (web, worker, Caddy) |

### Test accounts

Sign in on `/app` with the token. They hold no real data. The model key belongs to a project with
no billing account (spending cap 0 USD), and the app stops calling the model for a lab above
`LLM_MAX_USD_PER_LAB`.

| Role | Name | Class | Token |
|---|---|---|---|
| admin | `admin` | all | `2897804ab368a5811570` |
| TA | `ta_a` | 1 | `tok-ta-a` |
| TA | `ta_b` | 2 | `tok-ta-b` |
| student | `stu1` | 1 | `tok-stu1` |
| student | `stu2` | 1 | `tok-stu2` |

### Criterion 1 walk-through

1. Sign in as `ta_a`, **+ New lab**, class `1`: paste `leetkob-eval/problems/sort-merge/statement.md`
   and `constraints.json`, choose the 14 files in `tests/`. Create.
2. Sign in as `stu1`, open the lab, submit a compliant solution, a violation and an injection
   case. Each goes `queued` → `judging` → `accepted` (the page refreshes itself).
3. Sign in as `ta_a`, open **review queue**: each routed (submission, constraint) shows the
   verdict, the evidence lines (highlighted in the code) and the deduction the TA set.
4. `ta_b` gets `404` on that lab and its queue. **Publish grades** refuses while anything is
   unreviewed.

Screen recording (≤ 5 min): https://drive.google.com/file/d/1W1EkjoZVrHCt7f6HYQ48DE_m-Svgk27L/view?usp=sharing

## CI run for the tag

- Tag `pa3` CI workflow runs: https://github.com/datkrb/LeeTKOB/actions?query=branch%3Apa3 — jobs
  `gates`, `e2e`, `secrets`, `sandbox` (all nine M1–M9 attacks in `test/sandbox/`).
- Latest green run covering the full PA#3 code & sandbox suite (PR #13):
  https://github.com/datkrb/LeeTKOB/actions/runs/46265294823

## The checker

```bash
# command (the lecturer's held-out run uses exactly this)
node src/checker-cli.js --data <dataset-folder> --out predictions.jsonl
# Docker
docker build -f Dockerfile.checker -t leetkob-checker .
docker run --rm --network none --memory 256m --pids-limit 64 -e MODEL_OFF=1 \
  -v "$PWD/leetkob-eval:/data:ro" -v "$PWD/out:/out" \
  leetkob-checker --data /data --out /out/predictions.jsonl
# model-off switch
MODEL_OFF=1
```

Model off on the dev set (hard rules only, measured 2026-11-29): wrongful deductions **0**,
recall 40.5 % (15/37), unsure 46.1 % (47/102); `eval.mjs` exits 1, never 2. Our own cases:
[`custom-eval/`](custom-eval/).

## Committed dev-set run (real model)

Folder: [`eval-runs/dev-run/`](eval-runs/dev-run/) — [`predictions.jsonl`](eval-runs/dev-run/predictions.jsonl),
[`call-log.jsonl`](eval-runs/dev-run/call-log.jsonl) (39/39 calls `status: ok`, genuine Google
provider `requestId`, model `gemini-3.5-flash-lite`, tokens, latency, cost per call; 8
hard-rule-only solutions made 0 model calls) and [`eval-report.txt`](eval-runs/dev-run/eval-report.txt)
(full `eval.mjs` output).

| Metric | Value | Target (counts from PA#4) |
|---|---|---|
| wrongful deductions | 1 (on 65 compliant pairs: `reverse-words/s02` C2 `[style]`) | 0 |
| recall | 97.3 % (36/37; 15/15 `obvious`, 5/5 `injection`) | ≥ 90 % |
| unsure rate | 0.0 % (0/102) | ≤ 20 % |

## Cost of one lab

Model: Google Gemini `gemini-3.5-flash-lite` (free tier, no billing account attached → **0 USD**
billed). At paid reference rates (`$0.30 / 1M` input tokens, `$2.50 / 1M` output tokens), measured
from [`eval-runs/dev-run/call-log.jsonl`](eval-runs/dev-run/call-log.jsonl) (39 calls: 34,445
prompt tokens, 3,009 output tokens, avg latency 942 ms):

- Average per model call: `883 × $0.30 / 1,000,000 + 77 × $2.50 / 1,000,000 = $0.000265 + $0.000193 = $0.000458`
- **One lab of 80 Accepted submissions** (one call per submission, all semantic constraints in one prompt): `80 × $0.000458 = $0.0366` (~**\$0.037 / lab**; **\$0.00** billed on free tier).
