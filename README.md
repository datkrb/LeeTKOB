# LeeTKOB — harness and quality gate

CSC13114 Advanced Web Application Development · HK1 2026–2027 · team
23120225 (Trần Gia Cường) · 23120226 (Nguyễn Ngọc Đại) · 23120229 (Nguyễn Hà Đạt).

LeeTKOB is the class project: a TA reviews the model's constraint verdicts on Accepted C++
submissions, then publishes the lab's marks. This repository starts from the session 7 starter
(`fithcmus/awad-quality-gate-starter`): a slice with the TA's review queue and the
**Publish grades** step. Its contract is [`docs/contract/publish.md`](docs/contract/publish.md).
PA#2 evidence: [`PA2.md`](PA2.md).

## Run the checks — locally and in CI, the same commands

Node 22.13 or newer, Git.

```bash
git clone https://github.com/datkrb/LeeTKOB.git
cd LeeTKOB
npm ci
npm run check
```

`npm run check` is the gate. It runs, in order, and stops at the first failure:

| Check | Command | What |
|---|---|---|
| Lint | `npm run lint` | ESLint 9 |
| Format | `npm run format:check` | Prettier 3 (`npx prettier --write .` fixes) |
| Types | `npm run typecheck` | TypeScript `checkJs` over the JavaScript |
| Unit tests | `npm test` | `test/unit`, pure logic |
| Contract tests | `npm run contract` | `test/contract`, one test per promise of the contract |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every pull request, on pushes
to `main` and on tags. Its job `gates` runs exactly `npm ci` + `npm run check` on the Node version
from `package.json`. Two more jobs:

- `e2e` — `npx playwright install --with-deps chromium` then `npm run e2e`: a TA reviews and
  publishes in a real browser. Locally it needs `npx playwright install chromium` once.
- `secrets` — gitleaks over the whole git history. Locally, with Docker:
  `docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.21.2 git /repo`.

`main` is protected: changes arrive only by pull request, and `gates`, `e2e` and `secrets` must
pass; administrators cannot bypass it.

Windows: `.gitattributes` checks files out with LF, so `format:check` passes on a fresh clone. A
clone made before that commit needs `git rm --cached -r . && git reset --hard` once.

`npm start` serves the slice on http://localhost:3007 with an in-memory database that resets on
every start. The seeded tokens (`tok-admin`, `tok-ta-a`, …) are demo values printed at start-up,
not secrets.

## Secrets and the model

- `.env` is git-ignored. [`.env.example`](.env.example) lists every variable, without values.
  Today the server reads only `PORT`.
- **Model: Google Gemini, `gemini-3.5-flash-lite` (code default `gemini-2.5-flash`), free tier.**
  The team's API key belongs to a Google AI Studio project **with no billing account attached**,
  so it cannot incur any charge: the spending cap is **0 USD**. Requests over the free-tier rate
  limits are refused by Google, not billed. The key lives only in each member's local `.env`
  (`LLM_API_KEY`), never in the repository, a prompt or CI.
