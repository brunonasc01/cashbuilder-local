# Implementation Plan: CashBuilder

## Overview

Implementação de uma SPA de gestão financeira pessoal em Vue 3 via ES Modules nativos (sem build step), com Bootstrap 5, Chart.js 4 e File System Access API para persistência local. Toda a lógica reside em `app.js` e `index.html`, sem bundler ou backend.

## Tasks

- [x] 1. Estrutura base do projeto e inicialização da aplicação
  - [x] 1.1 Criar `index.html` com imports das bibliotecas locais e ponto de entrada do Vue 3
    - Incluir tags `<script type="module">` para Vue, Bootstrap e Chart.js a partir de `libs/`
    - Definir o elemento `<div id="app">` como mount point
    - Incluir Bootstrap CSS e Bootstrap Icons
    - _Requisitos: 8.1, 8.6_

  - [x] 1.2 Criar `app.js` com o AppStore reativo e constantes globais
    - Definir `store` com `reactive()` contendo `fileHandle`, `isFileOpen`, `isSaving`, `lastSaveError`, `data`, `currentRoute`, `notifications` e `confirmDialog`
    - Definir `CATEGORIAS_PADRAO` como constante imutável com as 11 categorias padrão
    - Implementar funções utilitárias: `formatCurrency`, `formatDate`, `parseDate`, `getLast12Months`, `formatMonthLabel`
    - _Requisitos: 4.1, 8.6, 8.7_

  - [x] 1.3 Implementar o roteador hash-based
    - Definir o mapa `ROUTES` com as 8 rotas da aplicação
    - Implementar `Router.init()`, `Router.navigate()` e `Router._syncFromHash()`
    - Bloquear navegação para rotas protegidas quando `store.isFileOpen === false`
    - Escutar evento `hashchange` para suporte aos botões voltar/avançar do navegador
    - _Requisitos: 8.1, 8.8_

- [x] 2. Camada de persistência e validação de schema
  - [x] 2.1 Implementar `FileSystemService` com criação, abertura e leitura de arquivo
    - Implementar `createNewFile()` usando `showSaveFilePicker` com schema vazio inicializado
    - Implementar `openExistingFile()` usando `showOpenFilePicker`
    - Implementar `readFile(handle)` com parse de JSON e lançamento de erros tipados (`JSON_INVALID`, `SCHEMA_INVALID`)
    - Implementar `writeFile(handle, data)` com verificação de sanidade (re-parse antes de gravar)
    - Implementar tratamento de erros da File System Access API (`AbortError`, `NotAllowedError`, `NotFoundError`)
    - _Requisitos: 1.2, 1.3, 1.6, 1.7, 1.9, 9.6_

  - [x] 2.2 Implementar `validateSchema` e validadores de entidade no `FileSystemService`
    - Implementar `validateSchema(data)` verificando arrays obrigatórios e estrutura raiz
    - Implementar `_validateAccount`, `_validateCard` e `_validateTransaction` com verificação de campos obrigatórios e tipos
    - _Requisitos: 1.4, 9.1, 9.2_

  - [ ]* 2.3 Escrever teste de propriedade para validação de schema (Propriedade 1)
    - **Propriedade 1: `validateSchema` rejeita qualquer objeto que viole a estrutura esperada**
    - Gerar objetos com campos obrigatórios ausentes, tipos incorretos ou arrays faltando
    - Verificar que `result.valid === false` e `result.message.length > 0` para todos os casos
    - **Valida: Requisitos 1.4, 9.1, 9.2**

  - [x] 2.4 Implementar `scheduleAutoSave` com debounce de 500ms no AppStore
    - Implementar timer de debounce que chama `FileSystemService.writeFile` após 500ms de inatividade
    - Atualizar `meta.updatedAt` antes de cada gravação
    - Exibir notificação de erro via `NotificationService` em caso de falha, mantendo dados em memória
    - _Requisitos: 1.5, 1.6_

