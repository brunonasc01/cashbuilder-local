/* ==========================================================================
   Charts (SVG nativo, sem bibliotecas)
   ========================================================================== */
function niceMax(v) {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function barTop(x, y, w, h, r = 4) {
  if (h <= 0.5) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Barras agrupadas: receitas x despesas por mês. */
function chartMonthly(months) {
  const data = months.map((m) => ({ m, ...totaisMes(m) }));
  const W = 640, H = 230, pl = 58, pr = 8, pt = 10, pb = 26;
  const iw = W - pl - pr, ih = H - pt - pb;
  const max = niceMax(Math.max(...data.flatMap((d) => [d.r, d.d]), 1));
  const gw = iw / data.length;
  const bw = Math.min(22, (gw - 14) / 2);
  const y = (v) => pt + ih - (v / max) * ih;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    g += `<line class="${i ? 'gl' : 'base'}" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text x="${pl - 8}" y="${yy + 4}" text-anchor="end">${esc(moneyCompact(v))}</text>`;
  }
  data.forEach((d, i) => {
    const cx = pl + gw * i + gw / 2;
    const x1 = cx - bw - 1, x2 = cx + 1;
    g += `<path d="${barTop(x1, y(d.r), bw, ih + pt - y(d.r))}" fill="var(--series-1)"/>`;
    g += `<path d="${barTop(x2, y(d.d), bw, ih + pt - y(d.d))}" fill="var(--series-2)"/>`;
    g += `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="${d.m === ui.month ? 'cur' : ''}">${esc(ymLabel(d.m, true))}</text>`;
    const tipHtml = esc(`<strong>${ymLabel(d.m)}</strong>`
      + `<div class="tr"><span><i style="background:var(--series-1)"></i>Receitas</span><b>${money(d.r)}</b></div>`
      + `<div class="tr"><span><i style="background:var(--series-2)"></i>Despesas</span><b>${money(d.d)}</b></div>`
      + `<div class="tr"><span>Resultado</span><b>${money(d.res)}</b></div>`);
    g += `<rect class="hit" x="${pl + gw * i}" y="${pt}" width="${gw}" height="${ih}" rx="6" data-tip="${tipHtml}"/>`;
  });
  const desc = data.map((d) => `${ymLabel(d.m)}: receitas ${money(d.r)}, despesas ${money(d.d)}`).join('; ');
  return `<div class="chart">
    <div class="legend"><span><i style="background:var(--series-1)"></i>Receitas</span><span><i style="background:var(--series-2)"></i>Despesas</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc('Receitas e despesas por mês. ' + desc)}">${g}</svg></div>`;
}

/** Barras horizontais por categoria (uma série, rótulo direto). */
function catBars(ym, limit = 7) {
  const rows = porCategoria(ym);
  if (!rows.length) return `<div class="empty"><div class="big">🌱</div><h3>Nenhuma despesa em ${esc(ymLabel(ym))}</h3><p>Lance uma despesa para ver para onde vai o dinheiro.</p></div>`;
  const total = sum(rows, (r) => r.v);
  let shown = rows;
  if (rows.length > limit) {
    const rest = rows.slice(limit - 1);
    shown = [...rows.slice(0, limit - 1), { cat: { icone: '⋯', nome: `Outras (${rest.length})` }, v: sum(rest, (r) => r.v) }];
  }
  const max = shown[0].v;
  return shown.map((r) => {
    const pct = Math.round((r.v / total) * 100);
    return `<div class="cbar" data-tip="${esc(`<strong>${esc(r.cat.nome)}</strong><br>${money(r.v)} · ${pct}% das despesas`)}">
      <span class="cbar-label">${r.cat.icone} ${esc(r.cat.nome)}</span>
      <div class="cbar-track"><div class="cbar-fill" style="width:${(r.v / max) * 100}%"></div></div>
      <span class="cbar-val num">${money(r.v)}<small>${pct}%</small></span></div>`;
  }).join('');
}
