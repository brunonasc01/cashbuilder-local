import { reactive, ref, computed, watch, onMounted } from '../../core/vue.js'
import { store, NotificationService, ValidationService, CATEGORIAS_PADRAO, scheduleAutoSave } from '../../core/index.js'

/**
 * BudgetForm — modal Bootstrap 5 para criação e edição de Orçamentos.
 *
 * Modos de operação:
 *  - Criação: `editingBudget` é null. Gera novo UUID e define criadoEm.
 *  - Edição: `editingBudget` contém o orçamento original. Preserva id e criadoEm;
 *    permite editar valorPlanejado (tipo e categoria são read-only na edição).
 *
 * Props:
 *   editingBudget {Object|null} — orçamento sendo editado ou null para criação.
 *   filterMonth {Number} — mês do período selecionado (1–12).
 *   filterYear {Number} — ano do período selecionado.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingBudget).
 *
 * Req 6.1: criar orçamento com categoria, tipo e valorPlanejado.
 * Req 6.2: unicidade (categoria + período) via ValidationService.validateBudget.
 * Req 6.4: editar orçamento para atualizar valor planejado.
 */
const BudgetForm = {
    props: {
        /** Orçamento sendo editado, ou null para criar novo */
        editingBudget: {
            type: Object,
            default: null,
        },
        /** Mês do período selecionado no BudgetView */
        filterMonth: {
            type: Number,
            required: true,
        },
        /** Ano do período selecionado no BudgetView */
        filterYear: {
            type: Number,
            required: true,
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
            tipo: '',
            categoriaId: '',
            valorPlanejado: '',
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateBudget */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingBudget !== null)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            isEditing.value ? 'Editar Orçamento' : 'Novo Orçamento'
        )

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /** Categorias filtradas pelo tipo selecionado */
        const categoriasFiltradas = computed(() => {
            if (!form.tipo) return []
            return todasCategorias.value
                .filter(c => c.tipo === form.tipo)
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        })

        /**
         * Preenche o formulário com os dados do orçamento sendo editado,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingBudget) {
                // Modo edição: preenche com dados existentes
                const cat = todasCategorias.value.find(c => c.id === props.editingBudget.categoriaId)
                form.tipo = cat ? cat.tipo : (props.editingBudget.tipo || '')
                form.categoriaId = props.editingBudget.categoriaId || ''
                form.valorPlanejado = props.editingBudget.valorPlanejado ?? ''
            } else {
                form.tipo = ''
                form.categoriaId = ''
                form.valorPlanejado = ''
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo BudgetView via ref de componente (budgetFormRef.value.open()).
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
         * Valida e persiste o orçamento no store.
         * - Criação: gera UUID, define criadoEm e atualizadoEm.
         * - Edição: preserva id e criadoEm; atualiza valorPlanejado e atualizadoEm.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 6.1: validar categoria, tipo e valorPlanejado.
         * Req 6.2: unicidade (categoriaId + mes + ano) via ValidationService.validateBudget.
         * Req 6.4: editar valor planejado do orçamento.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            Object.keys(errors).forEach(k => delete errors[k])

            const valorNum = parseFloat(form.valorPlanejado)

            const payload = {
                categoriaId: form.categoriaId,
                tipo: form.tipo,
                mes: props.filterMonth,
                ano: props.filterYear,
                valorPlanejado: isNaN(valorNum) ? '' : valorNum,
            }

            const editingId = isEditing.value ? props.editingBudget.id : null
            const validation = ValidationService.validateBudget(payload, editingId)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id, criadoEm, mes e ano originais (Req 6.4, 9.4)
                    const index = store.data.budgets.findIndex(
                        b => b.id === props.editingBudget.id
                    )
                    if (index !== -1) {
                        store.data.budgets[index] = {
                            id: props.editingBudget.id,
                            criadoEm: props.editingBudget.criadoEm,
                            mes: props.editingBudget.mes,
                            ano: props.editingBudget.ano,
                            categoriaId: payload.categoriaId,
                            tipo: payload.tipo,
                            valorPlanejado: payload.valorPlanejado,
                            atualizadoEm: now,
                        }
                    }
                    NotificationService.success('Orçamento atualizado com sucesso.')
                } else {
                    // Modo criação: gera UUID
                    const newBudget = {
                        id: crypto.randomUUID(),
                        categoriaId: payload.categoriaId,
                        tipo: payload.tipo,
                        mes: payload.mes,
                        ano: payload.ano,
                        valorPlanejado: payload.valorPlanejado,
                        criadoEm: now,
                        atualizadoEm: now,
                    }
                    store.data.budgets.push(newBudget)
                    NotificationService.success('Orçamento criado com sucesso.')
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

        // Quando editingBudget muda de fora, atualiza o formulário
        watch(
            () => props.editingBudget,
            () => {
                if (props.editingBudget !== undefined) {
                    resetForm()
                }
            }
        )

        // Quando tipo muda, limpar categoriaId se a categoria atual não pertence ao novo tipo
        watch(
            () => form.tipo,
            (newTipo) => {
                if (!isEditing.value && form.categoriaId) {
                    const cat = todasCategorias.value.find(c => c.id === form.categoriaId)
                    if (cat && cat.tipo !== newTipo) {
                        form.categoriaId = ''
                    }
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
            categoriasFiltradas,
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
            :aria-labelledby="isEditing ? 'budgetFormTitleEdit' : 'budgetFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'budgetFormTitleEdit' : 'budgetFormTitleNew'"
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
                            id="budget-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Tipo -->
                            <div class="mb-3">
                                <label for="budgetTipo" class="form-label">
                                    Tipo
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="budgetTipo"
                                    v-model="form.tipo"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.tipo }"
                                    required
                                    :disabled="isEditing"
                                    aria-required="true"
                                    :aria-describedby="errors.tipo ? 'budgetTipoError' : (isEditing ? 'budgetTipoHint' : undefined)"
                                    :aria-invalid="errors.tipo ? 'true' : undefined"
                                >
                                    <option value="" disabled>Selecione o tipo</option>
                                    <option value="receita">Receita</option>
                                    <option value="despesa">Despesa</option>
                                </select>
                                <div
                                    v-if="isEditing"
                                    id="budgetTipoHint"
                                    class="form-text text-muted"
                                >
                                    O tipo não pode ser alterado após a criação.
                                </div>
                                <div
                                    v-if="errors.tipo"
                                    id="budgetTipoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.tipo }}
                                </div>
                            </div>

                            <!-- Categoria (filtrada por tipo) -->
                            <div class="mb-3">
                                <label for="budgetCategoria" class="form-label">
                                    Categoria
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="budgetCategoria"
                                    v-model="form.categoriaId"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.categoriaId }"
                                    required
                                    :disabled="isEditing || !form.tipo"
                                    aria-required="true"
                                    :aria-describedby="errors.categoriaId ? 'budgetCategoriaError' : (isEditing ? 'budgetCategoriaHint' : undefined)"
                                    :aria-invalid="errors.categoriaId ? 'true' : undefined"
                                >
                                    <option value="" disabled>
                                        {{ form.tipo ? 'Selecione a categoria' : 'Selecione o tipo primeiro' }}
                                    </option>
                                    <option
                                        v-for="cat in categoriasFiltradas"
                                        :key="cat.id"
                                        :value="cat.id"
                                    >
                                        {{ cat.nome }}
                                    </option>
                                </select>
                                <div
                                    v-if="isEditing"
                                    id="budgetCategoriaHint"
                                    class="form-text text-muted"
                                >
                                    A categoria não pode ser alterada após a criação.
                                </div>
                                <div
                                    v-if="errors.categoriaId"
                                    id="budgetCategoriaError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.categoriaId }}
                                </div>
                            </div>

                            <!-- Valor Planejado -->
                            <div class="mb-3">
                                <label for="budgetValor" class="form-label">
                                    Valor Planejado (R$)
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="budgetValor"
                                    v-model.number="form.valorPlanejado"
                                    type="number"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.valorPlanejado }"
                                    min="0.01"
                                    max="9999999.99"
                                    step="0.01"
                                    placeholder="Ex.: 1500.00"
                                    required
                                    aria-required="true"
                                    :aria-describedby="errors.valorPlanejado ? 'budgetValorError' : undefined"
                                    :aria-invalid="errors.valorPlanejado ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.valorPlanejado"
                                    id="budgetValorError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.valorPlanejado }}
                                </div>
                            </div>

                        </form>
                    </div>

                    <!-- Rodapé -->
                    <div class="modal-footer">
                        <button
                            type="button"
                            class="btn btn-outline-secondary"
                            :disabled="isSubmitting"
                            @click="close"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            form="budget-form"
                            class="btn btn-primary d-flex align-items-center gap-2"
                            :disabled="isSubmitting"
                        >
                            <span
                                v-if="isSubmitting"
                                class="spinner-border spinner-border-sm"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            <i v-else :class="isEditing ? 'bi bi-check-lg' : 'bi bi-plus-circle'" aria-hidden="true"></i>
                            {{ isEditing ? 'Salvar' : 'Criar Orçamento' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

export default BudgetForm
