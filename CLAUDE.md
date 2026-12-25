# CashBuilder: especificação para o Claude

**Este arquivo é a especificação oficial do projeto.** Ele substitui as specs do Kiro (`.kiro/`), removidas em 2026-12-25. Requisitos, design e tarefas são mantidos **somente aqui**: toda mudança de comportamento no código deve vir acompanhada da atualização da seção correspondente deste arquivo (requisito, regra de negócio, modelo de dados, propriedades ou tarefas).

Os IDs de requisito (`Req 1.4`, `Req 9.6` etc.) vêm da spec original e aparecem citados em comentários do código em `src/`. Preserve a numeração: ao criar um critério novo, use o próximo número livre do requisito, sem renumerar os existentes. A versão original da spec do Kiro, com os exemplos de código completos dos testes de propriedade, está no histórico do Git (commit `4885d95`, pasta `.kiro/specs/cashbuilder/`).

### Diretrizes de desenvolvimento
- Atue como especialista front-end em Vue 3 e aplique as boas práticas de desenvolvimento front-end.
- Mantenha o projeto sem bundler: ES Modules nativos e bibliotecas locais em `libs/`.
- Toda data `YYYY-MM-DD` é local: use `todayISO()` para "hoje" e nunca `toISOString()` nem `new Date('YYYY-MM-DD')` (ver seção 9, item 3).
- Qualquer soma de despesas deve excluir pagamentos de fatura com `isPagamentoFatura(t)` (Req 10.5).

### Documentos de apoio (`docs/`)
- `docs/brainstorm.txt`: ideia original do projeto.
- `docs/backlog.txt`: ajustes pedidos pelo usuário que ainda não estão nesta spec (ver seção 9, item 7).
- `docs/ajustes-20261225.md`: ajustes pedidos para o protótipo (`prototipo/`).

## 1. O que é

SPA de gestão financeira pessoal que roda 100% offline no navegador. Não tem backend, servidor nem banco de dados. Todos os dados vivem em **um arquivo JSON local** escolhido pelo usuário, lido e gravado pela File System Access API (somente navegadores Chromium). O app cobre contas bancárias, cartões de crédito, transações, categorias, orçamentos mensais, relatórios e gráficos. Todo o texto da interface é em pt-BR.

### Stack e decisões fundamentais

| Decisão | Detalhe |
|---|---|
| Sem bundler | Vue 3 via `<script type="module">` (`libs/vue.esm-browser.js`). Sem Node, Vite ou Webpack. |
| UI | Bootstrap 5 + Bootstrap Icons (`libs/`) |
| Gráficos | Chart.js 4 (`libs/chart.umd.min.js`, carregado como UMD antes dos módulos) |
| Estado | `reactive()` do Vue em memória, sincronizado com o arquivo a cada mutação |
| Roteamento | Hash-based manual (`window.location.hash` + `hashchange`), sem biblioteca |
| Persistência | Um único arquivo JSON via File System Access API. Nenhuma requisição de rede. |

## 2. Glossário

- **Arquivo de Dados**: o JSON externo escolhido pelo usuário. É a única fonte persistente.
- **Período**: mês + ano. Filtra e agrupa os dados.
- **Transação**: receita ou despesa individual, com origem em uma Conta Bancária ou um Cartão de Crédito.
- **Transação Pendente**: registrada mas não confirmada. **Entra** no balanço do período (receitas − despesas) e **não altera** o saldo da conta.
- **Transação Efetivada**: confirmada. Altera o saldo da conta.
- **Fatura**: despesas de um cartão dentro de um período de faturamento.
- **Pagamento de Fatura**: efetiva em lote as despesas pendentes do período e registra o pagamento na conta de débito. É uma **movimentação interna**: reduz o saldo da conta, mas não é despesa nova (os gastos já contaram nas transações do cartão).
- **Orçamento**: valor planejado por Categoria e Período.
- **Categorias padrão**: 11 categorias fixas, imutáveis, definidas no código e **não gravadas** no arquivo.

## 3. Requisitos (critérios de aceitação)

Formato: `N. condição → comportamento`. Todos os limites numéricos são exatos.

