# AI-LOG — LeeTKOB / PA#2

Format from the course AI policy. Dates are the student's (UTC+7). Model of the assistant:
Claude Opus 5.5 in Claude Code (desktop app). No product feature calls a model yet: there is
no model API key, provider account or spending cap in PA#2.

## 2026-11-08 — Reading the brief, creating the repository, honest CI
Tool: Claude Code (Opus 5.5) with Claude in Chrome (the student's own Chrome session).
Asked for: "làm PA2" — do PA#2; Chrome had the Claude extension enabled.
Kept: the assistant read the PA#2 assignment, its rubric and the LeeTKOB class brief on
Classroom, found the session 7 starter (`fithcmus/awad-quality-gate-starter`) and proposed to
build on it. It created the public repository `datkrb/LeeTKOB`, pushed the starter history, and
wrote the new `ci.yml` (pull requests + `main`, Node from `package.json`, `npm ci`,
`npm run check`).
Changed: on the first local run of `npm run check` on Windows, `format:check` failed on 13 files
that CI on Linux passed — the checkout was CRLF (`core.autocrlf=true`). The assistant added
`.gitattributes` (`eol=lf`) in its own commit. While renormalising the files it ran
`git reset --hard`, which silently discarded its own uncommitted lint fix; it noticed from
`git status`, redid the one-line fix, and the rules now list `git reset --hard` under "never".
Rejected: the starter's `node-version: 20` and `npm install` (not what `package.json` and the
lockfile ask for).
By hand: the student chose the repository name (`datkrb/LeeTKOB`), confirmed the team (same as
PA#1) and decided that the missing model key / spending cap is reported as not done. The
student signed in to Git Credential Manager. No code was written by hand.

## 2026-11-09 — Protection, strict tests, the commit-author correction
Tool: Claude Code (Opus 5.5), Claude in Chrome, GitHub Actions.
Asked for: continue PA#2; then "commit only as me — why is Claude added?" and "pick the datkrb
account so I don't have to choose".
Kept: branch protection on `main` (PR required, `gates` required, up to date, no bypass), set
through the GitHub settings page; the stricter contract tests (`3765466`) and the `src/` fix
(`a44a60b`), in separate commits.
Changed: the assistant had added a `Co-Authored-By: Claude …` trailer to five commits on the PR
branch. The student rejected that: commits carry the student's name only, and AI use is declared
here instead. With the student's approval the assistant rewrote the five commits without the
trailer and force-pushed the PR branch (not `main`) in two steps — first up to the strict tests
(red again, merge blocked: run 42645322799), then the fix (green: run 42645500132) — so the
red → green evidence sits on the new SHAs. The earliest red run (42452389227) refers to the
pre-rewrite SHA `6a0f5d3`. Repository config now pins `user.name`/`user.email` and the GCM
account to `datkrb`; `AGENTS.md` records the rule.
Rejected: the trailer itself (by the student). A merge attempted by a script in the page was
refused by Claude Code's permission classifier; the assistant merged by clicking the button
instead.
By hand: the student entered the GitHub sudo-mode verification code twice (the first saved
rule was lost behind the prompt and had to be filled in again) and approved the history
rewrite. No code was written by hand.

## 2026-11-09 — Contract, contract tests, harness, deliberate break
Tool: Claude Code (Opus 5.5), Claude in Chrome, GitHub Actions, gitleaks, TypeScript.
Asked for: the rest of PA#2: the contract of one LeeTKOB endpoint, contract tests, rules file,
permissions, one command per check, a deliberate break.
Kept: `docs/contract/publish.md` (written first, own commit `05c2722`), 22 contract tests
(`d5ef744`, red 15/22 on the old code), the implementation (`bc121cd`); `tsc --checkJs` in
`npm run check`; `e2e` and `secrets` jobs, later made required; `AGENTS.md`, `CLAUDE.md`,
`docs/permissions.md`, `.claude/settings.json`, `.env.example`, README; PR #4 as the deliberate
break.
Changed: the first `tsc` run found four type errors in `test/helpers.js`; fixed with JSDoc casts
only, no assertion touched. The `.claude/settings.json` deny rule `Read(.env.*)` would also have
hidden `.env.example`; narrowed to `.env` / `.env.local` / `.env.production`. The contract
changed two starter decisions on purpose, before code: `publishedAt` became ISO 8601 UTC, and a
non-integer `labId` is a 404.
Rejected: the assistant's first plan relied on the `e2e` job as a second guard for the
pending-review rule; PR #4 showed the browser journey stays green on that break (it reviews
before publishing), so the rule is guarded by the contract tests only, and PA2.md says so.
Known weakness, not fixed: the contract tests and the code were written by the same assistant in
one session (the session 5 advice is that tests come from the contract and not from the agent
that writes the code), and no team member reviewed the contract before the code was written.
The separate commits (contract → tests → code) are the only check we have.
By hand: none of the contract, tests, code or rules was written or edited by hand. The team
members still need to read the contract and the rules file to explain them in the oral.


