/**
 * app.js — CashBuilder SPA
 * Vue 3 via ES Modules nativos (sem build step)
 */
import { createApp, reactive, ref, computed, watch, onMounted, onUnmounted } from './libs/vue.esm-browser.js'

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
// ROTEADOR HASH-BASED
// ============================================================

/**
 * Mapa de rotas da aplicação.
 * Chave: nome da rota (usado na hash da URL, ex.: #dashboard)
 * Valor: nome do componente Vue a ser renderizado (registrado globalmente no app)
 *
 * Req 8.1: navegação client-side sem recarregar a página.
 * Req 8.8: suporte aos botões voltar/avançar do navegador via hashchange.
 */
const ROUTES = Object.freeze({
    welcome: 'WelcomeView',
    dashboard: 'DashboardView',
    accounts: 'AccountsView',
    cards: 'CardsView',
    transactions: 'TransactionsView',
    budget: 'BudgetView',
    reports: 'ReportsView',
    settings: 'SettingsView',
})

/**
 * Rotas que exigem um arquivo de dados aberto.
 * Req 8.1: bloquear acesso a rotas protegidas quando não há arquivo aberto.
 */
const PROTECTED_ROUTES = new Set([
    'dashboard',
    'accounts',
    'cards',
    'transactions',
    'budget',
    'reports',
    'settings',
])

/**
 * Roteador hash-based da aplicação.
 *
 * Utiliza window.location.hash para navegação client-side, garantindo
 * compatibilidade com o protocolo file:// (abertura direta do index.html)
 * e suporte nativo aos botões voltar/avançar do navegador.
 */
