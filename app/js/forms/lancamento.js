/* ==========================================================================
   Forms
   ========================================================================== */
function origemOptions(tipo, selected) {
  const contas = db.contas.map((c) => `<option value="conta:${c.id}" ${selected === 'conta:' + c.id ? 'selected' : ''}>🏦 ${esc(c.nome)}</option>`).join('');
  const cards = tipo === 'despesa' ? db.cartoes.map((c) => `<option value="cartao:${c.id}" ${selected === 'cartao:' + c.id ? 'selected' : ''}>💳 ${esc(c.nome)}</option>`).join('') : '';
  return `${contas ? `<optgroup label="Contas">${contas}</optgroup>` : ''}${cards ? `<optgroup label="Cartões de crédito">${cards}</optgroup>` : ''}`;
}
function faturaOptions(card, dataISO, selected) {
  const base = faturaPadrao(card, dataISO);
  const keys = new Set([addYM(base, -1), base, addYM(base, 1), addYM(base, 2)]);
  if (selected) keys.add(selected);
  return [...keys].sort().map((k) => `<option value="${k}" ${(selected || base) === k ? 'selected' : ''}>Fatura de ${ymLabel(k)} · vence ${fmtDate(setDay(k, card.vencimento))}${k === base ? ' (padrão)' : ''}</option>`).join('');
}
function catGrid(tipo, selected) {
  return db.categorias.filter((c) => c.tipo === tipo).map((c, i) =>
    `<label class="cat-chip"><input type="radio" name="categoriaId" value="${c.id}" required ${selected === c.id || (!selected && i === 0) ? 'checked' : ''}><span aria-hidden="true">${c.icone}</span><em>${esc(c.nome)}</em></label>`).join('');
}

const TIPO_TITULO = { despesa: 'Nova despesa', receita: 'Nova receita', transferencia: 'Nova transferência' };
const PAGO_LABEL = { despesa: 'Pago', receita: 'Recebido', transferencia: 'Realizada' };

function contaOptions(selected, excluir) {
  return db.contas.filter((c) => c.id !== excluir).map((c) => `<option value="${c.id}" ${selected === c.id ? 'selected' : ''}>🏦 ${esc(c.nome)}</option>`).join('');
}

/**
 * Modal de lançamento (despesa, receita ou transferência).
 * Área principal: valor, pago, data, descrição, conta e categoria.
 * Painel "Mais campos" (lado a lado no computador, embaixo no celular): tags, repetição e observação.
 */
