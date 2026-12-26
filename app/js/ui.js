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

/* Troca o valor de um campo com máscara sem perder a posição do cursor, contada a partir do fim. */
function setMasked(el, value) {
  const right = el.value.length - (el.selectionEnd ?? el.value.length);
  el.value = value;
  const pos = Math.max(0, value.length - right);
  if (document.activeElement === el) el.setSelectionRange(pos, pos);
}

/* Campos de dinheiro (data-money): os dígitos entram pelos centavos, como em maquininha de cartão.
   data-money="neg" aceita valor negativo. */
function maskMoney(el, deleting) {
  const minus = el.dataset.money === 'neg' && el.value.includes('-') ? '-' : '';
  const digits = el.value.replace(/\D/g, '').slice(0, 13);
  const cents = Number(digits);
  setMasked(el, minus + (cents || (digits && !deleting) ? moneyPlain(cents) : ''));
}

/* Campo de data em dd/mm/aaaa. O input nativo exibe a data no idioma do navegador, por isso fica oculto:
   ele guarda o valor ISO (form[name].value) e abre o calendário. Ao alterá-lo por código, dispare "change". */
function dateField(name, iso) {
  return `<span class="data-campo"><input class="input" data-date inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" maxlength="10" required value="${fmtDate(iso)}">
    <input type="date" name="${name}" value="${iso}" tabindex="-1" aria-hidden="true">
    <button type="button" class="icon-btn" data-cal aria-label="Abrir calendário"><svg><use href="#i-cal"/></svg></button></span>`;
}
function syncDate(el) {
  const native = el.parentElement.querySelector('[type=date]');
  const iso = parseDateBR(el.value);
  el.setCustomValidity(iso || !el.value ? '' : 'Informe uma data válida no formato dd/mm/aaaa.');
  if (native.value === (iso || '')) return;
  native.value = iso || '';
  if (iso) native.dispatchEvent(new Event('change', { bubbles: true }));
}
function maskDate(el) {
  const s = el.value.replace(/^(\d)\//, '0$1/').replace(/^(\d\d)\/(\d)\//, '$1/0$2/');
  const d = s.replace(/\D/g, '').slice(0, 8);
  setMasked(el, [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/'));
  syncDate(el);
}

/* Fase de captura: a máscara roda antes dos ouvintes dos formulários. */
document.addEventListener('input', (e) => {
  if (e.target.matches('[data-money]')) maskMoney(e.target, e.inputType?.startsWith('delete'));
  else if (e.target.matches('[data-date]')) maskDate(e.target);
}, true);
document.addEventListener('paste', (e) => {
  const el = e.target;
  if (!el.matches?.('[data-money], [data-date]')) return;
  e.preventDefault();
  const text = e.clipboardData.getData('text').trim();
  if (el.matches('[data-money]')) {
    const v = parseMoney(text);
    if (!v) return;
    el.value = moneyPlain(el.dataset.money === 'neg' ? v : Math.abs(v));
  } else el.value = /^\d{4}-\d{2}-\d{2}$/.test(text) ? fmtDate(text) : text;
  el.setSelectionRange(el.value.length, el.value.length);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches('[data-money]')) e.target.select();
});
document.addEventListener('focusout', (e) => {
  const el = e.target;
  // Ano com dois dígitos: 25/12/26 vira 25/12/2026
  if (el.matches('[data-date]') && /^\d\d\/\d\d\/\d\d$/.test(el.value)) { el.value = el.value.replace(/(\d\d)$/, '20$1'); syncDate(el); }
});
document.addEventListener('change', (e) => {
  if (!e.target.matches('.data-campo [type=date]')) return;
  const el = e.target.parentElement.querySelector('[data-date]');
  if (el !== document.activeElement) { el.value = fmtDate(e.target.value); el.setCustomValidity(''); }
});
document.addEventListener('keydown', (e) => {
  if (!e.target.matches('[data-date]') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const iso = parseDateBR(e.target.value);
  if (!iso) return;
  e.preventDefault();
  e.target.value = fmtDate(addDaysISO(iso, e.key === 'ArrowUp' ? 1 : -1));
  syncDate(e.target);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cal]');
  if (!b) return;
  e.preventDefault();
  const native = b.parentElement.querySelector('[type=date]');
  try { native.showPicker(); } catch { b.parentElement.querySelector('[data-date]').focus(); }
});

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
