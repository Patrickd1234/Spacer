import { state, navigate, userById, bus } from '../store.js';
import { node, esc, avatar, typeIcon, priority, PRIORITIES, relTime, fmtDate, isOverdue, richText, toast, openMenu } from '../util.js';
import { api } from '../api.js';
import { renderTools } from './taskTools.js';

let currentId = null;
let el = null;
let dirty = false; // whether we changed anything (so we refresh the board on close)

// Called by the router on every render. Opens/closes the drawer to match the URL.
export function syncDrawer() {
  const id = state.route.query.issue || null;
  if (id === currentId) return;
  if (!id) return close();
  openIssue(id);
}

async function openIssue(id) {
  currentId = id;
  if (!el) {
    const overlay = node('<div class="overlay"></div>');
    overlay.onclick = () => navigate(state.route.path);
    document.body.appendChild(overlay);
    el = node('<div class="drawer"></div>');
    document.body.appendChild(el);
    el._overlay = overlay;
  }
  el.innerHTML = '<div class="empty" style="margin:auto">Loading…</div>';
  try {
    const issue = await api.issue(id);
    render(issue);
  } catch (err) {
    el.innerHTML = `<div class="empty" style="margin:auto"><div class="em">😕</div><div class="t">${esc(err.message)}</div></div>`;
  }
}

function close() {
  if (!el) return;
  el._overlay?.remove();
  el.remove();
  el = null;
  currentId = null;
  if (dirty) { dirty = false; bus.refreshContent(); }
}

async function patch(issue, data) {
  Object.assign(issue, data);
  dirty = true;
  try { const updated = await api.updateIssue(issue.id, data); render(updated); }
  catch (err) { toast(err.message); }
}

function statusName(issue, id) { return (issue.project.statuses.find((s) => s.id === id) || {}).name || id; }

function activityText(issue, a) {
  switch (a.type) {
    case 'created': return 'created this issue';
    case 'commented': return 'added a comment';
    case 'summary': return 'completed this task ✅';
    case 'status': return `changed status <b>${esc(statusName(issue, a.from))}</b> → <b>${esc(statusName(issue, a.to))}</b>`;
    case 'updated':
      if (a.field === 'assigneeId') return a.to ? `assigned this to <b>${esc(userById(a.to)?.name || 'someone')}</b>` : 'removed the assignee';
      if (a.field === 'priority') return `set priority to <b>${esc(priority(a.to).label)}</b>`;
      if (a.field === 'type') return `changed type to <b>${esc(a.to)}</b>`;
      if (a.field === 'sprintId') return a.to ? 'moved this to a sprint' : 'removed this from its sprint';
      return `updated ${esc(a.field)}`;
    default: return a.type;
  }
}

