/* ---------- Ajustes ---------- */
VIEWS.ajustes = () => {
  const h = session.handle;
  const catList = (tipo) => db.categorias.filter((c) => c.tipo === tipo).map((c) => {
    const n = db.transacoes.filter((t) => t.categoriaId === c.id).length;
    return `<li><span class="ico">${c.icone}</span><div class="grow"><strong>${esc(c.nome)}</strong><small>${n} lançamento(s)</small></div>
      <button class="btn sm ghost" data-act="editCat" data-id="${c.id}">Editar</button>
      <button class="icon-btn" data-act="delCat" data-id="${c.id}" aria-label="Excluir ${esc(c.nome)}"><svg><use href="#i-trash"/></svg></button></li>`;
  }).join('');
  return `<div class="page-head"><div class="grow"><h1>Ajustes</h1><p>Onde seus dados ficam, categorias e aparência.</p></div></div>
  <div class="grid grid-2">
    <section class="card"><div class="card-head"><h2>Onde seus dados ficam</h2></div>
      <div class="layers">
        <div class="layer"><span class="ico">🧠</span><div><strong>Navegador (automático)</strong><p>Cada alteração é salva neste navegador na hora. Rápido, mas se você limpar os dados do navegador, perde.</p></div></div>
        <div class="layer"><span class="ico">📄</span><div><strong>Arquivo no seu computador ${h ? `<span class="badge ${session.needsReconnect ? 'warn' : 'good'}">${session.needsReconnect ? '! Precisa reconectar' : '✓ Vinculado'}</span>` : ''}</strong>
          <p>${FS_SUPPORTED ? (h ? `Gravando em <b>${esc(h.name)}</b> a cada alteração. Coloque-o numa pasta do Drive, OneDrive ou Syncthing para ter cópia em outros lugares.` : 'Vincule um arquivo .json e o app grava nele automaticamente a cada alteração.') : 'Seu navegador não permite gravar arquivos diretamente (use Chrome ou Edge). Use backup manual abaixo.'}</p>
          ${FS_SUPPORTED ? `<div class="btn-row">${h ? `${session.needsReconnect ? '<button class="btn sm primary" data-act="reconnect">Reconectar</button>' : ''}<button class="btn sm" data-act="linkNew">Trocar por novo</button><button class="btn sm ghost" data-act="unlink">Desvincular</button>` : '<button class="btn sm primary" data-act="linkNew">Criar arquivo</button><button class="btn sm" data-act="linkOpen">Abrir arquivo existente</button>'}</div>` : ''}</div></div>
        <div class="layer"><span class="ico">💾</span><div><strong>Backup manual</strong><p>Baixe uma cópia ou importe um backup. Aceita também o arquivo do app antigo (versão Vue).</p>
          <div class="btn-row"><button class="btn sm" data-act="export">Baixar backup</button><button class="btn sm" data-act="import">Importar</button></div></div></div>
        <div class="layer"><span class="ico">🔒</span><div><strong>Proteção por senha ${session.key ? '<span class="badge good">✓ Ativa</span>' : ''}</strong>
          <p>Criptografa o arquivo, o backup e a cópia do navegador com AES-256. Se esquecer a senha, não há como recuperar.</p>
          <div class="btn-row">${CRYPTO_SUPPORTED ? (session.key ? '<button class="btn sm" data-act="setPass">Trocar senha</button><button class="btn sm ghost" data-act="removePass">Remover senha</button>' : '<button class="btn sm" data-act="setPass">Ativar senha</button>') : '<span class="small muted">Indisponível neste contexto.</span>'}</div></div></div>
      </div>
    </section>
    <section class="card"><div class="card-head"><h2>Categorias</h2><button class="btn sm" data-act="newCat">Nova categoria</button></div>
      <h3 class="muted small" style="text-transform:uppercase;letter-spacing:.05em">Despesas</h3><ul class="list">${catList('despesa')}</ul>
      <h3 class="muted small" style="text-transform:uppercase;letter-spacing:.05em;margin-top:16px">Receitas</h3><ul class="list">${catList('receita')}</ul>
    </section>
    <section class="card"><div class="card-head"><h2>Aparência e dados</h2></div>
      <div class="field"><span>Tema</span><div class="seg" role="group" aria-label="Tema">
        ${['auto', 'light', 'dark'].map((t) => `<button data-act="setTheme" data-v="${t}" aria-pressed="${prefs.theme === t}">${{ auto: 'Automático', light: 'Claro', dark: 'Escuro' }[t]}</button>`).join('')}</div></div>
      <div class="btn-row" style="margin-top:20px">
        <button class="btn" data-act="sample">Carregar dados de exemplo</button>
        <button class="btn danger" data-act="wipe">Apagar tudo</button>
      </div>
      <p class="small muted" style="margin-top:16px">Atalhos: <span class="kbd">D</span> nova despesa · <span class="kbd">R</span> nova receita · <span class="kbd">T</span> transferência · <span class="kbd">←</span> <span class="kbd">→</span> trocar mês · <span class="kbd">/</span> buscar · <span class="kbd">Ctrl</span>+<span class="kbd">Z</span> desfazer.</p>
      <p class="small muted"><strong>CashBuilder v${APP_VERSION}</strong> · dados no schema ${db.meta.schema} · atualizado em ${new Date(db.meta.atualizadoEm).toLocaleString('pt-BR')}</p>
    </section>
  </div>`;
};