const Router = {
    /**
     * Inicializa o roteador:
     * - Sincroniza a rota atual a partir da hash presente na URL.
     * - Registra o listener de hashchange para suporte ao histórico do navegador.
     *
     * Deve ser chamado uma única vez, antes de montar o app Vue.
     */
    init() {
        this._syncFromHash()
        window.addEventListener('hashchange', () => this._syncFromHash())
    },

    /**
     * Navega programaticamente para uma rota.
     * Rotas protegidas são bloqueadas quando não há arquivo aberto.
     *
     * @param {string} route — Chave do mapa ROUTES (ex.: 'dashboard')
     */
    navigate(route) {
        // Rota desconhecida: ignora silenciosamente
        if (!ROUTES[route]) return

        // Req 8.1: bloquear rotas protegidas sem arquivo aberto
        if (PROTECTED_ROUTES.has(route) && !store.isFileOpen) {
            this._setRoute('welcome')
            return
        }

        this._setRoute(route)
    },

    /**
     * Lê a hash atual da URL e atualiza store.currentRoute.
     * Chamado na inicialização e a cada evento hashchange.
     *
     * Req 8.8: sincronizar estado com o histórico do navegador.
     */
    _syncFromHash() {
        const hash = window.location.hash.replace(/^#/, '').trim()
        const route = ROUTES[hash] ? hash : 'welcome'

        // Redireciona para welcome se a rota é protegida e não há arquivo aberto
        if (PROTECTED_ROUTES.has(route) && !store.isFileOpen) {
            this._setRoute('welcome')
            return
        }

        store.currentRoute = route
    },

    /**
     * Atualiza a hash da URL e o estado do store de forma atômica.
     * Evita disparar um evento hashchange redundante ao navegar
     * programaticamente (o browser só dispara hashchange quando a hash muda).
     *
     * @param {string} route — Rota validada
     */
    _setRoute(route) {
        store.currentRoute = route
        // Atualiza a URL sem disparar hashchange desnecessário
        if (window.location.hash !== `#${route}`) {
            window.location.hash = route
        }
    },
}

// ============================================================
// SERVIÇO DE SISTEMA DE ARQUIVOS
// ============================================================

/**
 * FileSystemService — encapsula toda a interação com a File System Access API.
 *
 * É o único ponto de acesso ao sistema de arquivos da aplicação.
 * Gerencia criação, abertura, leitura e gravação do arquivo JSON de dados.
 *
 * Req 1.2, 1.3, 1.6, 1.7, 1.9, 9.6
 */
const FileSystemService = {

    /**
     * Abre o diálogo do SO para criar um novo arquivo JSON.
     * Inicializa o arquivo com o schema vazio e retorna o handle.
     *
     * Req 1.2: inicializar arquivo com arrays vazios para cada entidade.
     * Req 1.9: cancelamento silencioso (retorna null sem lançar erro).
     *
     * @returns {Promise<FileSystemFileHandle|null>} Handle do arquivo criado, ou null se cancelado.
     * @throws {Error} PERMISSION_DENIED se o acesso for negado pelo SO.
     */
    async createNewFile() {
        let handle
        try {
            handle = await window.showSaveFilePicker({
                suggestedName: 'cashbuilder-data.json',
                types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
            })
        } catch (err) {
            if (err.name === 'AbortError') return null
            if (err.name === 'NotAllowedError') {
                throw new Error('PERMISSION_DENIED: Permissão negada para acessar o arquivo.')
            }
            throw err
        }

        const emptyData = this._createEmptySchema()
        await this._writeToHandle(handle, emptyData)
        return handle
    },

    /**
     * Abre o diálogo do SO para selecionar um arquivo JSON existente.
     * Retorna o handle do arquivo selecionado.
     *
     * Req 1.3: carregar arquivo existente via File System Access API.
     * Req 1.9: cancelamento silencioso (retorna null sem lançar erro).
     *
     * @returns {Promise<FileSystemFileHandle|null>} Handle do arquivo selecionado, ou null se cancelado.
     * @throws {Error} PERMISSION_DENIED se o acesso for negado pelo SO.
     */
    async openExistingFile() {
        let handles
        try {
            handles = await window.showOpenFilePicker({
                types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
            })
        } catch (err) {
            if (err.name === 'AbortError') return null
            if (err.name === 'NotAllowedError') {
                throw new Error('PERMISSION_DENIED: Permissão negada para acessar o arquivo.')
            }
            throw err
        }

        return handles[0]
    },

    /**
     * Lê e parseia o conteúdo do arquivo a partir do handle fornecido.
     * Valida o JSON e a conformidade com o schema da aplicação.
     *
     * Req 1.4: exibir erro descritivo para JSON inválido ou schema incompatível.
     * Req 9.1: validar estrutura e tipos antes de exibir dados na interface.
     *
     * @param {FileSystemFileHandle} handle — Handle do arquivo a ser lido.
     * @returns {Promise<Object>} Dados parseados e validados do arquivo.
     * @throws {Error} JSON_INVALID se o arquivo não contiver JSON válido.
     * @throws {Error} SCHEMA_INVALID se o JSON não conformar ao schema esperado.
     * @throws {Error} FILE_NOT_FOUND se o arquivo não existir mais no disco.
     */
    async readFile(handle) {
        let file
        try {
            file = await handle.getFile()
        } catch (err) {
            if (err.name === 'NotFoundError') {
                throw new Error('FILE_NOT_FOUND: O arquivo não foi encontrado no sistema de arquivos.')
            }
            throw err
        }

        const text = await file.text()

        let parsed
        try {
            parsed = JSON.parse(text)
        } catch (e) {
            throw new Error('JSON_INVALID: O arquivo não contém um JSON válido.')
        }

        const validation = this.validateSchema(parsed)
        if (!validation.valid) {
            throw new Error(`SCHEMA_INVALID: ${validation.message}`)
        }

        return parsed
    },

    /**
     * Serializa e grava o estado da aplicação no arquivo.
     * Realiza verificação de sanidade (re-parse) antes de gravar para garantir
     * que o JSON produzido é sintaticamente válido.
     *
     * Req 9.6: abortar gravação se a serialização produzir JSON inválido,
     *          mantendo o arquivo anterior intacto.
     *
     * @param {FileSystemFileHandle} handle — Handle do arquivo de destino.
     * @param {Object} data — Dados da aplicação a serem gravados.
     * @returns {Promise<void>}
     * @throws {Error} Se a serialização produzir JSON inválido (gravação abortada).
     * @throws {Error} PERMISSION_DENIED se o acesso for negado pelo SO.
     * @throws {Error} FILE_NOT_FOUND se o arquivo não existir mais no disco.
     */
    async writeFile(handle, data) {
        const json = JSON.stringify(data, null, 2)

        // Verificação de sanidade: re-parsear para garantir JSON válido antes de gravar.
        // Se falhar, a exceção é propagada e a gravação é abortada (arquivo intacto).
        JSON.parse(json)

        try {
            await this._writeToHandle(handle, data)
        } catch (err) {
            if (err.name === 'NotAllowedError') {
                throw new Error('PERMISSION_DENIED: Permissão negada para acessar o arquivo.')
            }
            if (err.name === 'NotFoundError') {
                throw new Error('FILE_NOT_FOUND: O arquivo não foi encontrado no sistema de arquivos.')
            }
            throw err
        }
    },

    /**
     * Helper privado: cria um writable stream e grava o JSON no handle.
     *
     * @param {FileSystemFileHandle} handle — Handle do arquivo de destino.
     * @param {Object} data — Dados a serem serializados e gravados.
     * @returns {Promise<void>}
     */
    async _writeToHandle(handle, data) {
        const writable = await handle.createWritable()
        await writable.write(JSON.stringify(data, null, 2))
        await writable.close()
    },

    /**
     * Helper privado: retorna o schema vazio inicial da aplicação.
     * Usado ao criar um novo arquivo de dados.
     *
     * Req 1.2: arrays vazios para cada entidade (contas, cartões, transações, categorias, orçamentos).
     *
     * @returns {Object} Objeto com a estrutura raiz do schema e arrays vazios.
     */
    _createEmptySchema() {
        return {
            meta: {
                version: '1.0.0',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            },
            accounts: [],
            cards: [],
            transactions: [],
            categories: [],
            budgets: [],
        }
    },

    /**
     * Valida a estrutura raiz do JSON carregado do arquivo.
     * Verifica se o dado é um objeto não-nulo e se todos os arrays obrigatórios estão presentes.
     *
     * Nota: esta é uma implementação stub — a validação de entidades individuais
     * (_validateAccount, _validateCard, _validateTransaction) será adicionada na tarefa 2.2.
     *
     * Req 1.4, 9.1, 9.2: validar estrutura antes de exibir dados na interface.
     *
     * @param {unknown} data — Dado a ser validado.
     * @returns {{ valid: boolean, message: string }} Resultado da validação.
     */
    validateSchema(data) {
        if (typeof data !== 'object' || data === null) {
            return { valid: false, message: 'Raiz do arquivo deve ser um objeto JSON.' }
        }

        const requiredArrays = ['accounts', 'cards', 'transactions', 'categories', 'budgets']
        for (const key of requiredArrays) {
            if (!Array.isArray(data[key])) {
                return {
                    valid: false,
                    message: `Campo obrigatório ausente ou inválido: "${key}" deve ser um array.`,
                }
            }
        }

        return { valid: true, message: '' }
    },
}

// ============================================================
// SERVIÇO DE NOTIFICAÇÕES
// ============================================================

/**
 * NotificationService — gerencia toasts e notificações de UI.
 *
 * Adiciona mensagens ao array store.notifications, que será consumido
 * pelo componente ToastContainer para exibição visual.
 *
 * Req 1.6: notificar o usuário em caso de falha na gravação.
 * Req 8.5: notificações visíveis por 3–10 segundos.
 */
const NotificationService = {
    /**
     * Exibe uma notificação de erro (vermelho).
     *
     * @param {string} message — Mensagem a ser exibida ao usuário.
     */
    error(message) {
        this._push({ type: 'error', message })
    },

    /**
     * Exibe uma notificação de sucesso (verde).
     *
     * @param {string} message — Mensagem a ser exibida ao usuário.
     */
    success(message) {
        this._push({ type: 'success', message })
    },

    /**
     * Exibe uma notificação informativa (azul).
     *
     * @param {string} message — Mensagem a ser exibida ao usuário.
     */
    info(message) {
        this._push({ type: 'info', message })
    },

    /**
     * Exibe uma notificação de aviso (amarelo).
     *
     * Req 8.5: notificação removida automaticamente após 5 segundos.
     *
     * @param {string} message — Mensagem a ser exibida ao usuário.
     */
    warning(message) {
        this._push({ type: 'warning', message })
    },

    /**
     * Exibe um diálogo de confirmação modal e retorna uma Promise<boolean>.
     *
     * A Promise resolve com `true` se o usuário confirmar, ou `false` se cancelar.
     * O estado `store.confirmDialog` é limpo automaticamente após a resolução.
     *
     * @param {string} message — Mensagem de confirmação exibida no corpo do diálogo.
     * @param {string} [title='Confirmar'] — Título do diálogo.
     * @returns {Promise<boolean>}
     */
    confirm(message, title = 'Confirmar') {
        return new Promise((resolve) => {
            store.confirmDialog = {
                message,
                title,
                resolve: (confirmed) => {
                    store.confirmDialog = null
                    resolve(confirmed)
                },
            }
        })
    },

    /**
     * Adiciona uma notificação ao store e agenda sua remoção automática.
     * Cada notificação recebe um id único para controle de remoção.
     *
     * @param {{ type: string, message: string }} notification
     */
    _push(notification) {
        const id = crypto.randomUUID()
        store.notifications.push({ id, ...notification })

        // Remove automaticamente após 5 segundos (dentro do intervalo 3–10s do Req 8.5)
        setTimeout(() => {
            this._remove(id)
        }, 5000)
    },

    /**
     * Remove uma notificação do store pelo seu id.
     *
     * @param {string} id — Identificador único da notificação.
     */
    _remove(id) {
        const index = store.notifications.findIndex(n => n.id === id)
        if (index !== -1) {
            store.notifications.splice(index, 1)
        }
    },
}

// ============================================================
// SERVIÇO DE VALIDAÇÃO DE FORMULÁRIOS
// ============================================================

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
const ValidationService = {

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

// ============================================================
// SERVIÇO DE CÁLCULOS FINANCEIROS
// ============================================================

/**
 * CalculationService — centraliza toda a lógica de cálculo financeiro da aplicação.
 *
 * Todos os métodos são funções puras em relação às transações recebidas como parâmetro,
 * exceto onde explicitamente necessário acessar `store` para dados de referência
 * (ex.: saldoInicial de contas e nome de categorias).
 *
 * Req 2.4: saldo efetivado e projetado de contas bancárias.
 * Req 3.5, 3.6: período de faturamento e limite disponível do cartão.
 * Req 6.3: valor realizado de orçamento por categoria e período.
 * Req 7.1, 7.2, 7.5, 7.6, 7.7: dados para relatórios e gráficos.
 * Req 10.3, 10.7: inclusão de pendentes no balanço e saldo projetado.
 */
const CalculationService = {

    // ----------------------------------------------------------
    // Contas Bancárias
    // ----------------------------------------------------------

    /**
     * Calcula o saldo efetivado de uma conta bancária.
     * Considera apenas transações com status === 'efetivada' vinculadas à conta.
     * Fórmula: saldoInicial + Σ receitas efetivadas − Σ despesas efetivadas
     *
     * Req 2.4: saldo atual = saldoInicial + receitas efetivadas − despesas efetivadas.
     * Req 10.3: transações pendentes NÃO entram no saldo efetivado.
     * Req 10.7: saldo efetivado exibido de forma distinguível do saldo projetado.
     *
     * @param {string} accountId — ID da conta bancária.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Saldo efetivado da conta.
     */
    getAccountBalance(accountId, transactions) {
        const account = store.data.accounts.find(a => a.id === accountId)
        if (!account) return 0

        const accountTxs = transactions.filter(
            t => t.origemTipo === 'conta' && t.origemId === accountId && t.status === 'efetivada'
        )

        return accountTxs.reduce((acc, t) => {
            return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
        }, account.saldoInicial)
    },

    /**
     * Calcula o saldo projetado de uma conta bancária.
     * Inclui transações pendentes e efetivadas vinculadas à conta.
     * Fórmula: saldoInicial + Σ todas as receitas − Σ todas as despesas
     *
     * Req 10.7: saldo projetado considera também as transações pendentes.
     *
     * @param {string} accountId — ID da conta bancária.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Saldo projetado da conta.
     */
    getAccountProjectedBalance(accountId, transactions) {
        const account = store.data.accounts.find(a => a.id === accountId)
        if (!account) return 0

        const accountTxs = transactions.filter(
            t => t.origemTipo === 'conta' && t.origemId === accountId
        )

        return accountTxs.reduce((acc, t) => {
            return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
        }, account.saldoInicial)
    },

    // ----------------------------------------------------------
    // Cartões de Crédito
    // ----------------------------------------------------------

    /**
     * Retorna o período de faturamento que contém a data de referência.
     *
     * Regra: o período começa no dia seguinte ao diaFechamento do mês anterior
     * e termina no diaFechamento do mês corrente (em relação à data de referência).
     *
     * Exemplo: diaFechamento=3, referência=2024-01-15
     *   → { start: 2023-12-04, end: 2024-01-03 }
     *
     * Exemplo: diaFechamento=3, referência=2024-01-02 (antes do fechamento)
     *   → { start: 2023-11-04, end: 2023-12-03 }
     *
     * Req 3.5: período = dia seguinte ao fechamento anterior até o fechamento corrente.
     *
     * @param {{ diaFechamento: number }} card — Dados do cartão de crédito.
     * @param {Date|string} referenceDate — Data de referência para determinar o período.
     * @returns {{ start: Date, end: Date }} Período de faturamento calculado.
     */
    getCardInvoicePeriod(card, referenceDate) {
        const ref = new Date(referenceDate)
        const day = ref.getDate()
        const month = ref.getMonth()   // 0-indexed
        const year = ref.getFullYear()
        const closing = card.diaFechamento

        let endDate, startDate

        if (day <= closing) {
            // Ainda dentro do período que fecha neste mês
            endDate = new Date(year, month, closing)
            startDate = new Date(year, month - 1, closing + 1)
        } else {
            // Já passou o fechamento — período que fecha no próximo mês
            endDate = new Date(year, month + 1, closing)
            startDate = new Date(year, month, closing + 1)
        }

        return { start: startDate, end: endDate }
    },

    /**
     * Calcula o total de despesas de um cartão em um período de faturamento.
     * Considera apenas transações do tipo 'despesa' com origemTipo === 'cartao'.
     *
     * Req 3.5: total da fatura = soma das despesas do cartão no período.
     *
     * @param {string} cardId — ID do cartão de crédito.
     * @param {{ start: Date, end: Date }} period — Período de faturamento.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Total de despesas do cartão no período.
     */
    getCardInvoiceTotal(cardId, period, transactions) {
        return transactions
            .filter(t => {
                if (t.origemTipo !== 'cartao' || t.origemId !== cardId || t.tipo !== 'despesa') return false
                const txDate = new Date(t.data)
                // Normaliza para comparação apenas por data (sem horas)
                const txDay = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate())
                const startDay = new Date(period.start.getFullYear(), period.start.getMonth(), period.start.getDate())
                const endDay = new Date(period.end.getFullYear(), period.end.getMonth(), period.end.getDate())
                return txDay >= startDay && txDay <= endDay
            })
            .reduce((sum, t) => sum + t.valor, 0)
    },

    /**
     * Calcula o limite disponível de um cartão de crédito.
     * Considera o período de faturamento corrente (baseado na data atual).
     * Fórmula: limite − total da fatura corrente
     *
     * Req 3.6: limite disponível = limite − total de despesas (pendentes + efetivadas) do período corrente.
     *
     * @param {{ id: string, limite: number, diaFechamento: number }} card — Dados do cartão.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Limite disponível do cartão.
     */
    getCardAvailableLimit(card, transactions) {
        const period = this.getCardInvoicePeriod(card, new Date())
        const total = this.getCardInvoiceTotal(card.id, period, transactions)
        return card.limite - total
    },

    // ----------------------------------------------------------
    // Transações por Período
    // ----------------------------------------------------------

    /**
     * Retorna todas as transações de um determinado mês/ano.
     * O parâmetro `month` é 1-indexed (1 = janeiro, 12 = dezembro).
     *
     * Req 7.1: base para relatórios de fluxo de caixa por período.
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @returns {Array} Transações do período informado.
     */
    getTransactionsByPeriod(transactions, month, year) {
        return transactions.filter(t => {
            const txDate = new Date(t.data)
            return txDate.getMonth() + 1 === month && txDate.getFullYear() === year
        })
    },

    /**
     * Calcula os totais de receitas, despesas e saldo líquido de um período.
     * Inclui transações pendentes e efetivadas.
     *
     * Req 5.9, 7.1: total receitas, total despesas e saldo líquido do período.
     * Req 10.8: pendentes e efetivadas entram no cálculo do balanço.
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @returns {{ income: number, expense: number, net: number }}
     */
    getPeriodTotals(transactions, month, year) {
        const periodTxs = this.getTransactionsByPeriod(transactions, month, year)

        const income = periodTxs
            .filter(t => t.tipo === 'receita')
            .reduce((sum, t) => sum + t.valor, 0)

        const expense = periodTxs
            .filter(t => t.tipo === 'despesa')
            .reduce((sum, t) => sum + t.valor, 0)

        return { income, expense, net: income - expense }
    },

    // ----------------------------------------------------------
    // Orçamento
    // ----------------------------------------------------------

    /**
     * Calcula o valor realizado de uma categoria em um período.
     * Soma todas as transações (pendentes + efetivadas) da categoria no mês/ano.
     *
     * Req 6.3: valor realizado = soma de todas as transações da categoria no período.
     * Req 10.8: inclui transações pendentes e efetivadas.
     *
     * @param {string} categoryId — ID da categoria.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @param {Array} transactions — Array completo de transações.
     * @returns {number} Valor total realizado para a categoria no período.
     */
    getBudgetRealized(categoryId, month, year, transactions) {
        return transactions
            .filter(t => {
                if (t.categoriaId !== categoryId) return false
                const txDate = new Date(t.data)
                return txDate.getMonth() + 1 === month && txDate.getFullYear() === year
            })
            .reduce((sum, t) => sum + t.valor, 0)
    },

    // ----------------------------------------------------------
    // Relatórios
    // ----------------------------------------------------------

    /**
     * Retorna dados de receitas, despesas, saldo líquido e patrimônio total
     * para cada um dos últimos 12 meses (do mais antigo ao mais recente).
     *
     * O totalBalance de cada mês é calculado somando o saldoInicial de todas as contas
     * com todas as transações efetivadas até o último dia daquele mês.
     *
     * Req 7.2: evolução patrimonial dos últimos 12 meses.
     * Req 7.6: dados para o gráfico de barras receitas vs despesas (12 meses).
     * Req 7.7: dados para o gráfico de linha de saldo líquido (12 meses).
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {Array} accounts — Array de contas bancárias.
     * @returns {Array<{ month: number, year: number, label: string, income: number, expense: number, net: number, totalBalance: number }>}
     */
    getLast12MonthsData(transactions, accounts) {
        const months = getLast12Months()

        return months.map(({ mes, ano }) => {
            const { income, expense, net } = this.getPeriodTotals(transactions, mes, ano)

            // Patrimônio total: saldoInicial de cada conta + todas as transações
            // efetivadas de conta com data até o último dia deste mês
            const lastDayOfMonth = new Date(ano, mes, 0) // dia 0 do mês seguinte = último dia do mês atual
            const totalBalance = (accounts ?? []).reduce((sum, account) => {
                const txsUpToMonth = transactions.filter(t => {
                    if (t.origemTipo !== 'conta' || t.origemId !== account.id) return false
                    if (t.status !== 'efetivada') return false
                    const txDate = new Date(t.data)
                    return txDate <= lastDayOfMonth
                })
                const accountBalance = txsUpToMonth.reduce((acc, t) => {
                    return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
                }, account.saldoInicial)
                return sum + accountBalance
            }, 0)

            return {
                month: mes,
                year: ano,
                label: formatMonthLabel(mes, ano),
                income,
                expense,
                net,
                totalBalance,
            }
        })
    },

    /**
     * Retorna a distribuição de despesas por categoria em um período,
     * ordenada do maior para o menor gasto, com percentual de cada categoria.
     *
     * A busca pelo nome da categoria prioriza CATEGORIAS_PADRAO e depois
     * as categorias personalizadas do store.
     *
     * Req 7.1: fluxo de caixa agrupado por categoria.
     * Req 7.5: dados para gráfico de pizza de despesas por categoria.
     *
     * @param {Array} transactions — Array completo de transações.
     * @param {number} month — Mês desejado (1–12).
     * @param {number} year — Ano desejado.
     * @returns {Array<{ categoryId: string, categoryName: string, total: number, percentage: number }>}
     */
    getExpensesByCategory(transactions, month, year) {
        const periodTxs = this.getTransactionsByPeriod(transactions, month, year)
        const expenseTxs = periodTxs.filter(t => t.tipo === 'despesa')

        // Agrupa por categoria
        const totalsMap = expenseTxs.reduce((map, t) => {
            map[t.categoriaId] = (map[t.categoriaId] ?? 0) + t.valor
            return map
        }, {})

        const grandTotal = Object.values(totalsMap).reduce((sum, v) => sum + v, 0)

        // Constrói o array de resultado com o nome da categoria
        const allCategories = [
            ...CATEGORIAS_PADRAO,
            ...store.data.categories,
        ]

        const result = Object.entries(totalsMap).map(([categoryId, total]) => {
            const category = allCategories.find(c => c.id === categoryId)
            const categoryName = category ? category.nome : categoryId

            return {
                categoryId,
                categoryName,
                total,
                percentage: grandTotal > 0 ? (total / grandTotal) * 100 : 0,
            }
        })

        // Ordena do maior para o menor gasto
        result.sort((a, b) => b.total - a.total)

        return result
    },
}

// ============================================================
// AUTO-SAVE COM DEBOUNCE
// ============================================================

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
function scheduleAutoSave() {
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

// ============================================================
// COMPONENTES VUE 3
// ============================================================

/**
 * NavBar — barra de navegação principal da aplicação.
 *
 * Renderizada apenas quando store.isFileOpen === true.
 * Exibe links de navegação para todas as seções protegidas e um indicador
 * de salvamento (spinner) quando store.isSaving === true.
 *
 * Req 8.1: navegação client-side entre seções sem recarregar a página.
 * Req 8.5: indicador visual de estado de salvamento.
 */
const NavBar = {
    setup() {
        const navLinks = [
            { route: 'dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
            { route: 'accounts', label: 'Contas', icon: 'bi-bank' },
            { route: 'cards', label: 'Cartões', icon: 'bi-credit-card' },
            { route: 'transactions', label: 'Transações', icon: 'bi-arrow-left-right' },
            { route: 'budget', label: 'Orçamento', icon: 'bi-pie-chart' },
            { route: 'reports', label: 'Relatórios', icon: 'bi-bar-chart-line' },
            { route: 'settings', label: 'Configurações', icon: 'bi-gear' },
        ]

        const currentRoute = computed(() => store.currentRoute)
        const isSaving = computed(() => store.isSaving)

        function navigate(route) {
            Router.navigate(route)
            // Fecha o menu mobile após navegação
            const navCollapse = document.getElementById('navbarMain')
            if (navCollapse && navCollapse.classList.contains('show')) {
                const bsCollapse = bootstrap.Collapse.getInstance(navCollapse)
                if (bsCollapse) bsCollapse.hide()
            }
        }

        function isActive(route) {
            return currentRoute.value === route
        }

        return { navLinks, currentRoute, isSaving, navigate, isActive }
    },

    template: `
        <nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow-sm">
            <div class="container-fluid">
                <a class="navbar-brand fw-bold d-flex align-items-center gap-2" href="#dashboard" @click.prevent="navigate('dashboard')">
                    <i class="bi bi-cash-stack fs-5"></i>
                    CashBuilder
                </a>

                <div class="d-flex align-items-center gap-2 order-lg-last">
                    <!-- Indicador de salvamento -->
                    <span v-if="isSaving" class="text-light d-flex align-items-center gap-1 small">
                        <span class="spinner-border spinner-border-sm" role="status" aria-label="Salvando..."></span>
                        <span class="d-none d-sm-inline">Salvando...</span>
                    </span>

                    <!-- Botão hamburger (mobile) -->
                    <button
                        class="navbar-toggler"
                        type="button"
                        data-bs-toggle="collapse"
                        data-bs-target="#navbarMain"
                        aria-controls="navbarMain"
                        aria-expanded="false"
                        aria-label="Alternar navegação"
                    >
                        <span class="navbar-toggler-icon"></span>
                    </button>
                </div>

                <div class="collapse navbar-collapse" id="navbarMain">
                    <ul class="navbar-nav me-auto mb-2 mb-lg-0">
                        <li v-for="link in navLinks" :key="link.route" class="nav-item">
                            <a
                                class="nav-link d-flex align-items-center gap-1"
                                :class="{ active: isActive(link.route) }"
                                :href="'#' + link.route"
                                @click.prevent="navigate(link.route)"
                            >
                                <i :class="['bi', link.icon]"></i>
                                {{ link.label }}
                            </a>
                        </li>
                    </ul>
                </div>
            </div>
        </nav>
    `,
}

/**
 * RouterView — componente dinâmico que renderiza a view correspondente à rota atual.
 *
 * Resolve o componente atual a partir de Router.currentRoute.value consultando
 * o mapa ROUTES e renderiza com <component :is="...">. Cada view é registrada
 * globalmente no app Vue e referenciada pelo nome em ROUTES.
 *
 * Req 8.1: renderização dinâmica da view ativa sem recarregar a página.
 */
const RouterView = {
    setup() {
        const currentComponent = computed(() => {
            const routeName = store.currentRoute
            return ROUTES[routeName] ?? ROUTES['welcome']
        })

        return { currentComponent }
    },

    template: `<component :is="currentComponent" />`,
}

/**
 * ToastContainer — exibe notificações em pilha no canto superior direito.
 *
 * Consome store.notifications (array de { id, type, message }).
 * A remoção automática após 5s é gerenciada pelo NotificationService._push(),
 * aqui apenas o dismiss manual é implementado.
 *
 * Req 8.5: notificações visíveis entre 3 e 10 segundos, não sobrepostas por outros elementos.
 */
const ToastContainer = {
    setup() {
        const notifications = computed(() => store.notifications)

        function dismiss(id) {
            const index = store.notifications.findIndex(n => n.id === id)
            if (index !== -1) {
                store.notifications.splice(index, 1)
            }
        }

        function toastClass(type) {
            switch (type) {
                case 'success': return 'text-bg-success'
                case 'error': return 'text-bg-danger'
                case 'warning': return 'text-bg-warning'
                case 'info': return 'text-bg-info'
                default: return 'text-bg-secondary'
            }
        }

        function toastIcon(type) {
            switch (type) {
                case 'success': return 'bi-check-circle-fill'
                case 'error': return 'bi-x-circle-fill'
                case 'warning': return 'bi-exclamation-triangle-fill'
                case 'info': return 'bi-info-circle-fill'
                default: return 'bi-bell-fill'
            }
        }

        return { notifications, dismiss, toastClass, toastIcon }
    },

    template: `
        <div
            class="toast-container position-fixed bottom-0 end-0 p-3"
            style="z-index: 1100;"
            aria-live="polite"
            aria-atomic="false"
        >
            <div
                v-for="notification in notifications"
                :key="notification.id"
                class="toast show d-flex align-items-center border-0 mb-2"
                :class="toastClass(notification.type)"
                role="alert"
                aria-live="assertive"
                aria-atomic="true"
            >
                <div class="toast-body d-flex align-items-center gap-2">
                    <i :class="['bi', toastIcon(notification.type), 'flex-shrink-0']"></i>
                    <span>{{ notification.message }}</span>
                </div>
                <button
                    type="button"
                    class="btn-close btn-close-white me-2 m-auto ms-auto"
                    :aria-label="'Fechar notificação: ' + notification.message"
                    @click="dismiss(notification.id)"
                ></button>
            </div>
        </div>
    `,
}

/**
 * ConfirmDialog — diálogo de confirmação modal controlado por store.confirmDialog.
 *
 * Quando store.confirmDialog não é null, exibe um modal Bootstrap com a mensagem
 * e título definidos. Os botões "Confirmar" e "Cancelar" resolvem a Promise exposta
 * via store.confirmDialog.resolve(boolean).
 *
 * A instância do Bootstrap Modal é criada uma vez em onMounted e controlada
 * programaticamente via watch em store.confirmDialog para garantir reatividade.
 *
 * Req 8.5: modal não sobreposto por outros elementos interativos.
 */
const ConfirmDialog = {
    setup() {
        const modalEl = ref(null)
        let modalInstance = null

        const dialogState = computed(() => store.confirmDialog)

        onMounted(() => {
            if (modalEl.value) {
                modalInstance = new bootstrap.Modal(modalEl.value, {
                    backdrop: 'static',
                    keyboard: false,
                })
            }
        })

        onUnmounted(() => {
            if (modalInstance) {
                modalInstance.dispose()
                modalInstance = null
            }
        })

        watch(dialogState, (newVal) => {
            if (!modalInstance) return
            if (newVal !== null) {
                modalInstance.show()
            } else {
                modalInstance.hide()
            }
        })

        function confirm() {
            if (store.confirmDialog) {
                store.confirmDialog.resolve(true)
                store.confirmDialog = null
            }
        }

        function cancel() {
            if (store.confirmDialog) {
                store.confirmDialog.resolve(false)
                store.confirmDialog = null
            }
        }

        return { modalEl, dialogState, confirm, cancel }
    },

    template: `
        <div
            ref="modalEl"
            class="modal fade"
            tabindex="-1"
            role="dialog"
            aria-labelledby="confirmDialogTitle"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title" id="confirmDialogTitle">
                            {{ dialogState?.title ?? 'Confirmar' }}
                        </h5>
                        <button
                            type="button"
                            class="btn-close"
                            aria-label="Fechar"
                            @click="cancel"
                        ></button>
                    </div>
                    <div class="modal-body">
                        <p class="mb-0">{{ dialogState?.message }}</p>
                    </div>
                    <div class="modal-footer">
                        <button
                            type="button"
                            class="btn btn-secondary"
                            @click="cancel"
                        >
                            <i class="bi bi-x-lg me-1"></i>
                            Cancelar
                        </button>
                        <button
                            type="button"
                            class="btn btn-primary"
                            @click="confirm"
                        >
                            <i class="bi bi-check-lg me-1"></i>
                            Confirmar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `,
}

// ============================================================
// COMPONENTES REUTILIZÁVEIS DE FORMULÁRIO
// ============================================================

/**
 * CurrencyInput — campo de entrada monetária com formatação em R$.
 *
 * Comportamento:
 * - Exibe o valor formatado em R$ 1.234,56 quando o campo perde o foco.
 * - Exibe o valor numérico bruto quando o campo recebe foco (para edição fácil).
 * - Emite `update:modelValue` com o valor numérico parseado.
 * - Valida o range configurável via props `min` e `max`.
 * - Exibe mensagem de validação abaixo do campo quando fora do range.
 *
 * Props:
 *   modelValue {number}  — valor numérico (v-model)
 *   label      {string}  — rótulo do campo
 *   id         {string}  — atributo id do input
 *   min        {number}  — valor mínimo permitido (padrão: 0.01)
 *   max        {number}  — valor máximo permitido (padrão: 9999999.99)
 *   required   {boolean} — campo obrigatório
 *   disabled   {boolean} — campo desabilitado
 *
 * Req 8.7: formatação monetária no padrão brasileiro (R$ 1.234,56).
 */
const CurrencyInput = {
    props: {
        modelValue: {
            type: Number,
            default: null,
        },
        label: {
            type: String,
            default: '',
        },
        id: {
            type: String,
            default: () => `currency-input-${crypto.randomUUID().slice(0, 8)}`,
        },
        min: {
            type: Number,
            default: 0.01,
        },
        max: {
            type: Number,
            default: 9999999.99,
        },
        required: {
            type: Boolean,
            default: false,
        },
        disabled: {
            type: Boolean,
            default: false,
        },
    },

    emits: ['update:modelValue'],

    setup(props, { emit }) {
        // Controla o texto exibido no input
        const displayValue = ref('')
        // Controla se o campo está em modo edição (foco ativo)
        const isFocused = ref(false)
        // Mensagem de validação de range
        const validationError = ref('')

        /**
         * Parseia uma string que pode estar no formato brasileiro (1.234,56)
         * ou no formato numérico simples (1234.56), retornando um number.
         * Retorna NaN se a string não representar um número válido.
         *
         * @param {string} str
         * @returns {number}
         */
        function parseInput(str) {
            if (!str || str.trim() === '') return NaN
            // Remove espaços e o símbolo R$
            let cleaned = str.replace(/R\$\s?/g, '').trim()
            // Detecta formato brasileiro: ponto como separador de milhar, vírgula como decimal
            // Ex.: "1.234,56" ou "1234,56"
            if (/^\d{1,3}(\.\d{3})*(,\d{0,2})?$/.test(cleaned)) {
                cleaned = cleaned.replace(/\./g, '').replace(',', '.')
            } else {
                // Tenta formato com vírgula simples como decimal: "1234,56"
                cleaned = cleaned.replace(',', '.')
            }
            const parsed = parseFloat(cleaned)
            return parsed
        }

        /**
         * Valida se o valor numérico está dentro do range [min, max].
         * Atualiza validationError reativamente.
         *
         * @param {number} value
         */
        function validateRange(value) {
            if (isNaN(value) || value === null) {
                validationError.value = ''
                return
            }
            if (value < props.min || value > props.max) {
                validationError.value = `O valor deve estar entre ${formatCurrency(props.min)} e ${formatCurrency(props.max)}.`
            } else {
                validationError.value = ''
            }
        }

        // Sincroniza displayValue quando modelValue muda externamente
        watch(
            () => props.modelValue,
            (newVal) => {
                // Só atualiza se o campo não estiver em foco (evita sobrescrever digitação)
                if (!isFocused.value) {
                    if (newVal === null || newVal === undefined || isNaN(newVal)) {
                        displayValue.value = ''
                    } else {
                        displayValue.value = formatCurrency(newVal)
                    }
                }
            },
            { immediate: true }
        )

        function onFocus() {
            isFocused.value = true
            // Mostra o valor numérico bruto para facilitar a edição
            const currentValue = parseInput(displayValue.value)
            if (!isNaN(currentValue)) {
                // Usa vírgula como separador decimal (padrão pt-BR para edição)
                displayValue.value = String(currentValue).replace('.', ',')
            } else {
                displayValue.value = ''
            }
        }

        function onBlur() {
            isFocused.value = false
            const parsed = parseInput(displayValue.value)

            if (displayValue.value.trim() === '' || isNaN(parsed)) {
                displayValue.value = ''
                validationError.value = ''
                emit('update:modelValue', null)
                return
            }

            // Arredonda para 2 casas decimais para evitar imprecisões de ponto flutuante
            const rounded = Math.round(parsed * 100) / 100
            validateRange(rounded)
            displayValue.value = formatCurrency(rounded)
            emit('update:modelValue', rounded)
        }

        function onInput(event) {
            // Permite apenas dígitos, vírgula e ponto durante a digitação
            displayValue.value = event.target.value
        }

        const inputId = computed(() => props.id)
        const errorId = computed(() => `${props.id}-error`)
        const hasError = computed(() => validationError.value !== '')

        return {
            displayValue,
            validationError,
            hasError,
            inputId,
            errorId,
            onFocus,
            onBlur,
            onInput,
        }
    },

    template: `
        <div class="mb-3">
            <label
                v-if="label"
                :for="inputId"
                class="form-label"
            >
                {{ label }}
                <span v-if="required" class="text-danger ms-1" aria-hidden="true">*</span>
            </label>
            <div class="input-group" :class="{ 'has-validation': hasError }">
                <span class="input-group-text">R$</span>
                <input
                    :id="inputId"
                    type="text"
                    inputmode="decimal"
                    class="form-control"
                    :class="{ 'is-invalid': hasError }"
                    :value="displayValue"
                    :required="required"
                    :disabled="disabled"
                    :aria-describedby="hasError ? errorId : undefined"
                    :aria-invalid="hasError ? 'true' : undefined"
                    placeholder="0,00"
                    @focus="onFocus"
                    @blur="onBlur"
                    @input="onInput"
                />
                <div
                    v-if="hasError"
                    :id="errorId"
                    class="invalid-feedback"
                    role="alert"
                >
                    {{ validationError }}
                </div>
            </div>
        </div>
    `,
}

/**
 * DateInput — campo de entrada de data com máscara DD/MM/AAAA.
 *
 * Comportamento:
 * - Aceita entrada do usuário no formato DD/MM/AAAA.
 * - Aplica máscara automática enquanto o usuário digita (insere '/' nas posições corretas).
 * - Valida semanticamente a data (ex.: rejeita 31/02/2024).
 * - Armazena e emite o valor no formato ISO YYYY-MM-DD (formato interno).
 * - Exibe mensagem de erro abaixo do campo se a data for inválida.
 * - Aceita `modelValue` no formato YYYY-MM-DD via v-model.
 *
 * Props:
 *   modelValue {string}  — data no formato YYYY-MM-DD (v-model)
 *   label      {string}  — rótulo do campo
 *   id         {string}  — atributo id do input
 *   required   {boolean} — campo obrigatório
 *   disabled   {boolean} — campo desabilitado
 *
 * Req 8.7: datas exibidas no formato DD/MM/AAAA.
 * Req 5.2: rejeitar datas semanticamente inválidas.
 */
const DateInput = {
    props: {
        modelValue: {
            type: String,
            default: '',
        },
        label: {
            type: String,
            default: '',
        },
        id: {
            type: String,
            default: () => `date-input-${crypto.randomUUID().slice(0, 8)}`,
        },
        required: {
            type: Boolean,
            default: false,
        },
        disabled: {
            type: Boolean,
            default: false,
        },
    },

    emits: ['update:modelValue'],

    setup(props, { emit }) {
        // O texto exibido ao usuário no formato DD/MM/AAAA
        const displayValue = ref('')
        // Mensagem de erro de validação
        const validationError = ref('')

        /**
         * Verifica se uma data no formato DD/MM/AAAA é semanticamente válida.
         * Reutiliza a lógica do ValidationService._isValidDate para consistência.
         *
         * @param {string} ddmmyyyy
         * @returns {boolean}
         */
        function isValidDate(ddmmyyyy) {
            if (!ddmmyyyy || typeof ddmmyyyy !== 'string') return false
            const match = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
            if (!match) return false

            const day = parseInt(match[1], 10)
            const month = parseInt(match[2], 10)
            const year = parseInt(match[3], 10)

            if (month < 1 || month > 12) return false

            // Usa overflow do construtor Date para detectar datas inválidas
            const date = new Date(year, month - 1, day)
            return (
                date.getFullYear() === year &&
                date.getMonth() === month - 1 &&
                date.getDate() === day
            )
        }

        /**
         * Aplica a máscara DD/MM/AAAA sobre uma string de dígitos brutos.
         * Insere '/' automaticamente após o dia (posição 2) e o mês (posição 4).
         *
         * @param {string} digits — String contendo apenas dígitos
         * @returns {string} String com a máscara aplicada
         */
        function applyMask(digits) {
            // Limita a 8 dígitos (DDMMAAAA)
            const d = digits.slice(0, 8)
            if (d.length <= 2) return d
            if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
            return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
        }

        // Sincroniza displayValue quando modelValue (YYYY-MM-DD) muda externamente
        watch(
            () => props.modelValue,
            (newVal) => {
                if (!newVal || typeof newVal !== 'string') {
                    displayValue.value = ''
                    return
                }
                // Converte YYYY-MM-DD para DD/MM/AAAA
                const converted = formatDate(newVal)
                // Só atualiza se o valor exibido for diferente (evita loop)
                if (converted !== displayValue.value) {
                    displayValue.value = converted
                }
            },
            { immediate: true }
        )

        function onInput(event) {
            const rawInput = event.target.value
            // Extrai apenas dígitos do que foi digitado
            const digitsOnly = rawInput.replace(/\D/g, '')
            const masked = applyMask(digitsOnly)

            displayValue.value = masked
            // Força a atualização do DOM de forma imperativa para que o cursor não salte
            event.target.value = masked

            // Valida e emite apenas quando a data está completa (10 chars: DD/MM/AAAA)
            if (masked.length === 10) {
                if (isValidDate(masked)) {
                    validationError.value = ''
                    emit('update:modelValue', parseDate(masked))
                } else {
                    validationError.value = 'Data inválida. Verifique se o dia, mês e ano existem no calendário.'
                    emit('update:modelValue', '')
                }
            } else {
                // Data incompleta — limpa o erro e emite string vazia
                validationError.value = ''
                emit('update:modelValue', '')
            }
        }

        function onBlur() {
            // Na perda de foco, valida novamente se há algo digitado mas incompleto
            if (displayValue.value.length > 0 && displayValue.value.length < 10) {
                validationError.value = 'Data incompleta. Use o formato DD/MM/AAAA.'
                emit('update:modelValue', '')
            }
        }

        const inputId = computed(() => props.id)
        const errorId = computed(() => `${props.id}-error`)
        const hasError = computed(() => validationError.value !== '')

        return {
            displayValue,
            validationError,
            hasError,
            inputId,
            errorId,
            onInput,
            onBlur,
        }
    },

    template: `
        <div class="mb-3">
            <label
                v-if="label"
                :for="inputId"
                class="form-label"
            >
                {{ label }}
                <span v-if="required" class="text-danger ms-1" aria-hidden="true">*</span>
            </label>
            <input
                :id="inputId"
                type="text"
                inputmode="numeric"
                class="form-control"
                :class="{ 'is-invalid': hasError }"
                :value="displayValue"
                :required="required"
                :disabled="disabled"
                :aria-describedby="hasError ? errorId : undefined"
                :aria-invalid="hasError ? 'true' : undefined"
                maxlength="10"
                placeholder="DD/MM/AAAA"
                autocomplete="off"
                @input="onInput"
                @blur="onBlur"
            />
            <div
                v-if="hasError"
                :id="errorId"
                class="invalid-feedback"
                role="alert"
            >
                {{ validationError }}
            </div>
        </div>
    `,
}

/**
 * ChartWrapper — encapsula o ciclo de vida de uma instância Chart.js em um componente Vue 3.
 *
 * Responsabilidades:
 * - Cria a instância Chart.js sobre o <canvas> após o componente ser montado (onMounted).
 * - Atualiza o gráfico de forma reativa via watch profundo nos dados recebidos via prop.
 * - Destrói a instância Chart.js quando o componente é desmontado (onUnmounted),
 *   evitando memory leaks.
 *
 * Props:
 *   type    {string} — Tipo do gráfico Chart.js (ex.: 'bar', 'pie', 'line').
 *   data    {Object} — Objeto de dados Chart.js ({ labels, datasets }).
 *   options {Object} — Opções adicionais do Chart.js (mescladas com as padrão).
 *
 * Configurações padrão aplicadas:
 * - responsive: true, maintainAspectRatio: false
 * - Legenda posicionada na parte inferior (plugins.legend.position: 'bottom')
 * - Tooltip formatado com formatCurrency (plugins.tooltip.callbacks.label)
 * - As `options` recebidas via prop sobrepõem as configurações padrão via spread.
 *
 * Req 7.5: gráfico de pizza de despesas por categoria com tooltips formatados.
 * Req 7.6: gráfico de barras de receitas vs despesas (12 meses) com tooltips.
 * Req 7.7: gráfico de linha de evolução do saldo líquido com tooltips.
 */
const ChartWrapper = {
    props: ['type', 'data', 'options'],

    template: `<canvas ref="canvas"></canvas>`,

    setup(props) {
        const canvas = ref(null)
        /** @type {import('chart.js').Chart|null} */
        let chartInstance = null

        onMounted(() => {
            // Chart é exposto como global UMD pelo script carregado antes do módulo ES
            chartInstance = new Chart(canvas.value, {
                type: props.type,
                data: props.data,
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                        },
                        tooltip: {
                            callbacks: {
                                /**
                                 * Formata o label do tooltip no padrão monetário brasileiro.
                                 * ctx.parsed.y é usado para gráficos cartesianos (bar, line);
                                 * ctx.parsed é o valor direto para gráficos radiais (pie, doughnut).
                                 *
                                 * @param {import('chart.js').TooltipItem} ctx
                                 * @returns {string}
                                 */
                                label: (ctx) => formatCurrency(ctx.parsed.y ?? ctx.parsed),
                            },
                        },
                    },
                    // As opções específicas do gráfico sobrepõem as configurações padrão acima
                    ...props.options,
                },
            })
        })

        // Observa mudanças profundas nos dados e atualiza o gráfico de forma incremental,
        // evitando a destruição e recriação custosa da instância Chart.js.
        watch(
            () => props.data,
            (newData) => {
                if (chartInstance) {
                    chartInstance.data = newData
                    chartInstance.update()
                }
            },
            { deep: true }
        )

        // Garante que a instância Chart.js seja destruída ao desmontar o componente,
        // liberando os event listeners internos e evitando memory leaks.
        onUnmounted(() => {
            if (chartInstance) {
                chartInstance.destroy()
                chartInstance = null
            }
        })

        return { canvas }
    },
}

