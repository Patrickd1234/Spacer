import { state, navigate } from '../store.js';
import { node, esc, avatar, relTime, PRIORITIES, priority } from '../util.js';
import { api } from '../api.js';

// Project Summary — a dashboard: 7-day stat cards, status donut, recent activity,
// priority breakdown and work-type distribution.
export async function summaryView(projectId) {
  const [project, allIssues, mem, activity] = await Promise.all([
    api.project(projectId), api.issues(projectId), api.members(projectId), api.projectActivity(projectId).catch(() => []),
  ]);
  const el = node(`<div class="page"></div>`);
  const cat = (id) => (project.statuses.find((s) => s.id === id) || {}).category || 'todo';
  let filterUser = 'all';

  function render() {
    const issues = allIssues.filter((i) => !i.parentId && (filterUser === 'all' || (filterUser === 'me' ? i.assigneeId === state.me.id : i.assigneeId === filterUser)));
    const now = Date.now(), wk = 7 * 86400000;
    const created = issues.filter((i) => Date.parse(i.createdAt) >= now - wk).length;
    const updated = issues.filter((i) => Date.parse(i.updatedAt) >= now - wk).length;
    const completed = issues.filter((i) => cat(i.status) === 'done' && Date.parse(i.updatedAt) >= now - wk).length;
    const dueSoon = issues.filter((i) => i.dueDate && cat(i.status) !== 'done' && Date.parse(i.dueDate) >= now - 86400000 && Date.parse(i.dueDate) <= now + wk).length;

    // donut by status category
    const byCat = { todo: 0, inprogress: 0, done: 0 };
    for (const i of issues) byCat[cat(i.status)]++;
    const segs = [
      { label: 'To Do', value: byCat.todo, color: 'var(--c-todo)' },
      { label: 'In Progress', value: byCat.inprogress, color: 'var(--c-inprogress)' },
      { label: 'Done', value: byCat.done, color: 'var(--c-done)' },
    ].filter((s) => s.value > 0);

    // priority breakdown (vertical bars)
    const prio = {}; for (const p of PRIORITIES) prio[p.id] = 0;
    for (const i of issues) prio[i.priority] = (prio[i.priority] || 0) + 1;
    const maxPrio = Math.max(1, ...Object.values(prio));

    // types of work
    const types = {}; for (const t of project.issueTypes) types[t] = 0;
    for (const i of issues) types[i.type] = (types[i.type] || 0) + 1;

    el.innerHTML = `
      ${bannerDismissed() ? '' : `
      <div class="su-banner">
        <span class="su-banner-ico">ℹ️</span>
        <div style="flex:1"><b>Customise your Reports to suit this project.</b>
          <div class="muted" style="font-size:13px">Head to the Reports tab to see charts and breakdowns tailored to your work.</div>
          <div class="row" style="gap:14px;margin-top:6px"><a class="su-link" data-go="/w/${state.currentWsId}/p/${project.id}/reports">Take me to Reports</a><a class="su-link muted" id="dismissBanner">Dismiss</a></div></div>
        <div class="su-banner-art">📊</div>
      </div>`}

      <div class="row" style="gap:10px;margin:4px 0 16px">
        ${avatar(state.me, 'md')}
        <button class="btn btn-sm" id="filterBtn">▾ Filter${filterUser !== 'all' ? ': ' + esc(filterUser === 'me' ? 'Me' : (mem.members.find((m) => m.id === filterUser) || {}).name || '') : ''}</button>
      </div>

      <div class="su-stats">
        ${statCard('✓', completed, 'completed', 'in the last 7 days')}
        ${statCard('✎', updated, 'updated', 'in the last 7 days')}
        ${statCard('☑', created, 'created', 'in the last 7 days')}
        ${statCard('📅', dueSoon, 'due soon', 'in the next 7 days')}
      </div>

      <div class="dash-grid" style="margin-top:16px">
        <div class="card" style="padding:18px">
          <div class="between"><div><b>Status overview</b><div class="muted" style="font-size:12.5px">A snapshot of your work items.</div></div>
            <a class="su-link" style="font-size:12.5px" data-go="/w/${state.currentWsId}/p/${project.id}/board">View all →</a></div>
          <div style="margin-top:12px">${donut(segs, issues.length)}</div>
        </div>
        <div class="card">
          <div class="between" style="padding:14px 16px 6px"><div><b>Recent activity</b><div class="muted" style="font-size:12.5px">What's happening across the project.</div></div></div>
          <div class="su-feed">${activityFeed(activity)}</div>
        </div>
      </div>

      <div class="dash-grid" style="margin-top:14px">
        <div class="card" style="padding:18px">
          <b>Priority breakdown</b><div class="muted" style="font-size:12.5px;margin-bottom:14px">How work is being prioritized.</div>
          <div class="su-bars">
            ${PRIORITIES.map((p) => `<div class="su-bar-col">
              <div class="su-bar-track"><div class="su-bar-val">${prio[p.id] || ''}</div><div class="su-bar" style="height:${(prio[p.id] / maxPrio) * 100}%;background:${p.color}"></div></div>
              <div class="su-bar-lbl">${p.icon}<span>${esc(p.label)}</span></div></div>`).join('')}
          </div>
        </div>
        <div class="card" style="padding:18px">
          <b>Types of work</b><div class="muted" style="font-size:12.5px;margin-bottom:14px">Work items by their type.</div>
          ${project.issueTypes.map((t) => { const n = types[t] || 0; const pc = issues.length ? Math.round((n / issues.length) * 100) : 0; return `
            <div class="su-type-row"><span class="su-type-name">${typeMini(t)} ${esc(t)}</span>
              <div class="su-type-track"><div class="su-type-fill" style="width:${pc}%">${pc ? pc + '%' : ''}</div></div></div>`; }).join('')}
        </div>
      </div>`;

    el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
    el.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue }));
    el.querySelector('#dismissBanner')?.addEventListener('click', () => { localStorage.setItem('nx_summary_banner', '1'); render(); });
    el.querySelector('#filterBtn').onclick = (e) => import('../util.js').then(({ openMenu }) => openMenu(e.currentTarget, [
      { icon: '👥', label: 'Everyone', onClick: () => { filterUser = 'all'; render(); } },
      { icon: '⭐', label: 'Assigned to me', onClick: () => { filterUser = 'me'; render(); } },
      ...mem.members.map((m) => ({ icon: '👤', label: m.name, onClick: () => { filterUser = m.id; render(); } })),
    ]));
  }

  render();
  return el;
}

