import { state, navigate, bus } from '../store.js';
import { node, esc, avatar, typeIcon, priority, fmtDate, isOverdue, toast } from '../util.js';
import { api } from '../api.js';
import { toolbar, getFilters, matchesFilters } from './projectToolbar.js';
import { openCreateIssue } from '../components/createIssue.js';

export async function boardView(projectId) {
  const [project, allIssues, sprints] = await Promise.all([
    api.project(projectId), api.issues(projectId), api.sprints(projectId),
  ]);
  const filters = getFilters(projectId);
  const el = node(`<div style="display:flex;flex-direction:column;height:100%"></div>`);

  // Auto-select the active sprint on first load if no filter set
  if (filters.sprint === 'all' && sprints.length) {
    const active = sprints.find((s) => s.status === 'active') || sprints[0];
    if (active) filters.sprint = active.id;
  }

  // Only show top-level issues on the board (subtasks live inside their parent).
  const visible = allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));

  function getActiveSprint() {
    return sprints.find((s) => s.id === filters.sprint) || sprints.find((s) => s.status === 'active') || null;
  }

  function sprintBarHtml() {
    if (!sprints.length) return '';
    const sp = getActiveSprint();
    const statusColor = sp?.status === 'active' ? '#16a34a' : sp?.status === 'completed' ? 'var(--text-2)' : '#b45309';
    const statusBg = sp?.status === 'active' ? '#dcfce7' : sp?.status === 'completed' ? 'var(--surface-2)' : '#fef3c7';
    const dateStr = (sp?.startDate && sp?.endDate) ? ` · ${fmtDate(sp.startDate)} – ${fmtDate(sp.endDate)}` : '';
    return `<div class="sprint-bar" id="sprintBar">
      <div class="row" style="gap:8px;flex:1;min-width:0">
        <button class="sprint-chip" id="sprintChip">
          <span class="badge" style="background:${statusBg};color:${statusColor}">${sp?.status || 'no sprint'}</span>
          <span style="font-weight:600">${sp ? esc(sp.name) : 'No sprint selected'}</span>
          ${sp?.goal ? `<span class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px">${esc(sp.goal)}</span>` : ''}
          <span class="muted" style="font-size:12px">${dateStr}</span>
          <span style="font-size:11px;opacity:.5">▾</span>
        </button>
        <div class="sprint-dropdown-wrap" id="sprintDdWrap" style="display:none;position:absolute;top:calc(100% + 4px);left:0;z-index:50;background:var(--surface);border:1px solid var(--border);border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,.15);min-width:240px;padding:4px">
          ${sprints.map((s) => `<div class="sprint-dd-item ${s.id === filters.sprint ? 'active' : ''}" data-sid="${s.id}" style="padding:8px 12px;border-radius:6px;cursor:pointer;display:flex;align-items:center;gap:8px">
            <span class="badge" style="font-size:11px;background:${s.status==='active'?'#dcfce7':s.status==='completed'?'var(--surface-2)':'#fef3c7'};color:${s.status==='active'?'#16a34a':s.status==='completed'?'var(--text-2)':'#b45309'}">${s.status}</span>
            <span style="font-size:13px${s.id===filters.sprint?';font-weight:600':''}">${esc(s.name)}</span>
          </div>`).join('')}
          <div style="border-top:1px solid var(--border);margin:4px 0"></div>
          <div class="sprint-dd-item" id="allSprintsBtn" style="padding:8px 12px;border-radius:6px;cursor:pointer;font-size:13px;color:var(--text-2)">Show all sprints</div>
          ${project.iAmLead ? `<div class="sprint-dd-item" id="newSprintBtn" style="padding:8px 12px;border-radius:6px;cursor:pointer;font-size:13px;color:var(--primary)">＋ New sprint</div>` : ''}
        </div>
      </div>
      <div class="row" style="gap:8px">
        ${sp?.status === 'planned' && project.iAmLead ? `<button class="btn btn-sm btn-primary" id="startSprintBtn">Start sprint</button>` : ''}
        ${sp?.status === 'active' && project.iAmLead ? `<button class="btn btn-sm" id="completeSprintBtn">Complete sprint</button>` : ''}
        <button class="btn btn-sm" onclick="void 0" data-go="/w/${state.currentWsId}/p/${projectId}/backlog" style="font-size:12px">Sprint planning →</button>
      </div>
    </div>`;
  }

  function paint() {
    if (sprintBarEl) sprintBarEl.innerHTML = sprintBarHtml(), wireSprintBar();
    const cols = project.statuses.map((s) => {
      const cards = visible.filter((i) => i.status === s.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      return `
        <div class="col" data-status="${s.id}">
          <div class="col-head"><span class="dot" style="background:${catColor(s.category)}"></span>${esc(s.name)} <span class="count">${cards.length}</span>
            <div style="flex:1"></div><button class="icon-btn" data-add="${s.id}" title="Add issue" style="width:24px;height:24px">＋</button></div>
          <div class="col-body" data-status="${s.id}">
            ${cards.map(cardHtml).join('')}
            <button class="col-add" data-add="${s.id}">＋ New</button>
          </div>
        </div>`;
    }).join('');
    board.innerHTML = cols;
    wire();
  }

  function cardHtml(i) {
    const over = isOverdue(i.dueDate) && i.status !== doneId(project);
    return `
      <div class="issue-card" draggable="true" data-id="${i.id}">
        ${i.labelObjs.length ? `<div class="labels">${i.labelObjs.map((l) => `<span class="label-chip" style="background:${l.color}22;color:${l.color}">${esc(l.name)}</span>`).join('')}</div>` : ''}
        <div class="title">${esc(i.title)}</div>
        <div class="meta">
          ${typeIcon(i.type)}<span class="key">${esc(i.key)}</span>
          ${i.subtaskCount ? `<span class="muted" title="subtasks">☑ ${i.subtaskCount}</span>` : ''}
          ${i.commentCount ? `<span class="muted" title="comments">💬 ${i.commentCount}</span>` : ''}
          <div style="flex:1"></div>
          ${i.dueDate ? `<span class="badge" style="${over ? 'background:#fee2e2;color:#b91c1c' : ''}">${fmtDate(i.dueDate)}</span>` : ''}
          ${i.storyPoints != null ? `<span class="badge">${i.storyPoints}</span>` : ''}
          <span class="prio" title="${priority(i.priority).label}">${priority(i.priority).icon}</span>
          ${avatar(i.assignee)}
        </div>
      </div>`;
  }

  let dragId = null;
  function wire() {
    board.querySelectorAll('.issue-card').forEach((c) => {
      c.onclick = () => navigate(state.route.path, { issue: c.dataset.id });
      c.ondragstart = (e) => { dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
      c.ondragend = () => { dragId = null; c.classList.remove('dragging'); board.querySelectorAll('.col').forEach((x) => x.classList.remove('drag-over')); };
    });
    board.querySelectorAll('.col').forEach((col) => {
      col.ondragover = (e) => { e.preventDefault(); col.classList.add('drag-over'); };
      col.ondragleave = () => col.classList.remove('drag-over');
      col.ondrop = async (e) => {
        e.preventDefault(); col.classList.remove('drag-over');
        const status = col.dataset.status;
        const issue = visible.find((i) => i.id === dragId);
        if (!issue || issue.status === status) return;
        // Workflow rule: only a project lead (head or vice head) may move a card into Done.
        if ((project.statuses.find((s) => s.id === status) || {}).category === 'done' && !project.iAmLead) {
          toast('Only the project head or vice head can mark a task Done.');
          return;
        }
        const prev = issue.status;
        issue.status = status; // optimistic
        issue.order = visible.filter((i) => i.status === status).length;
        paint();
        try { await api.updateIssue(issue.id, { status, order: issue.order }); bus.refreshSidebarStats?.(); }
        catch (err) { issue.status = prev; paint(); toast(err.message); }
      };
    });
    board.querySelectorAll('[data-add]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); openCreateIssue({ projectId, status: b.dataset.add }); });
  }

  const tb = toolbar({ project, sprints, current: 'board', filters, onChange: () => {
    const v = allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));
    visible.length = 0; visible.push(...v); paint();
  }});

  el.innerHTML = tb.html + `<div id="sprintBarContainer"></div><div class="board-wrap"><div class="board" id="board"></div></div>`;
  const board = el.querySelector('#board');
  const sprintBarEl = el.querySelector('#sprintBarContainer');
  sprintBarEl.innerHTML = sprintBarHtml();
  tb.mount(el);

  function wireSprintBar() {
    const chip = el.querySelector('#sprintChip');
    const dd = el.querySelector('#sprintDdWrap');
    if (!chip || !dd) return;
    chip.onclick = (e) => { e.stopPropagation(); dd.style.display = dd.style.display === 'none' ? 'block' : 'none'; };
    document.addEventListener('click', function closeDd() { dd.style.display = 'none'; document.removeEventListener('click', closeDd); }, { once: true });
    el.querySelectorAll('[data-sid]').forEach((item) => item.onclick = () => {
      filters.sprint = item.dataset.sid; dd.style.display = 'none';
      const v = allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));
      visible.length = 0; visible.push(...v); paint();
    });
    el.querySelector('#allSprintsBtn')?.addEventListener('click', () => {
      filters.sprint = 'all'; dd.style.display = 'none';
      const v = allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));
      visible.length = 0; visible.push(...v); paint();
    });
    el.querySelector('#newSprintBtn')?.addEventListener('click', () => {
      dd.style.display = 'none'; openNewSprint(projectId, sprints, (sp) => {
        const v = allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));
        visible.length = 0; visible.push(...v); paint();
      });
    });
    el.querySelector('#startSprintBtn')?.addEventListener('click', async () => {
      const sp = getActiveSprint(); if (!sp) return;
      await api.updateSprint(sp.id, { status: 'active' }); sp.status = 'active';
      toast('Sprint started'); paint();
    });
    el.querySelector('#completeSprintBtn')?.addEventListener('click', async () => {
      const sp = getActiveSprint(); if (!sp) return;
      if (!confirm(`Complete "${sp.name}"? Unfinished issues will move to the backlog.`)) return;
      await api.updateSprint(sp.id, { status: 'completed' }); sp.status = 'completed';
      // auto-switch to next planned sprint
      const next = sprints.find((s) => s.status === 'planned');
      if (next) { await api.updateSprint(next.id, { status: 'active' }); next.status = 'active'; filters.sprint = next.id; }
      toast('Sprint completed!'); paint();
    });
    el.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => navigate(b.dataset.go));
  }

  wireSprintBar();
  paint();
  return el;
}

function openNewSprint(projectId, sprints, onCreated) {
  import('../components/modal.js').then(({ modal }) => {
    const today = new Date().toISOString().slice(0, 10);
    const end = new Date(); end.setDate(end.getDate() + 14);
    const num = sprints.filter((s) => s.projectId === projectId).length + 1;
    modal({
      title: 'Create new sprint',
      bodyHtml: `
        <div class="field"><label>Sprint name</label><input class="input" id="sn_name" value="Sprint ${num}" autofocus></div>
        <div class="row" style="gap:12px">
          <div class="field" style="flex:1"><label>Start date</label><input class="input" type="date" id="sn_start" value="${today}"></div>
          <div class="field" style="flex:1"><label>End date</label><input class="input" type="date" id="sn_end" value="${end.toISOString().slice(0,10)}"></div>
        </div>
        <div class="field"><label>Goal <span class="muted">(optional)</span></label><textarea class="input" id="sn_goal" rows="2" placeholder="What should this sprint achieve?"></textarea></div>`,
      confirmLabel: 'Create sprint',
      onConfirm: async (root) => {
        const name = root.querySelector('#sn_name').value.trim();
        if (!name) { root.querySelector('#sn_name').focus(); return false; }
        const sp = await api.createSprint(projectId, {
          name, status: 'planned',
          startDate: root.querySelector('#sn_start').value,
          endDate: root.querySelector('#sn_end').value,
          goal: root.querySelector('#sn_goal').value.trim(),
        });
        sprints.push(sp);
        toast(`"${name}" created`);
        onCreated?.(sp);
        return true;
      },
    });
  });
}

function catColor(cat) { return cat === 'done' ? 'var(--c-done)' : cat === 'inprogress' ? 'var(--c-inprogress)' : 'var(--c-todo)'; }
function doneId(project) { return (project.statuses.find((s) => s.category === 'done') || {}).id; }
