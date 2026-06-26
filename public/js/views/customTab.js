import { state, navigate, bus } from '../store.js';
import { node, esc, avatar, typeIcon, priority, relTime, fmtDate, isOverdue, toast, openMenu } from '../util.js';
import { api } from '../api.js';

// A custom project section ("+ Add section") — a dashboard you fill with widgets.
// "Create" widgets let you make artifacts (docs, tables, files) right in the section;
// they reuse the Docs/Files systems so they're shareable with the team.
const CREATE = [
  { type: 'doc', icon: '📄', label: 'Doc / README', desc: 'Write a document' },
  { type: 'table', icon: '🧮', label: 'Table', desc: 'Editable grid · export CSV' },
  { type: 'file', icon: '📎', label: 'Files', desc: 'Upload & share files' },
  { type: 'note', icon: '📝', label: 'Note', desc: 'Quick free text' },
];
const DATA = [
  { type: 'my-tasks', icon: '⭐', label: 'My tasks', desc: 'Assigned to me' },
  { type: 'all-tasks', icon: '☑️', label: 'Tasks table', desc: 'Every task' },
  { type: 'due-soon', icon: '📅', label: 'Due soon', desc: 'Next 7 days' },
  { type: 'status', icon: '📊', label: 'Status overview', desc: 'Counts by status' },
  { type: 'team', icon: '👥', label: 'Team', desc: 'Members & roles' },
  { type: 'activity', icon: '🕓', label: 'Recent activity', desc: 'Latest changes' },
  { type: 'notifications', icon: '🔔', label: 'My notifications', desc: 'For this project' },
];
const META = Object.fromEntries([...CREATE, ...DATA].map((w) => [w.type, w]));
const FULL_WIDTH = new Set(['doc', 'table']);

