import { state, navigate } from '../store.js';
import { node, esc, typeIcon, avatar } from '../util.js';
import { api } from '../api.js';
import { openCreateIssue } from './createIssue.js';

let open = false;

export function openPalette() {
  if (open) return;
  open = true;
  const ws = state.currentWsId;
  const root = node(`
    <div class="modal" style="padding-top:14vh">
      <div class="palette">
        <input id="pq" placeholder="Search issues, projects, or jump to…" autocomplete="off" />
        <div class="palette-results" id="pres"></div>
      </div>
    </div>`);
  const input = root.querySelector('#pq');
  const results = root.querySelector('#pres');
  let items = [];
  let sel = 0;

  // Default actions when the query is empty.
  const actions = () => ([
    { kind: 'action', icon: '＋', label: 'Create new issue', run: () => { close(); openCreateIssue({}); } },
    { kind: 'action', icon: '🏠', label: 'Go to Dashboard', run: () => go(`/w/${ws}`) },
    { kind: 'action', icon: '🗂️', label: 'Go to Projects', run: () => go(`/w/${ws}/projects`) },
    ...state.projects.map((p) => ({ kind: 'action', icon: '📁', label: `Open ${p.name}`, run: () => go(`/w/${ws}/p/${p.id}/board`) })),
  ]);

  function go(path) { close(); navigate(path); }

  function paint() {
    if (!items.length) { results.innerHTML = '<div class="empty" style="padding:28px">No matches</div>'; return; }
    let html = '';
    let lastSection = null;
    items.forEach((it, i) => {
      if (it.section !== lastSection) { html += `<div class="palette-section">${esc(it.section)}</div>`; lastSection = it.section; }
      html += `<div class="palette-item ${i === sel ? 'sel' : ''}" data-i="${i}">
        ${it.left}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.label)}</span>
        ${it.right || ''}</div>`;
    });
    results.innerHTML = html;
    results.querySelectorAll('[data-i]').forEach((n) => n.onclick = () => items[+n.dataset.i].run());
    results.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }

  function showActions() {
    items = actions().map((a) => ({ section: 'Actions', left: `<span>${a.icon}</span>`, label: a.label, run: a.run }));
    sel = 0; paint();
  }

  let timer;
  async function onType() {
    const q = input.value.trim();
    if (!q) return showActions();
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const r = await api.search(q, ws);
        items = [];
        for (const p of r.projects) items.push({ section: 'Projects', left: '<span>📁</span>', label: p.name, right: `<span class="key">${esc(p.key)}</span>`, run: () => go(`/w/${ws}/p/${p.id}/board`) });
        for (const i of r.issues) items.push({ section: 'Issues', left: typeIcon(i.type), label: i.title, right: `<span class="key">${esc(i.key)}</span>`, run: () => { close(); navigate(state.route.path, { issue: i.id }); } });
        sel = 0; paint();
      } catch {}
    }, 130);
  }

  function close() { open = false; root.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) {
    if (e.key === 'Escape') return close();
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, items.length - 1); paint(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); paint(); }
    if (e.key === 'Enter') { e.preventDefault(); items[sel]?.run(); }
  }

  input.oninput = onType;
  root.onclick = (e) => { if (e.target === root) close(); };
  document.addEventListener('keydown', onKey);
  document.body.appendChild(root);
  input.focus();
  showActions();
}
