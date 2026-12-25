import { ref, computed, watch, onMounted, onUnmounted } from '../../core/vue.js'
import { store, Router, NotificationService, CalculationService, formatCurrency, payCardInvoice } from '../../core/index.js'

/**
 * InvoicePaymentModal — modal Bootstrap 5 para pagamento de fatura de cartão de crédito.
 *
 * Exibe o total calculado da fatura do período corrente, permite selecionar a conta
 * bancária de débito e informar o valor pago. Exibe aviso quando o valor pago difere
 * do total da fatura calculado.
 *
 * Props:
 *   card {Object|null} — CartaoCredito selecionado para pagamento. Modal abre quando
 *                         este prop é não-nulo.
 *
 * Emits:
 *   close — solicitado ao cancelar ou após confirmar pagamento.
 *
 * Req 10.5: marcar transações pendentes como efetivadas + registrar despesa na conta de débito.
 * Req 10.6: exibir aviso quando valor pago difere do total da fatura.
 */
const InvoicePaymentModal = {
    props: {
        /** Cartão selecionado para pagamento; null = modal fechado */
        card: {
            type: Object,
            default: null,
        },
    },

    emits: ['close'],

    setup(props, { emit }) {
        /** Referência ao elemento DOM do modal Bootstrap */
        const modalEl = ref(null)
        /** Instância Bootstrap.Modal (criada em onMounted) */
        let bsModal = null

        /** ID da conta bancária de débito selecionada */
        const debitAccountId = ref('')

        /** Valor pago informado pelo usuário */
        const amountPaid = ref(0)

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** Lista de contas bancárias disponíveis para débito */
        const accounts = computed(() => store.data.accounts)

        /**
         * Período de faturamento corrente do cartão selecionado.
         * @returns {{ start: Date, end: Date } | null}
         */
        const invoicePeriod = computed(() => {
            if (!props.card) return null
            return CalculationService.getCardInvoicePeriod(props.card, new Date())
        })

        /**
         * Total calculado da fatura do período corrente.
         * @returns {number}
         */
        const invoiceTotal = computed(() => {
            if (!props.card || !invoicePeriod.value) return 0
            return CalculationService.getCardInvoiceTotal(
                props.card.id,
                invoicePeriod.value,
                store.data.transactions
            )
        })

        /**
         * Diferença entre o valor pago e o total da fatura.
         * Positivo: pagou a mais. Negativo: pagou a menos.
         * @returns {number}
         */
        const amountDiff = computed(() => amountPaid.value - invoiceTotal.value)

        /**
         * Indica se há divergência significativa (> R$ 0,01) entre valor pago e total da fatura.
         * Req 10.6: exibir aviso quando valor pago difere do total da fatura.
         * @returns {boolean}
         */
        const hasDivergence = computed(() => Math.abs(amountDiff.value) > 0.01)

        /**
         * Formata o período de faturamento para exibição: "DD/MM/AAAA – DD/MM/AAAA".
         * @returns {string}
         */
        const periodLabel = computed(() => {
            if (!invoicePeriod.value) return ''
            const pad = n => String(n).padStart(2, '0')
            const fmt = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
            return `${fmt(invoicePeriod.value.start)} – ${fmt(invoicePeriod.value.end)}`
        })

        /**
         * Reinicia o formulário com os valores padrão para o cartão atual.
         * Pré-seleciona a primeira conta bancária disponível.
         */
        function resetForm() {
            amountPaid.value = invoiceTotal.value
            debitAccountId.value = accounts.value.length > 0 ? accounts.value[0].id : ''
            isSubmitting.value = false
        }

        /**
         * Abre o modal e inicializa o formulário.
         * Chamado pelo watch em props.card.
         */
        function open() {
            resetForm()
            bsModal?.show()
        }

        /**
         * Fecha o modal e emite 'close' para o pai limpar o estado de edição.
         */
        function close() {
            bsModal?.hide()
            emit('close')
        }

        /**
         * Confirma o pagamento da fatura:
         * - Chama payCardInvoice para efetivar transações e registrar despesa.
         * - Fecha o modal após sucesso.
         *
         * Req 10.5: delega a lógica de negócio para payCardInvoice().
         */
        async function onConfirm() {
            if (isSubmitting.value) return
            if (!props.card || !invoicePeriod.value) return
            if (!debitAccountId.value) {
                NotificationService.error('Selecione uma conta bancária para débito.')
                return
            }
            if (!amountPaid.value || amountPaid.value <= 0) {
                NotificationService.error('Informe um valor de pagamento válido.')
                return
            }

            isSubmitting.value = true
            try {
                payCardInvoice(props.card.id, invoicePeriod.value, debitAccountId.value, amountPaid.value)
                close()
            } finally {
                isSubmitting.value = false
            }
        }

        // Inicializa o modal Bootstrap 5 após montagem
        onMounted(() => {
            if (modalEl.value) {
                bsModal = new bootstrap.Modal(modalEl.value, { backdrop: 'static' })
                // Emite 'close' quando o Bootstrap esconde o modal (ex.: tecla Esc)
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        onUnmounted(() => {
            if (bsModal) {
                bsModal.dispose()
                bsModal = null
            }
        })

        // Abre/fecha o modal reativamente quando props.card muda
        watch(
            () => props.card,
            (newCard) => {
                if (newCard) {
                    open()
                } else {
                    bsModal?.hide()
                }
            }
        )

        // Quando invoiceTotal muda (ex.: após atualização de transações), sincroniza amountPaid
        // somente se o usuário ainda não editou o valor (permanece igual ao total anterior)
        watch(invoiceTotal, (newTotal) => {
            amountPaid.value = newTotal
        })

        return {
            modalEl,
            accounts,
            debitAccountId,
            amountPaid,
            isSubmitting,
            invoiceTotal,
            amountDiff,
            hasDivergence,
            periodLabel,
            formatCurrency,
            close,
            onConfirm,
        }
    },

    template: `
        <div
            ref="modalEl"
            class="modal fade"
            tabindex="-1"
            role="dialog"
            aria-labelledby="invoicePaymentModalTitle"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header bg-primary text-white">
                        <h5
                            id="invoicePaymentModalTitle"
                            class="modal-title d-flex align-items-center gap-2"
                        >
                            <i class="bi bi-cash-coin" aria-hidden="true"></i>
                            Pagar Fatura
                            <span v-if="card" class="fw-normal opacity-75">— {{ card.nome }}</span>
                        </h5>
                        <button
                            type="button"
                            class="btn-close btn-close-white"
                            aria-label="Fechar"
                            :disabled="isSubmitting"
                            @click="close"
                        ></button>
                    </div>

                    <!-- Corpo -->
                    <div class="modal-body">

                        <!-- Resumo da fatura -->
                        <div class="card bg-light border-0 mb-4">
                            <div class="card-body py-3">
                                <div class="d-flex align-items-center justify-content-between mb-2">
                                    <span class="text-muted small d-flex align-items-center gap-1">
                                        <i class="bi bi-calendar-range" aria-hidden="true"></i>
                                        Período
                                    </span>
                                    <span class="small fw-semibold">{{ periodLabel }}</span>
                                </div>
                                <div class="d-flex align-items-center justify-content-between">
                                    <span class="text-muted small d-flex align-items-center gap-1">
                                        <i class="bi bi-receipt" aria-hidden="true"></i>
                                        Total da fatura
                                    </span>
                                    <span
                                        class="fw-bold fs-5 text-danger"
                                        :aria-label="'Total da fatura: ' + formatCurrency(invoiceTotal)"
                                    >
                                        {{ formatCurrency(invoiceTotal) }}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <form
                            id="invoice-payment-form"
                            novalidate
                            @submit.prevent="onConfirm"
                        >
                            <!-- Conta bancária de débito -->
                            <div class="mb-3">
                                <label for="invoiceDebitAccount" class="form-label">
                                    Conta bancária de débito
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="invoiceDebitAccount"
                                    v-model="debitAccountId"
                                    class="form-select"
                                    required
                                    aria-required="true"
                                >
                                    <option value="" disabled>Selecione uma conta</option>
                                    <option
                                        v-for="account in accounts"
                                        :key="account.id"
                                        :value="account.id"
                                    >
                                        {{ account.nome }}
                                        <template v-if="account.instituicao"> — {{ account.instituicao }}</template>
                                    </option>
                                </select>
                                <div
                                    v-if="accounts.length === 0"
                                    class="form-text text-warning"
                                >
                                    <i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
                                    Nenhuma conta bancária cadastrada.
                                    <a href="#accounts" @click.prevent="$emit('close'); $router && $router.push('accounts')">Cadastre uma conta</a> antes de pagar a fatura.
                                </div>
                            </div>

                            <!-- Valor pago -->
                            <currency-input
                                id="invoiceAmountPaid"
                                v-model="amountPaid"
                                label="Valor pago"
                                :min="0.01"
                                :max="9999999.99"
                                :required="true"
                            />

                            <!-- Aviso de divergência — Req 10.6 -->
                            <div
                                v-if="hasDivergence"
                                class="alert alert-warning d-flex align-items-start gap-2 mt-2"
                                role="alert"
                                aria-live="polite"
                            >
                                <i class="bi bi-exclamation-triangle-fill flex-shrink-0 mt-1" aria-hidden="true"></i>
                                <div>
                                    <strong>Atenção:</strong> o valor informado difere do total da fatura.
                                    <br />
                                    <span v-if="amountDiff > 0">
                                        Você está pagando
                                        <strong class="text-success">{{ formatCurrency(amountDiff) }} a mais</strong>
                                        que o total da fatura.
                                    </span>
                                    <span v-else>
                                        Você está pagando
                                        <strong class="text-danger">{{ formatCurrency(Math.abs(amountDiff)) }} a menos</strong>
                                        que o total da fatura.
                                    </span>
                                </div>
                            </div>

                        </form>
                    </div>

                    <!-- Rodapé -->
                    <div class="modal-footer">
                        <button
                            type="button"
                            class="btn btn-secondary"
                            :disabled="isSubmitting"
                            @click="close"
                        >
                            <i class="bi bi-x-lg me-1" aria-hidden="true"></i>
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            form="invoice-payment-form"
                            class="btn btn-primary d-flex align-items-center gap-2"
                            :disabled="isSubmitting || accounts.length === 0"
                            :aria-busy="isSubmitting"
                        >
                            <span
                                v-if="isSubmitting"
                                class="spinner-border spinner-border-sm"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            <i v-else class="bi bi-check-lg" aria-hidden="true"></i>
                            {{ hasDivergence ? 'Confirmar mesmo assim' : 'Confirmar pagamento' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

export default InvoicePaymentModal
