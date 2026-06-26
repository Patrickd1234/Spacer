import { state, navigate, bus } from '../store.js';
import { node, esc, avatar, relTime } from '../util.js';
import { api } from '../api.js';
import { openChat } from '../components/chat.js';

const NOTIF = {
  comment: { i: '💬', verb: 'commented on' },
  mention: { i: '@', verb: 'mentioned you on' },
  assigned: { i: '🎯', verb: 'assigned you' },
  review: { i: '👀', verb: 'moved to review' },
  overdue: { i: '⚠️', verb: 'You are overdue on' },
  task_summary: { i: '✅', verb: 'completed' },
  invite: { i: '✉️', verb: '' },
  invite_accepted: { i: '🤝', verb: '' },
  join_request: { i: '🙋', verb: '' },
  join_result: { i: '📨', verb: '' },
  message: { i: '✉️', verb: '' },
};

// Inbox — notifications about your work, plus a search bar at the top to find a
// person and message them directly (the chat opens as a floating panel).
export async function inboxView() {
  const el = node(`<div class="page" style="max-width:820px"></div>`);
  el.innerHTML = `
    <h1 class="h1" style="margin-bottom:14px">🔔 Inbox</h1>
    <div class="people-search">
      <span style="font-size:15px">✉️</span>
      <input id="peopleSearch" placeholder="Search a name to message…" autocomplete="off">
      <div id="peopleResults" class="people-results"></div>
    </div>
    <div id="notif-host"></div>`;

  setupPeopleSearch(el);
  await mountNotifs(el.querySelector('#notif-host'));
  return el;
}

// Type-ahead over everyone (except you); pick a result to open a chat.
function setupPeopleSearch(el) {
  const wrap = el.querySelector('.people-search');
  const input = el.querySelector('#peopleSearch');
  const results = el.querySelector('#peopleResults');
  const meId = state.me.id;

  function render() {
    const q = input.value.trim().toLowerCase();
    if (!q) { results.style.display = 'none'; results.innerHTML = ''; return; }
    const matches = state.users
      .filter((u) => u.id !== meId && (u.name.toLowerCase().includes(q) || (u.title || '').toLowerCase().includes(q)))
      .slice(0, 6);
    results.style.display = 'block';
    results.innerHTML = matches.length
      ? matches.map((u) => `<div class="people-result" data-u="${u.id}">${avatar(u)}
          <div style="flex:1;min-width:0"><b>${esc(u.name)}</b><div class="muted" style="font-size:12px">${esc(u.title || 'Member')}</div></div>
          <span class="muted" style="font-size:12px;white-space:nowrap">💬 Message</span></div>`).join('')
      : `<div class="muted" style="padding:10px 12px;font-size:13px">No one matches “${esc(input.value.trim())}”.</div>`;
    results.querySelectorAll('[data-u]').forEach((r) => r.onclick = () => {
      const u = state.users.find((x) => x.id === r.dataset.u);
      input.value = ''; render();
      openChat(u);
    });
  }

  input.oninput = render;
  input.onfocus = render;
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) { results.style.display = 'none'; } });
}

