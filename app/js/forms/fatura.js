/**
 * Pagamento de fatura. parcial=false quita o restante; parcial=true abate (antecipa) parte do valor,
 * o que reduz o saldo da fatura e libera limite na hora.
 */
function openPagarFatura(parcial = false) {
  const card = getCartao(ui.cardSel);
  const f0 = getFatura(card, ui.faturaSel || ui.month);
  if (!db.contas.length) return toast('Cadastre uma conta para pagar a fatura.');
  const hoje = todayISO();
  openForm({
    title: `${parcial ? 'Abater' : 'Pagar'} fatura de ${ymLabel(f0.key)}`,
    body: `<p class="muted">${esc(card.nome)} · total ${money(f0.total)}${f0.pago ? ` · já abatido ${money(f0.pago)}` : ''} · <b>falta ${money(f0.restante)}</b></p>
      <label class="field"><span>${parcial ? 'Valor a abater' : 'Valor do pagamento'}</span><input class="input money" name="valor" inputmode="decimal" required autofocus placeholder="0,00" value="${parcial ? '' : moneyPlain(f0.restante)}">
        <span class="hint">${parcial ? 'Antecipe parte da fatura quando quiser: o valor sai da conta agora, reduz o que falta pagar e libera limite no cartão.' : 'Se informar menos que o total, o restante continua em aberto.'}</span></label>
      ${parcial ? `<div class="quick">${[0.25, 0.5].map((p) => Math.round(f0.restante * p)).filter((v) => v > 0).map((v) => `<button type="button" class="btn sm" data-fill="${v}">${money(v)}</button>`).join('')}</div>` : ''}
      <div class="row">
        <label class="field"><span>Pagar com</span><select class="input" name="conta">${db.contas.map((a) => `<option value="${a.id}" ${a.id === card.contaId ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}</select></label>
        <label class="field"><span>Data</span><input class="input" type="date" name="data" required value="${parcial || hoje < f0.vencimento ? hoje : f0.vencimento}"></label>
      </div>`,
    submit: parcial ? 'Abater' : 'Registrar pagamento',
    onSubmit: (f) => {
      const v = parseMoney(f.valor.value);
      const fail = (msg) => { f.valor.setCustomValidity(msg); f.valor.reportValidity(); f.valor.oninput = () => f.valor.setCustomValidity(''); return false; };
      if (v <= 0) return fail('Informe um valor maior que zero.');
      if (v > f0.restante) return fail(`O valor passa do que falta pagar (${money(f0.restante)}).`);
      const isParcial = v < f0.restante;
      mutate(() => db.transacoes.push(newTx({
        tipo: 'pagamento',
        descricao: `${isParcial ? 'Abatimento' : 'Pagamento'} fatura ${card.nome} (${ymLabel(f0.key, true)})`,
        valor: v, data: f.data.value, contaId: f.conta.value, cartaoId: card.id, fatura: f0.key, pago: true,
      })), isParcial ? `Abatido ${money(v)}. Falta ${money(f0.restante - v)} nesta fatura.` : 'Fatura quitada.');
    },
  });
  $$('#dlg [data-fill]').forEach((b) => (b.onclick = () => { $('#dlg [name=valor]').value = moneyPlain(Number(b.dataset.fill)); }));
}
