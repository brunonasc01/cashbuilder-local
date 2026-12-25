/* ---------- Criptografia opcional (AES-GCM + PBKDF2, WebCrypto nativo) ---------- */
const PBKDF2_ITER = 310000;
function b64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(pass, salt, iter = PBKDF2_ITER) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptDb(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, session.key, new TextEncoder().encode(JSON.stringify(obj)));
  return { cashbuilder: 'enc-v1', kdf: 'PBKDF2-SHA256', iter: PBKDF2_ITER, salt: b64(session.salt), iv: b64(iv), data: b64(ct) };
}
async function decryptEnvelope(env, pass) {
  const salt = unb64(env.salt);
  const key = await deriveKey(pass, salt, env.iter);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.data));
  return { obj: JSON.parse(new TextDecoder().decode(pt)), key, salt };
}
async function setPassword(pass) {
  if (!pass) { session.key = null; session.salt = null; }
  else { session.salt = crypto.getRandomValues(new Uint8Array(16)); session.key = await deriveKey(pass, session.salt); }
  await persist();
  render();
}

/** Lê qualquer formato aceito: v2, v2 criptografado ou v1 (app Vue atual). */
async function parseAny(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('O arquivo não contém um JSON válido.'); }
  if (raw && raw.cashbuilder === 'enc-v1') {
    if (!CRYPTO_SUPPORTED) throw new Error('Este navegador não oferece criptografia (WebCrypto).');
    for (;;) {
      const pass = await askPassword('Arquivo protegido', 'Digite a senha deste arquivo.');
      if (pass === null) return null;
      try {
        const { obj, key, salt } = await decryptEnvelope(raw, pass);
        session.key = key; session.salt = salt;
        return normalizeDb(obj);
      } catch { toast('Senha incorreta.', { type: 'error' }); }
    }
  }
  if (raw && Array.isArray(raw.accounts) && Array.isArray(raw.transactions)) {
    toast('Arquivo do CashBuilder 1.0 detectado e convertido.');
    return migrateV1(raw);
  }
  return normalizeDb(raw);
}

function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function exportBackup() {
  download(`cashbuilder-backup-${todayISO()}.json`, await serialize(true));
  toast(session.key ? 'Backup criptografado baixado.' : 'Backup baixado.');
}
function importBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const data = await parseAny(await file.text());
      if (!data) return;
      if (hasData() && !(await ask('Os dados atuais serão substituídos pelo backup. Você pode desfazer com Ctrl+Z.', { title: 'Importar backup', ok: 'Importar' }))) return;
      mutate(() => { db = data; }, `Backup "${file.name}" importado.`);
    } catch (e) { toast(e.message, { type: 'error' }); }
  };
  input.click();
}
function csvCell(v) { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function exportCsv(rows) {
  const head = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta/Cartão', 'Fatura', 'Valor', 'Pago', 'Tags'];
  const lines = rows.map((t) => [fmtDate(t.data), t.tipo, descLabel(t), txCatNome(t), origemNome(t), t.fatura || '', moneyPlain(t.tipo === 'receita' || t.tipo === 'transferencia' ? t.valor : -t.valor), t.pago ? 'sim' : 'não', (t.tags || []).join(' ')].map(csvCell).join(';'));
  download(`cashbuilder-lancamentos-${todayISO()}.csv`, '\ufeff' + [head.join(';'), ...lines].join('\r\n'), 'text/csv');
}
