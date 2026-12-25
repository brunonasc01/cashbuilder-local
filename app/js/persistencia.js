/* ==========================================================================
   Mutations, undo and persistence
   ========================================================================== */
function snapshot() {
  undoStack.push(JSON.stringify(db));
  if (undoStack.length > 40) undoStack.shift();
}
function mutate(fn, msg) {
  snapshot();
  fn();
  commit();
  if (msg) toast(msg, { undo: true });
}
function undo() {
  if (!undoStack.length) return toast('Nada para desfazer.');
  db = JSON.parse(undoStack.pop());
  commit();
  toast('Alteração desfeita.');
}

let saveTimer = null;
function commit() {
  db.meta.atualizadoEm = nowISO();
  session.dirty = true;
  updateStatus();
  render();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 350);
}

async function serialize(pretty) {
  if (session.key) return JSON.stringify(await encryptDb(db), null, pretty ? 2 : 0);
  return JSON.stringify(db, null, pretty ? 2 : 0);
}

async function persist() {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(STORAGE_KEY, await serialize(false));
  } catch (e) {
    toast('Não foi possível salvar no navegador: ' + e.message, { type: 'error' });
  }
  if (session.handle && !session.needsReconnect) {
    try {
      const w = await session.handle.createWritable();
      await w.write(await serialize(true));
      await w.close();
      session.fileError = null;
    } catch (e) {
      session.fileError = e.message;
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') session.needsReconnect = true;
    }
  }
  session.savedAt = new Date();
  session.dirty = false;
  updateStatus();
}

/* IndexedDB: guarda o "handle" do arquivo vinculado entre sessões (localStorage não serializa handles). */
const kv = {
  _db: null,
  open() {
    return (this._db ??= new Promise((res, rej) => {
      const r = indexedDB.open('cashbuilder', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  },
  async run(mode, fn) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const q = fn(d.transaction('kv', mode).objectStore('kv'));
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  },
  get(k) { return this.run('readonly', (s) => s.get(k)); },
  set(k, v) { return this.run('readwrite', (s) => s.put(v, k)); },
  del(k) { return this.run('readwrite', (s) => s.delete(k)); },
};

const FS_SUPPORTED = 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;
const CRYPTO_SUPPORTED = !!(window.crypto && crypto.subtle);
const FILE_TYPES = [{ description: 'Dados do CashBuilder', accept: { 'application/json': ['.json'] } }];

async function linkNewFile() {
  try {
    const h = await showSaveFilePicker({ suggestedName: 'cashbuilder-dados.json', types: FILE_TYPES });
    session.handle = h; session.needsReconnect = false; session.fileError = null;
    await kv.set('handle', h);
    await persist();
    toast(`Pronto! Tudo será gravado em ${h.name}.`);
    render();
  } catch (e) { if (e.name !== 'AbortError') toast(e.message, { type: 'error' }); }
}

async function openLinkedFile() {
  try {
    const [h] = await showOpenFilePicker({ types: FILE_TYPES });
    const text = await (await h.getFile()).text();
    const data = text.trim() ? await parseAny(text) : null;
    if (data) {
      if (hasData() && !(await ask('Os dados deste navegador serão substituídos pelos do arquivo. Continuar?', { title: 'Abrir arquivo', ok: 'Substituir' }))) return;
      snapshot();
      db = data;
    }
    session.handle = h; session.needsReconnect = false; session.fileError = null;
    await kv.set('handle', h);
    commit();
    toast(`Arquivo ${h.name} vinculado.`);
  } catch (e) { if (e.name !== 'AbortError') toast(e.message, { type: 'error' }); }
}

/** Reconecta o arquivo salvo e fica com a versão mais recente (arquivo x navegador). */
async function syncWithHandle(requestPermission) {
  const h = session.handle;
  if (!h) return;
  try {
    let perm = await h.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted' && requestPermission) perm = await h.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') { session.needsReconnect = true; updateStatus(); return; }
    session.needsReconnect = false;
    const text = await (await h.getFile()).text();
    const fileDb = text.trim() ? await parseAny(text) : null;
    if (fileDb && fileDb.meta.atualizadoEm > db.meta.atualizadoEm) {
      db = fileDb;
      render();
      toast(`Dados atualizados a partir de ${h.name}.`);
    }
    await persist();
  } catch (e) {
    session.fileError = e.message;
    if (e.name === 'NotFoundError') toast(`O arquivo ${h.name} não foi encontrado. Vincule outro em Ajustes.`, { type: 'error' });
    updateStatus();
  }
}

async function unlinkFile() {
  session.handle = null; session.needsReconnect = false; session.fileError = null;
  await kv.del('handle');
  updateStatus(); render();
  toast('Arquivo desvinculado. Os dados continuam salvos neste navegador.');
}

const hasData = () => db.contas.length + db.cartoes.length + db.transacoes.length > 0;
