import { state, navigate, wsById } from '../store.js';
import { esc } from '../util.js';
import { openPalette } from './palette.js';
import { openCreateIssue } from './createIssue.js';

export function renderTopbar(el) {
  const seg = state.route.segments;
  const ws = wsById(state.currentWsId);
  const proj = seg[2] === 'p' ? state.projects.find((p) => p.id === seg[3]) : null;

  // Build breadcrumbs from the route.
  let crumbs;
  if (seg[0] === 'settings') crumbs = ['<span class="cur">Settings</span>'];
  else if (seg[0] === 'admin') crumbs = ['<span class="cur">🛡️ Admin</span>'];
  else if (seg[0] === 'departments') crumbs = ['<span class="cur">Departments</span>'];
  else if (seg[0] === 'u') crumbs = ['<span class="cur">Profile</span>'];
  else {
    crumbs = [`<a data-go="/w/${ws?.id}">${esc(ws?.name || 'Nexus')}</a>`];
    if (seg[2] === 'projects') crumbs.push(`<span class="cur">Projects</span>`);
    else if (seg[2] === 'inbox') crumbs.push(`<span class="cur">Inbox</span>`);
    else if (seg[2] === 'kb') crumbs.push(`<span class="cur">Knowledge Base</span>`);
    else if (seg[2] === 'people') crumbs.push(`<span class="cur">People</span>`);
    else if (proj) {
      crumbs.push(`<a data-go="/w/${ws.id}/p/${proj.id}/summary">${esc(proj.name)}</a>`);
      const names = { summary: 'Summary', board: 'Board', list: 'List', backlog: 'Backlog', timeline: 'Calendar', code: 'Code', docs: 'Docs', forms: 'Forms', files: 'Files', people: 'People', reports: 'Reports' };
      let label = names[seg[4]] || 'Board';
      if (seg[4] === 'tab') label = ((proj.customTabs || []).find((t) => t.id === seg[5]) || {}).name || 'Section';
      crumbs.push(`<span class="cur">${esc(label)}</span>`);
    } else if (seg.length === 2) crumbs.push(`<span class="cur">Dashboard</span>`);
  }

  const canCreate = (!!proj && seg[4] !== 'people') || seg[2] === 'projects' || (seg[0] === 'w' && seg.length === 2);

  el.innerHTML = `
    <button class="icon-btn hamburger" id="hamb">☰</button>
    <div class="crumbs">${crumbs.join('<span class="sep">/</span>')}</div>
    <div class="topbar-spacer"></div>
    <button class="search-trigger" id="searchBtn">
      <span>🔍</span><span>Search…</span><kbd>${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} K</kbd>
    </button>
    ${canCreate ? `<button class="btn btn-primary btn-sm" id="createBtn">＋ New issue</button>` : ''}`;

  el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
  el.querySelector('#searchBtn').onclick = () => openPalette();
  el.querySelector('#hamb').onclick = () => { state.navOpen = !state.navOpen; document.querySelector('.shell').classList.toggle('nav-open', state.navOpen); };
  const cb = el.querySelector('#createBtn');
  if (cb) cb.onclick = () => openCreateIssue({ projectId: proj?.id });
}