- [x] 3. Serviços de validação, notificação e cálculo
  - [x] 3.1 Implementar `ValidationService` com validadores de formulário
    - Implementar `validateAccount`, `validateCard`, `validateTransaction`, `validateCategory` e `validateBudget`
    - Implementar `_isValidDate` para rejeitar datas semanticamente inválidas (ex.: 31/02)
    - Aplicar regra de unicidade case-insensitive em `validateCategory`
    - _Requisitos: 2.1, 2.3, 3.1, 3.4, 4.2, 4.3, 5.1, 5.2, 5.4, 6.1, 6.2_

  - [ ]* 3.2 Escrever teste de propriedade para unicidade de categoria (Propriedade 4)
    - **Propriedade 4: `validateCategory` detecta duplicatas independentemente de maiúsculas/minúsculas**
    - Gerar nomes de categoria em variações de case (upper, lower, title) e verificar que o erro de unicidade é sempre retornado
    - **Valida: Requisitos 4.3, 4.4**

  - [x] 3.3 Implementar `NotificationService` com toasts e diálogo de confirmação
    - Implementar `success`, `error` e `warning` com auto-remoção após 5 segundos
    - Implementar `confirm(message, title)` retornando `Promise<boolean>` via `store.confirmDialog`
    - _Requisitos: 8.5_

  - [x] 3.4 Implementar `CalculationService` com cálculos de saldo e período
    - Implementar `getAccountBalance(accountId, transactions)` — saldo efetivado
    - Implementar `getAccountProjectedBalance(accountId, transactions)` — saldo projetado com pendentes
    - Implementar `getCardInvoicePeriod(card, referenceDate)` — período de faturamento
    - Implementar `getCardInvoiceTotal(cardId, period, transactions)` e `getCardAvailableLimit(card, transactions)`
    - Implementar `getTransactionsByPeriod`, `getPeriodTotals`, `getBudgetRealized`, `getLast12MonthsData` e `getExpensesByCategory`
    - _Requisitos: 2.4, 3.5, 3.6, 6.3, 7.1, 7.2, 7.5, 7.6, 7.7, 10.3, 10.7_

  - [ ]* 3.5 Escrever teste de propriedade para saldo de conta bancária (Propriedade 2)
    - **Propriedade 2: `getAccountBalance` exclui transações pendentes e de outras contas**
    - Gerar saldo inicial arbitrário e array misto de transações (receitas/despesas, efetivadas/pendentes, contas diferentes)
    - Verificar que resultado == `saldoInicial + Σreceitas_efetivadas - Σdespesas_efetivadas` com tolerância de 0.001
    - **Valida: Requisitos 2.4, 10.3**

  - [ ]* 3.6 Escrever teste de propriedade para período de faturamento (Propriedade 3)
    - **Propriedade 3: `getCardInvoicePeriod` sempre contém a data de referência**
    - Gerar `diaFechamento` entre 1 e 28 e datas de referência aleatórias entre 2020 e 2030
    - Verificar que `period.start <= referenceDate <= period.end` para todos os casos
    - **Valida: Requisitos 3.5, 3.6**

  - [ ]* 3.7 Escrever teste de propriedade para valor realizado do orçamento (Propriedade 5)
    - **Propriedade 5: `getBudgetRealized` inclui transações pendentes e efetivadas**
    - Gerar arrays mistos de transações com status variados e verificar que a soma inclui ambos os status
    - **Valida: Requisitos 6.3, 10.8**

- [x] 4. Checkpoint — Serviços implementados
  - Garantir que todos os testes de propriedade dos serviços passam. Verificar manualmente os cálculos de saldo e período de faturamento com dados de exemplo. Perguntar ao usuário se há dúvidas antes de prosseguir.

- [x] 5. Componentes compartilhados e layout principal
  - [x] 5.1 Implementar componente `App` raiz com `NavBar`, `RouterView`, `ToastContainer` e `ConfirmDialog`
    - Renderizar `NavBar` apenas quando `store.isFileOpen === true`
    - Implementar `RouterView` que resolve o componente atual via `Router.currentRoute`
    - Implementar `ToastContainer` consumindo `store.notifications` com auto-dismiss
    - Implementar `ConfirmDialog` modal que resolve a Promise de `store.confirmDialog`
    - _Requisitos: 8.1, 8.5_

  - [x] 5.2 Implementar componentes de formulário reutilizáveis: `CurrencyInput` e `DateInput`
    - `CurrencyInput`: entrada numérica com formatação em R$ e validação de range
    - `DateInput`: entrada no formato DD/MM/AAAA com conversão interna para YYYY-MM-DD
    - _Requisitos: 8.7_

  - [x] 5.3 Implementar `ChartWrapper` com gerenciamento de ciclo de vida do Chart.js
    - Criar instância Chart.js em `onMounted`, destruir em `onUnmounted`
    - Atualizar gráfico via `watch` profundo nos dados com `chartInstance.update()`
    - Configurar tooltips com `formatCurrency` e legenda na posição `bottom`
    - _Requisitos: 7.5, 7.6, 7.7_

  - [x] 5.4 Garantir layout responsivo com Bootstrap 5 entre 320px e 1920px
    - Usar grid system do Bootstrap para todas as views
    - Aplicar `container` com `max-width` de 1920px centralizado
    - Verificar ausência de overflow horizontal em viewports estreitas
    - _Requisitos: 8.4_

