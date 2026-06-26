// Entry point: bootstrap data, set up the router, render the shell.
import { state, parseRoute, navigate, wsById, setTheme, setSidebarWidth, bus } from './store.js';
import { node } from './util.js';
import { api } from './api.js';
import { renderSidebar } from './components/sidebar.js';
import { renderTopbar } from './components/topbar.js';
import { syncDrawer } from './components/issueDrawer.js';
import { openPalette } from './components/palette.js';
import { openCreateIssue } from './components/createIssue.js';
import { renderAuth } from './views/auth.js';

import { dashboardView } from './views/dashboard.js';
import { projectsView } from './views/projects.js';
import { boardView } from './views/board.js';
import { listView } from './views/list.js';
import { backlogView } from './views/backlog.js';
import { reportsView } from './views/reports.js';
import { filesView } from './views/files.js';
import { inboxView, kbView } from './views/simple.js';
import { summaryView } from './views/summary.js';
import { timelineView } from './views/timeline.js';
import { codeView } from './views/code.js';
import { docsView } from './views/docs.js';
import { formsView } from './views/forms.js';
import { customTabView } from './views/customTab.js';
import { settingsView } from './views/settings.js';
import { profileView } from './views/profile.js';
import { departmentPeopleView, projectPeopleView, departmentsView } from './views/people.js';
import { adminView } from './views/admin.js';

let lastContentKey = null;

async function boot() {
  setTheme(state.theme);
  setSidebarWidth(state.sidebarWidth);
  let b;
  try { b = await api.bootstrap(); }
  catch (err) { document.getElementById('app').innerHTML = `<div class="boot">Could not reach the server (${err.message}).</div>`; return; }

  // Not signed in → show the auth screen.
  if (!b.me) { renderAuth(document.getElementById('app'), b.departments || []); return; }

  state.me = b.me; state.users = b.users; state.workspaces = b.workspaces; state.labels = b.labels;
  state.departments = b.departments; state.unread = b.unread || 0;

  bus.render = render;
  bus.refreshContent = () => { lastContentKey = null; render(); };
  bus.refreshUnread = refreshUnread;
  window.addEventListener('hashchange', render);

  // Signed in but not in any department yet (pending approval) → onboarding.
  if (!state.workspaces.length) { renderNoWorkspace(); return; }

  if (!location.hash || location.hash === '#/') location.hash = `#/w/${state.workspaces[0].id}`;
  await render();
}

function ensureShell() {
  const app = document.getElementById('app');
  if (app.querySelector('.shell')) return app.querySelector('.shell');
  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar"></aside>
      <div class="scrim"></div>
      <div class="main"><header class="topbar"></header><div class="content" id="content"></div></div>
    </div>`;
  const shell = app.querySelector('.shell');
  shell.querySelector('.scrim').onclick = () => { state.navOpen = false; shell.classList.remove('nav-open'); };
  // Hover mode: float the full sidebar open while the pointer is over it,
  // without re-rendering (keeps it smooth).
  const sb = shell.querySelector('.sidebar');
  sb.addEventListener('mouseenter', () => { if (state.sidebarMode === 'hover') { state.hoverExpanded = true; sb.classList.remove('rail'); sb.classList.add('floating'); } });
  sb.addEventListener('mouseleave', () => { if (state.sidebarMode === 'hover') { state.hoverExpanded = false; sb.classList.add('rail'); sb.classList.remove('floating'); } });
  return shell;
}

// Decide the sidebar's width/rail/overlay from the current mode + state.
function applySidebarMode(shell) {
  const mode = state.sidebarMode;
  const isRail = (mode === 'pinned' && state.sidebarCollapsed) || (mode === 'hover' && !state.hoverExpanded);
  shell.classList.toggle('narrow', (mode === 'pinned' && state.sidebarCollapsed) || mode === 'hover');
  const sb = shell.querySelector('.sidebar');
  sb.classList.toggle('rail', isRail);
  sb.classList.toggle('floating', mode === 'hover' && state.hoverExpanded);
}

async function render() {
  state.route = parseRoute();
  const seg = state.route.segments;

  const wsId = seg[0] === 'w' ? seg[1] : (state.currentWsId || state.workspaces[0]?.id);
  if (!wsId || !wsById(wsId)) {
    if (seg[0] === 'w') { location.hash = `#/w/${state.workspaces[0].id}`; return; }
  }
  const effectiveWs = wsById(wsId) ? wsId : state.workspaces[0].id;

  const shell = ensureShell();
  applySidebarMode(shell);
  shell.classList.toggle('nav-open', state.navOpen);

  if (state.currentWsId !== effectiveWs) {
    state.currentWsId = effectiveWs;
    try { state.projects = await api.projects(effectiveWs); } catch { state.projects = []; }
    lastContentKey = null;
  }

  renderSidebar(shell.querySelector('.sidebar'));
  renderTopbar(shell.querySelector('.topbar'));
  refreshUnread(); // keep the inbox badge live

  const contentKey = state.route.path;
  if (contentKey !== lastContentKey) {
    lastContentKey = contentKey;
    await renderContent(shell.querySelector('#content'), seg);
  }
  syncDrawer();
}