// ============================================================
// VIEWS PLACEHOLDER (serão substituídas nas próximas tarefas)
// ============================================================

/**
 * WelcomeView — tela de boas-vindas exibida antes de abrir um arquivo.
 * Req 1.1: exibir opções de criar novo arquivo ou abrir existente.
 */
const WelcomeView = {
    template: `
        <div class="container py-5 text-center">
            <div class="row justify-content-center">
                <div class="col-12 col-md-8 col-lg-6">
                    <i class="bi bi-cash-stack display-1 text-primary mb-4"></i>
                    <h1 class="display-5 fw-bold mb-3">CashBuilder</h1>
                    <p class="lead text-muted mb-5">
                        Gerencie suas finanças pessoais de forma simples e offline.
                        Selecione ou crie um arquivo de dados para começar.
                    </p>
                    <div class="d-flex flex-column flex-sm-row gap-3 justify-content-center">
                        <button class="btn btn-primary btn-lg px-4 d-flex align-items-center gap-2 justify-content-center" disabled>
                            <i class="bi bi-plus-circle"></i>
                            Novo arquivo
                        </button>
                        <button class="btn btn-outline-primary btn-lg px-4 d-flex align-items-center gap-2 justify-content-center" disabled>
                            <i class="bi bi-folder2-open"></i>
                            Abrir arquivo
                        </button>
                    </div>
                    <p class="text-muted small mt-4">
                        <i class="bi bi-shield-check me-1"></i>
                        Seus dados ficam somente no seu dispositivo.
                    </p>
                </div>
            </div>
        </div>
    `,
}

