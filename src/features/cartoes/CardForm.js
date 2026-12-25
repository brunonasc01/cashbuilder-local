import { reactive, ref, computed, watch, onMounted } from '../../core/vue.js'
import { store, NotificationService, ValidationService, scheduleAutoSave } from '../../core/index.js'

/**
 * CardForm — modal Bootstrap 5 para criação e edição de Cartões de Crédito.
 *
 * Modos de operação:
 *  - Criação: `editingCard` é null. Gera novo UUID e define criadoEm/atualizadoEm.
 *  - Edição: `editingCard` contém o cartão original. Preserva id e criadoEm;
 *    atualiza apenas os campos editáveis e atualizadoEm.
 *
 * Props:
 *   editingCard {Object|null} — cartão sendo editado ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingCard).
 *
 * Req 3.1: campos, limites de tamanho, range de limite e dia de fechamento 1–31.
 * Req 3.2: salvar cartão e exibir na lista ao submeter com campos válidos.
 * Req 3.3: exibir cartão na lista imediatamente após salvar.
 * Req 3.4: exibir mensagem de validação e impedir salvamento.
 * Req 3.7: editar cartão e recalcular totais de fatura.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 */
const CardForm = {
    props: {
        /** Cartão sendo editado, ou null para criar novo */
        editingCard: {
            type: Object,
            default: null,
        },
    },

    emits: ['close'],

    setup(props, { emit }) {
        /** Referência ao elemento DOM do modal Bootstrap */
        const modalEl = ref(null)
        /** Instância Bootstrap.Modal */
        let bsModal = null

        // ---- Estado do formulário ----
        const form = reactive({
            nome: '',
            bandeira: '',
            limite: null,
            diaFechamento: '',
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateCard */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            props.editingCard ? 'Editar Cartão' : 'Novo Cartão'
        )

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingCard !== null)

        /**
         * Preenche o formulário com os dados do cartão sendo editado,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingCard) {
                form.nome = props.editingCard.nome ?? ''
                form.bandeira = props.editingCard.bandeira ?? ''
                form.limite = props.editingCard.limite ?? null
                form.diaFechamento = props.editingCard.diaFechamento ?? ''
            } else {
                form.nome = ''
                form.bandeira = ''
                form.limite = null
                form.diaFechamento = ''
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo CardsView via ref de componente (cardFormRef.value.open()).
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
         * Valida e persiste o cartão no store.
         * - Criação: gera UUID, define criadoEm e atualizadoEm.
         * - Edição: preserva id e criadoEm, atualiza atualizadoEm.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 3.2: salvar cartão válido no Arquivo de Dados.
         * Req 3.3: exibir cartão na lista imediatamente.
         * Req 3.4: exibir erros inline e bloquear salvamento.
         * Req 9.4: UUID gerado na criação e preservado na edição.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            // Parseia diaFechamento como inteiro
            const diaFechamentoRaw = form.diaFechamento
            const diaFechamento = diaFechamentoRaw !== '' && diaFechamentoRaw !== null
                ? parseInt(diaFechamentoRaw, 10)
                : ''

            // Monta o payload de validação
            const payload = {
                nome: form.nome?.trim() ?? '',
                bandeira: form.bandeira?.trim() || null,
                limite: form.limite,
                diaFechamento: Number.isNaN(diaFechamento) ? '' : diaFechamento,
            }

            // Valida via ValidationService antes de persistir (Req 3.4)
            const validation = ValidationService.validateCard(payload)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id e criadoEm (Req 9.4)
                    const index = store.data.cards.findIndex(
                        c => c.id === props.editingCard.id
                    )
                    if (index !== -1) {
                        store.data.cards[index] = {
                            id: props.editingCard.id,
                            criadoEm: props.editingCard.criadoEm,
                            nome: payload.nome,
                            bandeira: payload.bandeira,
                            limite: payload.limite,
                            diaFechamento: payload.diaFechamento,
                            atualizadoEm: now,
                        }
                    }
                    NotificationService.success(`Cartão "${payload.nome}" atualizado com sucesso.`)
                } else {
                    // Modo criação: gera UUID (Req 9.4)
                    const newCard = {
                        id: crypto.randomUUID(),
                        nome: payload.nome,
                        bandeira: payload.bandeira,
                        limite: payload.limite,
                        diaFechamento: payload.diaFechamento,
                        criadoEm: now,
                        atualizadoEm: now,
                    }
                    store.data.cards.push(newCard)
                    NotificationService.success(`Cartão "${payload.nome}" criado com sucesso.`)
                }

                scheduleAutoSave()
                close()
            } finally {
                isSubmitting.value = false
            }
        }

        // Inicializa o modal Bootstrap 5 após o componente ser montado
        onMounted(() => {
            if (modalEl.value) {
                bsModal = new bootstrap.Modal(modalEl.value, { backdrop: 'static' })
                // Emite 'close' quando o modal é fechado pelo Bootstrap (ex.: botão X)
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        // Quando editingCard muda externamente (usuário clica em "editar" outro cartão),
        // atualiza o formulário sem precisar reabrir o modal
        watch(
            () => props.editingCard,
            () => {
                if (props.editingCard !== undefined) {
                    resetForm()
                }
            }
        )

        return {
            modalEl,
            form,
            errors,
            isSubmitting,
            modalTitle,
            isEditing,
            open,
            close,
            onSubmit,
        }
    },

    template: `
        <div
            ref="modalEl"
            class="modal fade"
            tabindex="-1"
            role="dialog"
            :aria-labelledby="isEditing ? 'cardFormTitleEdit' : 'cardFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'cardFormTitleEdit' : 'cardFormTitleNew'"
                        >
                            <i :class="isEditing ? 'bi bi-pencil-square' : 'bi bi-plus-circle'" aria-hidden="true"></i>
                            {{ modalTitle }}
                        </h5>
                        <button
                            type="button"
                            class="btn-close"
                            aria-label="Fechar"
                            :disabled="isSubmitting"
                            @click="close"
                        ></button>
                    </div>

                    <!-- Corpo -->
                    <div class="modal-body">
                        <form
                            id="card-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Nome do cartão -->
                            <div class="mb-3">
                                <label for="cardNome" class="form-label">
                                    Nome do cartão
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="cardNome"
                                    v-model="form.nome"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.nome }"
                                    maxlength="100"
                                    placeholder="Ex.: Nubank Roxinho"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.nome ? 'cardNomeError' : undefined"
                                    :aria-invalid="errors.nome ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.nome"
                                    id="cardNomeError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.nome }}
                                </div>
                            </div>

                            <!-- Bandeira (opcional) -->
                            <div class="mb-3">
                                <label for="cardBandeira" class="form-label">
                                    Bandeira
                                    <span class="text-muted small ms-1">(opcional)</span>
                                </label>
                                <input
                                    id="cardBandeira"
                                    v-model="form.bandeira"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.bandeira }"
                                    maxlength="100"
                                    placeholder="Ex.: Visa, Mastercard, Elo"
                                    autocomplete="off"
                                    :aria-describedby="errors.bandeira ? 'cardBandeiraError' : undefined"
                                    :aria-invalid="errors.bandeira ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.bandeira"
                                    id="cardBandeiraError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.bandeira }}
                                </div>
                            </div>

                            <!-- Limite de crédito -->
                            <currency-input
                                id="cardLimite"
                                v-model="form.limite"
                                label="Limite de crédito"
                                :min="0.01"
                                :max="9999999.99"
                                :required="true"
                            />
                            <div
                                v-if="errors.limite"
                                class="text-danger small mt-n2 mb-3"
                                role="alert"
                            >
                                {{ errors.limite }}
                            </div>

                            <!-- Dia de fechamento da fatura -->
                            <div class="mb-3">
                                <label for="cardDiaFechamento" class="form-label">
                                    Dia de fechamento da fatura
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="cardDiaFechamento"
                                    v-model="form.diaFechamento"
                                    type="number"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.diaFechamento }"
                                    min="1"
                                    max="31"
                                    step="1"
                                    placeholder="Ex.: 10"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.diaFechamento ? 'cardDiaFechamentoError' : undefined"
                                    :aria-invalid="errors.diaFechamento ? 'true' : undefined"
                                />
                                <div class="form-text">
                                    Informe um dia entre 1 e 31.
                                </div>
                                <div
                                    v-if="errors.diaFechamento"
                                    id="cardDiaFechamentoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.diaFechamento }}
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
                            form="card-form"
                            class="btn btn-primary d-flex align-items-center gap-2"
                            :disabled="isSubmitting"
                            :aria-busy="isSubmitting"
                        >
                            <span
                                v-if="isSubmitting"
                                class="spinner-border spinner-border-sm"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            <i v-else :class="isEditing ? 'bi bi-check-lg' : 'bi bi-plus-lg'" aria-hidden="true"></i>
                            {{ isEditing ? 'Salvar alterações' : 'Criar cartão' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

export default CardForm