function openTx({ tipo = 'despesa', id = null, preset = {} } = {}) {
  if (!db.contas.length && !db.cartoes.length) {
    toast('Cadastre uma conta primeiro. Pode ser com saldo zero.');
    return openConta();
  }
  const t = id ? db.transacoes.find((x) => x.id === id) : null;
  if (t?.tipo === 'pagamento') return toast('Pagamentos de fatura são gerenciados na tela de Cartões.');
  tipo = t?.tipo || tipo;
  if (tipo === 'transferencia' && db.contas.length < 2) { toast('Para transferir, cadastre ao menos duas contas.'); return db.contas.length ? undefined : openConta(); }
  if (tipo === 'receita' && !db.contas.length) { toast('Receitas entram em uma conta. Cadastre uma conta primeiro.'); return openConta(); }

  let origem = t ? (t.cartaoId ? 'cartao:' + t.cartaoId : 'conta:' + t.contaId) : preset.origem || prefs.lastOrigem;
  const validOrig = (o, tp) => o && ((o.startsWith('conta:') && getConta(o.slice(6))) || (tp === 'despesa' && o.startsWith('cartao:') && getCartao(o.slice(7))));
  if (!validOrig(origem, tipo)) origem = db.contas[0] ? 'conta:' + db.contas[0].id : 'cartao:' + db.cartoes[0].id;
  const destino = t?.contaDestinoId || db.contas.find((c) => 'conta:' + c.id !== origem)?.id;
  const data = t?.data || preset.data || (ui.month === ymOf(todayISO()) ? todayISO() : setDay(ui.month, 1));
  const inGroup = t?.grupo && t.grupo.n > 1;
  const expanded = !!(prefs.txExpanded || t?.tags?.length || t?.obs);
  const segOpt = (v, l) => `<label><input type="radio" name="tipo" value="${v}" ${tipo === v ? 'checked' : ''}>${l}</label>`;

  const body = `
  <div class="dlg-split">
    <div class="dlg-main">
      <div class="seg" role="radiogroup" aria-label="Tipo" ${t ? 'hidden' : ''}>${segOpt('despesa', '− Despesa')}${segOpt('receita', '+ Receita')}${db.contas.length > 1 ? segOpt('transferencia', '⇄ Transferência') : ''}</div>
      <div class="row-vp">
        <label class="field"><span>Valor${inGroup && t.grupo.modo === 'parcelada' ? ' da parcela' : ''}</span><input class="input money" name="valor" data-money inputmode="numeric" placeholder="0,00" required autofocus autocomplete="off" value="${t ? moneyPlain(t.valor) : ''}"></label>
        <label class="check" data-pago><input type="checkbox" name="pago" ${!t || t.pago ? 'checked' : ''}><span data-pago-label>${PAGO_LABEL[tipo]}</span></label>
      </div>
      <p class="hint" data-pago-hint hidden></p>
      <div class="row-data">
        <label class="field"><span>Data</span>${dateField('data', data)}</label>
        <div class="date-quick" role="group" aria-label="Atalhos de data"><button type="button" class="btn" data-qd="0">Hoje</button><button type="button" class="btn" data-qd="-1">Ontem</button></div>
      </div>
      <label class="field"><span>Descrição</span><input class="input" name="descricao" maxlength="120" list="dl-desc" autocomplete="off" value="${esc(t?.descricao || '')}"></label>
      <div class="row">
        <label class="field"><span data-origem-label>Conta ou cartão</span><select class="input" name="origem" required>${origemOptions(tipo === 'despesa' ? 'despesa' : 'receita', origem)}</select></label>
        <label class="field" data-fatura hidden><span>Fatura</span><select class="input" name="fatura"></select></label>
        <label class="field" data-destino hidden><span>Para a conta</span><select class="input" name="destino">${contaOptions(destino)}</select></label>
      </div>
      <fieldset data-catbox><legend>Categoria</legend><div class="cat-grid" data-cats>${tipo === 'transferencia' ? '' : catGrid(tipo, t?.categoriaId || preset.categoriaId)}</div></fieldset>
      ${inGroup ? `<fieldset class="scope-box"><legend>Este lançamento faz parte de uma série (${t.grupo.i}/${t.grupo.n})</legend>
        <label class="check"><input type="radio" name="scope" value="one" checked> Alterar só este</label>
        <label class="check"><input type="radio" name="scope" value="next"> Este e os próximos</label></fieldset>` : ''}
    </div>
    <div class="dlg-extra" id="dlg-extra" ${expanded ? '' : 'hidden'}>
      <h3>Mais detalhes</h3>
      <label class="field"><span>Tags <span class="muted">(separadas por vírgula)</span></span><input class="input" name="tags" list="dl-tags" autocomplete="off" placeholder="viagem, trabalho" value="${esc((t?.tags || []).join(', '))}"></label>
      ${t ? '' : `<div class="row">
        <label class="field"><span>Repetição</span><select class="input" name="rep">
          <option value="unica">Não repete</option>
          <option value="parcelada">Parcelado (divide o valor)</option>
          <option value="repetir">Repetir o mesmo valor</option>
          <option value="fixa">Fixa mensal (12 meses)</option>
        </select></label>
        <label class="field" data-n hidden><span>Quantas vezes</span><input class="input" type="number" name="n" min="2" max="72" value="2"></label>
      </div><p class="hint" data-rep-hint></p>`}
      <label class="field"><span>Observação</span><textarea class="input" name="obs" rows="4" maxlength="500">${esc(t?.obs || '')}</textarea></label>
    </div>
  </div>`;

  const expandBtn = `<button type="button" class="btn ghost expand-btn" data-expand aria-controls="dlg-extra" aria-expanded="${expanded}">
    <span data-expand-label>${expanded ? 'Menos campos' : 'Mais campos'}</span> <span class="arr-h" aria-hidden="true">→</span><span class="arr-v" aria-hidden="true">↓</span></button>`;

  const f = openForm({
    title: t ? (tipo === 'transferencia' ? 'Editar transferência' : 'Editar lançamento') : TIPO_TITULO[tipo],
    body,
    submit: t ? 'Salvar' : 'Lançar',
    cls: `dlg-tipo ${tipo}${expanded ? ' expanded' : ''}`,
    extra: expandBtn + (t ? `<button type="button" class="btn ghost" data-del style="color:var(--neg)">Excluir</button>` : ''),
    onSubmit: (form) => saveTx(form, t),
  });
  const dlg = $('#dlg');
  const touched = { fatura: false, pago: false, cat: false };
  const cur = () => f.querySelector('[name=tipo]:checked')?.value || tipo;

  const setExpanded = (on, focus) => {
    const extra = f.querySelector('#dlg-extra');
    extra.hidden = !on;
    dlg.classList.toggle('expanded', on);
    const b = f.querySelector('[data-expand]');
    b.setAttribute('aria-expanded', on);
    b.querySelector('[data-expand-label]').textContent = on ? 'Menos campos' : 'Mais campos';
    prefs.txExpanded = on; savePrefs();
    if (on && focus) { extra.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); f.tags.focus({ preventScroll: true }); }
  };

  const refreshTipo = () => {
    const tp = cur();
    const isTr = tp === 'transferencia';
    dlg.className = `dlg-tipo ${tp}${dlg.classList.contains('expanded') ? ' expanded' : ''}`;
    if (!t) $('#dlg-title').textContent = TIPO_TITULO[tp];
    f.querySelector('[data-pago-label]').textContent = PAGO_LABEL[tp];
    f.querySelector('[data-origem-label]').textContent = isTr ? 'Sai da conta' : tp === 'receita' ? 'Entra na conta' : 'Conta ou cartão';
    f.descricao.placeholder = isTr ? 'Ex.: Guardar na reserva' : tp === 'receita' ? 'Ex.: Salário, freelance' : 'Ex.: Mercado, aluguel';
    f.descricao.required = !isTr;
    const catbox = f.querySelector('[data-catbox]');
    catbox.hidden = isTr;
    catbox.disabled = isTr;
    f.querySelector('[data-destino]').hidden = !isTr;
    f.destino.disabled = !isTr;
  };
  const refreshOrigem = () => {
    const [k, oid] = f.origem.value.split(':');
    const isCard = k === 'cartao';
    f.querySelector('[data-fatura]').hidden = !isCard;
    f.querySelector('[data-pago]').hidden = isCard;
    if (isCard) f.fatura.innerHTML = faturaOptions(getCartao(oid), f.data.value || todayISO(), touched.fatura || (t && t.cartaoId === oid) ? f.fatura.value || t?.fatura : preset.fatura);
    if (cur() === 'transferencia') {
      const keep = f.destino.value !== oid ? f.destino.value : '';
      f.destino.innerHTML = contaOptions(keep, oid);
    }
  };
  const refreshAtalhosData = () => $$('[data-qd]', f).forEach((b) =>
    b.setAttribute('aria-pressed', f.data.value === addDaysISO(todayISO(), Number(b.dataset.qd))));
  const refreshPagoHint = () => {
    const future = f.data.value > todayISO();
    if (!touched.pago && !t) f.pago.checked = !future;
    const hint = f.querySelector('[data-pago-hint]');
    hint.hidden = !(future && !f.pago.checked);
    hint.textContent = 'Data futura: o lançamento fica como pendente até você marcar.';
  };
  const refreshRep = () => {
    if (!f.rep) return;
    const r = f.rep.value;
    f.querySelector('[data-n]').hidden = r === 'unica' || r === 'fixa';
    const n = Number(f.n.value) || 2, v = parseMoney(f.valor.value);
    const hint = { unica: '', parcelada: v ? `${n}× de ${money(Math.floor(v / n))} · o total ${money(v)} é dividido mês a mês.` : 'O valor total será dividido nas parcelas.', repetir: v ? `${n} lançamentos de ${money(v)}, um por mês.` : 'Cria um lançamento por mês com o mesmo valor.', fixa: 'Cria 12 lançamentos mensais (ex.: aluguel, assinatura). Os futuros ficam pendentes.' }[r];
    f.querySelector('[data-rep-hint]').textContent = hint;
  };

  f.addEventListener('change', (e) => {
    const n = e.target.name;
    if (n === 'tipo') {
      const tp = cur();
      if (tp !== 'transferencia') f.querySelector('[data-cats]').innerHTML = catGrid(tp);
      f.origem.innerHTML = origemOptions(tp === 'despesa' ? 'despesa' : 'receita', f.origem.value);
      refreshTipo();
      refreshOrigem();
    }
    if (n === 'origem') refreshOrigem();
    if (n === 'data') { refreshOrigem(); refreshPagoHint(); refreshAtalhosData(); }
    if (n === 'fatura') touched.fatura = true;
    if (n === 'pago') { touched.pago = true; refreshPagoHint(); }
    if (n === 'categoriaId') touched.cat = true;
    if (n === 'rep' || n === 'n') refreshRep();
  });
  f.addEventListener('input', (e) => {
    if (e.target.matches('[data-date]')) refreshAtalhosData();
    if (e.target.name === 'valor' || e.target.name === 'n') refreshRep();
    if (e.target.name === 'descricao' && !t && cur() !== 'transferencia') {
      const prev = [...db.transacoes].reverse().find((x) => x.tipo === cur() && x.descricao.toLowerCase() === e.target.value.trim().toLowerCase());
      if (prev && !touched.cat) {
        const r = f.querySelector(`[name=categoriaId][value="${prev.categoriaId}"]`);
        if (r) r.checked = true;
        if (!f.tags.value && prev.tags?.length) f.tags.value = prev.tags.join(', ');
      }
    }
  });
  $$('[data-qd]', f).forEach((b) => (b.onclick = () => { f.data.value = addDaysISO(todayISO(), Number(b.dataset.qd)); f.data.dispatchEvent(new Event('change', { bubbles: true })); }));
  f.querySelector('[data-expand]').addEventListener('click', () => setExpanded(f.querySelector('#dlg-extra').hidden, true));
  f.querySelector('[data-del]')?.addEventListener('click', () => { dlg.close(); deleteTx(t.id); });
  refreshTipo();
  refreshOrigem();
  refreshAtalhosData();
  if (!t) refreshPagoHint();
  refreshRep();
}

