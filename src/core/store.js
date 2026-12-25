import { reactive } from './vue.js'

/**
 * Estado global da aplicação gerenciado via reactive() do Vue 3.
 * Único ponto de verdade para todos os dados e estado de UI.
 */
export const store = reactive({
    // Controle de arquivo (File System Access API)
    fileHandle: null,       // FileSystemFileHandle | null
    isFileOpen: false,
    isSaving: false,
    lastSaveError: null,

    // Dados da aplicação (espelham o schema do arquivo JSON)
    data: {
        accounts: [],         // ContaBancaria[]
        cards: [],            // CartaoCredito[]
        transactions: [],     // Transacao[]
        categories: [],       // Categoria[] — apenas personalizadas
        budgets: [],          // Orcamento[]
        meta: {
            version: '1.0.0',
            createdAt: '',
            updatedAt: '',
        },
    },

    // Estado de UI
    currentRoute: 'welcome',
    notifications: [],      // Toast[]
    confirmDialog: null,    // ConfirmDialogState | null
})
