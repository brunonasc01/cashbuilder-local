function faturaBadge(f) {
  const map = { paga: ['good', '✓ Paga'], parcial: ['warn', '◐ Abatida em parte'], vencida: ['crit', '⚠ Vencida'], fechada: ['warn', '● Fechada'], aberta: ['', '○ Aberta'], vazia: ['', 'Sem compras'] };
  const [cls, txt] = map[f.status];
  return `<span class="badge ${cls}">${txt}</span>`;
}

function budgetState(plan, real) {
  const pct = plan ? real / plan : 0;
  if (pct > 1) return { cls: 'crit', label: '✕ Estourou', pct };
  if (pct >= 0.8) return { cls: 'warn', label: '! Atenção', pct };
  return { cls: '', label: '✓ No limite', pct };
}
function budgetSummary(m) {
  const bs = db.orcamentos.filter((b) => b.mes === m);
  const real = new Map(porCategoria(m).map((r) => [r.cat.id, r.v]));
  const plan = sum(bs, (b) => b.valor), gasto = sum(bs, (b) => real.get(b.categoriaId) || 0);
  const st = budgetState(plan, gasto);
  const estouradas = bs.filter((b) => (real.get(b.categoriaId) || 0) > b.valor).length;
  return `<div class="bud-meta" style="margin:0 0 6px"><span><b class="num" style="color:var(--text)">${money(gasto)}</b> de ${money(plan)} planejados</span><span class="badge ${st.cls === 'crit' ? 'crit' : st.cls === 'warn' ? 'warn' : 'good'}">${st.label}</span></div>
    <div class="progress ${st.cls}"><i style="width:${Math.min(100, st.pct * 100)}%"></i></div>
    <p class="small muted" style="margin-top:8px">${estouradas ? `${estouradas} categoria(s) acima do planejado.` : 'Nenhuma categoria estourada.'} <a href="#orcamento">Detalhes</a></p>`;
}
