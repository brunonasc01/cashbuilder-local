# Documento de Design Técnico — CashBuilder
## Visão Geral

O CashBuilder é uma Single Page Application (SPA) de gestão financeira pessoal que opera completamente offline no navegador. A aplicação utiliza Vue 3 via ES Modules nativos (sem build step), Bootstrap 5 para UI, Chart.js 4 para gráficos e a File System Access API para persistência de dados em arquivo JSON local.

### Decisões de Design Fundamentais

- **Sem bundler**: A aplicação carrega diretamente no browser via `<script type="module">`, eliminando a necessidade de Node.js, Vite ou Webpack.
- **Persistência local**: Todos os dados residem em um único arquivo JSON no sistema de arquivos do usuário, gerenciado pela File System Access API (suporte apenas em navegadores Chromium-based).
- **Estado reativo em memória**: O estado da aplicação é mantido em memória via `reactive()` do Vue 3 e sincronizado com o arquivo JSON a cada mutação.
- **Roteamento hash-based**: Navegação client-side implementada manualmente via `window.location.hash` e evento `hashchange`, sem dependência de biblioteca de roteamento.
- **Sem backend**: Nenhuma requisição de rede é realizada para persistência ou sincronização.

---

## Arquitetura

### Diagrama de Arquitetura Geral

```mermaid
graph TB
    subgraph Browser["Navegador (Chromium-based)"]
        subgraph App["CashBuilder SPA"]
            Router["Router (hash-based)"]
            Store["AppStore (reactive state)"]
            
            subgraph Views["Views / Seções"]
                Welcome["WelcomeView"]
                Dashboard["DashboardView"]
                Accounts["AccountsView"]
                Cards["CardsView"]
                Transactions["TransactionsView"]
                Budget["BudgetView"]
                Reports["ReportsView"]
                Settings["SettingsView"]
            end
            
            subgraph Services["Serviços"]
                FSService["FileSystemService"]
                CalcService["CalculationService"]
                ValidationService["ValidationService"]
                NotificationService["NotificationService"]
            end
            
            subgraph Components["Componentes Compartilhados"]
                Modal["ModalComponent"]
                Toast["ToastComponent"]
                ConfirmDialog["ConfirmDialogComponent"]
                CurrencyInput["CurrencyInputComponent"]
                DateInput["DateInputComponent"]
                ChartWrapper["ChartWrapperComponent"]
            end
        end
        
        subgraph Libs["Bibliotecas Locais (libs/)"]
            Vue["vue.esm-browser.js"]
            Bootstrap["bootstrap.bundle.min.js"]
            ChartJS["chart.umd.min.js"]
            DateFns["date-fns (via CDN ESM)"]
        end
        
        FSAccess["File System Access API"]
    end
    
    subgraph FS["Sistema de Arquivos Local"]
        JSONFile["cashbuilder-data.json"]
    end
    
    Router --> Views
    Views --> Store
    Views --> Services
    Store --> FSService
    FSService --> FSAccess
    FSAccess --> JSONFile
    Views --> Components
    Components --> ChartJS
```

### Fluxo de Dados

```mermaid
sequenceDiagram
    participant User as Usuário
    participant View as View/Componente
    participant Store as AppStore
    participant FSService as FileSystemService
    participant FS as Arquivo JSON

    User->>View: Ação (criar/editar/excluir)
    View->>View: Validação local
    View->>Store: Mutação de estado
    Store->>Store: Atualiza estado reativo
    Store->>FSService: persistData(state)
    FSService->>FS: writeFile(JSON.stringify(state))
    FS-->>FSService: Confirmação
    FSService-->>Store: Sucesso/Erro
    Store-->>View: Estado atualizado (reatividade)
    View-->>User: Feedback visual (toast)
```

---

## Estrutura de Arquivos

```
cashbuilder/
├── index.html              # Ponto de entrada único da SPA
├── app.js                  # Módulo principal: inicialização, router, store, componentes
└── libs/
    ├── vue.esm-browser.js  # Vue 3 (ES Module para browser)
    ├── bootstrap.min.css   # Bootstrap 5 CSS
    ├── bootstrap.bundle.min.js  # Bootstrap 5 JS (inclui Popper)
    ├── bootstrap-icons.css # Bootstrap Icons
    └── chart.umd.min.js    # Chart.js 4
```

O arquivo `app.js` é o único módulo JavaScript da aplicação. Toda a lógica — store, serviços, componentes Vue e roteador — é definida neste arquivo para manter a estrutura simples e sem build step.

---

## Componentes e Interfaces

### Estrutura de Componentes Vue

```mermaid
graph TD
    App["App (root)"]
    App --> NavBar["NavBar"]
    App --> RouterView["RouterView (dinâmico)"]
    App --> ToastContainer["ToastContainer"]
    App --> ConfirmDialog["ConfirmDialog"]
    
    RouterView --> WelcomeView
    RouterView --> DashboardView
    RouterView --> AccountsView
    RouterView --> CardsView
    RouterView --> TransactionsView
    RouterView --> BudgetView
    RouterView --> ReportsView
    RouterView --> SettingsView
    
    AccountsView --> AccountForm["AccountForm (modal)"]
    AccountsView --> AccountList["AccountList"]
    AccountList --> AccountCard["AccountCard"]
    
    CardsView --> CardForm["CardForm (modal)"]
    CardsView --> CardList["CardList"]
    CardList --> CreditCardCard["CreditCardCard"]
    CreditCardCard --> InvoicePaymentModal["InvoicePaymentModal"]
    
    TransactionsView --> TransactionForm["TransactionForm (modal)"]
    TransactionsView --> TransactionFilters["TransactionFilters"]
    TransactionsView --> TransactionList["TransactionList"]
    TransactionsView --> TransactionSummary["TransactionSummary"]
    
    BudgetView --> BudgetForm["BudgetForm (modal)"]
    BudgetView --> BudgetPeriodSelector["BudgetPeriodSelector"]
    BudgetView --> BudgetTable["BudgetTable"]
    BudgetView --> BudgetSummary["BudgetSummary"]
    
    ReportsView --> PeriodSelector["PeriodSelector"]
    ReportsView --> CashFlowReport["CashFlowReport"]
    ReportsView --> PatrimonyReport["PatrimonyReport"]
    ReportsView --> BudgetVsActualReport["BudgetVsActualReport"]
    ReportsView --> CardExpensesReport["CardExpensesReport"]
    ReportsView --> ExpensesPieChart["ExpensesPieChart (Chart.js)"]
    ReportsView --> MonthlyBarChart["MonthlyBarChart (Chart.js)"]
    ReportsView --> NetBalanceLineChart["NetBalanceLineChart (Chart.js)"]
    
    SettingsView --> CategoryManager["CategoryManager"]
    CategoryManager --> CategoryForm["CategoryForm (modal)"]
```

