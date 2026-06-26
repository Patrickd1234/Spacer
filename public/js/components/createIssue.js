import { state, navigate, bus } from '../store.js';
import { node, esc, toast, PRIORITIES } from '../util.js';
import { api } from '../api.js';

// Quick-create modal. `defaults` may pre-fill projectId / status / sprintId
// (e.g. when created from a board column).
export async function openCreateIssue(defaults = {}) {
  if (!state.projects.length) { toast('Create a project first'); return; }
  let project = state.projects.find((p) => p.id === defaults.projectId) || state.projects[0];
  let sprints = await api.sprints(project.id).catch(() => []);

  const root = node(`
    <div class="modal">
      <div class="modal-card" style="width:min(620px,94vw)">
        <div class="modal-head">Create issue</div>
        <div class="modal-body">
          <div class="field"><label>Project</label>
            <select class="input" id="ci_proj">${state.projects.map((p) => `<option value="${p.id}" ${p.id === project.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Title</label><input class="input" id="ci_title" placeholder="What needs to be done?" autofocus></div>
          <div class="field-row">
            <div class="field"><label>Type</label><select class="input" id="ci_type"></select></div>
            <div class="field"><label>Status</label><select class="input" id="ci_status"></select></div>
          </div>
          <div class="field-row">
            <div class="field"><label>Priority</label><select class="input" id="ci_prio">${PRIORITIES.map((p) => `<option value="${p.id}" ${p.id === 'medium' ? 'selected' : ''}>${p.icon} ${p.label}</option>`).join('')}</select></div>
            <div class="field"><label>Assignee</label><select class="input" id="ci_assignee"><option value="">Unassigned</option>${state.users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></div>
          </div>
          <div class="field-row">
            <div class="field"><label>Sprint</label><select class="input" id="ci_sprint"></select></div>
            <div class="field"><label>Story points</label><input class="input" id="ci_points" type="number" min="0" placeholder="—"></div>
          </div>
          <div class="field"><label>Description</label><textarea class="input" id="ci_desc" placeholder="Add more detail…"></textarea></div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" data-x>Cancel</button>
          <button class="btn btn-primary" data-ok>Create issue</button>
        </div>
      </div>
    </div>`);

  function fillProjectFields() {
    root.querySelector('#ci_type').innerHTML = project.issueTypes.map((t) => `<option>${esc(t)}</option>`).join('');
    root.querySelector('#ci_status').innerHTML = project.statuses.map((s) => `<option value="${s.id}" ${s.id === (defaults.status || 'todo') ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    root.querySelector('#ci_sprint').innerHTML = `<option value="">No sprint</option>` + sprints.map((s) => `<option value="${s.id}" ${s.id === defaults.sprintId ? 'selected' : ''}>${esc(s.name)}${s.status === 'active' ? ' (active)' : ''}</option>`).join('');
  }
  fillProjectFields();

  root.querySelector('#ci_proj').onchange = async (e) => {
    project = state.projects.find((p) => p.id === e.target.value);
    sprints = await api.sprints(project.id).catch(() => []);
    fillProjectFields();
  };

  const close = () => { root.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  root.querySelector('[data-x]').onclick = close;
  root.onclick = (e) => { if (e.target === root) close(); };
  document.addEventListener('keydown', onKey);

  const ok = root.querySelector('[data-ok]');
  ok.onclick = async () => {
    const title = root.querySelector('#ci_title').value.trim();
    if (!title) { root.querySelector('#ci_title').focus(); toast('Title is required'); return; }
    ok.disabled = true;
    try {
      const points = root.querySelector('#ci_points').value;
      const issue = await api.createIssue(project.id, {
        title,
        type: root.querySelector('#ci_type').value,
        status: root.querySelector('#ci_status').value,
        priority: root.querySelector('#ci_prio').value,
        assigneeId: root.querySelector('#ci_assignee').value || null,
        sprintId: root.querySelector('#ci_sprint').value || null,
        storyPoints: points ? Number(points) : null,
        description: root.querySelector('#ci_desc').value.trim(),
      });
      close();
      toast(`Created ${issue.key}`);
      bus.refreshContent();
    } catch (err) { toast(err.message); ok.disabled = false; }
  };

  document.body.appendChild(root);
  root.querySelector('#ci_title').focus();
}
