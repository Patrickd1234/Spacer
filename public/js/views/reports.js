import { node, esc, avatar, PRIORITIES } from '../util.js';
import { api } from '../api.js';
import { toolbar, getFilters } from './projectToolbar.js';

export async function reportsView(projectId) {
  const [project, sprints, rep] = await Promise.all([
    api.project(projectId), api.sprints(projectId), api.reports(projectId),
  ]);
  const filters = getFilters(projectId);
  const el = node(`<div style="display:flex;flex-direction:column;height:100%"></div>`);

  // Donut data: one slice per status.
  const segments = project.statuses.map((s) => ({ label: s.name, value: rep.byStatus[s.id] || 0, color: catColor(s.category) }));

  const maxPrio = Math.max(1, ...Object.values(rep.byPriority));
  const prioBars = PRIORITIES.map((p) => bar(`${p.icon} ${p.label}`, rep.byPriority[p.id] || 0, maxPrio, p.color)).join('');
  const workload = rep.workload.sort((a, b) => (b.open + b.done) - (a.open + a.done));
  const maxLoad = Math.max(1, ...workload.map((w) => w.open + w.done));
  const pct = rep.total ? Math.round((rep.byStatus[doneId(project)] || 0) / rep.total * 100) : 0;

  el.innerHTML = toolbar({ project, sprints, current: 'reports', filters, onChange: () => {} }).html + `
    <div class="content"><div class="page">
      <div class="stat-grid">
        <div class="card stat"><div class="n">${rep.total}</div><div class="l">Total issues</div></div>
        <div class="card stat"><div class="n" style="color:var(--c-done)">${pct}%</div><div class="l">Completed</div></div>
        <div class="card stat"><div class="n">${rep.points.done}/${rep.points.total}</div><div class="l">Story points done</div></div>
        <div class="card stat"><div class="n">${sprints.filter((s) => s.status === 'active').length}</div><div class="l">Active sprints</div></div>
      </div>
      <div class="dash-grid">
        <div class="card" style="padding:18px"><h2 class="h2">Tasks by status</h2>${donut(segments, rep.total)}</div>
        <div class="card" style="padding:18px"><h2 class="h2">Issues by priority</h2>${prioBars}</div>
      </div>
      <div class="card" style="padding:18px;margin-top:14px">
        <h2 class="h2">Workload by assignee</h2>
        ${workload.map((w) => `
          <div class="bar-row" style="grid-template-columns:170px 1fr 70px">
            <div class="row">${avatar(w.user)}<span style="font-size:13px">${esc(w.user?.name || 'Unassigned')}</span></div>
            <div class="bar-track" style="display:flex;border-radius:4px;overflow:hidden">
              <div class="bar" style="width:${(w.open / maxLoad) * 100}%;background:var(--c-inprogress);border-radius:0"></div>
              <div class="bar" style="width:${(w.done / maxLoad) * 100}%;background:var(--c-done);border-radius:0"></div>
            </div><span class="muted" style="font-size:12px">${w.open} open · ${w.done} done</span>
          </div>`).join('')}
        <div class="row muted" style="font-size:12px;margin-top:10px;gap:14px"><span><span class="dot" style="display:inline-block;background:var(--c-inprogress)"></span> Open</span><span><span class="dot" style="display:inline-block;background:var(--c-done)"></span> Done</span></div>
      </div>
    </div></div>`;

  toolbar({ project, sprints, current: 'reports', filters, onChange: () => {} }).mount(el);
  return el;
}

// SVG donut chart with a centered total + a legend.
function donut(segments, total) {
  const r = 70, sw = 26, C = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total === 0
    ? `<circle cx="90" cy="90" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${sw}"/>`
    : segments.filter((s) => s.value > 0).map((s) => {
        const len = (s.value / total) * C;
        const dash = `${len} ${C - len}`;
        const circle = `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"><title>${esc(s.label)}: ${s.value}</title></circle>`;
        offset += len;
        return circle;
      }).join('');
  const legend = segments.map((s) => `
    <div class="row" style="gap:8px;font-size:13px;padding:3px 0">
      <span class="dot" style="background:${s.color};display:inline-block"></span>
      <span style="flex:1">${esc(s.label)}</span>
      <b>${s.value}</b><span class="muted" style="font-size:11px">${total ? Math.round((s.value / total) * 100) : 0}%</span>
    </div>`).join('');
  return `<div class="donut-wrap">
    <svg viewBox="0 0 180 180" width="180" height="180" style="flex:none">${arcs}
      <text x="90" y="84" text-anchor="middle" font-size="30" font-weight="800" fill="var(--text)">${total}</text>
      <text x="90" y="104" text-anchor="middle" font-size="12" fill="var(--text-3)">tasks</text>
    </svg>
    <div style="flex:1;min-width:140px">${legend}</div>
  </div>`;
}

function bar(label, value, max, color) {
  return `<div class="bar-row"><span class="muted">${esc(label)}</span><div class="bar-track"><div class="bar" style="width:${(value / max) * 100}%;background:${color}"></div></div><span style="text-align:right">${value}</span></div>`;
}
function catColor(cat) { return cat === 'done' ? 'var(--c-done)' : cat === 'inprogress' ? 'var(--c-inprogress)' : 'var(--c-todo)'; }
function doneId(project) { return (project.statuses.find((s) => s.category === 'done') || {}).id; }
