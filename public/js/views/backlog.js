import { state, navigate, bus } from '../store.js';
import { node, esc, avatar, typeIcon, priority, toast } from '../util.js';
import { api } from '../api.js';
import { toolbar, getFilters, matchesFilters } from './projectToolbar.js';
import { openCreateIssue } from '../components/createIssue.js';

// Sprint planning view: active/planned sprints + the backlog, each a droppable list.
export async function backlogView(projectId) {
  const [project, allIssues, sprints] = await Promise.all([
    api.project(projectId), api.issues(projectId), api.sprints(projectId),
  ]);
  const filters = getFilters(projectId);
  const el = node(`<div style="display:flex;flex-direction:column;height:100%"></div>`);

  const visible = () => allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));

  function sprintBlock(sprint) {
    const items = visible().filter((i) => i.sprintId === sprint.id);
    const pts = items.reduce((a, i) => a + (i.storyPoints || 0), 0);
    return `
      <div class="card" style="margin-bottom:14px">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)">
          <div class="row"><span class="badge" style="background:${sprint.status === 'active' ? '#dcfce7' : 'var(--surface-2)'};color:${sprint.status === 'active' ? '#16a34a' : 'var(--text-2)'}">${sprint.status}</span>
          <b>${esc(sprint.name)}</b> <span class="muted">${esc(sprint.goal || '')}</span></div>
          <div class="row"><span class="muted">${items.length} issues · ${pts} pts</span>
          ${sprint.status === 'planned' ? `<button class="btn btn-sm btn-primary" data-start="${sprint.id}">Start sprint</button>` : ''}
          ${sprint.status === 'active' ? `<button class="btn btn-sm" data-complete="${sprint.id}">Complete</button>` : ''}</div>
        </div>
        <div class="droplist" data-sprint="${sprint.id}">${items.map(rowHtml).join('') || `<div class="muted" style="padding:14px">Drag issues here to plan this sprint.</div>`}</div>
      </div>`;
  }

  function backlogBlock() {
    const items = visible().filter((i) => !i.sprintId);
    return `
      <div class="card">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)">
          <b>Backlog</b><div class="row"><span class="muted">${items.length} issues</span><button class="btn btn-sm" id="addBacklog">＋ Add issue</button></div>
        </div>
        <div class="droplist" data-sprint="">${items.map(rowHtml).join('') || `<div class="muted" style="padding:14px">Backlog is empty.</div>`}</div>
      </div>`;
  }

  function rowHtml(i) {
    return `
      <div class="list-row" draggable="true" data-id="${i.id}">
        ${typeIcon(i.type)}<span class="key">${esc(i.key)}</span>
        <span class="ttl">${esc(i.title)}</span>
        <span class="prio">${priority(i.priority).icon}</span>
        ${i.storyPoints != null ? `<span class="badge">${i.storyPoints}</span>` : ''}
        ${avatar(i.assignee)}
      </div>`;
  }

  function paint() {
    const active = sprints.filter((s) => s.status !== 'completed');
    body.innerHTML = active.map(sprintBlock).join('') + backlogBlock();
    wire();
  }

  let dragId = null;
  function wire() {
    body.querySelectorAll('[data-id]').forEach((r) => {
      r.onclick = () => navigate(state.route.path, { issue: r.dataset.id });
      r.ondragstart = (e) => { dragId = r.dataset.id; r.style.opacity = '.4'; e.dataTransfer.effectAllowed = 'move'; };
      r.ondragend = () => { dragId = null; r.style.opacity = ''; };
    });
    body.querySelectorAll('.droplist').forEach((list) => {
      list.ondragover = (e) => { e.preventDefault(); list.style.background = 'var(--surface-hover)'; };
      list.ondragleave = () => list.style.background = '';
      list.ondrop = async (e) => {
        e.preventDefault(); list.style.background = '';
        const sprintId = list.dataset.sprint || null;
        const issue = allIssues.find((i) => i.id === dragId);
        if (!issue || issue.sprintId === sprintId) return;
        const prev = issue.sprintId; issue.sprintId = sprintId; paint();
        try { await api.updateIssue(issue.id, { sprintId }); }
        catch (err) { issue.sprintId = prev; paint(); toast(err.message); }
      };
    });
    body.querySelector('#addBacklog')?.addEventListener('click', () => openCreateIssue({ projectId, status: 'backlog' }));
    body.querySelectorAll('[data-start]').forEach((b) => b.onclick = async () => { await api.updateSprint(b.dataset.start, { status: 'active' }); const s = sprints.find((x) => x.id === b.dataset.start); s.status = 'active'; paint(); toast('Sprint started'); });
    body.querySelectorAll('[data-complete]').forEach((b) => b.onclick = async () => { await api.updateSprint(b.dataset.complete, { status: 'completed' }); const s = sprints.find((x) => x.id === b.dataset.complete); s.status = 'completed'; paint(); toast('Sprint completed'); });
  }

  const tb = toolbar({ project, sprints, current: 'backlog', filters, onChange: paint });
  el.innerHTML = tb.html + `<div class="content" style="padding:16px"><div id="backlogBody"></div></div>`;
  const body = el.querySelector('#backlogBody');
  tb.mount(el);
  paint();
  return el;
}
