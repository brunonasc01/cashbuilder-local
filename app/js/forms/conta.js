function openConta(id) {
  const c = id ? getConta(id) : null;
  const f = openForm({
    title: c ? 'Editar conta' : 'Nova conta',
    body: `<label class="field"><span>Nome</span><input class="input" name="nome" required maxlength="60" autofocus placeholder="Ex.: Conta corrente" value="${esc(c?.nome || '')}"></label>
      <div class="row">
        <label class="field"><span>Tipo</span><select class="input" name="tipo">${Object.entries(TIPO_CONTA).map(([k, v]) => `<option value="${k}" ${c?.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="field"><span>Banco / instituição</span><span class="banco-campo"><span data-banco></span><input class="input" name="instituicao" maxlength="60" list="dl-bancos" autocomplete="off" placeholder="Ex.: Nubank" value="${esc(c?.instituicao || '')}"></span></label>
      </div>
      <datalist id="dl-bancos">${BANCOS.map((b) => `<option value="${esc(b.nome)}"></option>`).join('')}</datalist>
      <label class="field"><span>Saldo inicial</span><input class="input" name="saldo" data-money="neg" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${c ? moneyPlain(c.saldoInicial) : ''}"><span class="hint">Pode ficar em branco (zero). Use sinal de menos para saldo negativo.</span></label>`,
    extra: c ? '<button type="button" class="btn ghost" data-delc style="color:var(--neg)">Excluir</button>' : '',
    onSubmit: (f) => {
      const data = { nome: f.nome.value.trim(), tipo: f.tipo.value, instituicao: f.instituicao.value.trim(), saldoInicial: parseMoney(f.saldo.value) };
      mutate(() => { if (c) Object.assign(c, data); else db.contas.push({ id: uid(), ...data }); }, c ? 'Conta atualizada.' : 'Conta criada.');
    },
  });
  const previa = () => { $('[data-banco]', f).innerHTML = contaIcon({ nome: f.nome.value, tipo: f.tipo.value, instituicao: f.instituicao.value.trim() }); };
  f.addEventListener('input', previa);
  previa();
  $('#dlg [data-delc]')?.addEventListener('click', async () => {
    const n = db.transacoes.filter((t) => t.contaId === c.id || t.contaDestinoId === c.id).length;
    $('#dlg').close();
    if (!(await ask(n ? `A conta tem ${n} lançamento(s), que também serão excluídos.` : 'Excluir esta conta?', { title: `Excluir ${c.nome}`, ok: 'Excluir', danger: true }))) return;
    mutate(() => {
      db.contas = db.contas.filter((x) => x.id !== c.id);
      db.transacoes = db.transacoes.filter((t) => t.contaId !== c.id && t.contaDestinoId !== c.id);
      db.cartoes.forEach((k) => { if (k.contaId === c.id) k.contaId = db.contas[0]?.id || null; });
    }, 'Conta excluída.');
  });
}