- [x] 6. WelcomeView e gerenciamento do arquivo de dados
  - [x] 6.1 Implementar `WelcomeView` com opções de criar e abrir arquivo
    - Exibir botões "Criar novo arquivo" e "Abrir arquivo existente"
    - Chamar `FileSystemService.createNewFile()` ou `openExistingFile()` conforme ação
    - Após abertura bem-sucedida, carregar dados no store e navegar para `#dashboard`
    - Tratar `AbortError` silenciosamente (permanecer na tela sem erro)
    - Exibir mensagem de erro descritiva para JSON inválido ou schema incompatível e retornar à tela de boas-vindas
    - _Requisitos: 1.1, 1.2, 1.3, 1.4, 1.8, 1.9_

- [x] 7. Gerenciamento de Contas Bancárias
  - [x] 7.1 Implementar `AccountsView` com listagem de contas
    - Exibir lista com nome, tipo, instituição (ou "—") e saldo atual calculado via `CalculationService.getAccountBalance`
    - Exibir saldo efetivado e saldo projetado de forma distinguível em cada item
    - _Requisitos: 2.4, 2.7, 10.7_

  - [x] 7.2 Implementar `AccountForm` (modal) para criação e edição de contas
    - Campos: nome (max 100), tipo (select), instituição (opcional, max 100), saldo inicial
    - Validar via `ValidationService.validateAccount` antes de submeter
    - Gerar UUID via `crypto.randomUUID()` na criação; preservar `id` original na edição
    - Chamar `scheduleAutoSave` após mutação do store
    - _Requisitos: 2.1, 2.2, 2.3, 2.5, 9.4_

  - [x] 7.3 Implementar exclusão de conta com confirmação e cascata
    - Exibir `ConfirmDialog` antes de excluir
    - Remover conta e todas as transações associadas do store
    - Recalcular valores realizados dos orçamentos afetados após remoção em cascata
    - _Requisitos: 2.6, 9.5_

- [x] 8. Gerenciamento de Cartões de Crédito
  - [x] 8.1 Implementar `CardsView` com listagem de cartões
    - Exibir nome, bandeira (ou "—"), limite, total da fatura do período corrente e limite disponível
    - Exibir total de despesas pendentes e botão "Pagar Fatura" para cada cartão
    - _Requisitos: 3.9, 10.10_

  - [x] 8.2 Implementar `CardForm` (modal) para criação e edição de cartões
    - Campos: nome (max 100), bandeira (opcional), limite (0,01–9.999.999,99), dia de fechamento (1–31)
    - Validar via `ValidationService.validateCard` antes de submeter
    - Gerar UUID na criação; preservar `id` na edição
    - _Requisitos: 3.1, 3.2, 3.3, 3.4, 3.7, 9.4_

  - [x] 8.3 Implementar `InvoicePaymentModal` para pagamento de fatura
    - Exibir total calculado da fatura do período selecionado
    - Campos: conta bancária de débito (select) e valor pago
    - Exibir aviso quando valor pago difere do total da fatura (com diferença calculada)
    - Ao confirmar: efetivar todas as transações pendentes do cartão no período e registrar despesa efetivada na conta de débito
    - _Requisitos: 10.5, 10.6_

  - [ ]* 8.4 Escrever teste de propriedade para pagamento de fatura (Propriedade 7)
    - **Propriedade 7: `payCardInvoice` efetivar todas as transações pendentes do período e cria exatamente uma despesa na conta de débito**
    - Gerar arrays de transações pendentes com datas dentro do período e verificar estado final
    - **Valida: Requisito 10.5**

  - [x] 8.5 Implementar exclusão de cartão com confirmação e cascata
    - Exibir `ConfirmDialog` antes de excluir
    - Remover cartão e todas as transações associadas; recalcular orçamentos afetados
    - _Requisitos: 3.8, 9.5_

