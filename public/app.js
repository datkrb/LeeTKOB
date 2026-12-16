import { el, api } from './ui.js';
import { newLabPage } from './new-lab.js';
import { labPage } from './lab.js';
import { reviewPage, appealsPage, appealByNumber } from './reviews.js';
const $ = (s) => document.querySelector(s);
const main = $('#main');
const statusEl = $('#status');
const status = (t, isError = false) => {
  statusEl.textContent = t;
  statusEl.className = isError ? 'is-error' : '';
};

let token = globalThis.sessionStorage.getItem('leetkob-token') || '';
let me = null;
let dispose = () => {};
let routeSeq = 0;

$('#login').addEventListener('submit', (e) => {
  e.preventDefault();
  token = $('#token').value.trim();
  globalThis.sessionStorage.setItem('leetkob-token', token);
  route();
});

function session(user) {
  me = user;
  $('#login').hidden = Boolean(user);
  $('#logout').hidden = !user;
  $('#who').textContent = user ? `${user.name} (${user.role})` : '';
  $('#token').value = '';
}
function signOut() {
  token = '';
  globalThis.sessionStorage.removeItem('leetkob-token');
  session(null);
  globalThis.history.replaceState(null, '', '#/');
  route();
  $('#token').focus();
}
$('#logout').addEventListener('click', signOut);
globalThis.addEventListener('hashchange', route);

async function route() {
  const seq = ++routeSeq;
  dispose();
  dispose = () => {};
  main.replaceChildren();
  if (!token) return status('Sign in with an access token.');
  try {
    const list = await api('GET', '/api/labs');
    if (seq !== routeSeq) return;
    session(list.me);
    const active = () => seq === routeSeq;
    const [, kind, id, sub] = globalThis.location.hash.split('/');
    if (kind === 'lab' && id) {
      if (sub === 'review') return await reviewPage(Number(id), main, status, active, route);
      if (sub === 'appeals') return await appealsPage(Number(id), main, status, active, route);
      const stop = await labPage(Number(id), main, status, me, active);
      if (active()) dispose = stop;
      return;
    }
    if (kind === 'new') return newLabPage(main, status, $);
    return homePage(list.items);
  } catch (e) {
    if (seq !== routeSeq) return;
    if (e.res?.status === 401) signOut();
    status(e.res?.status === 401 ? 'That token is not valid.' : String(e.message), true);
  }
}

function homePage(items) {
  status('');
  const canCreate = me.role !== 'student';
  main.append(
    el(
      'section',
      {},
      el(
        'div',
        { class: 'row' },
        el('h2', { style: 'margin:0 auto 0 0' }, 'Labs'),
        canCreate ? el('a', { href: '#/new' }, '+ New lab') : null,
      ),
      items.length === 0
        ? el('p', { class: 'muted' }, 'No labs yet.')
        : el(
            'table',
            {},
            el(
              'thead',
              {},
              el('tr', {}, el('th', {}, 'Lab'), el('th', {}, 'Class'), el('th', {}, 'Marks')),
            ),
            el(
              'tbody',
              {},
              items.map((l) =>
                el(
                  'tr',
                  {},
                  el(
                    'td',
                    {},
                    el('a', { href: `#/lab/${l.id}` }, `#${l.id} ${l.title}`),
                    l.staff
                      ? [' · ', el('a', { href: `#/lab/${l.id}/review` }, 'review queue')]
                      : null,
                  ),
                  el('td', {}, `class ${l.classId}`),
                  el('td', {}, l.publishedAt ? `published ${l.publishedAt}` : 'not published'),
                ),
              ),
            ),
          ),
    ),
  );
  if (me.role === 'student') main.append(appealByNumber());
}

route();
