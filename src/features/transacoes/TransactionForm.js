import { reactive, ref, computed, watch, onMounted } from '../../core/vue.js'
import { store, NotificationService, ValidationService, CalculationService, formatCurrency, formatDate, CATEGORIAS_PADRAO, scheduleAutoSave, isPagamentoFatura, todayISO } from '../../core/index.js'

/**
 * TransactionForm — modal Bootstrap 5 para criação e edição de Transações.
 *
 * Modos de operação:
 *  - Criação: `editingTransaction` é null. Gera UUID, define criadoEm/atualizadoEm.
 *  - Edição: `editingTransaction` contém a transação original. Preserva id e criadoEm.
 *
 * Props:
 *   editingTransaction {Object|null} — transação sendo editada ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal.
 *
 * Req 5.1: campos obrigatórios com limites.
 * Req 5.2: datas semanticamente inválidas.
 * Req 5.3: salvar transação e atualizar saldo/fatura.
 * Req 5.4: erros inline e bloqueio de salvamento.
 * Req 5.5: aviso de limite excedido com confirm/cancel.
 * Req 5.6: editar transação e recalcular origem anterior/nova.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 * Req 10.1: status padrão "pendente" para conta bancária.
 * Req 10.2: status sempre "pendente" e desabilitado para cartão de crédito.
 */
