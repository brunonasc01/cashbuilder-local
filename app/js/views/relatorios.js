/* ---------- Relatórios ---------- */
VIEWS.relatorios = () => {
  const m = ui.month;
  const months = Array.from({ length: 12 }, (_, i) => addYM(m, i - 11));
  let acc = 0;
  const rows = months.map((k) => { const t = totaisMes(k); acc += t.res; return { k, ...t, acc }; });
  const tagMap = new Map();
  for (const t of db.transacoes) {
    if (t.tipo !== 'despesa' || compOf(t) !== m) continue;
    for (const g of t.tags || []) tagMap.set(g, (tagMap.get(g) || 0) + t.valor);
  }
  const tags = [...tagMap].sort((a, b) => b[1] - a[1]);
  const rec = porCategoria(m, 'receita');
  return `<div class="page-head"><div class="grow"><h1>Relatórios</h1><p>12 meses até ${esc(ymLabel(m))}</p></div></div>
  <section class="card"><div class="card-head"><h2>Receitas e despesas em 12 meses</h2></div>${chartMonthly(months)}</section>
  <div class="grid grid-2" style="margin-top:16px">
    <section class="card"><div class="card-head"><h2>Despesas por categoria</h2><span class="small muted">${esc(ymLabel(m))}</span></div>${catBars(m, 12)}</section>
    <section class="card"><div class="card-head"><h2>Receitas por categoria</h2><span class="small muted">${esc(ymLabel(m))}</span></div>
      ${rec.length ? `<ul class="list">${rec.map((r) => `<li><span class="ico">${r.cat.icone}</span><div class="grow"><strong>${esc(r.cat.nome)}</strong></div><span class="num pos">${money(r.v)}</span></li>`).join('')}</ul>` : '<p class="muted">Sem receitas no mês.</p>'}
      <div class="card-head" style="margin:20px 0 8px"><h2>Despesas por tag</h2></div>
      ${tags.length ? `<ul class="list">${tags.map(([g, v]) => `<li><span class="tag">#${esc(g)}</span><span class="grow"></span><span class="num">${money(v)}</span></li>`).join('')}</ul>` : '<p class="muted small">Nenhuma despesa com tag neste mês. Tags ajudam a cruzar categorias (ex.: #viagem, #trabalho).</p>'}
    </section>
  </div>
  <section class="card" style="margin-top:16px"><div class="card-head"><h2>Tabela mensal</h2><button class="btn sm" data-act="csvAll">Exportar todos os lançamentos (CSV)</button></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Mês</th><th class="r">Receitas</th><th class="r">Despesas</th><th class="r">Resultado</th><th class="r">Acumulado</th></tr></thead>
      <tbody>${rows.map((r) => `<tr style="cursor:default"><td>${esc(ymLabel(r.k))}</td><td class="r num pos">${money(r.r)}</td><td class="r num neg">${money(r.d)}</td><td class="r num ${r.res < 0 ? 'neg' : ''}">${money(r.res)}</td><td class="r num">${money(r.acc)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="r num pos">${money(sum(rows, (r) => r.r))}</td><td class="r num neg">${money(sum(rows, (r) => r.d))}</td><td class="r num">${money(sum(rows, (r) => r.res))}</td><td></td></tr></tfoot>
    </table></div></section>`;
};
