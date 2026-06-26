import { state, setTheme, setSidebarMode, setSidebarWidth, navigate, bus } from '../store.js';
import { node, esc, toast } from '../util.js';
import { api } from '../api.js';

export async function settingsView() {
  const el = node(`<div class="page" style="max-width:720px"></div>`);

  el.innerHTML = `
    <h1 class="h1" style="margin-bottom:18px">Settings</h1>

    <div class="card" style="padding:18px;margin-bottom:16px">
      <h2 class="h2">Sidebar behaviour</h2>
      <div class="muted" style="font-size:13px;margin-bottom:12px">Choose how the left sidebar behaves.</div>
      <label class="opt"><input type="radio" name="sbmode" value="pinned" ${state.sidebarMode === 'pinned' ? 'checked' : ''}>
        <div><b>Pinned</b><div class="muted" style="font-size:12.5px">Stays open or collapsed. Toggle it with the button on the bar, and set its width below.</div></div></label>
      <label class="opt"><input type="radio" name="sbmode" value="hover" ${state.sidebarMode === 'hover' ? 'checked' : ''}>
        <div><b>Hover to open</b><div class="muted" style="font-size:12.5px">Shows a thin icon rail; expands while your mouse is over it and collapses when you move away.</div></div></label>
      <div id="widthBlock" style="margin-top:14px;${state.sidebarMode === 'pinned' ? '' : 'display:none'}">
        <label style="font-size:12.5px;font-weight:600;color:var(--text-2)">Sidebar width — <span id="wval">${state.sidebarWidth}</span>px</label>
        <input type="range" id="wrange" min="200" max="360" step="4" value="${state.sidebarWidth}" style="width:100%;margin-top:6px">
      </div>
    </div>

    <div class="card" style="padding:18px;margin-bottom:16px">
      <h2 class="h2">Appearance</h2>
      <div class="between"><div><b>Theme</b><div class="muted" style="font-size:12.5px">Light or dark — your choice is remembered.</div></div>
        <div class="seg"><button data-theme="light" class="${state.theme === 'light' ? 'active' : ''}">☀️ Light</button><button data-theme="dark" class="${state.theme === 'dark' ? 'active' : ''}">🌙 Dark</button></div></div>
    </div>

    <div class="card" style="padding:18px;margin-bottom:16px">
      <h2 class="h2">Account</h2>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="btn" id="viewProfile">View my profile</button>
        <button class="btn" id="switchUser">Switch demo user</button>
        <button class="btn" id="resetData">Reset demo data</button>
        <button class="btn btn-danger" id="logout">Log out</button>
      </div>
    </div>

    <div class="card" style="padding:18px">
      <h2 class="h2">📧 Email invites (EmailJS)</h2>
      <div class="muted" style="font-size:13px;margin-bottom:14px">Connect EmailJS to send real invitation emails when you invite someone to a project — free, no server needed.</div>
      <div style="background:var(--primary-soft);border:1px solid rgba(99,102,241,.25);border-radius:8px;padding:14px;margin-bottom:14px;font-size:12.5px">
        <b style="display:block;margin-bottom:8px">Setup in 3 steps</b>
        <div style="display:flex;gap:8px;margin-bottom:6px"><span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0">1</span><span style="color:var(--text-2)">Go to <a href="https://emailjs.com" target="_blank" style="color:var(--primary)">emailjs.com</a>, create a free account, connect Gmail or Outlook under <b>Email Services</b>, and copy your <b>Service ID</b>.</span></div>
        <div style="display:flex;gap:8px;margin-bottom:6px"><span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0">2</span><span style="color:var(--text-2)">Create an <b>Email Template</b> using variables: <code style="background:var(--bg-2);padding:1px 4px;border-radius:3px">{{to_email}}</code> <code style="background:var(--bg-2);padding:1px 4px;border-radius:3px">{{to_name}}</code> <code style="background:var(--bg-2);padding:1px 4px;border-radius:3px">{{project_name}}</code> <code style="background:var(--bg-2);padding:1px 4px;border-radius:3px">{{role}}</code> <code style="background:var(--bg-2);padding:1px 4px;border-radius:3px">{{invite_link}}</code>. Copy your <b>Template ID</b>.</span></div>
        <div style="display:flex;gap:8px"><span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0">3</span><span style="color:var(--text-2)">Go to <b>Account → API Keys</b>, copy your <b>Public Key</b>, paste all three below, and click Save.</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:12px">
        <div><label class="form-label">Public Key</label><input class="input" id="ejs-pubkey" placeholder="user_xxxxxxxxxxxx"></div>
        <div><label class="form-label">Service ID</label><input class="input" id="ejs-svc" placeholder="service_xxxxxxxx"></div>
        <div><label class="form-label">Template ID</label><input class="input" id="ejs-tmpl" placeholder="template_xxxxxxxx"></div>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <button class="btn btn-primary" id="ejsSave">Save email config</button>
        <span id="ejs-status" style="font-size:12.5px;color:var(--text-2)"></span>
      </div>
    </div>`;

  el.querySelectorAll('[name=sbmode]').forEach((r) => r.onchange = () => {
    setSidebarMode(r.value);
    el.querySelector('#widthBlock').style.display = r.value === 'pinned' ? '' : 'none';
    bus.render();
    toast(`Sidebar set to ${r.value} mode`);
  });
  const range = el.querySelector('#wrange');
  range.oninput = () => { el.querySelector('#wval').textContent = range.value; setSidebarWidth(parseInt(range.value, 10)); };

  el.querySelectorAll('[data-theme]').forEach((b) => b.onclick = () => { setTheme(b.dataset.theme); bus.render(); });
  // Populate EmailJS fields from localStorage
  const ejsPubkey = localStorage.getItem('nx_ejs_pubkey') || '';
  el.querySelector('#ejs-pubkey').value = ejsPubkey;
  el.querySelector('#ejs-svc').value   = localStorage.getItem('nx_ejs_svc')    || '';
  el.querySelector('#ejs-tmpl').value  = localStorage.getItem('nx_ejs_tmpl')   || '';
  const ejsStatus = el.querySelector('#ejs-status');
  ejsStatus.innerHTML = ejsPubkey
    ? '<span style="color:var(--green,#16a34a)">✓ EmailJS configured — real emails will be sent</span>'
    : 'Not configured yet — invites will be recorded locally only';

  el.querySelector('#ejsSave').onclick = () => {
    const pubkey = el.querySelector('#ejs-pubkey').value.trim();
    const svcId  = el.querySelector('#ejs-svc').value.trim();
    const tmplId = el.querySelector('#ejs-tmpl').value.trim();
    localStorage.setItem('nx_ejs_pubkey', pubkey);
    localStorage.setItem('nx_ejs_svc',    svcId);
    localStorage.setItem('nx_ejs_tmpl',   tmplId);
    if (pubkey) {
      try { window.emailjs?.init(pubkey); } catch (e) { /* will fail gracefully if not loaded */ }
      ejsStatus.innerHTML = '<span style="color:var(--green,#16a34a)">✓ EmailJS configured — real emails will be sent</span>';
      toast('EmailJS configured ✓');
    } else {
      ejsStatus.textContent = 'Not configured yet — invites will be recorded locally only';
      toast('Email config cleared');
    }
  };

  el.querySelector('#viewProfile').onclick = () => navigate(`/u/${state.me.id}`);
  el.querySelector('#resetData').onclick = async () => { if (confirm('Reset all demo data to the original sample?')) { await api.reset(); location.reload(); } };
  el.querySelector('#logout').onclick = async () => { await api.logout(); location.reload(); };
  el.querySelector('#switchUser').onclick = (e) => import('../util.js').then(({ openMenu }) => openMenu(e.currentTarget, state.users.map((u) => ({
    icon: u.id === state.me.id ? '✅' : '👤', label: u.name, onClick: async () => { await api.switchUser(u.id); location.reload(); },
  }))));
  return el;
}
