import { store } from './store.js'
import { FileSystemService } from './services/FileSystemService.js'
import { NotificationService } from './services/NotificationService.js'
import { todayISO } from './utils.js'

/**
 * Timer de debounce para o auto-save.
 * Mantido fora do store para não ser reativo.
 */
let saveTimer = null

/**
 * Agenda a gravação automática do estado no arquivo com debounce de 500ms.
 *
 * Cada chamada cancela o timer anterior, garantindo que a gravação só ocorra
 * após 500ms de inatividade (sem novas mutações). Isso evita gravações
 * excessivas em operações em lote (ex.: importação de múltiplas transações).
 *
 * Req 1.5: gravar o estado atualizado em até 2 segundos após cada operação.
 * Req 1.6: exibir notificação de erro e manter dados em memória em caso de falha.
 */
export function scheduleAutoSave() {
    if (saveTimer) clearTimeout(saveTimer)

    saveTimer = setTimeout(async () => {
        // Sem handle de arquivo aberto, não há onde gravar
        if (!store.fileHandle) return

        store.isSaving = true
        try {
            // Atualiza o timestamp de modificação antes de gravar
            store.data.meta.updatedAt = new Date().toISOString()
            await FileSystemService.writeFile(store.fileHandle, store.data)
            store.lastSaveError = null
        } catch (err) {
            // Req 1.6: mantém dados em memória e notifica o usuário
            store.lastSaveError = err.message
            NotificationService.error('Erro ao salvar: os dados não foram gravados no arquivo.')
        } finally {
            store.isSaving = false
        }
    }, 500)
}

/**
 * Formata o período de faturamento como "MM/AAAA" para uso em descrições de transação.
 * Usa a data de fechamento (end) do período como referência.
 *
 * @param {{ start: Date, end: Date }} period — Período de faturamento.
 * @returns {string} Ex.: "01/2024"
 */
function formatInvoicePeriodLabel(period) {
    const d = period.end
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()
    return `${month}/${year}`
}

/**
 * Retorna o nome de um cartão pelo seu ID.
 *
 * @param {string} cardId — ID do cartão.
 * @returns {string} Nome do cartão ou o próprio ID se não encontrado.
 */
function getCardName(cardId) {
    const card = store.data.cards.find(c => c.id === cardId)
    return card ? card.nome : cardId
}

/**
 * Efetivar todas as transações pendentes do cartão no período e registra
 * o pagamento na conta bancária de débito com o valor pago.
 *
 * O pagamento é gravado como despesa efetivada da conta (reduz o saldo), marcado com
 * `pagamentoFatura: true`. Essa marcação o exclui dos totais de despesa, relatórios,
 * gráficos e orçamentos, evitando contar duas vezes os gastos já lançados no cartão.
 *
 * Fluxo:
 * 1. Marca todas as transações pendentes do cartão no período como 'efetivada'.
 * 2. Cria uma nova transação de despesa efetivada na conta de débito.
 * 3. Persiste via scheduleAutoSave().
 * 4. Exibe notificação de sucesso.
 *
 * Req 10.5: marcar transações pendentes como efetivadas + registrar despesa na conta de débito.
 * Req 10.6: aviso de divergência tratado pelo InvoicePaymentModal antes de chamar esta função.
 *
 * @param {string} cardId — ID do cartão de crédito.
 * @param {{ start: Date, end: Date }} period — Período de faturamento.
 * @param {string} paymentAccountId — ID da conta bancária de débito.
 * @param {number} amountPaid — Valor efetivamente pago.
 */
export function payCardInvoice(cardId, period, paymentAccountId, amountPaid) {
    const now = new Date().toISOString()

    // 1. Efetivar todas as transações pendentes do cartão no período
    store.data.transactions
        .filter(t => {
            if (t.origemTipo !== 'cartao' || t.origemId !== cardId) return false
            if (t.tipo !== 'despesa' || t.status !== 'pendente') return false
            const txDate = new Date(t.data)
            const txDay = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate())
            const startDay = new Date(period.start.getFullYear(), period.start.getMonth(), period.start.getDate())
            const endDay = new Date(period.end.getFullYear(), period.end.getMonth(), period.end.getDate())
            return txDay >= startDay && txDay <= endDay
        })
        .forEach(t => {
            t.status = 'efetivada'
            t.atualizadoEm = now
        })

    // 2. Registrar despesa efetivada na conta de débito
    const cardNome = getCardName(cardId)
    const periodoLabel = formatInvoicePeriodLabel(period)
    const paymentTx = {
        id: crypto.randomUUID(),
        descricao: `Pagamento fatura ${cardNome} ${periodoLabel}`,
        valor: amountPaid,
        data: todayISO(),
        tipo: 'despesa',
        categoriaId: 'cat-outros-desp',
        origemTipo: 'conta',
        origemId: paymentAccountId,
        status: 'efetivada',
        pagamentoFatura: true,
        cartaoPagoId: cardId,
        criadoEm: now,
        atualizadoEm: now,
    }
    store.data.transactions.push(paymentTx)

    scheduleAutoSave()
    NotificationService.success(`Fatura do cartão "${cardNome}" (${periodoLabel}) paga com sucesso.`)
}
