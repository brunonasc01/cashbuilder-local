import { store } from '../store.js'
import { getLast12Months, formatMonthLabel, isPagamentoFatura } from '../utils.js'
import { CATEGORIAS_PADRAO } from '../constants.js'

/**
 * CalculationService — centraliza toda a lógica de cálculo financeiro da aplicação.
 *
 * Todos os métodos são funções puras em relação às transações recebidas como parâmetro,
 * exceto onde explicitamente necessário acessar `store` para dados de referência
 * (ex.: saldoInicial de contas e nome de categorias).
 *
 * Req 2.4: saldo efetivado e projetado de contas bancárias.
 * Req 3.5, 3.6: período de faturamento e limite disponível do cartão.
 * Req 6.3: valor realizado de orçamento por categoria e período.
 * Req 7.1, 7.2, 7.5, 7.6, 7.7: dados para relatórios e gráficos.
 * Req 10.3, 10.7: inclusão de pendentes no balanço e saldo projetado.
 */
export const CalculationService = {

    // ----------------------------------------------------------
    // Contas Bancárias
    // ----------------------------------------------------------

    /**
     * Calcula o saldo efetivado de uma conta bancária.
     * Considera apenas transações com status === 'efetivada' vinculadas à conta.
     * Fórmula: saldoInicial + Σ receitas efetivadas − Σ despesas efetivadas
     *
     * Req 2.4: saldo atual = saldoInicial + receitas efetivadas − despesas efetivadas.
     * Req 10.3: transações pendentes NÃO entram no saldo efetivado.
     * Req 10.7: saldo efetivado exibido de forma distinguível do saldo projetado.
     *
     * @param {string} accountId — ID da conta bancária.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Saldo efetivado da conta.
     */
    getAccountBalance(accountId, transactions) {
        const account = store.data.accounts.find(a => a.id === accountId)
        if (!account) return 0

        const accountTxs = transactions.filter(
            t => t.origemTipo === 'conta' && t.origemId === accountId && t.status === 'efetivada'
        )

        return accountTxs.reduce((acc, t) => {
            return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
        }, account.saldoInicial)
    },

    /**
     * Calcula o saldo projetado de uma conta bancária.
     * Inclui transações pendentes e efetivadas vinculadas à conta.
     * Fórmula: saldoInicial + Σ todas as receitas − Σ todas as despesas
     *
     * Req 10.7: saldo projetado considera também as transações pendentes.
     *
     * @param {string} accountId — ID da conta bancária.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Saldo projetado da conta.
     */
    getAccountProjectedBalance(accountId, transactions) {
        const account = store.data.accounts.find(a => a.id === accountId)
        if (!account) return 0

        const accountTxs = transactions.filter(
            t => t.origemTipo === 'conta' && t.origemId === accountId
        )

        return accountTxs.reduce((acc, t) => {
            return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
        }, account.saldoInicial)
    },

    // ----------------------------------------------------------
    // Cartões de Crédito
    // ----------------------------------------------------------

    /**
     * Retorna o período de faturamento que contém a data de referência.
     *
     * Regra: o período começa no dia seguinte ao diaFechamento do mês anterior
     * e termina no diaFechamento do mês corrente (em relação à data de referência).
     *
     * Exemplo: diaFechamento=3, referência=2024-01-15
     *   → { start: 2023-12-04, end: 2024-01-03 }
     *
     * Exemplo: diaFechamento=3, referência=2024-01-02 (antes do fechamento)
     *   → { start: 2023-11-04, end: 2023-12-03 }
     *
     * Req 3.5: período = dia seguinte ao fechamento anterior até o fechamento corrente.
     *
     * @param {{ diaFechamento: number }} card — Dados do cartão de crédito.
     * @param {Date|string} referenceDate — Data de referência para determinar o período.
     * @returns {{ start: Date, end: Date }} Período de faturamento calculado.
     */
    getCardInvoicePeriod(card, referenceDate) {
        const ref = new Date(referenceDate)
        const day = ref.getDate()
        const month = ref.getMonth()   // 0-indexed
        const year = ref.getFullYear()
        const closing = card.diaFechamento

        let endDate, startDate

        if (day <= closing) {
            // Ainda dentro do período que fecha neste mês
            endDate = new Date(year, month, closing)
            startDate = new Date(year, month - 1, closing + 1)
        } else {
            // Já passou o fechamento — período que fecha no próximo mês
            endDate = new Date(year, month + 1, closing)
            startDate = new Date(year, month, closing + 1)
        }

        return { start: startDate, end: endDate }
    },

    /**
     * Calcula o total de despesas de um cartão em um período de faturamento.
     * Considera apenas transações do tipo 'despesa' com origemTipo === 'cartao'.
     *
     * Req 3.5: total da fatura = soma das despesas do cartão no período.
     *
     * @param {string} cardId — ID do cartão de crédito.
     * @param {{ start: Date, end: Date }} period — Período de faturamento.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Total de despesas do cartão no período.
     */
    getCardInvoiceTotal(cardId, period, transactions) {
        return transactions
            .filter(t => {
                if (t.origemTipo !== 'cartao' || t.origemId !== cardId || t.tipo !== 'despesa') return false
                const txDate = new Date(t.data)
                // Normaliza para comparação apenas por data (sem horas)
                const txDay = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate())
                const startDay = new Date(period.start.getFullYear(), period.start.getMonth(), period.start.getDate())
                const endDay = new Date(period.end.getFullYear(), period.end.getMonth(), period.end.getDate())
                return txDay >= startDay && txDay <= endDay
            })
            .reduce((sum, t) => sum + t.valor, 0)
    },

    /**
     * Calcula o limite disponível de um cartão de crédito.
     * Considera o período de faturamento corrente (baseado na data atual).
     * Fórmula: limite − total da fatura corrente
     *
     * Req 3.6: limite disponível = limite − total de despesas (pendentes + efetivadas) do período corrente.
     *
     * @param {{ id: string, limite: number, diaFechamento: number }} card — Dados do cartão.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Limite disponível do cartão.
     */
    getCardAvailableLimit(card, transactions) {
        const period = this.getCardInvoicePeriod(card, new Date())
        const total = this.getCardInvoiceTotal(card.id, period, transactions)
        return card.limite - total
    },

    // ----------------------------------------------------------
    // Transações por Período
    // ----------------------------------------------------------

    /**
     * Retorna todas as transações de um determinado mês/ano.
     * O parâmetro `month` é 1-indexed (1 = janeiro, 12 = dezembro).
     *
     * Req 7.1: base para relatórios de fluxo de caixa por período.
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @returns {Array} Transações do período informado.
     */
    getTransactionsByPeriod(transactions, month, year) {
        return transactions.filter(t => {
            const txDate = new Date(t.data)
            return txDate.getMonth() + 1 === month && txDate.getFullYear() === year
        })
    },

    /**
     * Calcula os totais de receitas, despesas e saldo líquido de um período.
     * Inclui transações pendentes e efetivadas.
     *
     * Req 5.9, 7.1: total receitas, total despesas e saldo líquido do período.
     * Req 10.8: pendentes e efetivadas entram no cálculo do balanço.
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @returns {{ income: number, expense: number, net: number }}
     */
    getPeriodTotals(transactions, month, year) {
        const periodTxs = this.getTransactionsByPeriod(transactions, month, year)

        const income = periodTxs
            .filter(t => t.tipo === 'receita')
            .reduce((sum, t) => sum + t.valor, 0)

        // Pagamentos de fatura não são despesa nova: os gastos já constam nas transações do cartão (Req 10.5)
        const expense = periodTxs
            .filter(t => t.tipo === 'despesa' && !isPagamentoFatura(t))
            .reduce((sum, t) => sum + t.valor, 0)

        return { income, expense, net: income - expense }
    },

    // ----------------------------------------------------------
    // Orçamento
    // ----------------------------------------------------------

    /**
     * Calcula o valor realizado de uma categoria em um período.
     * Soma todas as transações (pendentes + efetivadas) da categoria no mês/ano.
     *
     * Req 6.3: valor realizado = soma de todas as transações da categoria no período.
     * Req 10.8: inclui transações pendentes e efetivadas.
     *
     * @param {string} categoryId — ID da categoria.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Valor total realizado para a categoria no período.
     */
    getBudgetRealized(categoryId, month, year, transactions) {
        return transactions
            .filter(t => {
                if (t.categoriaId !== categoryId) return false
                if (isPagamentoFatura(t)) return false // Req 10.5
                const txDate = new Date(t.data)
                return txDate.getMonth() + 1 === month && txDate.getFullYear() === year
            })
            .reduce((sum, t) => sum + t.valor, 0)
    },

    // ----------------------------------------------------------
    // Relatórios
    // ----------------------------------------------------------

    /**
     * Retorna dados de receitas, despesas, saldo líquido e patrimônio total
     * para cada um dos últimos 12 meses (do mais antigo ao mais recente).
     *
     * O totalBalance de cada mês é calculado somando o saldoInicial de todas as contas
     * com todas as transações efetivadas até o último dia daquele mês.
     *
     * Req 7.2: evolução patrimonial dos últimos 12 meses.
     * Req 7.6: dados para o gráfico de barras receitas vs despesas (12 meses).
     * Req 7.7: dados para o gráfico de linha de saldo líquido (12 meses).
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {Array} accounts — Array de contas bancárias.
     * @returns {Array<{ month: number, year: number, label: string, income: number, expense: number, net: number, totalBalance: number }>}
     */
    getLast12MonthsData(transactions, accounts) {
        const months = getLast12Months()

        return months.map(({ mes, ano }) => {
            const { income, expense, net } = this.getPeriodTotals(transactions, mes, ano)

            // Patrimônio total: saldoInicial de cada conta + todas as transações
            // efetivadas de conta com data até o último dia deste mês
            const lastDayOfMonth = new Date(ano, mes, 0) // dia 0 do mês seguinte = último dia do mês atual
            const totalBalance = (accounts ?? []).reduce((sum, account) => {
                const txsUpToMonth = transactions.filter(t => {
                    if (t.origemTipo !== 'conta' || t.origemId !== account.id) return false
                    if (t.status !== 'efetivada') return false
                    const txDate = new Date(t.data)
                    return txDate <= lastDayOfMonth
                })
                const accountBalance = txsUpToMonth.reduce((acc, t) => {
                    return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
                }, account.saldoInicial)
                return sum + accountBalance
            }, 0)

            return {
                month: mes,
                year: ano,
                label: formatMonthLabel(mes, ano),
                income,
                expense,
                net,
                totalBalance,
            }
        })
    },

    /**
     * Retorna a distribuição de despesas por categoria em um período,
     * ordenada do maior para o menor gasto, com percentual de cada categoria.
     *
     * A busca pelo nome da categoria prioriza CATEGORIAS_PADRAO e depois
     * as categorias personalizadas do store.
     *
     * Req 7.1: fluxo de caixa agrupado por categoria.
     * Req 7.5: dados para gráfico de pizza de despesas por categoria.
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @returns {Array<{ categoryId: string, categoryName: string, total: number, percentage: number }>}
     */
    getExpensesByCategory(transactions, month, year) {
        const periodTxs = this.getTransactionsByPeriod(transactions, month, year)
        const expenseTxs = periodTxs.filter(t => t.tipo === 'despesa' && !isPagamentoFatura(t)) // Req 10.5

        // Agrupa por categoria
        const totalsMap = expenseTxs.reduce((map, t) => {
            map[t.categoriaId] = (map[t.categoriaId] ?? 0) + t.valor
            return map
        }, {})

        const grandTotal = Object.values(totalsMap).reduce((sum, v) => sum + v, 0)

        // Constrói o array de resultado com o nome da categoria
        const allCategories = [
            ...CATEGORIAS_PADRAO,
            ...store.data.categories,
        ]

        const result = Object.entries(totalsMap).map(([categoryId, total]) => {
            const category = allCategories.find(c => c.id === categoryId)
            const categoryName = category ? category.nome : categoryId

            return {
                categoryId,
                categoryName,
                total,
                percentage: grandTotal > 0 ? (total / grandTotal) * 100 : 0,
            }
        })

        // Ordena do maior para o menor gasto
        result.sort((a, b) => b.total - a.total)

        return result
    },
}