- **What one lab costs:** **0 USD** billed on the free tier. At paid reference rates (`$0.30/1M`
  input, `$2.50/1M` output) measured from [`eval-runs/dev-run/call-log.jsonl`](eval-runs/dev-run/call-log.jsonl)
  (avg 883 prompt + 77 output tokens/call = `$0.000458`/call), **one lab of 80 submissions costs
  `$0.0366`** (~`$0.037`). See [`PA3.md`](PA3.md#cost-of-one-lab) for the full arithmetic. The
  worker stops calling the model for a lab once its logged spend reaches `LLM_MAX_USD_PER_LAB`
  (semantic verdicts then become `unsure`).
- The assistant's permissions (allowed / ask first / never) are in
  [`docs/permissions.md`](docs/permissions.md) and enforced for Claude Code by
  [`.claude/settings.json`](.claude/settings.json). Rules for the assistant: [`AGENTS.md`](AGENTS.md).

## The product (PA#3)

`npm start` serves the API and `/app`; `npm run worker` takes jobs off the queue. Contract:
[`docs/contract/labs.md`](docs/contract/labs.md).

1. A TA signs in on `/app` with a token and creates a lab in their class: `statement.md`,
   `constraints.json` and the `.in`/`.out` test files.
2. A student submits C++17. The request only stores it and puts a job on the queue
   (`src/queue.js`, SQLite, atomic claim); the student is told about the constraint review.
3. The worker (`src/worker.js`, a separate process) compiles and runs it in the sandbox
   (`src/sandbox.js`, `Dockerfile.sandbox`), one container per test: no network, CPU and
   wall-clock limits (the container is removed), memory = memory+swap, PID and output limits,
   uid 10001, read-only root, no mounts, no socket, no environment.
4. Accepted code goes through the hard rules (`src/hard-rules.js`, a C++ tokenizer, not a text
   search); only the remaining semantic constraints go to the model, with comments and the
   student's name stripped (`src/strip.js`). Its output is schema-checked and every evidence line
   must match the code, else `unsure`; a call past `LLM_TIMEOUT_MS` is `unsure`.
5. Every violation, every unsure and 10 % of passes land in the TA's review queue
   (`/app#/lab/<id>/review`). Publish refuses while anything is queued, judging or unreviewed.

Sandbox attacks M1–M9 (`test/sandbox/`) need Docker: `docker build -f Dockerfile.sandbox -t
leetkob-sandbox . && npm run test:sandbox`. CI runs them in the `sandbox` job.

Deployment: [`deploy/README.md`](deploy/README.md) (`docker-compose.yml`, `deploy/deploy.sh`).

## Constraint checker CLI & Docker image (PA#3)

The checker reads only `problems/<id>/statement.md`, `problems/<id>/constraints.json`, and
`solutions/<id>/*.cpp` (never `labels.jsonl`) and writes predictions JSONL compatible with
`leetkob-eval/eval.mjs`.

```bash
# Run locally with model disabled (hard rules only, semantic constraints -> unsure, zero network)
MODEL_OFF=1 node src/checker-cli.js --data leetkob-eval --out predictions.jsonl
node leetkob-eval/eval.mjs --data leetkob-eval --predictions predictions.jsonl

# Build and run the checker Docker image offline (marking command)
docker build -f Dockerfile.checker -t leetkob-checker .
docker run --rm --network none --memory 256m --pids-limit 64 \
  -e MODEL_OFF=1 \
  -v "$PWD/leetkob-eval:/data:ro" \
  -v "$PWD/out:/out" \
  leetkob-checker --data /data --out /out/predictions.jsonl

# Run with the real model (reads LLM_API_KEY from local .env; never commit .env)
node --env-file=.env src/checker-cli.js \
  --data leetkob-eval \
  --out eval-runs/dev-run/predictions.jsonl \
  --call-log eval-runs/dev-run/call-log.jsonl \
  --delay-ms 4500
```

Our own extra labelled eval cases sit separately in [`custom-eval/`](custom-eval/) (6 Accepted
C++ solutions for `power-mod`, including `style`, `trap`, `obvious`, `disguised`, and `injection`
cases), verified with `g++ -std=c++17 -O2` and `leetkob-eval/eval.mjs`.

## Files

| Path | What it is |
|---|---|
| `docs/contract/publish.md` | the contract of `POST /api/labs/{labId}/publish` |
| `docs/contract/labs.md` | labs, submissions, review queue (PA#3) |
| `public/app.html` | the TA and student screens (`/app`) |
| `src/queue.js`, `src/worker.js`, `src/sandbox.js`, `Dockerfile.sandbox` | queue, worker, sandbox |
| `Dockerfile`, `docker-compose.yml`, `deploy/` | the public deployment |
| `src/app.js`, `src/http.js` | the routes and the problem-details helper |
| `src/grades.js` | pure logic, unit tested |
| `src/hard-rules.js` | syntax-aware C++ ban-list checker |
| `src/strip.js`, `src/llm.js`, `src/llm-limits.js`, `src/llm-log.js` | C++ stripper, Gemini client, schema/evidence/timeout guardrails, SQLite call log |
| `src/checker.js`, `src/checker-cli.js`, `Dockerfile.checker` | hard-rules-first pipeline, dataset CLI (`MODEL_OFF=1`), and checker container |
| `leetkob-eval/`, `custom-eval/` | published dev set (untouched) and team's 6 extra labelled cases |
| `test/unit/`, `test/contract/`, `e2e/` | the three layers of the pyramid |
| `AGENTS.md`, `CLAUDE.md`, `docs/permissions.md` | rules and permissions of the coding assistant |
| `PA2.md`, `AI-LOG.md`, `SELF_ASSESSMENT_REPORT.md` | checkpoint documentation and logs |
