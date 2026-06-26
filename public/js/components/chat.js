import { state, bus } from '../store.js';
import { node, esc, avatar, relTime, toast } from '../util.js';
import { api } from '../api.js';

const fmtSize = (b) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`;
function toBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// Floating 1:1 chat for messaging one person — opened from the Inbox people
// search, a "message" notification, or the Message button on a profile.
// Supports plain text, a freshly uploaded file, or a file already shared in a
// project's Files tab.
export function openChat(user) {
  if (!user || user.id === state.me.id) return;
  let messages = [];
  let staged = null; // { kind:'upload', name, type, size, dataBase64 } | { kind:'file', id, name, size }

  const root = node(`<div class="modal">
    <div class="modal-card chat-card">
      <div class="msg-head" style="justify-content:space-between">
        <span class="row" style="gap:8px">${avatar(user)} <b>${esc(user.name)}</b> <span class="muted" style="font-size:12px">· ${esc(user.title || 'Member')}</span></span>
        <button class="icon-btn" data-x title="Close">✕</button>
      </div>
      <div class="msg-scroll" id="chatScroll"><div class="muted" style="margin:auto">Loading…</div></div>
      <div class="msg-compose">
        <div id="chatStaged"></div>
        <div class="msg-compose-row">
          <button class="icon-btn" id="chatUpload" title="Attach a file">📎</button>
          <button class="icon-btn" id="chatFromFiles" title="Send a file from a project">🗂</button>
          <textarea id="chatText" rows="1" placeholder="Write a message…"></textarea>
          <button class="btn btn-primary btn-sm" id="chatSend">Send</button>
        </div>
      </div>
      <input type="file" id="chatFileInput" hidden>
    </div></div>`);

  const close = () => { root.remove(); document.removeEventListener('keydown', onKey); };
  function onKey(e) { if (e.key === 'Escape') close(); }
  root.onclick = (e) => { if (e.target === root) close(); };
  root.querySelector('[data-x]').onclick = close;
  document.addEventListener('keydown', onKey);

  const scroll = root.querySelector('#chatScroll');

  function bubble(m) {
    const mine = m.fromId === state.me.id;
    const fileChip = m.file
      ? `<a class="msg-file" href="/api/files/${m.file.id}/download" target="_blank">📎 ${esc(m.file.name)} <span class="muted">· ${fmtSize(m.file.size)}</span></a>`
      : '';
    return `<div class="msg-bubble-row ${mine ? 'mine' : ''}"><div class="msg-bubble">
      ${m.body ? `<div>${esc(m.body).replace(/\n/g, '<br>')}</div>` : ''}${fileChip}
      <div class="msg-time">${relTime(m.createdAt)}</div></div></div>`;
  }
  function renderMessages() {
    scroll.innerHTML = messages.length ? messages.map(bubble).join('')
      : `<div class="muted" style="margin:auto;text-align:center;font-size:13px">No messages yet — say hi 👋</div>`;
    scroll.scrollTop = scroll.scrollHeight;
  }

  function renderStaged() {
    const row = root.querySelector('#chatStaged');
    if (!staged) { row.innerHTML = ''; return; }
    row.innerHTML = `<div class="msg-staged">📎 ${esc(staged.name)} <span class="muted">· ${fmtSize(staged.size)}</span>
      <button class="icon-btn" id="chatStagedX" title="Remove">✕</button></div>`;
    row.querySelector('#chatStagedX').onclick = () => { staged = null; renderStaged(); };
  }

  async function loadThread() {
    const data = await api.messages();
    const t = data.threads.find((x) => x.user.id === user.id);
    messages = t ? t.messages : [];
    renderMessages();
    if (t && t.unread > 0) { await api.readMessages(user.id); bus.refreshUnread?.(); }
  }

  async function send() {
    const ta = root.querySelector('#chatText');
    const body = ta.value.trim();
    if (!body && !staged) { toast('Write a message or attach a file'); return; }
    const btn = root.querySelector('#chatSend');
    btn.disabled = true;
    try {
      const opts = staged?.kind === 'upload' ? { file: { name: staged.name, type: staged.type, dataBase64: staged.dataBase64 } }
        : staged?.kind === 'file' ? { fileId: staged.id } : {};
      const m = await api.sendMessage(user.id, body, opts);
      messages.push(m);
      ta.value = ''; staged = null; renderStaged(); renderMessages();
      bus.refreshUnread?.();
    } catch (err) { toast(err.message); }
    finally { btn.disabled = false; }
  }

  async function pickProjectFile() {
    let files = [];
    try { files = await api.shareableFiles(); } catch (err) { toast(err.message); return; }
    if (!files.length) { toast('No project files to share yet'); return; }
    const overlay = node(`<div class="modal"><div class="modal-card" style="width:460px;max-width:100%">
      <div class="modal-head">Send a file from a project</div>
      <div class="modal-body" style="max-height:50vh;overflow:auto;padding:6px">
        ${files.map((f) => `<div class="list-row" data-pick="${f.id}" style="cursor:pointer">
          <span class="ttl">📎 ${esc(f.name)}</span>
          <span class="muted" style="font-size:12px;white-space:nowrap">${esc(f.projectKey || f.projectName || '')} · ${fmtSize(f.size)}</span></div>`).join('')}
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" data-x>Cancel</button></div></div></div>`);
    const shut = () => overlay.remove();
    overlay.onclick = (e) => { if (e.target === overlay) shut(); };
    overlay.querySelector('[data-x]').onclick = shut;
    overlay.querySelectorAll('[data-pick]').forEach((r) => r.onclick = () => {
      const f = files.find((x) => x.id === r.dataset.pick);
      staged = { kind: 'file', id: f.id, name: f.name, size: f.size };
      shut(); renderStaged();
    });
    document.body.appendChild(overlay);
  }

  root.querySelector('#chatFileInput').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 3 * 1024 * 1024) { toast(`${f.name} is too large (max 3 MB)`); return; }
    staged = { kind: 'upload', name: f.name, type: f.type, size: f.size, dataBase64: await toBase64(f) };
    renderStaged();
  };
  root.querySelector('#chatUpload').onclick = () => root.querySelector('#chatFileInput').click();
  root.querySelector('#chatFromFiles').onclick = pickProjectFile;
  const ta = root.querySelector('#chatText');
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  root.querySelector('#chatSend').onclick = send;

  document.body.appendChild(root);
  setTimeout(() => ta.focus(), 30);
  loadThread();
}
