import { state, navigate, wsById, toggleSidebar, sidebarExpanded, bus } from '../store.js';
import { esc, avatar, openMenu } from '../util.js';
import { api } from '../api.js';

export function renderSidebar(el) {
  const ws = wsById(state.currentWsId);
  const seg = state.route.segments;
  const activeProjectId = seg[0] === 'w' && seg[2] === 'p' ? seg[3] : null;
  const onDash = seg.length === 2 && seg[0] === 'w';

  const navItem = (icon, label, path, opts = {}) => `
    <button class="nav-item ${opts.active ? 'active' : ''}" data-go="${esc(path)}">
      <span class="ico">${icon}</span><span class="nav-label">${esc(label)}</span>
      ${opts.badgeId ? `<span class="nav-badge" id="${opts.badgeId}" style="${state.unread ? '' : 'display:none'}">${state.unread > 99 ? '99+' : state.unread}</span>` : ''}
    </button>`;

  const sub = (icon, label, view, projId) => `<div class="subnav ${seg[4] === view ? 'active' : ''}" data-go="/w/${ws.id}/p/${projId}/${view}"><span class="subnav-ico">${icon}</span>${esc(label)}</div>`;

  const projectsHtml = state.projects.map((p) => {
    const isActive = p.id === activeProjectId;
    const customTabs = (p.customTabs || []).map((t) => `<div class="subnav ${seg[4] === 'tab' && seg[5] === t.id ? 'active' : ''}" data-go="/w/${ws.id}/p/${p.id}/tab/${t.id}"><span class="subnav-ico">${t.icon || '📄'}</span>${esc(t.name)}</div>`).join('');
    const children = isActive ? `<div class="proj-children">
        ${sub('🌐', 'Summary', 'summary', p.id)}${sub('▦', 'Board', 'board', p.id)}${sub('📋', 'Backlog', 'backlog', p.id)}
        ${sub('📅', 'Calendar', 'timeline', p.id)}${sub('💻', 'Code', 'code', p.id)}${sub('📄', 'Docs', 'docs', p.id)}${sub('📝', 'Forms', 'forms', p.id)}
        ${sub('📁', 'Files', 'files', p.id)}${sub('👥', 'People', 'people', p.id)}${sub('📊', 'Reports', 'reports', p.id)}
        ${customTabs}
        <div class="subnav add-section" data-addtab="${p.id}"><span class="subnav-ico">＋</span>Add section</div>
      </div>` : '';
    return `<div class="proj-row ${isActive ? 'active' : ''}" data-go="/w/${ws.id}/p/${p.id}/board" title="${esc(p.name)}">
        ${p.starred ? '<span class="proj-ico">⭐</span>' : '<span class="proj-key">' + esc(p.key) + '</span>'}
        <span class="proj-name" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>
      </div>${children}`;
  }).join('');

  el.innerHTML = `
    <div class="sidebar-head">
      <button class="ws-switch" id="wsSwitch">
        <span class="ws-badge" style="background:${esc(ws?.color || '#6366f1')}">${ws?.icon || '🟣'}</span>
        <span class="ws-meta"><div class="name">${esc(ws?.name || 'Nexus')}</div><div class="role">${esc(ws?.role || '')} · switch ⌄</div></span>
      </button>
    </div>
    <div class="nav">
      ${navItem('🏠', 'Dashboard', `/w/${ws.id}`, { active: onDash })}
      ${navItem('🔔', 'Inbox', `/w/${ws.id}/inbox`, { active: seg[2] === 'inbox', badgeId: 'inboxBadge' })}
      ${navItem('👥', 'My Department', `/w/${ws.id}/people`, { active: seg[2] === 'people' })}
      ${navItem('🏢', 'Departments', `/departments`, { active: seg[0] === 'departments' })}
      ${state.me?.admin ? navItem('🛡️', 'Admin', `/admin`, { active: seg[0] === 'admin' }) : ''}
      <div class="sidebar-section-title">Projects</div>
      <div id="projList">
        ${projectsHtml || '<div class="muted" style="padding:6px 10px;font-size:12.5px">No projects yet</div>'}
        <button class="col-add" id="newProjBtn" style="margin-top:4px"><span class="ico">＋</span><span class="nav-label">New project</span></button>
      </div>
      <div class="sidebar-section-title">Workspace</div>
      ${navItem('🗂️', 'Projects', `/w/${ws.id}/projects`, { active: seg[2] === 'projects' })}
      ${navItem('📚', 'Knowledge Base', `/w/${ws.id}/kb`, { active: seg[2] === 'kb' })}
    </div>
    <div class="sidebar-foot">
      <button class="ws-switch" id="profileBtn" style="padding:6px" title="View your profile">
        ${avatar(state.me, 'md')}
        <span class="who"><div class="name">${esc(state.me?.name || '')}</div><div class="ttl">🔥 ${state.me?.streak ?? 0} · ${esc(state.me?.title || '')}</div></span>
      </button>
      <button class="icon-btn" id="settingsBtn" title="Settings">⚙️</button>
      ${state.sidebarMode === 'pinned' ? `<button class="icon-btn" id="collapseBtn" title="Collapse sidebar">${state.sidebarCollapsed ? '⏩' : '⏪'}</button>` : ''}
    </div>`;

  el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => { state.navOpen = false; navigate(n.dataset.go); });
  el.querySelectorAll('[data-addtab]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); openAddSection(b.dataset.addtab); });
  el.querySelector('#newProjBtn').onclick = () => openNewProject(ws.id);
  el.querySelector('#profileBtn').onclick = () => navigate(`/u/${state.me.id}`);
  el.querySelector('#settingsBtn').onclick = () => navigate('/settings');
  el.querySelector('#collapseBtn')?.addEventListener('click', () => { toggleSidebar(); bus.render(); });

  el.querySelector('#wsSwitch').onclick = (e) => {
    openMenu(e.currentTarget, [
      ...state.workspaces.map((w) => ({ icon: w.icon, label: `${w.name}  ·  ${w.role}`, onClick: () => navigate(`/w/${w.id}`) })),
      { sep: true },
      { icon: '🏢', label: 'Browse all departments', onClick: () => navigate('/departments') },
    ]);
  };
}

