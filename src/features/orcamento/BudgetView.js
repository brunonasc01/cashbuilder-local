import { ref, computed } from '../../core/vue.js'
import { store, NotificationService, ValidationService, CalculationService, formatCurrency, CATEGORIAS_PADRAO, scheduleAutoSave } from '../../core/index.js'

const BudgetView = {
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

        /**
         * Orçamentos filtrados pelo período selecionado com dados
         * calculados: categoria nome, valor realizado, diferença e flag de alerta.
         *
         * Req 6.3: valor planejado, valor realizado e diferença por categoria.
         * Req 6.7: destaque visual para despesas onde realizado > planejado.
         */
        const orcamentosPeriodo = computed(() => {
            const budgets = store.data.budgets.filter(
                b => b.mes === filterMonth.value && b.ano === filterYear.value
            )

            return budgets.map(budget => {
                const categoria = todasCategorias.value.find(c => c.id === budget.categoriaId)
                const nomeCategoria = categoria ? categoria.nome : '—'
                const realizado = CalculationService.getBudgetRealized(
                    budget.categoriaId,
                    filterMonth.value,
                    filterYear.value,
                    store.data.transactions
                )
                const diferenca = budget.valorPlanejado - realizado
                // Req 6.7: destaque em vermelho para despesas onde realizado > planejado
                const excedido = budget.tipo === 'despesa' && realizado > budget.valorPlanejado

                return {
                    ...budget,
                    nomeCategoria,
                    realizado,
                    diferenca,
                    excedido,
                }
            })
        })

        /**
         * Resumo do orçamento do período.
         * Req 6.6: total planejado/realizado de receitas e despesas,
         * saldo líquido planejado e realizado.
         */
        const resumo = computed(() => {
            const items = orcamentosPeriodo.value

            const receitasPlanejado = items
                .filter(i => i.tipo === 'receita')
                .reduce((sum, i) => sum + i.valorPlanejado, 0)

            const receitasRealizado = items
                .filter(i => i.tipo === 'receita')
                .reduce((sum, i) => sum + i.realizado, 0)

            const despesasPlanejado = items
                .filter(i => i.tipo === 'despesa')
                .reduce((sum, i) => sum + i.valorPlanejado, 0)

            const despesasRealizado = items
                .filter(i => i.tipo === 'despesa')
                .reduce((sum, i) => sum + i.realizado, 0)

            return {
                receitasPlanejado,
                receitasRealizado,
                despesasPlanejado,
                despesasRealizado,
                saldoLiquidoPlanejado: receitasPlanejado - despesasPlanejado,
                saldoLiquidoRealizado: receitasRealizado - despesasRealizado,
            }
        })

        // -------------------------------------------------------
        // BudgetForm — estado do modal
        // -------------------------------------------------------

        /** Referência ao componente BudgetForm para chamar open() */
        const budgetFormRef = ref(null)

        /** Orçamento sendo editado; null quando o modal está em modo criação */
        const editingBudget = ref(null)

        // -------------------------------------------------------
        // Ações
        // -------------------------------------------------------

        /**
         * Abre o BudgetForm em modo criação.
         * Req 6.1: formulário de novo orçamento.
         */
        function onNewBudget() {
            editingBudget.value = null
            budgetFormRef.value?.open()
        }

        /**
         * Abre o BudgetForm em modo edição com o orçamento selecionado.
         * Req 6.4: editar valor planejado do orçamento.
         */
        function onEditBudget(budget) {
            editingBudget.value = budget
            budgetFormRef.value?.open()
        }

        /**
         * Callback quando o BudgetForm é fechado.
         * Limpa o estado de edição.
         */
        function onFormClose() {
            editingBudget.value = null
        }

        /**
         * Exclui um orçamento com confirmação.
         * Req 6.5: confirmação antes de excluir, remove apenas o planejamento sem afetar transações.
         */
        async function onDeleteBudget(budget) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir o orçamento de "${budget.nomeCategoria}"? ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Orçamento'
            )
            if (!confirmed) return

            store.data.budgets = store.data.budgets.filter(b => b.id !== budget.id)
            scheduleAutoSave()
            NotificationService.success(`Orçamento de "${budget.nomeCategoria}" excluído com sucesso.`)
        }

        return {
            // Filtros
            filterMonth,
            filterYear,
            anosDisponiveis,
            NOMES_MESES,
            // Dados
            orcamentosPeriodo,
            resumo,
            // BudgetForm
            budgetFormRef,
            editingBudget,
            onFormClose,
            // Ações
            onNewBudget,
            onEditBudget,
            onDeleteBudget,
            // Utilitários
            formatCurrency,
        }
    },

    template: `
        <div class="container py-4">

            <!-- ================================================
                 Cabeçalho
                 ================================================ -->
            <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                <div>
                    <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                        <i class="bi bi-piggy-bank text-primary" aria-hidden="true"></i>
                        Orçamento
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ orcamentosPeriodo.length }}
                        {{ orcamentosPeriodo.length === 1 ? 'item de orçamento' : 'itens de orçamento' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewBudget"
                    aria-label="Adicionar novo orçamento"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Novo Orçamento
                </button>
            </div>

            <!-- ================================================
                 Seletor de período
                 ================================================ -->
            <section
                class="card border-0 shadow-sm mb-4"
                aria-label="Seletor de período do orçamento"
            >
                <div class="card-body">
                    <h6 class="card-title mb-3 d-flex align-items-center gap-2 fw-semibold">
                        <i class="bi bi-calendar3 text-primary" aria-hidden="true"></i>
                        Período
                    </h6>
                    <div class="row g-3">
                        <!-- Mês -->
                        <div class="col-6 col-sm-4 col-md-3">
                            <label for="budgetFiltroMes" class="form-label form-label-sm">Mês</label>
                            <select
                                id="budgetFiltroMes"
                                v-model.number="filterMonth"
                                class="form-select form-select-sm"
                                aria-label="Selecionar mês do orçamento"
                            >
                                <option
                                    v-for="(nome, idx) in NOMES_MESES"
                                    :key="idx + 1"
                                    :value="idx + 1"
                                >
                                    {{ nome }}
                                </option>
                            </select>
                        </div>

                        <!-- Ano -->
                        <div class="col-6 col-sm-4 col-md-3">
                            <label for="budgetFiltroAno" class="form-label form-label-sm">Ano</label>
                            <select
                                id="budgetFiltroAno"
                                v-model.number="filterYear"
                                class="form-select form-select-sm"
                                aria-label="Selecionar ano do orçamento"
                            >
                                <option
                                    v-for="ano in anosDisponiveis"
                                    :key="ano"
                                    :value="ano"
                                >
                                    {{ ano }}
                                </option>
                            </select>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ================================================
                 Resumo do orçamento — Req 6.6
                 ================================================ -->
            <section
                class="row g-3 mb-4"
                aria-label="Resumo do orçamento do período"
            >
                <!-- Total Receitas Planejado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Receitas Planejadas</p>
                            <p class="fw-bold text-success mb-0">
                                {{ formatCurrency(resumo.receitasPlanejado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Total Receitas Realizado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Receitas Realizadas</p>
                            <p class="fw-bold text-success mb-0">
                                {{ formatCurrency(resumo.receitasRealizado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Total Despesas Planejado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Despesas Planejadas</p>
                            <p class="fw-bold text-danger mb-0">
                                {{ formatCurrency(resumo.despesasPlanejado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Total Despesas Realizado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Despesas Realizadas</p>
                            <p class="fw-bold text-danger mb-0">
                                {{ formatCurrency(resumo.despesasRealizado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Saldo Líquido Planejado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Saldo Planejado</p>
                            <p
                                class="fw-bold mb-0"
                                :class="resumo.saldoLiquidoPlanejado >= 0 ? 'text-primary' : 'text-danger'"
                            >
                                {{ formatCurrency(resumo.saldoLiquidoPlanejado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Saldo Líquido Realizado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Saldo Realizado</p>
                            <p
                                class="fw-bold mb-0"
                                :class="resumo.saldoLiquidoRealizado >= 0 ? 'text-primary' : 'text-danger'"
                            >
                                {{ formatCurrency(resumo.saldoLiquidoRealizado) }}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ================================================
                 Tabela de orçamento — Req 6.3, 6.7
                 ================================================ -->
            <section
                class="card border-0 shadow-sm"
                aria-label="Tabela de orçamento do período"
            >
                <div class="card-body">
                    <h6 class="card-title mb-3 d-flex align-items-center gap-2 fw-semibold">
                        <i class="bi bi-table text-primary" aria-hidden="true"></i>
                        Itens do Orçamento
                    </h6>

                    <!-- Tabela visível quando há itens -->
                    <div v-if="orcamentosPeriodo.length > 0" class="table-responsive">
                        <table class="table table-hover align-middle mb-0">
                            <thead class="table-light">
                                <tr>
                                    <th scope="col">Categoria</th>
                                    <th scope="col">Tipo</th>
                                    <th scope="col" class="text-end">Planejado</th>
                                    <th scope="col" class="text-end">Realizado</th>
                                    <th scope="col" class="text-end">Diferença</th>
                                    <th scope="col" class="text-center">Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="item in orcamentosPeriodo"
                                    :key="item.id"
                                    :class="{ 'table-danger': item.excedido }"
                                >
                                    <td>
                                        <span class="fw-medium">{{ item.nomeCategoria }}</span>
                                        <i
                                            v-if="item.excedido"
                                            class="bi bi-exclamation-triangle-fill text-danger ms-2"
                                            title="Orçamento excedido"
                                            aria-label="Orçamento excedido"
                                        ></i>
                                    </td>
                                    <td>
                                        <span
                                            class="badge"
                                            :class="item.tipo === 'receita' ? 'bg-success' : 'bg-danger'"
                                        >
                                            {{ item.tipo === 'receita' ? 'Receita' : 'Despesa' }}
                                        </span>
                                    </td>
                                    <td class="text-end">{{ formatCurrency(item.valorPlanejado) }}</td>
                                    <td class="text-end">
                                        <span :class="item.excedido ? 'text-danger fw-bold' : ''">
                                            {{ formatCurrency(item.realizado) }}
                                        </span>
                                    </td>
                                    <td class="text-end">
                                        <span
                                            :class="item.diferenca < 0 ? 'text-danger fw-bold' : 'text-success'"
                                        >
                                            {{ formatCurrency(item.diferenca) }}
                                        </span>
                                    </td>
                                    <td class="text-center">
                                        <div class="btn-group btn-group-sm">
                                            <button
                                                type="button"
                                                class="btn btn-outline-primary"
                                                @click="onEditBudget(item)"
                                                :aria-label="'Editar orçamento de ' + item.nomeCategoria"
                                                title="Editar"
                                            >
                                                <i class="bi bi-pencil" aria-hidden="true"></i>
                                            </button>
                                            <button
                                                type="button"
                                                class="btn btn-outline-danger"
                                                @click="onDeleteBudget(item)"
                                                :aria-label="'Excluir orçamento de ' + item.nomeCategoria"
                                                title="Excluir"
                                            >
                                                <i class="bi bi-trash" aria-hidden="true"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- Mensagem quando não há itens -->
                    <div v-else class="text-center py-5">
                        <i class="bi bi-piggy-bank text-muted" style="font-size: 3rem;" aria-hidden="true"></i>
                        <p class="text-muted mt-3 mb-1">Nenhum orçamento cadastrado para este período.</p>
                        <p class="text-muted small">
                            Clique em <strong>Novo Orçamento</strong> para começar a planejar.
                        </p>
                    </div>
                </div>
            </section>

            <!-- Modal de criação/edição de orçamento -->
            <budget-form
                ref="budgetFormRef"
                :editing-budget="editingBudget"
                :filter-month="filterMonth"
                :filter-year="filterYear"
                @close="onFormClose"
            />

        </div>
    `,
}

export default BudgetView