### Req 1: Gerenciamento do Arquivo de Dados
1. Sem arquivo associado na sessão → mostrar a tela de boas-vindas (criar novo / abrir existente) antes de qualquer outra tela.
2. Criar novo → File System Access API para nome e local; inicializar com o schema contendo arrays vazios (contas, cartões, transações, categorias, orçamentos).
3. Abrir existente e confirmar → carregar em memória e navegar para o Dashboard.
4. JSON inválido ou schema incompatível → mensagem descritiva (diz qual dos dois) e volta para as boas-vindas.
5. Qualquer criação, edição ou exclusão → gravar no arquivo em **até 2 s**.
6. Falha de gravação → notificação de erro; **manter os dados em memória** sem descartar alterações.
7. Funcionar totalmente offline, sem requisição de rede para persistência ou sincronização.
8. Fechar ou recarregar sem arquivo aberto → voltar às boas-vindas sem perder o que já foi gravado.
9. Usuário cancela o diálogo do SO → permanecer nas boas-vindas, **sem erro** e sem alterar o estado.

### Req 2: Contas Bancárias
1. Campos: `nome` (obrig., ≤100), `tipo` (obrig.: corrente | poupança | investimento | outro), `instituicao` (opc., ≤100), `saldoInicial` (obrig., −9.999.999,99 a 9.999.999,99, 2 casas, pode ser negativo).
2. Submissão válida → salvar e exibir na lista.
3. Campo obrigatório ausente → mensagem indicando o campo; impedir o salvamento.
4. Saldo atual = `saldoInicial + Σ receitas efetivadas − Σ despesas efetivadas` da conta. Pendentes **não** entram.
5. Editar → atualizar no arquivo e recalcular o saldo com o novo saldo inicial.
6. Excluir → confirmação; remover a conta **e todas as transações associadas**.
7. Lista: nome, tipo, instituição (ou "—") e saldo atual.

### Req 3: Cartões de Crédito
1. Campos: `nome` (obrig., ≤100), `bandeira` (opc.), `limite` (obrig., 0,01 a 9.999.999,99), `diaFechamento` (obrig., inteiro 1 a 31).
2. Submissão válida → salvar no arquivo.
3. Salvo → aparece na lista imediatamente.
4. Campo obrigatório ausente → mensagem; impedir o salvamento.
5. Período de faturamento = do dia seguinte ao fechamento do mês anterior até o dia de fechamento do mês corrente.
6. Limite disponível = `limite − total de despesas (pendentes + efetivadas)` do período aberto que contém a data atual.
7. Editar → atualizar e recalcular os totais de fatura de todos os períodos do cartão.
8. Excluir → confirmação; remover o cartão **e todas as transações associadas**.
9. Lista: nome, bandeira (ou "—"), limite, total da fatura do período corrente e limite disponível.

### Req 4: Categorias
1. Padrão (imutáveis). Receitas: Salário, Freelance, Investimentos, Outros. Despesas: Alimentação, Transporte, Moradia, Saúde, Educação, Lazer, Outros.
2. Personalizadas: `nome` (obrig., ≤50) e `tipo` (obrig.: receita | despesa).
3. Nome duplicado no mesmo tipo (**case-insensitive**, comparando também com as padrão) → erro de duplicidade; impedir.
4. Editar o nome de uma personalizada → mesma regra de unicidade.
5. Pedido de exclusão de personalizada → confirmação.
6. Confirmada e **sem vínculos** (transações ou orçamentos) → remover.
7. Confirmada e **com vínculos** → impedir e informar a quantidade de registros vinculados.
8. Cancelada → fechar o diálogo sem alterações.
9. Editar ou excluir categoria padrão → impedir com mensagem informativa.
10. Lista agrupada por tipo: padrão primeiro, depois personalizadas em ordem alfabética.

### Req 5: Transações
1. Campos: `descricao` (obrig., ≤200), `valor` (obrig., 0,01 a 9.999.999,99), `data` (obrig., digitada DD/MM/AAAA), `tipo` (receita | despesa), `categoria` (obrig., do tipo correspondente), `origem` (obrig.: conta ou cartão cadastrado), `status` (pendente | efetivada; padrão **pendente** para conta; **sempre pendente** para cartão).
2. Data semanticamente inválida (31/02, 30/02) → mensagem; impedir.
3. Válida → salvar. Efetivada em conta → atualiza o saldo. Cartão → atualiza o total da fatura do período.
4. Campo obrigatório ausente → mensagem; impedir.
5. Despesa em cartão que ultrapassa o limite disponível → aviso com o valor excedido; usuário confirma ou cancela.
6. Editar → recalcular saldo ou fatura afetados, **incluindo a origem anterior** se a origem mudou.
7. Excluir → confirmação; recalcular saldo ou fatura afetados.
8. Lista com filtros: período (padrão: mês/ano correntes), tipo, categoria, origem, status (padrão: todos).
9. Exibir total de receitas, total de despesas e saldo líquido do conjunto filtrado (pendentes + efetivadas, **sem pagamentos de fatura**, ver 10.5).
10. Distinguir visualmente pendentes e efetivadas (ícone ou estilo).