// "+ Add section" — creates a custom page tab on a project.
export function openAddSection(pId) {
  import('./modal.js').then(({ modal }) => {
    modal({
      title: 'Add a section',
      bodyHtml: `
        <div class="field-row"><div class="field"><label>Section name</label><input class="input" id="ts_name" placeholder="e.g. Risks, Decisions, Notes" autofocus></div>
        <div class="field" style="max-width:90px"><label>Icon</label><input class="input" id="ts_icon" placeholder="📄" maxlength="2" value="📄"></div></div>
        <div class="field"><label>Who can see it?</label>
          <label class="opt"><input type="radio" name="ts_vis" value="public" checked><div><b>Public</b><div class="muted" style="font-size:12px">Everyone on the project can see this section.</div></div></label>
          <label class="opt"><input type="radio" name="ts_vis" value="private"><div><b>Private</b><div class="muted" style="font-size:12px">Only you can see it — a personal space.</div></div></label>
        </div>`,
      confirmLabel: 'Add section',
      onConfirm: async (root) => {
        const name = root.querySelector('#ts_name').value.trim();
        if (!name) { root.querySelector('#ts_name').focus(); return false; }
        const visibility = root.querySelector('[name=ts_vis]:checked').value;
        const tab = await api.addTab(pId, { name, icon: root.querySelector('#ts_icon').value.trim() || '📄', visibility });
        state.projects = await api.projects(state.currentWsId);
        navigate(`/w/${state.currentWsId}/p/${pId}/tab/${tab.id}`);
        return true;
      },
    });
  });
}

export function openNewProject(wsId) {
  import('./modal.js').then(({ modal }) => {
    modal({
      title: 'New project',
      bodyHtml: `
        <div class="field"><label>Project name</label><input class="input" id="np_name" placeholder="e.g. Mobile App" autofocus></div>
        <div class="field"><label>Key (optional)</label><input class="input" id="np_key" placeholder="auto from name" maxlength="6"></div>
        <div class="field"><label>Description</label><textarea class="input" id="np_desc" placeholder="What is this project about?"></textarea></div>`,
      confirmLabel: 'Create project',
      onConfirm: async (root) => {
        const name = root.querySelector('#np_name').value.trim();
        if (!name) { root.querySelector('#np_name').focus(); return false; }
        const p = await api.createProject(wsId, { name, key: root.querySelector('#np_key').value.trim(), description: root.querySelector('#np_desc').value.trim() });
        state.projects = await api.projects(wsId);
        navigate(`/w/${wsId}/p/${p.id}/board`);
        return true;
      },
    });
  });
}