/** Placeholders para as views protegidas — implementadas nas próximas tarefas */
const DashboardView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Dashboard</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}
const AccountsView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Contas Bancárias</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}
const CardsView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Cartões de Crédito</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}
const TransactionsView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Transações</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}
const BudgetView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Orçamento</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}
const ReportsView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Relatórios</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}
const SettingsView = {
    template: `
        <div class="container py-4">
            <div class="row">
                <div class="col-12">
                    <h2 class="mb-3">Configurações</h2>
                    <p class="text-muted">Em construção…</p>
                </div>
            </div>
        </div>
    `,
}

// ============================================================
// COMPONENTE RAIZ App
// ============================================================

/**
 * App — componente raiz da aplicação.
 *
 * Compõe NavBar, RouterView, ToastContainer e ConfirmDialog.
 * NavBar é renderizada condicionalmente apenas quando store.isFileOpen === true.
 *
 * Req 8.1: composição da estrutura de navegação e roteamento.
 * Req 8.5: ToastContainer e ConfirmDialog disponíveis globalmente.
 */
const App = {
    components: {
        NavBar,
        RouterView,
        ToastContainer,
        ConfirmDialog,
    },

    setup() {
        const isFileOpen = computed(() => store.isFileOpen)

        onMounted(() => {
            Router.init()
        })

        return { isFileOpen }
    },

    template: `
        <div class="app-wrapper d-flex flex-column min-vh-100">
            <NavBar v-if="isFileOpen" />
            <main class="flex-grow-1">
                <RouterView />
            </main>
            <ToastContainer />
            <ConfirmDialog />
        </div>
    `,
}

// ============================================================
// INICIALIZAÇÃO DA APLICAÇÃO
// ============================================================

const app = createApp(App)

// Registra componentes reutilizáveis de formulário globalmente
// Uso: <currency-input v-model="valor" label="Valor" /> e <date-input v-model="data" label="Data" />
app.component('CurrencyInput', CurrencyInput)
app.component('DateInput', DateInput)
// Uso: <chart-wrapper type="bar" :data="chartData" :options="chartOptions" />
app.component('ChartWrapper', ChartWrapper)

// Registra as views globalmente para que RouterView possa resolvê-las por nome
app.component('WelcomeView', WelcomeView)
app.component('DashboardView', DashboardView)
app.component('AccountsView', AccountsView)
app.component('CardsView', CardsView)
app.component('TransactionsView', TransactionsView)
app.component('BudgetView', BudgetView)
app.component('ReportsView', ReportsView)
app.component('SettingsView', SettingsView)

app.mount('#app')
