/* ---------- Cartões ---------- */
VIEWS.cartoes = () => {
  if (!db.cartoes.length) {
    return `<div class="page-head"><div class="grow"><h1>Cartões de crédito</h1></div></div>
      <div class="card empty"><div class="big">💳</div><h3>Nenhum cartão cadastrado</h3><p>Cadastre um cartão para lançar compras parceladas e acompanhar faturas.</p><button class="btn primary" data-act="newCartao">Cadastrar cartão</button></div>`;
  }
  const card = getCartao(ui.cardSel) || db.cartoes[0];
  ui.cardSel = card.id;
  const key = ui.faturaSel || ui.month;
  const f = getFatura(card, key);
  const usado = limiteUsado(card);
  const keys = Array.from({ length: 7 }, (_, i) => addYM(key, i - 3));
  const { key: sKey, dir: sDir } = ui.faturaSort;
  const itens = sortTx([...f.itens], sKey === 'valor' ? (t) => t.valor : SORTERS[sKey], sDir);
  return `<div class="page-head"><div class="grow"><h1>Cartões de crédito</h1><p>Escolha um cartão e navegue pelas faturas.</p></div>
    <button class="btn" data-act="newCartao">Novo cartão</button></div>
  <div class="cc-strip" role="group" aria-label="Cartões">
    ${db.cartoes.map((c) => {
      const u = limiteUsado(c);
      return `<button class="cc" style="--cc:${esc(c.cor)}" data-act="selCard" data-id="${c.id}" aria-pressed="${c.id === card.id}">
        <div style="display:flex;justify-content:space-between;align-items:center"><span class="chip"></span><span class="small" style="opacity:.85">${esc(c.bandeira || '')}</span></div>
        <div><div class="nm">${esc(c.nome)}</div><div class="lim">Disponível ${money(c.limite - u)} de ${money(c.limite)}</div>
        <div class="bar"><i style="width:${Math.min(100, (u / (c.limite || 1)) * 100)}%"></i></div></div></button>`;
    }).join('')}
  </div>
  <section class="card" style="margin-top:8px">
    <div class="fat-tabs" role="group" aria-label="Faturas">${keys.map((k) => {
      const ff = getFatura(card, k);
      return `<button data-act="selFatura" data-k="${k}" aria-pressed="${k === key}"><b>${esc(ymLabel(k, true))}</b><small class="num">${ff.total ? money(ff.total) : '—'}</small></button>`;
    }).join('')}</div>
    <div class="fat-summary">
      <div><div class="small muted">Fatura de ${esc(ymLabel(key))}</div><div class="v num">${money(f.total)}</div></div>
      <div class="small"><div>${faturaBadge(f)}</div><div class="muted" style="margin-top:4px">Fecha ${fmtDate(f.fechamento)} · vence ${fmtDate(f.vencimento)}</div></div>
      ${f.pago ? `<div class="small"><div class="muted">Já abatido</div><b class="num">${money(f.pago)}</b></div><div class="small"><div class="muted">Falta pagar</div><b class="num">${money(f.restante)}</b></div>` : ''}
      <span style="flex:1"></span>
      <div class="btn-row">
        <button class="btn" data-act="editCartao" data-id="${card.id}">Editar cartão</button>
        <button class="btn" data-act="newCompra">Nova compra</button>
        ${f.restante > 0 ? `<button class="btn" data-act="abaterFatura" title="Antecipa parte da fatura e libera limite">Abater valor</button>
        <button class="btn primary" data-act="pagarFatura">Pagar ${money(f.restante)}</button>` : ''}
      </div>
    </div>
    ${f.pago && f.total ? `<div class="progress ${f.restante ? 'warn' : ''}" style="margin:-4px 0 16px" role="img" aria-label="${Math.round(Math.min(1, f.pago / f.total) * 100)}% da fatura pago"><i style="width:${Math.min(100, (f.pago / f.total) * 100)}%"></i></div>` : ''}
    ${f.pagamentos.length ? `<div class="pay-list"><h3>Pagamentos e abatimentos</h3><ul class="list">${[...f.pagamentos].sort((a, b) => a.data.localeCompare(b.data)).map((p) => `
      <li><span class="small num" style="min-width:84px">${fmtDate(p.data)}</span>
        <div class="grow"><strong>${esc(p.descricao)}</strong><small>debitado de ${esc(getConta(p.contaId)?.nome || '—')}</small></div>
        <span class="num">${money(p.valor)}</span>
        <button class="btn sm ghost" data-act="delPagamento" data-id="${p.id}" aria-label="Estornar ${esc(money(p.valor))} de ${fmtDate(p.data)}">Estornar</button></li>`).join('')}</ul></div>` : ''}
    ${itens.length ? comprasFatura(itens)
      : `<div class="empty"><div class="big">🧾</div><h3>Nenhuma compra nesta fatura</h3></div>`}
  </section>
  <p class="small muted" style="margin-top:12px">Melhor dia de compra: dia ${card.fechamento} (compras a partir do fechamento vão para a fatura seguinte). Limite usado: ${money(usado)}.</p>`;
};

/* Compras da fatura, na mesma tabela da tela de Lançamentos. */
function comprasFatura(itens) {
  const th = (k, label, cls) => thSort(ui.faturaSort, 'sortFatura', k, label, cls);
  const { key, dir } = ui.faturaSort;
  const ordem = key !== 'data' ? '' : dir < 0 ? ': mais recentes' : ': mais antigas';
  const body = itens.map((t) => {
    const c = getCat(t.categoriaId);
    const tags = (t.tags || []).map((g) => `<span class="tag">#${esc(g)}</span>`).join('');
    const fixa = t.grupo?.modo === 'fixa' ? '↻ fixa ' : '';
    return `<tr data-act="editTx" data-id="${t.id}">
      <td class="c-date num">${fmtDay(t.data)}</td>
      <td class="c-desc"><div class="desc"><span class="ico" aria-hidden="true">${c.icone}</span><div style="min-width:0">
        <button class="linkish" data-act="editTx" data-id="${t.id}"><strong>${esc(descLabel(t))}</strong></button>
        <small><span class="m-only">${fmtDay(t.data)} · ${esc(c.nome)} </span>${fixa}${tags}</small></div></div></td>
      <td class="c-cat">${esc(c.nome)}</td>
      <td class="c-val r num neg">${signed(t.valor, t.tipo)}</td>
      <td class="c-act r"><button class="icon-btn act-edit" data-act="editTx" data-id="${t.id}" aria-label="Editar ${esc(t.descricao)}"><svg><use href="#i-edit"/></svg></button><button class="icon-btn" data-act="delTx" data-id="${t.id}" aria-label="Excluir ${esc(t.descricao)}"><svg><use href="#i-trash"/></svg></button></td>
    </tr>`;
  }).join('');
  return `<div class="compras-head"><h3>Compras <span class="muted">(${itens.length})</span></h3>
      <button class="btn sm" data-act="sortFatura" data-k="data" aria-label="Ordenar por data${ordem}">Data${ordem} <span aria-hidden="true">${ordem ? (dir < 0 ? '▼' : '▲') : '↕'}</span></button></div>
    <div class="table-wrap"><table class="tx-table">
      <thead><tr>${th('data', 'Data')}${th('descricao', 'Descrição')}${th('categoria', 'Categoria')}${th('valor', 'Valor', 'r')}<th class="r">Ações</th></tr></thead>
      <tbody>${body}</tbody>
    </table></div>`;
}
