/* ---------- Lançamentos ---------- */
VIEWS.lancamentos = () => {
  const tags = allTags();
  const tipoBtn = (v, l) => `<button type="button" data-act="fTipo" data-v="${v}" aria-pressed="${ui.f.tipo === v}">${l}</button>`;
  return `
  <div class="page-head"><div class="grow"><h1>Lançamentos</h1><p>${esc(ymLabel(ui.month))} · clique numa linha para editar</p></div>
    <button class="btn" data-act="newTx" data-tipo="transferencia">⇄ Transferir</button>
    <button class="btn" data-act="csv">Exportar CSV</button></div>
  ${summaryTiles(ui.month)}
  <section class="card" style="margin-top:16px">
    <div class="toolbar" role="search">
      <div class="seg" role="group" aria-label="Tipo">${tipoBtn('todos', 'Todos')}${tipoBtn('despesa', 'Despesas')}${tipoBtn('receita', 'Receitas')}${tipoBtn('transferencia', 'Transferências')}</div>
      <label class="search"><span class="sr-only">Buscar</span><svg><use href="#i-search"/></svg><input class="input" id="q" type="search" placeholder="Buscar ( / )" value="${esc(ui.f.q)}" data-filter="q"></label>
      <select class="input" data-filter="origem" aria-label="Conta ou cartão">
        <option value="">Todas as contas e cartões</option>
        ${db.contas.map((c) => `<option value="conta:${c.id}" ${ui.f.origem === 'conta:' + c.id ? 'selected' : ''}>🏦 ${esc(c.nome)}</option>`).join('')}
        ${db.cartoes.map((c) => `<option value="cartao:${c.id}" ${ui.f.origem === 'cartao:' + c.id ? 'selected' : ''}>💳 ${esc(c.nome)}</option>`).join('')}
      </select>
      <select class="input" data-filter="status" aria-label="Situação">
        <option value="">Pagos e pendentes</option>
        <option value="pago" ${ui.f.status === 'pago' ? 'selected' : ''}>Só pagos</option>
        <option value="pendente" ${ui.f.status === 'pendente' ? 'selected' : ''}>Só pendentes</option>
      </select>
      ${tags.length ? `<select class="input" data-filter="tag" aria-label="Tag"><option value="">Todas as tags</option>${tags.map((t) => `<option ${ui.f.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
    </div>
    <div id="tx-list">${txList()}</div>
  </section>`;
};

function filteredTx() {
  const q = ui.f.q.trim().toLowerCase();
  return db.transacoes.filter((t) => {
    if (compOf(t) !== ui.month) return false;
    if (ui.f.tipo !== 'todos' && t.tipo !== ui.f.tipo) return false;
    if (ui.f.origem) {
      const [k, id] = ui.f.origem.split(':');
      if (k === 'conta' ? t.contaId !== id && t.contaDestinoId !== id : t.cartaoId !== id) return false;
    }
    if (ui.f.status === 'pago' && !t.pago) return false;
    if (ui.f.status === 'pendente' && t.pago) return false;
    if (ui.f.tag && !(t.tags || []).includes(ui.f.tag)) return false;
    if (q) {
      const hay = `${t.descricao} ${txCatNome(t)} ${(t.tags || []).join(' ')} ${origemNome(t)} ${t.obs || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const SORTERS = {
  data: (t) => t.data + t.criadoEm,
  descricao: (t) => t.descricao.toLowerCase(),
  categoria: (t) => txCatNome(t).toLowerCase(),
  origem: (t) => origemNome(t).toLowerCase(),
  valor: (t) => (t.tipo === 'receita' ? t.valor : t.tipo === 'transferencia' ? 0 : -t.valor),
  pago: (t) => (t.pago ? 1 : 0),
};

/* Cabeçalho de coluna ordenável, usado em Lançamentos e na fatura do cartão. */
function thSort(sort, act, k, label, cls = '') {
  const active = sort.key === k;
  const aria = active ? ` aria-sort="${sort.dir > 0 ? 'ascending' : 'descending'}"` : '';
  return `<th class="${cls}"${aria}><button data-act="${act}" data-k="${k}">${label}<span class="arrow" aria-hidden="true">${active ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span></button></th>`;
}
const nextSort = (sort, k) => ({ key: k, dir: sort.key === k ? -sort.dir : (k === 'descricao' || k === 'categoria' || k === 'origem' ? 1 : -1) });
const sortTx = (rows, f, dir) => rows.sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });

function txList() {
  const rows = filteredTx();
  const { key, dir } = ui.sort;
  sortTx(rows, SORTERS[key], dir);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  ui.page = clamp(ui.page, 1, totalPages);
  const pageRows = rows.slice((ui.page - 1) * PAGE_SIZE, ui.page * PAGE_SIZE);
  const rec = sum(rows.filter((t) => t.tipo === 'receita'), (t) => t.valor);
  const des = sum(rows.filter((t) => t.tipo === 'despesa'), (t) => t.valor);

  if (!rows.length) {
    const filtered = ui.f.q || ui.f.origem || ui.f.tag || ui.f.status || ui.f.tipo !== 'todos';
    return `<div class="empty"><div class="big">${filtered ? '🔎' : '🧾'}</div><h3>${filtered ? 'Nada encontrado com esses filtros' : 'Nenhum lançamento neste mês'}</h3>
      <p>${filtered ? 'Tente limpar a busca ou trocar os filtros.' : 'Use os botões “Despesa”, “Receita” e “Transferir” lá em cima, ou as teclas D, R e T.'}</p>
      ${filtered ? '<button class="btn" data-act="clearFilters">Limpar filtros</button>' : ''}</div>`;
  }

  const th = (k, label, cls) => thSort(ui.sort, 'sort', k, label, cls);

  const body = pageRows.map((t) => {
    const isPag = isInterno(t);
    const c = { icone: txIcon(t), nome: txCatNome(t) };
    const tags = (t.tags || []).map((g) => `<span class="tag">#${esc(g)}</span>`).join('');
    const extra = [t.grupo?.modo === 'fixa' ? '↻ fixa' : '', t.cartaoId && !isPag ? `fatura ${ymLabel(t.fatura, true)}` : ''].filter(Boolean).join(' · ');
    return `<tr data-act="editTx" data-id="${t.id}">
      <td class="c-date num">${fmtDay(t.data)}</td>
      <td class="c-desc"><div class="desc"><span class="ico" aria-hidden="true">${c.icone}</span><div style="min-width:0">
        <button class="linkish" data-act="editTx" data-id="${t.id}"><strong>${esc(descLabel(t))}</strong></button>
        <small><span class="m-only">${fmtDay(t.data)} · ${esc(origemNome(t))} · </span>${esc(extra)}${extra && tags ? ' ' : ''}${tags}</small></div></div></td>
      <td class="c-cat">${esc(c.nome)}</td>
      <td class="c-orig">${t.tipo === 'transferencia' ? '🔄' : t.cartaoId && !isPag ? '💳' : '🏦'} ${esc(origemNome(t))}</td>
      <td class="c-val r num ${valClass(t.tipo)}">${t.tipo === 'pagamento' ? money(t.valor) : signed(t.valor, t.tipo)}</td>
      <td class="c-pago c">${t.cartaoId ? '<span class="muted small" title="Compras no cartão são quitadas pela fatura">—</span>' : `<input type="checkbox" class="pago-box" data-act="togglePago" data-id="${t.id}" ${t.pago ? 'checked' : ''} aria-label="${t.tipo === 'receita' ? 'Recebido' : t.tipo === 'transferencia' ? 'Realizada' : 'Pago'}">`}</td>
      <td class="c-act r"><button class="icon-btn" data-act="delTx" data-id="${t.id}" aria-label="Excluir ${esc(t.descricao)}"><svg><use href="#i-trash"/></svg></button></td>
    </tr>`;
  }).join('');

  let pages = '';
  if (totalPages > 1) {
    for (let p = 1; p <= totalPages; p++) {
      if (totalPages > 7 && Math.abs(p - ui.page) > 1 && p !== 1 && p !== totalPages) { if (!pages.endsWith('… ')) pages += '<span>… </span>'; continue; }
      pages += `<button class="btn sm" data-act="page" data-p="${p}" ${p === ui.page ? 'aria-current="page"' : ''}>${p}</button>`;
    }
  }

  return `<div class="summary-line"><span>${rows.length} lançamento(s)</span><span>Receitas <b class="num pos">${money(rec)}</b></span><span>Despesas <b class="num neg">${money(des)}</b></span><span>Saldo <b class="num">${money(rec - des)}</b></span></div>
  <div class="table-wrap"><table class="tx-table">
    <thead><tr>${th('data', 'Data')}${th('descricao', 'Descrição')}${th('categoria', 'Categoria')}${th('origem', 'Banco / cartão')}${th('valor', 'Valor', 'r')}${th('pago', 'Pago', 'c')}<th><span class="sr-only">Ações</span></th></tr></thead>
    <tbody>${body}</tbody>
  </table></div>
  <div class="pager"><span>Mostrando ${(ui.page - 1) * PAGE_SIZE + 1}–${Math.min(ui.page * PAGE_SIZE, rows.length)} de ${rows.length}</span>
    ${totalPages > 1 ? `<div class="pages"><button class="btn sm" data-act="page" data-p="${ui.page - 1}" ${ui.page === 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>${pages}<button class="btn sm" data-act="page" data-p="${ui.page + 1}" ${ui.page === totalPages ? 'disabled' : ''} aria-label="Próxima página">›</button></div>` : ''}</div>`;
}
