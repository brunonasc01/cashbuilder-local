/* ==========================================================================
   UI helpers: toast, dialogs, tooltip
   ========================================================================== */
function toast(msg, { type = '', undo: withUndo = false } = {}) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button type="button">Desfazer</button>' : ''}`;
  if (withUndo) el.querySelector('button').onclick = () => { el.remove(); undo(); };
  $('#toasts').append(el);
  setTimeout(() => el.remove(), withUndo ? 6000 : 3800);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}

function ask(msg, { title = 'Confirmar', ok = 'Confirmar', danger = false, options = null } = {}) {
  return new Promise((resolve) => {
    const d = $('#cfm');
    const buttons = options
      ? options.map((o) => `<button class="btn ${o.cls || ''}" value="${esc(o.value)}">${esc(o.label)}</button>`).join('')
      : `<button class="btn ${danger ? 'danger' : 'primary'}" value="ok">${esc(ok)}</button>`;
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(msg)}</p><footer><button class="btn ghost" value="">Cancelar</button>${buttons}</footer></form>`;
    d.returnValue = '';
    d.onclose = () => { const v = d.returnValue; resolve(options ? v || null : v === 'ok'); };
    d.showModal();
  });
}

function askPassword(title, msg, confirmField = false) {
  return new Promise((resolve) => {
    const d = $('#cfm');
    d.innerHTML = `<form method="dialog" class="stack"><h2>${esc(title)}</h2><p>${esc(msg)}</p>
      <label class="field"><span>Senha</span><input class="input" type="password" name="p" required minlength="${confirmField ? 6 : 1}" autocomplete="${confirmField ? 'new-password' : 'current-password'}" autofocus></label>
      ${confirmField ? '<label class="field"><span>Confirme a senha</span><input class="input" type="password" name="p2" required autocomplete="new-password"></label>' : ''}
      <footer><button class="btn ghost" type="button" data-cancel>Cancelar</button><button class="btn primary" value="ok">Continuar</button></footer></form>`;
    const f = d.querySelector('form');
    let result = null;
    f.onsubmit = (e) => {
      e.preventDefault();
      if (confirmField && f.p.value !== f.p2.value) { f.p2.setCustomValidity('As senhas não conferem.'); f.p2.reportValidity(); return; }
      result = f.p.value; d.close();
    };
    if (confirmField) f.p2.oninput = () => f.p2.setCustomValidity('');
    f.querySelector('[data-cancel]').onclick = () => d.close();
    d.onclose = () => resolve(result);
    d.showModal();
  });
}

/** Abre um formulário no diálogo principal. onSubmit recebe (form) e retorna false para manter aberto. */
function openForm({ title, body, submit = 'Salvar', onSubmit, extra = '', cls = '' }) {
  const d = $('#dlg');
  d.className = cls;
  d.innerHTML = `<form class="dlg-form" novalidate>
    <header><h2 id="dlg-title">${title}</h2><button type="button" class="icon-btn" data-close aria-label="Fechar"><svg><use href="#i-x"/></svg></button></header>
    <div class="dlg-body">${body}</div>
    <footer>${extra}<span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" type="submit">${submit}</button></footer>
  </form>`;
  const f = d.querySelector('form');
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!f.checkValidity()) { f.reportValidity(); return; }
    if (onSubmit(f) !== false) d.close();
  });
  $$('[data-close]', d).forEach((b) => (b.onclick = () => d.close()));
  d.showModal();
  (f.querySelector('[autofocus]') || f.querySelector('input, select'))?.focus();
  return f;
}

const tip = $('#tip');
document.addEventListener('pointermove', (e) => {
  const t = e.target.closest?.('[data-tip]');
  if (!t) { tip.classList.remove('on'); return; }
  tip.innerHTML = t.dataset.tip;
  tip.classList.add('on');
  const r = tip.getBoundingClientRect();
  let x = e.clientX + 14, y = e.clientY + 14;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
});
