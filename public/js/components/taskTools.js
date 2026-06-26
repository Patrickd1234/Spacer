import { state } from '../store.js';
import { esc, toast } from '../util.js';

// Returns the toolset for a project's department, based on its workspace name.
export function toolsFor(workspaceId) {
  const ws = state.workspaces.find((w) => w.id === workspaceId);
  const name = (ws?.name || '').toLowerCase();
  let set = GENERIC;
  if (name.includes('engineer') || name.includes('dev')) set = ENGINEERING;
  else if (name.includes('market')) set = MARKETING;
  else if (name.includes('design')) set = DESIGN;
  return [...set, ...GENERIC];
}

// Renders the Tools section into `container`. ctx = { issue, patch }.
export function renderTools(container, issue, ctx) {
  const tools = toolsFor(issue.project.workspaceId);
  container.innerHTML = `
    <div class="tool-chips">${tools.map((t, i) => `<button class="tool-chip" data-t="${i}">${t.icon} ${esc(t.label)}</button>`).join('')}</div>
    <div class="tool-panel" id="toolPanel" hidden></div>`;
  const panel = container.querySelector('#toolPanel');
  container.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => {
    const t = tools[+b.dataset.t];
    container.querySelectorAll('.tool-chip').forEach((c) => c.classList.remove('active'));
    if (panel._open === t.label) { panel.hidden = true; panel._open = null; return; }
    b.classList.add('active'); panel.hidden = false; panel._open = t.label; panel.innerHTML = '';
    t.build(panel, { issue, ...ctx });
  });
}

const kebab = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const copyBtn = (getVal) => { const b = document.createElement('button'); b.className = 'btn btn-sm'; b.textContent = 'Copy'; b.onclick = () => { navigator.clipboard?.writeText(getVal()); toast('Copied'); }; return b; };

// ---- Engineering ----------------------------------------------------------
const ENGINEERING = [
  { id: 'branch', label: 'Branch name', icon: '🌿', build(p, { issue }) {
    const branch = `feature/${issue.key.toLowerCase()}-${kebab(issue.title)}`;
    p.innerHTML = `<label class="tool-lbl">Suggested git branch</label><div class="row"><input class="input" readonly value="${esc(branch)}"></div>`;
    p.querySelector('.row').appendChild(copyBtn(() => branch));
  } },
  { id: 'poker', label: 'Estimate', icon: '🃏', build(p, { issue, patch }) {
    p.innerHTML = `<label class="tool-lbl">Story points</label><div class="row" style="gap:6px">${[1,2,3,5,8,13].map((n) => `<button class="btn btn-sm ${issue.storyPoints === n ? 'btn-primary' : ''}" data-pt="${n}">${n}</button>`).join('')}</div>`;
    p.querySelectorAll('[data-pt]').forEach((b) => b.onclick = () => { patch({ storyPoints: Number(b.dataset.pt) }); toast(`Estimated ${b.dataset.pt} points`); });
  } },
  { id: 'ac', label: 'Acceptance criteria', icon: '✅', build(p, { issue, patch }) {
    p.innerHTML = `<div class="muted" style="font-size:12.5px;margin-bottom:8px">Insert a Given/When/Then template into the description.</div><button class="btn btn-sm btn-primary" id="ins">Insert template</button>`;
    p.querySelector('#ins').onclick = () => { const tpl = `${issue.description ? issue.description + '\n\n' : ''}Acceptance criteria:\n- Given …\n- When …\n- Then …`; patch({ description: tpl }); toast('Template added to description'); };
  } },
];