### Interface do AppStore

```javascript
// Estado global reativo
const store = reactive({
  // Controle de arquivo
  fileHandle: null,          // FileSystemFileHandle | null
  isFileOpen: false,
  isSaving: false,
  lastSaveError: null,
  
  // Dados da aplicação
  data: {
    accounts: [],            // ContaBancaria[]
    cards: [],               // CartaoCredito[]
    transactions: [],        // Transacao[]
    categories: [],          // Categoria[] (apenas personalizadas)
    budgets: [],             // Orcamento[]
    meta: {
      version: "1.0.0",
      createdAt: "",
      updatedAt: ""
    }
  },
  
  // Estado de UI
  currentRoute: "welcome",
  notifications: [],         // Toast[]
  confirmDialog: null        // ConfirmDialogState | null
})
```

### Interface do FileSystemService

```javascript
const FileSystemService = {
  async createNewFile(): Promise<FileSystemFileHandle>,
  async openExistingFile(): Promise<FileSystemFileHandle>,
  async readFile(handle: FileSystemFileHandle): Promise<AppData>,
  async writeFile(handle: FileSystemFileHandle, data: AppData): Promise<void>,
  validateSchema(data: unknown): ValidationResult
}
```

### Interface do CalculationService

```javascript
const CalculationService = {
  // Contas
  getAccountBalance(accountId, transactions): number,
  getAccountProjectedBalance(accountId, transactions): number,
  
  // Cartões
  getCardInvoicePeriod(card, referenceDate): { start: Date, end: Date },
  getCardInvoiceTotal(cardId, period, transactions): number,
  getCardAvailableLimit(card, transactions): number,
  
  // Transações
  getTransactionsByPeriod(transactions, month, year): Transacao[],
  getPeriodTotals(transactions, month, year): { income: number, expense: number, net: number },
  
  // Orçamentos
  getBudgetRealized(categoryId, month, year, transactions): number,
  
  // Relatórios
  getLast12MonthsData(transactions, accounts): MonthlyData[],
  getExpensesByCategory(transactions, month, year): CategoryExpense[]
}
```

---
## Modelos de Dados

### Schema JSON Completo

O arquivo de dados é um único objeto JSON com a seguinte estrutura raiz:

```json
{
  "meta": {
    "version": "1.0.0",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T14:22:00.000Z"
  },
  "accounts": [],
  "cards": [],
  "transactions": [],
  "categories": [],
  "budgets": []
}
```

### ContaBancaria

```typescript
interface ContaBancaria {
  id: string;                    // UUID gerado por crypto.randomUUID()
  nome: string;                  // max 100 chars, obrigatório
  tipo: "corrente" | "poupanca" | "investimento" | "outro";  // obrigatório
  instituicao: string | null;    // max 100 chars, opcional
  saldoInicial: number;          // entre -9999999.99 e 9999999.99, obrigatório
  criadoEm: string;              // ISO 8601
  atualizadoEm: string;          // ISO 8601
}
```

