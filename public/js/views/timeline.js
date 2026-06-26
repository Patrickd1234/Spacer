import { state, navigate } from '../store.js';
import { node, esc, avatar, priority } from '../util.js';
import { api } from '../api.js';

// Calendar view. Each task leaves two marks: a ▶ when work starts (it enters an
// in-progress status) and a ✓ when it finishes (reaches Done). Tasks past their
// due date that aren't finished are flagged red — and the server already pushes
// an "overdue" notification to the assignee's inbox.

const DONE = new Set(['done']);
const INPROGRESS = new Set(['inprogress']);
// Always key by the LOCAL calendar day. Date-only strings ('YYYY-MM-DD') are
// read as local midnight; ISO timestamps are converted to local. This keeps due
// dates, start/finish stamps and the grid cells on the same days regardless of
// the machine's timezone (toISOString would shift to UTC and drift a day).
function dayKey(d) {
  const x = typeof d === 'string' ? new Date(d.length <= 10 ? d + 'T00:00:00' : d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
const todayKey = () => dayKey(new Date());
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Map a project status id to its category (todo / inprogress / done).
function catOf(project, statusId) {
  const s = (project.statuses || []).find((x) => x.id === statusId);
  return s ? s.category : 'todo';
}

// Derive start/finish/overdue for one issue, falling back to created/updated
// timestamps for older tasks created before start/finish were tracked.
function timeline(project, i) {
  const cat = catOf(project, i.status);
  const started = i.startedAt || ((INPROGRESS.has(cat) || DONE.has(cat)) ? i.createdAt : null);
  const finished = i.completedAt || (DONE.has(cat) ? i.updatedAt : null);
  const overdue = !!i.dueDate && i.dueDate < todayKey() && !DONE.has(cat);
  return { cat, started, finished, overdue };
}

export async function timelineView(projectId) {
  const [project, issues] = await Promise.all([api.project(projectId), api.issues(projectId)]);
  const el = node(`<div class="page page-wide" style="padding:20px"></div>`);

  const tasks = issues.filter((i) => !i.parentId);

  // Pick the initial month: this month, unless all activity sits elsewhere.
  let view = new Date();
  view = new Date(view.getFullYear(), view.getMonth(), 1);

  function render() {
    const y = view.getFullYear(), m = view.getMonth();
    const monthStart = new Date(y, m, 1);
    const gridStart = new Date(y, m, 1 - monthStart.getDay()); // back up to Sunday

    // Gather events per day for the 6-week window.
    const events = {}; // dayKey -> [{kind, issue, overdue}]
    const push = (k, ev) => { (events[k] ||= []).push(ev); };
    let overdueTasks = [];

    for (const i of tasks) {
      const t = timeline(project, i);
      if (t.started) push(dayKey(t.started), { kind: 'start', issue: i });
      if (t.finished) push(dayKey(t.finished), { kind: 'done', issue: i });
      if (i.dueDate && !DONE.has(t.cat)) push(i.dueDate, { kind: 'due', issue: i, overdue: t.overdue });
      if (t.overdue) overdueTasks.push(i);
    }

    // Build 42 day cells (6 weeks).
    const cells = [];
    for (let d = 0; d < 42; d++) {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + d);
      const k = dayKey(date);
      const inMonth = date.getMonth() === m;
      const isToday = k === todayKey();
      const evs = (events[k] || []).sort((a, b) => order(a.kind) - order(b.kind));
      cells.push(`
        <div class="cal-cell${inMonth ? '' : ' cal-out'}${isToday ? ' cal-today' : ''}">
          <div class="cal-daynum">${date.getDate()}${isToday ? '<span class="cal-todaytag">today</span>' : ''}</div>
          <div class="cal-evs">${evs.map((e) => evChip(e)).join('')}</div>
        </div>`);
    }

    el.innerHTML = `
      <div class="between" style="margin-bottom:14px">
        <div><h1 class="h1">📅 Calendar</h1>
          <div class="muted">When tasks start <b>▶</b>, finish <b>✓</b>, and fall due <b>◆</b>.</div></div>
        <div class="row" style="gap:6px">
          <button class="btn btn-sm" id="cal-prev">←</button>
          <button class="btn btn-sm" id="cal-today">Today</button>
          <button class="btn btn-sm" id="cal-next">→</button>
        </div>
      </div>

      ${overdueTasks.length ? `
        <div class="cal-overdue-banner">
          <span>⚠️ <b>${overdueTasks.length} task${overdueTasks.length === 1 ? '' : 's'} overdue.</b>
          The assignee${overdueTasks.length === 1 ? ' has' : 's have'} been notified.</span>
          <span class="row" style="gap:6px;flex-wrap:wrap">${overdueTasks.slice(0, 6).map((i) =>
            `<button class="cal-overdue-pill" data-issue="${i.id}">${esc(i.key)} · due ${esc(i.dueDate)}</button>`).join('')}</span>
        </div>` : ''}

      <div class="cal-head">${MONTHS[m]} ${y}</div>
      <div class="card cal-grid">
        ${WEEKDAYS.map((w) => `<div class="cal-wd">${w}</div>`).join('')}
        ${cells.join('')}
      </div>

      <div class="cal-legend">
        <span><span class="cal-ev kind-start">▶</span> Started</span>
        <span><span class="cal-ev kind-done">✓</span> Finished</span>
        <span><span class="cal-ev kind-due">◆</span> Due</span>
        <span><span class="cal-ev kind-overdue">◆</span> Overdue</span>
      </div>`;

    el.querySelector('#cal-prev').onclick = () => { view = new Date(y, m - 1, 1); render(); };
    el.querySelector('#cal-next').onclick = () => { view = new Date(y, m + 1, 1); render(); };
    el.querySelector('#cal-today').onclick = () => { const n = new Date(); view = new Date(n.getFullYear(), n.getMonth(), 1); render(); };
    el.querySelectorAll('[data-issue]').forEach((n) => n.onclick = () => navigate(state.route.path, { issue: n.dataset.issue }));
  }

  render();
  return el;
}

const order = (kind) => ({ start: 0, done: 1, due: 2 }[kind] ?? 3);

function evChip(e) {
  const i = e.issue;
  if (e.kind === 'start') return `<button class="cal-ev kind-start" data-issue="${i.id}" title="${esc(i.title)} — started">▶ ${esc(i.key)}</button>`;
  if (e.kind === 'done') return `<button class="cal-ev kind-done" data-issue="${i.id}" title="${esc(i.title)} — finished">✓ ${esc(i.key)}</button>`;
  const cls = e.overdue ? 'kind-overdue' : 'kind-due';
  const tip = e.overdue ? ' — overdue' : ' — due';
  return `<button class="cal-ev ${cls}" data-issue="${i.id}" title="${esc(i.title)}${tip}">◆ ${esc(i.key)}</button>`;
}
