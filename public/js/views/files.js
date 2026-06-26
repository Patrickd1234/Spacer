import { node, esc, avatar, relTime, toast } from '../util.js';
import { state, navigate } from '../store.js';
import { api } from '../api.js';

const fileIcon = (type = '', name = '') => {
  const t = (type + name).toLowerCase();
  if (t.includes('image') || /\.(png|jpe?g|gif|svg|webp)$/.test(t)) return '🖼️';
  if (t.includes('pdf')) return '📕';
  if (/\.(zip|rar|7z)$/.test(t)) return '🗜️';
  if (/\.(doc|docx)$/.test(t)) return '📄';
  if (/\.(xls|xlsx|csv)$/.test(t)) return '📊';
  if (t.includes('text') || /\.(txt|md)$/.test(t)) return '📝';
  return '📎';
};
const fmtSize = (b) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`;

export async function filesView(projectId) {
  const el = node(`<div class="page"></div>`);

  async function load() {
    const files = await api.files(projectId);
    el.innerHTML = `
      <div class="between" style="margin-bottom:16px">
        <div><h1 class="h1">📁 Files</h1><div class="muted">Shared files for this project. Max 3&nbsp;MB each (demo).</div></div>
        <label class="btn btn-primary" style="cursor:pointer">⬆ Upload file<input type="file" id="fileInput" hidden></label>
      </div>
      <div id="dropZone" class="dropzone">Drag &amp; drop files here, or use the upload button</div>
      ${files.length ? `<div class="file-grid" style="margin-top:16px">${files.map(fileRow).join('')}</div>`
        : `<div class="empty" style="margin-top:16px"><div class="em">📂</div><div class="t">No files yet</div><div>Upload a brief, a spec, a mockup — anything the team needs.</div></div>`}`;

    el.querySelector('#fileInput').onchange = (e) => upload(e.target.files);
    const dz = el.querySelector('#dropZone');
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('over'); upload(e.dataTransfer.files); };
    el.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (confirm('Delete this file?')) { try { await api.deleteFile(b.dataset.del); load(); } catch (err) { toast(err.message); } } });
    el.querySelectorAll('[data-issue]').forEach((b) => b.onclick = (e) => { e.preventDefault(); navigate(state.route.path, { issue: b.dataset.issue }); });
  }

  function fileRow(f) {
    return `
      <div class="card file-card">
        <div style="font-size:26px">${fileIcon(f.type, f.name)}</div>
        <div style="flex:1;min-width:0">
          <a href="/api/files/${f.id}/download" target="_blank" style="font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block">${esc(f.name)}</a>
          <div class="muted" style="font-size:12px">${fmtSize(f.size)} · ${esc(f.uploader?.name || '')} · ${relTime(f.createdAt)}
            ${f.issue ? ` · <a href="#" data-issue="${f.issue.id}" class="file-task-badge" title="${esc(f.issue.title)}">📎 ${esc(f.issue.key)}</a>` : ''}</div>
        </div>
        <a class="icon-btn" href="/api/files/${f.id}/download" target="_blank" title="Download">⬇</a>
        <button class="icon-btn" data-del="${f.id}" title="Delete">🗑</button>
      </div>`;
  }

  async function upload(fileList) {
    for (const file of fileList) {
      if (file.size > 3 * 1024 * 1024) { toast(`${file.name} is too large (max 3 MB)`); continue; }
      try {
        const dataBase64 = await toBase64(file);
        await api.uploadFile(projectId, { name: file.name, type: file.type, dataBase64 });
        toast(`Uploaded ${file.name}`);
      } catch (err) { toast(err.message); }
    }
    load();
  }

  await load();
  return el;
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]); // strip the data: prefix
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
