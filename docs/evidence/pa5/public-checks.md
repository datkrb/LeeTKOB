# Public checks · 16 December 2026

[Walkthrough](#walkthrough) · [Appeals](#appeals) · [Roles](#roles) · [Model failure](#model-failure) · [Model recovery](#model-recovery)

Original timestamps are UTC. The checks span several releases.
Retrieve any original capture or intermediate test run with
`git show 5cf770f:docs/evidence/pa5/<filename>`.

## Walkthrough

`verified-walkthrough.txt`

```text
2026-12-16T06:16:14.789Z {"base":"https://3.106.166.85.sslip.io","commit":"351fb706f6dbd99edfee51cd7ed60b5d488267f9"}
2026-12-16T06:16:18.011Z {"lab":2,"deadline":"2026-12-16T06:16:59.561Z","kinds":["hard","semantic"]}
2026-12-16T06:16:21.708Z {"student":2,"submission":3,"http":202,"state":"queued"}
2026-12-16T06:16:21.715Z {"student":1,"submission":4,"http":202,"state":"queued"}
2026-12-16T06:16:25.393Z {"submission":4,"observedWithoutReload":"accepted","cases":[{"name":"01","verdict":"AC"}],"privateBeforePublish":true}
2026-12-16T06:16:25.395Z {"submission":3,"observedWithoutReload":"accepted","cases":[{"name":"01","verdict":"AC"}],"privateBeforePublish":true}
2026-12-16T06:16:25.662Z {"early":{"type":"https://leetkob.example/problems/not-published","title":"Marks not published","status":409,"detail":"Wait until the TA publishes the marks."}}
2026-12-16T06:16:26.718Z {"review":[{"submissionId":3,"constraint":"C1","verdict":"violation","reason":"hard-rule"},{"submissionId":4,"constraint":"C1","verdict":"pass","reason":"hard-rule"}],"spend":0.0017449}
2026-12-16T06:17:02.019Z {"submission":4,"publishedAt":"2026-12-16T06:16:59Z","mark":10,"deductions":0}
2026-12-16T06:17:02.616Z {"submission":3,"publishedAt":"2026-12-16T06:16:59Z","mark":7,"deductions":3}
2026-12-16T06:17:05.943Z {"submission":3,"mark":7,"history":[{"state":"open","reason":"I used sort only to order the two values.","at":"2026-12-16T06:17:01.725Z","actor":"stu2"},{"state":"rejected","reason":"The call on line 6 runs on valid input and breaks C1.","at":"2026-12-16T06:17:03.410Z","actor":"ta_a"}]}
2026-12-16T06:17:06.740Z {"foreign":{"type":"https://leetkob.example/problems/not-found","title":"Not found","status":404,"detail":"No such submission"}}
2026-12-16T06:17:07.081Z {"lab":2,"ops":{"id":2,"calls":2,"cost":0.0017449000000000002,"model":"all-models"}}
```

On 23 December the same two programs and a pair that tests cleanup ran on `c5e67d1` with the live
model. [Final states and traces of submissions 86–89](release-check.txt).

## Appeals

`public-accept.txt`

```text
2026-12-16T06:45:58.718Z {"base":"https://3.106.166.85.sslip.io","commit":"8d00983a2dfa8f341d71c79dcdaa37a65a5e35a5"}
2026-12-16T06:46:02.842Z {"lab":4,"kind":"hard","submission":85}
2026-12-16T06:46:03.334Z {"width":390,"http":409,"message":"409 not-published · Wait until the TA publishes the marks."}
2026-12-16T06:46:28.417Z {"before":8,"at":"2026-12-16T06:46:26Z"}
2026-12-16T06:46:28.751Z {"width":390,"http":201,"message":"Appeal opened for submission #85 · C1."}
2026-12-16T06:46:30.744Z {"after":10,"history":[{"state":"open","reason":"The loop on line 3 is unreachable.","at":"2026-12-16T06:46:27.528Z","actor":"stu2"},{"state":"accepted","reason":"The branch cannot execute. The solution prints the value without running a loop.","at":"2026-12-16T06:46:28.716Z","actor":"ta_a"}]}
2026-12-16T06:46:31.106Z {"width":960,"http":404,"message":"404 not-found · No such submission"}
2026-12-16T06:46:32.612Z {"stats":{"id":4,"calls":0,"cost":0,"model":null},"alerts":[{"id":2,"at":1797402714713,"state":"resolved","misses":0,"total":0},{"id":1,"at":1797401875724,"state":"fired","misses":32,"total":84}]}
```

## Roles

`roles-check.txt`

```text
{"time":"2026-12-16T06:46:13.102Z","base":"https://3.106.166.85.sslip.io","commit":"8d00983a2dfa8f341d71c79dcdaa37a65a5e35a5","rolesChecked":6,"ops":{"alertCount":2,"state":"resolved","cap":0.05,"roleChecks":"passed"},"trace":{"id":"3","steps":["http.submit","queue","sandbox","hard-rules","model","store"],"model":"all-models","tokens":2737},"loadStudentsChecked":80}
```

## Model failure

`public-traces.txt`

```text
2026-12-16T06:14:16.605Z {"submissionId":1,"spans":[{"spanId":1,"submissionId":1,"service":"web","name":"http.submit","time":1797401648643,"durationMs":5,"status":"202","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":3,"submissionId":1,"service":"worker","name":"queue","time":1797401648647,"durationMs":465,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":5,"submissionId":1,"service":"worker","name":"sandbox","time":1797401649116,"durationMs":1350,"status":"accepted","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":6,"submissionId":1,"service":"worker","name":"hard-rules","time":1797401650480,"durationMs":5,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":8,"submissionId":1,"service":"worker","name":"model","time":1797401650490,"durationMs":1768,"status":"error","model":"all-models","tokens":0,"cost":0,"level":"error"},{"spanId":9,"submissionId":1,"service":"worker","name":"store","time":1797401652264,"durationMs":1,"status":"unsure","model":null,"tokens":null,"cost":null,"level":"info"}]}
2026-12-16T06:14:16.875Z {"submissionId":2,"spans":[{"spanId":2,"submissionId":2,"service":"web","name":"http.submit","time":1797401648656,"durationMs":2,"status":"202","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":4,"submissionId":2,"service":"worker","name":"queue","time":1797401648657,"durationMs":475,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":7,"submissionId":2,"service":"worker","name":"sandbox","time":1797401649135,"durationMs":1447,"status":"accepted","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":10,"submissionId":2,"service":"worker","name":"hard-rules","time":1797401652269,"durationMs":0,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":11,"submissionId":2,"service":"worker","name":"model","time":1797401652273,"durationMs":1827,"status":"error","model":"all-models","tokens":0,"cost":0,"level":"error"},{"spanId":12,"submissionId":2,"service":"worker","name":"store","time":1797401654105,"durationMs":1,"status":"violation","model":null,"tokens":null,"cost":null,"level":"info"}]}
```

## Model recovery

`verified-traces.txt`

```text
2026-12-16T06:16:26.188Z {"submissionId":4,"spans":[{"spanId":14,"submissionId":4,"service":"web","name":"http.submit","time":1797401780506,"durationMs":1,"status":"202","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":16,"submissionId":4,"service":"worker","name":"queue","time":1797401780506,"durationMs":384,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":17,"submissionId":4,"service":"worker","name":"sandbox","time":1797401780894,"durationMs":877,"status":"accepted","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":18,"submissionId":4,"service":"worker","name":"hard-rules","time":1797401781784,"durationMs":4,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":20,"submissionId":4,"service":"worker","name":"model","time":1797401781794,"durationMs":993,"status":"ok","model":"all-models","tokens":2126,"cost":0.0006862,"level":"info"},{"spanId":21,"submissionId":4,"service":"worker","name":"store","time":1797401782790,"durationMs":3,"status":"pass","model":null,"tokens":null,"cost":null,"level":"info"}]}
2026-12-16T06:16:26.452Z {"submissionId":3,"spans":[{"spanId":13,"submissionId":3,"service":"web","name":"http.submit","time":1797401780497,"durationMs":1,"status":"202","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":15,"submissionId":3,"service":"worker","name":"queue","time":1797401780498,"durationMs":376,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":19,"submissionId":3,"service":"worker","name":"sandbox","time":1797401780878,"durationMs":995,"status":"accepted","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":22,"submissionId":3,"service":"worker","name":"hard-rules","time":1797401782796,"durationMs":1,"status":"ok","model":null,"tokens":null,"cost":null,"level":"info"},{"spanId":23,"submissionId":3,"service":"worker","name":"model","time":1797401782800,"durationMs":1852,"status":"ok","model":"all-models","tokens":2737,"cost":0.0010587,"level":"info"},{"spanId":24,"submissionId":3,"service":"worker","name":"store","time":1797401784656,"durationMs":1,"status":"violation","model":null,"tokens":null,"cost":null,"level":"info"}]}
```
