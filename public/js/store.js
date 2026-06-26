// Global app state + a few derived helpers. Kept deliberately simple: a plain
// mutable object plus a render() callback that app.js registers.

export const state = {
  me: null,
  users: [],
  workspaces: [],
  labels: [],
  projects: [],        // projects for the current workspace (loaded on switch)
  departments: [],
  currentWsId: null,
  sidebarCollapsed: localStorage.getItem('nx_collapsed') === '1',
  sidebarMode: localStorage.getItem('nx_sidebar_mode') || 'pinned', // 'pinned' | 'hover'
  sidebarWidth: parseInt(localStorage.getItem('nx_sidebar_width') || '248', 10),
  hoverExpanded: false,
  navOpen: false,
  theme: localStorage.getItem('nx_theme') || 'light',
  unread: 0,
  route: { path: '/', segments: [], query: {} },
};

export const userById = (id) => state.users.find((u) => u.id === id);
export const wsById = (id) => state.workspaces.find((w) => w.id === id);

export function setTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('nx_theme', theme);
}

export function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  localStorage.setItem('nx_collapsed', state.sidebarCollapsed ? '1' : '0');
}

export function setSidebarMode(mode) {
  state.sidebarMode = mode;
  localStorage.setItem('nx_sidebar_mode', mode);
}
export function setSidebarWidth(px) {
  state.sidebarWidth = px;
  localStorage.setItem('nx_sidebar_width', String(px));
  document.documentElement.style.setProperty('--sidebar-w', px + 'px');
}
// Whether the sidebar should currently show expanded (labels visible).
export function sidebarExpanded() {
  if (state.sidebarMode === 'hover') return state.hoverExpanded;
  return !state.sidebarCollapsed;
}

// Parse "#/w/ws_eng/p/pr_web/board?issue=is_1" into a usable route object.
export function parseRoute() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const query = {};
  if (queryPart) for (const pair of queryPart.split('&')) { const [k, v] = pair.split('='); query[decodeURIComponent(k)] = decodeURIComponent(v || ''); }
  return { path: pathPart, segments, query };
}

// Build a hash URL, preserving or overriding the ?issue= drawer param.
export function buildHash(path, query = {}) {
  const qs = Object.entries(query).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `#${path}${qs ? '?' + qs : ''}`;
}

export function navigate(path, query = {}) {
  location.hash = buildHash(path, query);
}

// Lets components trigger a re-render without importing app.js (avoids cycles).
// app.js sets bus.render during init.
export const bus = { render: () => {}, refreshContent: () => {} };
