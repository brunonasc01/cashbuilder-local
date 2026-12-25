/* ==========================================================================
   Rendering and routing
   ========================================================================== */
function applyTheme() {
  const dark = prefs.theme === 'dark' || (prefs.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function renderNav() {
  const item = (v, label, icon) => `<a href="#${v}" ${ui.view === v ? 'aria-current="page"' : ''}><svg aria-hidden="true"><use href="#${icon}"/></svg><span>${label}</span></a>`;
  $('#nav').innerHTML = NAV.map(([v, l, i]) => item(v, l, i)).join('');
  $('#mnav').innerHTML = NAV.filter(([v]) => v !== 'relatorios').map(([v, l, i]) => item(v, l, i)).join('');
}

function updateStatus() {
  const h = session.handle;
  let cls = 'local', text = 'Salvo só neste navegador', act = 'goAjustes', detail = 'Vincule um arquivo em Ajustes para guardar no seu computador.';
  if (session.dirty) { cls = 'busy'; text = 'Salvando…'; act = ''; detail = ''; }
  else if (h && session.needsReconnect) { cls = 'warn'; text = `Reconectar ${h.name}`; act = 'reconnect'; detail = 'O navegador pede sua permissão de novo a cada sessão. Clique para reconectar.'; }
  else if (h && session.fileError) { cls = 'err'; text = 'Erro ao gravar arquivo'; act = 'goAjustes'; detail = session.fileError; }
  else if (h) { cls = 'ok'; text = `Salvo em ${h.name}`; act = 'goAjustes'; detail = session.savedAt ? `Última gravação às ${session.savedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : ''; }
  const lock = session.key ? ' 🔒' : '';
  $('#save-pill').innerHTML = `<button class="pill ${cls}" ${act ? `data-act="${act}"` : ''} title="${esc(detail)}" aria-label="${esc(text + (session.key ? ' (protegido por senha)' : ''))}"><span class="dot"></span><span class="txt">${esc(text)}</span>${lock}</button>`;
  $('#store-card').innerHTML = `<strong>${esc(text)}${lock}</strong>${esc(detail)}`;
}

function refreshDatalists() {
  const descs = [...new Set(db.transacoes.filter((t) => t.tipo !== 'pagamento').map((t) => t.descricao))].slice(-300);
  $('#dl-desc').innerHTML = descs.map((d) => `<option value="${esc(d)}">`).join('');
  $('#dl-tags').innerHTML = allTags().map((t) => `<option value="${esc(t)}">`).join('');
}

function render() {
  $('#month-label').textContent = ymLabel(ui.month);
  renderNav();
  $('#view').innerHTML = (VIEWS[ui.view] || VIEWS.painel)();
  refreshDatalists();
}

function route() {
  const v = location.hash.slice(1);
  ui.view = VIEWS[v] ? v : 'painel';
  ui.page = 1;
  render();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