export async function customTabView(projectId, tabId) {
  const [project, allIssues, mem, activity, notifs] = await Promise.all([
    api.project(projectId), api.issues(projectId), api.members(projectId),
    api.projectActivity(projectId).catch(() => []), api.notifications().catch(() => []),
  ]);
  let [files, docs] = await Promise.all([api.files(projectId).catch(() => []), api.docs(projectId).catch(() => [])]);

  const tab = (project.customTabs || []).find((t) => t.id === tabId);
  const el = node(`<div class="page"></div>`);
  if (!tab) { el.innerHTML = `<div class="empty"><div class="em">🔒</div><div class="t">Section not found</div><div>It may be private to someone else, or was deleted.</div></div>`; return el; }

  const canEdit = project.iAmLead || tab.createdBy === state.me.id;
  const issues = allIssues.filter((i) => !i.parentId);
  const cat = (id) => (project.statuses.find((s) => s.id === id) || {}).category || 'todo';
  const statusName = (id) => (project.statuses.find((s) => s.id === id) || {}).name || id;
  const widgets = tab.widgets || (tab.widgets = []);
  let saveTimer;
  const save = async () => { try { await api.updateTab(projectId, tabId, { widgets }); } catch (err) { toast(err.message); } };
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); };

  function render() {
    el.innerHTML = `
      <div class="between" style="margin-bottom:14px">
        <div class="row" style="gap:10px"><span style="font-size:22px">${tab.icon || '📄'}</span><h1 class="h1">${esc(tab.name)}</h1>
          <span class="vis-badge" style="background:${tab.visibility === 'private' ? 'var(--surface-2)' : '#dcfce7'};color:${tab.visibility === 'private' ? 'var(--text-2)' : '#16a34a'}">${tab.visibility === 'private' ? '🔒 Private' : '🌐 Public'}</span></div>
        ${canEdit ? `<div class="row" style="gap:8px"><button class="btn btn-sm btn-primary" id="addWidget">＋ Add widget</button><button class="icon-btn" id="delTab" title="Delete section">🗑</button></div>` : ''}
      </div>
      <div class="widget-grid">
        ${widgets.map(widgetCard).join('')}
        ${canEdit ? `<div class="add-widget-tile" id="addWidgetTile"><div><div style="font-size:24px">＋</div>Add a widget</div></div>` : ''}
        ${!widgets.length && !canEdit ? `<div class="w-empty">This section is empty.</div>` : ''}
      </div>`;
    wire();
  }

  function widgetCard(w) {
    const m = META[w.type] || { icon: '📦', label: w.type };
    const full = FULL_WIDTH.has(w.type) ? 'style="grid-column:1/-1"' : '';
    return `<div class="card widget" data-w="${w.id}" ${full}>
      <div class="widget-head"><span>${m.icon}</span>${esc(w.title || m.label)}
        ${canEdit ? `<button class="icon-btn w-rm" data-rmw="${w.id}" title="Remove widget" style="width:24px;height:24px">✕</button>` : ''}</div>
      ${body(w)}
    </div>`;
  }

  function body(w) {
    if (w.type === 'note') return `<div class="widget-body pad"><textarea class="input" data-note="${w.id}" style="min-height:120px;border:none;background:transparent;padding:0" placeholder="Write notes here…" ${canEdit ? '' : 'readonly'}>${esc(w.text || '')}</textarea></div>`;
    if (w.type === 'doc') return docBody(w);
    if (w.type === 'table') return tableBody(w);
    if (w.type === 'file') return fileBody(w);
    return `<div class="widget-body">${dataBody(w)}</div>`;
  }

  // ---- Create widgets -----------------------------------------------------
  function docBody(w) {
    const doc = docs.find((d) => d.id === w.docId);
    if (!doc) return `<div class="w-empty">This doc was deleted.</div>`;
    return `<div class="widget-body pad">
      <input class="input" data-doctitle="${w.id}" value="${esc(doc.title)}" style="font-weight:600;margin-bottom:8px" ${canEdit ? '' : 'readonly'}>
      <textarea class="input" data-docbody="${w.id}" style="min-height:160px;font-family:var(--mono);font-size:12.5px;line-height:1.6" placeholder="# Heading, - bullet, **bold**…" ${canEdit ? '' : 'readonly'}>${esc(doc.body)}</textarea>
      <div class="between" style="margin-top:6px"><span class="muted" style="font-size:11px">Also lives in the Docs tab (shared)</span>
        <a class="su-link" data-go="/w/${state.currentWsId}/p/${projectId}/docs/${doc.id}" style="font-size:12px">Open full editor ↗</a></div>
    </div>`;
  }

  function tableBody(w) {
    const cols = w.columns || (w.columns = ['Column 1', 'Column 2']);
    const rows = w.rows || (w.rows = [['', ''], ['', '']]);
    return `<div class="widget-body pad" style="overflow-x:auto">
      <table class="w-table" data-table="${w.id}">
        <thead><tr>${cols.map((c) => `<th contenteditable="${canEdit}">${esc(c)}</th>`).join('')}${canEdit ? '<th style="width:28px;background:transparent;border:none"></th>' : ''}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((cell) => `<td contenteditable="${canEdit}">${esc(cell)}</td>`).join('')}${canEdit ? '<td style="border:none;width:28px;text-align:center"><button class="icon-btn w-delrow" title="Delete row" style="width:22px;height:22px">✕</button></td>' : ''}</tr>`).join('')}</tbody>
      </table>
      ${canEdit ? `<div class="row" style="gap:6px;margin-top:8px"><button class="btn btn-sm w-addrow" data-w="${w.id}">＋ Row</button><button class="btn btn-sm w-addcol" data-w="${w.id}">＋ Column</button><button class="btn btn-sm w-csv" data-w="${w.id}">⬇ CSV</button></div>` : ''}
    </div>`;
  }

  function fileBody(w) {
    const list = (w.fileIds || []).map((id) => files.find((f) => f.id === id)).filter(Boolean);
    return `<div class="widget-body pad">
      ${list.map((f) => `<div class="attach-row"><span style="font-size:16px">${fileIcon(f.type, f.name)}</span>
        <a href="/api/files/${f.id}/download" target="_blank" style="flex:1;min-width:0;font-size:12.5px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</a>
        <span class="muted" style="font-size:11px">${fmtSize(f.size)}</span>
        ${canEdit ? `<button class="icon-btn" data-rmfile="${w.id}|${f.id}" style="width:24px;height:24px">🗑</button>` : ''}</div>`).join('') || '<div class="muted" style="font-size:12px;margin-bottom:6px">No files yet.</div>'}
      ${canEdit ? `<label class="col-add" style="cursor:pointer;display:inline-flex"><span>＋ Upload file</span><input type="file" data-upload="${w.id}" hidden multiple></label><span class="muted" style="font-size:11px;margin-left:8px">shared in the Files tab</span>` : ''}
    </div>`;
  }

  // ---- Data widgets -------------------------------------------------------
  function dataBody(w) {
    if (w.type === 'my-tasks') return taskRows(issues.filter((i) => i.assignee && i.assignee.id === state.me.id), 'You have no tasks here.');
    if (w.type === 'all-tasks') return taskRows(issues, 'No tasks yet.', true);
    if (w.type === 'due-soon') {
      const now = Date.now();
      const soon = issues.filter((i) => i.dueDate && cat(i.status) !== 'done' && Date.parse(i.dueDate) <= now + 7 * 86400000).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      return soon.length ? soon.map((i) => `<div class="w-row" data-issue="${i.id}">${typeIcon(i.type)}<span class="key">${esc(i.key)}</span><span class="ttl">${esc(i.title)}</span><span class="badge" style="${isOverdue(i.dueDate) ? 'background:#fee2e2;color:#b91c1c' : ''}">${fmtDate(i.dueDate)}</span></div>`).join('') : empty('Nothing due in the next 7 days.');
    }
    if (w.type === 'status') {
      const counts = {}; for (const s of project.statuses) counts[s.id] = 0;
      for (const i of issues) counts[i.status] = (counts[i.status] || 0) + 1;
      const max = Math.max(1, ...Object.values(counts));
      return `<div style="padding:12px 14px">${project.statuses.map((s) => `<div class="bar-row" style="grid-template-columns:90px 1fr 28px"><span class="muted" style="font-size:12px">${esc(s.name)}</span><div class="bar-track"><div class="bar" style="width:${(counts[s.id] / max) * 100}%;background:${catColor(s.category)}"></div></div><span style="text-align:right;font-size:12px">${counts[s.id]}</span></div>`).join('')}</div>`;
    }
    if (w.type === 'team') return mem.members.map((u) => `<div class="w-row" data-go="/u/${u.id}">${avatar(u)}<span class="ttl">${esc(u.name)}</span><span class="muted" style="font-size:11px">${esc({ head: 'Head', vice: 'Vice head', member: 'Colleague' }[u.role] || u.role)}</span><span class="streak-badge sm">🔥 ${u.streak ?? 0}</span></div>`).join('') || empty('No members.');
    if (w.type === 'activity') return activity.length ? activity.slice(0, 8).map((a) => `<div class="w-row" ${a.issue ? `data-issue="${a.issue.id}"` : ''}>${avatar(a.actor)}<span class="ttl"><b>${esc(a.actor?.name || 'System')}</b> ${actVerb(a)} ${a.issue ? `<span style="color:var(--primary)">${esc(a.issue.key)}</span>` : ''}</span><span class="muted" style="font-size:11px">${relTime(a.createdAt)}</span></div>`).join('') : empty('No activity yet.');
    if (w.type === 'notifications') { const mine = notifs.filter((n) => n.projectId === projectId); return mine.length ? mine.slice(0, 8).map((n) => `<div class="w-row" ${n.issue ? `data-issue="${n.issue.id}"` : ''}><span>${NOTIF_ICON[n.type] || '🔔'}</span><span class="ttl">${esc(n.text || '')} ${n.issue ? esc(n.issue.key) : ''}</span><span class="muted" style="font-size:11px">${relTime(n.createdAt)}</span></div>`).join('') : empty('No notifications for this project.'); }
    return empty('Unknown widget.');
  }

  function taskRows(list, emptyMsg, showAssignee) {
    if (!list.length) return empty(emptyMsg);
    return list.slice(0, 8).map((i) => `<div class="w-row" data-issue="${i.id}">${typeIcon(i.type)}<span class="key">${esc(i.key)}</span><span class="ttl">${esc(i.title)}</span>${showAssignee ? avatar(i.assignee) : ''}<span class="badge">${esc(statusName(i.status))}</span></div>`).join('') + (list.length > 8 ? `<div class="w-empty">+${list.length - 8} more</div>` : '');
  }
  const empty = (msg) => `<div class="w-empty">${esc(msg)}</div>`;

  // ---- Wiring -------------------------------------------------------------
  async function addWidget(type) {
    const w = { id: 'w' + Date.now(), type };
    if (type === 'doc') { const d = await api.createDoc(projectId, { title: 'New doc', body: '' }); docs.push(d); w.docId = d.id; }
    else if (type === 'table') { w.columns = ['Column 1', 'Column 2', 'Column 3']; w.rows = [['', '', ''], ['', '', '']]; }
    else if (type === 'file') { w.fileIds = []; }
    else { w.text = ''; }
    widgets.push(w); await save(); render();
  }

  function wire() {
    el.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue }));
    el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));

    const menu = (anchor) => openMenu(anchor, [
      ...CREATE.map((c) => ({ icon: c.icon, label: `${c.label} — ${c.desc}`, onClick: () => addWidget(c.type) })),
      { sep: true },
      ...DATA.map((c) => ({ icon: c.icon, label: `${c.label} — ${c.desc}`, onClick: () => addWidget(c.type) })),
    ]);
    el.querySelector('#addWidget')?.addEventListener('click', (e) => menu(e.currentTarget));
    el.querySelector('#addWidgetTile')?.addEventListener('click', (e) => menu(e.currentTarget));
    el.querySelectorAll('[data-rmw]').forEach((b) => b.onclick = () => { const i = widgets.findIndex((w) => w.id === b.dataset.rmw); if (i >= 0 && confirm('Remove this widget?')) { widgets.splice(i, 1); save(); render(); } });

    // note
    el.querySelectorAll('[data-note]').forEach((ta) => ta.oninput = () => { widgets.find((x) => x.id === ta.dataset.note).text = ta.value; saveSoon(); });

    // doc widget
    el.querySelectorAll('[data-doctitle]').forEach((inp) => inp.oninput = () => { const w = widgets.find((x) => x.id === inp.dataset.doctitle); const doc = docs.find((d) => d.id === w.docId); doc.title = inp.value; debouncedDoc(w.docId, { title: inp.value }); });
    el.querySelectorAll('[data-docbody]').forEach((ta) => ta.oninput = () => { const w = widgets.find((x) => x.id === ta.dataset.docbody); const doc = docs.find((d) => d.id === w.docId); doc.body = ta.value; debouncedDoc(w.docId, { body: ta.value }); });

    // table widget
    el.querySelectorAll('[data-table]').forEach((tbl) => tbl.addEventListener('input', () => { const w = widgets.find((x) => x.id === tbl.dataset.table); const t = readTable(tbl); w.columns = t.columns; w.rows = t.rows; saveSoon(); }));
    el.querySelectorAll('.w-addrow').forEach((b) => b.onclick = () => { const w = widgets.find((x) => x.id === b.dataset.w); w.rows.push(new Array(w.columns.length).fill('')); save(); render(); });
    el.querySelectorAll('.w-addcol').forEach((b) => b.onclick = () => { const w = widgets.find((x) => x.id === b.dataset.w); w.columns.push('Column ' + (w.columns.length + 1)); w.rows.forEach((r) => r.push('')); save(); render(); });
    el.querySelectorAll('.w-csv').forEach((b) => b.onclick = () => { const w = widgets.find((x) => x.id === b.dataset.w); downloadCSV(tab.name, w.columns, w.rows); });
    el.querySelectorAll('.w-delrow').forEach((b) => b.onclick = () => { const tr = b.closest('tr'); const tbl = b.closest('table'); const w = widgets.find((x) => x.id === tbl.dataset.table); const idx = [...tr.parentNode.children].indexOf(tr); w.rows.splice(idx, 1); save(); render(); });

    // file widget
    el.querySelectorAll('[data-upload]').forEach((inp) => inp.onchange = async () => {
      const w = widgets.find((x) => x.id === inp.dataset.upload);
      for (const file of inp.files) {
        if (file.size > 3 * 1024 * 1024) { toast(`${file.name} is too large (max 3 MB)`); continue; }
        try { const dataBase64 = await fileToBase64(file); const f = await api.uploadFile(projectId, { name: file.name, type: file.type, dataBase64 }); w.fileIds = w.fileIds || []; w.fileIds.push(f.id); files.push(f); } catch (err) { toast(err.message); }
      }
      await save(); render();
    });
    el.querySelectorAll('[data-rmfile]').forEach((b) => b.onclick = async () => {
      const [wid, fid] = b.dataset.rmfile.split('|'); const w = widgets.find((x) => x.id === wid);
      try { await api.deleteFile(fid); } catch {}
      w.fileIds = (w.fileIds || []).filter((id) => id !== fid); files = files.filter((f) => f.id !== fid); await save(); render();
    });

    el.querySelector('#delTab')?.addEventListener('click', async () => {
      if (!confirm(`Delete the "${tab.name}" section?`)) return;
      try { await api.deleteTab(projectId, tabId); state.projects = await api.projects(state.currentWsId); navigate(`/w/${state.currentWsId}/p/${projectId}/summary`); bus.render(); }
      catch (err) { toast(err.message); }
    });
  }

  let docTimer;
  function debouncedDoc(docId, data) { clearTimeout(docTimer); docTimer = setTimeout(() => api.updateDoc(docId, data).catch(() => {}), 600); }

  render();
  return el;
}

function readTable(tbl) {
  const isCell = (c) => c.getAttribute('contenteditable') === 'true';
  const columns = [...tbl.querySelectorAll('thead th')].filter(isCell).map((th) => th.textContent);
  const rows = [...tbl.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].filter(isCell).map((td) => td.textContent));
  return { columns, rows };
}
function downloadCSV(name, columns, rows) {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const csv = [columns.map(q).join(','), ...rows.map((r) => r.map(q).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = (name || 'table').replace(/[^\w]/g, '_') + '.csv'; a.click();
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
const NOTIF_ICON = { comment: '💬', mention: '@', assigned: '🎯', review: '👀', overdue: '⚠️', task_summary: '✅', invite: '✉️', join_request: '🙋', join_result: '📨' };
function actVerb(a) { return { created: 'created', commented: 'commented on', status: 'moved', summary: 'completed' }[a.type] || 'updated'; }
function catColor(c) { return c === 'done' ? 'var(--c-done)' : c === 'inprogress' ? 'var(--c-inprogress)' : 'var(--c-todo)'; }
