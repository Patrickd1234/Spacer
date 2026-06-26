import { state } from '../store.js';
import { node, esc, toast } from '../util.js';
import { api } from '../api.js';

// Full-screen login / signup. Rendered when there is no session.
export function renderAuth(appEl, departments) {
  let mode = 'login';
  const el = node(`<div class="auth-wrap"></div>`);
  appEl.innerHTML = '';
  appEl.appendChild(el);

  function paint() {
    const deptOptions = departments.map((d) => `<option value="${d.id}">${d.icon} ${esc(d.name)}${d.openJoin ? ' — open to join' : ' — needs approval'}</option>`).join('');
    el.innerHTML = `
      <div class="auth-card">
        <div class="auth-brand"><span class="ws-badge" style="background:var(--primary);width:38px;height:38px;font-size:20px">🟣</span><div><div style="font-weight:800;font-size:20px">Nexus</div><div class="muted" style="font-size:12.5px">Projects, people and progress in one place</div></div></div>
        <div class="seg" style="width:100%;margin:18px 0">
          <button data-m="login" class="${mode === 'login' ? 'active' : ''}" style="flex:1">Log in</button>
          <button data-m="signup" class="${mode === 'signup' ? 'active' : ''}" style="flex:1">Sign up</button>
        </div>
        ${mode === 'login' ? `
          <div class="field"><label>Email</label><input class="input" id="a_email" type="email" placeholder="you@company.com" autofocus></div>
          <div class="field"><label>Password</label><input class="input" id="a_pw" type="password" placeholder="••••••••"></div>
          <button class="btn btn-primary" id="a_go" style="width:100%;justify-content:center;margin-top:6px">Log in</button>
          <div class="muted" style="font-size:12px;margin-top:14px;text-align:center">Demo account: <b>ada@nexus.dev</b> / <b>nexus</b><br>(try grace@, maya@, tariq@ — all password <b>nexus</b>)</div>
        ` : `
          <div class="field"><label>Full name</label><input class="input" id="a_name" placeholder="Jane Doe" autofocus></div>
          <div class="field"><label>Email</label><input class="input" id="a_email" type="email" placeholder="you@company.com"></div>
          <div class="field"><label>Password</label><input class="input" id="a_pw" type="password" placeholder="choose a password"></div>
          <div class="field"><label>Department to join</label><select class="input" id="a_dept">${deptOptions}</select>
            <div class="muted" style="font-size:11.5px;margin-top:4px">Open departments let you in right away. Others send a request to the department head for approval.</div></div>
          <button class="btn btn-primary" id="a_go" style="width:100%;justify-content:center;margin-top:6px">Create account</button>
        `}
      </div>`;

    el.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mode = b.dataset.m; paint(); });
    const go = el.querySelector('#a_go');
    const submit = async () => {
      go.disabled = true;
      try {
        if (mode === 'login') {
          await api.login(el.querySelector('#a_email').value, el.querySelector('#a_pw').value);
        } else {
          const r = await api.signup({
            name: el.querySelector('#a_name').value,
            email: el.querySelector('#a_email').value,
            password: el.querySelector('#a_pw').value,
            departmentId: el.querySelector('#a_dept').value,
          });
          if (r.pendingDepartment) toast(`Request to join ${r.pendingDepartment} sent for approval`);
        }
        location.reload();
      } catch (err) { toast(err.message); go.disabled = false; }
    };
    go.onclick = submit;
    el.querySelectorAll('input').forEach((i) => i.onkeydown = (e) => { if (e.key === 'Enter') submit(); });
  }
  paint();
}
