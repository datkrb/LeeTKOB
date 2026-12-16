import { el, api, tag } from './ui.js';

export function historyView(history) {
  return el(
    'div',
    { class: 'history' },
    history.map((event) =>
      el(
        'div',
        {},
        el(
          'small',
          { class: 'muted' },
          `${event.actor} · ${event.state ?? event.outcome} · ${new Date(event.at).toLocaleString()}`,
        ),
        el('p', {}, event.reason),
      ),
    ),
  );
}

function actionForm(path, fields, actions, payload, refresh) {
  const notice = el('span', { class: 'notice', role: 'alert' });
  const form = el(
    'form',
    { class: 'actions' },
    fields,
    actions.map(([name, value]) => el('button', { type: 'submit', value }, name)),
    notice,
  );
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const buttons = form.querySelectorAll('button');
    buttons.forEach((b) => (b.disabled = true));
    try {
      const endpoint = typeof path === 'function' ? path() : path;
      await api('POST', endpoint, payload(event.submitter.value));
      await refresh();
    } catch (err) {
      const slug = err.json?.type?.split('/').pop();
      notice.textContent = slug ? `${err.res.status} ${slug} · ${err.message}` : err.message;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  });
  return form;
}

function reasonField(label, required = true) {
  return el('textarea', {
    rows: 2,
    'aria-label': label,
    placeholder: label,
    required,
    maxlength: 2000,
  });
}

export function reviewForm(v, refresh) {
  const existing = v.verdict === 'violation' && v.decision !== 'overturn';
  const reason = reasonField(existing ? 'Review note (optional)' : 'Reason for violation', false);
  const line = el('input', {
    type: 'number',
    min: 1,
    placeholder: 'Line',
    'aria-label': 'Evidence line',
  });
  const actions = existing
    ? [
        ['Confirm violation', 'violation'],
        ['Pass', 'pass'],
      ]
    : [
        ['Pass', 'pass'],
        ['Violation', 'violation'],
      ];
  return actionForm(
    `/api/verdicts/${v.id}/review`,
    [existing ? null : line, reason],
    actions,
    (outcome) => ({
      outcome,
      reason: reason.value,
      line: line.value ? Number(line.value) : undefined,
    }),
    refresh,
  );
}

export function appealByNumber() {
  const number = el('input', {
    type: 'text',
    inputmode: 'numeric',
    required: true,
    pattern: '[1-9][0-9]{0,15}',
    maxlength: 16,
  });
  const code = el('input', {
    type: 'text',
    placeholder: 'C1',
    required: true,
    pattern: '[cC][1-9][0-9]*',
    maxlength: 8,
  });
  const reason = reasonField('Appeal reason');
  const confirmation = el('p', { role: 'status' });
  let reference;
  const form = actionForm(
    () => {
      confirmation.textContent = '';
      reference = { id: number.value, constraint: code.value.toUpperCase() };
      return '/api/submissions/' + reference.id + '/appeals';
    },
    [
      el('label', {}, 'Submission number', number),
      el('label', {}, 'Constraint code', code),
      el('label', {}, 'Appeal reason', reason),
    ],
    [['Submit appeal', 'file']],
    () => ({ constraint: reference.constraint, reason: reason.value }),
    () => {
      form.reset();
      confirmation.textContent =
        'Appeal opened for submission #' + reference.id + ' · ' + reference.constraint + '.';
    },
  );
  return el(
    'details',
    { class: 'card lookup' },
    el('summary', {}, 'Appeal by submission number'),
    el(
      'p',
      { class: 'muted' },
      'Use the number on your submission and the code of a published deduction. You can appeal each deduction once, within seven days of publication.',
    ),
    form,
    confirmation,
  );
}

export function appealForm(id, constraint, refresh) {
  const reason = reasonField('Appeal reason');
  return actionForm(
    `/api/submissions/${id}/appeals`,
    [reason],
    [['Submit appeal', 'file']],
    () => ({ constraint, reason: reason.value }),
    refresh,
  );
}

export function correctionForm(id, refresh) {
  const reason = reasonField('Correction reason');
  const mark = el('input', {
    type: 'number',
    min: 0,
    max: 10,
    step: 'any',
    placeholder: 'Mark',
    'aria-label': 'New mark',
    required: true,
  });
  return actionForm(
    `/api/submissions/${id}/adjustments`,
    [mark, reason],
    [['Correct mark', 'adjust']],
    () => ({ mark: Number(mark.value), reason: reason.value }),
    refresh,
  );
}

