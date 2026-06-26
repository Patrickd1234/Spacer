import { state, navigate } from '../store.js';
import { node, esc, avatar, initials, toast } from '../util.js';
import { api } from '../api.js';

// Global instance-admin panel: overview of every workspace, user and project.
export async function adminView() {
  const el = node(`<div class="page"></div>`);

  async function load() {
    const d = await api.adminOverview();
    const stat = (n, l) => `<div class="card stat"><div class="n">${n}</div><div class="l">${l}</div></div>`;

    el.innerHTML = `
      <div class="between" style="margin-bottom:16px">
        <div><h1 class="h1">🛡️ Admin</h1><div class="muted">Instance-wide control over every workspace, person and project.</div></div>
        <button class="btn btn-sm" id="resetData">Reset demo data</button>
      </div>

      <div class="stat-grid">
        ${stat(d.counts.workspaces, 'Departments')}
        ${stat(d.counts.users, 'Users')}
        ${stat(d.counts.projects, 'Projects')}
        ${stat(d.counts.issues, 'Issues')}
      </div>

      <h2 class="h2" style="margin-top:20px">Departments</h2>
      <div class="people-grid">${d.workspaces.map((w) => `
        <div class="card" style="padding:14px;cursor:pointer" data-go="/w/${w.id}">
          <div class="row" style="gap:10px"><span class="ws-badge" style="background:${esc(w.color)}">${w.icon}</span>
            <div><b>${esc(w.name)}</b><div class="muted" style="font-size:12px">${w.members} members · ${w.projects} projects</div></div></div>
          <div class="muted" style="font-size:12px;margin-top:8px">Head: ${esc(w.head?.name || '—')} · ${w.openJoin ? 'open join' : 'request to join'}</div>
        </div>`).join('')}</div>

      <h2 class="h2" style="margin-top:22px">Users</h2>
      <div class="card">
        <div class="tbl-head" style="grid-template-columns:1.6fr 1.4fr 70px 70px 110px">
          <span>Name</span><span>Department</span><span>Streak</span><span>Tasks</span><span>Admin</span></div>
        ${d.users.map((u) => `
          <div class="tbl-row" style="grid-template-columns:1.6fr 1.4fr 70px 70px 110px" data-go="/u/${u.id}">
            <span class="row" style="gap:8px">${avatar(u)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.name)}${u.admin ? ' <span class="badge" style="background:#111;color:#fff">admin</span>' : ''}</span></span>
            <span class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(deptName(u.department))}</span>
            <span class="muted">🔥 ${u.streak}</span>
            <span class="muted">${u.assigned}</span>
            <span>${u.id === state.me.id ? '<span class="muted" style="font-size:12px">you</span>' : `<button class="btn btn-sm ${u.admin ? '' : 'btn-primary'}" data-admin="${u.id}">${u.admin ? 'Revoke' : 'Make admin'}</button>`}</span>
          </div>`).join('')}
      </div>

      <h2 class="h2" style="margin-top:22px">Projects</h2>
      <div class="card">
        <div class="tbl-head" style="grid-template-columns:1.6fr 1.4fr 80px 80px"><span>Project</span><span>Head</span><span>Members</span><span>Issues</span></div>
        ${d.projects.map((p) => `
          <div class="tbl-row" style="grid-template-columns:1.6fr 1.4fr 80px 80px" data-go="/w/${p.workspaceId}/p/${p.id}/board">
            <span class="row" style="gap:8px"><span class="proj-key">${esc(p.key)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span></span>
            <span class="row" style="gap:6px">${avatar(p.head)}<span class="muted" style="font-size:12px">${esc(p.head?.name || '—')}</span></span>
            <span class="muted">${p.members}</span><span class="muted">${p.issues}</span>
          </div>`).join('')}
      </div>`;

    el.querySelectorAll('[data-go]').forEach((n) => n.onclick = (e) => { if (e.target.closest('[data-admin]')) return; navigate(n.dataset.go); });
    el.querySelectorAll('[data-admin]').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      try { const r = await api.toggleUserAdmin(b.dataset.admin); toast(r.admin ? 'Granted admin' : 'Revoked admin'); load(); }
      catch (err) { toast(err.message); }
    });
    el.querySelector('#resetData').onclick = async () => { if (confirm('Reset ALL demo data to the original sample?')) { await api.reset(); location.reload(); } };
  }

  function deptName(id) { return (state.workspaces.find((w) => w.id === id) || {}).name || '—'; }
  await load();
  return el;
}
