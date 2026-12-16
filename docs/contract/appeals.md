# Appeals

The [lab conventions](labs.md) apply. Sign in first (401). Resources outside the caller's
scope give 404 `not-found`. Refused writes leave grades and histories intact.
[Product FAQ](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-08)
entries 08–14 govern these decisions. Students see only confirmed deductions, their
evidence, explanations, adjustments and appeals. They never receive sample membership,
overturned suggestions or unsure verdicts.

## 1. File

`POST /api/submissions/{id}/appeals` accepts `{constraint: "C1", reason: "..."}` from the
submitting student. Before publication return 409 `not-published`. Only an upheld positive
deduction on an Accepted solution can be appealed, once per constraint within seven days of publication (409 `appeal-expired` afterwards). Missing deductions
and repeat filings give 409 `appeal-conflict`. Return 201 with `id` (verdict ID) and `state`
(`open`). Every reason here and below must have 1–2000 characters after trimming.
Invalid fields give 400 `invalid-body`.

## 2. Review

`GET /api/labs/{id}/appeals` gives class staff the `items` with submission, constraint,
student, source, evidence and full history. `POST /api/appeals/{id}/decision` accepts
`{action, reason}` from the same staff. From open, `reject` keeps the deduction and
`accept` removes it. Both decisions are final (FAQ-14). Invalid transitions give 409 `appeal-conflict`.
Accepted is final. Return 200 with `id` and `state`. Each action appends actor, time, state
and reason atomically. Submission detail shows this history to its owner and staff.

## 3. Operations

`GET /version` returns `commit`. The separate read-only operations token authorizes
`GET /api/ops` and `GET /api/ops/submissions/{id}` for metrics, alerts and per-submission
spans. Only class staff can read `GET /api/labs/{id}/results` with submission IDs, judge
and job timings, model counts and spend. Timestamps in these measurements use Unix milliseconds.

## 4. Manual correction

Under FAQ-12 and FAQ-14 staff may correct the counted submission after publication with
`POST /api/submissions/{id}/adjustments` and `{mark,reason}`. The mark is between 0 and 10.
A 200 response records old and new marks, actor, time and reason. An open appeal must be
settled first (409 `appeal-conflict`). Corrections preserve the appeal and review history.
A later accepted appeal adds back its effective deduction up to 10 when a manual mark exists.
Students cannot appeal the manual change.

## 5. File by submission number

Students can file from the Labs screen using a positive submission number, a constraint
code and a reason. This sends the same request as the deduction form. No lookup reveals
another student's work. Show the problem status, type suffix and detail on rejection.
On success show the submission number and constraint, then clear the fields.
