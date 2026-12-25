# CashBuilder

Aplicação de gestão financeira pessoal — SPA offline, sem backend, sem bundler.

## Pré-requisitos

- Navegador Chromium-based (Chrome, Edge, Brave) — necessário para a File System Access API
- Servidor HTTP local para servir os arquivos (ex.: Live Server no VS Code, ou `npx serve .`)

> **Atenção:** A aplicação **não funciona** aberta diretamente como `file://` devido às restrições de CORS dos módulos ES. Use um servidor HTTP local.

---

## Bibliotecas necessárias em `libs/`

Faça o download dos arquivos abaixo e coloque-os na pasta `libs/` antes de executar a aplicação:

| Arquivo | Versão | Download |
|---|---|---|
| `vue.esm-browser.js` | Vue 3 (latest stable) | [unpkg.com/vue@3/dist/vue.esm-browser.js](https://unpkg.com/vue@3/dist/vue.esm-browser.js) |
| `bootstrap.min.css` | Bootstrap 5 (latest stable) | [cdn.jsdelivr.net/npm/bootstrap@5/dist/css/bootstrap.min.css](https://cdn.jsdelivr.net/npm/bootstrap@5/dist/css/bootstrap.min.css) |
| `bootstrap.bundle.min.js` | Bootstrap 5 (inclui Popper) | [cdn.jsdelivr.net/npm/bootstrap@5/dist/js/bootstrap.bundle.min.js](https://cdn.jsdelivr.net/npm/bootstrap@5/dist/js/bootstrap.bundle.min.js) |
| `bootstrap-icons.css` | Bootstrap Icons (latest stable) | [cdn.jsdelivr.net/npm/bootstrap-icons@1/font/bootstrap-icons.css](https://cdn.jsdelivr.net/npm/bootstrap-icons@1/font/bootstrap-icons.css) |
| `chart.umd.min.js` | Chart.js 4 (latest stable) | [cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js](https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js) |

> **Nota sobre Bootstrap Icons:** O CSS de ícones referencia fontes por URL relativa. Se os ícones não aparecerem, baixe também a pasta `fonts/` do pacote Bootstrap Icons e coloque-a dentro de `libs/fonts/`.

### Download rápido via curl

```bash
mkdir libs

curl -o libs/vue.esm-browser.js https://unpkg.com/vue@3/dist/vue.esm-browser.js
curl -o libs/bootstrap.min.css https://cdn.jsdelivr.net/npm/bootstrap@5/dist/css/bootstrap.min.css
curl -o libs/bootstrap.bundle.min.js https://cdn.jsdelivr.net/npm/bootstrap@5/dist/js/bootstrap.bundle.min.js
curl -o libs/bootstrap-icons.css https://cdn.jsdelivr.net/npm/bootstrap-icons@1/font/bootstrap-icons.css
curl -o libs/chart.umd.min.js https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js
```

---

## Estrutura do projeto

O código está organizado por área funcional, com um pacote separado para os arquivos
base do sistema (`src/core/`). Cada área tem sua própria pasta em `src/features/`.

```
cashbuilder/
├── index.html              # Ponto de entrada da SPA (carrega app.js)
├── app.js                  # Bootstrap: createApp + registro global de componentes + mount
├── README.md               # Este arquivo
├── libs/                   # Bibliotecas de terceiros (Vue, Bootstrap, Chart.js)
└── src/
    ├── App.js              # Componente raiz (NavBar + RouterView + ToastContainer + ConfirmDialog)
    ├── core/               # Pacote base do sistema (infraestrutura compartilhada)
    │   ├── vue.js          # Re-exporta as APIs do Vue a partir de libs/vue.esm-browser.js
    │   ├── constants.js    # CATEGORIAS_PADRAO, ROUTES, PROTECTED_ROUTES
    │   ├── store.js        # store (estado global reativo)
    │   ├── utils.js        # formatCurrency, formatDate, parseDate, getLast12Months, formatMonthLabel, MESES_ABREV
    │   ├── router.js       # Router (roteador hash-based)
    │   ├── helpers.js      # scheduleAutoSave, payCardInvoice (e helpers internos)
    │   ├── index.js        # Barrel: re-exporta os símbolos do pacote base
    │   └── services/
    │       ├── FileSystemService.js
    │       ├── NotificationService.js
    │       ├── ValidationService.js
    │       └── CalculationService.js
    ├── components/         # Componentes de UI compartilhados
    │   ├── NavBar.js
    │   ├── RouterView.js
    │   ├── ToastContainer.js
    │   ├── ConfirmDialog.js
    │   ├── CurrencyInput.js
    │   ├── DateInput.js
    │   └── ChartWrapper.js
    ├── views/              # Views gerais (não atreladas a uma área específica)
    │   ├── WelcomeView.js
    │   └── DashboardView.js
    └── features/           # Áreas funcionais (cada uma com sua própria pasta)
        ├── contas/         # Contas        → AccountsView, AccountForm
        ├── cartoes/        # Cartões       → CardsView, CardForm, InvoicePaymentModal
        ├── transacoes/     # Transações    → TransactionsView, TransactionForm
        ├── orcamento/      # Orçamento     → BudgetView, BudgetForm
        ├── relatorios/     # Relatórios    → ReportsView
        └── configuracao/   # Configuração  → SettingsView, CategoryForm
```

### Como os arquivos são carregados

- `index.html` carrega `app.js` como módulo ES (`<script type="module">`).
- `app.js` importa `App` e todos os componentes/views/forms, registra-os globalmente
  (necessário porque o `RouterView` resolve as views por nome) e monta a aplicação.
- Os demais módulos importam do pacote base (`src/core/`) e das APIs do Vue
  (`src/core/vue.js`), garantindo que tudo seja carregado em conjunto ao subir a app.

---

## Como executar

```bash
# Opção 1 — usando npx serve
npx serve .

# Opção 2 — usando Python
python -m http.server 8080

# Opção 3 — VS Code Live Server
# Clique com botão direito em index.html → "Open with Live Server"
```

Acesse `http://localhost:8080` (ou a porta indicada) no Chrome/Edge.