**Exemplo:**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "nome": "Conta Corrente Nubank",
  "tipo": "corrente",
  "instituicao": "Nubank",
  "saldoInicial": 1500.00,
  "criadoEm": "2024-01-01T00:00:00.000Z",
  "atualizadoEm": "2024-01-01T00:00:00.000Z"
}
```

### CartaoCredito

```typescript
interface CartaoCredito {
  id: string;                    // UUID
  nome: string;                  // max 100 chars, obrigatório
  bandeira: string | null;       // opcional (ex: "Visa", "Mastercard")
  limite: number;                // entre 0.01 e 9999999.99, obrigatório
  diaFechamento: number;         // inteiro entre 1 e 31, obrigatório
  criadoEm: string;              // ISO 8601
  atualizadoEm: string;          // ISO 8601
}
```

**Exemplo:**
```json
{
  "id": "660e8400-e29b-41d4-a716-446655440001",
  "nome": "Nubank Roxinho",
  "bandeira": "Mastercard",
  "limite": 5000.00,
  "diaFechamento": 3,
  "criadoEm": "2024-01-01T00:00:00.000Z",
  "atualizadoEm": "2024-01-01T00:00:00.000Z"
}
```

### Transacao

```typescript
interface Transacao {
  id: string;                    // UUID
  descricao: string;             // max 200 chars, obrigatório
  valor: number;                 // entre 0.01 e 9999999.99, obrigatório
  data: string;                  // formato "YYYY-MM-DD", obrigatório
  tipo: "receita" | "despesa";   // obrigatório
  categoriaId: string;           // UUID da Categoria, obrigatório
  origemTipo: "conta" | "cartao"; // obrigatório
  origemId: string;              // UUID da ContaBancaria ou CartaoCredito, obrigatório
  status: "pendente" | "efetivada"; // obrigatório
  criadoEm: string;              // ISO 8601
  atualizadoEm: string;          // ISO 8601
}
```

**Regra de negócio**: Transações com `origemTipo === "cartao"` sempre têm `status === "pendente"` até o pagamento da fatura.

**Exemplo:**
```json
{
  "id": "770e8400-e29b-41d4-a716-446655440002",
  "descricao": "Supermercado Extra",
  "valor": 250.75,
  "data": "2024-01-15",
  "tipo": "despesa",
  "categoriaId": "cat-alimentacao",
  "origemTipo": "cartao",
  "origemId": "660e8400-e29b-41d4-a716-446655440001",
  "status": "pendente",
  "criadoEm": "2024-01-15T10:00:00.000Z",
  "atualizadoEm": "2024-01-15T10:00:00.000Z"
}
```

### Categoria

```typescript
interface Categoria {
  id: string;                    // UUID para personalizadas; ID fixo para padrão
  nome: string;                  // max 50 chars, obrigatório
  tipo: "receita" | "despesa";   // obrigatório
  isPadrao: boolean;             // true = categoria padrão imutável
  criadoEm: string;              // ISO 8601
}
```

**Categorias padrão** são definidas como constante no código (não gravadas no arquivo JSON):

```javascript
const CATEGORIAS_PADRAO = [
  // Receitas
  { id: "cat-salario",       nome: "Salário",       tipo: "receita", isPadrao: true },
  { id: "cat-freelance",     nome: "Freelance",     tipo: "receita", isPadrao: true },
  { id: "cat-investimentos", nome: "Investimentos", tipo: "receita", isPadrao: true },
  { id: "cat-outros-rec",    nome: "Outros",        tipo: "receita", isPadrao: true },
  // Despesas
  { id: "cat-alimentacao",   nome: "Alimentação",   tipo: "despesa", isPadrao: true },
  { id: "cat-transporte",    nome: "Transporte",    tipo: "despesa", isPadrao: true },
  { id: "cat-moradia",       nome: "Moradia",       tipo: "despesa", isPadrao: true },
  { id: "cat-saude",         nome: "Saúde",         tipo: "despesa", isPadrao: true },
  { id: "cat-educacao",      nome: "Educação",      tipo: "despesa", isPadrao: true },
  { id: "cat-lazer",         nome: "Lazer",         tipo: "despesa", isPadrao: true },
  { id: "cat-outros-desp",   nome: "Outros",        tipo: "despesa", isPadrao: true },
]
```

O array `categories` no arquivo JSON armazena **apenas** as categorias personalizadas criadas pelo usuário.

### Orcamento

```typescript
interface Orcamento {
  id: string;                    // UUID
  categoriaId: string;           // UUID da Categoria, obrigatório
  tipo: "receita" | "despesa";   // deve corresponder ao tipo da Categoria
  mes: number;                   // 1-12, obrigatório
  ano: number;                   // ex: 2024, obrigatório
  valorPlanejado: number;        // entre 0.01 e 9999999.99, obrigatório
  criadoEm: string;              // ISO 8601
  atualizadoEm: string;          // ISO 8601
}
```

**Restrição de unicidade**: A combinação `(categoriaId, mes, ano)` deve ser única.

**Exemplo:**
```json
{
  "id": "880e8400-e29b-41d4-a716-446655440003",
  "categoriaId": "cat-alimentacao",
  "tipo": "despesa",
  "mes": 1,
  "ano": 2024,
  "valorPlanejado": 800.00,
  "criadoEm": "2024-01-01T00:00:00.000Z",
  "atualizadoEm": "2024-01-01T00:00:00.000Z"
}
```

### Diagrama de Relacionamentos

```mermaid
erDiagram
    ContaBancaria {
        string id PK
        string nome
        string tipo
        string instituicao
        number saldoInicial
    }
    
    CartaoCredito {
        string id PK
        string nome
        string bandeira
        number limite
        number diaFechamento
    }
    
    Categoria {
        string id PK
        string nome
        string tipo
        boolean isPadrao
    }
    
    Transacao {
        string id PK
        string descricao
        number valor
        string data
        string tipo
        string categoriaId FK
        string origemTipo
        string origemId FK
        string status
    }
    
    Orcamento {
        string id PK
        string categoriaId FK
        string tipo
        number mes
        number ano
        number valorPlanejado
    }
    
    Categoria ||--o{ Transacao : "classifica"
    Categoria ||--o{ Orcamento : "planeja"
    ContaBancaria ||--o{ Transacao : "origina"
    CartaoCredito ||--o{ Transacao : "origina"
```

---
## Camada de Persistência

### FileSystemService

O `FileSystemService` encapsula toda a interação com a File System Access API. É o único ponto de acesso ao sistema de arquivos.

```javascript
const FileSystemService = {
  
  /**
   * Abre o diálogo para criar um novo arquivo JSON.
   * Inicializa o arquivo com o schema vazio.
   * @returns {Promise<FileSystemFileHandle>}
   */
  async createNewFile() {
    const handle = await window.showSaveFilePicker({
      suggestedName: 'cashbuilder-data.json',
      types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }]
    })
    const emptyData = this._createEmptySchema()
    await this._writeToHandle(handle, emptyData)
    return handle
  },

  /**
   * Abre o diálogo para selecionar um arquivo JSON existente.
   * @returns {Promise<FileSystemFileHandle>}
   */
  async openExistingFile() {
    const [handle] = await window.showOpenFilePicker({
      types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }]
    })
    return handle
  },

  /**
   * Lê e parseia o conteúdo do arquivo.
   * @param {FileSystemFileHandle} handle
   * @returns {Promise<AppData>}
   * @throws {Error} Se o JSON for inválido ou o schema não conformar
   */
  async readFile(handle) {
    const file = await handle.getFile()
    const text = await file.text()
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      throw new Error('JSON_INVALID: O arquivo não contém um JSON válido.')
    }
    const validation = this.validateSchema(parsed)
    if (!validation.valid) {
      throw new Error(`SCHEMA_INVALID: ${validation.message}`)
    }
    return parsed
  },

  /**
   * Serializa e grava o estado no arquivo.
   * Aborta se a serialização produzir JSON inválido.
   * @param {FileSystemFileHandle} handle
   * @param {AppData} data
   */
  async writeFile(handle, data) {
    const json = JSON.stringify(data, null, 2)
    // Verificação de sanidade: re-parsear para garantir JSON válido
    JSON.parse(json)
    await this._writeToHandle(handle, data)
  },

  async _writeToHandle(handle, data) {
    const writable = await handle.createWritable()
    await writable.write(JSON.stringify(data, null, 2))
    await writable.close()
  },

  _createEmptySchema() {
    return {
      meta: {
        version: '1.0.0',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      accounts: [],
      cards: [],
      transactions: [],
      categories: [],
      budgets: []
    }
  },

  /**
   * Valida a estrutura do JSON carregado.
   * @param {unknown} data
   * @returns {{ valid: boolean, message: string }}
   */
  validateSchema(data) {
    if (typeof data !== 'object' || data === null) {
      return { valid: false, message: 'Raiz do arquivo deve ser um objeto JSON.' }
    }
    const requiredArrays = ['accounts', 'cards', 'transactions', 'categories', 'budgets']
    for (const key of requiredArrays) {
      if (!Array.isArray(data[key])) {
        return { valid: false, message: `Campo obrigatório ausente ou inválido: "${key}" deve ser um array.` }
      }
    }
    // Validação de entidades individuais
    for (const account of data.accounts) {
      const err = this._validateAccount(account)
      if (err) return { valid: false, message: `Conta inválida (id: ${account?.id}): ${err}` }
    }
    for (const card of data.cards) {
      const err = this._validateCard(card)
      if (err) return { valid: false, message: `Cartão inválido (id: ${card?.id}): ${err}` }
    }
    for (const tx of data.transactions) {
      const err = this._validateTransaction(tx)
      if (err) return { valid: false, message: `Transação inválida (id: ${tx?.id}): ${err}` }
    }
    return { valid: true, message: '' }
  },

  _validateAccount(a) {
    if (!a.id || typeof a.id !== 'string') return 'id ausente ou inválido'
    if (!a.nome || typeof a.nome !== 'string') return 'nome ausente ou inválido'
    if (!['corrente','poupanca','investimento','outro'].includes(a.tipo)) return 'tipo inválido'
    if (typeof a.saldoInicial !== 'number') return 'saldoInicial deve ser número'
    return null
  },

  _validateCard(c) {
    if (!c.id || typeof c.id !== 'string') return 'id ausente ou inválido'
    if (!c.nome || typeof c.nome !== 'string') return 'nome ausente ou inválido'
    if (typeof c.limite !== 'number' || c.limite <= 0) return 'limite deve ser número positivo'
    if (!Number.isInteger(c.diaFechamento) || c.diaFechamento < 1 || c.diaFechamento > 31) return 'diaFechamento deve ser inteiro entre 1 e 31'
    return null
  },

  _validateTransaction(t) {
    if (!t.id || typeof t.id !== 'string') return 'id ausente ou inválido'
    if (!t.descricao || typeof t.descricao !== 'string') return 'descricao ausente ou inválida'
    if (typeof t.valor !== 'number' || t.valor <= 0) return 'valor deve ser número positivo'
    if (!t.data || !/^\d{4}-\d{2}-\d{2}$/.test(t.data)) return 'data deve estar no formato YYYY-MM-DD'
    if (!['receita','despesa'].includes(t.tipo)) return 'tipo inválido'
    if (!['pendente','efetivada'].includes(t.status)) return 'status inválido'
    if (!['conta','cartao'].includes(t.origemTipo)) return 'origemTipo inválido'
    return null
  }
}
```

### Estratégia de Persistência Automática

A gravação é disparada automaticamente após cada mutação de estado, com debounce de 500ms para evitar gravações excessivas em operações em lote:

```javascript
// No AppStore
let saveTimer = null

function scheduleAutoSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    if (!store.fileHandle) return
    store.isSaving = true
    try {
      store.data.meta.updatedAt = new Date().toISOString()
      await FileSystemService.writeFile(store.fileHandle, store.data)
      store.lastSaveError = null
    } catch (err) {
      store.lastSaveError = err.message
      NotificationService.error('Erro ao salvar: os dados não foram gravados no arquivo.')
    } finally {
      store.isSaving = false
    }
  }, 500)
}
```

---

## Lógica de Negócio Principal

### Cálculo de Saldo de Conta Bancária

```javascript
// Saldo efetivado: saldoInicial + receitas efetivadas - despesas efetivadas
function getAccountBalance(accountId, transactions) {
  const accountTxs = transactions.filter(
    t => t.origemTipo === 'conta' && t.origemId === accountId && t.status === 'efetivada'
  )
  return accountTxs.reduce((acc, t) => {
    return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
  }, store.data.accounts.find(a => a.id === accountId).saldoInicial)
}

// Saldo projetado: inclui também transações pendentes
function getAccountProjectedBalance(accountId, transactions) {
  const accountTxs = transactions.filter(
    t => t.origemTipo === 'conta' && t.origemId === accountId
  )
  return accountTxs.reduce((acc, t) => {
    return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
  }, store.data.accounts.find(a => a.id === accountId).saldoInicial)
}
```

### Cálculo do Período de Faturamento do Cartão

O período de faturamento começa no dia seguinte ao fechamento do mês anterior e termina no dia de fechamento do mês corrente.

```javascript
/**
 * Retorna o período de faturamento que contém a data de referência.
 * Ex: cartão com diaFechamento=3, referência=2024-01-15
 *   → período: 2023-12-04 a 2024-01-03
 */
function getCardInvoicePeriod(card, referenceDate) {
  const ref = new Date(referenceDate)
  const day = ref.getDate()
  const month = ref.getMonth() // 0-indexed
  const year = ref.getFullYear()
  const closing = card.diaFechamento

  let endDate, startDate

  if (day <= closing) {
    // Ainda no período que fecha este mês
    endDate = new Date(year, month, closing)
    startDate = new Date(year, month - 1, closing + 1)
  } else {
    // Já passou o fechamento, período que fecha no próximo mês
    endDate = new Date(year, month + 1, closing)
    startDate = new Date(year, month, closing + 1)
  }

  return { start: startDate, end: endDate }
}

function getCardInvoiceTotal(cardId, period, transactions) {
  return transactions
    .filter(t => {
      if (t.origemTipo !== 'cartao' || t.origemId !== cardId || t.tipo !== 'despesa') return false
      const txDate = new Date(t.data)
      return txDate >= period.start && txDate <= period.end
    })
    .reduce((sum, t) => sum + t.valor, 0)
}

function getCardAvailableLimit(card, transactions) {
  const period = getCardInvoicePeriod(card, new Date())
  const total = getCardInvoiceTotal(card.id, period, transactions)
  return card.limite - total
}
```

### Cálculo de Orçamento Realizado

```javascript
/**
 * Soma todas as transações (pendentes + efetivadas) de uma categoria em um período.
 * Transações de cartão de crédito são incluídas pelo mês da data da transação,
 * não pelo período de faturamento.
 */
function getBudgetRealized(categoryId, mes, ano, transactions) {
  return transactions
    .filter(t => {
      if (t.categoriaId !== categoryId) return false
      const txDate = new Date(t.data)
      return txDate.getMonth() + 1 === mes && txDate.getFullYear() === ano
    })
    .reduce((sum, t) => sum + t.valor, 0)
}
```

### Pagamento de Fatura

```javascript
async function payCardInvoice(cardId, period, paymentAccountId, amountPaid) {
  const invoiceTotal = getCardInvoiceTotal(cardId, period, store.data.transactions)
  
  if (Math.abs(amountPaid - invoiceTotal) > 0.01) {
    // Exibe aviso de divergência — usuário confirma ou cancela
    const confirmed = await NotificationService.confirm(
      `O valor informado (${formatCurrency(amountPaid)}) difere do total da fatura ` +
      `(${formatCurrency(invoiceTotal)}). Deseja confirmar o pagamento assim mesmo?`
    )
    if (!confirmed) return
  }

  // 1. Efetivar todas as transações pendentes do cartão no período
  store.data.transactions
    .filter(t => t.origemTipo === 'cartao' && t.origemId === cardId && t.status === 'pendente')
    .filter(t => {
      const txDate = new Date(t.data)
      return txDate >= period.start && txDate <= period.end
    })
    .forEach(t => {
      t.status = 'efetivada'
      t.atualizadoEm = new Date().toISOString()
    })

  // 2. Registrar despesa efetivada na conta de débito
  const paymentTx = {
    id: crypto.randomUUID(),
    descricao: `Pagamento fatura ${getCardName(cardId)} ${formatPeriod(period)}`,
    valor: amountPaid,
    data: new Date().toISOString().split('T')[0],
    tipo: 'despesa',
    categoriaId: 'cat-outros-desp',
    origemTipo: 'conta',
    origemId: paymentAccountId,
    status: 'efetivada',
    criadoEm: new Date().toISOString(),
    atualizadoEm: new Date().toISOString()
  }
  store.data.transactions.push(paymentTx)
  scheduleAutoSave()
}
```

---

## Roteamento Client-Side

O roteamento é implementado via `window.location.hash` para compatibilidade com abertura direta de arquivo (`file://` protocol) e para evitar a necessidade de servidor HTTP para reescritas de URL.

