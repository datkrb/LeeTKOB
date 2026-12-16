# Contract: labs, submissions and the constraint review queue (PA#3)

Same conventions as [`publish.md`](publish.md): bearer token, JSON bodies, RFC 9457 problem
details, ids are positive integers. "Staff of a class" means a TA of that class or an admin.
A resource the caller may not see is a `404`, never a `403`, so its existence does not leak.

## 1. `POST /api/labs` — a TA creates a lab

Body:

```json
{
  "classId": 1,
  "title": "Merge sort",
  "statement": "…markdown…",
  "tests": [{ "input": "3\n3 1 2\n", "output": "1 2 3\n" }],
  "constraints": [{ "text": "Do not call …`std::sort`…", "deduction": 3 }]
}
```

- `title` 1–200 chars; `statement` a string up to 100 000 chars; `tests` 1–50 pairs of strings
  (each up to 1 MB); `constraints` 1–20, each `text` 1–2 000 chars and `deduction` a number
  0–10 (points out of 10, chosen by the TA). Anything else: `400 invalid-body`.
- Constraint codes are `C1`, `C2`, … in the order given. Each constraint's `kind` is `hard` when
  its text starts with "Do not use" or "Do not call" (a ban list, decided by code), otherwise
  `semantic` (decided by the model, reviewed by the TA).
- Who: staff of `classId`. A student or a TA of another class: `403 forbidden`. No token: `401`.
- `201` with `{ id, classId, title, testCount, constraints: [{ code, text, kind, deduction }] }`.

## 2. `GET /api/labs` and `GET /api/labs/{labId}`

- The list holds the labs of every class the caller is staff of or enrolled in.
- The detail is visible to staff and students of the lab's class; others get `404`. Students
  never receive `tests`; staff do.

## 3. `POST /api/labs/{labId}/submissions` — a student submits

- Body `{ "code": "<C++17 source>" }`, 1 to 65 536 characters, else `400 invalid-body`.
- Who: a student enrolled in the lab's class; anyone else `404`.
- The submission is stored and a job is put on the queue **in one transaction**; nothing is
  compiled in the request. `202` with `{ id, status: "queued", notice }`. `notice` tells the
  student that Accepted code is reviewed against the lab's constraints (brief §3: "students are
  told about the review when they submit").

## 4. `GET /api/submissions/{id}`

- Visible to the student who submitted it and to staff of the lab's class; others `404`.
- `{ id, labId, status, judgeOutput, compileOutput, createdAt, judgedAt }`; `status` is
  `queued`, `judging`, `accepted`, `failed` or `error`.
- Staff also get `verdicts` (per constraint). The student gets `verdicts` only once the lab is
  published; before that, only the judge result.

## 5. `GET /api/labs/{labId}/review` — the TA's review queue

- Staff of the lab's class only; others `404`.
- `items`: every constraint verdict routed to review — every `violation`, every `unsure`, and a
  random 10 % of `pass` — with `{ id, submissionId, student, constraint, constraintText, kind,
  verdict, evidence: [{ line, text }], reason, deduction, decision, code }`. `deduction` is the
  one the TA set on the constraint; the model never sets one.

## 6. `POST /api/verdicts/{id}/review`

- Body `{ "decision": "confirm" | "overturn" }`, else `400`. Staff of the lab's class only;
  others `404`. `200` with `{ id, decision }`.

## 7. Publishing (amends [`publish.md`](publish.md) §4.3)

`POST /api/labs/{labId}/publish` also refuses with `409 reviews-pending` while any submission of
the lab is still `queued` or `judging`, or any routed constraint verdict has no decision. No
verdict reaches a student's mark before the TA has reviewed it and pressed Publish.

## 8. PA5 submission lifecycle

New submissions and both review endpoints close at Publish (409 `lab-published`).
An optional `Idempotency-Key` (1–128 ASCII letters, digits, dot, colon, underscore or hyphen)
is scoped to one lab and student. An identical replay returns the original 202 and id,
even after publication. Different code under that key returns 409 `key-conflict`.
Malformed keys return 400 `invalid-body`.

For an Accepted submission after Publish, GET detail includes `mark` out of ten and verdicts
with `appliedDeduction`, `constraint` and `history`. Only confirmed violations count.
An accepted appeal removes that deduction. Sum all remaining deductions and floor the mark at
zero. Staff can also see review progress. See [appeals](appeals.md).

## 9. Scheduled labs and review decisions

[FAQ-02 through FAQ-04](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-02)
and [FAQ-08 through FAQ-12](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-08)
apply. The TA form sends a future ISO `deadline`. Earlier clients may omit it to close
on Publish. The server rejects late submissions with 409 `deadline-passed` and early
publication with 409 `lab-open`. The latest submission per student counts, including a
failed result (zero). The review queue and the random sample use that set. Historical
PA4 labs without a schedule retain their previous scope.

Staff may post `{outcome:"pass"|"violation",line,reason}` to the verdict review endpoint.
A new violation requires a source line number and reason. Each change records the previous
and new outcome, time and reviewer. For legacy confirm/overturn requests, confirming a
violation upholds it. All other legacy choices clear the deduction. Only staff can read
source and review audit on submission detail.

## 10. Judge details

[FAQ-02](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-02) allows the owner
to read a `cases` list of test names and verdict codes immediately after judging.
Compilation failures apply to the whole submission. Historical jobs without case data
return an empty list. Test input, expected output and actual output stay private.

## 9. Judge and review scheduling

When a sandbox result is ready, another submission can use the sandbox slot immediately
while an accepted submission waits for semantic review. The durable job stays running
until the verdicts commit. The worker limits pending reviews, serializes model spending
within each lab, and waits for dispatched reviews on graceful shutdown. The trace includes
`review.wait` between sandbox and hard rules. Operations shows how many running jobs are
already past the judge. Pending reviews still prevent Publish.

## 10. Web entry and sessions

The accounts deployment redirects GET / to /app. The development demo keeps its original
review fixture at /. A signed-in user sees their identity and a Sign out control.
Signing out clears this tab's token, cancels polling and removes private results.
An expired session returns to the sign-in form.
