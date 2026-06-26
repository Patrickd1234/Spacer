import { state, navigate } from '../store.js';
import { node, esc, toast } from '../util.js';
import { api } from '../api.js';

export async function formsView(projectId, formId) {
  return formId ? formDetail(projectId, formId) : formsList(projectId);
}

async function formsList(projectId) {
  const [forms, project] = await Promise.all([api.forms(projectId), api.project(projectId)]);
  const head = project.iAmLead; // head or vice head can manage forms
  const el = node(`<div class="page"></div>`);
  el.innerHTML = `
    <div class="between" style="margin-bottom:16px"><div><h1 class="h1">📝 Forms</h1><div class="muted">Intake forms — submissions land in this project as issues.</div></div>
      ${head ? `<button class="btn btn-primary" id="newForm">＋ New form</button>` : ''}</div>
    ${forms.length ? `<div class="file-grid">${forms.map((f) => `
      <div class="card" style="padding:16px;cursor:pointer" data-go="/w/${state.currentWsId}/p/${projectId}/forms/${f.id}">
        <div class="between"><b>${esc(f.title)}</b><span class="badge" style="background:${f.published ? '#dcfce7' : 'var(--surface-2)'};color:${f.published ? '#16a34a' : 'var(--text-2)'}">${f.published ? 'published' : 'draft'}</span></div>
        <div class="muted" style="font-size:13px;margin:6px 0 10px;min-height:34px">${esc(f.description || 'No description')}</div>
        <div class="muted" style="font-size:12px">${f.fields.length} fields · ${f.submissions} submissions</div>
      </div>`).join('')}</div>`
      : `<div class="empty"><div class="em">📝</div><div class="t">No forms yet</div><div>Create a request form for non-dev teammates.</div></div>`}`;
  el.querySelectorAll('[data-go]').forEach((n) => n.onclick = () => navigate(n.dataset.go));
  el.querySelector('#newForm')?.addEventListener('click', async () => {
    const f = await api.createForm(projectId, { title: 'New form', description: '', published: false, fields: [{ id: 'f' + Date.now(), label: 'Summary', type: 'text', required: true }] });
    navigate(`/w/${state.currentWsId}/p/${projectId}/forms/${f.id}`);
  });
  return el;
}

async function formDetail(projectId, formId) {
  const [form, project] = await Promise.all([api.form(formId), api.project(projectId)]);
  const head = project.iAmLead; // head or vice head can manage forms
  const el = node(`<div class="page" style="max-width:760px"></div>`);

  function fillInput(fld) {
    if (fld.type === 'textarea') return `<textarea class="input" data-f="${fld.id}" placeholder="Your answer"></textarea>`;
    if (fld.type === 'select') return `<select class="input" data-f="${fld.id}"><option value="">Choose…</option>${(fld.options || []).map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
    return `<input class="input" data-f="${fld.id}" placeholder="Your answer">`;
  }

  function render() {
    el.innerHTML = `
      <a class="btn btn-sm btn-ghost" data-back>← All forms</a>
      <div class="card" style="padding:20px;margin-top:10px">
        <div class="between"><h1 class="h1">${esc(form.title)}</h1><span class="badge" style="background:${form.published ? '#dcfce7' : 'var(--surface-2)'};color:${form.published ? '#16a34a' : 'var(--text-2)'}">${form.published ? 'published' : 'draft'}</span></div>
        ${form.description ? `<div class="muted" style="margin:6px 0 16px">${esc(form.description)}</div>` : '<div style="height:10px"></div>'}
        ${form.fields.map((fld) => `<div class="field"><label>${esc(fld.label)}${fld.required ? ' <span style="color:var(--p-urgent)">*</span>' : ''}</label>${fillInput(fld)}</div>`).join('')}
        <button class="btn btn-primary" id="submitForm" style="margin-top:8px">Submit request</button>
        <div class="muted" style="font-size:12px;margin-top:8px">Submitting creates an issue in ${esc(project.name)}.</div>
      </div>
      ${head ? builder() : ''}`;

    el.querySelector('[data-back]').onclick = () => navigate(`/w/${state.currentWsId}/p/${projectId}/forms`);
    el.querySelector('#submitForm').onclick = async () => {
      const answers = {};
      el.querySelectorAll('[data-f]').forEach((i) => answers[i.dataset.f] = i.value);
      try { const r = await api.submitForm(formId, answers); toast(`Created ${r.issueKey}`); navigate(state.route.path, { issue: r.issueId }); }
      catch (err) { toast(err.message); }
    };
    if (head) wireBuilder();
  }

  function builder() {
    return `
      <div class="card" style="padding:18px;margin-top:16px">
        <h2 class="h2">⚙️ Edit form (head only)</h2>
        <div class="field"><label>Title</label><input class="input" id="b_title" value="${esc(form.title)}"></div>
        <div class="field"><label>Description</label><textarea class="input" id="b_desc">${esc(form.description)}</textarea></div>
        <label class="row" style="gap:8px;margin-bottom:12px"><input type="checkbox" id="b_pub" ${form.published ? 'checked' : ''}> Published (accepting submissions)</label>
        <div class="section-label">Fields</div>
        <div id="fieldList">${form.fields.map((fld, idx) => `
          <div class="row" style="gap:8px;margin-bottom:6px"><span class="badge">${esc(fld.type)}</span><span style="flex:1">${esc(fld.label)}${fld.required ? ' *' : ''}</span><button class="icon-btn" data-rmfld="${idx}">✕</button></div>`).join('') || '<div class="muted" style="font-size:12px">No fields yet</div>'}</div>
        <div class="row" style="gap:8px;margin-top:10px">
          <input class="input" id="nf_label" placeholder="New field label" style="flex:1">
          <select class="input" id="nf_type" style="width:120px"><option value="text">Text</option><option value="textarea">Long text</option><option value="select">Dropdown</option></select>
          <label class="row" style="gap:4px;font-size:12px"><input type="checkbox" id="nf_req"> req</label>
          <button class="btn btn-sm" id="nf_add">Add</button>
        </div>
        <input class="input" id="nf_opts" placeholder="Dropdown options, comma-separated (only for dropdown)" style="margin-top:8px;display:none">
        <div class="row" style="margin-top:14px"><button class="btn btn-primary btn-sm" id="b_save">Save form</button></div>
      </div>`;
  }

  function wireBuilder() {
    const typeSel = el.querySelector('#nf_type'), opts = el.querySelector('#nf_opts');
    typeSel.onchange = () => opts.style.display = typeSel.value === 'select' ? '' : 'none';
    el.querySelector('#nf_add').onclick = () => {
      const label = el.querySelector('#nf_label').value.trim(); if (!label) return;
      const fld = { id: 'f' + Date.now(), label, type: typeSel.value, required: el.querySelector('#nf_req').checked };
      if (typeSel.value === 'select') fld.options = opts.value.split(',').map((s) => s.trim()).filter(Boolean);
      form.fields.push(fld); render();
    };
    el.querySelectorAll('[data-rmfld]').forEach((b) => b.onclick = () => { form.fields.splice(+b.dataset.rmfld, 1); render(); });
    el.querySelector('#b_save').onclick = async () => {
      try {
        const up = await api.updateForm(formId, { title: el.querySelector('#b_title').value.trim(), description: el.querySelector('#b_desc').value, published: el.querySelector('#b_pub').checked, fields: form.fields });
        Object.assign(form, up); toast('Form saved'); render();
      } catch (err) { toast(err.message); }
    };
  }

  render();
  return el;
}
