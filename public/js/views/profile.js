import { state, navigate } from '../store.js';
import { node, esc, avatar, initials, typeIcon, relTime, fmtDate } from '../util.js';
import { api } from '../api.js';
import { openChat } from '../components/chat.js';

export async function profileView(userId) {
  const p = await api.profile(userId);
  const u = p.user;
  const el = node(`<div class="page" style="max-width:920px"></div>`);

  // A 3-week weekday strip showing which days had activity (drives the streak).
  const set = new Set(p.activeDays);
  const days = [];
  const d = new Date();
  while (days.length < 15) { const dow = d.getDay(); if (dow !== 0 && dow !== 6) days.push(new Date(d)); d.setDate(d.getDate() - 1); }
  days.reverse();
  const strip = days.map((day) => {
    const ds = day.toISOString().slice(0, 10);
    const on = set.has(ds);
    return `<div class="streak-cell ${on ? 'on' : ''}" title="${ds}${on ? ' · active' : ''}">${['S','M','T','W','T','F','S'][day.getDay()]}</div>`;
  }).join('');

  const stat = (n, l, color) => `<div class="card stat"><div class="n" style="color:${color || 'var(--text)'}">${n}</div><div class="l">${l}</div></div>`;

  el.innerHTML = `
    <div class="card" style="padding:22px;margin-bottom:16px;display:flex;gap:18px;align-items:center;flex-wrap:wrap">
      <span class="avatar lg" style="background:${esc(u.color)};width:64px;height:64px;font-size:22px">${esc(initials(u.name))}</span>
      <div style="flex:1;min-width:200px">
        <div class="row" style="gap:10px"><h1 class="h1">${esc(u.name)}</h1>
          <span class="streak-badge" title="Weekday streak (Mon–Fri)">🔥 ${p.streak} day${p.streak === 1 ? '' : 's'}</span></div>
        <div class="muted">${esc(u.title || 'Member')}${p.department ? ` · ${p.department.icon} ${esc(p.department.name)}` : ''}</div>
        ${u.bio ? `<div style="margin-top:8px">${esc(u.bio)}</div>` : ''}
        <div class="muted" style="font-size:12px;margin-top:8px">${esc(u.email)} · joined ${fmtDate(u.joinedAt)}</div>
      </div>
      ${u.id === state.me.id
        ? `<button class="btn" id="toSettings">⚙️ Settings</button>`
        : `<button class="btn btn-primary" id="msgUser">💬 Message</button>`}
    </div>

    <div class="card" style="padding:18px;margin-bottom:16px">
      <div class="between" style="margin-bottom:10px"><h2 class="h2" style="margin:0">Weekday streak</h2><span class="muted" style="font-size:12.5px">Counts Mon–Fri only · weekends don't break it</span></div>
      <div class="streak-strip">${strip}</div>
    </div>

    <div class="stat-grid" style="grid-template-columns:repeat(4,1fr)">
      ${stat(p.stats.assigned, 'Assigned total')}
      ${stat(p.stats.open, 'Open', 'var(--c-inprogress)')}
      ${stat(p.stats.done, 'Completed', 'var(--c-done)')}
      ${stat(p.stats.overdue, 'Overdue', 'var(--p-urgent)')}
    </div>

    ${(p.departmentsHeaded.length || p.projectsHeaded.length) ? `
    <div class="card" style="padding:16px;margin-bottom:16px">
      <h2 class="h2">Leads</h2>
      <div class="row" style="flex-wrap:wrap;gap:8px">
        ${p.departmentsHeaded.map((x) => `<span class="badge">${x.icon} Head of ${esc(x.name)}</span>`).join('')}
        ${p.projectsHeaded.map((x) => `<span class="badge" data-go="/w/${x.workspaceId}/p/${x.id}/board" style="cursor:pointer">⭐ Head of ${esc(x.name)}</span>`).join('')}
      </div>
    </div>` : ''}

    <div class="dash-grid">
      <div class="card">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)"><b>Recent tasks</b></div>
        <div>${p.recent.length ? p.recent.map((i) => `
          <div class="list-row" data-issue="${i.id}">${typeIcon(i.type)}<span class="key">${esc(i.projectKey)}</span><span class="ttl">${esc(i.title)}</span><span class="badge">${esc(i.status)}</span></div>`).join('')
          : `<div class="empty"><div class="em">📭</div><div>No tasks yet</div></div>`}</div>
      </div>
      <div class="card">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)"><b>Activity</b></div>
        <div style="padding:6px 0">${p.activity.length ? p.activity.map((a) => `
          <div class="activity-item"><div style="flex:1"><span class="muted">${esc(actVerb(a))}</span> ${a.issue ? `<span style="color:var(--primary)">${esc(a.issue.key)}</span>` : ''}<div class="at">${relTime(a.createdAt)}</div></div></div>`).join('')
          : `<div class="empty"><div>No activity yet</div></div>`}</div>
      </div>
    </div>`;

  el.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue }));
  el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
  el.querySelector('#toSettings')?.addEventListener('click', () => navigate('/settings'));
  el.querySelector('#msgUser')?.addEventListener('click', () => openChat(u));
  return el;
}

function actVerb(a) {
  if (a.type === 'created') return 'Created';
  if (a.type === 'commented') return 'Commented on';
  if (a.type === 'status') return 'Changed status of';
  if (a.type === 'summary') return 'Completed';
  return 'Updated';
}
