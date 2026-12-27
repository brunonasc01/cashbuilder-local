/* ==========================================================================
   State
   ========================================================================== */
let db = emptyDb();
const prefs = Object.assign({ theme: 'auto', lastOrigem: null }, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'));
const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));

const ui = {
  view: 'painel',
  month: ymOf(todayISO()),
  f: { tipo: 'todos', q: '', origem: '', tag: '', status: '' },
  sort: { key: 'data', dir: -1 },
  page: 1,
  cardSel: null,
  faturaSel: null,
  faturaSort: { key: 'data', dir: -1 },
};

/* Persistência: localStorage (sempre) + arquivo vinculado (File System Access API) quando houver. */
const session = { handle: null, needsReconnect: false, fileError: null, savedAt: null, dirty: false, key: null, salt: null };
const undoStack = [];
