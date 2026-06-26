import { state, navigate, wsById, bus } from '../store.js';
import { node, esc, avatar, initials, toast } from '../util.js';
import { api } from '../api.js';

// ── EmailJS helpers ───────────────────────────────────────────────────────────
function ejsConfig() {
  return {
    pubkey: localStorage.getItem('nx_ejs_pubkey') || '',
    svcId:  localStorage.getItem('nx_ejs_svc')    || '',
    tmplId: localStorage.getItem('nx_ejs_tmpl')   || '',
  };
}
function ejsConfigured() { const c = ejsConfig(); return !!(c.pubkey && c.svcId && c.tmplId); }

// ── 3-step invite modal ───────────────────────────────────────────────────────
// Headship isn't invitable — it's transferred from the members list so the old
// head is properly stepped down. Invites cover colleague and vice head.
const INVITE_ROLES = [
  { id: 'member', label: 'Colleague',  desc: 'Create & manage tasks' },
  { id: 'vice',   label: 'Vice Head',  desc: 'Lead features, approve work' },
];

// Job title / department role — what the person *is* (distinct from the
// permission role above). Set at invite time so they arrive already labelled.
// 'Member' is the neutral default and matches a fresh account's title.
const JOB_TITLES = ['Member', 'Engineer', 'QA Engineer', 'Designer', 'Product Manager', 'Data / BI Analyst', 'Security Engineer', 'Marketing'];