- [x] 9. Gerenciamento de Categorias
  - [x] 9.1 Implementar `SettingsView` com `CategoryManager`
    - Exibir categorias agrupadas por tipo (receitas / despesas), padrão primeiro, personalizadas em ordem alfabética
    - Impedir edição e exclusão de categorias padrão com mensagem informativa
    - _Requisitos: 4.1, 4.9, 4.10_

  - [x] 9.2 Implementar `CategoryForm` (modal) para criação e edição de categorias personalizadas
    - Campos: nome (max 50) e tipo (receita/despesa)
    - Validar unicidade case-insensitive via `ValidationService.validateCategory`
    - _Requisitos: 4.2, 4.3, 4.4_

  - [x] 9.3 Implementar exclusão de categoria com verificação de vínculos
    - Exibir `ConfirmDialog` antes de excluir
    - Bloquear exclusão se houver transações ou orçamentos vinculados, exibindo contagem de registros
    - _Requisitos: 4.5, 4.6, 4.7, 4.8_

- [x] 10. Gerenciamento de Transações
  - [x] 10.1 Implementar `TransactionsView` com listagem, filtros e resumo
    - Filtros: período (padrão: mês/ano correntes), tipo, categoria, origem e status
    - Exibir total de receitas, total de despesas e saldo líquido do conjunto filtrado (pendentes + efetivadas)
    - Distinguir visualmente transações pendentes das efetivadas (ícone ou estilo diferenciado)
    - _Requisitos: 5.8, 5.9, 5.10_

  - [x] 10.2 Implementar `TransactionForm` (modal) para criação e edição de transações
    - Campos: descrição (max 200), valor, data (DD/MM/AAAA), tipo, categoria (filtrada por tipo), origem (conta ou cartão) e status
    - Status padrão "pendente" para conta bancária; forçar "pendente" e desabilitar campo para cartão de crédito
    - Validar via `ValidationService.validateTransaction` (incluindo datas semanticamente inválidas)
    - Exibir aviso de limite excedido ao lançar despesa em cartão acima do limite disponível, permitindo confirmar ou cancelar
    - Gerar UUID na criação; preservar `id` na edição
    - _Requisitos: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 9.4, 10.1, 10.2_

  - [x] 10.3 Implementar efetivação manual de transação pendente de conta bancária
    - Botão de ação na lista para alterar status de "pendente" para "efetivada"
    - Atualizar saldo da conta associada e gravar no arquivo
    - Suportar reversão de "efetivada" para "pendente" com recálculo do saldo
    - _Requisitos: 10.4, 10.9_

  - [x] 10.4 Implementar exclusão de transação com confirmação e recálculo
    - Exibir `ConfirmDialog` antes de excluir
    - Recalcular saldo da conta ou total da fatura afetados após exclusão
    - _Requisitos: 5.7_

- [x] 11. Checkpoint — CRUD completo implementado
  - Garantir que criação, edição e exclusão de contas, cartões, categorias e transações funcionam corretamente. Verificar que saldos e totais de fatura são recalculados após cada operação. Perguntar ao usuário se há dúvidas antes de prosseguir.

- [x] 12. Planejamento de Orçamento
  - [x] 12.1 Implementar `BudgetView` com seletor de período e tabela de orçamento
    - Exibir tabela com valor planejado, valor realizado e diferença por categoria
    - Destacar visualmente em vermelho categorias de despesa onde realizado > planejado
    - Exibir resumo: total planejado/realizado de receitas e despesas, saldo líquido planejado e realizado
    - _Requisitos: 6.3, 6.6, 6.7_

  - [x] 12.2 Implementar `BudgetForm` (modal) para criação e edição de orçamentos
    - Campos: categoria (filtrada por tipo), tipo e valor planejado
    - Validar unicidade (categoria + período) via `ValidationService.validateBudget`
    - _Requisitos: 6.1, 6.2, 6.4_

  - [x] 12.3 Implementar exclusão de orçamento com confirmação
    - Exibir `ConfirmDialog` antes de excluir
    - Remover apenas o registro de planejamento sem afetar transações
    - _Requisitos: 6.5_