### Req 6: Orçamento
1. Criar para um período: `categoria` (obrig.), `tipo` (obrig., igual ao tipo da categoria), `valorPlanejado` (obrig., 0,01 a 9.999.999,99).
2. Categoria + período já orçados → erro de duplicidade; impedir.
3. Por item: planejado, realizado (Σ de **todas** as transações da categoria no período, pendentes + efetivadas, **exceto pagamentos de fatura**) e diferença (planejado − realizado).
4. Editar → atualizar e recalcular a diferença imediatamente.
5. Excluir → confirmação; remover só o planejamento, sem tocar nas transações.
6. Resumo do período: planejado e realizado de receitas e de despesas, saldo líquido planejado e saldo líquido realizado.
7. Despesa realizada > planejada → destacar em vermelho ou com ícone de alerta.

### Req 7: Relatórios e Gráficos
1. Fluxo de caixa (período selecionado): receitas, despesas e saldo líquido **por categoria**, sem pagamentos de fatura.
2. Evolução patrimonial: saldo total das contas ao fim de cada um dos **últimos 12 meses** (janela fixa).
3. Orçado × realizado (período selecionado) por categoria: vermelho onde a despesa realizada supera a planejada, verde onde fica abaixo.
4. Despesas por cartão (período selecionado).
5. Pizza: % de despesas por categoria (período selecionado).
6. Barras: receitas × despesas dos últimos 12 meses (janela fixa).
7. Linha: saldo líquido mensal dos últimos 12 meses (janela fixa).
8. Trocar o período → atualizar 1, 3, 4 e 5 em **até 1 s**; 2, 6 e 7 não mudam.
9. Período sem transações → mensagem de "sem dados" no lugar de cada componente dependente do período (nada de gráficos vazios ou zerados).

### Req 8: Interface e Navegação
1. Seções sem recarregar a página, cada uma com URL própria e acessível diretamente: Dashboard, Contas, Cartões, Transações, Orçamento, Relatórios, Configurações.
2. Dashboard com dados: saldo total das contas e receitas, despesas e saldo líquido do mês corrente.
3. Dashboard sem contas nem transações → onboarding com links para Contas e Transações.
4. Responsivo de 320 px a 1920 px, sem sobreposição nem rolagem horizontal; acima de 1920 px, conteúdo centralizado com largura máxima de 1920 px.
5. Criação, edição ou exclusão bem-sucedida → notificação visível, não coberta por elementos interativos, por **3 a 10 s**.
6. Todo o texto em pt-BR.
7. Moeda `R$ 1.234,56`; datas `DD/MM/AAAA`.
8. Voltar e avançar do navegador → seção da URL, sem recarregar.

### Req 9: Integridade e Consistência
1. Ao abrir o arquivo → validar estrutura e tipos de todos os campos obrigatórios de cada entidade antes de exibir qualquer dado.
2. Validação falhou → bloquear a interface, mensagem que identifica **entidade e campo**, voltar às boas-vindas.
3. Mudança de tipo, categoria ou origem de uma transação → recalcular conta e fatura anteriores e novas e o realizado das categorias anterior e nova.
4. UUID gerado na criação e **nunca alterado**. Edição que tente mudar o `id` → ignorar e preservar o original.
5. Excluir conta ou cartão → cascata nas transações e recálculo dos orçamentos afetados.
6. O arquivo é sempre JSON válido. Se a serialização gerar JSON inválido → abortar a gravação, manter o arquivo anterior intacto e notificar.