function render(issue) {
  if (currentId !== issue.id) return; // stale response
  const p = issue.project;
  const overdue = isOverdue(issue.dueDate) && statusCat(p, issue.status) !== 'done';

  el.innerHTML = `
    <div class="drawer-head">
      ${typeIcon(issue.type)}
      <span class="key" style="font-family:var(--mono);color:var(--text-3);font-size:13px">${esc(issue.key)}</span>
      ${issue.parent ? `<span class="muted" style="font-size:12px">in <a data-issue="${issue.parent.id}" style="color:var(--primary)">${esc(issue.parent.key)}</a></span>` : ''}
      <div style="flex:1"></div>
      <button class="icon-btn" id="dMore">⋯</button>
      <button class="icon-btn" id="dClose">✕</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-main">
        <input class="editable-title" id="dTitle" value="${esc(issue.title)}" />
        ${overdue ? `<div class="badge" style="background:#fee2e2;color:#b91c1c;margin-bottom:10px">⚠ Overdue · was due ${fmtDate(issue.dueDate)}</div>` : ''}
        ${issue.summary && statusCat(p, issue.status) === 'done' ? `<div class="summary-card">✅ <b>Completion summary</b><div style="margin-top:5px">${esc(issue.summary)}</div></div>` : ''}
        <div class="section-label">Description</div>
        <div class="desc-box ${issue.description ? '' : 'empty'}" id="dDesc">${issue.description ? richText(issue.description) : 'Add a description…'}</div>

        <div class="section-label">📎 Attachments ${issue.files?.length ? `<span class="muted">(${issue.files.length})</span>` : ''}</div>
        <div id="dAttach">
          ${(issue.files || []).map(attachRow).join('')}
          <label class="col-add" style="cursor:pointer;display:inline-flex">＋ Attach a file<input type="file" id="dAttachInput" hidden multiple></label>
          <span class="muted" style="font-size:11px;margin-left:8px">stored in the project Files tab</span>
        </div>

        <div class="section-label">Subtasks ${issue.subtasks.length ? `<span class="muted">(${issue.subtasks.filter((s) => statusCat(p, s.status) === 'done').length}/${issue.subtasks.length})</span>` : ''}</div>
        <div id="dSubtasks">
          ${issue.subtasks.map((s) => `
            <div class="subtask-row" data-issue="${s.id}">
              <input type="checkbox" ${statusCat(p, s.status) === 'done' ? 'checked' : ''} disabled>
              ${typeIcon(s.type)}<span class="muted" style="font-family:var(--mono);font-size:11px">${esc(s.key)}</span>
              <span style="flex:1">${esc(s.title)}</span>${avatar(s.assignee)}
            </div>`).join('') || '<div class="muted" style="font-size:13px">No subtasks</div>'}
          <button class="col-add" id="dAddSub" style="margin-top:4px">＋ Add subtask</button>
        </div>

        <div class="section-label">🧰 Tools <span class="muted" style="font-weight:400">· for your department</span></div>
        <div id="dTools"></div>

        <div class="section-label">Activity</div>
        <div class="row" style="margin-bottom:12px;align-items:flex-start">
          ${avatar(state.me, 'md')}
          <div style="flex:1">
            <textarea class="input" id="dComment" placeholder="Leave a comment… use @Name to mention"></textarea>
            <div style="margin-top:6px"><button class="btn btn-primary btn-sm" id="dCommentBtn">Comment</button></div>
          </div>
        </div>
        <div id="dComments">
          ${issue.comments.map((c) => `
            <div class="comment">
              ${avatar(c.author, 'md')}
              <div class="body"><div class="between"><span class="who">${esc(c.author?.name || 'Unknown')}</span><span class="when">${relTime(c.createdAt)}</span></div>
              <div style="margin-top:3px">${richText(c.body)}</div></div>
            </div>`).join('')}
        </div>
        <details style="margin-top:8px"><summary class="muted" style="cursor:pointer;font-size:12.5px">History (${issue.activity.length})</summary>
          <div style="margin-top:8px">
            ${issue.activity.map((a) => `<div class="act-row">${avatar(a.actor)}<div><b>${esc(a.actor?.name || 'System')}</b> ${activityText(issue, a)} <span class="muted">· ${relTime(a.createdAt)}</span></div></div>`).join('')}
          </div>
        </details>
      </div>

      <div class="drawer-side">
        <div class="side-field"><label>Status ${!issue.iAmLead ? '<span class="muted" title="Only the project head or vice head can mark a task Done" style="font-weight:400">· lead sets Done</span>' : ''}</label>
          <select class="input" id="dStatus">${p.statuses.map((s) => `<option value="${esc(s.id)}" ${s.id === issue.status ? 'selected' : ''} ${s.category === 'done' && !issue.iAmLead ? 'disabled' : ''}>${esc(s.name)}${s.category === 'done' && !issue.iAmLead ? ' 🔒' : ''}</option>`).join('')}</select></div>
        <div class="side-field"><label>Assignee</label><button class="btn btn-sm" id="dAssignee" style="width:100%;justify-content:flex-start">${assigneeBtn(issue.assignee)}</button></div>
        ${sideSelect('Priority', 'dPriority', PRIORITIES.map((x) => ({ v: x.id, t: `${x.icon} ${x.label}` })), issue.priority)}
        ${sideSelect('Type', 'dType', p.issueTypes.map((t) => ({ v: t, t })), issue.type)}
        <div class="side-field"><label>Labels</label><div id="dLabels" class="row" style="flex-wrap:wrap">${labelChips(issue)}<button class="btn btn-sm btn-ghost" id="dAddLabel">＋</button></div></div>
        <div class="side-field"><label>Story points</label><input class="input" id="dPoints" type="number" min="0" value="${issue.storyPoints ?? ''}" placeholder="—"></div>
        <div class="side-field"><label>Due date</label><input class="input" id="dDue" type="date" value="${issue.dueDate ? issue.dueDate.slice(0, 10) : ''}"></div>
        <div class="side-field"><label>Reporter</label><div class="row">${avatar(issue.reporter)}<span style="font-size:13px">${esc(issue.reporter?.name || '—')}</span></div></div>
      </div>
    </div>`;

  // ---- wire up --------------------------------------------------------
  el.querySelector('#dClose').onclick = () => navigate(state.route.path);
  el.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue }));
  renderTools(el.querySelector('#dTools'), issue, { patch: (data) => patch(issue, data) });

  // Attachments — upload to this task (also appears in the project Files tab).
  const attachInput = el.querySelector('#dAttachInput');
  attachInput.onchange = async () => {
    for (const file of attachInput.files) {
      if (file.size > 3 * 1024 * 1024) { toast(`${file.name} is too large (max 3 MB)`); continue; }
      try { const dataBase64 = await fileToBase64(file); await api.uploadFile(issue.project.id, { name: file.name, type: file.type, dataBase64, issueId: issue.id }); toast(`Attached ${file.name}`); }
      catch (err) { toast(err.message); }
    }
    dirty = true;
    try { render(await api.issue(issue.id)); } catch {}
  };
  el.querySelectorAll('[data-delfile]').forEach((b) => b.onclick = async () => {
    if (!confirm('Delete this attachment?')) return;
    try { await api.deleteFile(b.dataset.delfile); dirty = true; render(await api.issue(issue.id)); } catch (err) { toast(err.message); }
  });

  const title = el.querySelector('#dTitle');
  title.onblur = () => { const v = title.value.trim(); if (v && v !== issue.title) patch(issue, { title: v }); };
  title.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); } };

  // Description: click to edit.
  const desc = el.querySelector('#dDesc');
  desc.onclick = () => {
    const ta = node(`<textarea class="input" style="min-height:120px"></textarea>`);
    ta.value = issue.description || '';
    desc.replaceWith(ta); ta.focus();
    const save = () => { const v = ta.value.trim(); patch(issue, { description: v }); };
    ta.onblur = save;
    ta.onkeydown = (e) => { if (e.key === 'Escape') render(issue); };
  };

  el.querySelector('#dStatus').onchange = (e) => patch(issue, { status: e.target.value });
  el.querySelector('#dPriority').onchange = (e) => patch(issue, { priority: e.target.value });
  el.querySelector('#dType').onchange = (e) => patch(issue, { type: e.target.value });
  el.querySelector('#dPoints').onchange = (e) => patch(issue, { storyPoints: e.target.value ? Number(e.target.value) : null });
  el.querySelector('#dDue').onchange = (e) => patch(issue, { dueDate: e.target.value || null });

  el.querySelector('#dAssignee').onclick = (e) => openMenu(e.currentTarget, [
    { icon: '∅', label: 'Unassigned', onClick: () => patch(issue, { assigneeId: null }) },
    ...state.users.map((u) => ({ icon: '👤', label: u.name, onClick: () => patch(issue, { assigneeId: u.id }) })),
  ]);

  el.querySelector('#dAddLabel').onclick = (e) => openMenu(e.currentTarget, state.labels.map((l) => ({
    icon: (issue.labels || []).includes(l.id) ? '✅' : '○', label: l.name,
    onClick: () => { const set = new Set(issue.labels || []); set.has(l.id) ? set.delete(l.id) : set.add(l.id); patch(issue, { labels: [...set] }); },
  })));
  el.querySelectorAll('[data-rmlabel]').forEach((n) => n.onclick = () => { const set = new Set(issue.labels); set.delete(n.dataset.rmlabel); patch(issue, { labels: [...set] }); });

  const commentBtn = el.querySelector('#dCommentBtn');
  commentBtn.onclick = async () => {
    const ta = el.querySelector('#dComment');
    const body = ta.value.trim();
    if (!body) return;
    commentBtn.disabled = true;
    try { await api.comment(issue.id, body); const fresh = await api.issue(issue.id); dirty = true; render(fresh); }
    catch (err) { toast(err.message); commentBtn.disabled = false; }
  };

  el.querySelector('#dAddSub').onclick = () => import('./createIssue.js').then(({ openCreateIssue }) =>
    openCreateIssue({ projectId: p.id })); // parent linkage left simple in this demo

  el.querySelector('#dMore').onclick = (e) => openMenu(e.currentTarget, [
    { icon: '🔗', label: 'Copy issue key', onClick: () => { navigator.clipboard?.writeText(issue.key); toast('Copied ' + issue.key); } },
    { sep: true },
    { icon: '🗑', label: 'Delete issue', danger: true, onClick: async () => { if (confirm(`Delete ${issue.key}? This cannot be undone.`)) { await api.deleteIssue(issue.id); dirty = true; navigate(state.route.path); } } },
  ]);
}

