import { state, navigate } from '../store.js';
import { node, esc, avatar, relTime, richText, toast } from '../util.js';
import { api } from '../api.js';

export async function docsView(projectId, docId) {
  return docId ? docEditor(projectId, docId) : docsList(projectId);
}

async function docsList(projectId) {
  const docs = await api.docs(projectId);
  const el = node(`<div class="page"></div>`);
  el.innerHTML = `
    <div class="between" style="margin-bottom:16px"><div><h1 class="h1">📄 Docs</h1><div class="muted">Project pages — specs, notes, checklists.</div></div>
      <button class="btn btn-primary" id="newDoc">＋ New doc</button></div>
    ${docs.length ? `<div class="file-grid">${docs.map((d) => `
      <div class="card file-card" data-go="/w/${state.currentWsId}/p/${projectId}/docs/${d.id}" style="cursor:pointer">
        <div style="font-size:24px">📄</div>
        <div style="flex:1;min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(d.title)}</div>
          <div class="muted" style="font-size:12px">${esc(d.author?.name || '')} · ${relTime(d.updatedAt)}</div></div>
      </div>`).join('')}</div>`
      : `<div class="empty"><div class="em">📄</div><div class="t">No docs yet</div><div>Write a spec, a runbook, or meeting notes.</div></div>`}`;
  el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
  el.querySelector('#newDoc').onclick = async () => {
    const d = await api.createDoc(projectId, { title: 'Untitled', body: '' });
    navigate(`/w/${state.currentWsId}/p/${projectId}/docs/${d.id}`);
  };
  return el;
}

async function docEditor(projectId, docId) {
  const doc = await api.doc(docId);
  const el = node(`<div class="page" style="max-width:820px"></div>`);
  el.innerHTML = `
    <div class="between" style="margin-bottom:10px">
      <a class="btn btn-sm btn-ghost" data-back>← All docs</a>
      <div class="row" style="gap:8px"><span class="muted" id="savedHint" style="font-size:12px"></span><button class="btn btn-sm btn-danger" id="delDoc">Delete</button></div>
    </div>
    <input class="editable-title" id="docTitle" value="${esc(doc.title)}">
    <div class="muted" style="font-size:12px;margin:-6px 0 12px">By ${esc(doc.author?.name || '')} · updated ${relTime(doc.updatedAt)}</div>
    <textarea class="input" id="docBody" style="min-height:420px;font-family:var(--mono);font-size:13.5px;line-height:1.6" placeholder="Write here… markdown-ish: # heading, - bullet, **bold**">${esc(doc.body)}</textarea>
    <div class="muted" style="font-size:12px;margin-top:6px">Changes save automatically.</div>`;

  el.querySelector('[data-back]').onclick = () => navigate(`/w/${state.currentWsId}/p/${projectId}/docs`);
  const title = el.querySelector('#docTitle'), body = el.querySelector('#docBody'), hint = el.querySelector('#savedHint');
  let timer;
  const save = async () => {
    try { await api.updateDoc(docId, { title: title.value.trim() || 'Untitled', body: body.value }); hint.textContent = 'Saved ✓'; setTimeout(() => hint.textContent = '', 1500); }
    catch (err) { toast(err.message); }
  };
  const debounced = () => { hint.textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 700); };
  title.oninput = debounced; body.oninput = debounced;
  el.querySelector('#delDoc').onclick = async () => { if (confirm('Delete this doc?')) { await api.deleteDoc(docId); navigate(`/w/${state.currentWsId}/p/${projectId}/docs`); } };
  return el;
}
