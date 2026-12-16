// Select the oldest eligible review. The next call for a lab must see the previous
// call's committed spend, while other labs can use the remaining capacity.
export function createReviewQueue(concurrency) {
  const waiting = [];
  const active = new Set();

  function dispatch() {
    while (active.size < concurrency) {
      const index = waiting.findIndex((job) => !active.has(job.labId));
      if (index === -1) return;
      const [job] = waiting.splice(index, 1);
      active.add(job.labId);
      Promise.resolve()
        .then(job.run)
        .then(job.resolve, job.reject)
        .finally(() => {
          active.delete(job.labId);
          dispatch();
        });
    }
  }

  return function enqueue(labId, run) {
    return new Promise((resolve, reject) => {
      waiting.push({ labId, run, resolve, reject });
      dispatch();
    });
  };
}