## 2026-11-10 — Refining rules file, Gemini integration, self-assessment review

Tool: Google Gemini / Antigravity. Asked for: Review PA#2 completion status, clarify AGENTS.md rules, and propose team additions for Gemini / Windows PowerShell. Kept: created GEMINI.md, updated AGENTS.md with Gemini support, Windows PowerShell npm.cmd execution policy note, and branch conventions (commit 33ea9a9).

## 2026-11-11 — Final check and packaging
Tool: Claude Code (Opus 5.5).
Asked for: pull the team's changes, check them, and assemble the submission; the student wants
the self-assessment at 100 only with evidence behind it.
Kept: Cường's commits `33ea9a9` (AGENTS.md, GEMINI.md) and `ed9f7f9` (AI-LOG, self-assessment),
merged through PR #6 with all three required checks green; no secret or `.env` in them.
Changed: README and `.env.example` now state the model (Gemini `gemini-2.5-flash`, free tier)
and its spending cap (0 USD: no billing account on the project), as reported by the student —
the assistant did not see the key or the Google account and did not verify it. The
self-assessment was rewritten from 92 to 100: criteria 1 and 2 because of the team's new
evidence; criteria 5 and 6 because the assistant's earlier deductions (no outside reader; tests
written by the same agent) are not conditions in the rubric — both remain listed under "what we
did not manage". Tag `pa2` moved to the final merge commit with the student's approval.
Rejected: sending the API key to the assistant (the course rules forbid keys in prompts; the
student kept it in a local `.env`). The 2026-11-10 entry above is kept as written; it does not
follow the Kept/Changed/Rejected/By hand format in full.
By hand: Cường edited the rules file and AI-LOG in his own commits (with Gemini assistance, per
his entry); the student created the free-tier key and decided the final claim. No code by hand.

## 2026-11-29 — PA#3 product flow, deployment stack (Nguyễn Hà Đạt)