### Req 10: Efetivação de Pendentes
1. Transação de conta: o usuário escolhe pendente ou efetivada; padrão **pendente**.
2. Transação de cartão: sempre pendente e o status não é editável. Só é efetivada via pagamento de fatura.
3. Pendente de conta: entra no balanço do período e fica fora do saldo atual da conta.
4. Efetivar manualmente → status efetivada, saldo atualizado, gravação.
5. Pagar fatura (conta de débito + valor) → efetivar todas as pendentes daquele cartão no período e registrar na conta de débito uma transação efetivada com o valor pago, **data local**, marcada como pagamento de fatura. Ela reduz o saldo da conta e fica **fora** dos totais de despesa, relatórios, gráficos e orçamentos (evita contar os gastos do cartão duas vezes).
6. Valor pago ≠ total da fatura → aviso com a diferença; confirmar ou cancelar.
7. Detalhe da conta: saldo efetivado e saldo projetado (com pendentes), claramente distintos.
8. Pendentes e efetivadas entram no realizado dos orçamentos e em todos os relatórios, identificando a parcela pendente quando aplicável.
9. Efetivada → pendente → reverter o impacto no saldo e manter no balanço do período.
10. Tela de cartões: para cada fatura, total de despesas pendentes + botão de pagamento.

## 4. Arquitetura

```
Router (hash) → Views → AppStore (reactive) → FileSystemService → File System Access API → arquivo .json
                  └→ Services (Calculation, Validation, Notification)
                  └→ Componentes compartilhados (ConfirmDialog, Toast, CurrencyInput, DateInput, ChartWrapper)
```

Fluxo de uma mutação: ação do usuário → validação no formulário → mutação no store → `scheduleAutoSave()` (debounce de **500 ms**) → `FileSystemService.writeFile` → toast de sucesso ou de erro.

### Árvore de componentes
- `App`: `NavBar` (só com arquivo aberto), `RouterView`, `ToastContainer`, `ConfirmDialog`
- Views: `WelcomeView`, `DashboardView`, `AccountsView` (+ `AccountForm`), `CardsView` (+ `CardForm`, `InvoicePaymentModal`), `TransactionsView` (+ `TransactionForm`, filtros, resumo), `BudgetView` (+ `BudgetForm`), `ReportsView` (relatórios tabulares + pizza, barras, linha), `SettingsView` (+ `CategoryForm`)

### Rotas

| Hash | Componente | Protegida* |
|---|---|---|
| `#welcome` | WelcomeView | não |
| `#dashboard` | DashboardView | sim |
| `#accounts` | AccountsView | sim |
| `#cards` | CardsView | sim |
| `#transactions` | TransactionsView | sim |
| `#budget` | BudgetView | sim |
| `#reports` | ReportsView | sim |
| `#settings` | SettingsView | sim |

\* Sem arquivo aberto (`store.isFileOpen === false`), qualquer rota protegida redireciona para `#welcome`. Hash desconhecido também vai para `#welcome`.

### Store

```js
store = reactive({
  fileHandle: null, isFileOpen: false, isSaving: false, lastSaveError: null,
  data: { accounts: [], cards: [], transactions: [], categories: [] /* só personalizadas */, budgets: [],
          meta: { version: '1.0.0', createdAt: '', updatedAt: '' } },
  currentRoute: 'welcome', notifications: [], confirmDialog: null,
})
```

### Interfaces dos serviços

- **FileSystemService**: `createNewFile()`, `openExistingFile()`, `readFile(handle)`, `writeFile(handle, data)`, `validateSchema(data) → { valid, message }`. Erros tipados por prefixo de mensagem: `JSON_INVALID`, `SCHEMA_INVALID`, `PERMISSION_DENIED`, `FILE_NOT_FOUND`. Cancelamento (`AbortError`) retorna `null` sem lançar erro.
- **CalculationService**: `getAccountBalance`, `getAccountProjectedBalance`, `getCardInvoicePeriod(card, ref) → {start, end}`, `getCardInvoiceTotal`, `getCardAvailableLimit`, `getTransactionsByPeriod`, `getPeriodTotals → {income, expense, net}`, `getBudgetRealized`, `getLast12MonthsData`, `getExpensesByCategory`.
- **ValidationService**: `validateAccount`, `validateCard`, `validateTransaction`, `validateCategory(data, existentes)`, `validateBudget(data, existentes)`, `_isValidDate(YYYY-MM-DD)`. Todos retornam um objeto `{ campo: 'mensagem' }` (vazio = válido).
- **NotificationService**: `success`, `error`, `warning` (toast com auto-remoção em 5 s) e `confirm(message, title) → Promise<boolean>` via `store.confirmDialog`.