```javascript
const ROUTES = {
  'welcome':      WelcomeView,
  'dashboard':    DashboardView,
  'accounts':     AccountsView,
  'cards':        CardsView,
  'transactions': TransactionsView,
  'budget':       BudgetView,
  'reports':      ReportsView,
  'settings':     SettingsView,
}

const Router = {
  currentRoute: ref('welcome'),

  init() {
    // Lê a rota inicial da hash
    this._syncFromHash()
    // Escuta mudanças de hash (botões voltar/avançar do browser)
    window.addEventListener('hashchange', () => this._syncFromHash())
  },

  navigate(route) {
    if (!ROUTES[route]) return
    // Bloqueia navegação se não há arquivo aberto (exceto para 'welcome')
    if (!store.isFileOpen && route !== 'welcome') return
    window.location.hash = route
    this.currentRoute.value = route
  },

  _syncFromHash() {
    const hash = window.location.hash.replace('#', '') || 'welcome'
    const route = ROUTES[hash] ? hash : 'welcome'
    // Redireciona para welcome se não há arquivo aberto
    if (!store.isFileOpen && route !== 'welcome') {
      this.currentRoute.value = 'welcome'
      window.location.hash = 'welcome'
      return
    }
    this.currentRoute.value = route
  }
}
```

**URLs resultantes:**
- `index.html#welcome` → Tela de boas-vindas
- `index.html#dashboard` → Dashboard
- `index.html#accounts` → Contas Bancárias
- `index.html#cards` → Cartões de Crédito
- `index.html#transactions` → Transações
- `index.html#budget` → Orçamento
- `index.html#reports` → Relatórios
- `index.html#settings` → Configurações

---

## Integração com Chart.js

Os gráficos são encapsulados em componentes Vue que gerenciam o ciclo de vida da instância Chart.js:

```javascript
const ChartWrapper = {
  props: ['type', 'data', 'options'],
  
  template: `<canvas ref="canvas"></canvas>`,
  
  setup(props) {
    const canvas = ref(null)
    let chartInstance = null

    onMounted(() => {
      chartInstance = new Chart(canvas.value, {
        type: props.type,
        data: props.data,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom' },
            tooltip: {
              callbacks: {
                label: (ctx) => formatCurrency(ctx.parsed.y ?? ctx.parsed)
              }
            }
          },
          ...props.options
        }
      })
    })

    // Atualiza o gráfico quando os dados mudam
    watch(() => props.data, (newData) => {
      if (chartInstance) {
        chartInstance.data = newData
        chartInstance.update()
      }
    }, { deep: true })

    onUnmounted(() => {
      if (chartInstance) chartInstance.destroy()
    })

    return { canvas }
  }
}
```

### Configurações dos Gráficos

**Gráfico de Pizza — Despesas por Categoria:**
```javascript
const pieChartData = computed(() => {
  const expenses = CalculationService.getExpensesByCategory(
    store.data.transactions, selectedMonth.value, selectedYear.value
  )
  return {
    labels: expenses.map(e => e.categoryName),
    datasets: [{
      data: expenses.map(e => e.total),
      backgroundColor: CHART_COLORS
    }]
  }
})
```

**Gráfico de Barras — Receitas vs Despesas (12 meses):**
```javascript
const barChartData = computed(() => {
  const months = CalculationService.getLast12Months()
  return {
    labels: months.map(m => formatMonthLabel(m)),
    datasets: [
      {
        label: 'Receitas',
        data: months.map(m => CalculationService.getPeriodTotals(
          store.data.transactions, m.month, m.year
        ).income),
        backgroundColor: '#198754'
      },
      {
        label: 'Despesas',
        data: months.map(m => CalculationService.getPeriodTotals(
          store.data.transactions, m.month, m.year
        ).expense),
        backgroundColor: '#dc3545'
      }
    ]
  }
})
```

**Gráfico de Linha — Saldo Líquido Mensal (12 meses):**
```javascript
const lineChartData = computed(() => {
  const months = CalculationService.getLast12Months()
  return {
    labels: months.map(m => formatMonthLabel(m)),
    datasets: [{
      label: 'Saldo Líquido',
      data: months.map(m => {
        const totals = CalculationService.getPeriodTotals(
          store.data.transactions, m.month, m.year
        )
        return totals.income - totals.expense
      }),
      borderColor: '#0d6efd',
      tension: 0.3,
      fill: false
    }]
  }
})
```

---
## Tratamento de Erros e Validações

### Estratégia de Validação

A validação ocorre em duas camadas:

1. **Validação de formulário (UI)**: Verificações imediatas no componente antes de submeter ao store.
2. **Validação de schema (persistência)**: Verificação estrutural ao abrir o arquivo.

### ValidationService