async function renderContent(container, seg) {
  container.innerHTML = `<div class="empty" style="margin-top:80px"><div class="em">⏳</div><div>Loading…</div></div>`;
  let view;
  try {
    if (seg[0] === 'settings') view = await settingsView();
    else if (seg[0] === 'admin') view = await adminView();
    else if (seg[0] === 'departments') view = await departmentsView();
    else if (seg[0] === 'u') view = await profileView(seg[1]);
    else if (seg[0] === 'w' && seg.length === 2) view = await dashboardView();
    else if (seg[2] === 'projects') view = await projectsView();
    else if (seg[2] === 'inbox') view = await inboxView();
    else if (seg[2] === 'kb') view = await kbView();
    else if (seg[2] === 'people') view = await departmentPeopleView(seg[1]);
    else if (seg[2] === 'p') {
      const pId = seg[3], subv = seg[4] || 'board';
      if (subv === 'summary') view = await summaryView(pId);
      else if (subv === 'list') view = await listView(pId);
      else if (subv === 'backlog') view = await backlogView(pId);
      else if (subv === 'timeline') view = await timelineView(pId);
      else if (subv === 'code') view = await codeView(pId);
      else if (subv === 'docs') view = await docsView(pId, seg[5]);
      else if (subv === 'forms') view = await formsView(pId, seg[5]);
      else if (subv === 'reports') view = await reportsView(pId);
      else if (subv === 'files') view = await filesView(pId);
      else if (subv === 'people') view = await projectPeopleView(pId);
      else if (subv === 'tab') view = await customTabView(pId, seg[5]);
      else view = await boardView(pId);
    } else view = node(`<div class="empty"><div class="em">🤷</div><div class="t">Page not found</div></div>`);
  } catch (err) {
    console.error(err);
    view = node(`<div class="empty" style="margin-top:80px"><div class="em">😕</div><div class="t">Something went wrong</div><div>${err.message}</div></div>`);
  }
  if (state.route.path !== lastContentKey) return;
  container.innerHTML = '';
  container.appendChild(view);
}

// Onboarding for a freshly-signed-up user awaiting department approval.
async function renderNoWorkspace() {
  const app = document.getElementById('app');
  app.innerHTML = `<div class="content" style="height:100vh;overflow:auto"><div class="page" style="max-width:780px;margin:0 auto">
    <div class="between"><h1 class="h1">Welcome to Nexus 👋</h1><button class="btn btn-sm" id="lo">Log out</button></div>
    <div class="muted" style="margin:6px 0 18px">You're not in a department yet. Join an open one to get started, or wait for a head to approve your request.</div>
    <div id="deptHost"></div></div></div>`;
  app.querySelector('#lo').onclick = async () => { await api.logout(); location.reload(); };
  bus.refreshContent = () => renderNoWorkspace();
  app.querySelector('#deptHost').appendChild(await departmentsView());
}

async function refreshUnread() {
  try {
    const n = await api.notifications();
    state.unread = n.filter((x) => !x.read).length;
    const b = document.querySelector('#inboxBadge');
    if (b) { b.textContent = state.unread > 99 ? '99+' : state.unread; b.style.display = state.unread ? '' : 'none'; }
  } catch {}
}

// Global keyboard shortcuts.
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (typing || !state.me) return;
  if (e.key === 'c') { e.preventDefault(); openCreateIssue({ projectId: state.route.segments[3] }); }
  if (e.key === '/') { e.preventDefault(); openPalette(); }
});

boot();