// ---- small render helpers -------------------------------------------------
function statusCat(p, id) { return (p.statuses.find((s) => s.id === id) || {}).category || 'todo'; }
function sideSelect(label, id, opts, value) {
  return `<div class="side-field"><label>${esc(label)}</label>
    <select class="input" id="${id}">${opts.map((o) => `<option value="${esc(o.v)}" ${o.v === value ? 'selected' : ''}>${esc(o.t)}</option>`).join('')}</select></div>`;
}
function assigneeBtn(u) { return u ? `${avatar(u)} <span style="margin-left:4px">${esc(u.name)}</span>` : `<span class="muted">Unassigned</span>`; }
function attachRow(f) {
  return `<div class="attach-row">
    <span style="font-size:18px">${fileIcon(f.type, f.name)}</span>
    <a href="/api/files/${f.id}/download" target="_blank" style="flex:1;min-width:0;font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</a>
    <span class="muted" style="font-size:11px;white-space:nowrap">${fmtSize(f.size)}</span>
    <a class="icon-btn" href="/api/files/${f.id}/download" target="_blank" title="Download" style="width:26px;height:26px">⬇</a>
    <button class="icon-btn" data-delfile="${f.id}" title="Delete" style="width:26px;height:26px">🗑</button>
  </div>`;
}
const fileToBase64 = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
const fmtSize = (b) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`;
function fileIcon(type = '', name = '') {
  const t = (type + name).toLowerCase();
  if (/image|\.(png|jpe?g|gif|svg|webp)$/.test(t)) return '🖼️';
  if (t.includes('pdf')) return '📕';
  if (/\.(zip|rar|7z)$/.test(t)) return '🗜️';
  if (/\.(docx?|odt)$/.test(t)) return '📄';
  if (/\.(xlsx?|csv)$/.test(t)) return '📊';
  if (/text|\.(txt|md|js|ts|php|py|html|css|json)$/.test(t)) return '📝';
  return '📎';
}
function labelChips(issue) {
  return (issue.labelObjs || []).map((l) => `<span class="label-chip" data-rmlabel="${l.id}" style="background:${l.color}22;color:${l.color};cursor:pointer" title="Click to remove">${esc(l.name)} ✕</span>`).join('');
}
