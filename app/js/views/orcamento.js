/* ---------- Orçamento ---------- */
VIEWS.orcamento = () => {
  const m = ui.month;
  const real = new Map(porCategoria(m).map((r) => [r.cat.id, r.v]));
  const plan = new Map(db.orcamentos.filter((b) => b.mes === m).map((b) => [b.categoriaId, b.valor]));
  const cats = db.categorias.filter((c) => c.tipo === 'despesa')
    .sort((a, b) => ((plan.get(b.id) ? 1 : 0) - (plan.get(a.id) ? 1 : 0)) || (real.get(b.id) || 0) - (real.get(a.id) || 0));
  const totalPlan = sum([...plan.values()]), totalReal = sum(cats, (c) => (plan.has(c.id) ? real.get(c.id) || 0 : 0));
  return `<div class="page-head"><div class="grow"><h1>Orçamento</h1><p>Quanto você quer gastar por categoria em ${esc(ymLabel(m))}. Digite o valor e pressione Tab.</p></div>
    <button class="btn" data-act="copyBudget">Copiar do mês anterior</button>
    <button class="btn" data-act="suggestBudget" title="Usa a média dos 3 meses anteriores">Sugerir pela média</button></div>
  <section class="card">
    ${plan.size ? `<div style="margin-bottom:12px">${budgetSummary(m).replace(/<p.*<\/p>/s, '')}</div>` : ''}
    <div role="table" aria-label="Orçamento por categoria">
    ${cats.map((c) => {
      const p = plan.get(c.id) || 0, r = real.get(c.id) || 0;
      const st = budgetState(p, r);
      return `<div class="bud" role="row">
        <div role="cell" style="display:flex;gap:10px;align-items:center"><span class="ico">${c.icone}</span><strong>${esc(c.nome)}</strong></div>
        <label role="cell"><span class="sr-only">Planejado para ${esc(c.nome)}</span><input class="input" data-money inputmode="numeric" autocomplete="off" data-budget="${c.id}" value="${p ? moneyPlain(p) : ''}" placeholder="—"></label>
        <div role="cell">${p ? `<div class="progress ${st.cls}"><i style="width:${Math.min(100, st.pct * 100)}%"></i></div>
          <div class="bud-meta"><span class="num">${money(r)} gastos</span><span>${Math.round(st.pct * 100)}%</span></div>`
          : `<div class="bud-meta" style="margin:0"><span class="num">${r ? money(r) + ' gastos, sem limite definido' : 'sem gastos'}</span></div>`}</div>
        <div role="cell" class="r">${p ? `<span class="badge ${st.cls || 'good'}">${st.label}</span>` : ''}</div>
      </div>`;
    }).join('')}</div>
    ${totalPlan ? `<p class="small muted" style="margin-top:12px">Total planejado ${money(totalPlan)} · gasto nas categorias planejadas ${money(totalReal)}.</p>` : ''}
  </section>`;
};