```javascript
const ValidationService = {

  validateAccount(data) {
    const errors = {}
    if (!data.nome?.trim()) errors.nome = 'Nome é obrigatório.'
    if (data.nome?.length > 100) errors.nome = 'Nome deve ter no máximo 100 caracteres.'
    if (!data.tipo) errors.tipo = 'Tipo é obrigatório.'
    if (data.instituicao?.length > 100) errors.instituicao = 'Instituição deve ter no máximo 100 caracteres.'
    if (data.saldoInicial === null || data.saldoInicial === undefined || data.saldoInicial === '') {
      errors.saldoInicial = 'Saldo inicial é obrigatório.'
    } else if (isNaN(data.saldoInicial) || data.saldoInicial < -9999999.99 || data.saldoInicial > 9999999.99) {
      errors.saldoInicial = 'Saldo inicial deve ser entre -9.999.999,99 e 9.999.999,99.'
    }
    return errors
  },

  validateCard(data) {
    const errors = {}
    if (!data.nome?.trim()) errors.nome = 'Nome é obrigatório.'
    if (data.nome?.length > 100) errors.nome = 'Nome deve ter no máximo 100 caracteres.'
    if (!data.limite || data.limite <= 0 || data.limite > 9999999.99) {
      errors.limite = 'Limite deve ser entre R$ 0,01 e R$ 9.999.999,99.'
    }
    if (!data.diaFechamento || !Number.isInteger(data.diaFechamento) ||
        data.diaFechamento < 1 || data.diaFechamento > 31) {
      errors.diaFechamento = 'Dia de fechamento deve ser entre 1 e 31.'
    }
    return errors
  },

  validateTransaction(data) {
    const errors = {}
    if (!data.descricao?.trim()) errors.descricao = 'Descrição é obrigatória.'
    if (data.descricao?.length > 200) errors.descricao = 'Descrição deve ter no máximo 200 caracteres.'
    if (!data.valor || data.valor <= 0 || data.valor > 9999999.99) {
      errors.valor = 'Valor deve ser entre R$ 0,01 e R$ 9.999.999,99.'
    }
    if (!data.data) {
      errors.data = 'Data é obrigatória.'
    } else if (!this._isValidDate(data.data)) {
      errors.data = 'Data inválida (ex.: 31/02 não existe).'
    }
    if (!data.tipo) errors.tipo = 'Tipo é obrigatório.'
    if (!data.categoriaId) errors.categoriaId = 'Categoria é obrigatória.'
    if (!data.origemId) errors.origemId = 'Origem é obrigatória.'
    return errors
  },

  validateCategory(data, existingCategories) {
    const errors = {}
    if (!data.nome?.trim()) errors.nome = 'Nome é obrigatório.'
    if (data.nome?.length > 50) errors.nome = 'Nome deve ter no máximo 50 caracteres.'
    if (!data.tipo) errors.tipo = 'Tipo é obrigatório.'
    
    const allCategories = [...CATEGORIAS_PADRAO, ...existingCategories]
    const duplicate = allCategories.find(
      c => c.nome.toLowerCase() === data.nome?.toLowerCase() &&
           c.tipo === data.tipo &&
           c.id !== data.id
    )
    if (duplicate) errors.nome = 'Já existe uma categoria com este nome para este tipo.'
    return errors
  },

  validateBudget(data, existingBudgets) {
    const errors = {}
    if (!data.categoriaId) errors.categoriaId = 'Categoria é obrigatória.'
    if (!data.tipo) errors.tipo = 'Tipo é obrigatório.'
    if (!data.mes || data.mes < 1 || data.mes > 12) errors.mes = 'Mês inválido.'
    if (!data.ano || data.ano < 2000 || data.ano > 2100) errors.ano = 'Ano inválido.'
    if (!data.valorPlanejado || data.valorPlanejado <= 0) {
      errors.valorPlanejado = 'Valor planejado deve ser positivo.'
    }
    
    const duplicate = existingBudgets.find(
      b => b.categoriaId === data.categoriaId &&
           b.mes === data.mes &&
           b.ano === data.ano &&
           b.id !== data.id
    )
    if (duplicate) errors.categoriaId = 'Já existe um orçamento para esta categoria neste período.'
    return errors
  },

  // Valida datas semanticamente (ex: rejeita 31/02)
  _isValidDate(dateStr) {
    // dateStr no formato YYYY-MM-DD (armazenamento interno)
    const [year, month, day] = dateStr.split('-').map(Number)
    const d = new Date(year, month - 1, day)
    return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
  }
}
```

### NotificationService (Toasts e Confirmações)

```javascript
const NotificationService = {

  success(message) {
    this._addToast({ type: 'success', message, icon: 'bi-check-circle-fill' })
  },

  error(message) {
    this._addToast({ type: 'danger', message, icon: 'bi-exclamation-triangle-fill' })
  },

  warning(message) {
    this._addToast({ type: 'warning', message, icon: 'bi-exclamation-circle-fill' })
  },

  // Retorna Promise<boolean> — resolve true se confirmado, false se cancelado
  confirm(message, title = 'Confirmar') {
    return new Promise((resolve) => {
      store.confirmDialog = { message, title, resolve }
    })
  },

  _addToast(toast) {
    const id = crypto.randomUUID()
    store.notifications.push({ id, ...toast })
    // Auto-remove após 5 segundos
    setTimeout(() => {
      store.notifications = store.notifications.filter(n => n.id !== id)
    }, 5000)
  }
}
```

### Tratamento de Erros da File System Access API

```javascript
// Erros esperados da API e como tratá-los
const FS_ERROR_HANDLERS = {
  'AbortError': () => {
    // Usuário cancelou o diálogo — não exibir erro, apenas permanecer na tela atual
    return null
  },
  'NotAllowedError': () => {
    NotificationService.error('Permissão negada para acessar o arquivo. Tente novamente.')
    return null
  },
  'NotFoundError': () => {
    NotificationService.error('Arquivo não encontrado. Ele pode ter sido movido ou excluído.')
    store.fileHandle = null
    store.isFileOpen = false
    Router.navigate('welcome')
    return null
  },
  'default': (err) => {
    NotificationService.error(`Erro inesperado: ${err.message}`)
    return null
  }
}

function handleFSError(err) {
  const handler = FS_ERROR_HANDLERS[err.name] || FS_ERROR_HANDLERS['default']
  return handler(err)
}
```

---

## Formatação e Utilitários

