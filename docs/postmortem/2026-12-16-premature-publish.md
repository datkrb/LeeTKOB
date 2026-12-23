Controlled local regression rehearsal on 2026-12-16. The test deliberately paused a stub model after the C++ judge accepted one submission.

# Publication while a constraint check was running

## Summary

Publish returned HTTP 200 while the worker still owed a constraint verdict. A TA could therefore publish a mark without seeing a potential deduction. We changed publication to wait for the durable job to finish and the required reviews to be resolved.

## Impact

One in-memory lab, one synthetic student, one submission and one TA were involved. The faulty
publication happened inside a 67.0766 ms test and the fixture was discarded. We did not time
the interval between the write and teardown separately. No real student saw an incorrect mark.
The test establishes premature publication, not a measured difference in points.

## Timeline

All times are local to the development machine, UTC+07:00. Git times refer to the original
commits, available with `git show <hash>` in this repository.

| Time | Observation | Evidence |
| --- | --- | --- |
| 12:06:17 | Committed the reproducer against the old implementation. | [Test commit](https://github.com/datkrb/LeeTKOB/commit/f9776aebafbff88a9d355e183ce9723dc75ed8f6) · [captured commit time](../evidence/pa5/publication-before.txt#L2) |
| 12:06:28.619–12:06:29.039 | The first assertion caught HTTP 200 where 409 was required. A separate test found ordinary review still writable after publication. | [Run start and failures](../evidence/pa5/publication-before.txt#L1-L54) · [run end](../evidence/pa5/publication-before.txt#L97) |
| 12:08:20 | Committed the pending-job guard and post-publication review lock. | [Fix](https://github.com/datkrb/LeeTKOB/commit/41569a5295ea0aa1bd05e9c37f70c241e6e336d5) · [commit timestamp](../evidence/pa5/publication-after.txt#L2) |
| 12:08:25.634–12:08:26.222 | Reran the four original tests. Both publication checks passed and the suite finished with zero failures. | [Verification output](../evidence/pa5/publication-after.txt#L1-L17) |

## Detection

The assertion detected the invalid response in the same test, within the 67 ms run measured
by the test runner (rounded). About 118 seconds elapsed from starting the failing run to
finishing the confirming run. The [judge latency SLO](../observability.md) would not catch
this. The judge had already answered successfully. The failure was in the ordering of a
later write.

## Root cause

In `git show f9776ae:src/worker.js`, the worker saves an accepted judge result before awaiting
the semantic checker. In `git show f9776ae:src/app.js`, the old Publish path looked for
unfinished judge statuses and undecided verdicts. During the await, the submission was
already accepted and no pending verdict row existed. The empty result was indistinguishable
from completed review. The [reproducer](../../test/contract/appeals.contract.test.js) keeps
that interval open until the HTTP response is checked.

## Fix

Commit `41569a5` checks jobs as well as verdicts under a SQLite write transaction. A queued or
running job now blocks publication even if the judge result is already visible. The worker
finishes the job alongside the stored verdicts. Repeating Publish preserves the first
timestamp. The [current gate](../../src/reviews.js) and [worker](../../src/worker.js) include
the subsequent latest-submission and staff-audit changes. The first two tests in the
[after run](../evidence/pa5/publication-after.txt#L5-L6) verify the incident fix.

## Follow-up

| Owner | Status | Action and evidence |
| --- | --- | --- |
| Nguyễn Ngọc Đại (23120226) | Done | Serialize publication, queue admission and worker completion. See [submission transaction](../../src/queue.js) and [review transaction](../../src/reviews.js). |
| Nguyễn Ngọc Đại (23120226) | Done | Detect the gap on every contract run using the [blocked model test](../../test/contract/appeals.contract.test.js#L53) in the [gate](../../.github/workflows/ci.yml). |
| Nguyễn Ngọc Đại (23120226) | Done | Protect ordinary review after publication and cover final appeals and separate manual corrections in [the contract suite](../../test/contract/appeals.contract.test.js). The later FAQ revision `a3d309a` supersedes the original appeal scenario. |