export function openInviteModal(pId, projectName, onDone) {
  let step = 1;
  let data = { email: '', name: '', role: 'member', title: 'Member' };

  const root = node(`
    <div class="modal">
      <div class="modal-card" style="width:480px;max-width:100%">
        <div class="modal-head" id="inv-title">Invite member — Step 1 of 3</div>
        <div class="modal-body" id="inv-body"></div>
        <div class="modal-foot" id="inv-foot"></div>
      </div>
    </div>`);

  const title = root.querySelector('#inv-title');
  const body  = root.querySelector('#inv-body');
  const foot  = root.querySelector('#inv-foot');

  const close = () => root.remove();
  root.onclick = (e) => { if (e.target === root) close(); };
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
  });

  function stepBar() {
    const labels = ['Enter details', 'Choose role', 'Send invite'];
    return `<div style="display:flex;margin-bottom:16px;border-radius:6px;overflow:hidden;border:1px solid var(--border)">
      ${labels.map((l, i) => {
        const n = i + 1;
        const bg    = n < step ? 'var(--primary-soft)' : n === step ? 'var(--primary)' : 'var(--bg-2)';
        const color = n < step ? 'var(--primary)'      : n === step ? '#fff'           : 'var(--text-2)';
        return `<div style="flex:1;padding:8px;text-align:center;font-size:11px;font-weight:500;background:${bg};color:${color};border-right:1px solid var(--border)">
          <div style="font-size:15px;font-weight:700;font-family:monospace">${n < step ? '✓' : n}</div>${l}</div>`;
      }).join('')}
    </div>`;
  }

  function render() {
    title.textContent = `Invite member — Step ${step} of 3`;

    if (step === 1) {
      body.innerHTML = `${stepBar()}
        <label class="form-label">Email address *</label>
        <input class="input" id="inv-email" type="email" placeholder="colleague@company.com" value="${esc(data.email)}" style="margin-bottom:10px">
        <label class="form-label">Full name</label>
        <input class="input" id="inv-name" placeholder="Jane Smith" value="${esc(data.name)}" style="margin-bottom:10px">
        <label class="form-label">Role / title</label>
        <select class="input" id="inv-job">
          ${JOB_TITLES.map((t) => `<option value="${esc(t)}" ${data.title === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
        <div class="muted" style="font-size:12px;margin-top:5px">Their job title — they arrive already labelled. This is separate from the permission role on the next step.</div>`;
      setTimeout(() => body.querySelector('#inv-email')?.focus(), 30);
    } else if (step === 2) {
      body.innerHTML = `${stepBar()}
        <label class="form-label">Select role</label>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${INVITE_ROLES.map((r) => `
            <div data-role="${r.id}" style="padding:12px;border:2px solid ${data.role === r.id ? 'var(--primary)' : 'var(--border)'};border-radius:8px;cursor:pointer;background:${data.role === r.id ? 'var(--primary-soft)' : ''}">
              <div style="font-size:13px;font-weight:600">${r.label}</div>
              <div style="font-size:12px;color:var(--text-2)">${r.desc}</div>
            </div>`).join('')}
        </div>`;
      body.querySelectorAll('[data-role]').forEach((el) => {
        el.onclick = () => { data.role = el.dataset.role; render(); };
      });
    } else {
      const cfg = ejsConfigured();
      body.innerHTML = `${stepBar()}
        <div style="background:var(--bg-2);border:1px solid var(--border);border-radius:8px;padding:16px;margin-bottom:12px">
          <div style="font-size:13px;font-weight:600;margin-bottom:10px">📧 Invitation summary</div>
          <div style="font-size:12.5px;color:var(--text-2);display:flex;flex-direction:column;gap:6px">
            <div><span style="color:var(--text-3);display:inline-block;width:72px">To:</span><b style="color:var(--text)">${esc(data.email)}</b></div>
            <div><span style="color:var(--text-3);display:inline-block;width:72px">Name:</span>${esc(data.name || '—')}</div>
            <div><span style="color:var(--text-3);display:inline-block;width:72px">Title:</span>${esc(data.title)}</div>
            <div><span style="color:var(--text-3);display:inline-block;width:72px">Role:</span>${INVITE_ROLES.find((r) => r.id === data.role)?.label || data.role}</div>
            <div><span style="color:var(--text-3);display:inline-block;width:72px">Project:</span>${esc(projectName)}</div>
          </div>
        </div>
        ${!cfg
          ? `<div style="background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.3);border-radius:6px;padding:12px;font-size:12.5px;color:#b45309">⚠ EmailJS not configured — invite will be recorded but no email will be sent. Add keys in <b>Settings → Email invites</b>.</div>`
          : `<div style="font-size:12.5px;color:var(--text-2)">✅ A real invitation email will be sent immediately via EmailJS.</div>`}
        <div id="inv-spinner" style="display:none;align-items:center;gap:8px;font-size:12.5px;color:var(--text-2);margin-top:10px">
          <div style="width:14px;height:14px;border:2px solid var(--border);border-top-color:var(--primary);border-radius:50%;animation:nx-spin .8s linear infinite"></div>Sending…
        </div>`;
    }

    foot.innerHTML = `
      ${step > 1
        ? `<button class="btn btn-ghost" id="inv-back">← Back</button>`
        : `<button class="btn btn-ghost" id="inv-cancel">Cancel</button>`}
      <button class="btn btn-primary" id="inv-next">${step === 3 ? 'Send invite →' : 'Next →'}</button>`;

    foot.querySelector('#inv-back')?.addEventListener('click', () => { step--; render(); });
    foot.querySelector('#inv-cancel')?.addEventListener('click', close);
    foot.querySelector('#inv-next').addEventListener('click', advance);
  }

  async function advance() {
    if (step === 1) {
      const email = body.querySelector('#inv-email').value.trim();
      const name  = body.querySelector('#inv-name').value.trim();
      const job   = body.querySelector('#inv-job')?.value || 'Member';
      if (!email || !email.includes('@')) { toast('Enter a valid email address'); return; }
      data = { ...data, email, name: name || email.split('@')[0], title: job };
      step = 2; render();
    } else if (step === 2) {
      step = 3; render();
    } else {
      const btn     = foot.querySelector('#inv-next');
      const spinner = body.querySelector('#inv-spinner');
      btn.disabled = true;
      if (spinner) spinner.style.display = 'flex';
      try {
        const r = await api.invite(pId, data.email, data.role, data.name, data.title);
        const cfg = ejsConfig();
        if (cfg.pubkey && cfg.svcId && cfg.tmplId) {
          try {
            await window.emailjs.send(cfg.svcId, cfg.tmplId, {
              to_email:     data.email,
              to_name:      data.name,
              project_name: projectName,
              role:         INVITE_ROLES.find((ro) => ro.id === data.role)?.label || data.role,
              title:        data.title,
              invite_link:  window.location.href,
              from_name:    state.me?.name || 'Nexus',
            });
            toast(`Invite emailed to ${data.email} ✓`);
          } catch (err) {
            console.error('EmailJS error:', err);
            toast(r.added ? `${r.user?.name || data.email} added (email failed)` : `Invite recorded — email could not be sent`);
          }
        } else {
          toast(r.added ? `${r.user?.name || data.email} added to project` : `Invite recorded for ${data.email}`);
        }
        close();
        onDone?.();
      } catch (err) {
        toast(err.message);
        btn.disabled = false;
        if (spinner) spinner.style.display = 'none';
      }
    }
  }

  if (!document.querySelector('#nx-spin-style')) {
    const s = document.createElement('style');
    s.id = 'nx-spin-style';
    s.textContent = '@keyframes nx-spin { to { transform: rotate(360deg); } }';
    document.head.appendChild(s);
  }

  render();
  document.body.appendChild(root);
}

// ── Person cards ──────────────────────────────────────────────────────────────
const roleChip = (name) => name
  ? `<span class="badge dept-role-badge">${esc(name)}</span>`
  : '<span class="muted" style="font-size:11.5px">No role yet</span>';

// ── Department people view ────────────────────────────────────────────────────
// Shows each member's department role. The head/admin designs the roles and
// assigns one to each person.
export async function departmentPeopleView(wsId) {
  const el = node(`<div class="page"></div>`);

  async function load() {
    const data = await api.departmentPeople(wsId);
    const canManage = data.department.canManage;
    const roles = data.roles || [];

    function memberRow(u) {
      const control = canManage ? `
        <select class="input" data-assign="${u.id}" style="width:142px;padding:5px 8px;font-size:12.5px">
          <option value="">No role</option>
          ${roles.map((r) => `<option value="${r.id}" ${u.deptRoleId === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
        </select>` : '';
      return `<div class="card person-card">
        <span class="avatar lg" style="background:${esc(u.color)};width:46px;height:46px;font-size:16px;cursor:pointer" data-go="/u/${u.id}">${esc(initials(u.name))}</span>
        <div style="flex:1;min-width:0;cursor:pointer" data-go="/u/${u.id}">
          <div class="row" style="gap:6px"><b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.name)}</b>${u.isHead ? '<span class="badge" style="background:var(--primary-soft);color:var(--primary)">Head</span>' : ''}</div>
          <div class="row" style="gap:6px;font-size:12.5px;flex-wrap:wrap"><span class="muted">${esc(u.title || 'Member')}</span> ${roleChip(u.deptRole)}</div>
        </div>
        <span class="streak-badge sm" title="Weekday streak">🔥 ${u.streak ?? 0}</span>
        ${control}</div>`;
    }

    el.innerHTML = `
      <div class="between" style="margin-bottom:16px">
        <h1 class="h1">${data.department.icon} ${esc(data.department.name)} — People</h1>
        <span class="muted">${data.people.length} member${data.people.length === 1 ? '' : 's'}</span>
      </div>

      ${canManage ? `
      <div class="card" style="padding:16px;margin-bottom:18px">
        <h2 class="h2" style="margin-bottom:4px">Department roles</h2>
        <div class="muted" style="font-size:12.5px;margin-bottom:12px">Design the roles people can be given in this department, then assign one to each member below.</div>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${roles.length ? roles.map((r) => `<span class="badge dept-role-badge">${esc(r.name)}
            <button class="role-del" data-delrole="${r.id}" title="Delete role">✕</button></span>`).join('')
            : '<span class="muted" style="font-size:12.5px">No roles yet — add one below.</span>'}
        </div>
        <div class="row" style="gap:8px"><input class="input" id="newRole" placeholder="e.g. Frontend" style="flex:1;max-width:220px">
          <button class="btn btn-primary btn-sm" id="addRole">＋ Add role</button></div>
      </div>` : ''}

      <div class="people-grid" style="grid-template-columns:repeat(auto-fill,minmax(360px,1fr))">${data.people.map(memberRow).join('')}</div>`;

    el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
    el.querySelector('#addRole')?.addEventListener('click', async () => {
      const input = el.querySelector('#newRole'); const name = input.value.trim();
      if (!name) return;
      try { await api.createDeptRole(wsId, name); toast(`Added role “${name}”`); load(); } catch (err) { toast(err.message); }
    });
    el.querySelector('#newRole')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.querySelector('#addRole').click(); });
    el.querySelectorAll('[data-delrole]').forEach((b) => b.onclick = async () => {
      if (!confirm('Delete this role? Anyone assigned to it will become unassigned.')) return;
      try { await api.deleteDeptRole(wsId, b.dataset.delrole); load(); } catch (err) { toast(err.message); }
    });
    el.querySelectorAll('[data-assign]').forEach((s) => s.onchange = async () => {
      try { await api.assignDeptRole(wsId, s.dataset.assign, s.value || null); toast('Role updated'); load(); }
      catch (err) { toast(err.message); load(); }
    });
  }

  await load();
  return el;
}

