/**
 * app.js — CashBuilder SPA
 * Vue 3 via ES Modules nativos (sem build step)
 */
import { createApp, reactive } from './libs/vue.esm-browser.js'

// ============================================================
// CONSTANTES GLOBAIS
// ============================================================

/**
 * Categorias padrão imutáveis da aplicação.
 * 4 receitas + 7 despesas = 11 categorias no total.
 * Req 4.1: categorias padrão pré-cadastradas e imutáveis.
 */
const CATEGORIAS_PADRAO = Object.freeze([
    // Receitas
    { id: 'cat-salario', nome: 'Salário', tipo: 'receita', isPadrao: true },
    { id: 'cat-freelance', nome: 'Freelance', tipo: 'receita', isPadrao: true },
    { id: 'cat-investimentos', nome: 'Investimentos', tipo: 'receita', isPadrao: true },
    { id: 'cat-outros-rec', nome: 'Outros', tipo: 'receita', isPadrao: true },
    // Despesas
    { id: 'cat-alimentacao', nome: 'Alimentação', tipo: 'despesa', isPadrao: true },
    { id: 'cat-transporte', nome: 'Transporte', tipo: 'despesa', isPadrao: true },
    { id: 'cat-moradia', nome: 'Moradia', tipo: 'despesa', isPadrao: true },
    { id: 'cat-saude', nome: 'Saúde', tipo: 'despesa', isPadrao: true },
    { id: 'cat-educacao', nome: 'Educação', tipo: 'despesa', isPadrao: true },
    { id: 'cat-lazer', nome: 'Lazer', tipo: 'despesa', isPadrao: true },
    { id: 'cat-outros-desp', nome: 'Outros', tipo: 'despesa', isPadrao: true },
])

// ============================================================
// APP STORE — Estado global reativo
// ============================================================

/**
 * Estado global da aplicação gerenciado via reactive() do Vue 3.
 * Único ponto de verdade para todos os dados e estado de UI.
 */
const store = reactive({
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

// ============================================================
// FUNÇÕES UTILITÁRIAS
// ============================================================

/**
 * Formata um valor numérico no padrão monetário brasileiro.
 * Req 8.7: R$ 1.234,56
 *
 * @param {number} value
 * @returns {string} Ex.: "R$ 1.234,56"
 */
function formatCurrency(value) {
    if (typeof value !== 'number' || isNaN(value)) return 'R$ 0,00'
    return value.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })
}

/**
 * Converte uma data no formato ISO (YYYY-MM-DD) para o formato brasileiro (DD/MM/AAAA).
 * Req 8.7: datas no formato DD/MM/AAAA.
 *
 * @param {string} isoDateString — Ex.: "2024-01-15"
 * @returns {string} Ex.: "15/01/2024"
 */
function formatDate(isoDateString) {
    if (!isoDateString || typeof isoDateString !== 'string') return ''
    const match = isoDateString.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!match) return ''
    const [, year, month, day] = match
    return `${day}/${month}/${year}`
}

/**
 * Converte uma data no formato brasileiro (DD/MM/AAAA) para o formato ISO (YYYY-MM-DD).
 *
 * @param {string} ddmmyyyy — Ex.: "15/01/2024"
 * @returns {string} Ex.: "2024-01-15"
 */
function parseDate(ddmmyyyy) {
    if (!ddmmyyyy || typeof ddmmyyyy !== 'string') return ''
    const match = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (!match) return ''
    const [, day, month, year] = match
    return `${year}-${month}-${day}`
}

/**
 * Nomes abreviados dos meses em português brasileiro.
 * Req 8.6: todos os textos em português do Brasil.
 */
const MESES_ABREV = Object.freeze([
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
])

/**
 * Retorna um array com os últimos 12 meses (do mais antigo ao mais recente),
 * cada item contendo { mes, ano } onde mes é 1-indexed.
 *
 * @returns {{ mes: number, ano: number }[]}
 */
function getLast12Months() {
    const result = []
    const now = new Date()
    for (let i = 11; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
        result.push({ mes: date.getMonth() + 1, ano: date.getFullYear() })
    }
    return result
}

/**
 * Formata um mês/ano como rótulo abreviado em português.
 *
 * @param {number} mes — 1 a 12
 * @param {number} ano — Ex.: 2024
 * @returns {string} Ex.: "Jan/2024"
 */
function formatMonthLabel(mes, ano) {
    if (mes < 1 || mes > 12) return ''
    return `${MESES_ABREV[mes - 1]}/${ano}`
}

// ============================================================
// INICIALIZAÇÃO DA APLICAÇÃO (placeholder — expandido nas próximas tarefas)
// ============================================================

const app = createApp({
    template: '<div>CashBuilder carregando...</div>',
})

app.mount('#app')
