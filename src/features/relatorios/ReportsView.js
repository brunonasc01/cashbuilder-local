import { ref, computed } from '../../core/vue.js'
import { store, CalculationService, formatCurrency, CATEGORIAS_PADRAO, isPagamentoFatura } from '../../core/index.js'

const ReportsView = {
    setup() {
        const now = new Date()

        // -------------------------------------------------------
        // Estado dos filtros de período
        // -------------------------------------------------------

        /** Mês selecionado (1–12); padrão: mês corrente */
        const filterMonth = ref(now.getMonth() + 1)

        /** Ano selecionado; padrão: ano corrente */
        const filterYear = ref(now.getFullYear())

        /** Array de anos disponíveis (5 anos atrás até 2 anos à frente) */
        const anosDisponiveis = computed(() => {
            const anos = []
            for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 2; y++) {
                anos.push(y)
            }
            return anos
        })

        /** Nomes completos dos meses para o seletor */
        const NOMES_MESES = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
        ]

        // -------------------------------------------------------
        // Dados computados
        // -------------------------------------------------------

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /** Transações do período selecionado */
        const transacoesPeriodo = computed(() =>
            CalculationService.getTransactionsByPeriod(
                store.data.transactions,
                filterMonth.value,
                filterYear.value
            )
        )

        /** Indica se há transações no período selecionado */
        const temTransacoesPeriodo = computed(() => transacoesPeriodo.value.length > 0)

        // -------------------------------------------------------
        // Relatório 1: Fluxo de Caixa (Req 7.1)
        // -------------------------------------------------------

        /**
         * Receitas e despesas agrupadas por categoria no período selecionado.
         * Exibe categoria, total, e totais gerais (receitas, despesas, saldo líquido).
         */
        const fluxoDeCaixa = computed(() => {
            const txs = transacoesPeriodo.value
            if (txs.length === 0) return null

            // Agrupar receitas por categoria
            const receitasMap = {}
            const despesasMap = {}

            txs.forEach(t => {
                // Pagamento de fatura não é despesa nova (Req 10.5)
                if (isPagamentoFatura(t)) return
                const cat = todasCategorias.value.find(c => c.id === t.categoriaId)
                const catNome = cat ? cat.nome : 'Sem categoria'
                if (t.tipo === 'receita') {
                    receitasMap[t.categoriaId] = receitasMap[t.categoriaId] || { nome: catNome, total: 0 }
                    receitasMap[t.categoriaId].total += t.valor
                } else {
                    despesasMap[t.categoriaId] = despesasMap[t.categoriaId] || { nome: catNome, total: 0 }
                    despesasMap[t.categoriaId].total += t.valor
                }
            })

            const receitas = Object.values(receitasMap).sort((a, b) => b.total - a.total)
            const despesas = Object.values(despesasMap).sort((a, b) => b.total - a.total)

            const totalReceitas = receitas.reduce((sum, r) => sum + r.total, 0)
            const totalDespesas = despesas.reduce((sum, d) => sum + d.total, 0)
            const saldoLiquido = totalReceitas - totalDespesas

            return { receitas, despesas, totalReceitas, totalDespesas, saldoLiquido }
        })

        // -------------------------------------------------------
        // Relatório 2: Orçado vs Realizado (Req 7.3)
        // -------------------------------------------------------

        /**
         * Comparativo de valores planejados vs realizados por categoria.
         * Destaque vermelho: despesa com realizado > planejado.
         * Destaque verde: despesa com realizado < planejado.
         */
        const orcadoVsRealizado = computed(() => {
            const budgets = store.data.budgets.filter(
                b => b.mes === filterMonth.value && b.ano === filterYear.value
            )
            if (budgets.length === 0 && !temTransacoesPeriodo.value) return null

            return budgets.map(budget => {
                const cat = todasCategorias.value.find(c => c.id === budget.categoriaId)
                const nomeCategoria = cat ? cat.nome : '—'
                const realizado = CalculationService.getBudgetRealized(
                    budget.categoriaId,
                    filterMonth.value,
                    filterYear.value,
                    store.data.transactions
                )
                const diferenca = budget.valorPlanejado - realizado

                // Classe de destaque: apenas para despesas
                let classeDestaque = ''
                if (budget.tipo === 'despesa') {
                    if (realizado > budget.valorPlanejado) {
                        classeDestaque = 'text-danger'
                    } else if (realizado < budget.valorPlanejado) {
                        classeDestaque = 'text-success'
                    }
                }

                return {
                    ...budget,
                    nomeCategoria,
                    realizado,
                    diferenca,
                    classeDestaque,
                }
            })
        })

        // -------------------------------------------------------
        // Relatório 3: Despesas por Cartão de Crédito (Req 7.4)
        // -------------------------------------------------------

        /**
         * Total de despesas agrupado por cartão de crédito no período selecionado.
         */
        const despesasPorCartao = computed(() => {
            const txs = transacoesPeriodo.value
            if (txs.length === 0) return null

            const despesasCartao = txs.filter(t => t.tipo === 'despesa' && t.origemTipo === 'cartao')
            if (despesasCartao.length === 0) return null

            const cartaoMap = {}
            despesasCartao.forEach(t => {
                cartaoMap[t.origemId] = (cartaoMap[t.origemId] || 0) + t.valor
            })

            const resultado = Object.entries(cartaoMap).map(([cardId, total]) => {
                const card = store.data.cards.find(c => c.id === cardId)
                return {
                    id: cardId,
                    nome: card ? card.nome : 'Cartão removido',
                    total,
                }
            })

            resultado.sort((a, b) => b.total - a.total)
            return resultado
        })

        // -------------------------------------------------------
        // Relatório 4: Evolução Patrimonial (Req 7.2)
        // -------------------------------------------------------

        /**
         * Saldo total de todas as contas ao final de cada um dos últimos 12 meses.
         * Janela fixa: independe do período selecionado (Req 7.8).
         */
        const evolucaoPatrimonial = computed(() =>
            CalculationService.getLast12MonthsData(store.data.transactions, store.data.accounts)
        )

        // -------------------------------------------------------
        // Gráfico de Pizza: Despesas por Categoria (Req 7.5)
        // -------------------------------------------------------

        const CHART_COLORS = [
            '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF',
            '#FF9F40', '#C9CBCF', '#7BC8A4', '#E7E9ED', '#76D7C4',
            '#F7DC6F', '#BB8FCE', '#85C1E9', '#F1948A', '#82E0AA',
        ]

        const despesasPorCategoriaChart = computed(() => {
            const expenses = CalculationService.getExpensesByCategory(
                store.data.transactions,
                filterMonth.value,
                filterYear.value
            )
            if (expenses.length === 0) return null

            return {
                labels: expenses.map(e => e.categoryName),
                datasets: [{
                    data: expenses.map(e => e.total),
                    backgroundColor: expenses.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
                    borderWidth: 1,
                }],
            }
        })

        /** Opções customizadas para o gráfico de pizza (tooltip com percentual) */
        const despesasPorCategoriaOptions = {
            plugins: {
                legend: {
                    position: 'bottom',
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const value = formatCurrency(ctx.parsed)
                            const total = ctx.dataset.data.reduce((sum, v) => sum + v, 0)
                            const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0'
                            return `${ctx.label}: ${value} (${pct}%)`
                        },
                    },
                },
            },
        }

        // -------------------------------------------------------
        // Gráfico de Barras: Receitas vs Despesas - 12 meses (Req 7.6)
        // -------------------------------------------------------

        /**
         * Dados formatados para o Chart.js bar chart comparando receitas e despesas
         * dos últimos 12 meses. Janela fixa, independente do período selecionado.
         */
        const monthlyBarChartData = computed(() => {
            const data = evolucaoPatrimonial.value
            if (!data || data.length === 0) return null

            return {
                labels: data.map(d => d.label),
                datasets: [
                    {
                        label: 'Receitas',
                        data: data.map(d => d.income),
                        backgroundColor: '#4BC0C0',
                    },
                    {
                        label: 'Despesas',
                        data: data.map(d => d.expense),
                        backgroundColor: '#FF6384',
                    },
                ],
            }
        })

        /** Opções customizadas para o gráfico de barras mensal */
        const monthlyBarChartOptions = {
            plugins: {
                legend: {
                    position: 'bottom',
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
                    },
                },
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: (value) => formatCurrency(value),
                    },
                },
            },
        }

        // -------------------------------------------------------
        // Gráfico de Linha: Saldo Líquido Mensal - 12 meses (Req 7.7)
        // -------------------------------------------------------

        /**
         * Dados formatados para o Chart.js line chart exibindo o saldo líquido
         * (receitas - despesas) dos últimos 12 meses. Janela fixa, independente do período selecionado.
         */
        const netBalanceLineChartData = computed(() => {
            const data = evolucaoPatrimonial.value
            if (!data || data.length === 0) return null

            return {
                labels: data.map(d => d.label),
                datasets: [
                    {
                        label: 'Saldo Líquido',
                        data: data.map(d => d.net),
                        borderColor: '#36A2EB',
                        backgroundColor: 'rgba(54, 162, 235, 0.1)',
                        fill: true,
                        tension: 0.3,
                        pointBackgroundColor: '#36A2EB',
                        pointBorderColor: '#36A2EB',
                        pointRadius: 4,
                        pointHoverRadius: 6,
                    },
                ],
            }
        })

        /** Opções customizadas para o gráfico de linha de saldo líquido */
        const netBalanceLineChartOptions = {
            plugins: {
                legend: {
                    position: 'bottom',
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
                    },
                },
            },
            scales: {
                y: {
                    ticks: {
                        callback: (value) => formatCurrency(value),
                    },
                },
            },
        }

        return {
            filterMonth,
            filterYear,
            anosDisponiveis,
            NOMES_MESES,
            temTransacoesPeriodo,
            fluxoDeCaixa,
            orcadoVsRealizado,
            despesasPorCartao,
            despesasPorCategoriaChart,
            despesasPorCategoriaOptions,
            monthlyBarChartData,
            monthlyBarChartOptions,
            netBalanceLineChartData,
            netBalanceLineChartOptions,
            evolucaoPatrimonial,
            formatCurrency,
        }
    },

    template: `
        <div class="container py-4">
            <!-- Título e Seletor de Período -->
            <div class="row mb-4">
                <div class="col-12 d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <h2 class="mb-0"><i class="bi bi-bar-chart-line me-2"></i>Relatórios</h2>
                    <div class="d-flex align-items-center gap-2">
                        <select class="form-select form-select-sm" style="width: auto;" v-model.number="filterMonth" aria-label="Mês">
                            <option v-for="(nome, idx) in NOMES_MESES" :key="idx" :value="idx + 1">{{ nome }}</option>
                        </select>
                        <select class="form-select form-select-sm" style="width: auto;" v-model.number="filterYear" aria-label="Ano">
                            <option v-for="ano in anosDisponiveis" :key="ano" :value="ano">{{ ano }}</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- Relatório 1: Fluxo de Caixa -->
            <div class="card mb-4">
                <div class="card-header bg-primary bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-cash-stack me-2"></i>Fluxo de Caixa</h5>
                </div>
                <div class="card-body">
                    <template v-if="fluxoDeCaixa">
                        <!-- Receitas -->
                        <h6 class="text-success mb-2">Receitas</h6>
                        <div class="table-responsive mb-3">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th class="text-end">Valor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in fluxoDeCaixa.receitas" :key="item.nome">
                                        <td>{{ item.nome }}</td>
                                        <td class="text-end">{{ formatCurrency(item.total) }}</td>
                                    </tr>
                                </tbody>
                                <tfoot>
                                    <tr class="fw-bold">
                                        <td>Total Receitas</td>
                                        <td class="text-end text-success">{{ formatCurrency(fluxoDeCaixa.totalReceitas) }}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <!-- Despesas -->
                        <h6 class="text-danger mb-2">Despesas</h6>
                        <div class="table-responsive mb-3">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th class="text-end">Valor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in fluxoDeCaixa.despesas" :key="item.nome">
                                        <td>{{ item.nome }}</td>
                                        <td class="text-end">{{ formatCurrency(item.total) }}</td>
                                    </tr>
                                </tbody>
                                <tfoot>
                                    <tr class="fw-bold">
                                        <td>Total Despesas</td>
                                        <td class="text-end text-danger">{{ formatCurrency(fluxoDeCaixa.totalDespesas) }}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <!-- Saldo Líquido -->
                        <div class="d-flex justify-content-between align-items-center p-2 rounded" :class="fluxoDeCaixa.saldoLiquido >= 0 ? 'bg-success bg-opacity-10' : 'bg-danger bg-opacity-10'">
                            <strong>Saldo Líquido</strong>
                            <strong :class="fluxoDeCaixa.saldoLiquido >= 0 ? 'text-success' : 'text-danger'">{{ formatCurrency(fluxoDeCaixa.saldoLiquido) }}</strong>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há transações para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Gráfico de Pizza: Despesas por Categoria (Req 7.5) -->
            <div class="card mb-4">
                <div class="card-header bg-danger bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-pie-chart me-2"></i>Despesas por Categoria</h5>
                </div>
                <div class="card-body">
                    <template v-if="despesasPorCategoriaChart">
                        <div style="position: relative; height: 350px;">
                            <chart-wrapper type="pie" :data="despesasPorCategoriaChart" :options="despesasPorCategoriaOptions"></chart-wrapper>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há despesas para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Gráfico de Barras: Receitas vs Despesas - últimos 12 meses (Req 7.6) -->
            <div class="card mb-4">
                <div class="card-header bg-primary bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-bar-chart me-2"></i>Receitas vs Despesas (últimos 12 meses)</h5>
                </div>
                <div class="card-body">
                    <template v-if="monthlyBarChartData">
                        <div style="position: relative; height: 350px;">
                            <chart-wrapper type="bar" :data="monthlyBarChartData" :options="monthlyBarChartOptions"></chart-wrapper>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há dados disponíveis para exibir o gráfico.
                    </div>
                </div>
            </div>

            <!-- Gráfico de Linha: Saldo Líquido Mensal - últimos 12 meses (Req 7.7) -->
            <div class="card mb-4">
                <div class="card-header bg-primary bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-graph-up me-2"></i>Saldo Líquido Mensal (últimos 12 meses)</h5>
                </div>
                <div class="card-body">
                    <template v-if="netBalanceLineChartData">
                        <div style="position: relative; height: 350px;">
                            <chart-wrapper type="line" :data="netBalanceLineChartData" :options="netBalanceLineChartOptions"></chart-wrapper>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há dados disponíveis para exibir o gráfico.
                    </div>
                </div>
            </div>

            <!-- Relatório 2: Orçado vs Realizado -->
            <div class="card mb-4">
                <div class="card-header bg-warning bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-clipboard-data me-2"></i>Orçado vs Realizado</h5>
                </div>
                <div class="card-body">
                    <template v-if="orcadoVsRealizado && orcadoVsRealizado.length > 0">
                        <div class="table-responsive">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th>Tipo</th>
                                        <th class="text-end">Planejado</th>
                                        <th class="text-end">Realizado</th>
                                        <th class="text-end">Diferença</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in orcadoVsRealizado" :key="item.id" :class="item.classeDestaque">
                                        <td>{{ item.nomeCategoria }}</td>
                                        <td><span class="badge" :class="item.tipo === 'receita' ? 'bg-success' : 'bg-danger'">{{ item.tipo === 'receita' ? 'Receita' : 'Despesa' }}</span></td>
                                        <td class="text-end">{{ formatCurrency(item.valorPlanejado) }}</td>
                                        <td class="text-end">{{ formatCurrency(item.realizado) }}</td>
                                        <td class="text-end fw-bold">{{ formatCurrency(item.diferenca) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há transações para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Relatório 3: Despesas por Cartão de Crédito -->
            <div class="card mb-4">
                <div class="card-header bg-info bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-credit-card me-2"></i>Despesas por Cartão de Crédito</h5>
                </div>
                <div class="card-body">
                    <template v-if="despesasPorCartao">
                        <div class="table-responsive">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Cartão</th>
                                        <th class="text-end">Total de Despesas</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in despesasPorCartao" :key="item.id">
                                        <td>{{ item.nome }}</td>
                                        <td class="text-end">{{ formatCurrency(item.total) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há transações para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Relatório 4: Evolução Patrimonial (janela fixa - 12 meses) -->
            <div class="card mb-4">
                <div class="card-header bg-success bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-graph-up me-2"></i>Evolução Patrimonial (últimos 12 meses)</h5>
                </div>
                <div class="card-body">
                    <div class="table-responsive">
                        <table class="table table-sm table-striped">
                            <thead>
                                <tr>
                                    <th>Mês/Ano</th>
                                    <th class="text-end">Saldo Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="item in evolucaoPatrimonial" :key="item.label">
                                    <td>{{ item.label }}</td>
                                    <td class="text-end" :class="item.totalBalance >= 0 ? 'text-success' : 'text-danger'">{{ formatCurrency(item.totalBalance) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `,
}

export default ReportsView