## 5. Modelo de dados (schema 1.0.0)

Arquivo: objeto raiz `{ meta, accounts, cards, transactions, categories, budgets }`. Os IDs são UUID (`crypto.randomUUID()`). Datas de registro (`criadoEm`, `atualizadoEm`) em ISO 8601. Data de transação em `"YYYY-MM-DD"`. Valores monetários em **number decimal** (reais, ex.: `250.75`).

```ts
interface ContaBancaria { id; nome /*≤100*/; tipo: 'corrente'|'poupanca'|'investimento'|'outro';
  instituicao: string|null /*≤100*/; saldoInicial: number /*±9999999.99*/; criadoEm; atualizadoEm }

interface CartaoCredito { id; nome /*≤100*/; bandeira: string|null; limite: number /*0.01–9999999.99*/;
  diaFechamento: number /*int 1–31*/; criadoEm; atualizadoEm }

interface Transacao { id; descricao /*≤200*/; valor: number /*0.01–9999999.99*/; data: 'YYYY-MM-DD';
  tipo: 'receita'|'despesa'; categoriaId; origemTipo: 'conta'|'cartao'; origemId;
  status: 'pendente'|'efetivada'; pagamentoFatura?: boolean; cartaoPagoId?: string; criadoEm; atualizadoEm }
  // regra: origemTipo === 'cartao' ⇒ status === 'pendente' até o pagamento da fatura
  // pagamentoFatura === true só no pagamento gerado por payCardInvoice: use isPagamentoFatura(t)

interface Categoria { id; nome /*≤50*/; tipo: 'receita'|'despesa'; isPadrao: boolean; criadoEm }
  // `categories` no arquivo guarda SÓ as personalizadas

interface Orcamento { id; categoriaId; tipo: 'receita'|'despesa' /*= tipo da categoria*/;
  mes: 1–12; ano: number; valorPlanejado: number /*0.01–9999999.99*/; criadoEm; atualizadoEm }
  // unicidade: (categoriaId, mes, ano)
```

IDs fixos das categorias padrão (constante `CATEGORIAS_PADRAO`, congelada):
`cat-salario`, `cat-freelance`, `cat-investimentos`, `cat-outros-rec` (receitas);
`cat-alimentacao`, `cat-transporte`, `cat-moradia`, `cat-saude`, `cat-educacao`, `cat-lazer`, `cat-outros-desp` (despesas).

Relações: Categoria 1–N Transação, Categoria 1–N Orçamento, Conta 1–N Transação, Cartão 1–N Transação.

### Validação de schema ao abrir (Req 1.4, 9.1, 9.2)
Raiz é objeto não nulo; os cinco arrays existem. Por entidade:
- **Conta**: `id` string, `nome` string, `tipo` válido, `saldoInicial` number.
- **Cartão**: `id`, `nome`, `limite` number > 0, `diaFechamento` inteiro de 1 a 31.
- **Transação**: `id`, `descricao`, `valor` number > 0, `data` no formato `^\d{4}-\d{2}-\d{2}$`, `tipo`, `status` e `origemTipo` válidos.

A mensagem identifica a entidade e o id, ex.: `Conta inválida (id: X): tipo inválido`.

## 6. Regras de negócio

| Regra | Fórmula / comportamento |
|---|---|
| Saldo efetivado da conta | `saldoInicial + Σ(receitas efetivadas) − Σ(despesas efetivadas)` com `origemTipo='conta'` e `origemId=conta` |
| Saldo projetado da conta | Igual, mas incluindo pendentes |
| Período de faturamento | `dia ≤ fechamento` → `[fechamento+1 do mês anterior, fechamento do mês atual]`; senão → `[fechamento+1 do mês atual, fechamento do mês seguinte]`. Ex.: fechamento 3, ref. 15/01/2024 → 04/01 a 03/02. |
| Total da fatura | Σ despesas do cartão com data dentro do período (pendentes + efetivadas) |
| Limite disponível | `limite − total da fatura do período que contém hoje` |
| Totais de despesa | `getPeriodTotals`, `getExpensesByCategory`, `getBudgetRealized`, resumo de Transações e fluxo de caixa **excluem** `isPagamentoFatura(t)`. Saldo de conta e patrimônio **incluem** o pagamento. |
| Realizado do orçamento | Σ transações da categoria no mês/ano, **qualquer status**, exceto pagamentos de fatura. Cartão conta pela **data da transação**, não pelo período de faturamento. |
| Pagamento de fatura | (1) se `|pago − total| > 0,01` → confirmação; (2) efetivar as pendentes do cartão no período; (3) criar despesa **efetivada** na conta de débito com `pagamentoFatura: true`, `cartaoPagoId`, categoria `cat-outros-desp`, descrição `Pagamento fatura <cartão> <MM/AAAA>`, data `todayISO()` (local). Editar preserva a marcação; arquivos antigos são migrados em `readFile`. |
| Exclusão de conta/cartão | Cascata nas transações + recálculo dos orçamentos |
| Exclusão de categoria | Bloqueada se houver vínculo; padrão nunca |
| Edição | Preserva `id` e `criadoEm`; atualiza `atualizadoEm` |

