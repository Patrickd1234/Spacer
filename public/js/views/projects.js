import { state, navigate } from '../store.js';
import { node, esc, avatar } from '../util.js';
import { openNewProject } from '../components/sidebar.js';

export async function projectsView() {
  const ws = state.currentWsId;
  const projects = state.projects; // already loaded for sidebar
  const el = node(`<div class="page"></div>`);

  const card = (p) => {
    const pct = p.stats.total ? Math.round((p.stats.done / p.stats.total) * 100) : 0;
    return `
      <div class="card proj-card" data-go="/w/${ws}/p/${p.id}/board">
        <div class="between" style="margin-bottom:10px">
          <span class="pk" style="background:${esc(state.workspaces.find((w) => w.id === ws)?.color || '#6366f1')}">${esc(p.key)}</span>
          ${p.starred ? '⭐' : ''}
        </div>
        <div style="font-weight:700;font-size:15px">${esc(p.name)}</div>
        <div class="muted" style="font-size:13px;margin:4px 0 14px;min-height:34px">${esc(p.description || 'No description')}</div>
        <div class="between" style="font-size:12px;margin-bottom:6px"><span class="muted">${p.stats.done}/${p.stats.total} done</span><span class="muted">${pct}%</span></div>
        <div class="progress"><div style="width:${pct}%"></div></div>
        <div class="row" style="margin-top:12px">${avatar(p.lead)}<span class="muted" style="font-size:12px">Lead: ${esc(p.lead?.name || '—')}</span></div>
      </div>`;
  };

  el.innerHTML = `
    <div class="between" style="margin-bottom:18px">
      <h1 class="h1">Projects</h1>
      <button class="btn btn-primary" id="newProj">＋ New project</button>
    </div>
    ${projects.length
      ? `<div class="proj-cards">${projects.map(card).join('')}</div>`
      : `<div class="empty"><div class="em">🗂️</div><div class="t">No projects yet</div><div>Create your first project to start tracking work.</div><button class="btn btn-primary" id="newProj2" style="margin-top:14px">＋ New project</button></div>`}`;

  el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
  el.querySelector('#newProj')?.addEventListener('click', () => openNewProject(ws));
  el.querySelector('#newProj2')?.addEventListener('click', () => openNewProject(ws));
  return el;
}
