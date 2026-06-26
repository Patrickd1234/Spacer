import { node } from '../util.js';

// Generic confirm-style modal.
// - onConfirm(rootEl): standard confirm mode — return false to keep open.
// - footHtml + noDefaultFoot + onMount: wizard/custom mode — caller owns the footer & wiring.
export function modal({ title, bodyHtml, confirmLabel = 'Save', onConfirm, danger = false,
  footHtml, noDefaultFoot = false, onMount }) {
  const foot = noDefaultFoot
    ? `<div class="modal-foot" style="display:flex;align-items:center;gap:8px">${footHtml || ''}</div>`
    : `<div class="modal-foot"><button class="btn btn-ghost" data-x>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${confirmLabel}</button></div>`;

  const root = node(`
    <div class="modal">
      <div class="modal-card">
        <div class="modal-head">${title}<button class="modal-close" data-x style="margin-left:auto;background:none;border:none;cursor:pointer;font-size:16px;color:var(--text-2)">✕</button></div>
        <div class="modal-body">${bodyHtml}</div>
        ${foot}
      </div>
    </div>`);
  const close = () => root.remove();
  root.querySelectorAll('[data-x]').forEach((b) => b.onclick = close);
  root.querySelector('.modal-close').onclick = close;
  root.onclick = (e) => { if (e.target === root) close(); };
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
  });
  if (!noDefaultFoot && onConfirm) {
    const ok = root.querySelector('[data-ok]');
    ok.onclick = async () => {
      ok.disabled = true;
      try { const r = await onConfirm(root); if (r !== false) close(); }
      catch (err) { import('../util.js').then(({ toast }) => toast(err.message)); }
      finally { ok.disabled = false; }
    };
  }
  document.body.appendChild(root);
  setTimeout(() => root.querySelector('input,textarea,select')?.focus(), 30);
  onMount?.(root);
  return root;
}
