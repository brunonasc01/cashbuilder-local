function openCategoria(id) {
  const c = id ? db.categorias.find((x) => x.id === id) : null;
  const icone = c?.icone || '🧾';
  openForm({
    title: c ? 'Editar categoria' : 'Nova categoria',
    body: `<label class="field"><span>Nome</span><input class="input" name="nome" required maxlength="40" autofocus value="${esc(c?.nome || '')}"></label>
      <div class="field"><span>Tipo</span><div class="seg"><label><input type="radio" name="tipo" value="despesa" ${!c || c.tipo === 'despesa' ? 'checked' : ''} ${c ? 'disabled' : ''}>Despesa</label><label><input type="radio" name="tipo" value="receita" ${c?.tipo === 'receita' ? 'checked' : ''} ${c ? 'disabled' : ''}>Receita</label></div></div>
      <fieldset><legend>Ícone</legend><div class="emoji-grid" style="margin-top:6px">${[...new Set([icone, ...EMOJIS])].map((e) => `<label><input type="radio" name="icone" value="${e}" ${e === icone ? 'checked' : ''} aria-label="${e}">${e}</label>`).join('')}</div></fieldset>`,
    onSubmit: (f) => {
      const nome = f.nome.value.trim();
      const tipo = c ? c.tipo : f.querySelector('[name=tipo]:checked').value;
      if (db.categorias.some((x) => x !== c && x.tipo === tipo && x.nome.toLowerCase() === nome.toLowerCase())) {
        f.nome.setCustomValidity('Já existe uma categoria com esse nome.'); f.nome.reportValidity(); f.nome.oninput = () => f.nome.setCustomValidity(''); return false;
      }
      const ic = f.querySelector('[name=icone]:checked').value;
      mutate(() => { if (c) Object.assign(c, { nome, icone: ic }); else db.categorias.push({ id: uid(), nome, tipo, icone: ic }); }, c ? 'Categoria atualizada.' : 'Categoria criada.');
    },
  });
}

async function deleteCategoria(id) {
  const c = db.categorias.find((x) => x.id === id);
  const n = db.transacoes.filter((t) => t.categoriaId === id).length;
  const others = db.categorias.filter((x) => x.tipo === c.tipo && x.id !== id);
  if (!others.length) return toast('Mantenha ao menos uma categoria de cada tipo.');
  const destino = others.find((x) => /outr/i.test(x.nome)) || others[0];
  if (!(await ask(n ? `${n} lançamento(s) serão movidos para "${destino.nome}".` : `Excluir a categoria "${c.nome}"?`, { title: 'Excluir categoria', ok: 'Excluir', danger: true }))) return;
  mutate(() => {
    db.transacoes.forEach((t) => { if (t.categoriaId === id) t.categoriaId = destino.id; });
    db.orcamentos = db.orcamentos.filter((b) => b.categoriaId !== id);
    db.categorias = db.categorias.filter((x) => x.id !== id);
  }, 'Categoria excluída.');
}

function setBudget(catId, valor, m = ui.month) {
  const b = db.orcamentos.find((x) => x.categoriaId === catId && x.mes === m);
  if (!valor) { if (b) db.orcamentos = db.orcamentos.filter((x) => x !== b); }
  else if (b) b.valor = valor;
  else db.orcamentos.push({ id: uid(), categoriaId: catId, mes: m, valor });
}