const ROLE_BADGE = {
  head: '<span class="badge" style="background:var(--primary-soft);color:var(--primary)">Head</span>',
  vice: '<span class="badge" style="background:#fef3c7;color:#b45309">Vice head</span>',
  member: '<span class="badge">Colleague</span>',
};

// ── Project people view ───────────────────────────────────────────────────────
// Head assigns roles; head + vice head ("leads") can invite/remove.
export async function projectPeopleView(pId) {
  const el = node(`<div class="page"></div>`);
  let projectName = pId;

  // fetch project name for the invite modal (non-blocking)
  api.project(pId).then((p) => { projectName = p.name || pId; }).catch(() => {});

  function memberCard(m, head, lead) {
    let controls = '';
    if (head) {
      controls = `<select class="input" data-role="${m.id}" style="width:124px;padding:5px 8px;font-size:12.5px">
        <option value="head" ${m.role === 'head' ? 'selected' : ''}>Head</option>
        <option value="vice" ${m.role === 'vice' ? 'selected' : ''}>Vice head</option>
        <option value="member" ${m.role === 'member' ? 'selected' : ''}>Colleague</option>
      </select>${m.role !== 'head' ? `<button class="icon-btn" data-remove="${m.id}" title="Remove from project">✕</button>` : ''}`;
    } else if (lead && m.role === 'member') {
      controls = `<button class="icon-btn" data-remove="${m.id}" title="Remove from project">✕</button>`;
    }
    return `<div class="card person-card">
      <span class="avatar lg" style="background:${esc(m.color)};width:46px;height:46px;font-size:16px;cursor:pointer" data-go="/u/${m.id}">${esc(initials(m.name))}</span>
      <div style="flex:1;min-width:0;cursor:pointer" data-go="/u/${m.id}">
        <div class="row" style="gap:6px"><b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.name)}</b>${ROLE_BADGE[m.role] || ''}</div>
        <div class="muted" style="font-size:12.5px">${esc(m.title || 'Member')}</div></div>
      <span class="streak-badge sm" title="Weekday streak">🔥 ${m.streak ?? 0}</span>
      ${controls}</div>`;
  }

  async function load() {
    const data = await api.members(pId);
    const head = data.iAmHead, lead = data.iAmLead;
    const iAmMember = data.members.some((m) => m.id === state.me.id);

    el.innerHTML = `
      <div class="between" style="margin-bottom:6px"><h1 class="h1">Project people</h1>
        ${!iAmMember && !lead ? `<button class="btn btn-primary" id="reqJoin">Request to join</button>` : ''}</div>
      <div class="muted" style="margin-bottom:16px">${head ? 'As head, you decide everyone\'s role.' : lead ? 'As vice head, you can invite and manage colleagues.' : 'Roles are set by the project head.'}</div>

      ${lead ? `
      <div class="card" style="padding:16px;margin-bottom:16px">
        <div class="between" style="margin-bottom:${data.invites.length ? '12px' : '0'}">
          <div>
            <h2 class="h2" style="margin-bottom:2px">Invite someone</h2>
            <div class="muted" style="font-size:12px">Choose their role and optionally send a real email.</div>
          </div>
          <button class="btn btn-primary" id="invBtn">+ Invite member</button>
        </div>
        ${data.invites.length ? `<div style="margin-top:4px"><b style="font-size:12.5px">Pending invites</b>${data.invites.map((i) => `<div class="list-row"><span class="ttl">✉️ ${esc(i.email)}</span><span class="muted" style="font-size:12px">${INVITE_ROLES.find((r) => r.id === i.role)?.label || 'Colleague'} · awaiting signup</span></div>`).join('')}</div>` : ''}
      </div>` : ''}

      ${lead && data.requests.length ? `
      <div class="card" style="padding:16px;margin-bottom:16px">
        <h2 class="h2">Requests to join (${data.requests.length})</h2>
        ${data.requests.map((r) => `<div class="list-row"><span class="ttl">${avatar(r.user)} ${esc(r.user.name)} wants to join</span>
          <span class="row" style="gap:6px"><button class="btn btn-sm btn-primary" data-approve="${r.id}">Approve</button><button class="btn btn-sm" data-decline="${r.id}">Decline</button></span></div>`).join('')}
      </div>` : ''}

      <h2 class="h2">Members (${data.members.length})</h2>
      <div class="people-grid" style="grid-template-columns:repeat(auto-fill,minmax(380px,1fr))">${data.members.map((m) => memberCard(m, head, lead)).join('')}</div>`;

    el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
    el.querySelector('#invBtn')?.addEventListener('click', () => openInviteModal(pId, projectName, load));
    el.querySelector('#reqJoin')?.addEventListener('click', async () => { await api.requestJoinProject(pId); toast('Request sent to the project head'); });
    el.querySelectorAll('[data-approve]').forEach((b) => b.onclick = async () => { await api.decideRequest(b.dataset.approve, 'approve'); toast('Approved'); load(); bus.refreshUnread?.(); });
    el.querySelectorAll('[data-decline]').forEach((b) => b.onclick = async () => { await api.decideRequest(b.dataset.decline, 'decline'); toast('Declined'); load(); });
    el.querySelectorAll('[data-remove]').forEach((b) => b.onclick = async () => { if (confirm('Remove this member from the project?')) { try { await api.removeMember(pId, b.dataset.remove); load(); } catch (err) { toast(err.message); } } });
    el.querySelectorAll('[data-role]').forEach((s) => s.onchange = async () => {
      const role = s.value;
      if (role === 'head' && !confirm('Make this person the project head? You will step down to vice head.')) { load(); return; }
      try { await api.setMemberRole(pId, s.dataset.role, role); toast('Role updated'); load(); }
      catch (err) { toast(err.message); load(); }
    });
  }
  await load();
  return el;
}

