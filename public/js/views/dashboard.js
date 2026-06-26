import { state, navigate } from '../store.js';
import { node, esc, avatar, typeIcon, relTime, fmtDate, isOverdue, priority } from '../util.js';
import { api } from '../api.js';

export async function dashboardView() {
  const ws = state.currentWsId;
  const data = await api.dashboard(ws);
  const me = state.me;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const el = node(`<div class="page"></div>`);

  const stat = (n, l, color) => `<div class="card stat"><div class="n" style="color:${color}">${n}</div><div class="l">${l}</div></div>`;

  const issueRow = (i) => `
    <div class="list-row" data-issue="${i.id}">
      ${typeIcon(i.type)}
      <span class="key">${esc(i.key)}</span>
      <span class="ttl">${esc(i.title)}</span>
      ${i.dueDate ? `<span class="badge" style="${isOverdue(i.dueDate) ? 'background:#fee2e2;color:#b91c1c' : ''}">${fmtDate(i.dueDate)}</span>` : ''}
      <span class="prio" title="${priority(i.priority).label}">${priority(i.priority).icon}</span>
    </div>`;

  const myWork = [...data.myWork.todo, ...data.myWork.inprogress];

  el.innerHTML = `
    <div class="between" style="margin-bottom:18px">
      <div><h1 class="h1">${greet}, ${esc(me.name.split(' ')[0])} 👋</h1>
      <div class="muted">Here's what's on your plate in this workspace.</div></div>
    </div>
    <div class="stat-grid">
      ${stat(data.counts.todo, 'To do', 'var(--c-todo)')}
      ${stat(data.counts.inprogress, 'In progress', 'var(--c-inprogress)')}
      ${stat(data.counts.done, 'Done', 'var(--c-done)')}
      ${stat(data.counts.overdue, 'Overdue', 'var(--p-urgent)')}
    </div>
    <div class="dash-grid">
      <div class="card">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)"><b>My open work</b><span class="muted">${myWork.length} item${myWork.length === 1 ? '' : 's'}</span></div>
        <div>${myWork.length ? myWork.map(issueRow).join('') : emptyState('🎉', "You're all caught up", 'Nothing assigned to you is open right now.')}</div>
      </div>
      <div class="card">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)"><b>Recent activity</b></div>
        <div style="padding:4px 0">${data.recent.length ? data.recent.slice(0, 12).map(activityRow).join('') : emptyState('🕓', 'No activity yet', 'Changes across the workspace will show here.')}</div>
      </div>
    </div>`;

  el.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue }));
  return el;
}

function activityRow(a) {
  return `<div class="activity-item">${avatar(a.actor)}<div style="flex:1"><div><b>${esc(a.actor?.name || 'System')}</b> ${verb(a)} ${a.issue ? `<a style="color:var(--primary)">${esc(a.issue.key)}</a>` : ''}</div><div class="at">${esc(a.issue?.title || '')} · ${relTime(a.createdAt)}</div></div></div>`;
}
function verb(a) {
  if (a.type === 'created') return 'created';
  if (a.type === 'commented') return 'commented on';
  if (a.type === 'status') return 'moved';
  return 'updated';
}
function emptyState(em, t, sub) {
  return `<div class="empty"><div class="em">${em}</div><div class="t">${esc(t)}</div><div>${esc(sub)}</div></div>`;
}
