VIEWS.painel = () => {
  if (!db.contas.length && !db.cartoes.length) return onboarding();
  const m = ui.month;
  const pendentes = db.transacoes
    .filter((t) => !t.pago && t.contaId && ymOf(t.data) <= m && (ymOf(t.data) === m || t.data < todayISO()))
    .sort((a, b) => a.data.localeCompare(b.data));
  const hoje = todayISO();
  const months = Array.from({ length: 6 }, (_, i) => addYM(m, i - 5));
  const budgets = db.orcamentos.filter((b) => b.mes === m);

  return `
  <div class="page-head"><div class="grow"><h1>Olá! Este é o seu mês 👋</h1><p>${esc(ymLabel(m))} · fluxo de caixa por competência (cartão conta no mês da fatura)</p></div></div>
  ${summaryTiles(m)}
  <div class="grid grid-2" style="margin-top:16px">
    <section class="card"><div class="card-head"><h2>Entradas × saídas</h2><span class="small muted">últimos 6 meses</span></div>${chartMonthly(months)}</section>
    <section class="card"><div class="card-head"><h2>Para onde foi o dinheiro</h2><a class="small" href="#relatorios">ver relatório</a></div>${catBars(m)}</section>
  </div>
  <div class="grid grid-2" style="margin-top:16px">
    <section class="card"><div class="card-head"><h2>A pagar e a receber</h2><span class="badge">${pendentes.length}</span></div>
      ${pendentes.length ? `<ul class="list">${pendentes.slice(0, 8).map((t) => `
        <li><span class="ico">${txIcon(t)}</span>
          <div class="grow"><strong>${esc(descLabel(t))}</strong><small>${fmtDay(t.data)} · ${esc(origemNome(t))}</small></div>
          ${t.data < hoje ? '<span class="badge crit">⚠ Atrasado</span>' : ''}
          <span class="num ${valClass(t.tipo)}">${signed(t.valor, t.tipo)}</span>
          <input type="checkbox" class="pago-box" data-act="togglePago" data-id="${t.id}" aria-label="Marcar ${esc(t.descricao)} como ${t.tipo === 'receita' ? 'recebido' : 'pago'}">
        </li>`).join('')}</ul>` : '<div class="empty"><div class="big">✅</div><h3>Tudo em dia</h3><p>Nenhuma conta pendente neste mês.</p></div>'}
    </section>
    <section class="card"><div class="card-head"><h2>Faturas e orçamento</h2></div>
      ${db.cartoes.length ? `<ul class="list">${db.cartoes.map((c) => {
        const f = getFatura(c, m);
        return `<li><span class="ico" style="background:${esc(c.cor)};border:0">💳</span>
          <div class="grow"><strong>${esc(c.nome)}</strong><small>Fatura de ${esc(ymLabel(m, true))} · vence ${fmtDate(f.vencimento)}</small></div>
          ${faturaBadge(f)}<span class="num">${money(f.total)}</span></li>`;
      }).join('')}</ul>` : ''}
      ${budgets.length ? `<div style="margin-top:12px">${budgetSummary(m)}</div>` : `<p class="small muted" style="margin-top:12px">Defina limites por categoria em <a href="#orcamento">Orçamento</a> para acompanhar aqui.</p>`}
    </section>
  </div>`;
};

function onboarding() {
  return `<div class="card" style="max-width:760px;margin:24px auto">
    <h1 style="margin-bottom:8px">Bem-vindo ao CashBuilder ✨</h1>
    <p class="muted">Gestão financeira que roda inteira no seu navegador. Nenhum dado sai do seu computador.</p>
    <ol class="steps" style="margin:20px 0">
      <li><div><strong>Cadastre uma conta</strong><br><span class="small muted">O saldo inicial pode ser zero.</span></div></li>
      <li><div><strong>Lance despesas e receitas</strong><br><span class="small muted">Com parcelas, recorrências, tags e cartão de crédito.</span></div></li>
      <li><div><strong>Vincule um arquivo (opcional)</strong><br><span class="small muted">Para guardar tudo em um .json seu, numa pasta sincronizada, por exemplo.</span></div></li>
    </ol>
    <div class="btn-row">
      <button class="btn primary" data-act="newConta">Cadastrar primeira conta</button>
      <button class="btn" data-act="sample">Explorar com dados de exemplo</button>
      <button class="btn ghost" data-act="import">Importar backup / arquivo antigo</button>
    </div></div>`;
}
