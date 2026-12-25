/* ==========================================================================
   Data model (schema v2)
   ========================================================================== */
const CAT_DEFAULT = [
  ['cat-salario', 'Salário', 'receita', '💼'],
  ['cat-freelance', 'Freelance', 'receita', '💻'],
  ['cat-investimentos', 'Investimentos', 'receita', '📈'],
  ['cat-outros-rec', 'Outras receitas', 'receita', '🎁'],
  ['cat-alimentacao', 'Mercado', 'despesa', '🛒'],
  ['cat-restaurante', 'Restaurantes', 'despesa', '🍽️'],
  ['cat-transporte', 'Transporte', 'despesa', '🚗'],
  ['cat-moradia', 'Moradia', 'despesa', '🏠'],
  ['cat-contas', 'Contas da casa', 'despesa', '💡'],
  ['cat-saude', 'Saúde', 'despesa', '🩺'],
  ['cat-educacao', 'Educação', 'despesa', '📚'],
  ['cat-lazer', 'Lazer', 'despesa', '🎉'],
  ['cat-compras', 'Compras', 'despesa', '🛍️'],
  ['cat-assinaturas', 'Assinaturas', 'despesa', '📺'],
  ['cat-pets', 'Pets', 'despesa', '🐾'],
  ['cat-outros-desp', 'Outras despesas', 'despesa', '📦'],
].map(([id, nome, tipo, icone]) => ({ id, nome, tipo, icone }));

function emptyDb() {
  return {
    meta: { app: 'cashbuilder', schema: 2, criadoEm: nowISO(), atualizadoEm: nowISO() },
    contas: [],
    cartoes: [],
    categorias: structuredClone(CAT_DEFAULT),
    transacoes: [],
    orcamentos: [],
  };
}

function newTx(o) {
  return { id: uid(), tipo: 'despesa', descricao: '', valor: 0, data: todayISO(), categoriaId: null, contaId: null, contaDestinoId: null, cartaoId: null, fatura: null, pago: true, tags: [], obs: '', grupo: null, criadoEm: nowISO(), ...o };
}

/** Garante a forma esperada de um banco v2 lido de arquivo/armazenamento. */
function normalizeDb(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Arquivo vazio ou inválido.');
  const d = emptyDb();
  d.meta = { ...d.meta, ...(raw.meta || {}), schema: 2 };
  for (const k of ['contas', 'cartoes', 'categorias', 'transacoes', 'orcamentos']) {
    if (raw[k] !== undefined && !Array.isArray(raw[k])) throw new Error(`Campo "${k}" deveria ser uma lista.`);
    if (Array.isArray(raw[k])) d[k] = raw[k];
  }
  d.transacoes = d.transacoes.map((t) => newTx({ ...t, valor: Math.round(Number(t.valor) || 0), tags: Array.isArray(t.tags) ? t.tags : [] }));
  return d;
}

/** Converte o arquivo do CashBuilder atual (Vue, schema 1.0.0) para o schema v2. */
function migrateV1(v1) {
  const d = emptyDb();
  const cents = (v) => Math.round((Number(v) || 0) * 100);
  d.contas = v1.accounts.map((a) => ({ id: a.id, nome: a.nome, tipo: a.tipo || 'corrente', instituicao: a.instituicao || '', saldoInicial: cents(a.saldoInicial) }));
  d.cartoes = v1.cards.map((c, i) => ({ id: c.id, nome: c.nome, bandeira: c.bandeira || '', limite: cents(c.limite), fechamento: Number(c.diaFechamento) || 1, vencimento: Math.min(28, (Number(c.diaFechamento) || 1) + 7), cor: CARD_COLORS[i % CARD_COLORS.length], contaId: d.contas[0]?.id || null }));
  for (const c of v1.categories || []) {
    if (!d.categorias.some((x) => x.id === c.id)) d.categorias.push({ id: c.id, nome: c.nome, tipo: c.tipo, icone: c.tipo === 'receita' ? '💰' : '🧾' });
  }
  d.transacoes = v1.transactions.map((t) => {
    const isCard = t.origemTipo === 'cartao';
    const card = isCard ? d.cartoes.find((c) => c.id === t.origemId) : null;
    return newTx({
      id: t.id, tipo: t.tipo, descricao: t.descricao, valor: cents(t.valor), data: String(t.data).slice(0, 10), categoriaId: t.categoriaId,
      contaId: isCard ? null : t.origemId, cartaoId: isCard ? t.origemId : null,
      fatura: card ? faturaPadrao(card, String(t.data).slice(0, 10)) : null,
      pago: isCard ? true : t.status === 'efetivada', criadoEm: t.criadoEm || nowISO(),
    });
  });
  d.orcamentos = (v1.budgets || []).map((b) => ({ id: b.id, categoriaId: b.categoriaId, mes: `${b.ano}-${pad(b.mes)}`, valor: cents(b.valorPlanejado) }));
  return d;
}
