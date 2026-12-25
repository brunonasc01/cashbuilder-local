import { ref, computed } from '../../core/vue.js'
import { store, NotificationService, CATEGORIAS_PADRAO, scheduleAutoSave } from '../../core/index.js'
import CategoryForm from './CategoryForm.js'

/**
 * SettingsView — tela de configurações com gerenciamento de categorias.
 *
 * Seções:
 *  - Categorias: lista todas as categorias (padrão + personalizadas) agrupadas
 *    por tipo, com suporte à criação, edição e exclusão de categorias personalizadas.
 *
 * Req 4.1: categorias padrão imutáveis exibidas com indicação informativa.
 * Req 4.2–4.4: criação e edição de categorias personalizadas via CategoryForm.
 * Req 4.5–4.8: exclusão com confirmação e verificação de vínculos.
 * Req 4.9: impedir edição/exclusão de categorias padrão.
 * Req 4.10: lista agrupada por tipo, padrão primeiro, personalizadas em ordem alfabética.
 */
const SettingsView = {
    components: { CategoryForm },

    setup() {
        /** Referência ao componente CategoryForm para chamar open() */
        const categoryFormRef = ref(null)

        /** Categoria sendo editada; null quando o modal está em modo criação */
        const editingCategory = ref(null)

        /**
         * Todas as categorias agrupadas por tipo.
         * Dentro de cada tipo: padrão primeiro (alfabético), depois personalizadas (alfabético).
         * Req 4.10
         */
        const categoriasPorTipo = computed(() => {
            const allCategories = [...CATEGORIAS_PADRAO, ...store.data.categories]

            function sortedByType(tipo) {
                const padrao = CATEGORIAS_PADRAO
                    .filter(c => c.tipo === tipo)
                    .slice()
                    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

                const custom = store.data.categories
                    .filter(c => c.tipo === tipo)
                    .slice()
                    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

                return [...padrao, ...custom]
            }

            return {
                receitas: sortedByType('receita'),
                despesas: sortedByType('despesa'),
            }
        })

        /**
         * Abre o CategoryForm em modo criação.
         * Req 4.2: formulário de nova categoria.
         */
        function onNewCategory() {
            editingCategory.value = null
            categoryFormRef.value?.open()
        }

        /**
         * Abre o CategoryForm em modo edição com a categoria selecionada.
         * Req 4.4: editar nome de categoria personalizada.
         * @param {Object} category — Categoria a ser editada.
         */
        function onEditCategory(category) {
            editingCategory.value = category
            categoryFormRef.value?.open()
        }

        /**
         * Limpa o estado de edição quando o modal é fechado.
         */
        function onFormClose() {
            editingCategory.value = null
        }

        /**
         * Exibe confirmação e exclui a categoria personalizada se não houver vínculos.
         *
         * Fluxo:
         * 1. Exibe ConfirmDialog (Req 4.5).
         * 2. Se cancelado: fecha sem alterações (Req 4.8).
         * 3. Conta transações e orçamentos vinculados.
         * 4. Se houver vínculos: bloqueia exclusão com mensagem informativa (Req 4.7).
         * 5. Se não houver vínculos: remove do store (Req 4.6).
         *
         * Req 4.5–4.8: fluxo completo de exclusão com verificação de vínculos.
         *
         * @param {Object} category — Categoria personalizada a ser excluída.
         */
        async function onDeleteCategory(category) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir a categoria "${category.nome}"? Esta ação não pode ser desfeita.`,
                'Excluir Categoria'
            )

            // Req 4.8: usuário cancelou — fecha sem alterações
            if (!confirmed) return

            // Conta registros vinculados (Req 4.7)
            const linkedTransactions = store.data.transactions.filter(
                t => t.categoriaId === category.id
            ).length
            const linkedBudgets = store.data.budgets.filter(
                b => b.categoriaId === category.id
            ).length

            if (linkedTransactions > 0 || linkedBudgets > 0) {
                // Req 4.7: bloquear exclusão e informar quantidade de vínculos
                const parts = []
                if (linkedTransactions > 0) {
                    parts.push(`${linkedTransactions} transação(ões)`)
                }
                if (linkedBudgets > 0) {
                    parts.push(`${linkedBudgets} orçamento(s)`)
                }
                NotificationService.error(
                    `Não é possível excluir: existem ${parts.join(' e ')} vinculados a esta categoria.`
                )
                return
            }

            // Req 4.6: remover categoria sem vínculos
            store.data.categories = store.data.categories.filter(c => c.id !== category.id)
            scheduleAutoSave()
            NotificationService.success(`Categoria "${category.nome}" removida com sucesso.`)
        }

        return {
            categoryFormRef,
            editingCategory,
            categoriasPorTipo,
            onNewCategory,
            onEditCategory,
            onFormClose,
            onDeleteCategory,
        }
    },

    template: `
        <div class="container py-4">

            <!-- Cabeçalho da página -->
            <div class="mb-4">
                <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                    <i class="bi bi-gear text-primary" aria-hidden="true"></i>
                    Configurações
                </h2>
                <p class="text-muted small mb-0 mt-1">Gerencie as categorias da sua aplicação.</p>
            </div>

            <!-- Seção: Categorias -->
            <section aria-labelledby="categoriesHeading">
                <div class="card shadow-sm border-0">
                    <div class="card-header bg-white d-flex align-items-center justify-content-between py-3">
                        <h3 id="categoriesHeading" class="h5 mb-0 d-flex align-items-center gap-2">
                            <i class="bi bi-tags text-primary" aria-hidden="true"></i>
                            Categorias
                        </h3>
                        <button
                            class="btn btn-primary btn-sm d-flex align-items-center gap-2"
                            @click="onNewCategory"
                            aria-label="Adicionar nova categoria personalizada"
                        >
                            <i class="bi bi-plus-circle" aria-hidden="true"></i>
                            Nova Categoria
                        </button>
                    </div>

                    <div class="card-body p-0">
                        <div class="row g-0">

                            <!-- Receitas -->
                            <div class="col-12 col-lg-6 border-end">
                                <div class="p-3 border-bottom bg-light">
                                    <h4 class="h6 mb-0 d-flex align-items-center gap-2 text-success">
                                        <i class="bi bi-arrow-up-circle-fill" aria-hidden="true"></i>
                                        Receitas
                                        <span class="badge bg-success rounded-pill ms-1">{{ categoriasPorTipo.receitas.length }}</span>
                                    </h4>
                                </div>
                                <ul class="list-group list-group-flush" role="list" aria-label="Categorias de receita">
                                    <li
                                        v-for="cat in categoriasPorTipo.receitas"
                                        :key="cat.id"
                                        class="list-group-item d-flex align-items-center justify-content-between py-2 px-3"
                                        role="listitem"
                                    >
                                        <div class="d-flex align-items-center gap-2">
                                            <i
                                                class="bi flex-shrink-0"
                                                :class="cat.isPadrao ? 'bi-shield-fill-check text-muted' : 'bi-tag text-success'"
                                                :title="cat.isPadrao ? 'Categoria padrão' : 'Categoria personalizada'"
                                                aria-hidden="true"
                                            ></i>
                                            <span class="fw-medium">{{ cat.nome }}</span>
                                            <span
                                                v-if="cat.isPadrao"
                                                class="badge bg-secondary rounded-pill small"
                                                title="Categoria padrão — não pode ser editada ou excluída"
                                            >
                                                padrão
                                            </span>
                                        </div>

                                        <!-- Ações para categorias personalizadas -->
                                        <div v-if="!cat.isPadrao" class="d-flex gap-1">
                                            <button
                                                class="btn btn-sm btn-outline-secondary"
                                                :aria-label="'Editar categoria ' + cat.nome"
                                                :title="'Editar ' + cat.nome"
                                                @click="onEditCategory(cat)"
                                            >
                                                <i class="bi bi-pencil" aria-hidden="true"></i>
                                            </button>
                                            <button
                                                class="btn btn-sm btn-outline-danger"
                                                :aria-label="'Excluir categoria ' + cat.nome"
                                                :title="'Excluir ' + cat.nome"
                                                @click="onDeleteCategory(cat)"
                                            >
                                                <i class="bi bi-trash" aria-hidden="true"></i>
                                            </button>
                                        </div>

                                        <!-- Indicador para categorias padrão — Req 4.9 -->
                                        <div v-else class="text-muted small fst-italic d-none d-sm-block">
                                            Imutável
                                        </div>
                                    </li>

                                    <li v-if="categoriasPorTipo.receitas.length === 0" class="list-group-item text-muted small py-3 text-center">
                                        Nenhuma categoria de receita.
                                    </li>
                                </ul>
                            </div>

                            <!-- Despesas -->
                            <div class="col-12 col-lg-6">
                                <div class="p-3 border-bottom bg-light">
                                    <h4 class="h6 mb-0 d-flex align-items-center gap-2 text-danger">
                                        <i class="bi bi-arrow-down-circle-fill" aria-hidden="true"></i>
                                        Despesas
                                        <span class="badge bg-danger rounded-pill ms-1">{{ categoriasPorTipo.despesas.length }}</span>
                                    </h4>
                                </div>
                                <ul class="list-group list-group-flush" role="list" aria-label="Categorias de despesa">
                                    <li
                                        v-for="cat in categoriasPorTipo.despesas"
                                        :key="cat.id"
                                        class="list-group-item d-flex align-items-center justify-content-between py-2 px-3"
                                        role="listitem"
                                    >
                                        <div class="d-flex align-items-center gap-2">
                                            <i
                                                class="bi flex-shrink-0"
                                                :class="cat.isPadrao ? 'bi-shield-fill-check text-muted' : 'bi-tag text-danger'"
                                                :title="cat.isPadrao ? 'Categoria padrão' : 'Categoria personalizada'"
                                                aria-hidden="true"
                                            ></i>
                                            <span class="fw-medium">{{ cat.nome }}</span>
                                            <span
                                                v-if="cat.isPadrao"
                                                class="badge bg-secondary rounded-pill small"
                                                title="Categoria padrão — não pode ser editada ou excluída"
                                            >
                                                padrão
                                            </span>
                                        </div>

                                        <!-- Ações para categorias personalizadas -->
                                        <div v-if="!cat.isPadrao" class="d-flex gap-1">
                                            <button
                                                class="btn btn-sm btn-outline-secondary"
                                                :aria-label="'Editar categoria ' + cat.nome"
                                                :title="'Editar ' + cat.nome"
                                                @click="onEditCategory(cat)"
                                            >
                                                <i class="bi bi-pencil" aria-hidden="true"></i>
                                            </button>
                                            <button
                                                class="btn btn-sm btn-outline-danger"
                                                :aria-label="'Excluir categoria ' + cat.nome"
                                                :title="'Excluir ' + cat.nome"
                                                @click="onDeleteCategory(cat)"
                                            >
                                                <i class="bi bi-trash" aria-hidden="true"></i>
                                            </button>
                                        </div>

                                        <!-- Indicador para categorias padrão — Req 4.9 -->
                                        <div v-else class="text-muted small fst-italic d-none d-sm-block">
                                            Imutável
                                        </div>
                                    </li>

                                    <li v-if="categoriasPorTipo.despesas.length === 0" class="list-group-item text-muted small py-3 text-center">
                                        Nenhuma categoria de despesa.
                                    </li>
                                </ul>
                            </div>

                        </div>
                    </div>

                    <!-- Nota informativa sobre categorias padrão — Req 4.9 -->
                    <div class="card-footer bg-white border-top text-muted small py-2 px-3">
                        <i class="bi bi-info-circle me-1" aria-hidden="true"></i>
                        Categorias marcadas como <strong>padrão</strong> são imutáveis e não podem ser editadas ou excluídas.
                    </div>
                </div>
            </section>

            <!-- Modal de criação/edição de categoria -->
            <category-form
                ref="categoryFormRef"
                :editing-category="editingCategory"
                @close="onFormClose"
            />

        </div>
    `,
}

export default SettingsView