// ── Notifications list (filters, grouping, pinning) ───────────────────────────
async function mountNotifs(host) {
  let all = await api.notifications();
  const filters = { text: '', range: 'all' };

  function dayBucket(iso) {
    const d = new Date(iso), now = new Date();
    const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const diff = Math.round((start(now) - start(d)) / 86400000);
    if (diff <= 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return 'Earlier this week';
    if (diff < 31) return 'This month';
    return 'Older';
  }
  const ORDER = ['Today', 'Yesterday', 'Earlier this week', 'This month', 'Older'];

  function inRange(iso) {
    if (filters.range === 'all') return true;
    const d = new Date(iso), now = new Date();
    if (filters.range === 'today') return d.toDateString() === now.toDateString();
    const diff = Date.now() - d.getTime();
    if (filters.range === 'week') return diff <= 7 * 86400000;
    if (filters.range === 'month') return diff <= 31 * 86400000;
    return true;
  }
  function matchesText(n) {
    const q = filters.text.trim().toLowerCase();
    if (!q) return true;
    return [n.text, n.actor?.name, n.issue?.key, n.issue?.title].filter(Boolean).join(' ').toLowerCase().includes(q);
  }

  function paint() {
    const visible = all.filter((n) => inRange(n.createdAt) && matchesText(n));
    const pinned = visible.filter((n) => n.pinned);
    const rest = visible.filter((n) => !n.pinned);
    const groups = {};
    for (const n of rest) (groups[dayBucket(n.createdAt)] ||= []).push(n);

    let body = '';
    if (pinned.length) body += section('📌 Pinned', pinned);
    for (const g of ORDER) if (groups[g]?.length) body += section(g, groups[g]);
    if (!body) body = `<div class="empty"><div class="em">${all.length ? '🔍' : '📭'}</div><div class="t">${all.length ? 'Nothing matches' : "You're all caught up"}</div><div>${all.length ? 'Try clearing the filters.' : 'Comments on your tasks, overdue items, mentions and approvals show up here.'}</div></div>`;

    host.innerHTML = `
      ${all.some((n) => !n.read && !n.computed) ? `<div class="between" style="margin-bottom:10px"><span></span><button class="btn btn-sm" id="readAll">Mark all as read</button></div>` : ''}
      <div class="toolbar" style="border:1px solid var(--border);border-radius:10px;margin-bottom:14px">
        <div class="filter" style="flex:1;max-width:340px">🔍 <input id="f_text" placeholder="Filter by name or word…" value="${esc(filters.text)}" style="flex:1"></div>
        <label class="filter">📅 <select id="f_range">
          <option value="all" ${filters.range === 'all' ? 'selected' : ''}>All time</option>
          <option value="today" ${filters.range === 'today' ? 'selected' : ''}>Today</option>
          <option value="week" ${filters.range === 'week' ? 'selected' : ''}>Last 7 days</option>
          <option value="month" ${filters.range === 'month' ? 'selected' : ''}>Last 30 days</option>
        </select></label>
      </div>
      ${body}`;

    const t = host.querySelector('#f_text');
    if (t) t.oninput = () => { filters.text = t.value; paint(); };
    host.querySelector('#f_range').onchange = (e) => { filters.range = e.target.value; paint(); };
    host.querySelector('#readAll')?.addEventListener('click', async () => { await api.readAllNotifications(); bus.refreshUnread?.(); all = await api.notifications(); paint(); });

    host.querySelectorAll('[data-pin]').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      await api.pinNotification(b.dataset.pin);
      const n = all.find((x) => x.id === b.dataset.pin); if (n) n.pinned = !n.pinned;
      paint();
    });
    host.querySelectorAll('[data-n]').forEach((r) => r.onclick = async () => {
      const id = r.dataset.n;
      if (id && !id.startsWith('ov_')) { await api.readNotification(id).catch(() => {}); const n = all.find((x) => x.id === id); if (n) n.read = true; }
      bus.refreshUnread?.();
      const n = all.find((x) => x.id === id);
      if (n?.type === 'message' && n.actor) { openChat(n.actor); return; }
      if (r.dataset.issue) navigate(state.route.path, { issue: r.dataset.issue });
      else if (r.dataset.go) navigate(r.dataset.go);
      else paint();
    });
  }

  function section(title, rows) {
    return `<div class="inbox-group-title">${esc(title)} <span class="muted">· ${rows.length}</span></div><div class="card" style="margin-bottom:14px">${rows.map(row).join('')}</div>`;
  }
  function row(n) {
    const meta = NOTIF[n.type] || { i: '🔔', verb: '' };
    const tail = n.issue ? ` <span style="color:var(--primary)">${esc(n.issue.key)}</span> — ${esc(n.issue.title)}` : '';
    return `<div class="list-row ${n.read ? '' : 'unread'}" data-n="${n.id}" ${n.issue ? `data-issue="${n.issue.id}"` : ''}>
      <span class="notif-ico">${meta.i}</span>
      <span class="ttl">${esc(n.text || meta.verb)}${tail}</span>
      <span class="muted" style="font-size:12px;white-space:nowrap">${relTime(n.createdAt)}</span>
      <button class="pin-btn ${n.pinned ? 'on' : ''}" data-pin="${n.id}" title="${n.pinned ? 'Unpin' : 'Pin'}">📌</button>
      ${n.read || n.computed ? '' : '<span class="unread-dot"></span>'}
    </div>`;
  }

  paint();
}

export async function kbView() {
  const el = node(`<div class="page"></div>`);
  const cats = [
    { icon: '👥', name: 'HR Policies', n: 8 }, { icon: '🎨', name: 'Design Standards', n: 12 },
    { icon: '⚙️', name: 'Engineering Guidelines', n: 17 }, { icon: '📣', name: 'Brand & Marketing', n: 6 },
  ];
  el.innerHTML = `
    <div class="between" style="margin-bottom:6px"><h1 class="h1">📚 Knowledge Base</h1><button class="btn btn-primary btn-sm">＋ New article</button></div>
    <div class="muted" style="margin-bottom:18px">Curated, permanent reference — separate from day-to-day project docs.</div>
    <div class="proj-cards">${cats.map((c) => `
      <div class="card proj-card"><div style="font-size:26px">${c.icon}</div>
      <div style="font-weight:700;margin-top:8px">${esc(c.name)}</div>
      <div class="muted" style="font-size:13px">${c.n} articles</div></div>`).join('')}</div>
    <div class="empty" style="margin-top:20px"><div class="muted">This is a demo placeholder for the Knowledge Base screen described in the spec.</div></div>`;
  return el;
}
