/* ==========================================================================
   Events
   ========================================================================== */
const ACTIONS = {
  month: (el) => { const d = Number(el.dataset.d); ui.month = d ? addYM(ui.month, d) : ymOf(todayISO()); ui.faturaSel = null; ui.page = 1; render(); },
  newTx: (el) => openTx({ tipo: el.dataset.tipo }),
  editTx: (el) => openTx({ id: el.dataset.id }),
  delTx: (el) => deleteTx(el.dataset.id),
  togglePago: (el) => {
    const t = db.transacoes.find((x) => x.id === el.dataset.id);
    if (t) mutate(() => { t.pago = el.checked; }, el.checked ? `“${t.descricao}” marcado como ${t.tipo === 'receita' ? 'recebido' : 'pago'}.` : null);
  },
  fTipo: (el) => { ui.f.tipo = el.dataset.v; ui.page = 1; render(); },
  sort: (el) => { const k = el.dataset.k; ui.sort = nextSort(ui.sort, k); $('#tx-list').innerHTML = txList(); $(`[data-act=sort][data-k=${k}]`)?.focus(); },
  page: (el) => { ui.page = Number(el.dataset.p); $('#tx-list').innerHTML = txList(); $('#tx-list').scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  clearFilters: () => { ui.f = { tipo: 'todos', q: '', origem: '', tag: '', status: '' }; render(); },
  csv: () => exportCsv(filteredTx().sort((a, b) => a.data.localeCompare(b.data))),
  csvAll: () => exportCsv([...db.transacoes].sort((a, b) => a.data.localeCompare(b.data))),
  newConta: () => openConta(),
  editConta: (el) => openConta(el.dataset.id),
  newCartao: () => openCartao(),
  editCartao: (el) => openCartao(el.dataset.id),
  selCard: (el) => { ui.cardSel = el.dataset.id; render(); },
  selFatura: (el) => { ui.faturaSel = el.dataset.k; render(); },
  sortFatura: (el) => {
    const k = el.dataset.k;
    ui.faturaSort = nextSort(ui.faturaSort, k);
    render();
    // No celular o cabeçalho da tabela fica oculto e o botão "Data" o substitui: foca o que estiver visível.
    $$(`[data-act=sortFatura][data-k=${k}]`).find((b) => b.offsetParent)?.focus({ preventScroll: true });
  },
  newCompra: () => {
    const card = getCartao(ui.cardSel), key = ui.faturaSel || ui.month;
    openTx({ tipo: 'despesa', preset: { origem: 'cartao:' + card.id, fatura: key } });
  },
  pagarFatura: () => openPagarFatura(false),
  abaterFatura: () => openPagarFatura(true),
  delPagamento: async (el) => {
    const p = db.transacoes.find((t) => t.id === el.dataset.id);
    if (!p) return;
    if (!(await ask(`Estornar ${money(p.valor)} de ${fmtDate(p.data)}? O valor volta para ${getConta(p.contaId)?.nome || 'a conta'} e para o saldo da fatura.`, { title: 'Estornar pagamento', ok: 'Estornar' }))) return;
    mutate(() => { db.transacoes = db.transacoes.filter((t) => t !== p); }, 'Pagamento estornado.');
  },
  copyBudget: () => {
    const prev = db.orcamentos.filter((b) => b.mes === addYM(ui.month, -1));
    if (!prev.length) return toast('O mês anterior não tem orçamento.');
    mutate(() => prev.forEach((b) => setBudget(b.categoriaId, b.valor)), `${prev.length} limite(s) copiados de ${ymLabel(addYM(ui.month, -1))}.`);
  },
  suggestBudget: () => {
    const totals = new Map();
    for (let i = 1; i <= 3; i++) for (const r of porCategoria(addYM(ui.month, -i))) totals.set(r.cat.id, (totals.get(r.cat.id) || 0) + r.v);
    if (!totals.size) return toast('Sem histórico nos últimos 3 meses para sugerir.');
    mutate(() => totals.forEach((v, id) => setBudget(id, Math.ceil(v / 3 / 1000) * 1000)), 'Limites sugeridos pela média dos últimos 3 meses (arredondados para cima).');
  },
  newCat: () => openCategoria(),
  editCat: (el) => openCategoria(el.dataset.id),
  delCat: (el) => deleteCategoria(el.dataset.id),
  linkNew: () => linkNewFile(),
  linkOpen: () => openLinkedFile(),
  reconnect: () => syncWithHandle(true),
  unlink: () => unlinkFile(),
  export: () => exportBackup(),
  import: () => importBackup(),
  setPass: async () => {
    const p = await askPassword(session.key ? 'Trocar senha' : 'Ativar senha', 'A senha protege o arquivo, os backups e a cópia deste navegador. Guarde-a bem: sem ela os dados não podem ser recuperados.', true);
    if (p) { await setPassword(p); toast('Proteção por senha ativada.'); }
  },
  removePass: async () => {
    if (await ask('Os dados voltarão a ser gravados sem criptografia.', { title: 'Remover senha', ok: 'Remover' })) { await setPassword(null); toast('Senha removida.'); }
  },
  setTheme: (el) => { prefs.theme = el.dataset.v; savePrefs(); applyTheme(); render(); },
  theme: () => { prefs.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); if (ui.view === 'ajustes') render(); },
  goAjustes: () => { location.hash = 'ajustes'; },
  sample: async () => {
    if (hasData() && !(await ask('Os dados atuais serão substituídos pelos de exemplo. Dá para desfazer com Ctrl+Z.', { title: 'Dados de exemplo', ok: 'Carregar' }))) return;
    mutate(() => { db = sampleDb(); ui.cardSel = null; }, 'Dados de exemplo carregados. Explore à vontade!');
    if (ui.view !== 'painel') location.hash = 'painel';
  },
  wipe: async () => {
    if (!(await ask('Todos os lançamentos, contas, cartões e orçamentos serão apagados deste navegador e do arquivo vinculado.', { title: 'Apagar tudo', ok: 'Apagar tudo', danger: true }))) return;
    mutate(() => { db = emptyDb(); ui.cardSel = null; }, 'Tudo apagado.');
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  if (el.type === 'checkbox') { e.stopPropagation(); fn(el); return; }
  e.preventDefault();
  fn(el);
});