```javascript
// Formata valor monetário no padrão brasileiro
function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value)
}

// Formata data de YYYY-MM-DD para DD/MM/AAAA
function formatDate(isoDate) {
  if (!isoDate) return ''
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

// Converte DD/MM/AAAA para YYYY-MM-DD (armazenamento interno)
function parseDate(brDate) {
  const [day, month, year] = brDate.split('/')
  return `${year}-${month}-${day}`
}

// Retorna array dos últimos 12 meses (incluindo o atual)
function getLast12Months() {
  const months = []
  const now = new Date()
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push({ month: d.getMonth() + 1, year: d.getFullYear() })
  }
  return months
}

// Formata rótulo de mês para gráficos (ex: "Jan/24")
function formatMonthLabel({ month, year }) {
  const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${months[month - 1]}/${String(year).slice(2)}`
}
```

---
## Propriedades de Corretude

*Uma propriedade é uma característica ou comportamento que deve ser verdadeiro em todas as execuções válidas de um sistema — essencialmente, uma declaração formal sobre o que o sistema deve fazer. As propriedades servem como ponte entre especificações legíveis por humanos e garantias de corretude verificáveis por máquina.*

### Reflexão sobre Propriedades (Eliminação de Redundâncias)

Após análise do prework, as seguintes propriedades foram identificadas como candidatas a PBT:

- **1.4** → Validação de schema rejeita qualquer objeto que viole a estrutura esperada
- **2.4** → Saldo de conta = saldoInicial + receitas efetivadas - despesas efetivadas (transações pendentes excluídas)
- **3.5** → Período de faturamento sempre contém a data de referência
- **3.6** → Limite disponível = limite - total de despesas do período corrente (subsumed pela 3.5 + 2.4)
- **4.3** → Validação de unicidade de categoria é case-insensitive
- **5.3** → Criação de transação efetivada altera saldo da conta pelo valor exato (subsumed pela 2.4)
- **6.3** → Valor realizado do orçamento inclui transações pendentes e efetivadas
- **9.4** → UUID de registros é imutável após criação
- **10.3** → Transações pendentes afetam balanço mas não saldo efetivado (subsumed pela 2.4 — a propriedade 2.4 já cobre isso ao especificar que apenas efetivadas entram no saldo)
- **10.5** → Pagamento de fatura efetivar todas as transações pendentes do período

**Consolidações realizadas:**
- Propriedades 2.4, 5.3 e 10.3 são consolidadas em uma única propriedade de saldo de conta, pois 2.4 já implica as demais.
- Propriedades 3.5 e 3.6 são consolidadas em uma propriedade de período de faturamento, pois o limite disponível depende diretamente do período calculado.

---

### Propriedade 1: Validação de Schema Rejeita Estruturas Inválidas

*Para qualquer* objeto JSON que viole a estrutura esperada do schema da aplicação (campos obrigatórios ausentes, tipos incorretos ou arrays faltando), a função `validateSchema` deve retornar `{ valid: false }` com uma mensagem descritiva identificando o problema.

**Validates: Requirements 1.4, 9.1, 9.2**

---

### Propriedade 2: Cálculo de Saldo de Conta Bancária

*Para qualquer* conta bancária com saldo inicial arbitrário e qualquer conjunto de transações (com mistura de receitas/despesas, efetivadas/pendentes, de contas diferentes), o saldo efetivado calculado por `getAccountBalance` deve ser exatamente igual a `saldoInicial + soma(receitas efetivadas da conta) - soma(despesas efetivadas da conta)`, e transações pendentes ou de outras contas não devem afetar o resultado.

**Validates: Requirements 2.4, 10.3**

---

### Propriedade 3: Período de Faturamento Contém a Data de Referência

*Para qualquer* cartão de crédito com dia de fechamento entre 1 e 28 e qualquer data de referência válida, o período de faturamento calculado por `getCardInvoicePeriod` deve sempre conter a data de referência (start ≤ referenceDate ≤ end), e o limite disponível deve ser exatamente `limite - total de despesas (pendentes + efetivadas) do período calculado`.

**Validates: Requirements 3.5, 3.6**

---

### Propriedade 4: Unicidade de Categoria é Case-Insensitive

*Para qualquer* par de nomes de categoria que sejam iguais ignorando diferenças de maiúsculas/minúsculas (ex: "alimentação", "Alimentação", "ALIMENTAÇÃO") e do mesmo tipo, a função `validateCategory` deve detectar a duplicata e retornar um erro de unicidade, independentemente da combinação de cases utilizada.

**Validates: Requirements 4.3, 4.4**

---

### Propriedade 5: Valor Realizado do Orçamento Inclui Pendentes e Efetivadas

*Para qualquer* categoria, mês, ano e conjunto de transações com mistura de status (pendentes e efetivadas), o valor realizado calculado por `getBudgetRealized` deve ser exatamente a soma de todas as transações daquela categoria cujas datas pertençam ao período, independentemente do status de cada transação.

**Validates: Requirements 6.3, 10.8**

---

### Propriedade 6: UUID de Registros é Imutável Após Criação

*Para qualquer* registro (conta, cartão, transação, categoria ou orçamento) que passe por uma operação de edição com qualquer combinação de campos alterados, o campo `id` do registro deve permanecer idêntico ao valor original gerado no momento da criação.

**Validates: Requirements 9.4**

---

### Propriedade 7: Pagamento de Fatura Efetivar Todas as Transações Pendentes do Período

*Para qualquer* cartão de crédito com qualquer número de transações pendentes em um período de faturamento, após a execução de `payCardInvoice`, todas as transações pendentes daquele cartão naquele período devem ter status "efetivada", e deve existir exatamente uma nova transação de despesa efetivada na conta de débito com o valor informado no pagamento.

**Validates: Requirements 10.5**

---
## Estratégia de Testes

### Abordagem Dual: Testes de Exemplo + Testes Baseados em Propriedades

A estratégia combina testes de exemplo para comportamentos específicos e testes baseados em propriedades para verificar invariantes universais.

### Biblioteca de PBT

Para o ambiente sem build step (ES Modules nativos), recomenda-se **fast-check** via CDN ESM:

```html
<!-- Para execução de testes no browser -->
<script type="module">
  import * as fc from 'https://cdn.jsdelivr.net/npm/fast-check@3/+esm'