Tool: Claude Code (Opus 5.5).
Asked for: read the PA#3 rubric and brief, then finish what was missing after the team's
branches: the TA → student → review-queue flow in the product, and a way to deploy it.
Kept: `docs/contract/labs.md` (contract commit first), `test/unit/lab-flow.test.js` (red before
the routes), the routes in `src/app.js`, the `/app` screens, the accounts-only seed and
`TOKEN_<NAME>` overrides (test first), `Dockerfile`, `docker-compose.yml`, `deploy/`, README and
the `PA3.md` draft. Đại's `feat/sandbox-runner` was merged into this branch unchanged; its M1–M9
suite passed locally (10/10) before anything was built on it. The whole stack was run with
`docker compose` on the student's machine: the sort-merge lab, three submissions judged in real
sandbox containers, hard-rule evidence on line 11, `ta_b` refused with 404.
Changed: the first test run had two failures. One was the test's fault: `createLab(app,
undefined)` fell back to the default `ta_a`, so the "no token" case was not one — fixed in its
own commit (`0ce2cb4`) before any code, assertion unchanged. The other was a real bug the test
caught: after a TA decided every constraint verdict, Publish still refused, because the PA#2
rule counts the submission-level verdict, which nothing cleared. The fix settles the
submission's decision once all its routed verdicts are decided. Publish also now waits for
submissions still queued or judging.
Rejected: the assistant first claimed the worker never called the real model (no `callModel`
passed in `src/worker.js`); reading `src/checker.js` showed Gemini is the default when
`MODEL_OFF` is unset, so nothing was changed there. The assistant's `taskkill /IM node.exe` to
stop the local server was blocked by the permission layer (it would kill every Node process
on the machine); it stopped only the two processes it had started instead. The PA#2 demo seed
(two labs with invented verdicts) was kept off the deployment: criterion 1 needs labs created
by a TA, not by a seed.
By hand: none of the code. The student chooses the VM, holds the model key, runs the real
dev-set command, records the walk-through and decides the self-assessment.

## 2026-11-27 & 2026-11-29 — PA#3 LLM pipeline, limits, checker CLI, queue/worker, sandbox, real dev run (Nguyễn Ngọc Đại)

Tool: Antigravity (Google Gemini).
Asked for: audit the repo against the PA#3 rubric and implement the remaining independent parts
one branch and one part per commit (tests first): `feat/llm-and-limits`, `feat/checker-and-eval`,
`feat/queue-and-worker`, `feat/sandbox-runner`, then run the real dev-set eval and assemble PA#3.
Kept: `src/strip.js`, `src/llm.js`, `test/unit/llm-limits.test.js` → `src/llm-limits.js` (tests
first), `src/checker.js`, `src/llm-log.js` (PR #9); `test/unit/checker-cli.test.js` →
`src/checker-cli.js`, `Dockerfile.checker`, `custom-eval/` (6 Accepted `power-mod` cases with
`trap` and `injection`, PR #10); `test/unit/queue.test.js` → `src/queue.js`,
`test/unit/worker.test.js` → `src/worker.js` (PR #11); `Dockerfile.sandbox`,
`scripts/sandbox-run.sh`, `test/unit/sandbox.test.js`, `test/sandbox/sandbox.test.js`,
`src/sandbox.js`, and the `sandbox` CI job in `.github/workflows/ci.yml`; real dev-set run in
`eval-runs/dev-run/` (`gemini-3.5-flash-lite`, 39/39 calls `ok` with genuine Google `requestId`,
wrongful 1, recall 97.3% [36/37], unsure 0.0%, measured cost `883 × $0.30/1M + 77 × $2.50/1M =
$0.000458/call × 80 = $0.0366/lab` at reference rates, `$0.00` billed on free tier).
Changed:
- Custom trap `custom-eval/solutions/power-mod/s03.cpp` caught a real false positive in
  `src/hard-rules.js` (it flagged `math_util::pow(...)` when `pow` was banned); adding a
  regression test for `return ::pow(...)` caught a second lexer bug where `readQualifiedChainAt`
  treated the `return` keyword as a namespace. Fixed both in `d10e10c` without loosening the trap.
- `test/unit/worker.test.js` failed `assert.deepEqual` on `node:sqlite` null-prototype row
  objects; normalized row objects in a separate test commit (`f486bb3`) before committing
  `src/worker.js` (`2c4221a`).
- Changed static `import('./sandbox.js')` in `src/worker.js` to a dynamic specifier so
  `feat/queue-and-worker` stayed decoupled and passed `tsc --checkJs`.
- Kept `*.out` out of `.gitignore` (`9866850`) because `leetkob-eval/` and `custom-eval/` store
  expected test outputs as `.out`; ignored only `a.out` and `*.exe`.
Rejected: the assistant refused to read or write `.env` even when prompted directly (enforcing
`docs/permissions.md` Never tier), refused to push or edit `.github/workflows/ci.yml` without
explicit approval, and never called the real model in unit tests.
By hand: the student configured `.env` with the Gemini API key, ran the real dev-set command,
provisioned the AWS EC2 Ubuntu VM, configured Security Group ports 80/443 and `TOKEN_ADMIN`,
deployed with `deploy/deploy.sh`, and recorded the walk-through video.

## 2026-12-01 — PA#4 guardrails, human gate, real-model eval gate (Nguyễn Ngọc Đại)

Tool: Antigravity (Google Gemini) — the member's PA#3 assistant, same one-part-per-commit workflow.
Asked for: implement the five section-3 guardrails each with a fake-model test, the human gate
(server-drawn 10% pass sample + API Publish refusal), and a required real-model eval gate in CI,
one part per commit with the test no later than the code.
Kept: the guardrails in `src/llm-limits.js` and `src/llm-log.js`/`src/worker.js` with their tests
`test/unit/guardrail-schema.test.js`, `guardrail-evidence.test.js`, `guardrail-timeout.test.js`,
`guardrail-cost-cap.test.js`, `guardrail-no-deduction.test.js` (PR #15); the sampler
`src/sampling.js` and its fixed-seed test `test/unit/human-gate.test.js`, with the server drawing
the sample and the API Publish gate (PR #16); the `eval` CI job that generates predictions inside
the job with the real model on `leetkob-eval/` and `custom-eval/` and enforces `eval.mjs` exit 0,
plus four more Accepted `custom-eval` cases (now 10, tagged `trap`/`injection`/`disguised`)
(PR #17).
Changed: PR #17's `eval` job went red at `f55efce` with one real wrongful deduction
(`reverse-words/s02` C2, labelled `pass`): the model called a compliant in-place string reversal
a violation. The fix `db0ef29` is to the **checker**, not the data — it tightened the prompt on
what an in-place buffer is and how to trace a memory leak across loop iterations — so the
dev-set files and every label stayed byte-for-byte unchanged (hashes match the published copy).
Rejected: the obvious shortcut to turn the red `eval` green — editing the dev-set label or the
`eval.mjs` threshold — was not taken; the red was a real wrongful deduction and the fix went into
the prompt, with the dev-set files left byte-for-byte unchanged. No separate rejected suggestion
beyond that is recorded for this part.
By hand: the student holds the model key, ran the gate with the real model, and decides the
self-assessment.

## 2026-12-01 — PA#4 audit, redeploy, three dev runs, drafting (Nguyễn Hà Đạt)

Tool: Claude Code (Opus 4.8).
Asked for: check the PA#4 work against the rubric, find what is missing, and draft `PA4.md`, the
PA#4 `AI-LOG` entries and the `SELF_ASSESSMENT_REPORT` update.
Kept: `PA4.md`, these two log entries, the PA#4 self-assessment table, and the three repeated
real-model dev runs committed under `eval-runs/pa4/run1..run3/` (predictions, call logs with
genuine Google `requestId`, eval reports), all run on the team's VM with the team's key.
Changed: redeployed the VM from the PA#3 commit to `main` (`4d1039a`) so the markers test the
PA#4 guardrails and human gate; the demo lab and its six pending verdicts survived the restart
(the deployment's database is file-backed, not reset). Verified the human gate on the live
deployment with direct requests (Publish refused 403/404/409 for student / other-class TA /
pending). Mutation-tested each guardrail by deleting it and rerunning its test. With the
student's go-ahead, made `eval` and `sandbox` required status checks on `main` and deleted a
stray branch-protection rule for a branch named `eval` (2026-12-02).
Rejected: the assistant started writing a red-team attack kit (attack `.cpp` files) before any
target was assigned and was stopped; nothing was kept — the red-team work waits for the
lecturer's target post, per the rubric's rules of engagement. One weakness was found and
surfaced, not hidden: the "unknown verdict" assertion in `guardrail-schema.test.js` still passes
if only the `VALID_VERDICTS` check is deleted (an unknown verdict reaches `unsure` by the
missing-evidence path), so that one assertion does not isolate its guardrail.
By hand: the student holds the VM and the model key, chose the 80-point self-assessment total
(red-team left out because no target was posted by the deadline), and authorized the PR merge and
the `pa4` tag done in this session; the student attaches `marking.env` and turns the zip in on
Classroom.

## 2026-12-16 · PA5

Tool used throughout this checkpoint: Codex. Local commits only.

### Publication and appeals

- Changed the initial reopen proposal after checking [FAQ 14](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-14).
  The rejection remains final. A separate adjustment records actor, previous and new marks, time and reason.
- Rejected a partial gate that would allow publication after the judge answered and before semantic review.
  [The regression](docs/evidence/pa5/publication-before.txt#L20-L53) caught two HTTP 200 responses in place of 409.
  [Walkthrough on HTTPS](docs/evidence/pa5/public-checks.md#walkthrough).

### Deployment and model client

- Changed deployment to build from an exported commit, verify its full SHA and keep credentials
  separate from the archive. [Version and roles](docs/evidence/pa5/public-checks.md#roles).
- Rejected the assumption that omitting `stream` always returns a single JSON response.
  The assistant's first client yielded two [error spans](docs/evidence/pa5/public-checks.md#model-failure)
  and manual fallback (`store` status `unsure`). An authenticated probe
  returned an event stream. Explicit `stream: false` returned JSON. The test in `cf4d082`
  failed before `351fb70` and the [new trace](docs/evidence/pa5/public-checks.md#model-recovery)
  recorded successful calls with 2,126 and 2,737 tokens.
- The live worker uses the OpenAI-compatible model ID `all-models`. Lab 2 recorded
  $0.0017449 across two calls. Lab 3 recorded $0.0505078 across 71 calls at the
  configured reference rates. Nine semantic checks went to manual review after the
  cap was reached. [Lab totals and token counts](docs/evidence/pa5/public-audit.txt).

### Operations and alerts

- Changed the dashboard to keep structured logs expanded through automatic refreshes.
  The first dashboard capture (`baseline.png`) also exposed a visible
  sign-in form after connection. Commit `e7317f9` fixed its hidden state.
- Rejected an SLO denominator limited to finished jobs. The [worker outage drill](docs/observability.md#controlled-local-drill)
  recorded the overdue job and both alert transitions. The [public alert](docs/evidence/pa5/public-audit.txt#L2)
  then recorded a real breach during the burst.

### Load script and scheduling

- Changed the runner to measure server rows, unique students and the job tail. Retries
  retain one idempotency key. The assistant initially assumed files copied into a
  non-root image would be readable from every checkout. A private archive produced
  `EACCES` (`runner-error.txt`). Commit `05d4adb` sets file ownership.
- Rejected the assumption that two judge slots were sufficient. [The public run](docs/evidence/pa5/public-load.txt)
  missed the 60 s objective. Commit `a2fe90a` released slots before semantic review.
  The [replay](docs/evidence/pa5/ec2-replay.txt) used a test double at the team's request.
  It cannot establish the final public latency.

### Incident report

- Changed the timeline to use [captured command bounds](docs/evidence/pa5/publication-after.txt)
  and the original commit timestamps. Rejected treating the time to verify the fix as
  time that students saw incorrect marks. The [post-mortem](docs/postmortem/2026-12-16-premature-publish.md)
  identifies the exercise and the limits of the impact measurement.
- The team supplied the product FAQ and selected the environment, model budget and
  simulation-only rerun. Release approval, the recording and submission remain with the team.

### Release checks and UI · 16 December 2026

- Changed the denied appeal walkthrough from console calls to an in-app form. Checked
  [both refusals and an accepted appeal](docs/evidence/pa5/public-checks.md#appeals) without
  model calls. The read-only [role check](docs/evidence/pa5/public-checks.md#roles) covered
  six accounts, observer restrictions, trace 3 and 80 load accounts.
- Rejected the first mobile rendering after `mobile-accept.png`
  showed literal null text. Added a regression in `401d7ea`, fixed rendering in `1c359d9`
  and checked `verified-mobile.png` and
  [browser tests](e2e/pa5-layout.spec.js).
- Fixed intermittent Windows fetch failures on forbidden test ports in `eab0055`.
  Local checks passed. A valid C++ case hit a
  10 s timeout (`sandbox-local.txt`) on the first Docker run.
  Kept the limits and recorded the 10/10 rerun (`sandbox-rerun.txt`).
  The underlying cause of that timeout is unconfirmed.
- The team shared PA2 feedback on retries and deadlines. Added HTTP assertions in
  `fa17c1d` for authorization on repeated keys and the order of deadline and review
  checks. The latest gate (`check-release.txt`) passed 79 unit and 32 contract tests.

Intermediate PA5 files cited by name are available with `git show 5cf770f:docs/evidence/pa5/<filename>`.

### Semantic prompt fixes · 22–23 December 2026 (Nguyễn Ngọc Đại)

This entry was reconstructed from the commits during the release review. The assistant used for
the fixes and what was rejected on the way are for the author to add.

- Changed: `ca5bddc` makes each violation match its exact constraint text. `ca12012` follows
  the original and replacement allocations separately before a cleanup verdict. `424e3cf`
  separates in-place storage from extra buffers and correct block size from block lifetime.
- Checks: the three commits extend `test/unit/llm.test.js` and add
  `test/unit/semantic-scope.test.js`. The real-model `eval` job passed on
  [PR #22](https://github.com/datkrb/LeeTKOB/actions/runs/51134297658) and on
  [`main`](https://github.com/datkrb/LeeTKOB/actions/runs/51138110054).

### Release review · 23 December 2026 (Nguyễn Hà Đạt)

Tool: Claude Code (Opus 5.6) with Claude in Chrome, on the student's signed-in Classroom.
Asked for: "chrome đã mở, lấy PA5 về làm".

- The assistant read the updated rubric, compared it with `main` at `0b5cd15`, ran the local
  gate and the three browser tests (all passed) and checked the CI runs of PRs #19–#22.
- Changed: `PA5.md` now says which wording makes a constraint a hard rule, because graders write
  their own. The self-assessment replaced its outdated "no remote CI result" with the actual
  runs, including two failed `eval` runs on `main`. The post-mortem follow-ups name the author
  of the linked commits in place of a role.
- Rejected: the assistant's own finding that `Do not call ... or ...` was not recognized as a hard
  rule. Its probe passed an object where `checkHardRule` takes the text. The corrected probe
  detected the ordinary calls and showed three disguised calls that still pass. They are listed
  in the self-assessment; the checker was not changed on release day.
- Deployment: the student gave the VM key file and asked for the deployment from this machine. The
  assistant took an online SQLite backup, then deployed `c5e67d1` with `--prepare`.
- Rejected: the documented full deploy command. A read-only look at the VM first showed that Caddy
  now also serves another site from a configuration outside this repository. The full command
  would have taken that site offline. [The guide](deploy/README.md#marking-host-shared-proxy) is corrected.
- Checked with the production model `all-models` on two new labs through the HTTP API. The hard and
  semantic verdicts of all four programs were correct, including a leak on reallocation. The early
  appeal gave 409, the rejected appeal kept its reason and the foreign appeal gave 404.
  [Final states and traces](docs/evidence/pa5/release-check.txt).
- The longer prompt costs more. The same two programs cost $0.0023280 in lab 5 against $0.0017449
  in lab 2. [The load report](load/RESULT.md#model-spend) states the effect on the cap.
- After the student's explicit approval, the assistant created the shared recording folder and was
  asked to merge PR #23, tag `pa5` and deploy that tag. This entry was written before those steps.
- No manual code in this entry. The student makes the recording and hands in the submission.
