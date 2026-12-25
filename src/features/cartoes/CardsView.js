import { ref, computed } from '../../core/vue.js'
import { store, NotificationService, CalculationService, formatCurrency, scheduleAutoSave } from '../../core/index.js'
import CardForm from './CardForm.js'
import InvoicePaymentModal from './InvoicePaymentModal.js'

/**
 * CardsView — listagem de cartões de crédito com totais de fatura e limite disponível.
 *
 * Exibe para cada cartão:
 *  - Nome, bandeira (ou "—"), limite de crédito
 *  - Total da fatura do período corrente (pendentes + efetivadas)
 *  - Limite disponível (limite − total da fatura corrente)
 *  - Total de despesas pendentes do período corrente
 *  - Botão "Pagar Fatura" por cartão
 *
 * Integra CardForm (modal) para criação e edição — adicionado na tarefa 8.2.
 * Integra InvoicePaymentModal para pagamento de fatura — adicionado na tarefa 8.3.
 *
 * Req 3.9: listagem com nome, bandeira, limite, total da fatura e limite disponível.
 * Req 10.10: exibir total de despesas pendentes e botão "Pagar Fatura" por cartão.
 */
const CardsView = {
    components: { CardForm, InvoicePaymentModal },

    setup() {
        const cards = computed(() => store.data.cards)
        const transactions = computed(() => store.data.transactions)

        /** Ref para o componente CardForm — será conectado na tarefa 8.2 */
        const cardFormRef = ref(null)

        /** Cartão sendo editado; null quando o modal está em modo criação */
        const editingCard = ref(null)

        /** Cartão selecionado para pagamento de fatura; null = modal fechado */
        const payingCard = ref(null)

        /**
         * Retorna o período de faturamento corrente de um cartão.
         * @param {Object} card
         * @returns {{ start: Date, end: Date }}
         */
        function getCurrentPeriod(card) {
            return CalculationService.getCardInvoicePeriod(card, new Date())
        }

        /**
         * Retorna o total da fatura do período corrente (pendentes + efetivadas).
         * Req 3.9: total da fatura do período corrente.
         * @param {Object} card
         * @returns {number}
         */
        function getInvoiceTotal(card) {
            const period = getCurrentPeriod(card)
            return CalculationService.getCardInvoiceTotal(card.id, period, transactions.value)
        }

        /**
         * Retorna o limite disponível do cartão no período corrente.
         * Req 3.9: limite disponível = limite − total da fatura corrente.
         * @param {Object} card
         * @returns {number}
         */
        function getAvailableLimit(card) {
            return CalculationService.getCardAvailableLimit(card, transactions.value)
        }

        /**
         * Retorna o total de despesas PENDENTES do cartão no período corrente.
         * Req 10.10: exibir total de despesas pendentes por cartão.
         * @param {Object} card
         * @returns {number}
         */
        function getPendingTotal(card) {
            const period = getCurrentPeriod(card)
            return transactions.value
                .filter(t => {
                    if (t.origemTipo !== 'cartao' || t.origemId !== card.id) return false
                    if (t.tipo !== 'despesa' || t.status !== 'pendente') return false
                    const txDate = new Date(t.data)
                    const txDay = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate())
                    const startDay = new Date(period.start.getFullYear(), period.start.getMonth(), period.start.getDate())
                    const endDay = new Date(period.end.getFullYear(), period.end.getMonth(), period.end.getDate())
                    return txDay >= startDay && txDay <= endDay
                })
                .reduce((sum, t) => sum + t.valor, 0)
        }

        /**
         * Retorna a classe CSS para colorir o limite disponível:
         * verde quando positivo, vermelho quando negativo, cinza quando zero.
         * @param {number} value
         * @returns {string}
         */
        function limitColorClass(value) {
            if (value > 0) return 'text-success'
            if (value < 0) return 'text-danger'
            return 'text-secondary'
        }

        /**
         * Formata o período de faturamento para exibição: "DD/MM/AAAA – DD/MM/AAAA".
         * @param {{ start: Date, end: Date }} period
         * @returns {string}
         */
        function formatPeriodLabel(period) {
            function pad(n) { return String(n).padStart(2, '0') }
            function fmt(d) {
                return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
            }
            return `${fmt(period.start)} – ${fmt(period.end)}`
        }

        /**
         * Abre o CardForm em modo criação.
         * Req 3.1–3.3: criar novo cartão via formulário (implementado na tarefa 8.2).
         */
        function onNewCard() {
            editingCard.value = null
            cardFormRef.value?.open()
        }

        /**
         * Abre o CardForm em modo edição com o cartão selecionado.
         * Req 3.7: editar cartão e recalcular totais.
         * @param {Object} card — Cartão a ser editado.
         */
        function onEditCard(card) {
            editingCard.value = card
            cardFormRef.value?.open()
        }

        /**
         * Limpa o estado de edição quando o modal é fechado.
         */
        function onFormClose() {
            editingCard.value = null
        }

        /**
         * Abre o InvoicePaymentModal para o cartão selecionado.
         * Req 10.10: botão "Pagar Fatura" por cartão.
         * @param {Object} card
         */
        function onPayInvoice(card) {
            payingCard.value = card
        }

        /**
         * Fecha o InvoicePaymentModal e limpa o cartão selecionado.
         */
        function onPaymentClose() {
            payingCard.value = null
        }

        /**
         * Exibe confirmação e exclui o cartão com todas as transações associadas.
         * Req 3.8: confirmação antes de excluir + remoção em cascata.
         * Req 9.5: remoção em cascata + recálculo reativo de orçamentos.
         * @param {Object} card — Cartão a ser excluído.
         */
        async function onDeleteCard(card) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir o cartão "${card.nome}"? ` +
                `Todas as transações associadas a este cartão também serão removidas permanentemente. ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Cartão'
            )
            if (!confirmed) return

            // Remove todas as transações vinculadas ao cartão (remoção em cascata)
            store.data.transactions = store.data.transactions.filter(
                t => !(t.origemTipo === 'cartao' && t.origemId === card.id)
            )

            // Remove o cartão do store
            store.data.cards = store.data.cards.filter(c => c.id !== card.id)

            scheduleAutoSave()
            NotificationService.success(`Cartão "${card.nome}" e suas transações foram removidos com sucesso.`)
        }

        return {
            cards,
            cardFormRef,
            editingCard,
            payingCard,
            getCurrentPeriod,
            getInvoiceTotal,
            getAvailableLimit,
            getPendingTotal,
            limitColorClass,
            formatPeriodLabel,
            formatCurrency,
            onNewCard,
            onEditCard,
            onFormClose,
            onPayInvoice,
            onPaymentClose,
            onDeleteCard,
        }
    },

    template: `
        <div class="container py-4">

            <!-- Cabeçalho da página -->
            <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                <div>
                    <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                        <i class="bi bi-credit-card text-primary" aria-hidden="true"></i>
                        Cartões de Crédito
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ cards.length }} {{ cards.length === 1 ? 'cartão cadastrado' : 'cartões cadastrados' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewCard"
                    aria-label="Adicionar novo cartão de crédito"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Novo Cartão
                </button>
            </div>

            <!-- Estado vazio -->
            <div
                v-if="cards.length === 0"
                class="text-center py-5 bg-white rounded-3 border shadow-sm"
                role="status"
                aria-label="Nenhum cartão cadastrado"
            >
                <i class="bi bi-credit-card-2-front display-3 text-muted mb-3 d-block" aria-hidden="true"></i>
                <h5 class="fw-semibold text-dark mb-2">Nenhum cartão cadastrado</h5>
                <p class="text-muted mb-4 px-3">
                    Adicione seus cartões de crédito para acompanhar faturas e limites disponíveis.
                </p>
                <button
                    class="btn btn-primary d-inline-flex align-items-center gap-2"
                    @click="onNewCard"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Adicionar primeiro cartão
                </button>
            </div>

            <!-- Lista de cartões -->
            <div v-else class="row g-3" role="list" aria-label="Lista de cartões de crédito">
                <div
                    v-for="card in cards"
                    :key="card.id"
                    class="col-12 col-md-6 col-xl-4"
                    role="listitem"
                >
                    <article class="card h-100 shadow-sm border-0">
                        <div class="card-body d-flex flex-column gap-3">

                            <!-- Cabeçalho: nome + bandeira + ações -->
                            <div class="d-flex align-items-start justify-content-between gap-2">
                                <div class="flex-grow-1 min-width-0">
                                    <h5 class="card-title mb-1 fw-semibold text-truncate d-flex align-items-center gap-2" :title="card.nome">
                                        <i class="bi bi-credit-card text-primary flex-shrink-0" aria-hidden="true"></i>
                                        {{ card.nome }}
                                    </h5>
                                    <div class="d-flex align-items-center gap-2 flex-wrap">
                                        <!-- Bandeira -->
                                        <span class="badge bg-secondary rounded-pill">
                                            {{ card.bandeira || '—' }}
                                        </span>
                                        <!-- Fechamento -->
                                        <span class="text-muted small d-flex align-items-center gap-1">
                                            <i class="bi bi-calendar-event" aria-hidden="true"></i>
                                            Fecha dia {{ card.diaFechamento }}
                                        </span>
                                    </div>
                                </div>

                                <!-- Botões de ação -->
                                <div class="d-flex gap-1 flex-shrink-0">
                                    <button
                                        class="btn btn-sm btn-outline-secondary"
                                        :aria-label="'Editar cartão ' + card.nome"
                                        :title="'Editar ' + card.nome"
                                        @click="onEditCard(card)"
                                    >
                                        <i class="bi bi-pencil" aria-hidden="true"></i>
                                    </button>
                                    <button
                                        class="btn btn-sm btn-outline-danger"
                                        :aria-label="'Excluir cartão ' + card.nome"
                                        :title="'Excluir ' + card.nome"
                                        @click="onDeleteCard(card)"
                                    >
                                        <i class="bi bi-trash" aria-hidden="true"></i>
                                    </button>
                                </div>
                            </div>

                            <!-- Divisor -->
                            <hr class="my-0" />

                            <!-- Informações financeiras -->
                            <div class="d-flex flex-column gap-2">

                                <!-- Limite total -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-wallet2" aria-hidden="true"></i>
                                        <span>Limite</span>
                                    </div>
                                    <span
                                        class="fw-semibold"
                                        :aria-label="'Limite total: ' + formatCurrency(card.limite)"
                                    >
                                        {{ formatCurrency(card.limite) }}
                                    </span>
                                </div>

                                <!-- Período de faturamento corrente -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-calendar-range" aria-hidden="true"></i>
                                        <span>Período atual</span>
                                    </div>
                                    <span
                                        class="small text-muted"
                                        :aria-label="'Período de faturamento: ' + formatPeriodLabel(getCurrentPeriod(card))"
                                    >
                                        {{ formatPeriodLabel(getCurrentPeriod(card)) }}
                                    </span>
                                </div>

                                <!-- Total da fatura do período corrente -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-receipt" aria-hidden="true"></i>
                                        <span>Total da fatura</span>
                                    </div>
                                    <span
                                        class="fw-bold"
                                        :class="getInvoiceTotal(card) > 0 ? 'text-danger' : 'text-secondary'"
                                        :aria-label="'Total da fatura: ' + formatCurrency(getInvoiceTotal(card))"
                                    >
                                        {{ formatCurrency(getInvoiceTotal(card)) }}
                                    </span>
                                </div>

                                <!-- Despesas pendentes -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-hourglass-split text-warning" aria-hidden="true"></i>
                                        <span>Pendentes</span>
                                    </div>
                                    <span
                                        class="fw-semibold"
                                        :class="getPendingTotal(card) > 0 ? 'text-warning' : 'text-secondary'"
                                        :aria-label="'Total de despesas pendentes: ' + formatCurrency(getPendingTotal(card))"
                                    >
                                        {{ formatCurrency(getPendingTotal(card)) }}
                                    </span>
                                </div>

                                <!-- Limite disponível -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-check-circle-fill text-success" aria-hidden="true"></i>
                                        <span>Disponível</span>
                                    </div>
                                    <span
                                        class="fw-bold fs-6"
                                        :class="limitColorClass(getAvailableLimit(card))"
                                        :aria-label="'Limite disponível: ' + formatCurrency(getAvailableLimit(card))"
                                    >
                                        {{ formatCurrency(getAvailableLimit(card)) }}
                                    </span>
                                </div>

                            </div>

                            <!-- Divisor -->
                            <hr class="my-0" />

                            <!-- Botão Pagar Fatura -->
                            <!-- Req 10.10: botão de ação para registrar pagamento da fatura -->
                            <div class="d-grid">
                                <button
                                    class="btn btn-outline-primary d-flex align-items-center justify-content-center gap-2"
                                    :disabled="getInvoiceTotal(card) === 0"
                                    :aria-label="'Pagar fatura do cartão ' + card.nome"
                                    :title="getInvoiceTotal(card) === 0 ? 'Nenhuma despesa na fatura atual' : 'Registrar pagamento da fatura'"
                                    @click="onPayInvoice(card)"
                                >
                                    <i class="bi bi-cash-coin" aria-hidden="true"></i>
                                    Pagar Fatura
                                    <span
                                        v-if="getInvoiceTotal(card) > 0"
                                        class="badge bg-primary ms-1"
                                    >
                                        {{ formatCurrency(getInvoiceTotal(card)) }}
                                    </span>
                                </button>
                            </div>

                        </div>
                    </article>
                </div>
            </div>

            <!--
                InvoicePaymentModal — Req 10.5, 10.6
                Abre reativamente quando payingCard é não-nulo.
            -->
            <invoice-payment-modal
                :card="payingCard"
                @close="onPaymentClose"
            />

            <!-- CardForm modal — Req 3.1–3.4, 3.7, 9.4 -->
            <card-form
                ref="cardFormRef"
                :editing-card="editingCard"
                @close="onFormClose"
            />

        </div>
    `,
}

export default CardsView
