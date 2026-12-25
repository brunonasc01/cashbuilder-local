/* ==========================================================================
   Sample data
   ========================================================================== */
function sampleDb() {
  const d = emptyDb();
  const T = todayISO(), cur = ymOf(T);
  let seed = 42;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return Math.round(a + ((seed - 1) / 2147483646) * (b - a)); };
  const c1 = { id: uid(), nome: 'Conta corrente', tipo: 'corrente', instituicao: 'Banco Azul', saldoInicial: 240000 };
  const c2 = { id: uid(), nome: 'Reserva', tipo: 'poupanca', instituicao: 'Banco Azul', saldoInicial: 1200000 };
  const k1 = { id: uid(), nome: 'Cartão Roxo', bandeira: 'Mastercard', limite: 900000, fechamento: 3, vencimento: 10, cor: '#6a4ce2', contaId: c1.id };
  const k2 = { id: uid(), nome: 'Cartão Azul', bandeira: 'Visa', limite: 400000, fechamento: 20, vencimento: 28, cor: '#257de0', contaId: c1.id };
  d.contas.push(c1, c2); d.cartoes.push(k1, k2);
  const add = (o) => d.transacoes.push(newTx(o));
  const onCard = (card, o) => { if (o.data <= T) add({ ...o, cartaoId: card.id, fatura: faturaPadrao(card, o.data) }); };
  const fixa = (desc, cat, dia, valor, extra = {}) => {
    const gid = uid();
    for (let i = 0; i < 12; i++) {
      const data = setDay(addYM(cur, i - 5), dia);
      add({ descricao: desc, categoriaId: cat, valor, data, contaId: c1.id, pago: data <= T, grupo: { id: gid, i: i + 1, n: 12, modo: 'fixa' }, ...extra });
    }
  };
  fixa('Salário', 'cat-salario', 5, 720000, { tipo: 'receita' });
  fixa('Aluguel', 'cat-moradia', 10, 210000, { tags: ['casa'] });
  fixa('Internet', 'cat-contas', 15, 11990, { tags: ['casa'] });
  for (let k = -5; k <= 0; k++) {
    const m = addYM(cur, k), dt = (n) => setDay(m, n);
    if (dt(22) <= T) add({ tipo: 'despesa', descricao: 'Energia elétrica', categoriaId: 'cat-contas', valor: rnd(17000, 26000), data: dt(22), contaId: c1.id, pago: true, tags: ['casa'] });
    if (k % 2 === 0 && dt(18) <= T) add({ tipo: 'receita', descricao: 'Projeto freelance', categoriaId: 'cat-freelance', valor: rnd(80000, 180000), data: dt(18), contaId: c1.id, tags: ['trabalho'] });
    [2, 9, 16, 24].forEach((n) => onCard(k1, { descricao: 'Supermercado', categoriaId: 'cat-alimentacao', valor: rnd(14000, 38000), data: dt(n) }));
    [6, 13, 27].forEach((n) => onCard(k1, { descricao: 'Restaurante', categoriaId: 'cat-restaurante', valor: rnd(4500, 16000), data: dt(n) }));
    [3, 8, 11, 19, 25].forEach((n) => onCard(k2, { descricao: 'Aplicativo de transporte', categoriaId: 'cat-transporte', valor: rnd(1800, 5200), data: dt(n) }));
    onCard(k1, { descricao: 'Streaming de vídeo', categoriaId: 'cat-assinaturas', valor: 5590, data: dt(12) });
    onCard(k2, { descricao: 'Streaming de música', categoriaId: 'cat-assinaturas', valor: 2190, data: dt(14) });
    if (k % 3 === 0) onCard(k2, { descricao: 'Farmácia', categoriaId: 'cat-saude', valor: rnd(3000, 12000), data: dt(7) });
    if (k === -1) {
      onCard(k1, { descricao: 'Passagem aérea', categoriaId: 'cat-lazer', valor: 128000, data: dt(4), tags: ['viagem'] });
      onCard(k1, { descricao: 'Hotel', categoriaId: 'cat-lazer', valor: 96000, data: dt(20), tags: ['viagem'] });
    }
    if (dt(28) <= T) add({ tipo: 'transferencia', descricao: 'Guardar na reserva', categoriaId: null, valor: 50000, data: dt(28), contaId: c1.id, contaDestinoId: c2.id, tags: ['reserva'] });
  }
  // Compra parcelada em 10x iniciada há 3 meses
  const gid = uid(), inicio = setDay(addYM(cur, -3), 15), total = 459000;
  for (let i = 0; i < 10; i++) {
    d.transacoes.push(newTx({ descricao: 'Notebook', categoriaId: 'cat-compras', valor: Math.floor(total / 10), data: addMonthsISO(inicio, i), cartaoId: k1.id, fatura: addYM(faturaPadrao(k1, inicio), i), grupo: { id: gid, i: i + 1, n: 10, modo: 'parcelada' }, tags: ['trabalho'] }));
  }
  // Pagamentos de faturas já vencidas
  for (const card of d.cartoes) {
    const keys = [...new Set(d.transacoes.filter((t) => t.cartaoId === card.id).map((t) => t.fatura))].sort();
    for (const key of keys) {
      const venc = setDay(key, card.vencimento);
      if (venc > T) continue;
      const total = sum(d.transacoes.filter((t) => t.cartaoId === card.id && t.tipo === 'despesa' && t.fatura === key), (t) => t.valor);
      d.transacoes.push(newTx({ tipo: 'pagamento', descricao: `Fatura ${card.nome} (${ymLabel(key, true)})`, valor: total, data: venc, contaId: card.contaId, cartaoId: card.id, fatura: key }));
    }
  }
  // Abatimento parcial na fatura em aberto do Cartão Azul
  const kAberta = faturaPadrao(k2, T);
  const totAberta = sum(d.transacoes.filter((t) => t.cartaoId === k2.id && t.tipo === 'despesa' && t.fatura === kAberta), (t) => t.valor);
  if (totAberta > 0) d.transacoes.push(newTx({ tipo: 'pagamento', descricao: `Abatimento fatura ${k2.nome} (${ymLabel(kAberta, true)})`, valor: Math.round(totAberta / 2), data: T, contaId: c1.id, cartaoId: k2.id, fatura: kAberta }));
  const plan = { 'cat-alimentacao': 100000, 'cat-restaurante': 35000, 'cat-transporte': 20000, 'cat-lazer': 40000, 'cat-assinaturas': 8000, 'cat-moradia': 210000, 'cat-contas': 35000, 'cat-compras': 50000 };
  for (const k of [-1, 0]) for (const [cid, v] of Object.entries(plan)) d.orcamentos.push({ id: uid(), categoriaId: cid, mes: addYM(cur, k), valor: v });
  return d;
}