- [x] 13. Relatórios e Gráficos
  - [x] 13.1 Implementar `ReportsView` com seletor de período e relatórios tabulares
    - Relatório de fluxo de caixa: receitas e despesas por categoria no período selecionado
    - Relatório de comparativo orçado vs. realizado: planejado e realizado por categoria, com destaque verde/vermelho
    - Relatório de despesas por cartão de crédito no período selecionado
    - Relatório de evolução patrimonial: saldo total das contas nos últimos 12 meses (janela fixa)
    - Exibir mensagem informativa quando não há transações para o período selecionado
    - _Requisitos: 7.1, 7.2, 7.3, 7.4, 7.8, 7.9_

  - [x] 13.2 Implementar gráfico de pizza de despesas por categoria (`ExpensesPieChart`)
    - Usar `ChartWrapper` com `type: 'pie'`
    - Dados calculados via `CalculationService.getExpensesByCategory` para o período selecionado
    - _Requisitos: 7.5_

  - [x] 13.3 Implementar gráfico de barras de receitas vs. despesas dos últimos 12 meses (`MonthlyBarChart`)
    - Usar `ChartWrapper` com `type: 'bar'`
    - Dados calculados via `CalculationService.getLast12MonthsData` (janela fixa, independente do filtro de período)
    - _Requisitos: 7.6_

  - [x] 13.4 Implementar gráfico de linha de saldo líquido mensal dos últimos 12 meses (`NetBalanceLineChart`)
    - Usar `ChartWrapper` com `type: 'line'`
    - Dados calculados via `CalculationService.getPeriodTotals` para cada um dos últimos 12 meses
    - _Requisitos: 7.7_

- [x] 14. Dashboard
  - [x] 14.1 Implementar `DashboardView` com resumo financeiro e onboarding
    - Exibir resumo quando há contas ou transações: saldo total de todas as contas, receitas/despesas/saldo líquido do mês corrente
    - Exibir conteúdo de onboarding quando não há contas nem transações, com links para seções Contas e Transações
    - _Requisitos: 8.2, 8.3_

- [x] 15. Integridade de dados e imutabilidade de UUID
  - [x] 15.1 Garantir imutabilidade de UUID em todas as operações de edição do store
    - Em todas as funções de edição (conta, cartão, transação, categoria, orçamento), ignorar qualquer tentativa de alterar o campo `id`
    - Preservar `criadoEm` original na edição; atualizar apenas `atualizadoEm`
    - _Requisitos: 9.3, 9.4_

  - [ ]* 15.2 Escrever teste de propriedade para imutabilidade de UUID (Propriedade 6)
    - **Propriedade 6: o campo `id` de qualquer registro permanece idêntico após operação de edição**
    - Gerar dados de conta arbitrários, criar registro, editar com `id` diferente no payload e verificar que `id` original é preservado
    - **Valida: Requisito 9.4**

  - [x] 15.3 Implementar recálculo em cascata ao editar tipo, categoria ou origem de transação
    - Ao editar transação, recalcular saldo da conta/fatura de origem anterior e nova
    - Recalcular valores realizados das categorias anterior e nova envolvidas
    - _Requisitos: 9.3_

- [ ] 16. Checkpoint final — Garantir qualidade e consistência
  - Executar todos os testes de propriedade e de exemplo. Verificar formatação monetária (R$ 1.234,56) e de datas (DD/MM/AAAA) em toda a interface. Confirmar que a aplicação funciona offline sem nenhuma requisição de rede. Perguntar ao usuário se há dúvidas antes de concluir.

## Notes

- Tarefas marcadas com `*` são opcionais e podem ser puladas para um MVP mais rápido
- Cada tarefa referencia requisitos específicos para rastreabilidade
- Os checkpoints garantem validação incremental a cada fase
- Os testes de propriedade usam **fast-check** via CDN ESM (`https://cdn.jsdelivr.net/npm/fast-check@3/+esm`) — compatível com ES Modules nativos sem build step
- Testes de propriedade validam invariantes universais; testes de exemplo cobrem cenários específicos e edge cases
- Todo o código reside em `app.js` (lógica) e `index.html` (estrutura), sem bundler

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.4"] },
    { "id": 3, "tasks": ["2.3", "3.1", "3.3"] },
    { "id": 4, "tasks": ["3.2", "3.4"] },
    { "id": 5, "tasks": ["3.5", "3.6", "3.7", "5.1"] },
    { "id": 6, "tasks": ["5.2", "5.3", "5.4"] },
    { "id": 7, "tasks": ["6.1"] },
    { "id": 8, "tasks": ["7.1", "8.1", "9.1", "10.1", "12.1", "14.1"] },
    { "id": 9, "tasks": ["7.2", "8.2", "9.2", "10.2", "12.2"] },
    { "id": 10, "tasks": ["7.3", "8.3", "8.5", "9.3", "10.3", "10.4", "12.3", "15.1", "15.3"] },
    { "id": 11, "tasks": ["8.4", "13.1", "15.2"] },
    { "id": 12, "tasks": ["13.2", "13.3", "13.4"] }
  ]
}
```