function saveTx(f, t) {
  const valor = parseMoney(f.valor.value);
  if (valor <= 0) { f.valor.setCustomValidity('Informe um valor maior que zero.'); f.valor.reportValidity(); f.valor.oninput = () => f.valor.setCustomValidity(''); return false; }
  const tipo = t ? t.tipo : f.querySelector('[name=tipo]:checked').value;
  const isTr = tipo === 'transferencia';
  const [k, oid] = f.origem.value.split(':');
  const isCard = !isTr && k === 'cartao';
  if (isTr && (!f.destino.value || f.destino.value === oid)) {
    f.destino.setCustomValidity('Escolha uma conta de destino diferente da origem.'); f.destino.reportValidity(); f.destino.onchange = () => f.destino.setCustomValidity(''); return false;
  }
  const base = {
    tipo,
    descricao: f.descricao.value.trim() || (isTr ? `Transferência para ${getConta(f.destino.value).nome}` : ''),
    data: f.data.value,
    categoriaId: isTr ? null : f.querySelector('[name=categoriaId]:checked')?.value,
    contaId: isCard ? null : oid,
    contaDestinoId: isTr ? f.destino.value : null,
    cartaoId: isCard ? oid : null,
    fatura: isCard ? f.fatura.value : null,
    pago: isCard ? true : f.pago.checked,
    tags: parseTags(f.tags.value),
    obs: f.obs.value.trim(),
  };
  if (!isTr) { prefs.lastOrigem = f.origem.value; savePrefs(); }

  if (t) {
    const scope = f.querySelector('[name=scope]:checked')?.value || 'one';
    mutate(() => {
      const origemMudou = t.contaId !== base.contaId || t.cartaoId !== base.cartaoId;
      Object.assign(t, base, { valor });
      if (scope === 'next') {
        for (const o of db.transacoes) {
          if (o === t || o.grupo?.id !== t.grupo.id || o.grupo.i < t.grupo.i) continue;
          const diff = o.grupo.i - t.grupo.i;
          Object.assign(o, { descricao: base.descricao, categoriaId: base.categoriaId, tags: [...base.tags], obs: base.obs, valor, contaId: base.contaId, contaDestinoId: base.contaDestinoId, cartaoId: base.cartaoId });
          if (origemMudou || isCard) o.fatura = isCard ? addYM(base.fatura, diff) : null;
          if (!isCard && origemMudou) o.pago = false;
        }
      }
    }, isTr ? 'Transferência atualizada.' : 'Lançamento atualizado.');
    return;
  }

  const rep = f.rep.value;
  const n = rep === 'fixa' ? 12 : rep === 'unica' ? 1 : clamp(Number(f.n.value) || 2, 2, 72);
  const gid = n > 1 ? uid() : null;
  const parcela = rep === 'parcelada' ? Math.floor(valor / n) : valor;
  const resto = rep === 'parcelada' ? valor - parcela * n : 0;
  mutate(() => {
    for (let i = 0; i < n; i++) {
      db.transacoes.push(newTx({
        ...base,
        tags: [...base.tags],
        valor: parcela + (i === 0 ? resto : 0),
        data: addMonthsISO(base.data, i),
        fatura: isCard ? addYM(base.fatura, i) : null,
        pago: isCard ? true : i === 0 ? base.pago : false,
        grupo: gid ? { id: gid, i: i + 1, n, modo: rep } : null,
      }));
    }
  }, n > 1 ? `${n} lançamentos criados.` : { despesa: 'Despesa lançada.', receita: 'Receita lançada.', transferencia: 'Transferência registrada.' }[tipo]);
}

async function deleteTx(id) {
  const t = db.transacoes.find((x) => x.id === id);
  if (!t) return;
  let mode = 'one';
  if (t.grupo && t.grupo.n > 1) {
    mode = await ask(`"${t.descricao}" faz parte de uma série (${t.grupo.i}/${t.grupo.n}). O que deseja excluir?`, {
      title: 'Excluir lançamento',
      options: [{ value: 'one', label: 'Só este' }, { value: 'next', label: 'Este e os próximos' }, { value: 'all', label: 'A série inteira', cls: 'danger' }],
    });
    if (!mode) return;
  }
  mutate(() => {
    db.transacoes = db.transacoes.filter((o) => {
      if (mode === 'one') return o.id !== id;
      if (o.grupo?.id !== t.grupo.id) return true;
      return mode === 'next' ? o.grupo.i < t.grupo.i : false;
    });
  }, 'Lançamento excluído.');
}
