import { ref, computed } from '../../core/vue.js'
import { store, NotificationService, CalculationService, formatCurrency, scheduleAutoSave } from '../../core/index.js'
import AccountForm from './AccountForm.js'

/**
 * AccountsView — listagem de contas bancárias com saldo efetivado e projetado.
 *
 * Integra o AccountForm modal para criação e edição de contas,
 * além da exclusão com confirmação e remoção em cascata de transações.
 *
 * Req 2.1–2.3, 2.5: formulário de conta com validação e persistência.
 * Req 2.4: exibir saldo efetivado e projetado por conta.
 * Req 2.6: confirmação antes de excluir + remoção da conta e transações associadas.
 * Req 2.7: listagem de contas com informações completas.
 * Req 9.5: remoção em cascata de transações + recálculo reativo de orçamentos afetados.
 * Req 10.7: saldo efetivado e projetado visualmente distinguíveis.
 */
const AccountsView = {
    components: { AccountForm },

    setup() {
        const accounts = computed(() => store.data.accounts)
        const transactions = computed(() => store.data.transactions)

        /** Referência ao componente AccountForm para chamar open() */
        const accountFormRef = ref(null)

        /** Conta sendo editada; null quando o modal está em modo criação */
        const editingAccount = ref(null)

        /** Mapa de tipo → rótulo legível em pt-BR */
        const TIPO_LABELS = {
            corrente: 'Conta Corrente',
            poupanca: 'Poupança',
            investimento: 'Investimento',
            outro: 'Outro',
        }

        /** Mapa de tipo → classe de badge Bootstrap */
        const TIPO_BADGE_CLASS = {
            corrente: 'bg-primary',
            poupanca: 'bg-success',
            investimento: 'bg-warning text-dark',
            outro: 'bg-secondary',
        }

        function tipoLabel(tipo) {
            return TIPO_LABELS[tipo] ?? tipo
        }

        function tipoBadgeClass(tipo) {
            return TIPO_BADGE_CLASS[tipo] ?? 'bg-secondary'
        }

        function getBalance(accountId) {
            return CalculationService.getAccountBalance(accountId, transactions.value)
        }

        function getProjectedBalance(accountId) {
            return CalculationService.getAccountProjectedBalance(accountId, transactions.value)
        }

        function balanceColorClass(value) {
            if (value > 0) return 'text-success'
            if (value < 0) return 'text-danger'
            return 'text-secondary'
        }

        /**
         * Abre o AccountForm em modo criação.
         * Req 2.1, 2.2: formulário de nova conta.
         */
        function onNewAccount() {
            editingAccount.value = null
            accountFormRef.value?.open()
        }

        /**
         * Abre o AccountForm em modo edição com a conta selecionada.
         * Req 2.5: editar conta e atualizar saldos.
         * @param {Object} account — Conta a ser editada.
         */
        function onEditAccount(account) {
            editingAccount.value = account
            accountFormRef.value?.open()
        }

        /**
         * Limpa o estado de edição quando o modal é fechado.
         */
        function onFormClose() {
            editingAccount.value = null
        }

        /**
         * Exibe confirmação e exclui a conta com todas as transações associadas.
         * Após a remoção em cascata, os valores realizados dos orçamentos são
         * recalculados automaticamente pela reatividade do Vue (as transações
         * removidas deixam de ser consideradas em CalculationService.getBudgetRealized).
         *
         * Req 2.6: confirmação antes de excluir + remoção da conta e transações.
         * Req 9.5: remoção em cascata de transações + recálculo de orçamentos afetados.
         *
         * @param {Object} account — Conta a ser excluída.
         */
        async function onDeleteAccount(account) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir a conta "${account.nome}"? ` +
                `Todas as transações associadas a esta conta também serão removidas permanentemente. ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Conta'
            )
            if (!confirmed) return

            // Remove todas as transações cujo origemTipo seja 'conta' e origemId seja o id da conta
            // Req 9.5: remoção em cascata
            store.data.transactions = store.data.transactions.filter(
                t => !(t.origemTipo === 'conta' && t.origemId === account.id)
            )

            // Remove a conta do store
            // Req 2.6: remover conta do Arquivo de Dados
            store.data.accounts = store.data.accounts.filter(a => a.id !== account.id)

            scheduleAutoSave()
            NotificationService.success(`Conta "${account.nome}" e suas transações foram removidas com sucesso.`)
        }

        return {
            accounts,
            accountFormRef,
            editingAccount,
            tipoLabel,
            tipoBadgeClass,
            getBalance,
            getProjectedBalance,
            balanceColorClass,
            formatCurrency,
            onNewAccount,
            onEditAccount,
            onFormClose,
            onDeleteAccount,
        }
    },

    template: `
        <div class="container py-4">

            <!-- Cabeçalho da página -->
            <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                <div>
                    <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                        <i class="bi bi-bank text-primary" aria-hidden="true"></i>
                        Contas Bancárias
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ accounts.length }} {{ accounts.length === 1 ? 'conta cadastrada' : 'contas cadastradas' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewAccount"
                    aria-label="Adicionar nova conta bancária"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Nova Conta
                </button>
            </div>

            <!-- Estado vazio -->
            <div
                v-if="accounts.length === 0"
                class="text-center py-5 bg-white rounded-3 border shadow-sm"
                role="status"
                aria-label="Nenhuma conta cadastrada"
            >
                <i class="bi bi-bank2 display-3 text-muted mb-3 d-block" aria-hidden="true"></i>
                <h5 class="fw-semibold text-dark mb-2">Nenhuma conta cadastrada</h5>
                <p class="text-muted mb-4 px-3">
                    Adicione suas contas bancárias para acompanhar seus saldos e movimentações.
                </p>
                <button
                    class="btn btn-primary d-inline-flex align-items-center gap-2"
                    @click="onNewAccount"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Adicionar primeira conta
                </button>
            </div>

            <!-- Lista de contas -->
            <div v-else class="row g-3" role="list" aria-label="Lista de contas bancárias">
                <div
                    v-for="account in accounts"
                    :key="account.id"
                    class="col-12 col-md-6 col-xl-4"
                    role="listitem"
                >
                    <article class="card h-100 shadow-sm border-0">
                        <div class="card-body d-flex flex-column gap-3">

                            <!-- Cabeçalho do card: nome + tipo + ações -->
                            <div class="d-flex align-items-start justify-content-between gap-2">
                                <div class="flex-grow-1 min-width-0">
                                    <h5 class="card-title mb-1 fw-semibold text-truncate" :title="account.nome">
                                        {{ account.nome }}
                                    </h5>
                                    <div class="d-flex align-items-center gap-2 flex-wrap">
                                        <span
                                            class="badge rounded-pill"
                                            :class="tipoBadgeClass(account.tipo)"
                                        >
                                            {{ tipoLabel(account.tipo) }}
                                        </span>
                                        <span class="text-muted small d-flex align-items-center gap-1">
                                            <i class="bi bi-building" aria-hidden="true"></i>
                                            {{ account.instituicao || '—' }}
                                        </span>
                                    </div>
                                </div>

                                <!-- Botões de ação -->
                                <div class="d-flex gap-1 flex-shrink-0">
                                    <button
                                        class="btn btn-sm btn-outline-secondary"
                                        :aria-label="'Editar conta ' + account.nome"
                                        :title="'Editar ' + account.nome"
                                        @click="onEditAccount(account)"
                                    >
                                        <i class="bi bi-pencil" aria-hidden="true"></i>
                                    </button>
                                    <button
                                        class="btn btn-sm btn-outline-danger"
                                        :aria-label="'Excluir conta ' + account.nome"
                                        :title="'Excluir ' + account.nome"
                                        @click="onDeleteAccount(account)"
                                    >
                                        <i class="bi bi-trash" aria-hidden="true"></i>
                                    </button>
                                </div>
                            </div>

                            <!-- Divisor -->
                            <hr class="my-0" />

                            <!-- Saldos: efetivado e projetado -->
                            <div class="d-flex flex-column gap-2">

                                <!-- Saldo Efetivado -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-check-circle-fill text-success" aria-hidden="true"></i>
                                        <span>Saldo Efetivado</span>
                                    </div>
                                    <span
                                        class="fw-bold fs-6"
                                        :class="balanceColorClass(getBalance(account.id))"
                                        :aria-label="'Saldo efetivado: ' + formatCurrency(getBalance(account.id))"
                                    >
                                        {{ formatCurrency(getBalance(account.id)) }}
                                    </span>
                                </div>

                                <!-- Saldo Projetado -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-hourglass-split text-warning" aria-hidden="true"></i>
                                        <span>Saldo Projetado</span>
                                    </div>
                                    <span
                                        class="fw-semibold"
                                        :class="balanceColorClass(getProjectedBalance(account.id))"
                                        :aria-label="'Saldo projetado: ' + formatCurrency(getProjectedBalance(account.id))"
                                    >
                                        {{ formatCurrency(getProjectedBalance(account.id)) }}
                                    </span>
                                </div>

                            </div>

                        </div>
                    </article>
                </div>
            </div>

            <!-- Modal de criação/edição de conta -->
            <account-form
                ref="accountFormRef"
                :editing-account="editingAccount"
                @close="onFormClose"
            />

        </div>
    `,
}

export default AccountsView