let searchTimer;
document.addEventListener('input', (e) => {
  const k = e.target.dataset?.filter;
  if (k !== 'q') return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { ui.f.q = e.target.value; ui.page = 1; $('#tx-list').innerHTML = txList(); }, 120);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset?.filter && el.dataset.filter !== 'q') { ui.f[el.dataset.filter] = el.value; ui.page = 1; $('#tx-list').innerHTML = txList(); }
  if (el.dataset?.budget) {
    const v = parseMoney(el.value);
    mutate(() => setBudget(el.dataset.budget, v));
    const next = $$('[data-budget]')[$$('[data-budget]').findIndex((x) => x.dataset.budget === el.dataset.budget) + 1];
    next?.focus();
  }
});

document.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable;
  if (document.querySelector('dialog[open]') || typing) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'd') { e.preventDefault(); openTx({ tipo: 'despesa' }); }
  else if (k === 'r') { e.preventDefault(); openTx({ tipo: 'receita' }); }
  else if (k === 't') { e.preventDefault(); openTx({ tipo: 'transferencia' }); }
  else if (e.key === 'ArrowLeft') ACTIONS.month({ dataset: { d: '-1' } });
  else if (e.key === 'ArrowRight') ACTIONS.month({ dataset: { d: '1' } });
  else if (e.key === '/') { e.preventDefault(); if (ui.view !== 'lancamentos') { location.hash = 'lancamentos'; setTimeout(() => $('#q')?.focus(), 30); } else $('#q')?.focus(); }
});

addEventListener('beforeunload', (e) => { if (session.dirty) { persist(); e.preventDefault(); } });

/* Sincroniza abas abertas ao mesmo tempo (somente sem criptografia). */
addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !e.newValue || session.key) return;
  try { const raw = JSON.parse(e.newValue); if (!raw.cashbuilder) { db = normalizeDb(raw); render(); } } catch { /* ignora */ }
});