### Erros da File System Access API

| `err.name` | Tratamento |
|---|---|
| `AbortError` | Silencioso: permanece na tela atual |
| `NotAllowedError` | Toast "Permissão negada para acessar o arquivo." |
| `NotFoundError` | Toast "Arquivo não encontrado…", limpa o `fileHandle`, `isFileOpen=false`, vai para `#welcome` |
| outro | Toast `Erro inesperado: <mensagem>` |

### Utilitários
`formatCurrency` (`Intl.NumberFormat('pt-BR', BRL)`), `formatDate` (YYYY-MM-DD → DD/MM/AAAA), `parseDate` (DD/MM/AAAA → YYYY-MM-DD), `getLast12Months()` (inclui o mês atual, do mais antigo ao mais novo), `formatMonthLabel` → `"Jan/24"`.

### Gráficos (Chart.js via `ChartWrapper`)
O `ChartWrapper` cria a instância no `onMounted`, faz `update()` via `watch` profundo e `destroy()` no `onUnmounted`. Legenda embaixo, tooltip com `formatCurrency`.
- Pizza: despesas por categoria do período.
- Barras: receitas `#198754` × despesas `#dc3545` em 12 meses.
- Linha: saldo líquido `#0d6efd`, `tension 0.3`, 12 meses.

## 7. Propriedades de corretude e testes

Os testes de propriedade usam **fast-check** via CDN ESM (`https://cdn.jsdelivr.net/npm/fast-check@3/+esm`), com no mínimo **100 iterações** cada.

| # | Propriedade | Valida |
|---|---|---|
| P1 | `validateSchema` rejeita qualquer estrutura inválida com mensagem não vazia | 1.4, 9.1, 9.2 |
| P2 | Saldo efetivado = `saldoInicial + Σrec.efet − Σdesp.efet`; pendentes e outras contas não afetam | 2.4, 10.3 |
| P3 | Para `diaFechamento` de 1 a 28, o período sempre contém a data de referência; limite = `limite − total do período` | 3.5, 3.6 |
| P4 | Unicidade de categoria é case-insensitive (upper, lower, title) | 4.3, 4.4 |
| P5 | Realizado do orçamento soma pendentes + efetivadas da categoria no período | 6.3, 10.8 |
| P6 | O `id` de qualquer registro é igual antes e depois da edição | 9.4 |
| P7 | Após pagar a fatura: todas as pendentes do período efetivadas + exatamente uma transação efetivada na conta de débito com `pagamentoFatura === true` + `getPeriodTotals().expense` igual ao de antes | 10.5 |

Testes de exemplo previstos: boas-vindas sem arquivo; onboarding vazio; cancelamento do seletor sem erro; erro de gravação mantém a memória; aviso de limite excedido; aviso de divergência no pagamento; cascata; categorias padrão imutáveis; categoria vinculada bloqueada com contagem; orçamento duplicado.

Testes de integração previstos: ciclo criar → gravar → reabrir; pagamento de fatura de ponta a ponta; gráficos de 12 meses com dados de vários meses; cascata com recálculo de orçamentos.

## 8. Estado das tarefas