// ---- Marketing ------------------------------------------------------------
const MARKETING = [
  { id: 'count', label: 'Copy length', icon: '🔤', build(p) {
    const limits = [['Tweet/X', 280], ['Meta title', 60], ['Meta description', 160], ['Email subject', 50]];
    p.innerHTML = `<textarea class="input" id="cp" placeholder="Paste or write your copy…" style="min-height:70px"></textarea><div id="counts" style="margin-top:8px"></div>`;
    const ta = p.querySelector('#cp'), out = p.querySelector('#counts');
    const upd = () => { const n = ta.value.length; out.innerHTML = `<b>${n}</b> characters<div style="margin-top:6px;display:grid;gap:3px">${limits.map(([k, l]) => `<div class="row" style="font-size:12px"><span style="width:130px">${k} (${l})</span><span class="badge" style="background:${n <= l ? '#dcfce7' : '#fee2e2'};color:${n <= l ? '#16a34a' : '#b91c1c'}">${n <= l ? 'fits · ' + (l - n) + ' left' : (n - l) + ' over'}</span></div>`).join('')}</div>`; };
    ta.oninput = upd; upd();
  } },
  { id: 'utm', label: 'UTM builder', icon: '🔗', build(p) {
    p.innerHTML = `<div style="display:grid;gap:6px">
      <input class="input" id="u_url" placeholder="https://example.com/page">
      <div class="field-row"><input class="input" id="u_src" placeholder="source (e.g. newsletter)"><input class="input" id="u_med" placeholder="medium (e.g. email)"></div>
      <input class="input" id="u_camp" placeholder="campaign (e.g. q3-launch)">
      <label class="tool-lbl">Result</label><input class="input" id="u_out" readonly></div><div class="row" style="margin-top:6px"></div>`;
    const out = p.querySelector('#u_out');
    const upd = () => { const url = p.querySelector('#u_url').value || 'https://example.com'; const q = new URLSearchParams(); const s = p.querySelector('#u_src').value, m = p.querySelector('#u_med').value, c = p.querySelector('#u_camp').value; if (s) q.set('utm_source', s); if (m) q.set('utm_medium', m); if (c) q.set('utm_campaign', c); out.value = q.toString() ? `${url}?${q}` : url; };
    p.querySelectorAll('input:not([readonly])').forEach((i) => i.oninput = upd); upd();
    p.querySelector('.row').appendChild(copyBtn(() => out.value));
  } },
];

// ---- Design ---------------------------------------------------------------
const DESIGN = [
  { id: 'contrast', label: 'Contrast check', icon: '🌗', build(p) {
    p.innerHTML = `<div class="row" style="gap:14px"><label class="tool-lbl">Text <input type="color" id="c_fg" value="#1c2333"></label><label class="tool-lbl">Background <input type="color" id="c_bg" value="#ffffff"></label></div><div id="c_out" style="margin-top:10px"></div>`;
    const out = p.querySelector('#c_out');
    const lum = (hex) => { const c = [0, 2, 4].map((i) => { let v = parseInt(hex.slice(1 + i, 3 + i), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const upd = () => { const fg = p.querySelector('#c_fg').value, bg = p.querySelector('#c_bg').value; const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05); const r = ratio.toFixed(2); const pass = (t) => ratio >= t ? '✅' : '❌'; out.innerHTML = `<div style="background:${bg};color:${fg};padding:10px 12px;border-radius:8px;border:1px solid var(--border);font-weight:600">Sample text</div><div style="margin-top:8px">Ratio <b>${r}:1</b> · AA ${pass(4.5)} · AA large ${pass(3)} · AAA ${pass(7)}</div>`; };
    p.querySelectorAll('input').forEach((i) => i.oninput = upd); upd();
  } },
  { id: 'aspect', label: 'Aspect ratio', icon: '📐', build(p) {
    p.innerHTML = `<div class="field-row"><input class="input" id="a_w" type="number" placeholder="width" value="1920"><input class="input" id="a_h" type="number" placeholder="height" value="1080"></div><div id="a_out" style="margin-top:8px"></div>`;
    const out = p.querySelector('#a_out');
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    const upd = () => { const w = +p.querySelector('#a_w').value, h = +p.querySelector('#a_h').value; if (!w || !h) { out.textContent = ''; return; } const g = gcd(w, h); out.innerHTML = `Aspect ratio <b>${w / g}:${h / g}</b> (${(w / h).toFixed(3)})`; };
    p.querySelectorAll('input').forEach((i) => i.oninput = upd); upd();
  } },
];

// ---- Available everywhere -------------------------------------------------
const GENERIC = [
  { id: 'checklist', label: 'Checklist', icon: '☑️', build(p, { issue, patch }) {
    p.innerHTML = `<div class="muted" style="font-size:12.5px;margin-bottom:8px">Append a checklist to the description.</div><button class="btn btn-sm btn-primary" id="ck">Insert checklist</button>`;
    p.querySelector('#ck').onclick = () => { const tpl = `${issue.description ? issue.description + '\n\n' : ''}Checklist:\n- [ ] Step one\n- [ ] Step two\n- [ ] Step three`; patch({ description: tpl }); toast('Checklist added'); };
  } },
];
