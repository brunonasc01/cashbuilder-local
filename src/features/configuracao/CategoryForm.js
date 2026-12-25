import { reactive, ref, computed, watch, onMounted } from '../../core/vue.js'
import { store, NotificationService, ValidationService, scheduleAutoSave } from '../../core/index.js'

/**
 * CategoryForm — modal Bootstrap 5 para criação e edição de Categorias personalizadas.
 *
 * Modos de operação:
 *  - Criação: `editingCategory` é null. Gera novo UUID e define criadoEm.
 *  - Edição: `editingCategory` contém a categoria original. Preserva id, tipo e criadoEm;
 *    permite editar apenas o nome.
 *
 * Props:
 *   editingCategory {Object|null} — categoria sendo editada ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingCategory).
 *
 * Req 4.2: nome obrigatório (max 50), tipo obrigatório.
 * Req 4.3: unicidade case-insensitive via ValidationService.validateCategory.
 * Req 4.4: editar nome, tipo é somente-leitura na edição.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 */
const CategoryForm = {
    props: {
        /** Categoria sendo editada, ou null para criar nova */
        editingCategory: {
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
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateCategory */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingCategory !== null)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            isEditing.value ? 'Editar Categoria' : 'Nova Categoria'
        )

        /**
         * Preenche o formulário com os dados da categoria sendo editada,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingCategory) {
                form.nome = props.editingCategory.nome ?? ''
                form.tipo = props.editingCategory.tipo ?? ''
            } else {
                form.nome = ''
                form.tipo = ''
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo SettingsView via ref de componente (categoryFormRef.value.open()).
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
         * Valida e persiste a categoria no store.
         * - Criação: gera UUID, define criadoEm.
         * - Edição: preserva id, tipo e criadoEm; atualiza apenas o nome.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 4.2: validar nome e tipo.
         * Req 4.3: unicidade case-insensitive via ValidationService.validateCategory.
         * Req 9.4: UUID gerado na criação e preservado na edição.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            Object.keys(errors).forEach(k => delete errors[k])

            const payload = {
                nome: form.nome?.trim() ?? '',
                tipo: form.tipo,
            }

            const editingId = isEditing.value ? props.editingCategory.id : null
            const validation = ValidationService.validateCategory(payload, editingId)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id, tipo e criadoEm (Req 4.4, 9.4)
                    const index = store.data.categories.findIndex(
                        c => c.id === props.editingCategory.id
                    )
                    if (index !== -1) {
                        store.data.categories[index] = {
                            id: props.editingCategory.id,
                            tipo: props.editingCategory.tipo,
                            criadoEm: props.editingCategory.criadoEm,
                            nome: payload.nome,
                        }
                    }
                    NotificationService.success(`Categoria "${payload.nome}" atualizada com sucesso.`)
                } else {
                    // Modo criação: gera UUID (Req 9.4)
                    const newCategory = {
                        id: crypto.randomUUID(),
                        nome: payload.nome,
                        tipo: payload.tipo,
                        criadoEm: now,
                    }
                    store.data.categories.push(newCategory)
                    NotificationService.success(`Categoria "${payload.nome}" criada com sucesso.`)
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
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        // Quando editingCategory muda de fora, atualiza o formulário
        watch(
            () => props.editingCategory,
            () => {
                if (props.editingCategory !== undefined) {
                    resetForm()
                }
            }
        )

        return {
            modalEl,
            form,
            errors,
            isSubmitting,
            isEditing,
            modalTitle,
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
            :aria-labelledby="isEditing ? 'categoryFormTitleEdit' : 'categoryFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'categoryFormTitleEdit' : 'categoryFormTitleNew'"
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
                            id="category-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Nome da categoria -->
                            <div class="mb-3">
                                <label for="categoryNome" class="form-label">
                                    Nome
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="categoryNome"
                                    v-model="form.nome"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.nome }"
                                    maxlength="50"
                                    placeholder="Ex.: Pets, Academia, Streaming"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.nome ? 'categoryNomeError' : undefined"
                                    :aria-invalid="errors.nome ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.nome"
                                    id="categoryNomeError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.nome }}
                                </div>
                            </div>

                            <!-- Tipo da categoria -->
                            <div class="mb-3">
                                <label for="categoryTipo" class="form-label">
                                    Tipo
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="categoryTipo"
                                    v-model="form.tipo"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.tipo }"
                                    required
                                    :disabled="isEditing"
                                    aria-required="true"
                                    :aria-describedby="errors.tipo ? 'categoryTipoError' : (isEditing ? 'categoryTipoHint' : undefined)"
                                    :aria-invalid="errors.tipo ? 'true' : undefined"
                                >
                                    <option value="" disabled>Selecione o tipo</option>
                                    <option value="receita">Receita</option>
                                    <option value="despesa">Despesa</option>
                                </select>
                                <div
                                    v-if="isEditing"
                                    id="categoryTipoHint"
                                    class="form-text text-muted"
                                >
                                    O tipo não pode ser alterado após a criação.
                                </div>
                                <div
                                    v-if="errors.tipo"
                                    id="categoryTipoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.tipo }}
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
                            form="category-form"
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
                            {{ isEditing ? 'Salvar alterações' : 'Criar categoria' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

export default CategoryForm
