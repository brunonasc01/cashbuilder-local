/* ==========================================================================
   Domain queries
   ========================================================================== */
const getCat = (id) => db.categorias.find((c) => c.id === id) || { id, nome: 'Sem categoria', icone: '❔', tipo: 'despesa' };
const getConta = (id) => db.contas.find((c) => c.id === id);
const getCartao = (id) => db.cartoes.find((c) => c.id === id);
function origemNome(t) {
  if (t.tipo === 'transferencia') return `${getConta(t.contaId)?.nome || '—'} → ${getConta(t.contaDestinoId)?.nome || '—'}`;
  return (t.cartaoId && t.tipo !== 'pagamento' ? getCartao(t.cartaoId)?.nome : getConta(t.contaId)?.nome) || '—';
}
/** Movimentos internos (pagamento de fatura e transferência) não entram em receitas/despesas. */
const isInterno = (t) => t.tipo === 'pagamento' || t.tipo === 'transferencia';
const txIcon = (t) => (t.tipo === 'pagamento' ? '💳' : t.tipo === 'transferencia' ? '🔄' : getCat(t.categoriaId).icone);
const txCatNome = (t) => (t.tipo === 'pagamento' ? 'Pagamento de fatura' : t.tipo === 'transferencia' ? 'Transferência' : getCat(t.categoriaId).nome);

/** Mês de competência no fluxo de caixa: conta = mês da data; cartão = mês da fatura. */
const compOf = (t) => (t.tipo !== 'pagamento' && t.cartaoId ? t.fatura : ymOf(t.data));

/** Fatura (identificada pelo mês de vencimento) em que uma compra cai por padrão. */
function faturaPadrao(card, iso) {
  let k = ymOf(iso);
  if (Number(iso.slice(8, 10)) >= card.fechamento) k = addYM(k, 1);
  if (card.vencimento <= card.fechamento) k = addYM(k, 1);
  return k;
}

function getFatura(card, key) {
  const itens = db.transacoes.filter((t) => t.cartaoId === card.id && t.tipo === 'despesa' && t.fatura === key);
  const pagamentos = db.transacoes.filter((t) => t.tipo === 'pagamento' && t.cartaoId === card.id && t.fatura === key);
  const total = sum(itens, (t) => t.valor);
  const pago = sum(pagamentos, (t) => t.valor);
  const fechamento = setDay(card.vencimento > card.fechamento ? key : addYM(key, -1), card.fechamento);
  const vencimento = setDay(key, card.vencimento);
  const hoje = todayISO();
  let status = 'aberta';
  if (total === 0) status = 'vazia';
  else if (pago >= total) status = 'paga';
  else if (hoje > vencimento) status = 'vencida';
  else if (pago > 0) status = 'parcial';
  else if (hoje >= fechamento) status = 'fechada';
  return { key, itens, pagamentos, total, pago, restante: Math.max(0, total - pago), fechamento, vencimento, status };
}

function limiteUsado(card) {
  let v = 0;
  for (const t of db.transacoes) {
    if (t.cartaoId !== card.id) continue;
    if (t.tipo === 'despesa') v += t.valor;
    else if (t.tipo === 'pagamento') v -= t.valor;
  }
  return Math.max(0, v);
}

function saldoConta(conta, ate = todayISO(), incluirPendentes = false) {
  let s = conta.saldoInicial || 0;
  for (const t of db.transacoes) {
    if (t.data > ate || (!t.pago && !incluirPendentes)) continue;
    if (t.contaId === conta.id) s += t.tipo === 'receita' ? t.valor : -t.valor;
    if (t.tipo === 'transferencia' && t.contaDestinoId === conta.id) s += t.valor;
  }
  return s;
}

/** Saldo previsto ao fim do mês: pendentes da conta + faturas em aberto que ela paga. */
function saldoPrevisto(conta, ym) {
  let s = saldoConta(conta, endOfMonth(ym), true);
  for (const card of db.cartoes.filter((c) => c.contaId === conta.id)) {
    const keys = new Set(db.transacoes.filter((t) => t.cartaoId === card.id && t.fatura && t.fatura <= ym).map((t) => t.fatura));
    for (const k of keys) s -= getFatura(card, k).restante;
  }
  return s;
}

function totaisMes(ym) {
  let r = 0, d = 0;
  for (const t of db.transacoes) {
    if (isInterno(t) || compOf(t) !== ym) continue;
    if (t.tipo === 'receita') r += t.valor; else d += t.valor;
  }
  return { r, d, res: r - d };
}

function porCategoria(ym, tipo = 'despesa') {
  const m = new Map();
  for (const t of db.transacoes) {
    if (t.tipo !== tipo || compOf(t) !== ym) continue;
    m.set(t.categoriaId, (m.get(t.categoriaId) || 0) + t.valor);
  }
  return [...m].map(([id, v]) => ({ cat: getCat(id), v })).sort((a, b) => b.v - a.v);
}

const allTags = () => [...new Set(db.transacoes.flatMap((t) => t.tags || []))].sort();
const descLabel = (t) => t.grupo && t.grupo.modo !== 'fixa' ? `${t.descricao} (${t.grupo.i}/${t.grupo.n})` : t.descricao;
