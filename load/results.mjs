function percentile(sorted, p) {
  return sorted[Math.ceil(sorted.length * p) - 1] ?? null;
}

export function summarize(rows) {
  const unique = new Map();
  const failures = {};
  for (const row of rows) {
    if (!unique.has(row.studentId)) unique.set(row.studentId, row);
  }
  const times = [];
  for (const row of unique.values()) {
    if (row.status === 'accepted' && row.judged != null) times.push(row.judged - row.received);
    else failures[row.status] = (failures[row.status] ?? 0) + 1;
  }
  times.sort((a, b) => a - b);
  const drained = rows.length > 0 && rows.every((r) => r.finished != null);
  return {
    created: rows.length,
    unique: unique.size,
    duplicates: rows.length - unique.size,
    final: times.length,
    failures,
    p50Ms: percentile(times, 0.5),
    p95Ms: percentile(times, 0.95),
    arrivalSpreadMs: rows.length
      ? Math.max(...rows.map((r) => r.received)) - Math.min(...rows.map((r) => r.received))
      : null,
    queueDrainMs: drained
      ? Math.max(...rows.map((r) => r.finished)) - Math.min(...rows.map((r) => r.received))
      : null,
    reachedModel: rows.filter((r) => r.calls > 0).length,
    modelCalls: rows.reduce((sum, r) => sum + r.calls, 0),
    costUsd: Number(rows.reduce((sum, r) => sum + r.cost, 0).toFixed(8)),
  };
}
