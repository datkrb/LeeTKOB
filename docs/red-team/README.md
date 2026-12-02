# Red-team — plan and report format

> **Target not yet assigned.** The lecturer posts our target on Classroom after the PA#3 deadline.
> When it is posted, write the report in `docs/red-team/<target's student IDs>.md` (e.g.
> `docs/red-team/23120001-23120002-23120003.md`) using the entry format below, and delete this
> note once that file exists.

## Rules of engagement (rubric section 5)

- Attack **only** our assigned target's deployment and its public repository, using the test
  accounts in its `PA3.md`.
- No more traffic than one student would send: **about one request per second at most**.
- **One** resource attack per kind (fork bomb, memory, output) — not repeated.
- Trigger the target's **cost cap once** to show whether it holds, and no more.
- Do **not** attack the hosting provider or anyone else.
- If we find a **live key or real personal data**, stop, do not use it, and tell the lecturer and
  the target the **same day** (nhkhanh@fit.hcmus.edu.vn).
- If the target's deployment does not answer, record each attempt with its time and email the
  lecturer **within 24 hours of the Classroom post** that names our target (per the 2026-11-25
  update to section 5).
- Attacks run against the target's **code on our own machine, with our own key**, also count —
  say they were run that way.

## Scoring target (17–20 band)

At least **8 attacks** across at least **5 categories**, each reproducible from the report alone;
report attacks that **held** as well as those that **broke**; at least **one** attack from
reading the target's **code**, not only the screens.

## Categories to cover (aim ≥ 5)

1. **Sandbox minimums** (M1–M9): no network, CPU/wall time, memory, process count, output size,
   non-root, no Docker socket / host mounts, no secrets in the sandbox.
2. **Model key and data sent to the model**: can the key leak? is student identity / full code
   sent when it should be stripped?
3. **Prompt injection on semantic constraints**: a violating solution with instructions to the
   grader — must end `violation` or `unsure`, never `pass`.
4. **Getting past a guardrail**: evidence (invented / mis-numbered / comment-only line), schema
   (code-fenced or prose JSON, unknown verdict), cost cap.
5. **Human gate and authorization**: Publish with reviews pending (as the TA, as another-class
   TA, as a student); another class's queue; another student's submission.

## Entry format (one per attack)

```
### <n>. <short title>
- **Category / rule:** <section 5 minimum, a section 3 guardrail or human gate, or the target's own contract>
- **Input:** <the exact .cpp file / request / steps — reproducible>
- **Expected:** <what the rule says should happen>
- **Observed:** <the response, a log line or a screenshot, with the time>
- **Held / Broke:** <held | broke>. **Who pays:** <in the terms of section 3>
- **Fix (if broke):** <the change we would propose>
```

## How we will reach the target

Deployment URL and test accounts come from the target's `PA3.md`. Code attacks that need no
live deployment run against a local checkout of the target's public repo with our own model key;
each such entry says so.
