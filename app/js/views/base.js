/* ==========================================================================
   Views
   ========================================================================== */
const VIEWS = {};

/** Cards de resumo do mês (usados no Painel e em Lançamentos). */
function summaryTiles(m) {
  const tot = totaisMes(m);
  const saldo = sum(db.contas, (c) => saldoConta(c));
  const previsto = sum(db.contas, (c) => saldoPrevisto(c, m));
  return `<section class="grid grid-4" aria-label="Resumo do mês">
    <div class="card tile hero"><div class="k">Saldo em contas hoje</div><div class="v num">${money(saldo)}</div><div class="s">Previsto no fim do mês: <b class="num">${money(previsto)}</b></div></div>
    <div class="card tile"><div class="k">Receitas</div><div class="v num pos">${money(tot.r)}</div><div class="s">em ${esc(ymLabel(m))}</div></div>
    <div class="card tile"><div class="k">Despesas</div><div class="v num neg">${money(tot.d)}</div><div class="s">contas + faturas do mês</div></div>
    <div class="card tile"><div class="k">Resultado</div><div class="v num ${tot.res >= 0 ? 'pos' : 'neg'}">${money(tot.res)}</div><div class="s">${tot.r ? `${Math.round((tot.res / tot.r) * 100)}% da receita ${tot.res >= 0 ? 'poupada' : 'em déficit'}` : 'sem receitas ainda'}</div></div>
  </section>`;
}
