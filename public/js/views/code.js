import { node, esc, toast, relTime } from '../util.js';
import { api } from '../api.js';

// "Code" tab — connect a repository and see branches/PRs derived from issues.
// (A real build wires GitHub/GitLab APIs; this demonstrates the screen.)
export async function codeView(projectId) {
  const [project, issues] = await Promise.all([api.project(projectId), api.issues(projectId)]);
  const head = project.iAmLead; // head or vice head can manage
  const el = node(`<div class="page" style="max-width:860px"></div>`);

  function render() {
    if (!project.repoUrl) {
      el.innerHTML = `
        <h1 class="h1" style="margin-bottom:6px">💻 Code</h1>
        <div class="muted" style="margin-bottom:18px">Connect a repository to see branches and pull requests next to your issues.</div>
        <div class="card" style="padding:20px;max-width:520px">
          <div class="field"><label>Repository URL</label><input class="input" id="repoInput" placeholder="https://github.com/org/repo" ${head ? '' : 'disabled'}></div>
          ${head ? `<button class="btn btn-primary" id="connectRepo">Connect repository</button>` : `<div class="muted" style="font-size:12px">Only the project head can connect a repository.</div>`}
        </div>`;
      el.querySelector('#connectRepo')?.addEventListener('click', async () => {
        const url = el.querySelector('#repoInput').value.trim();
        if (!/^https?:\/\//.test(url)) return toast('Enter a valid URL');
        try { const up = await api.updateProject(project.id, { repoUrl: url }); project.repoUrl = up.repoUrl; toast('Repository connected'); render(); }
        catch (err) { toast(err.message); }
      });
      return;
    }

    // Derive demo "branches" + PR status from issue states.
    const active = issues.filter((i) => !i.parentId && ['inprogress', 'review', 'done'].includes(i.status));
    const branches = active.map((i) => ({
      name: `feature/${i.key.toLowerCase()}-${slug(i.title)}`,
      key: i.key, title: i.title,
      pr: i.status === 'done' ? 'Merged' : i.status === 'review' ? 'Open' : 'Draft',
      updated: i.updatedAt,
    }));
    const prColor = (s) => s === 'Merged' ? '#8b5cf6' : s === 'Open' ? '#16a34a' : '#6b7280';

    el.innerHTML = `
      <div class="between" style="margin-bottom:6px"><h1 class="h1">💻 Code</h1>
        <div class="row" style="gap:8px"><a class="btn btn-sm" href="${esc(project.repoUrl)}" target="_blank">Open repo ↗</a>${head ? `<button class="btn btn-sm btn-ghost" id="disconnect">Disconnect</button>` : ''}</div></div>
      <div class="muted" style="margin-bottom:16px;font-family:var(--mono);font-size:12.5px">${esc(project.repoUrl)}</div>

      <div class="stat-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="card stat"><div class="n">${branches.length}</div><div class="l">Active branches</div></div>
        <div class="card stat"><div class="n" style="color:#16a34a">${branches.filter((b) => b.pr === 'Open').length}</div><div class="l">Open PRs</div></div>
        <div class="card stat"><div class="n" style="color:#8b5cf6">${branches.filter((b) => b.pr === 'Merged').length}</div><div class="l">Merged</div></div>
      </div>

      <div class="card" style="margin-top:14px">
        <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--border)"><b>Branches &amp; pull requests</b></div>
        ${branches.length ? branches.map((b) => `
          <div class="list-row"><span style="font-size:14px">🌿</span>
            <span class="ttl" style="font-family:var(--mono);font-size:12.5px">${esc(b.name)}</span>
            <span class="muted" style="font-size:11px">${esc(b.key)}</span>
            <span class="badge" style="background:${prColor(b.pr)}22;color:${prColor(b.pr)}">${b.pr}</span>
            <span class="muted" style="font-size:11px">${relTime(b.updated)}</span></div>`).join('')
          : `<div class="empty"><div>No active branches — start work on an issue to see one here.</div></div>`}
      </div>
      <div class="muted" style="font-size:12px;margin-top:10px">Branches and PR status are generated from issue states for this demo. A production build would sync them from GitHub/GitLab.</div>`;

    el.querySelector('#disconnect')?.addEventListener('click', async () => { await api.updateProject(project.id, { repoUrl: null }); project.repoUrl = null; render(); });
  }
  render();
  return el;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
