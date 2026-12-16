import { el, api } from './ui.js';
export function newLabPage(main, status, $) {
  status('');
  const testsField = el('input', { type: 'file', multiple: true, accept: '.in,.out,.txt' });
  const submitBtn = el('button', { class: 'primary', type: 'submit' }, 'Create lab');
  const form = el(
    'form',
    { class: 'card' },
    el('h2', {}, 'New lab'),
    el('label', { for: 'f-class' }, 'Class id'),
    el('input', { id: 'f-class', type: 'number', min: '1', value: '1', required: true }),
    el('label', { for: 'f-title' }, 'Title'),
    el('input', { id: 'f-title', type: 'text', required: true }),
    el('label', { for: 'f-deadline' }, 'Submission deadline (local time)'),
    el('input', {
      id: 'f-deadline',
      type: 'datetime-local',
      step: '1',
      required: true,
      value: new Date(Date.now() + 3600000 - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 19),
    }),
    el('label', { for: 'f-statement' }, 'Statement (statement.md)'),
    el('textarea', { id: 'f-statement', rows: '8' }),
    el(
      'label',
      { for: 'f-constraints' },
      'Constraints (constraints.json: [{"text": …, "deduction": …}])',
    ),
    el('textarea', { id: 'f-constraints', rows: '8', required: true }),
    el('label', {}, 'Tests: choose the 01.in, 01.out, 02.in, 02.out … files'),
    testsField,
    el('p', {}, submitBtn),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    try {
      const files = [...testsField.files];
      const byStem = new Map();
      for (const f of files) {
        const m = /^(.*)\.(in|out)$/.exec(f.name);
        if (!m) continue;
        const t = byStem.get(m[1]) || {};
        t[m[2]] = await f.text();
        byStem.set(m[1], t);
      }
      const tests = [...byStem.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .filter(([, t]) => t.in !== undefined && t.out !== undefined)
        .map(([, t]) => ({ input: t.in, output: t.out }));
      const constraints = JSON.parse($('#f-constraints').value).map((c) => ({
        text: c.text,
        deduction: Number(c.deduction),
      }));
      const lab = await api('POST', '/api/labs', {
        classId: Number($('#f-class').value),
        title: $('#f-title').value,
        deadline: new Date($('#f-deadline').value).toISOString(),
        statement: $('#f-statement').value,
        tests,
        constraints,
      });
      status(
        `Created lab ${lab.id} with ${lab.testCount} tests and ${lab.constraints.length} constraints.`,
      );
      globalThis.location.hash = `#/lab/${lab.id}`;
    } catch (err) {
      status(
        err instanceof SyntaxError ? 'Constraints must be valid JSON.' : String(err.message),
        true,
      );
    } finally {
      submitBtn.disabled = false;
    }
  });
  main.append(form);
}