export async function appealsPage(id, main, status, active, refresh) {
  const { items } = await api('GET', `/api/labs/${id}/appeals`);
  if (!active()) return;
  status('');
  main.append(
    el('a', { href: `#/lab/${id}` }, '← Lab'),
    el(
      'div',
      { class: 'row' },
      el('h2', {}, 'Appeals'),
      el('button', { onclick: refresh }, 'Refresh'),
    ),
  );
  if (!items.length) main.append(el('p', {}, 'No appeals yet.'));
  for (const item of items) {
    const reason = reasonField('Decision reason');
    main.append(
      el(
        'section',
        { class: 'card' },
        el(
          'b',
          {},
          `#${item.submissionId} · ${item.student} · ${item.constraintCode} (−${item.deduction})`,
        ),
        el('p', {}, item.constraintText),
        el(
          'details',
          {},
          el('summary', {}, 'View source'),
          el('pre', { class: 'code' }, item.code),
        ),
        historyView(item.history),
        item.history.at(-1).state === 'open'
          ? actionForm(
              `/api/appeals/${item.id}/decision`,
              [reason],
              [
                ['Accept', 'accept'],
                ['Reject', 'reject'],
              ],
              (action) => ({ action, reason: reason.value }),
              refresh,
            )
          : null,
      ),
    );
  }
}
export async function reviewPage(id, main, status, active, refresh) {
  const q = await api('GET', `/api/labs/${id}/review`);
  if (!active()) return;
  const pendingCount = q.pending;
  const updateStatus = (publishedAt) =>
    status(
      publishedAt ? `Published at ${publishedAt}` : `${pendingCount} item(s) still pending review`,
    );
  updateStatus(q.publishedAt);

  const publish = el(
    'button',
    {
      class: 'primary',
      onclick: async () => {
        publish.disabled = true;
        try {
          const r = await api('POST', `/api/labs/${id}/publish`);
          updateStatus(r.publishedAt);
          refresh();
        } catch (err) {
          status(String(err.message), true);
        } finally {
          publish.disabled = false;
        }
      },
    },
    'Publish grades',
  );

  main.append(
    el('p', {}, el('a', { href: `#/lab/${id}` }, '← Lab')),
    el(
      'div',
      { class: 'row' },
      el('h2', { style: 'margin:0 auto 0 0' }, `Review queue — lab ${id}`),
      q.publishedAt ? el('a', { href: '#/lab/' + id + '/appeals' }, 'Appeals') : publish,
      el('button', { onclick: refresh }, 'Refresh'),
    ),
    el(
      'p',
      { class: 'muted' },
      'Every violation, every unsure and a random 10% of passes. Nothing reaches a student before you review it and press Publish.',
    ),
    q.costCapReached
      ? el(
          'div',
          { class: 'banner warn' },
          `Lab cost cap reached ($${Number(q.labSpendUsd || 0).toFixed(4)} spent) — remaining semantic constraints were marked unsure and require manual TA review.`,
        )
      : null,
  );

  if (q.items.length === 0) main.append(el('p', { class: 'muted' }, 'The queue is empty.'));
  for (const it of q.items) {
    const lines = new Set(it.evidence.map((e) => e.line));
    const actionSlot = el('span', { style: 'margin-left:auto' });

    if (!q.publishedAt && !it.decision) actionSlot.append(reviewForm(it, refresh));
    else if (it.decision) actionSlot.append(el('b', {}, 'TA ' + it.decision));
    main.append(
      el(
        'div',
        { class: 'card' },
        el(
          'div',
          { class: 'row' },
          el('b', {}, `Submission ${it.submissionId} · ${it.student} · ${it.constraint}`),
          tag(it.verdict),
          el('span', { class: 'muted' }, `${it.kind} · deduction −${it.deduction}`),
          actionSlot,
        ),
        el('p', { class: 'muted' }, it.constraintText),
        it.evidence.length
          ? el(
              'ul',
              {},
              it.evidence.map((e) => el('li', {}, `line ${e.line}: `, el('code', {}, e.text))),
            )
          : el(
              'p',
              { class: it.reason === 'budget_exceeded' ? 'banner warn' : 'muted' },
              it.reasonDetail || `No evidence lines (${it.reason || 'no reason'}).`,
            ),
        el(
          'details',
          {},
          el('summary', {}, 'Code'),
          el(
            'pre',
            { class: 'code' },
            it.code
              .split('\n')
              .map((l, i) =>
                el(
                  'span',
                  { class: lines.has(i + 1) ? 'hit' : null },
                  `${String(i + 1).padStart(3)}  ${l}`,
                ),
              ),
          ),
        ),
      ),
    );
  }
}
