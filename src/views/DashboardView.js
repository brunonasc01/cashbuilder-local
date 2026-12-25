import { computed } from '../core/vue.js'
import { store, Router, CalculationService, formatCurrency } from '../core/index.js'

/**
 * DashboardView — Tela principal com resumo financeiro ou onboarding.
 *
 * Comportamento:
 *  - Quando o usuário possui contas ou transações: exibe resumo financeiro
 *    (saldo total, receitas/despesas/saldo líquido do mês corrente).
 *  - Quando não há contas nem transações: exibe conteúdo de onboarding
 *    com links para as seções Contas e Transações.
 *
 * Req 8.2: resumo financeiro com saldo total, receitas, despesas e saldo líquido do mês.
 * Req 8.3: onboarding com navegação para Contas e Transações.
 */
const DashboardView = {
    setup() {
        const accounts = computed(() => store.data.accounts)
        const transactions = computed(() => store.data.transactions)

        const hasData = computed(() => accounts.value.length > 0 || transactions.value.length > 0)

        const totalBalance = computed(() => {
            return accounts.value.reduce((sum, account) => {
                return sum + CalculationService.getAccountBalance(account.id, transactions.value)
            }, 0)
        })

        const currentMonthTotals = computed(() => {
            const now = new Date()
            const month = now.getMonth() + 1
            const year = now.getFullYear()
            return CalculationService.getPeriodTotals(transactions.value, month, year)
        })

        function navigateTo(route) {
            Router.navigate(route)
        }

        return {
            hasData,
            totalBalance,
            currentMonthTotals,
            navigateTo,
            formatCurrency,
        }
    },

    template: `
        <div class="container py-4">
            <!-- Resumo financeiro (quando há dados) -->
            <template v-if="hasData">
                <div class="row mb-4">
                    <div class="col-12">
                        <h2 class="mb-1"><i class="bi bi-speedometer2 me-2"></i>Dashboard</h2>
                        <p class="text-muted mb-0">Resumo financeiro do mês corrente</p>
                    </div>
                </div>

                <div class="row g-3">
                    <!-- Saldo total -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-wallet2 fs-4 text-primary me-2"></i>
                                    <span class="text-muted small">Saldo Total</span>
                                </div>
                                <h4 class="mb-0" :class="totalBalance >= 0 ? 'text-success' : 'text-danger'">
                                    {{ formatCurrency(totalBalance) }}
                                </h4>
                            </div>
                        </div>
                    </div>

                    <!-- Receitas do mês -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-arrow-up-circle fs-4 text-success me-2"></i>
                                    <span class="text-muted small">Receitas do Mês</span>
                                </div>
                                <h4 class="mb-0 text-success">
                                    {{ formatCurrency(currentMonthTotals.income) }}
                                </h4>
                            </div>
                        </div>
                    </div>

                    <!-- Despesas do mês -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-arrow-down-circle fs-4 text-danger me-2"></i>
                                    <span class="text-muted small">Despesas do Mês</span>
                                </div>
                                <h4 class="mb-0 text-danger">
                                    {{ formatCurrency(currentMonthTotals.expense) }}
                                </h4>
                            </div>
                        </div>
                    </div>

                    <!-- Saldo líquido do mês -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-cash-stack fs-4 text-info me-2"></i>
                                    <span class="text-muted small">Saldo Líquido do Mês</span>
                                </div>
                                <h4 class="mb-0" :class="currentMonthTotals.net >= 0 ? 'text-success' : 'text-danger'">
                                    {{ formatCurrency(currentMonthTotals.net) }}
                                </h4>
                            </div>
                        </div>
                    </div>
                </div>
            </template>

            <!-- Onboarding (quando não há dados) -->
            <template v-else>
                <div class="row justify-content-center">
                    <div class="col-12 col-md-8 col-lg-6 text-center py-5">
                        <i class="bi bi-piggy-bank display-1 text-primary mb-3"></i>
                        <h2 class="mb-3">Bem-vindo ao CashBuilder!</h2>
                        <p class="text-muted mb-4">
                            Gerencie suas finanças pessoais de forma simples e eficiente.
                            Comece cadastrando suas contas bancárias e registrando suas transações.
                        </p>
                        <div class="d-flex flex-column flex-sm-row gap-3 justify-content-center">
                            <button class="btn btn-primary btn-lg" @click="navigateTo('accounts')">
                                <i class="bi bi-bank me-2"></i>Cadastrar Contas
                            </button>
                            <button class="btn btn-outline-primary btn-lg" @click="navigateTo('transactions')">
                                <i class="bi bi-receipt me-2"></i>Registrar Transações
                            </button>
                        </div>
                    </div>
                </div>
            </template>
        </div>
    `,
}

export default DashboardView