const TransactionForm = {
    props: {
        editingTransaction: {
            type: Object,
            default: null,
        },
    },

    emits: ['close'],

    setup(props, { emit }) {
        const modalEl = ref(null)
        let bsModal = null

        // ---- Estado do formulário ----
        const form = reactive({
            descricao: '',
            valor: null,
            data: '',       // YYYY-MM-DD (formato interno do DateInput)
            tipo: '',
            categoriaId: '',
            origemTipo: 'conta',  // 'conta' | 'cartao'
            origemId: '',
            status: 'pendente',
        })

        const errors = reactive({})
        const isSubmitting = ref(false)
        const isEditing = computed(() => props.editingTransaction !== null)

        const modalTitle = computed(() =>
            isEditing.value ? 'Editar Transação' : 'Nova Transação'
        )

        // ---- Dados derivados do store ----

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /**
         * Categorias filtradas pelo tipo selecionado no formulário.
         * Req 5.1: categoria filtrada por tipo.
         */
        const categoriasFiltradas = computed(() => {
            if (!form.tipo) return todasCategorias.value
            return todasCategorias.value.filter(c => c.tipo === form.tipo)
        })

        /**
         * Indica se a origem selecionada é um cartão de crédito.
         * Req 10.2: status sempre "pendente" e desabilitado para cartão.
         */
        const origemEhCartao = computed(() => form.origemTipo === 'cartao')

        /**
         * Accounts and cards available for the origin select.
         */
        const contas = computed(() => store.data.accounts)
        const cartoes = computed(() => store.data.cards)

        // ---- Lógica de negócio de campos dependentes ----

        /**
         * Quando o tipo muda, limpa a categoria se ela não pertence ao novo tipo.
         */
        watch(() => form.tipo, (novoTipo) => {
            if (!form.categoriaId) return
            const cat = todasCategorias.value.find(c => c.id === form.categoriaId)
            if (cat && novoTipo && cat.tipo !== novoTipo) {
                form.categoriaId = ''
            }
        })

        /**
         * Quando a origem muda para cartão, força status "pendente" e desabilita.
         * Req 10.2: transações de cartão sempre pendentes.
         */
        watch(() => form.origemTipo, (novoTipo) => {
            if (novoTipo === 'cartao') {
                form.status = 'pendente'
            }
            // Limpa origemId se o novo tipo não tem registros
            form.origemId = ''
        })

        // ---- Controle do modal ----

        function resetForm() {
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingTransaction) {
                const tx = props.editingTransaction
                form.descricao = tx.descricao ?? ''
                form.valor = tx.valor ?? null
                // data armazenada como YYYY-MM-DD; DateInput espera YYYY-MM-DD
                form.data = tx.data ?? ''
                form.tipo = tx.tipo ?? ''
                form.categoriaId = tx.categoriaId ?? ''
                form.origemTipo = tx.origemTipo ?? 'conta'
                form.origemId = tx.origemId ?? ''
                form.status = tx.status ?? 'pendente'
            } else {
                // Defaults para nova transação
                form.descricao = ''
                form.valor = null
                form.data = todayISO() // data local; toISOString() é UTC e em GMT-3 sugere o dia seguinte após 21h
                form.tipo = ''
                form.categoriaId = ''
                form.origemTipo = 'conta'
                form.origemId = ''
                form.status = 'pendente'
            }
        }

        function open() {
            resetForm()
            bsModal?.show()
        }

        function close() {
            bsModal?.hide()
            emit('close')
        }

        /**
         * Submete o formulário: valida, verifica limite do cartão (se despesa em cartão)
         * e persiste a transação no store.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            Object.keys(errors).forEach(k => delete errors[k])

            // Monta payload para validação (data em DD/MM/AAAA para ValidationService)
            const dataFormatada = formatDate(form.data)

            const payload = {
                descricao: form.descricao?.trim() ?? '',
                valor: form.valor,
                data: dataFormatada,
                tipo: form.tipo,
                categoriaId: form.categoriaId,
                origemTipo: form.origemTipo,
                origemId: form.origemId,
                status: form.origemTipo === 'cartao' ? 'pendente' : form.status,
            }

            // Validação via ValidationService (Req 5.4)
            const validation = ValidationService.validateTransaction(payload)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            // Verifica limite excedido para despesa em cartão (Req 5.5)
            if (payload.tipo === 'despesa' && payload.origemTipo === 'cartao') {
                const card = store.data.cards.find(c => c.id === payload.origemId)
                if (card) {
                    const limiteDisponivel = CalculationService.getCardAvailableLimit(
                        card,
                        store.data.transactions
                    )

                    // Em modo edição, deduz o valor anterior da mesma transação para não contar duas vezes
                    let limiteEfetivo = limiteDisponivel
                    if (isEditing.value && props.editingTransaction.origemId === card.id) {
                        limiteEfetivo = limiteDisponivel + (props.editingTransaction.valor ?? 0)
                    }

                    if (payload.valor > limiteEfetivo) {
                        const excedido = payload.valor - limiteEfetivo
                        const confirmed = await NotificationService.confirm(
                            `Esta despesa ultrapassa o limite disponível do cartão em ${formatCurrency(excedido)}. ` +
                            `Limite disponível: ${formatCurrency(limiteEfetivo)}. ` +
                            `Deseja confirmar o lançamento assim mesmo?`,
                            'Limite Excedido'
                        )
                        if (!confirmed) return
                    }
                }
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()
                // data armazenada como YYYY-MM-DD no JSON
                const dataISO = form.data  // já em YYYY-MM-DD (DateInput)

                if (isEditing.value) {
                    const index = store.data.transactions.findIndex(
                        t => t.id === props.editingTransaction.id
                    )
                    if (index !== -1) {
                        /**
                         * Recálculo em cascata ao editar transação (Req 9.3)
                         *
                         * A substituição do objeto no array reativo `store.data.transactions[index]`
                         * dispara automaticamente o recálculo de todos os valores derivados via
                         * computed properties do Vue 3. Não são necessárias chamadas explícitas a
                         * funções de recálculo porque:
                         *
                         * 1. Saldo da Conta Bancária de origem ANTERIOR (se aplicável):
                         *    - `getAccountBalance` filtra por `origemId` — ao remover a transação
                         *      da conta anterior, o saldo é recalculado automaticamente.
                         *
                         * 2. Saldo da Conta Bancária de origem NOVA (se aplicável):
                         *    - A nova transação com `origemId` atualizado entra no filtro da nova
                         *      conta, recalculando seu saldo.
                         *
                         * 3. Total da Fatura do Cartão de Crédito de origem ANTERIOR (se aplicável):
                         *    - `getCardInvoiceTotal` filtra por `origemId` e `origemTipo === 'cartao'`
                         *      — a fatura anterior perde a transação e seu total diminui.
                         *
                         * 4. Total da Fatura do Cartão de Crédito de origem NOVA (se aplicável):
                         *    - A transação com novo `origemId` de cartão entra no cálculo da fatura
                         *      correspondente, aumentando seu total.
                         *
                         * 5. Valores realizados de Orçamento da Categoria ANTERIOR:
                         *    - `getBudgetRealized` filtra por `categoriaId` — ao mudar a categoria,
                         *      o valor realizado da categoria anterior é decrementado.
                         *
                         * 6. Valores realizados de Orçamento da Categoria NOVA:
                         *    - A nova `categoriaId` faz a transação entrar no cálculo realizado
                         *      da nova categoria, incrementando seu valor.
                         *
                         * 7. Mudança de tipo (receita ↔ despesa):
                         *    - Afeta tanto o saldo da conta (soma vs. subtração) quanto o realizado
                         *      do orçamento, ambos recalculados reativamente.
                         *
                         * NOTA TÉCNICA: Vue 3 `reactive()` rastreia atribuições por índice em arrays
                         * (`arr[i] = ...`), garantindo que a mutação abaixo dispare os watchers e
                         * computed properties em AccountsView, CardsView, BudgetView e ReportsView.
                         *
                         * Obs.: Quando `origemTipo` muda para 'cartao', `payload.status` já é forçado
                         * para 'pendente' (Req 10.2), garantindo consistência de status.
                         */
                        // Preserva a marcação de pagamento de fatura enquanto continuar sendo
                        // uma despesa de conta; sem ela o pagamento voltaria a contar como despesa (Req 10.5)
                        const original = props.editingTransaction
                        const manterPagamento = isPagamentoFatura(original) &&
                            payload.tipo === 'despesa' && payload.origemTipo === 'conta'
                        store.data.transactions[index] = {
                            ...(manterPagamento ? { pagamentoFatura: true, cartaoPagoId: original.cartaoPagoId } : {}),
                            id: props.editingTransaction.id,
                            criadoEm: props.editingTransaction.criadoEm,
                            descricao: payload.descricao,
                            valor: payload.valor,
                            data: dataISO,
                            tipo: payload.tipo,
                            categoriaId: payload.categoriaId,
                            origemTipo: payload.origemTipo,
                            origemId: payload.origemId,
                            status: payload.status,
                            atualizadoEm: now,
                        }
                    }
                    NotificationService.success(`Transação "${payload.descricao}" atualizada com sucesso.`)
                } else {
                    const newTx = {
                        id: crypto.randomUUID(),
                        descricao: payload.descricao,
                        valor: payload.valor,
                        data: dataISO,
                        tipo: payload.tipo,
                        categoriaId: payload.categoriaId,
                        origemTipo: payload.origemTipo,
                        origemId: payload.origemId,
                        status: payload.status,
                        criadoEm: now,
                        atualizadoEm: now,
                    }
                    store.data.transactions.push(newTx)
                    NotificationService.success(`Transação "${payload.descricao}" criada com sucesso.`)
                }

                scheduleAutoSave()
                close()
            } finally {
                isSubmitting.value = false
            }
        }

        onMounted(() => {
            if (modalEl.value) {
                bsModal = new bootstrap.Modal(modalEl.value, { backdrop: 'static' })
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        watch(
            () => props.editingTransaction,
            () => {
                if (props.editingTransaction !== undefined) {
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
            origemEhCartao,
            categoriasFiltradas,
            contas,
            cartoes,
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
            :aria-labelledby="isEditing ? 'txFormTitleEdit' : 'txFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered modal-lg">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'txFormTitleEdit' : 'txFormTitleNew'"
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
                        <form id="transaction-form" novalidate @submit.prevent="onSubmit">

                            <div class="row g-3">

                                <!-- Descrição -->
                                <div class="col-12">
                                    <label for="txDescricao" class="form-label">
                                        Descrição
                                        <span class="text-danger ms-1" aria-hidden="true">*</span>
                                    </label>
                                    <input
                                        id="txDescricao"
                                        v-model="form.descricao"
                                        type="text"
                                        class="form-control"
                                        :class="{ 'is-invalid': errors.descricao }"
                                        maxlength="200"
                                        placeholder="Ex.: Supermercado, Salário de Janeiro…"
                                        required
                                        autocomplete="off"
                                        aria-required="true"
                                        :aria-describedby="errors.descricao ? 'txDescricaoError' : undefined"
                                        :aria-invalid="errors.descricao ? 'true' : undefined"
                                    />
                                    <div class="d-flex justify-content-between">
                                        <div
                                            v-if="errors.descricao"
                                            id="txDescricaoError"
                                            class="invalid-feedback d-block"
                                            role="alert"
                                        >
                                            {{ errors.descricao }}
                                        </div>
                                        <small class="text-muted ms-auto">{{ (form.descricao || '').length }}/200</small>
                                    </div>
                                </div>

                                <!-- Valor -->
                                <div class="col-12 col-sm-6">
                                    <currency-input
                                        id="txValor"
                                        v-model="form.valor"
                                        label="Valor"
                                        :min="0.01"
                                        :max="9999999.99"
                                        :required="true"
                                        :aria-describedby="errors.valor ? 'txValorError' : undefined"
                                        :aria-invalid="errors.valor ? 'true' : undefined"
                                    />
                                    <div
                                        v-if="errors.valor"
                                        id="txValorError"
                                        class="text-danger small mt-n2 mb-1"
                                        role="alert"
                                    >
                                        {{ errors.valor }}
                                    </div>
                                </div>

                                <!-- Data -->
                                <div class="col-12 col-sm-6">
                                    <date-input
                                        id="txData"
                                        v-model="form.data"
                                        label="Data"
                                        :required="true"
                                        :aria-describedby="errors.data ? 'txDataError' : undefined"
                                        :aria-invalid="errors.data ? 'true' : undefined"
                                    />
                                    <div
                                        v-if="errors.data"
                                        id="txDataError"
                                        class="text-danger small mt-n2 mb-1"
                                        role="alert"
                                    >
                                        {{ errors.data }}
                                    </div>
                                </div>

                                <!-- Tipo -->
                                <div class="col-12 col-sm-6">
                                    <label for="txTipo" class="form-label">
                                        Tipo
                                        <span class="text-danger ms-1" aria-hidden="true">*</span>
                                    </label>
                                    <select
                                        id="txTipo"
                                        v-model="form.tipo"
                                        class="form-select"
                                        :class="{ 'is-invalid': errors.tipo }"
                                        required
                                        aria-required="true"
                                        :aria-describedby="errors.tipo ? 'txTipoError' : undefined"
                                        :aria-invalid="errors.tipo ? 'true' : undefined"
                                    >
                                        <option value="" disabled>Selecione o tipo</option>
                                        <option value="receita">Receita</option>
                                        <option value="despesa">Despesa</option>
                                    </select>
                                    <div
                                        v-if="errors.tipo"
                                        id="txTipoError"
                                        class="invalid-feedback"
                                        role="alert"
                                    >
                                        {{ errors.tipo }}
                                    </div>
                                </div>

                                <!-- Categoria (filtrada por tipo) -->
                                <div class="col-12 col-sm-6">
                                    <label for="txCategoria" class="form-label">
                                        Categoria
                                        <span class="text-danger ms-1" aria-hidden="true">*</span>
                                    </label>
                                    <select
                                        id="txCategoria"
                                        v-model="form.categoriaId"
                                        class="form-select"
                                        :class="{ 'is-invalid': errors.categoriaId }"
                                        required
                                        aria-required="true"
                                        :aria-describedby="errors.categoriaId ? 'txCategoriaError' : undefined"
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
                                        v-if="errors.categoriaId"
                                        id="txCategoriaError"
                                        class="invalid-feedback"
                                        role="alert"
                                    >
                                        {{ errors.categoriaId }}
                                    </div>
                                </div>

                                <!-- Origem: tipo (conta / cartão) -->
                                <div class="col-12 col-sm-6">
                                    <label for="txOrigemTipo" class="form-label">
                                        Tipo de Origem
                                        <span class="text-danger ms-1" aria-hidden="true">*</span>
                                    </label>
                                    <select
                                        id="txOrigemTipo"
                                        v-model="form.origemTipo"
                                        class="form-select"
                                        :class="{ 'is-invalid': errors.origemTipo }"
                                        aria-required="true"
                                        :aria-describedby="errors.origemTipo ? 'txOrigemTipoError' : undefined"
                                        :aria-invalid="errors.origemTipo ? 'true' : undefined"
                                    >
                                        <option value="conta">Conta Bancária</option>
                                        <option value="cartao">Cartão de Crédito</option>
                                    </select>
                                    <div
                                        v-if="errors.origemTipo"
                                        id="txOrigemTipoError"
                                        class="invalid-feedback"
                                        role="alert"
                                    >
                                        {{ errors.origemTipo }}
                                    </div>
                                </div>

                                <!-- Origem: conta ou cartão específico -->
                                <div class="col-12 col-sm-6">
                                    <label for="txOrigemId" class="form-label">
                                        {{ form.origemTipo === 'conta' ? 'Conta Bancária' : 'Cartão de Crédito' }}
                                        <span class="text-danger ms-1" aria-hidden="true">*</span>
                                    </label>
                                    <select
                                        id="txOrigemId"
                                        v-model="form.origemId"
                                        class="form-select"
                                        :class="{ 'is-invalid': errors.origemId }"
                                        required
                                        aria-required="true"
                                        :aria-describedby="errors.origemId ? 'txOrigemIdError' : undefined"
                                        :aria-invalid="errors.origemId ? 'true' : undefined"
                                    >
                                        <option value="" disabled>
                                            {{ form.origemTipo === 'conta' ? 'Selecione a conta' : 'Selecione o cartão' }}
                                        </option>
                                        <template v-if="form.origemTipo === 'conta'">
                                            <option
                                                v-for="conta in contas"
                                                :key="conta.id"
                                                :value="conta.id"
                                            >
                                                {{ conta.nome }}
                                            </option>
                                        </template>
                                        <template v-else>
                                            <option
                                                v-for="cartao in cartoes"
                                                :key="cartao.id"
                                                :value="cartao.id"
                                            >
                                                {{ cartao.nome }}
                                            </option>
                                        </template>
                                    </select>
                                    <div
                                        v-if="errors.origemId"
                                        id="txOrigemIdError"
                                        class="invalid-feedback"
                                        role="alert"
                                    >
                                        {{ errors.origemId }}
                                    </div>
                                </div>

                                <!-- Status -->
                                <div class="col-12">
                                    <label for="txStatus" class="form-label">
                                        Status
                                        <span class="text-danger ms-1" aria-hidden="true">*</span>
                                    </label>
                                    <!--
                                        Req 10.2: cartão de crédito sempre "pendente" e desabilitado.
                                        Req 10.1: conta bancária pode ser pendente ou efetivada.
                                    -->
                                    <select
                                        id="txStatus"
                                        v-model="form.status"
                                        class="form-select"
                                        :class="{ 'is-invalid': errors.status }"
                                        :disabled="origemEhCartao"
                                        required
                                        aria-required="true"
                                        :aria-describedby="errors.status ? 'txStatusError' : (origemEhCartao ? 'txStatusInfo' : undefined)"
                                        :aria-invalid="errors.status ? 'true' : undefined"
                                    >
                                        <option value="pendente">Pendente</option>
                                        <option value="efetivada" :disabled="origemEhCartao">Efetivada</option>
                                    </select>
                                    <div
                                        v-if="origemEhCartao"
                                        id="txStatusInfo"
                                        class="form-text text-muted d-flex align-items-center gap-1"
                                    >
                                        <i class="bi bi-info-circle" aria-hidden="true"></i>
                                        Transações de cartão são sempre pendentes até o pagamento da fatura.
                                    </div>
                                    <div
                                        v-if="errors.status"
                                        id="txStatusError"
                                        class="invalid-feedback"
                                        role="alert"
                                    >
                                        {{ errors.status }}
                                    </div>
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
                            form="transaction-form"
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
                            {{ isEditing ? 'Salvar alterações' : 'Criar transação' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

export default TransactionForm