</script>
```

Cada teste de propriedade deve ser configurado com mínimo de **100 iterações**.

### Testes de Propriedade (PBT)

Cada propriedade do design deve ser implementada como um único teste de propriedade:

**Propriedade 1 — Validação de Schema:**
```javascript
// Feature: cashbuilder, Property 1: validateSchema rejeita estruturas inválidas
fc.assert(fc.property(
  fc.record({
    // Gera objetos com campos obrigatórios ausentes ou com tipos errados
    accounts: fc.oneof(fc.constant(undefined), fc.string(), fc.integer()),
    cards: fc.oneof(fc.constant(undefined), fc.string()),
    transactions: fc.oneof(fc.constant(undefined), fc.boolean()),
  }),
  (invalidData) => {
    const result = FileSystemService.validateSchema(invalidData)
    return result.valid === false && result.message.length > 0
  }
), { numRuns: 100 })
```

**Propriedade 2 — Saldo de Conta:**
```javascript
// Feature: cashbuilder, Property 2: saldo efetivado exclui transações pendentes
fc.assert(fc.property(
  fc.float({ min: -9999999, max: 9999999 }),  // saldoInicial
  fc.array(fc.record({                          // transações mistas
    valor: fc.float({ min: 0.01, max: 9999 }),
    tipo: fc.constantFrom('receita', 'despesa'),
    status: fc.constantFrom('pendente', 'efetivada'),
    origemTipo: fc.constant('conta'),
    origemId: fc.constant('acc-1')
  })),
  (saldoInicial, transactions) => {
    const expected = transactions
      .filter(t => t.status === 'efetivada')
      .reduce((acc, t) => t.tipo === 'receita' ? acc + t.valor : acc - t.valor, saldoInicial)
    const result = getAccountBalance('acc-1', transactions, saldoInicial)
    return Math.abs(result - expected) < 0.001
  }
), { numRuns: 100 })
```

**Propriedade 3 — Período de Faturamento:**
```javascript
// Feature: cashbuilder, Property 3: período de faturamento contém a data de referência
fc.assert(fc.property(
  fc.integer({ min: 1, max: 28 }),  // diaFechamento (1-28 para evitar edge cases de meses curtos)
  fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }),
  (diaFechamento, referenceDate) => {
    const card = { diaFechamento }
    const period = getCardInvoicePeriod(card, referenceDate)
    return referenceDate >= period.start && referenceDate <= period.end
  }
), { numRuns: 100 })
```

**Propriedade 4 — Unicidade Case-Insensitive:**
```javascript
// Feature: cashbuilder, Property 4: unicidade de categoria é case-insensitive
fc.assert(fc.property(
  fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
  fc.constantFrom('receita', 'despesa'),
  (nome, tipo) => {
    const existing = [{ id: 'cat-1', nome: nome.toLowerCase(), tipo, isPadrao: false }]
    const variations = [nome.toUpperCase(), nome.toLowerCase(), 
                        nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase()]
    return variations.every(variant => {
      const errors = validateCategory({ nome: variant, tipo }, existing)
      return 'nome' in errors  // deve detectar duplicata
    })
  }
), { numRuns: 100 })
```

**Propriedade 5 — Valor Realizado do Orçamento:**
```javascript
// Feature: cashbuilder, Property 5: valor realizado inclui pendentes e efetivadas
fc.assert(fc.property(
  fc.constant('cat-alimentacao'),
  fc.integer({ min: 1, max: 12 }),
  fc.integer({ min: 2020, max: 2030 }),
  fc.array(fc.record({
    categoriaId: fc.constantFrom('cat-alimentacao', 'cat-transporte'),
    valor: fc.float({ min: 0.01, max: 9999 }),
    status: fc.constantFrom('pendente', 'efetivada'),
    data: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') })
      .map(d => d.toISOString().split('T')[0])
  })),
  (categoryId, mes, ano, transactions) => {
    const expected = transactions
      .filter(t => t.categoriaId === categoryId)
      .filter(t => {
        const d = new Date(t.data)
        return d.getMonth() + 1 === mes && d.getFullYear() === ano
      })
      .reduce((sum, t) => sum + t.valor, 0)
    const result = getBudgetRealized(categoryId, mes, ano, transactions)
    return Math.abs(result - expected) < 0.001
  }
), { numRuns: 100 })
```

**Propriedade 6 — Imutabilidade do UUID:**
```javascript
// Feature: cashbuilder, Property 6: UUID é imutável após criação
fc.assert(fc.property(
  fc.record({
    nome: fc.string({ minLength: 1, maxLength: 100 }),
    tipo: fc.constantFrom('corrente', 'poupanca'),
    saldoInicial: fc.float({ min: 0, max: 9999 })
  }),
  (accountData) => {
    const created = createAccount(accountData)
    const originalId = created.id
    const edited = editAccount(created.id, { ...accountData, nome: 'Nome Alterado', id: 'tentativa-de-alterar' })
    return edited.id === originalId
  }
), { numRuns: 100 })
```

**Propriedade 7 — Pagamento de Fatura:**
```javascript
// Feature: cashbuilder, Property 7: pagamento efetivar todas as transações pendentes do período
fc.assert(fc.property(
  fc.integer({ min: 1, max: 28 }),  // diaFechamento
  fc.array(fc.record({
    valor: fc.float({ min: 0.01, max: 999 }),
    tipo: fc.constant('despesa'),
    status: fc.constant('pendente'),
    origemTipo: fc.constant('cartao'),
    origemId: fc.constant('card-1')
  }), { minLength: 1, maxLength: 20 }),
  (diaFechamento, pendingTransactions) => {
    const card = { id: 'card-1', diaFechamento, limite: 99999 }
    const period = getCardInvoicePeriod(card, new Date())
    // Atribui datas dentro do período às transações
    const txsInPeriod = pendingTransactions.map((t, i) => ({
      ...t,
      id: `tx-${i}`,
      data: period.start.toISOString().split('T')[0]
    }))
    
    const result = simulatePayCardInvoice('card-1', period, 'acc-1', txsInPeriod)
    
    const allEffetivated = result.transactions
      .filter(t => t.origemTipo === 'cartao' && t.origemId === 'card-1')
      .every(t => t.status === 'efetivada')
    
    const paymentTx = result.transactions.find(
      t => t.origemTipo === 'conta' && t.origemId === 'acc-1' && t.status === 'efetivada'
    )
    
    return allEffetivated && paymentTx !== undefined
  }
), { numRuns: 100 })
```

### Testes de Exemplo (Unit Tests)

Além dos testes de propriedade, os seguintes cenários específicos devem ser cobertos por testes de exemplo:

- **Tela de boas-vindas**: Exibida quando `store.isFileOpen === false`
- **Onboarding no Dashboard**: Exibido quando não há contas nem transações
- **Cancelamento de diálogo**: Não exibe erro quando usuário cancela o file picker
- **Erro de gravação**: Notificação exibida e dados mantidos em memória
- **Aviso de limite excedido**: Exibido ao lançar despesa acima do limite disponível
- **Aviso de divergência no pagamento**: Exibido quando valor pago difere do total da fatura
- **Exclusão em cascata**: Transações removidas ao excluir conta ou cartão
- **Categorias padrão imutáveis**: Tentativa de editar/excluir categoria padrão exibe mensagem informativa
- **Categoria com transações vinculadas**: Exclusão bloqueada com contagem de registros vinculados
- **Orçamento duplicado**: Erro ao criar orçamento para mesma categoria+período

### Testes de Integração

- **Ciclo completo de arquivo**: Criar arquivo → adicionar dados → fechar → reabrir → verificar dados persistidos
- **Pagamento de fatura end-to-end**: Criar cartão → lançar despesas → pagar fatura → verificar saldos
- **Relatórios com dados reais**: Criar transações de múltiplos meses → verificar dados dos gráficos de 12 meses

- **Exclusao em cascata**: Excluir conta com transacoes -> verificar remocao e recalculo de orcamentos afetados

