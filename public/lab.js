import { el, api, tag } from './ui.js';
import { appealForm, correctionForm, historyView, reviewForm } from './reviews.js';

function renderResult(d, staff, refresh) {
  const box = el('div', { class: 'result' });
  if (d.cases.length)
    box.append(
      el(
        'div',
        { class: 'actions' },
        d.cases.map((c) =>
          el(
            'span',
            { class: 'tag ' + (c.verdict === 'AC' ? 'pass' : 'failed') },
            c.name + ' ' + c.verdict,
          ),
        ),
      ),
    );
  if (d.compileOutput) box.append(el('pre', { class: 'code' }, d.compileOutput));
  if (d.mark != null) box.append(el('div', { class: 'mark' }, `${d.mark} / 10`));
  if (!d.counted)
    box.append(el('p', { class: 'muted' }, 'A later submission counts for this lab.'));
  if (staff)
    box.append(
      el(
        'details',
        {},
        el('summary', {}, 'View source'),
        el(
          'pre',
          { class: 'code' },
          d.code
            .split('\n')
            .map((line, i) => `${i + 1}  ${line}`)
            .join('\n'),
        ),
      ),
    );
  if (d.mark != null && !d.verdicts.length) box.append(el('p', {}, 'No deductions.'));
  for (const v of d.verdicts ?? []) {
    const entry = el(
      'div',
      { class: 'decision' },
      el('b', {}, `${v.constraint} · ${v.constraintText}`),
      el(
        'p',
        {},
        staff ? tag(v.verdict) : null,
        v.appliedDeduction ? ` −${v.appliedDeduction} · ${v.reason}` : '',
      ),
      v.evidence.map((e) => el('pre', { class: 'code' }, `${e.line}  ${e.text}`)),
      historyView(v.history),
    );
    if (staff && !d.publishedAt && d.counted)
      entry.append(historyView(v.audit), reviewForm(v, refresh));
    if (!staff && v.appliedDeduction && !v.history.length) {
      const until = Date.parse(d.publishedAt) + 7 * 86400000;
      entry.append(el('small', {}, `Appeal deadline ${new Date(until).toLocaleString()}`));
      if (until > Date.now()) entry.append(appealForm(d.id, v.constraint, refresh));
    }
    box.append(entry);
  }
  for (const change of d.adjustments ?? [])
    box.append(
      el(
        'p',
        {},
        `${change.previous} → ${change.mark} · ${change.actor} · ${change.at} · ${change.reason}`,
      ),
    );
  if (staff && d.mark != null) box.append(correctionForm(d.id, refresh));
  return box;
}
export async function labPage(id, main, status, me, active) {
  const lab = await api('GET', `/api/labs/${id}`);
  if (!active()) return;
  status('');
  let pollTimer;
  const clearPoll = () => globalThis.clearTimeout(pollTimer);
  const detailsCache = new Map();

  const tbody = el('tbody');
  const pollHint = el('span', { class: 'muted', style: 'font-size:13px' }, '');
  const expandedDetails = new Map();

  async function show(subId, slot, force = false) {
    const result = await api('GET', `/api/submissions/${subId}`);
    if (!active() || !slot.isConnected) return;
    const key = JSON.stringify(result);
    if (!force && detailsCache.get(subId) === key) return;
    detailsCache.set(subId, key);
    const refresh = () => show(subId, slot, true);
    slot.replaceChildren(renderResult(result, lab.staff, refresh));
  }

  function renderSubmissions(submissions) {
    tbody.replaceChildren();
    if (submissions.length === 0) {
      tbody.append(
        el(
          'tr',
          {},
          el('td', { colspan: lab.staff ? '4' : '3', class: 'muted' }, 'No submissions yet.'),
        ),
      );
    }
    for (const s of submissions) {
      const detailSlot = expandedDetails.get(s.id) ?? el('div');
      tbody.append(
        el(
          'tr',
          {},
          el(
            'td',
            {},
            el(
              'a',
              {
                href: '#',
                onclick: async (e) => {
                  e.preventDefault();
                  if (expandedDetails.has(s.id)) {
                    expandedDetails.delete(s.id);
                    detailsCache.delete(s.id);
                    detailSlot.replaceChildren();
                    return;
                  }
                  expandedDetails.set(s.id, detailSlot);
                  try {
                    await show(s.id, detailSlot, true);
                  } catch (err) {
                    status(err.message, true);
                  }
                },
              },
              `#${s.id}`,
            ),
          ),
          lab.staff ? el('td', {}, s.student) : null,
          el('td', {}, tag(s.status)),
          el('td', {}, s.judge_output || '', detailSlot),
        ),
      );
    }

    const hasPending = submissions.some((s) => s.status === 'queued' || s.status === 'judging');
    pollHint.textContent = hasPending ? 'Updating submission status…' : '';
    clearPoll();
    if (active() && (hasPending || me.role === 'student')) {
      pollTimer = setTimeout(refreshSubmissions, 2000);
    }
  }

  async function refreshSubmissions() {
    if (!active()) return;
    try {
      const latest = await api('GET', `/api/labs/${id}`);
      if (!active()) return;
      if (latest.publishedAt !== lab.publishedAt) {
        lab.publishedAt = latest.publishedAt;
        publication.textContent = `marks published ${lab.publishedAt}`;
        main.querySelector('form.submission')?.remove();
      }
      if (JSON.stringify(latest.submissions) !== JSON.stringify(lab.submissions)) {
        lab.submissions = latest.submissions;
        renderSubmissions(latest.submissions);
      } else if (
        me.role === 'student' ||
        latest.submissions.some((s) => ['queued', 'judging'].includes(s.status))
      ) {
        clearPoll();
        pollTimer = setTimeout(refreshSubmissions, 2000);
      }
      for (const [subId, slot] of expandedDetails) await show(subId, slot);
    } catch {
      // Keep current table intact and retry gently on transient errors
      if (active()) {
        clearPoll();
        pollTimer = setTimeout(refreshSubmissions, 3000);
      }
    }
  }

  const publication = el(
    'span',
    {},
    lab.publishedAt ? `marks published ${lab.publishedAt}` : 'marks not published',
  );
  main.append(
    el('p', {}, el('a', { href: '#/' }, '← Labs')),
    el('h2', {}, `#${lab.id} ${lab.title}`),
    el(
      'p',
      { class: 'muted' },
      `class ${lab.classId} · `,
      publication,
      lab.deadline ? ` · Due ${new Date(lab.deadline).toLocaleString()}` : null,
      lab.staff ? [' · ', el('a', { href: `#/lab/${id}/appeals` }, 'Appeals')] : null,
      lab.staff ? [' · ', el('a', { href: `#/lab/${id}/review` }, 'review queue')] : null,
    ),
    el('pre', { class: 'code' }, lab.statement),
    el('h3', {}, 'Constraints'),
    el(
      'ul',
      {},
      lab.constraints.map((c) =>
        el('li', {}, el('b', {}, c.code), ` (${c.kind}, −${c.deduction}) `, c.text),
      ),
    ),
  );
  if (lab.staff) main.append(el('p', { class: 'muted' }, `${lab.tests.length} tests`));

  if (me.role === 'student' && !lab.publishedAt && (!lab.deadline || Date.now() < lab.deadline)) {
    const code = el('textarea', {
      id: 'f-code',
      rows: '14',
      required: true,
      placeholder: '// Paste your C++17 solution here…',
    });
    const submitBtn = el('button', { class: 'primary', type: 'submit' }, 'Submit');
    const form = el(
      'form',
      { class: 'card submission' },
      el('label', { for: 'f-code' }, 'Your C++17 solution'),
      code,
      el(
        'p',
        { class: 'muted' },
        'Once your code is Accepted, it is checked against the constraints above: hard rules first, then an AI model, which receives the statement, constraints and code stripped of comments, names and student IDs. Only staff set deductions. A TA reviews every flagged verdict before any mark is published.',
      ),
      submitBtn,
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';
      try {
        const s = await api('POST', `/api/labs/${id}/submissions`, { code: code.value });
        code.value = '';
        status(`Submission #${s.id} queued — judging in background.`);
        await refreshSubmissions();
      } catch (err) {
        status(String(err.message), true);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit';
      }
    });
    main.append(form);
  }

  main.append(
    el(
      'div',
      { class: 'row', style: 'margin-top:1rem' },
      el('h3', { style: 'margin:0 auto 0 0' }, lab.staff ? 'Submissions' : 'My submissions'),
      pollHint,
    ),
    el(
      'table',
      {},
      el(
        'thead',
        {},
        el(
          'tr',
          {},
          el('th', {}, '#'),
          lab.staff ? el('th', {}, 'Student') : null,
          el('th', {}, 'Status'),
          el('th', {}, 'Judge'),
        ),
      ),
      tbody,
    ),
  );

  const table = tbody.closest('table');
  const wrapper = el('div', { class: 'submissions' });
  table.replaceWith(wrapper);
  wrapper.append(table);
  renderSubmissions(lab.submissions);
  return clearPoll;
}
