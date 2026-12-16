import { el } from './ui.js';
const $ = (selector) => document.querySelector(selector);
let token = '';
let id = null;
let busy = false;
const formatTime = (ms) => new Date(ms).toISOString();
const ms = (n) => (n == null ? '—' : Math.round(n) + ' ms');
const money = (n) => (n == null ? '—' : '$' + n.toFixed(6));
const percent = (n) => (n == null ? '—' : (n * 100).toFixed(1) + '%');

async function get(path) {
  const response = await fetch('/api/ops' + path, {
    headers: { authorization: 'Bearer ' + token },
    cache: 'no-store',
  });
  if (!response.ok)
    throw new Error(response.status === 401 ? 'Check your observer token.' : 'Trace unavailable.');
  return response.json();
}

function table(headers, rows) {
  return el(
    'table',
    {},
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        headers.map((label) => el('th', {}, label)),
      ),
    ),
    el(
      'tbody',
      {},
      rows.map((row) =>
        el(
          'tr',
          {},
          row.map((cell) => el('td', {}, cell)),
        ),
      ),
    ),
  );
}

function metric(label, value, note) {
  return el('div', {}, label, el('strong', {}, value), el('small', {}, note));
}

function render(data) {
  const { now, queue, http, judge, slo, model, verdicts, labs, cap, alerts } = data;
  $('main').hidden = false;
  $('#access').hidden = true;
  $('#updated').textContent = 'Updated ' + formatTime(now);
  $('#slo').className = slo.state === 'fired' ? 'failed' : 'pass';
  $('#slo').replaceChildren(
    el('b', {}, slo.state === 'fired' ? 'SLO breached' : 'Judge SLO'),
    ` · ${percent(slo.ratio)} within ${slo.targetMs / 1000}s · ${slo.misses} missed of ${slo.total} · Target ${percent(slo.objective)} over 15 min`,
  );
  $('#metrics').replaceChildren(
    metric(
      'HTTP rate',
      http.perSecond.toFixed(2) + '/s',
      `${http.errors} errors · ${http.serverErrors} server errors · 5 min`,
    ),
    metric(
      'Queue depth',
      queue.depth,
      `${queue.running - queue.reviewing} judging · ${queue.reviewing} reviewing · oldest ${Math.round(queue.oldestMs / 1000)}s`,
    ),
    metric('Mean judge time', ms(judge.meanMs), `${judge.results} runs · max ${ms(judge.maxMs)}`),
    metric(
      'Model calls',
      model.calls,
      `mean ${ms(model.meanMs)} · ${model.errors} errors · ${model.timeouts} timeouts`,
    ),
    metric(
      'Unsure',
      percent(verdicts.total ? verdicts.unsure / verdicts.total : null),
      `${verdicts.unsure} of ${verdicts.total} verdicts`,
    ),
  );
  $('#labs').replaceChildren(
    table(
      ['Lab', 'Model', 'Calls', 'Spend', 'Cap'],
      labs.map((l) => [l.id, l.model ?? '—', l.calls, money(l.cost), money(cap)]),
    ),
  );
  $('#alerts').replaceChildren(
    alerts.length
      ? table(
          ['UTC', 'SLO', 'Missed', 'Total'],
          alerts.map((a) => [formatTime(a.at), a.state, a.misses, a.total]),
        )
      : 'No alert transitions recorded.',
  );
}

function renderTrace({ submissionId, spans }) {
  const trace = $('#trace');
  const last = spans.at(-1).spanId;
  if (trace.childElementCount && trace.dataset.latest === String(last)) return;
  trace.dataset.latest = String(last);
  const expanded = trace.querySelector('details')?.open;
  const start = spans[0].time;
  const length = Math.max(1, ...spans.map((s) => s.time + s.durationMs - start));
  const rows = spans.map((s) => {
    const timing = el(
      'div',
      { class: 'track' },
      el('span', {
        style: `margin-left:${(100 * (s.time - start)) / length}%;width:${(100 * s.durationMs) / length}%`,
      }),
    );
    return [
      s.name,
      timing,
      ms(s.durationMs),
      s.status,
      s.model ? `${s.model} · ${s.tokens} tokens · ${money(s.cost)}` : '',
      s.service,
      s.level,
      formatTime(s.time),
    ];
  });
  trace.replaceChildren(
    el('b', {}, 'Submission #' + submissionId),
    table(
      ['Span', 'Timeline', 'Duration', 'Result', 'Model usage', 'Service', 'Level', 'UTC'],
      rows,
    ),
    el(
      'details',
      { open: expanded },
      el('summary', {}, 'Structured logs'),
      el('pre', { class: 'code' }, spans.map((s) => JSON.stringify(s)).join('\n')),
    ),
  );
}

async function refresh() {
  if (!token || busy) return;
  busy = true;
  try {
    render(await get(''));
    $('#status').textContent = '';
    if (id) {
      const selected = id;
      const result = await get('/submissions/' + selected);
      if (selected === id) renderTrace(result);
    }
  } catch (error) {
    $('#status').textContent = error.message;
  } finally {
    busy = false;
  }
}
$('#access').onsubmit = (e) => {
  e.preventDefault();
  token = $('#access input').value.trim();
  $('#access input').value = '';
  refresh();
};
$('#lookup').onsubmit = (e) => {
  e.preventDefault();
  id = $('#lookup input').value;
  $('#trace').replaceChildren();
  refresh();
};
globalThis.setInterval(refresh, 3000);