// ── Departments view ──────────────────────────────────────────────────────────
export async function departmentsView() {
  const [depts, requests] = await Promise.all([api.departments(), api.joinRequests().catch(() => [])]);
  const el = node(`<div class="page"></div>`);
  el.innerHTML = `
    <h1 class="h1" style="margin-bottom:6px">Departments</h1>
    <div class="muted" style="margin-bottom:18px">Join an open department instantly, or request access to a restricted one.</div>

    ${requests.length ? `<div class="card" style="padding:16px;margin-bottom:18px">
      <h2 class="h2">Requests awaiting your approval (${requests.length})</h2>
      ${requests.map((r) => `<div class="list-row"><span class="ttl">${avatar(r.user)} ${esc(r.user.name)} → ${esc(r.target)}</span>
        <span class="row" style="gap:6px"><button class="btn btn-sm btn-primary" data-approve="${r.id}">Approve</button><button class="btn btn-sm" data-decline="${r.id}">Decline</button></span></div>`).join('')}
    </div>` : ''}

    <div class="proj-cards">${depts.map((d) => `
      <div class="card proj-card" style="cursor:default">
        <div class="row" style="gap:10px"><span class="ws-badge" style="background:${esc(d.color)}">${d.icon}</span>
          <div><div style="font-weight:700">${esc(d.name)}</div><div class="muted" style="font-size:12px">${d.memberCount} members · head ${esc(d.head?.name || '—')}</div></div></div>
        <div class="muted" style="font-size:13px;margin:10px 0;min-height:34px">${esc(d.description || '')}</div>
        ${d.isMember
          ? `<button class="btn btn-sm" data-open="${d.id}" style="width:100%;justify-content:center">Open department</button>`
          : d.requested
            ? `<button class="btn btn-sm" disabled style="width:100%;justify-content:center">Request pending…</button>`
            : `<button class="btn btn-sm ${d.openJoin ? 'btn-primary' : ''}" data-join="${d.id}" style="width:100%;justify-content:center">${d.openJoin ? 'Join department' : 'Request to join'}</button>`}
      </div>`).join('')}</div>`;

  el.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => navigate(`/w/${b.dataset.open}`));
  el.querySelectorAll('[data-join]').forEach((b) => b.onclick = async () => {
    const r = await api.joinDepartment(b.dataset.join);
    if (r.joined) { const boot = await api.bootstrap(); state.workspaces = boot.workspaces; state.departments = boot.departments; toast('Joined!'); navigate(`/w/${b.dataset.join}`); bus.render(); }
    else { toast('Request sent to the department head'); const boot = await api.bootstrap(); state.departments = boot.departments; bus.refreshContent(); }
  });
  el.querySelectorAll('[data-approve]').forEach((b) => b.onclick = async () => { await api.decideRequest(b.dataset.approve, 'approve'); toast('Approved'); bus.refreshContent(); });
  el.querySelectorAll('[data-decline]').forEach((b) => b.onclick = async () => { await api.decideRequest(b.dataset.decline, 'decline'); toast('Declined'); bus.refreshContent(); });
  return el;
}
