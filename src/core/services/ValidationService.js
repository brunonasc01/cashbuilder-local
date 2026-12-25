import { store } from '../store.js'
import { formatMonthLabel } from '../utils.js'
import { CATEGORIAS_PADRAO } from '../constants.js'

/**
 * ValidationService — validadores de formulário para todas as entidades da aplicação.
 *
 * Cada método retorna { valid: boolean, errors: Record<string, string> } onde
 * `errors` mapeia o nome do campo à mensagem de erro correspondente.
 * Quando `valid === true`, `errors` é um objeto vazio.
 *
 * Req 2.1, 2.3: validação de Conta Bancária.
 * Req 3.1, 3.4: validação de Cartão de Crédito.
 * Req 4.2, 4.3: validação de Categoria (incluindo unicidade case-insensitive).
 * Req 5.1, 5.2, 5.4: validação de Transação (incluindo datas semanticamente inválidas).
 * Req 6.1, 6.2: validação de Orçamento.
 */
export const ValidationService = {

    // ----------------------------------------------------------
    // Helpers privados
    // ----------------------------------------------------------

    /**
     * Verifica se uma string de data no formato DD/MM/AAAA é semanticamente válida.
     * Rejeita datas como 31/02/2024 ou 30/02/2024 que passam no regex mas não existem.
     *
     * Req 5.2: rejeitar datas semanticamente inválidas.
     *
     * @param {string} ddmmyyyy — Ex.: "31/02/2024"
     * @returns {boolean} true se a data é válida e existe no calendário.
     */
    _isValidDate(ddmmyyyy) {
        if (!ddmmyyyy || typeof ddmmyyyy !== 'string') return false

        // Formato obrigatório: DD/MM/AAAA
        const match = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
        if (!match) return false

        const day = parseInt(match[1], 10)
        const month = parseInt(match[2], 10)
        const year = parseInt(match[3], 10)

        // Intervalo básico de mês
        if (month < 1 || month > 12) return false

        // Cria a data e verifica se os componentes se mantêm (evita overflow de dias)
        // Mês em JavaScript é 0-indexed, por isso month - 1
        const date = new Date(year, month - 1, day)
        return (
            date.getFullYear() === year &&
            date.getMonth() === month - 1 &&
            date.getDate() === day
        )
    },

    /**
     * Retorna true se value é um número finito dentro do intervalo [min, max].
     *
     * @param {*} value
     * @param {number} min
     * @param {number} max
     * @returns {boolean}
     */
    _isNumberInRange(value, min, max) {
        return typeof value === 'number' && isFinite(value) && value >= min && value <= max
    },

    /**
     * Helper interno: adiciona uma entrada ao objeto de erros e marca como inválido.
     *
     * @param {{ errors: Record<string,string>, valid: boolean }} result
     * @param {string} field — Nome do campo com erro.
     * @param {string} message — Mensagem de erro para o campo.
     */
    _addError(result, field, message) {
        result.errors[field] = message
        result.valid = false
    },

    // ----------------------------------------------------------
    // Conta Bancária
    // ----------------------------------------------------------

    /**
     * Valida os dados de uma Conta Bancária antes de criar ou editar.
     *
     * Req 2.1: campos obrigatórios, limites de tamanho e range de saldo inicial.
     * Req 2.3: exibir mensagem indicando o campo ausente e impedir salvamento.
     *
     * @param {{ nome?: string, tipo?: string, instituicao?: string, saldoInicial?: number }} data
     * @returns {{ valid: boolean, errors: Record<string, string> }}
     */
    validateAccount(data) {
        const result = { valid: true, errors: {} }
        const d = data ?? {}

        // nome: obrigatório, máximo 100 caracteres
        if (!d.nome || typeof d.nome !== 'string' || d.nome.trim().length === 0) {
            this._addError(result, 'nome', 'O nome da conta é obrigatório.')
        } else if (d.nome.trim().length > 100) {
            this._addError(result, 'nome', 'O nome da conta deve ter no máximo 100 caracteres.')
        }

        // tipo: obrigatório, um dos valores permitidos
        const tiposValidos = ['corrente', 'poupanca', 'investimento', 'outro']
        if (!d.tipo || !tiposValidos.includes(d.tipo)) {
            this._addError(result, 'tipo', 'O tipo da conta é obrigatório e deve ser: corrente, poupança, investimento ou outro.')
        }

        // instituicao: opcional, máximo 100 caracteres (apenas se informada)
        if (d.instituicao !== undefined && d.instituicao !== null && d.instituicao !== '') {
            if (typeof d.instituicao !== 'string' || d.instituicao.trim().length > 100) {
                this._addError(result, 'instituicao', 'A instituição financeira deve ter no máximo 100 caracteres.')
            }
        }

        // saldoInicial: obrigatório, numérico entre -9.999.999,99 e 9.999.999,99
        if (d.saldoInicial === undefined || d.saldoInicial === null || d.saldoInicial === '') {
            this._addError(result, 'saldoInicial', 'O saldo inicial é obrigatório.')
        } else if (!this._isNumberInRange(d.saldoInicial, -9999999.99, 9999999.99)) {
            this._addError(result, 'saldoInicial', 'O saldo inicial deve ser um valor numérico entre -R$ 9.999.999,99 e R$ 9.999.999,99.')
        }

        return result
    },

    // ----------------------------------------------------------
    // Cartão de Crédito
    // ----------------------------------------------------------

    /**
     * Valida os dados de um Cartão de Crédito antes de criar ou editar.
     *
     * Req 3.1: campos obrigatórios, limite numérico positivo, dia de fechamento 1–31.
     * Req 3.4: exibir mensagem indicando o campo ausente e impedir salvamento.
     *
     * @param {{ nome?: string, bandeira?: string, limite?: number, diaFechamento?: number }} data
     * @returns {{ valid: boolean, errors: Record<string, string> }}
     */
    validateCard(data) {
        const result = { valid: true, errors: {} }
        const d = data ?? {}

        // nome: obrigatório, máximo 100 caracteres
        if (!d.nome || typeof d.nome !== 'string' || d.nome.trim().length === 0) {
            this._addError(result, 'nome', 'O nome do cartão é obrigatório.')
        } else if (d.nome.trim().length > 100) {
            this._addError(result, 'nome', 'O nome do cartão deve ter no máximo 100 caracteres.')
        }

        // bandeira: opcional — sem validação de conteúdo, mas verifica tamanho se informada
        if (d.bandeira !== undefined && d.bandeira !== null && d.bandeira !== '') {
            if (typeof d.bandeira !== 'string' || d.bandeira.trim().length > 100) {
                this._addError(result, 'bandeira', 'A bandeira deve ter no máximo 100 caracteres.')
            }
        }

        // limite: obrigatório, numérico entre 0,01 e 9.999.999,99
        if (d.limite === undefined || d.limite === null || d.limite === '') {
            this._addError(result, 'limite', 'O limite de crédito é obrigatório.')
        } else if (!this._isNumberInRange(d.limite, 0.01, 9999999.99)) {
            this._addError(result, 'limite', 'O limite de crédito deve ser um valor entre R$ 0,01 e R$ 9.999.999,99.')
        }

        // diaFechamento: obrigatório, inteiro entre 1 e 31
        if (d.diaFechamento === undefined || d.diaFechamento === null || d.diaFechamento === '') {
            this._addError(result, 'diaFechamento', 'O dia de fechamento da fatura é obrigatório.')
        } else if (!Number.isInteger(d.diaFechamento) || d.diaFechamento < 1 || d.diaFechamento > 31) {
            this._addError(result, 'diaFechamento', 'O dia de fechamento deve ser um número inteiro entre 1 e 31.')
        }

        return result
    },

    // ----------------------------------------------------------
    // Transação
    // ----------------------------------------------------------

    /**
     * Valida os dados de uma Transação antes de criar ou editar.
     *
     * Req 5.1: campos obrigatórios com seus limites e tipos.
     * Req 5.2: rejeitar datas semanticamente inválidas (ex.: 31/02/2024).
     * Req 5.4: exibir mensagem indicando o campo ausente e impedir salvamento.
     *
     * @param {{
     *   descricao?: string,
     *   valor?: number,
     *   data?: string,
     *   tipo?: string,
     *   categoriaId?: string,
     *   origemTipo?: string,
     *   origemId?: string,
     *   status?: string
     * }} data
     * @returns {{ valid: boolean, errors: Record<string, string> }}
     */
    validateTransaction(data) {
        const result = { valid: true, errors: {} }
        const d = data ?? {}

        // descricao: obrigatório, máximo 200 caracteres
        if (!d.descricao || typeof d.descricao !== 'string' || d.descricao.trim().length === 0) {
            this._addError(result, 'descricao', 'A descrição da transação é obrigatória.')
        } else if (d.descricao.trim().length > 200) {
            this._addError(result, 'descricao', 'A descrição deve ter no máximo 200 caracteres.')
        }

        // valor: obrigatório, numérico positivo entre 0,01 e 9.999.999,99
        if (d.valor === undefined || d.valor === null || d.valor === '') {
            this._addError(result, 'valor', 'O valor da transação é obrigatório.')
        } else if (!this._isNumberInRange(d.valor, 0.01, 9999999.99)) {
            this._addError(result, 'valor', 'O valor deve ser um número positivo entre R$ 0,01 e R$ 9.999.999,99.')
        }

        // data: obrigatório, no formato DD/MM/AAAA, semanticamente válida
        if (!d.data || typeof d.data !== 'string' || d.data.trim().length === 0) {
            this._addError(result, 'data', 'A data da transação é obrigatória.')
        } else if (!this._isValidDate(d.data.trim())) {
            this._addError(result, 'data', 'A data informada é inválida. Use o formato DD/MM/AAAA com uma data que existe no calendário.')
        }

        // tipo: obrigatório, receita ou despesa
        if (!d.tipo || !['receita', 'despesa'].includes(d.tipo)) {
            this._addError(result, 'tipo', 'O tipo da transação é obrigatório e deve ser receita ou despesa.')
        }

        // categoriaId: obrigatório
        if (!d.categoriaId || typeof d.categoriaId !== 'string' || d.categoriaId.trim().length === 0) {
            this._addError(result, 'categoriaId', 'A categoria da transação é obrigatória.')
        }

        // origemTipo: obrigatório, conta ou cartao
        if (!d.origemTipo || !['conta', 'cartao'].includes(d.origemTipo)) {
            this._addError(result, 'origemTipo', 'A origem da transação é obrigatória e deve ser conta bancária ou cartão de crédito.')
        }

        // origemId: obrigatório
        if (!d.origemId || typeof d.origemId !== 'string' || d.origemId.trim().length === 0) {
            this._addError(result, 'origemId', 'A conta bancária ou cartão de crédito de origem é obrigatório.')
        }

        // status: obrigatório, pendente ou efetivada
        // Req 5.1: cartão de crédito sempre pendente; conta bancária pode ser pendente ou efetivada
        if (!d.status || !['pendente', 'efetivada'].includes(d.status)) {
            this._addError(result, 'status', 'O status da transação é obrigatório e deve ser pendente ou efetivada.')
        } else if (d.origemTipo === 'cartao' && d.status !== 'pendente') {
            this._addError(result, 'status', 'Transações de cartão de crédito devem ter status pendente. A efetivação ocorre pelo pagamento da fatura.')
        }

        return result
    },

    // ----------------------------------------------------------
    // Categoria
    // ----------------------------------------------------------

    /**
     * Valida os dados de uma Categoria personalizada antes de criar ou editar.
     * Aplica regra de unicidade case-insensitive: o mesmo nome não pode existir
     * para o mesmo tipo (receita/despesa) considerando todas as categorias (padrão + personalizadas).
     *
     * Req 4.2: nome obrigatório, máximo 50 caracteres, tipo obrigatório.
     * Req 4.3: unicidade case-insensitive por nome+tipo.
     *
     * @param {{ nome?: string, tipo?: string }} data — Dados da categoria sendo criada/editada.
     * @param {string|null} editingId — ID da categoria sendo editada (null para criação).
     *   Usado para excluir o próprio registro da verificação de unicidade.
     * @returns {{ valid: boolean, errors: Record<string, string> }}
     */
    validateCategory(data, editingId = null) {
        const result = { valid: true, errors: {} }
        const d = data ?? {}

        // nome: obrigatório, máximo 50 caracteres
        if (!d.nome || typeof d.nome !== 'string' || d.nome.trim().length === 0) {
            this._addError(result, 'nome', 'O nome da categoria é obrigatório.')
        } else if (d.nome.trim().length > 50) {
            this._addError(result, 'nome', 'O nome da categoria deve ter no máximo 50 caracteres.')
        }

        // tipo: obrigatório, receita ou despesa
        if (!d.tipo || !['receita', 'despesa'].includes(d.tipo)) {
            this._addError(result, 'tipo', 'O tipo da categoria é obrigatório e deve ser receita ou despesa.')
        }

        // Regra de unicidade case-insensitive (Req 4.3)
        // Só verifica quando nome e tipo são válidos
        if (result.valid || (!result.errors.nome && !result.errors.tipo)) {
            const nomeTrimmed = (d.nome ?? '').trim().toLowerCase()
            const tipo = d.tipo

            if (nomeTrimmed && tipo) {
                // Verificar duplicata em categorias padrão
                const duplicatePadrao = CATEGORIAS_PADRAO.some(
                    c => c.tipo === tipo && c.nome.toLowerCase() === nomeTrimmed
                )

                // Verificar duplicata em categorias personalizadas do store
                // (excluindo o próprio registro no caso de edição)
                const duplicateCustom = store.data.categories.some(
                    c => c.tipo === tipo &&
                        c.nome.toLowerCase() === nomeTrimmed &&
                        c.id !== editingId
                )

                if (duplicatePadrao || duplicateCustom) {
                    this._addError(result, 'nome', `Já existe uma categoria de ${tipo === 'receita' ? 'receita' : 'despesa'} com o nome "${d.nome.trim()}".`)
                }
            }
        }

        return result
    },

    // ----------------------------------------------------------
    // Orçamento
    // ----------------------------------------------------------

    /**
     * Valida os dados de um Orçamento antes de criar ou editar.
     * Aplica regra de unicidade: a combinação (categoriaId, mes, ano) deve ser única.
     *
     * Req 6.1: campos obrigatórios e range de valor planejado.
     * Req 6.2: unicidade por (categoriaId + período).
     *
     * @param {{
     *   categoriaId?: string,
     *   tipo?: string,
     *   mes?: number,
     *   ano?: number,
     *   valorPlanejado?: number
     * }} data — Dados do orçamento sendo criado/editado.
     * @param {string|null} editingId — ID do orçamento sendo editado (null para criação).
     *   Usado para excluir o próprio registro da verificação de unicidade.
     * @returns {{ valid: boolean, errors: Record<string, string> }}
     */
    validateBudget(data, editingId = null) {
        const result = { valid: true, errors: {} }
        const d = data ?? {}

        // categoriaId: obrigatório
        if (!d.categoriaId || typeof d.categoriaId !== 'string' || d.categoriaId.trim().length === 0) {
            this._addError(result, 'categoriaId', 'A categoria do orçamento é obrigatória.')
        }

        // tipo: obrigatório, receita ou despesa
        if (!d.tipo || !['receita', 'despesa'].includes(d.tipo)) {
            this._addError(result, 'tipo', 'O tipo do orçamento é obrigatório e deve ser receita ou despesa.')
        }

        // mes: obrigatório, inteiro entre 1 e 12
        if (d.mes === undefined || d.mes === null || d.mes === '') {
            this._addError(result, 'mes', 'O mês do orçamento é obrigatório.')
        } else if (!Number.isInteger(d.mes) || d.mes < 1 || d.mes > 12) {
            this._addError(result, 'mes', 'O mês deve ser um número inteiro entre 1 e 12.')
        }

        // ano: obrigatório, inteiro positivo razoável
        if (d.ano === undefined || d.ano === null || d.ano === '') {
            this._addError(result, 'ano', 'O ano do orçamento é obrigatório.')
        } else if (!Number.isInteger(d.ano) || d.ano < 1900 || d.ano > 2100) {
            this._addError(result, 'ano', 'O ano deve ser um valor válido entre 1900 e 2100.')
        }

        // valorPlanejado: obrigatório, numérico positivo entre 0,01 e 9.999.999,99
        if (d.valorPlanejado === undefined || d.valorPlanejado === null || d.valorPlanejado === '') {
            this._addError(result, 'valorPlanejado', 'O valor planejado é obrigatório.')
        } else if (!this._isNumberInRange(d.valorPlanejado, 0.01, 9999999.99)) {
            this._addError(result, 'valorPlanejado', 'O valor planejado deve ser um número positivo entre R$ 0,01 e R$ 9.999.999,99.')
        }

        // Unicidade: (categoriaId + mes + ano) deve ser única (Req 6.2)
        // Só verifica quando categoriaId, mes e ano são válidos
        if (!result.errors.categoriaId && !result.errors.mes && !result.errors.ano) {
            const duplicate = store.data.budgets.some(
                b => b.categoriaId === d.categoriaId &&
                    b.mes === d.mes &&
                    b.ano === d.ano &&
                    b.id !== editingId
            )
            if (duplicate) {
                this._addError(result, 'categoriaId', `Já existe um orçamento para esta categoria no período ${formatMonthLabel(d.mes, d.ano)}.`)
            }
        }

        return result
    },
}
