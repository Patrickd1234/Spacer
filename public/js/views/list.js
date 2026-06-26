import { state, navigate } from '../store.js';
import { node, esc, avatar, typeIcon, priority, fmtDate, isOverdue } from '../util.js';
import { api } from '../api.js';
import { toolbar, getFilters, matchesFilters } from './projectToolbar.js';

export async function listView(projectId) {
  const [project, allIssues, sprints] = await Promise.all([
    api.project(projectId), api.issues(projectId), api.sprints(projectId),
  ]);
  const filters = getFilters(projectId);
  const el = node(`<div style="display:flex;flex-direction:column;height:100%"></div>`);

  function rows() {
    const visible = allIssues.filter((i) => !i.parentId && matchesFilters(i, filters));
    if (!visible.length) return `<div class="empty"><div class="em">🔍</div><div class="t">No issues match</div><div>Try clearing the filters.</div></div>`;
    // Group by status, in workflow order.
    let html = `<div class="tbl"><div class="tbl-head"><span>Key</span><span>Title</span><span>Assignee</span><span>Labels</span><span>Status</span><span>Pts</span></div>`;
    for (const s of project.statuses) {
      const group = visible.filter((i) => i.status === s.id);
      if (!group.length) continue;
      html += `<div class="tbl-group">${esc(s.name)} · ${group.length}</div>`;
      for (const i of group) {
        const over = isOverdue(i.dueDate) && s.category !== 'done';
        html += `
          <div class="tbl-row" data-issue="${i.id}">
            <span class="row" style="gap:6px">${typeIcon(i.type)}<span class="muted" style="font-family:var(--mono);font-size:12px">${esc(i.key)}</span></span>
            <span class="ttl" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.title)} ${i.dueDate ? `<span class="badge" style="${over ? 'background:#fee2e2;color:#b91c1c' : ''}">${fmtDate(i.dueDate)}</span>` : ''}</span>
            <span class="row" style="gap:6px;overflow:hidden">${avatar(i.assignee)}<span class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.assignee?.name || 'Unassigned')}</span></span>
            <span class="row" style="gap:4px;flex-wrap:wrap">${i.labelObjs.map((l) => `<span class="label-chip" style="background:${l.color}22;color:${l.color}">${esc(l.name)}</span>`).join('') || '<span class="muted">—</span>'}</span>
            <span><span class="badge">${priority(i.priority).icon} ${esc(s.name)}</span></span>
            <span class="muted">${i.storyPoints ?? '—'}</span>
          </div>`;
      }
    }
    return html + '</div>';
  }

  function paint() { body.innerHTML = rows(); body.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue })); }

  const tb = toolbar({ project, sprints, current: 'list', filters, onChange: paint });
  el.innerHTML = tb.html + `<div class="content" id="listBody" style="background:var(--surface)"></div>`;
  const body = el.querySelector('#listBody');
  tb.mount(el);
  paint();
  return el;
}
