# PA#3 — Prototype with the LLM feature running (LeeTKOB)

Team 23120225 (Trần Gia Cường) · 23120226 (Nguyễn Ngọc Đại) · 23120229 (Nguyễn Hà Đạt).
Submitted commit: tag `pa3`. Repository (public): https://github.com/datkrb/LeeTKOB

> **Team checklist: [`docs/pa3-handoff.md`](docs/pa3-handoff.md).** **TODO before tagging** — every line marked TODO is filled in from a real run; nothing here
> is a placeholder for a number we did not measure.

## Deployment

| What | Value |
|---|---|
| URL | TODO `https://<domain>/app` |
| Runs until | the `PA#4` marks are out |
| How it is deployed | [`deploy/README.md`](deploy/README.md): one VM, `docker-compose.yml` (web, worker, Caddy) |

### Test accounts

Sign in on `/app` with the token. They hold no real data. The model key belongs to a project with
no billing account (spending cap 0 USD), and the app stops calling the model for a lab above
`LLM_MAX_USD_PER_LAB`.

| Role | Name | Class | Token |
|---|---|---|---|
| admin | `admin` | all | TODO (set by `TOKEN_ADMIN` on the VM; given here for the markers) |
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

Screen recording (≤ 5 min): TODO link

## CI run for the tag

TODO `https://github.com/datkrb/LeeTKOB/actions/runs/<id>` — jobs `gates`, `e2e`, `secrets`,
`sandbox` (the nine attacks M1–M9 of `test/sandbox/`).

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

Folder: TODO `eval-runs/dev-run/` — `predictions.jsonl`, `call-log.jsonl` (provider request id,
model, tokens, time, cost per call) and `eval-report.txt` (the full `eval.mjs` output).

| Metric | Value | Target (counts from PA#4) |
|---|---|---|
| wrongful deductions | TODO | 0 |
| recall | TODO | ≥ 90 % |
| unsure rate | TODO | ≤ 20 % |

## Cost of one lab

TODO from the call log: average prompt tokens × input price + average output tokens × output
price = cost per model call; × 80 submissions (one call per Accepted submission, all semantic
constraints in one prompt) = cost per lab. Model: Gemini `gemini-2.5-flash`.