- **Concluídas (1 a 15)**: estrutura, roteador, persistência e schema, serviços, componentes e layout, boas-vindas, CRUD de contas, cartões (incluindo pagamento de fatura), categorias e transações (incluindo efetivação manual), orçamento, relatórios e gráficos, dashboard, imutabilidade de UUID e recálculo em cascata.
- **Pendentes (opcionais `*`)**: testes de propriedade 2.3 (P1), 3.2 (P4), 3.5 (P2), 3.6 (P3), 3.7 (P5), 8.4 (P7) e 15.2 (P6). Nenhum teste existe no repositório.
- **Concluída (17), em 2026-12-25**: pagamento de fatura como movimentação interna.
  - 17.1 Marcação `pagamentoFatura: true` + `cartaoPagoId`; exclusão em `getPeriodTotals`, `getExpensesByCategory`, `getBudgetRealized`, no resumo de `TransactionsView` e no fluxo de caixa de `ReportsView`; marcação preservada na edição (`TransactionForm`); rótulo "Pagamento de fatura" na lista. _Req 5.9, 6.3, 7.1, 10.5_
  - 17.2 Migração dos pagamentos antigos em `FileSystemService.readFile` (`_migrarPagamentosDeFatura`). _Req 10.5_
  - 17.3 Data do pagamento com `todayISO()` (local), não `toISOString()` (UTC). _Req 10.5_
  - 17.4 Data padrão de nova transação no `TransactionForm` com `todayISO()`. _Req 5.1, 8.7_
- **Pendente**: 16, checkpoint final (rodar os testes, conferir formatação de moeda e data em toda a interface, confirmar o funcionamento offline).

## 9. Divergências entre a spec e o repositório (verificadas em 2026-12-25)

Leia antes de alterar o código. A spec descreve uma intenção; estes pontos mostram onde o código ou a própria spec diferem dela.

1. **Estrutura de arquivos.** A spec diz que toda a lógica fica num único `app.js`. O código real é modular: `app.js` só registra os componentes; a lógica está em `src/core/` (store, router, services, utils, constants), `src/components/`, `src/features/<área>/` e `src/views/`. Siga a estrutura real (descrita no `README.md`).
2. **`file://` não funciona.** A spec justifica o hash routing com "abertura direta de arquivo", mas módulos ES exigem um servidor HTTP local (Live Server, `npx serve .`). O README confirma.
3. **Bug de fuso horário embutido na spec.** `getCardInvoicePeriod`, `getCardInvoiceTotal`, `getBudgetRealized`, `payCardInvoice` e o gerador da P5 usam `new Date('YYYY-MM-DD')`, que é interpretado como meia-noite **UTC**. Em GMT-3 isso vira o dia anterior: transações do dia 01 caem no mês anterior (item aberto em `docs/backlog.txt`). **O código herdou o bug**: `new Date(t.data)` aparece em `src/core/services/CalculationService.js` (5×), `src/core/helpers.js` e `src/features/cartoes/CardsView.js`. As datas **geradas pelo app** já usam a data local (`todayISO()`, tarefas 17.3 e 17.4); o problema que resta é a **leitura** das datas gravadas, nos 7 pontos acima. Ao implementar ou corrigir, faça o parse manual (`split('-')` → `new Date(y, m-1, d)`) ou compare as strings `YYYY-MM-DD` diretamente.
4. **Dinheiro em float.** O schema guarda reais como `number` decimal, o que acumula erro de centavos em somas. A spec tolera `0.001` nos testes. Considere centavos inteiros numa migração de schema.
5. **~~Dupla contagem no pagamento de fatura~~: corrigida em 2026-12-25 (tarefa 17).** O pagamento agora tem `pagamentoFatura: true` e fica fora dos totais de despesa. **Qualquer código novo que some despesas precisa filtrar `isPagamentoFatura(t)`**, senão o bug volta.
6. **`date-fns`** aparece no diagrama de arquitetura, mas não existe em `libs/` nem é usado.
7. **Backlog.** `docs/backlog.txt` tem ajustes pedidos pelo usuário que não estão na spec (saldo inicial zero, checkbox "pago" com padrão marcado, despesas fixas e recorrentes, parcelamento, tags, ordenação, paginação, coluna Banco, escolha da fatura, ícones por categoria etc.). Note que alguns contradizem a spec: por exemplo, o padrão "pago" contradiz o Req 10.1 (padrão pendente).
8. **Protótipo alternativo.** `prototipo/index.html` é uma implementação em arquivo único (JS puro, sem dependências) com **schema v2 próprio**: valores em centavos, datas sem conversão UTC, fatura identificada pelo mês de vencimento, transferências, pagamento parcial e importação do schema 1.0.0. Ele **não** segue esta spec. Não misture os dois modelos sem uma decisão explícita do usuário sobre qual código é o alvo.
