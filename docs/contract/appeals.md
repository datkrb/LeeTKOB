# Appeals

The [lab conventions](labs.md) apply. Sign in first (401). Resources outside the caller's
scope give 404 `not-found`. Refused writes leave grades and histories intact.
The lab visibility rule in labs §4 and reopening policy below await product FAQ verification.

## 1. File

`POST /api/submissions/{id}/appeals` accepts `{constraint: "C1", reason: "..."}` from the
submitting student. Before publication return 409 `not-published`. Only an upheld positive
deduction on an Accepted solution can be appealed, once per constraint. Missing deductions
and repeat filings give 409 `appeal-conflict`. Return 201 with `id` (verdict ID) and `state`
(`open`). Every reason here and below must have 1–2000 characters after trimming.
Invalid fields give 400 `invalid-body`.

## 2. Review

`GET /api/labs/{id}/appeals` gives class staff the `items` with submission, constraint,
student, source, evidence and full history. `POST /api/appeals/{id}/decision` accepts
`{action, reason}` from the same staff. From open, `reject` keeps the deduction and
`accept` removes it. From rejected, `reopen` returns to open if enabled
(`ALLOW_REOPEN=1`, default enabled). Invalid transitions give 409 `appeal-conflict`.
Accepted is final. Return 200 with `id` and `state`. Each action appends actor, time, state
and reason atomically. Submission detail shows this history to its owner and staff.

## 3. Operations

`GET /version` returns `commit`. The separate read-only operations token authorizes
`GET /api/ops` and `GET /api/ops/submissions/{id}` for metrics, alerts and per-submission
spans. Only class staff can read `GET /api/labs/{id}/results` with submission IDs, judge
and job timings, model counts and spend. Timestamps in these measurements use Unix milliseconds.
