import { state, navigate } from '../store.js';
import { esc, PRIORITIES } from '../util.js';

// Per-project, per-session filter state so it survives view switches.
const filterStore = {};
export function getFilters(pId) {
  if (!filterStore[pId]) filterStore[pId] = { assignee: 'all', priority: 'all', label: 'all', sprint: 'all', text: '' };
  return filterStore[pId];
}

export function matchesFilters(issue, f) {
  if (f.assignee === 'me' && issue.assigneeId !== state.me.id) return false;
  if (f.assignee !== 'all' && f.assignee !== 'me' && issue.assigneeId !== f.assignee) return false;
  if (f.priority !== 'all' && issue.priority !== f.priority) return false;
  if (f.label !== 'all' && !(issue.labels || []).includes(f.label)) return false;
  if (f.sprint !== 'all') { if (f.sprint === 'none' ? issue.sprintId : issue.sprintId !== f.sprint) return false; }
  if (f.text && !(`${issue.title} ${issue.key}`.toLowerCase().includes(f.text.toLowerCase()))) return false;
  return true;
}

// Builds the toolbar HTML. Caller wires onChange via the returned mount().
export function toolbar({ project, sprints, current, filters, onChange, extra = '' }) {
  const ws = state.currentWsId;
  const views = [['board', 'Board'], ['backlog', 'Backlog'], ['reports', 'Reports']];
  const html = `
    <div class="toolbar">
      <div class="seg" id="viewSeg">
        ${views.map(([v, label]) => `<button data-view="${v}" class="${v === current ? 'active' : ''}">${label}</button>`).join('')}
      </div>
      <div style="flex:1"></div>
      <div class="filter">🔍 <input id="f_text" placeholder="Filter…" value="${esc(filters.text)}" style="width:120px"></div>
      <label class="filter">👤 <select id="f_assignee">
        <option value="all">Anyone</option><option value="me" ${filters.assignee === 'me' ? 'selected' : ''}>Me</option>
        ${state.users.map((u) => `<option value="${u.id}" ${filters.assignee === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}
      </select></label>
      <label class="filter">${PRIORITIES.find((p) => p.id === filters.priority)?.icon || '⚑'} <select id="f_priority">
        <option value="all">Any priority</option>${PRIORITIES.map((p) => `<option value="${p.id}" ${filters.priority === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
      </select></label>
      <label class="filter">🏷 <select id="f_label">
        <option value="all">Any label</option>${state.labels.map((l) => `<option value="${l.id}" ${filters.label === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
      </select></label>
      ${sprints?.length ? `<label class="filter">🏃 <select id="f_sprint">
        <option value="all">All sprints</option><option value="none" ${filters.sprint === 'none' ? 'selected' : ''}>No sprint</option>
        ${sprints.map((s) => `<option value="${s.id}" ${filters.sprint === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
      </select></label>` : ''}
      ${extra}
    </div>`;

  function mount(root) {
    root.querySelectorAll('[data-view]').forEach((n) => n.onclick = () => navigate(`/w/${ws}/p/${project.id}/${n.dataset.view}`));
    const bind = (id, key, ev = 'change') => { const e = root.querySelector(id); if (e) e.addEventListener(ev, () => { filters[key] = e.value; onChange(); }); };
    bind('#f_assignee', 'assignee');
    bind('#f_priority', 'priority');
    bind('#f_label', 'label');
    bind('#f_sprint', 'sprint');
    const t = root.querySelector('#f_text');
    if (t) t.addEventListener('input', () => { filters.text = t.value; onChange(); });
  }
  return { html, mount };
}
