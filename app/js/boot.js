/* ==========================================================================
   Boot
   ========================================================================== */
async function unlockScreen(env) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'lock';
    wrap.innerHTML = `<form><div style="font-size:2.6rem">🔒</div><h1>CashBuilder</h1><p class="muted">Seus dados estão protegidos. Digite a senha para abrir.</p>
      <label class="field" style="text-align:left"><span>Senha</span><input class="input" type="password" name="p" required autofocus autocomplete="current-password"></label>
      <button class="btn primary">Abrir</button><p class="small" data-err role="alert" style="color:var(--neg)"></p>
      <button type="button" class="btn ghost sm" data-reset>Esqueci a senha (começar do zero)</button></form>`;
    document.body.append(wrap);
    const f = wrap.querySelector('form');
    f.p.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const { obj, key, salt } = await decryptEnvelope(env, f.p.value);
        session.key = key; session.salt = salt;
        wrap.remove();
        resolve(normalizeDb(obj));
      } catch { f.querySelector('[data-err]').textContent = 'Senha incorreta.'; f.p.select(); }
    };
    wrap.querySelector('[data-reset]').onclick = async () => {
      if (await ask('Os dados criptografados deste navegador serão descartados. Backups e arquivos continuam onde estão.', { title: 'Começar do zero', ok: 'Descartar', danger: true })) {
        localStorage.removeItem(STORAGE_KEY); wrap.remove(); resolve(emptyDb());
      }
    };
  });
}

(async function boot() {
  applyTheme();
  $('#app-version').textContent = `CashBuilder v${APP_VERSION}`;
  updateStatus();
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      const raw = JSON.parse(stored);
      db = raw.cashbuilder === 'enc-v1' ? await unlockScreen(raw) : normalizeDb(raw);
    } catch (e) {
      toast('Não foi possível ler os dados salvos: ' + e.message, { type: 'error' });
    }
  }
  route();
  if (FS_SUPPORTED) {
    try {
      const h = await kv.get('handle');
      if (h) { session.handle = h; await syncWithHandle(false); }
    } catch { /* IndexedDB indisponível: segue só com localStorage */ }
  }
  updateStatus();
})();
