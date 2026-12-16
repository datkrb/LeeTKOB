export const el = (tagName, attrs = {}, ...kids) => {
  const n = document.createElement(tagName);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined));
  return n;
};

export async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: {
      authorization: `Bearer ${globalThis.sessionStorage.getItem('leetkob-token')}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Object.assign(new Error(json.detail || json.title || res.status), { res, json });
  return json;
}

export function tag(v) {
  return el('span', { class: `tag ${v}` }, v);
}
