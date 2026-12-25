import { ref, computed, watch } from '../../core/vue.js'
import { store, NotificationService, CalculationService, formatCurrency, formatDate, CATEGORIAS_PADRAO, scheduleAutoSave, isPagamentoFatura } from '../../core/index.js'

/**
 * TransactionsView — listagem de transações com filtros e resumo financeiro.
 *
 * Funcionalidades:
 *  - Painel de filtros: período (mês/ano), tipo, categoria, origem e status.
 *  - Barra de resumo: total receitas, total despesas e saldo líquido do conjunto filtrado.
 *  - Lista ordenada por data decrescente com distinção visual entre pendente e efetivada.
 *
 * Req 5.8: filtros por período, tipo, categoria, origem e status.
 * Req 5.9: totais de receitas, despesas e saldo líquido (pendentes + efetivadas).
 * Req 5.10: distinção visual entre transações pendentes e efetivadas.
 */
const TransactionsView = {
    setup() {
        const now = new Date()

        // -------------------------------------------------------
        // Estado dos filtros (Req 5.8)
        // -------------------------------------------------------

        /** Mês selecionado (1–12); padrão: mês corrente */
        const filterMonth = ref(now.getMonth() + 1)

        /** Ano selecionado; padrão: ano corrente */
        const filterYear = ref(now.getFullYear())

        /** Tipo selecionado: '' = todos, 'receita' ou 'despesa' */
        const filterTipo = ref('')

        /** ID de categoria selecionado; '' = todas */
        const filterCategoria = ref('')

        /** Origem composta: '' = todas, ou 'conta:ID' / 'cartao:ID' */
        const filterOrigem = ref('')

        /** Status selecionado: '' = todos, 'pendente' ou 'efetivada' */
        const filterStatus = ref('')

        // -------------------------------------------------------
        // Dados computados do store
        // -------------------------------------------------------

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /**
         * Categorias filtradas pelo tipo selecionado.
         * Se tipo for '' exibe todas as categorias.
         */
        const categoriasFiltradas = computed(() => {
            if (!filterTipo.value) return todasCategorias.value
            return todasCategorias.value.filter(c => c.tipo === filterTipo.value)
        })

        /**
         * Lista de origens para o select: contas e cartões unificados.
         * Cada item: { key: 'conta:ID' | 'cartao:ID', label: string }
         */
        const origens = computed(() => {
            const contas = store.data.accounts.map(a => ({
                key: `conta:${a.id}`,
                label: a.nome,
                tipo: 'conta',
            }))
            const cartoes = store.data.cards.map(c => ({
                key: `cartao:${c.id}`,
                label: c.nome,
                tipo: 'cartao',
            }))
            return [...contas, ...cartoes]
        })

        /** Array de anos disponíveis no selector (5 anos atrás até 2 anos à frente) */
        const anosDisponiveis = computed(() => {
            const anos = []
            for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 2; y++) {
                anos.push(y)
            }
            return anos
        })

        // -------------------------------------------------------
        // Lógica de filtragem (Req 5.8)
        // -------------------------------------------------------

        /**
         * Transações filtradas e ordenadas por data decrescente (mais recente primeiro).
         * Aplica: período, tipo, categoria, origem e status.
         */
        const transacoesFiltradas = computed(() => {
            // 1. Filtrar pelo período (mês/ano) usando CalculationService
            let resultado = CalculationService.getTransactionsByPeriod(
                store.data.transactions,
                filterMonth.value,
                filterYear.value
            )

            // 2. Filtrar por tipo
            if (filterTipo.value) {
                resultado = resultado.filter(t => t.tipo === filterTipo.value)
            }

            // 3. Filtrar por categoria
            if (filterCategoria.value) {
                resultado = resultado.filter(t => t.categoriaId === filterCategoria.value)
            }

            // 4. Filtrar por origem
            if (filterOrigem.value) {
                const [origemTipo, origemId] = filterOrigem.value.split(':')
                resultado = resultado.filter(
                    t => t.origemTipo === origemTipo && t.origemId === origemId
                )
            }

            // 5. Filtrar por status
            if (filterStatus.value) {
                resultado = resultado.filter(t => t.status === filterStatus.value)
            }

            // 6. Ordenar por data decrescente (mais recente primeiro)
            return [...resultado].sort((a, b) => b.data.localeCompare(a.data))
        })

        // -------------------------------------------------------
        // Resumo financeiro (Req 5.9)
        // -------------------------------------------------------

        /**
         * Totais calculados sobre o conjunto filtrado (pendentes + efetivadas).
         * Req 5.9: inclui ambos os status.
         */
        const totais = computed(() => {
            const txs = transacoesFiltradas.value
            const totalReceitas = txs
                .filter(t => t.tipo === 'receita')
                .reduce((sum, t) => sum + t.valor, 0)
            // Pagamentos de fatura ficam fora: os gastos já constam nas transações do cartão (Req 10.5)
            const totalDespesas = txs
                .filter(t => t.tipo === 'despesa' && !isPagamentoFatura(t))
                .reduce((sum, t) => sum + t.valor, 0)
            return {
                receitas: totalReceitas,
                despesas: totalDespesas,
                saldo: totalReceitas - totalDespesas,
            }
        })

        // -------------------------------------------------------
        // Resolução de nomes (categorias e origens)
        // -------------------------------------------------------

        /**
         * Retorna o nome de uma categoria pelo seu ID.
         * Busca primeiro nas padrão, depois nas personalizadas.
         *
         * @param {string} categoriaId
         * @returns {string}
         */
        function getNomeCategoria(categoriaId) {
            const cat = todasCategorias.value.find(c => c.id === categoriaId)
            return cat ? cat.nome : '—'
        }

        /**
         * Retorna o nome da origem (conta ou cartão) de uma transação.
         *
         * @param {{ origemTipo: string, origemId: string }} transacao
         * @returns {string}
         */
        function getNomeOrigem(transacao) {
            if (transacao.origemTipo === 'conta') {
                const conta = store.data.accounts.find(a => a.id === transacao.origemId)
                return conta ? conta.nome : '—'
            }
            if (transacao.origemTipo === 'cartao') {
                const cartao = store.data.cards.find(c => c.id === transacao.origemId)
                return cartao ? cartao.nome : '—'
            }
            return '—'
        }

        // -------------------------------------------------------
        // Ações dos filtros
        // -------------------------------------------------------

        /**
         * Reseta todos os filtros para os valores padrão.
         * Mantém período no mês/ano corrente (padrão de Req 5.8).
         */
        function limparFiltros() {
            filterMonth.value = now.getMonth() + 1
            filterYear.value = now.getFullYear()
            filterTipo.value = ''
            filterCategoria.value = ''
            filterOrigem.value = ''
            filterStatus.value = ''
        }

        /**
         * Quando o tipo muda, limpa a categoria se ela não pertence ao novo tipo.
         * Evita filtros inconsistentes (ex.: categoria de receita com tipo despesa).
         */
        watch(filterTipo, (novoTipo) => {
            if (!filterCategoria.value) return
            const cat = todasCategorias.value.find(c => c.id === filterCategoria.value)
            if (cat && novoTipo && cat.tipo !== novoTipo) {
                filterCategoria.value = ''
            }
        })

        // -------------------------------------------------------
        // Helpers de apresentação
        // -------------------------------------------------------

        /** Nomes abreviados dos meses para o seletor */
        const NOMES_MESES = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
        ]

        // -------------------------------------------------------
        // Integração com TransactionForm
        // -------------------------------------------------------

        /** Referência ao componente TransactionForm para chamar open() */
        const transactionFormRef = ref(null)

        /** Transação sendo editada; null quando o modal está em modo criação */
        const editingTransaction = ref(null)

        /** Abre o TransactionForm em modo criação */
        function onNewTransaction() {
            editingTransaction.value = null
            transactionFormRef.value?.open()
        }

        /** Abre o TransactionForm em modo edição com a transação selecionada */
        function onEditTransaction(transaction) {
            editingTransaction.value = transaction
            transactionFormRef.value?.open()
        }

        /** Limpa o estado de edição quando o modal é fechado */
        function onFormClose() {
            editingTransaction.value = null
        }

        /**
         * Exibe confirmação e exclui a transação.
         * Req 5.7: confirmação antes de excluir + recálculo da conta/fatura afetados.
         *
         * @param {Object} transaction — Transação a ser excluída.
         */
        async function onDeleteTransaction(transaction) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir a transação "${transaction.descricao}"? ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Transação'
            )
            if (!confirmed) return

            store.data.transactions = store.data.transactions.filter(
                t => t.id !== transaction.id
            )

            scheduleAutoSave()
            NotificationService.success(`Transação "${transaction.descricao}" excluída com sucesso.`)
        }

        /**
         * Alterna o status de uma transação de conta bancária entre "pendente" e "efetivada".
         * Req 10.4: efetivar manualmente transação pendente de conta bancária.
         * Req 10.9: reverter de "efetivada" para "pendente" com recálculo do saldo.
         *
         * O recálculo do saldo da conta associada ocorre automaticamente via
         * CalculationService.getAccountBalance, que filtra por status.
         *
         * @param {Object} transaction — Transação a ser alternada.
         */
        function toggleTransactionStatus(transaction) {
            if (transaction.origemTipo !== 'conta') return

            const novoStatus = transaction.status === 'pendente' ? 'efetivada' : 'pendente'
            transaction.status = novoStatus
            transaction.atualizadoEm = new Date().toISOString()

            scheduleAutoSave()

            const mensagem = novoStatus === 'efetivada'
                ? `Transação "${transaction.descricao}" efetivada com sucesso.`
                : `Transação "${transaction.descricao}" revertida para pendente.`
            NotificationService.success(mensagem)
        }

        return {
            // filtros
            filterMonth,
            filterYear,
            filterTipo,
            filterCategoria,
            filterOrigem,
            filterStatus,
            // dados
            categoriasFiltradas,
            origens,
            anosDisponiveis,
            transacoesFiltradas,
            totais,
            NOMES_MESES,
            // helpers
            getNomeCategoria,
            getNomeOrigem,
            limparFiltros,
            formatCurrency,
            formatDate,
            // form
            transactionFormRef,
            editingTransaction,
            onNewTransaction,
            onEditTransaction,
            onDeleteTransaction,
            toggleTransactionStatus,
            onFormClose,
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
                        <i class="bi bi-arrow-left-right text-primary" aria-hidden="true"></i>
                        Transações
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ transacoesFiltradas.length }}
                        {{ transacoesFiltradas.length === 1 ? 'transação encontrada' : 'transações encontradas' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewTransaction"
                    aria-label="Adicionar nova transação"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Nova Transação
                </button>
            </div>

            <!-- ================================================
                 Painel de filtros (Req 5.8)
                 ================================================ -->
            <section
                class="card border-0 shadow-sm mb-4"
                aria-label="Filtros de transações"
            >
                <div class="card-body">
                    <div class="d-flex align-items-center justify-content-between mb-3">
                        <h6 class="card-title mb-0 d-flex align-items-center gap-2 fw-semibold">
                            <i class="bi bi-funnel text-primary" aria-hidden="true"></i>
                            Filtros
                        </h6>
                        <button
                            type="button"
                            class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
                            aria-label="Limpar todos os filtros"
                            @click="limparFiltros"
                        >
                            <i class="bi bi-x-circle" aria-hidden="true"></i>
                            Limpar filtros
                        </button>
                    </div>

                    <div class="row g-3">

                        <!-- Mês -->
                        <div class="col-6 col-sm-4 col-md-2">
                            <label for="filtroMes" class="form-label form-label-sm">Mês</label>
                            <select
                                id="filtroMes"
                                v-model.number="filterMonth"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por mês"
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
                        <div class="col-6 col-sm-4 col-md-2">
                            <label for="filtroAno" class="form-label form-label-sm">Ano</label>
                            <select
                                id="filtroAno"
                                v-model.number="filterYear"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por ano"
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

                        <!-- Tipo -->
                        <div class="col-12 col-sm-4 col-md-2">
                            <label for="filtroTipo" class="form-label form-label-sm">Tipo</label>
                            <select
                                id="filtroTipo"
                                v-model="filterTipo"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por tipo de transação"
                            >
                                <option value="">Todos</option>
                                <option value="receita">Receitas</option>
                                <option value="despesa">Despesas</option>
                            </select>
                        </div>

                        <!-- Categoria -->
                        <div class="col-12 col-sm-6 col-md-2">
                            <label for="filtroCategoria" class="form-label form-label-sm">Categoria</label>
                            <select
                                id="filtroCategoria"
                                v-model="filterCategoria"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por categoria"
                            >
                                <option value="">Todas</option>
                                <option
                                    v-for="cat in categoriasFiltradas"
                                    :key="cat.id"
                                    :value="cat.id"
                                >
                                    {{ cat.nome }}
                                </option>
                            </select>
                        </div>

                        <!-- Origem -->
                        <div class="col-12 col-sm-6 col-md-2">
                            <label for="filtroOrigem" class="form-label form-label-sm">Origem</label>
                            <select
                                id="filtroOrigem"
                                v-model="filterOrigem"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por origem (conta ou cartão)"
                            >
                                <option value="">Todas</option>
                                <optgroup v-if="origens.filter(o => o.tipo === 'conta').length" label="Contas Bancárias">
                                    <option
                                        v-for="o in origens.filter(o => o.tipo === 'conta')"
                                        :key="o.key"
                                        :value="o.key"
                                    >
                                        {{ o.label }}
                                    </option>
                                </optgroup>
                                <optgroup v-if="origens.filter(o => o.tipo === 'cartao').length" label="Cartões de Crédito">
                                    <option
                                        v-for="o in origens.filter(o => o.tipo === 'cartao')"
                                        :key="o.key"
                                        :value="o.key"
                                    >
                                        {{ o.label }}
                                    </option>
                                </optgroup>
                            </select>
                        </div>

                        <!-- Status -->
                        <div class="col-12 col-sm-6 col-md-2">
                            <label for="filtroStatus" class="form-label form-label-sm">Status</label>
                            <select
                                id="filtroStatus"
                                v-model="filterStatus"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por status da transação"
                            >
                                <option value="">Todos</option>
                                <option value="pendente">Pendente</option>
                                <option value="efetivada">Efetivada</option>
                            </select>
                        </div>

                    </div>
                </div>
            </section>

            <!-- ================================================
                 Barra de resumo — Req 5.9
                 Inclui pendentes + efetivadas do conjunto filtrado
                 ================================================ -->
            <section
                class="row g-3 mb-4"
                aria-label="Resumo financeiro do período filtrado"
            >
                <!-- Total Receitas -->
                <div class="col-12 col-md-4">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body d-flex align-items-center gap-3">
                            <div
                                class="rounded-circle bg-success bg-opacity-10 d-flex align-items-center justify-content-center flex-shrink-0"
                                style="width:48px;height:48px"
                                aria-hidden="true"
                            >
                                <i class="bi bi-arrow-up-circle-fill text-success fs-4"></i>
                            </div>
                            <div>
                                <p class="text-muted small mb-1">Total Receitas</p>
                                <p
                                    class="fw-bold fs-5 mb-0 text-success"
                                    :aria-label="'Total de receitas: ' + formatCurrency(totais.receitas)"
                                >
                                    {{ formatCurrency(totais.receitas) }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Total Despesas -->
                <div class="col-12 col-md-4">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body d-flex align-items-center gap-3">
                            <div
                                class="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center flex-shrink-0"
                                style="width:48px;height:48px"
                                aria-hidden="true"
                            >
                                <i class="bi bi-arrow-down-circle-fill text-danger fs-4"></i>
                            </div>
                            <div>
                                <p class="text-muted small mb-1">Total Despesas</p>
                                <p
                                    class="fw-bold fs-5 mb-0 text-danger"
                                    :aria-label="'Total de despesas: ' + formatCurrency(totais.despesas)"
                                >
                                    {{ formatCurrency(totais.despesas) }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Saldo Líquido -->
                <div class="col-12 col-md-4">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body d-flex align-items-center gap-3">
                            <div
                                class="rounded-circle bg-opacity-10 d-flex align-items-center justify-content-center flex-shrink-0"
                                :class="totais.saldo >= 0 ? 'bg-primary' : 'bg-danger'"
                                style="width:48px;height:48px"
                                aria-hidden="true"
                            >
                                <i
                                    class="fs-4"
                                    :class="totais.saldo >= 0 ? 'bi bi-wallet2 text-primary' : 'bi bi-wallet2 text-danger'"
                                ></i>
                            </div>
                            <div>
                                <p class="text-muted small mb-1">Saldo Líquido</p>
                                <p
                                    class="fw-bold fs-5 mb-0"
                                    :class="totais.saldo >= 0 ? 'text-primary' : 'text-danger'"
                                    :aria-label="'Saldo líquido: ' + formatCurrency(totais.saldo)"
                                >
                                    {{ formatCurrency(totais.saldo) }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ================================================
                 Lista de transações (Req 5.10)
                 ================================================ -->

            <!-- Estado vazio -->
            <div
                v-if="transacoesFiltradas.length === 0"
                class="text-center py-5 bg-white rounded-3 border shadow-sm"
                role="status"
                aria-label="Nenhuma transação encontrada"
            >
                <i class="bi bi-inbox display-3 text-muted mb-3 d-block" aria-hidden="true"></i>
                <h5 class="fw-semibold text-dark mb-2">Nenhuma transação encontrada</h5>
                <p class="text-muted mb-0 px-3">
                    Nenhuma transação corresponde aos filtros aplicados para o período selecionado.
                </p>
            </div>

            <!-- Tabela de transações -->
            <div
                v-else
                class="card border-0 shadow-sm"
                role="list"
                aria-label="Lista de transações"
            >
                <!-- Cabeçalho da tabela (visível em telas médias+) -->
                <div
                    class="d-none d-md-flex align-items-center px-3 py-2 border-bottom bg-light text-muted small fw-semibold rounded-top"
                    aria-hidden="true"
                >
                    <div style="width:90px" class="flex-shrink-0">Data</div>
                    <div class="flex-grow-1 px-2">Descrição</div>
                    <div style="width:130px" class="flex-shrink-0 px-2">Categoria</div>
                    <div style="width:140px" class="flex-shrink-0 px-2">Origem</div>
                    <div style="width:85px" class="flex-shrink-0 px-2 text-end">Valor</div>
                    <div style="width:100px" class="flex-shrink-0 text-center">Status</div>
                </div>

                <!-- Linhas de transação -->
                <article
                    v-for="tx in transacoesFiltradas"
                    :key="tx.id"
                    role="listitem"
                    class="d-flex flex-column flex-md-row align-items-md-center px-3 py-3 border-bottom gap-2"
                    :class="tx.status === 'pendente' ? 'opacity-75' : ''"
                    :aria-label="tx.descricao + ', ' + (tx.tipo === 'receita' ? 'receita' : 'despesa') + ', ' + formatCurrency(tx.valor) + ', ' + (tx.status === 'pendente' ? 'pendente' : 'efetivada')"
                >

                    <!-- Data -->
                    <div
                        class="flex-shrink-0 text-muted small"
                        style="width:90px"
                        :class="tx.status === 'pendente' ? 'fst-italic' : ''"
                    >
                        {{ formatDate(tx.data) }}
                    </div>

                    <!-- Descrição + tipo badge (mobile: linha principal) -->
                    <div class="flex-grow-1 px-md-2 min-width-0">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                            <span
                                class="text-truncate fw-semibold"
                                :class="tx.status === 'pendente' ? 'text-muted fst-italic' : 'text-dark'"
                                :title="tx.descricao"
                                style="max-width:100%"
                            >
                                {{ tx.descricao }}
                            </span>
                            <!-- Badge tipo: Receita / Despesa -->
                            <span
                                class="badge rounded-pill flex-shrink-0"
                                :class="tx.tipo === 'receita' ? 'bg-success' : 'bg-danger'"
                            >
                                {{ tx.tipo === 'receita' ? 'Receita' : 'Despesa' }}
                            </span>
                        </div>
                    </div>

                    <!-- Categoria -->
                    <div
                        class="flex-shrink-0 small text-muted d-flex align-items-center gap-1"
                        style="width:130px"
                    >
                        <i class="bi bi-tag" aria-hidden="true"></i>
                        <span class="text-truncate" :title="tx.pagamentoFatura ? 'Pagamento de fatura (não conta como despesa)' : getNomeCategoria(tx.categoriaId)">
                            {{ tx.pagamentoFatura ? 'Pagamento de fatura' : getNomeCategoria(tx.categoriaId) }}
                        </span>
                    </div>

                    <!-- Origem: conta ou cartão -->
                    <div
                        class="flex-shrink-0 small text-muted d-flex align-items-center gap-1"
                        style="width:140px"
                    >
                        <!-- Ícone diferenciado: banco para conta, cartão para cartão (Req 5.10) -->
                        <i
                            class="flex-shrink-0"
                            :class="tx.origemTipo === 'conta' ? 'bi bi-bank' : 'bi bi-credit-card'"
                            :aria-label="tx.origemTipo === 'conta' ? 'Conta bancária' : 'Cartão de crédito'"
                        ></i>
                        <span class="text-truncate" :title="getNomeOrigem(tx)">
                            {{ getNomeOrigem(tx) }}
                        </span>
                    </div>

                    <!-- Valor: verde para receita, vermelho para despesa -->
                    <div
                        class="flex-shrink-0 fw-semibold text-md-end"
                        style="width:85px"
                        :class="tx.tipo === 'receita' ? 'text-success' : 'text-danger'"
                        :aria-label="formatCurrency(tx.valor)"
                    >
                        {{ tx.tipo === 'receita' ? '+' : '−' }}{{ formatCurrency(tx.valor) }}
                    </div>

                    <!-- Status com ícone — Req 5.10: distinção visual pendente vs efetivada -->
                    <div
                        class="flex-shrink-0 text-center d-flex align-items-center justify-content-md-center gap-1"
                        style="width:100px"
                    >
                        <template v-if="tx.status === 'pendente'">
                            <!--
                                Pendente: ícone de relógio amarelo + texto em muted/itálico.
                                Req 5.10: indicador visual para transações pendentes.
                            -->
                            <i
                                class="bi bi-clock text-warning"
                                aria-hidden="true"
                                title="Pendente"
                            ></i>
                            <span class="small text-muted fst-italic">Pendente</span>
                        </template>
                        <template v-else>
                            <!--
                                Efetivada: ícone de check verde.
                                Req 5.10: indicador visual para transações efetivadas.
                            -->
                            <i
                                class="bi bi-check-circle-fill text-success"
                                aria-hidden="true"
                                title="Efetivada"
                            ></i>
                            <span class="small text-success">Efetivada</span>
                        </template>
                    </div>

                    <!-- Ações da linha -->
                    <div class="d-flex gap-1 flex-shrink-0 ms-md-2">
                        <!-- Botão de efetivação/reversão — apenas para transações de conta bancária (Req 10.4, 10.9) -->
                        <button
                            v-if="tx.origemTipo === 'conta'"
                            class="btn btn-sm"
                            :class="tx.status === 'pendente' ? 'btn-outline-success' : 'btn-outline-warning'"
                            :aria-label="tx.status === 'pendente' ? 'Efetivar transação ' + tx.descricao : 'Reverter transação ' + tx.descricao + ' para pendente'"
                            :title="tx.status === 'pendente' ? 'Marcar como efetivada' : 'Reverter para pendente'"
                            @click="toggleTransactionStatus(tx)"
                        >
                            <i
                                :class="tx.status === 'pendente' ? 'bi bi-check-circle' : 'bi bi-arrow-counterclockwise'"
                                aria-hidden="true"
                            ></i>
                        </button>
                        <button
                            class="btn btn-sm btn-outline-secondary"
                            :aria-label="'Editar transação ' + tx.descricao"
                            :title="'Editar ' + tx.descricao"
                            @click="onEditTransaction(tx)"
                        >
                            <i class="bi bi-pencil" aria-hidden="true"></i>
                        </button>
                        <button
                            class="btn btn-sm btn-outline-danger"
                            :aria-label="'Excluir transação ' + tx.descricao"
                            :title="'Excluir ' + tx.descricao"
                            @click="onDeleteTransaction(tx)"
                        >
                            <i class="bi bi-trash" aria-hidden="true"></i>
                        </button>
                    </div>

                </article>
            </div>

        </div>

        <!-- Modal de criação/edição de transação -->
        <transaction-form
            ref="transactionFormRef"
            :editing-transaction="editingTransaction"
            @close="onFormClose"
        />

    `,
}

export default TransactionsView