const bannerDismissed = () => localStorage.getItem('nx_summary_banner') === '1';

function statCard(icon, n, label, sub) {
  return `<div class="card su-stat"><div class="su-stat-ico">${icon}</div>
    <div><div class="su-stat-n">${n} ${esc(label)}</div><div class="muted" style="font-size:12px">${esc(sub)}</div></div></div>`;
}

function activityFeed(acts) {
  if (!acts.length) return `<div class="empty" style="padding:30px"><div class="em">🕓</div><div>No activity yet</div></div>`;
  const groups = {};
  for (const a of acts.slice(0, 18)) { const g = bucket(a.createdAt); (groups[g] ||= []).push(a); }
  let html = '';
  for (const g of ['Today', 'Yesterday', 'Earlier this week', 'Older']) {
    if (!groups[g]) continue;
    html += `<div class="su-feed-date">${g}</div>`;
    for (const a of groups[g]) html += feedRow(a);
  }
  return html;
}
function feedRow(a) {
  const verb = { created: 'created', commented: 'commented on', status: 'updated field "Status" on', summary: 'completed', updated: `updated field "${fieldName(a.field)}" on` }[a.type] || 'updated';
  const badge = a.issue ? `<span class="su-feed-badge">${esc(a.issue.key)}: ${esc((a.issue.title || '').slice(0, 22))}</span>` : '';
  return `<div class="su-feed-row" ${a.issue ? `data-issue="${a.issue.id}"` : ''}>
    ${avatar(a.actor)}
    <div style="flex:1;min-width:0"><div style="font-size:13px"><b>${esc(a.actor?.name || 'System')}</b> ${verb} ${badge}</div>
      <div class="muted" style="font-size:11px">${relTime(a.createdAt)}</div></div></div>`;
}
function fieldName(f) { return ({ assigneeId: 'Assignee', priority: 'Priority', type: 'Type', sprintId: 'Sprint', status: 'Status' })[f] || f || 'a field'; }
function bucket(iso) {
  const d = new Date(iso), now = new Date();
  const s = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const diff = Math.round((s(now) - s(d)) / 86400000);
  if (diff <= 0) return 'Today'; if (diff === 1) return 'Yesterday'; if (diff < 7) return 'Earlier this week'; return 'Older';
}

// SVG donut with centered total + legend (reused style).
function donut(segments, total) {
  const r = 64, sw = 22, C = 2 * Math.PI * r; let off = 0;
  const arcs = total === 0
    ? `<circle cx="84" cy="84" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${sw}"/>`
    : segments.map((s) => { const len = (s.value / total) * C; const c = `<circle cx="84" cy="84" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 84 84)"/>`; off += len; return c; }).join('');
  const legend = segments.map((s) => `<div class="row" style="gap:8px;font-size:13px;padding:3px 0"><span class="dot" style="background:${s.color};display:inline-block"></span><span style="flex:1">${esc(s.label)}</span><b>${s.value}</b></div>`).join('') || '<div class="muted" style="font-size:13px">No work items</div>';
  return `<div class="donut-wrap"><svg viewBox="0 0 168 168" width="168" height="168" style="flex:none">${arcs}
    <text x="84" y="80" text-anchor="middle" font-size="30" font-weight="800" fill="var(--text)">${total}</text>
    <text x="84" y="98" text-anchor="middle" font-size="11" fill="var(--text-3)">Total work items</text></svg>
    <div style="flex:1;min-width:120px">${legend}</div></div>`;
}

function typeMini(type) {
  const s = { Story: '#16a34a', Bug: '#dc2626', Task: '#3b82f6', Epic: '#8b5cf6', Campaign: '#ec4899', Content: '#f59e0b', Component: '#14b8a6' }[type] || '#6b7280';
  return `<span class="type-ico" style="background:${s}">●</span>`;
}
