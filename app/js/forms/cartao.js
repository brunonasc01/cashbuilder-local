function openCartao(id) {
  const c = id ? getCartao(id) : null;
  const cor = c?.cor || CARD_COLORS[db.cartoes.length % CARD_COLORS.length];
  openForm({
    title: c ? 'Editar cartão' : 'Novo cartão',
    body: `<label class="field"><span>Nome</span><input class="input" name="nome" required maxlength="40" autofocus placeholder="Ex.: Cartão Roxo" value="${esc(c?.nome || '')}"></label>
      <div class="row">
        <label class="field"><span>Bandeira</span><input class="input" name="bandeira" maxlength="20" list="dl-band" value="${esc(c?.bandeira || '')}"><datalist id="dl-band"><option>Visa</option><option>Mastercard</option><option>Elo</option><option>American Express</option><option>Hipercard</option></datalist></label>
        <label class="field"><span>Limite</span><input class="input" name="limite" data-money inputmode="numeric" autocomplete="off" required placeholder="0,00" value="${c ? moneyPlain(c.limite) : ''}"></label>
      </div>
      <div class="row">
        <label class="field"><span>Dia do fechamento</span><input class="input" type="number" name="fechamento" min="1" max="31" required value="${c?.fechamento || 3}"></label>
        <label class="field"><span>Dia do vencimento</span><input class="input" type="number" name="vencimento" min="1" max="31" required value="${c?.vencimento || 10}"></label>
      </div>
      <label class="field"><span>Conta que paga a fatura</span><select class="input" name="contaId"><option value="">—</option>${db.contas.map((a) => `<option value="${a.id}" ${(c ? c.contaId : db.contas[0]?.id) === a.id ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}</select><span class="hint">Usada no saldo previsto e como padrão ao pagar a fatura.</span></label>
      <fieldset><legend>Cor</legend><div class="cores">${[...new Set([...CARD_COLORS, cor])].map((k) => `<label class="cor-chip" style="--cor:${esc(k)}"><input type="radio" name="cor" value="${esc(k)}" ${k === cor ? 'checked' : ''} aria-label="Cor ${esc(k)}"><span aria-hidden="true">✓</span></label>`).join('')}</div></fieldset>`,
    extra: c ? '<button type="button" class="btn ghost" data-delk style="color:var(--neg)">Excluir</button>' : '',
    onSubmit: (f) => {
      const data = { nome: f.nome.value.trim(), bandeira: f.bandeira.value.trim(), limite: parseMoney(f.limite.value), fechamento: clamp(Number(f.fechamento.value), 1, 31), vencimento: clamp(Number(f.vencimento.value), 1, 31), contaId: f.contaId.value || null, cor: f.querySelector('[name=cor]:checked')?.value || cor };
      mutate(() => {
        if (c) Object.assign(c, data);
        else { const nc = { id: uid(), ...data }; db.cartoes.push(nc); ui.cardSel = nc.id; }
      }, c ? 'Cartão atualizado.' : 'Cartão criado.');
    },
  });
  $('#dlg [data-delk]')?.addEventListener('click', async () => {
    const n = db.transacoes.filter((t) => t.cartaoId === c.id).length;
    $('#dlg').close();
    if (!(await ask(n ? `O cartão tem ${n} lançamento(s), que também serão excluídos.` : 'Excluir este cartão?', { title: `Excluir ${c.nome}`, ok: 'Excluir', danger: true }))) return;
    mutate(() => { db.cartoes = db.cartoes.filter((x) => x.id !== c.id); db.transacoes = db.transacoes.filter((t) => t.cartaoId !== c.id); ui.cardSel = null; }, 'Cartão excluído.');
  });
}
