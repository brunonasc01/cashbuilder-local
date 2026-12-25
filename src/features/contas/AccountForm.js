import { reactive, ref, computed, watch, onMounted } from '../../core/vue.js'
import { store, NotificationService, ValidationService, scheduleAutoSave } from '../../core/index.js'

/**
/**
 * AccountForm — modal Bootstrap 5 para criação e edição de Contas Bancárias.
 *
 * Modos de operação:
 *  - Criação: `editingAccount` é null. Gera novo UUID e define criadoEm/atualizadoEm.
 *  - Edição: `editingAccount` contém a conta original. Preserva id e criadoEm;
 *    atualiza apenas os campos editáveis e atualizadoEm.
 *
 * Props:
 *   editingAccount {Object|null} — conta sendo editada ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingAccount).
 *
 * Req 2.1: campos, limites de tamanho e range de saldo inicial.
 * Req 2.2: salvar conta e exibir na lista ao submeter com campos válidos.
 * Req 2.3: exibir mensagem de validação e impedir salvamento.
 * Req 2.5: editar conta e atualizar saldos.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 */
const AccountForm = {
    props: {
        /** Conta sendo editada, ou null para criar nova */
        editingAccount: {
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
            tipo: '',
            instituicao: '',
            saldoInicial: null,
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateAccount */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            props.editingAccount ? 'Editar Conta' : 'Nova Conta'
        )

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingAccount !== null)

        /**
         * Preenche o formulário com os dados da conta sendo editada,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingAccount) {
                form.nome = props.editingAccount.nome ?? ''
                form.tipo = props.editingAccount.tipo ?? ''
                form.instituicao = props.editingAccount.instituicao ?? ''
                form.saldoInicial = props.editingAccount.saldoInicial ?? null
            } else {
                form.nome = ''
                form.tipo = ''
                form.instituicao = ''
                form.saldoInicial = null
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo AccountsView via ref de componente (accountForm.value.open()).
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
         * Valida e persiste a conta no store.
         * - Criação: gera UUID, define criadoEm e atualizadoEm.
         * - Edição: preserva id e criadoEm, atualiza atualizadoEm.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 2.2: salvar conta válida e exibir na lista.
         * Req 2.3: exibir erros inline e bloquear salvamento.
         * Req 9.4: UUID gerado na criação e preservado na edição.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            // Monta o payload de validação (trimming do nome e instituição)
            const payload = {
                nome: form.nome?.trim() ?? '',
                tipo: form.tipo,
                instituicao: form.instituicao?.trim() || null,
                saldoInicial: form.saldoInicial,
            }

            // Valida via ValidationService antes de persistir (Req 2.3)
            const validation = ValidationService.validateAccount(payload)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id e criadoEm (Req 9.4)
                    const index = store.data.accounts.findIndex(
                        a => a.id === props.editingAccount.id
                    )
                    if (index !== -1) {
                        store.data.accounts[index] = {
                            id: props.editingAccount.id,
                            criadoEm: props.editingAccount.criadoEm,
                            nome: payload.nome,
                            tipo: payload.tipo,
                            instituicao: payload.instituicao,
                            saldoInicial: payload.saldoInicial,
                            atualizadoEm: now,
                        }
                    }
                    NotificationService.success(`Conta "${payload.nome}" atualizada com sucesso.`)
                } else {
                    // Modo criação: gera UUID (Req 9.4)
                    const newAccount = {
                        id: crypto.randomUUID(),
                        nome: payload.nome,
                        tipo: payload.tipo,
                        instituicao: payload.instituicao,
                        saldoInicial: payload.saldoInicial,
                        criadoEm: now,
                        atualizadoEm: now,
                    }
                    store.data.accounts.push(newAccount)
                    NotificationService.success(`Conta "${payload.nome}" criada com sucesso.`)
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
                // Limpa o estado ao fechar pelo backdrop ou teclado (Esc com backdrop:static é ignorado)
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        // Quando editingAccount muda de fora (ex.: usuário clica em "editar" outra conta),
        // atualiza o formulário sem precisar reabrir o modal
        watch(
            () => props.editingAccount,
            () => {
                if (props.editingAccount !== undefined) {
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
            :aria-labelledby="isEditing ? 'accountFormTitleEdit' : 'accountFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'accountFormTitleEdit' : 'accountFormTitleNew'"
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
                            id="account-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Nome da conta -->
                            <div class="mb-3">
                                <label for="accountNome" class="form-label">
                                    Nome da conta
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="accountNome"
                                    v-model="form.nome"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.nome }"
                                    maxlength="100"
                                    placeholder="Ex.: Conta Corrente Nubank"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.nome ? 'accountNomeError' : undefined"
                                    :aria-invalid="errors.nome ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.nome"
                                    id="accountNomeError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.nome }}
                                </div>
                            </div>

                            <!-- Tipo da conta -->
                            <div class="mb-3">
                                <label for="accountTipo" class="form-label">
                                    Tipo
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="accountTipo"
                                    v-model="form.tipo"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.tipo }"
                                    required
                                    aria-required="true"
                                    :aria-describedby="errors.tipo ? 'accountTipoError' : undefined"
                                    :aria-invalid="errors.tipo ? 'true' : undefined"
                                >
                                    <option value="" disabled>Selecione o tipo</option>
                                    <option value="corrente">Conta Corrente</option>
                                    <option value="poupanca">Poupança</option>
                                    <option value="investimento">Investimento</option>
                                    <option value="outro">Outro</option>
                                </select>
                                <div
                                    v-if="errors.tipo"
                                    id="accountTipoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.tipo }}
                                </div>
                            </div>

                            <!-- Instituição financeira (opcional) -->
                            <div class="mb-3">
                                <label for="accountInstituicao" class="form-label">
                                    Instituição financeira
                                    <span class="text-muted small ms-1">(opcional)</span>
                                </label>
                                <input
                                    id="accountInstituicao"
                                    v-model="form.instituicao"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.instituicao }"
                                    maxlength="100"
                                    placeholder="Ex.: Nubank, Itaú, Bradesco"
                                    autocomplete="off"
                                    :aria-describedby="errors.instituicao ? 'accountInstituicaoError' : undefined"
                                    :aria-invalid="errors.instituicao ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.instituicao"
                                    id="accountInstituicaoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.instituicao }}
                                </div>
                            </div>

                            <!-- Saldo inicial -->
                            <currency-input
                                id="accountSaldoInicial"
                                v-model="form.saldoInicial"
                                label="Saldo inicial"
                                :min="-9999999.99"
                                :max="9999999.99"
                                :required="true"
                            />
                            <div
                                v-if="errors.saldoInicial"
                                class="text-danger small mt-n2 mb-3"
                                role="alert"
                            >
                                {{ errors.saldoInicial }}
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
                            form="account-form"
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
                            {{ isEditing ? 'Salvar alterações' : 'Criar conta' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

export default AccountForm
