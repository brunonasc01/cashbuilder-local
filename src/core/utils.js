/**
 * Formata um valor numérico no padrão monetário brasileiro.
 * Req 8.7: R$ 1.234,56
 *
 * @param {number} value
 * @returns {string} Ex.: "R$ 1.234,56"
 */
export function formatCurrency(value) {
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
export function formatDate(isoDateString) {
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
export function parseDate(ddmmyyyy) {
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
export const MESES_ABREV = Object.freeze([
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
])

/**
 * Retorna um array com os últimos 12 meses (do mais antigo ao mais recente),
 * cada item contendo { mes, ano } onde mes é 1-indexed.
 *
 * @returns {{ mes: number, ano: number }[]}
 */
export function getLast12Months() {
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
export function formatMonthLabel(mes, ano) {
    if (mes < 1 || mes > 12) return ''
    return `${MESES_ABREV[mes - 1]}/${ano}`
}
