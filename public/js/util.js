// Small DOM + formatting helpers shared across the app.

// Escape text before putting it into an HTML template string.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Build a DOM element from an HTML string (single root expected).
export function node(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Initials for an avatar.
export function initials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

// Render an avatar element for a user (or an "unassigned" placeholder).
export function avatar(user, size = 'sm') {
  if (!user) return `<span class="avatar ${size} none" title="Unassigned">∅</span>`;
  return `<span class="avatar ${size}" style="background:${esc(user.color)}" title="${esc(user.name)}">${esc(initials(user.name))}</span>`;
}

export const PRIORITIES = [
  { id: 'urgent', label: 'Urgent', icon: '⏫', color: 'var(--p-urgent)' },
  { id: 'high', label: 'High', icon: '🔼', color: 'var(--p-high)' },
  { id: 'medium', label: 'Medium', icon: '🟰', color: 'var(--p-medium)' },
  { id: 'low', label: 'Low', icon: '🔽', color: 'var(--p-low)' },
];
export const priority = (id) => PRIORITIES.find((p) => p.id === id) || PRIORITIES[2];

const TYPE_STYLE = {
  Story: { c: '#16a34a', i: '◆' }, Bug: { c: '#dc2626', i: '●' }, Task: { c: '#3b82f6', i: '✓' },
  Epic: { c: '#8b5cf6', i: '⚡' }, Campaign: { c: '#ec4899', i: '◆' }, Content: { c: '#f59e0b', i: '✎' },
};
export function typeIcon(type) {
  const s = TYPE_STYLE[type] || { c: '#6b7280', i: '○' };
  return `<span class="type-ico" style="background:${s.c}" title="${esc(type)}">${s.i}</span>`;
}

export function relTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.round(diff / 1000), m = Math.round(s / 60), h = Math.round(m / 60), d = Math.round(h / 24);
  if (s < 60) return 'just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function isOverdue(iso) {
  return iso && new Date(iso) < new Date(new Date().toDateString());
}

// Render comment/description text with @mentions highlighted and links escaped.
export function richText(s) {
  return esc(s).replace(/@([A-Z][a-z]+ [A-Z][a-z]+)/g, '<span class="mention">@$1</span>').replace(/\n/g, '<br>');
}

// Lightweight transient toast.
export function toast(msg) {
  let wrap = document.querySelector('.toast-wrap');
  if (!wrap) { wrap = node('<div class="toast-wrap"></div>'); document.body.appendChild(wrap); }
  const t = node(`<div class="toast">${esc(msg)}</div>`);
  wrap.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .2s'; setTimeout(() => t.remove(), 200); }, 2200);
}

// Close any open floating menu when clicking elsewhere.
export function openMenu(anchorEl, items) {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
  const menu = node('<div class="menu"></div>');
  for (const it of items) {
    if (it.sep) { menu.appendChild(node('<div class="menu-sep"></div>')); continue; }
    const el = node(`<div class="menu-item ${it.danger ? 'danger' : ''}">${it.icon ? `<span>${it.icon}</span>` : ''}<span>${esc(it.label)}</span></div>`);
    el.onclick = (e) => { e.stopPropagation(); menu.remove(); it.onClick(); };
    menu.appendChild(el);
  }
  document.body.appendChild(menu);
  const r = anchorEl.getBoundingClientRect();
  menu.style.top = `${r.bottom + 4}px`;
  menu.style.left = `${Math.min(r.left, window.innerWidth - menu.offsetWidth - 10)}px`;
  setTimeout(() => {
    const close = (e) => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', close); } };
    document.addEventListener('click', close);
  }, 0);
  return menu;
}
