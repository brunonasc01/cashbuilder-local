/* ---------- Contas ---------- */
const TIPO_CONTA = { corrente: 'Conta corrente', poupanca: 'Poupança', investimento: 'Investimento', carteira: 'Dinheiro / carteira', outro: 'Outro' };
VIEWS.contas = () => {
  const total = sum(db.contas, (c) => saldoConta(c));
  return `<div class="page-head"><div class="grow"><h1>Contas</h1><p>Saldo total hoje: <b class="num" style="color:var(--text)">${money(total)}</b></p></div>
    <button class="btn" data-act="newTx" data-tipo="transferencia">⇄ Transferir entre contas</button>
    <button class="btn primary" data-act="newConta">Nova conta</button></div>
  <div class="grid grid-3">
    ${db.contas.map((c) => {
      const s = saldoConta(c), p = saldoPrevisto(c, ui.month);
      const n = db.transacoes.filter((t) => t.contaId === c.id || t.contaDestinoId === c.id).length;
      return `<article class="card acc">
        <div class="acc-top"><span class="ico">🏦</span><div class="grow"><h2>${esc(c.nome)}</h2><span class="small muted">${esc(TIPO_CONTA[c.tipo] || c.tipo)}${c.instituicao ? ' · ' + esc(c.instituicao) : ''}</span></div>
          <button class="btn sm ghost" data-act="editConta" data-id="${c.id}">Editar</button></div>
        <div><div class="small muted">Saldo hoje</div><div class="v num ${s < 0 ? 'neg' : ''}">${money(s)}</div></div>
        <div class="acc-foot"><span>Previsto em ${esc(ymLabel(ui.month, true))}: <b class="num" style="color:var(--text)">${money(p)}</b></span><span>${n} lanç.</span></div>
      </article>`;
    }).join('')}
    <button class="add-tile" data-act="newConta"><span class="plus">＋</span>Adicionar conta</button>
  </div>`;
};
