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
// PAGAMENTO DE FATURA DE CARTÃO DE CRÉDITO
// ============================================================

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
 * uma despesa na conta bancária de débito com o valor pago.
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
function payCardInvoice(cardId, period, paymentAccountId, amountPaid) {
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
        data: new Date().toISOString().split('T')[0],
        tipo: 'despesa',
        categoriaId: 'cat-outros-desp',
        origemTipo: 'conta',
        origemId: paymentAccountId,
        status: 'efetivada',
        criadoEm: now,
        atualizadoEm: now,
    }
    store.data.transactions.push(paymentTx)

    scheduleAutoSave()
    NotificationService.success(`Fatura do cartão "${cardNome}" (${periodoLabel}) paga com sucesso.`)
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
// VIEWS
// ============================================================

/**
 * WelcomeView — tela de boas-vindas exibida antes de abrir um arquivo.
 *
 * Req 1.1: exibir opções de criar novo arquivo ou abrir existente.
 * Req 1.2: criar novo arquivo inicializado com schema vazio.
 * Req 1.3: abrir arquivo existente via File System Access API.
 * Req 1.4: exibir mensagem descritiva para JSON inválido ou schema incompatível.
 * Req 1.8: permanecer na tela de boas-vindas após erro ou cancelamento.
 * Req 1.9: tratar AbortError silenciosamente (usuário cancelou o diálogo).
 */
const WelcomeView = {
    setup() {
        /** @type {import('vue').Ref<boolean>} Controla estado de carregamento dos botões */
        const isLoading = ref(false)

        /** @type {import('vue').Ref<string>} Mensagem de erro descritiva para o usuário */
        const errorMessage = ref('')

        /**
         * Converte o prefixo de erro da mensagem em uma mensagem amigável em português.
         *
         * @param {string} message — Mensagem de erro lançada pelo FileSystemService.
         * @returns {string} Mensagem legível para o usuário.
         */
        function parseErrorMessage(message) {
            if (message.startsWith('JSON_INVALID:')) {
                return 'O arquivo selecionado não contém um JSON válido. Verifique se o arquivo foi corrompido.'
            }
            if (message.startsWith('SCHEMA_INVALID:')) {
                const detail = message.replace('SCHEMA_INVALID:', '').trim()
                return `O arquivo não é compatível com o CashBuilder. ${detail}`
            }
            if (message.startsWith('FILE_NOT_FOUND:')) {
                return 'O arquivo não foi encontrado. Ele pode ter sido movido ou excluído.'
            }
            if (message.startsWith('PERMISSION_DENIED:')) {
                return 'Permissão negada para acessar o arquivo.'
            }
            return 'Ocorreu um erro inesperado ao abrir o arquivo. Tente novamente.'
        }

        /**
         * Cria um novo arquivo de dados via diálogo do SO.
         * Inicializa o arquivo com schema vazio, carrega no store e navega para o dashboard.
         *
         * Req 1.2: inicializar arquivo com arrays vazios.
         * Req 1.9: tratar AbortError (cancelamento) silenciosamente.
         */
        async function createFile() {
            isLoading.value = true
            errorMessage.value = ''

            try {
                const handle = await FileSystemService.createNewFile()

                // Req 1.9: usuário cancelou o diálogo — retorna silenciosamente
                if (handle === null) return

                const data = await FileSystemService.readFile(handle)

                store.fileHandle = handle
                store.data = data
                store.isFileOpen = true

                Router.navigate('dashboard')
            } catch (err) {
                // Req 1.4 / 1.8: exibir mensagem descritiva e permanecer na tela
                errorMessage.value = parseErrorMessage(err.message ?? '')
            } finally {
                isLoading.value = false
            }
        }

        /**
         * Abre um arquivo de dados existente via diálogo do SO.
         * Lê, valida e carrega os dados no store, depois navega para o dashboard.
         *
         * Req 1.3: carregar arquivo existente via File System Access API.
         * Req 1.4: exibir mensagem descritiva para JSON inválido ou schema incompatível.
         * Req 1.9: tratar AbortError (cancelamento) silenciosamente.
         */
        async function openFile() {
            isLoading.value = true
            errorMessage.value = ''

            try {
                const handle = await FileSystemService.openExistingFile()

                // Req 1.9: usuário cancelou o diálogo — retorna silenciosamente
                if (handle === null) return

                const data = await FileSystemService.readFile(handle)

                store.fileHandle = handle
                store.data = data
                store.isFileOpen = true

                Router.navigate('dashboard')
            } catch (err) {
                // Req 1.4 / 1.8: exibir mensagem descritiva e permanecer na tela
                errorMessage.value = parseErrorMessage(err.message ?? '')
            } finally {
                isLoading.value = false
            }
        }

        return { isLoading, errorMessage, createFile, openFile }
    },

    template: `
        <div class="container py-5">
            <div class="row justify-content-center">
                <div class="col-12 col-md-8 col-lg-6 text-center">

                    <!-- Ícone e título -->
                    <i class="bi bi-cash-stack display-1 text-primary mb-4" aria-hidden="true"></i>
                    <h1 class="display-5 fw-bold mb-3">CashBuilder</h1>
                    <p class="lead text-muted mb-5">
                        Gerencie suas finanças pessoais de forma simples e offline.
                        Selecione ou crie um arquivo de dados para começar.
                    </p>

                    <!-- Alerta de erro — Req 1.4 / 1.8 -->
                    <div
                        v-if="errorMessage"
                        class="alert alert-danger d-flex align-items-start gap-2 text-start mb-4"
                        role="alert"
                        aria-live="assertive"
                        aria-atomic="true"
                    >
                        <i class="bi bi-exclamation-triangle-fill flex-shrink-0 mt-1" aria-hidden="true"></i>
                        <span class="flex-grow-1">{{ errorMessage }}</span>
                        <button
                            type="button"
                            class="btn-close flex-shrink-0"
                            aria-label="Fechar alerta"
                            @click.prevent="errorMessage = ''"
                        ></button>
                    </div>

                    <!-- Botões de ação -->
                    <div class="d-flex flex-column flex-sm-row gap-3 justify-content-center">

                        <!-- Criar novo arquivo — Req 1.2 -->
                        <button
                            class="btn btn-primary btn-lg px-4 d-flex align-items-center gap-2 justify-content-center"
                            :disabled="isLoading"
                            :aria-busy="isLoading"
                            aria-label="Criar novo arquivo de dados"
                            @click.prevent="createFile"
                        >
                            <span
                                v-if="isLoading"
                                class="spinner-border spinner-border-sm"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            <i v-else class="bi bi-plus-circle" aria-hidden="true"></i>
                            Criar novo arquivo
                        </button>

                        <!-- Abrir arquivo existente — Req 1.3 -->
                        <button
                            class="btn btn-outline-primary btn-lg px-4 d-flex align-items-center gap-2 justify-content-center"
                            :disabled="isLoading"
                            :aria-busy="isLoading"
                            aria-label="Abrir arquivo de dados existente"
                            @click.prevent="openFile"
                        >
                            <span
                                v-if="isLoading"
                                class="spinner-border spinner-border-sm"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            <i v-else class="bi bi-folder2-open" aria-hidden="true"></i>
                            Abrir arquivo existente
                        </button>

                    </div>

                    <!-- Nota de privacidade -->
                    <p class="text-muted small mt-4 mb-1">
                        <i class="bi bi-shield-check me-1" aria-hidden="true"></i>
                        Seus dados ficam somente no seu dispositivo.
                    </p>

                    <!-- Nota de compatibilidade de browser -->
                    <p class="text-muted small">
                        <i class="bi bi-info-circle me-1" aria-hidden="true"></i>
                        Requer um navegador baseado em Chromium (Chrome, Edge ou Opera) para acessar o sistema de arquivos.
                    </p>

                </div>
            </div>
        </div>
    `,
}

/**
 * DashboardView — Tela principal com resumo financeiro ou onboarding.
 *
 * Comportamento:
 *  - Quando o usuário possui contas ou transações: exibe resumo financeiro
 *    (saldo total, receitas/despesas/saldo líquido do mês corrente).
 *  - Quando não há contas nem transações: exibe conteúdo de onboarding
 *    com links para as seções Contas e Transações.
 *
 * Req 8.2: resumo financeiro com saldo total, receitas, despesas e saldo líquido do mês.
 * Req 8.3: onboarding com navegação para Contas e Transações.
 */
const DashboardView = {
    setup() {
        const accounts = computed(() => store.data.accounts)
        const transactions = computed(() => store.data.transactions)

        const hasData = computed(() => accounts.value.length > 0 || transactions.value.length > 0)

        const totalBalance = computed(() => {
            return accounts.value.reduce((sum, account) => {
                return sum + CalculationService.getAccountBalance(account.id, transactions.value)
            }, 0)
        })

        const currentMonthTotals = computed(() => {
            const now = new Date()
            const month = now.getMonth() + 1
            const year = now.getFullYear()
            return CalculationService.getPeriodTotals(transactions.value, month, year)
        })

        function navigateTo(route) {
            Router.navigate(route)
        }

        return {
            hasData,
            totalBalance,
            currentMonthTotals,
            navigateTo,
            formatCurrency,
        }
    },

    template: `
        <div class="container py-4">
            <!-- Resumo financeiro (quando há dados) -->
            <template v-if="hasData">
                <div class="row mb-4">
                    <div class="col-12">
                        <h2 class="mb-1"><i class="bi bi-speedometer2 me-2"></i>Dashboard</h2>
                        <p class="text-muted mb-0">Resumo financeiro do mês corrente</p>
                    </div>
                </div>

                <div class="row g-3">
                    <!-- Saldo total -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-wallet2 fs-4 text-primary me-2"></i>
                                    <span class="text-muted small">Saldo Total</span>
                                </div>
                                <h4 class="mb-0" :class="totalBalance >= 0 ? 'text-success' : 'text-danger'">
                                    {{ formatCurrency(totalBalance) }}
                                </h4>
                            </div>
                        </div>
                    </div>

                    <!-- Receitas do mês -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-arrow-up-circle fs-4 text-success me-2"></i>
                                    <span class="text-muted small">Receitas do Mês</span>
                                </div>
                                <h4 class="mb-0 text-success">
                                    {{ formatCurrency(currentMonthTotals.income) }}
                                </h4>
                            </div>
                        </div>
                    </div>

                    <!-- Despesas do mês -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-arrow-down-circle fs-4 text-danger me-2"></i>
                                    <span class="text-muted small">Despesas do Mês</span>
                                </div>
                                <h4 class="mb-0 text-danger">
                                    {{ formatCurrency(currentMonthTotals.expense) }}
                                </h4>
                            </div>
                        </div>
                    </div>

                    <!-- Saldo líquido do mês -->
                    <div class="col-12 col-md-6 col-lg-3">
                        <div class="card h-100 border-0 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-2">
                                    <i class="bi bi-cash-stack fs-4 text-info me-2"></i>
                                    <span class="text-muted small">Saldo Líquido do Mês</span>
                                </div>
                                <h4 class="mb-0" :class="currentMonthTotals.net >= 0 ? 'text-success' : 'text-danger'">
                                    {{ formatCurrency(currentMonthTotals.net) }}
                                </h4>
                            </div>
                        </div>
                    </div>
                </div>
            </template>

            <!-- Onboarding (quando não há dados) -->
            <template v-else>
                <div class="row justify-content-center">
                    <div class="col-12 col-md-8 col-lg-6 text-center py-5">
                        <i class="bi bi-piggy-bank display-1 text-primary mb-3"></i>
                        <h2 class="mb-3">Bem-vindo ao CashBuilder!</h2>
                        <p class="text-muted mb-4">
                            Gerencie suas finanças pessoais de forma simples e eficiente.
                            Comece cadastrando suas contas bancárias e registrando suas transações.
                        </p>
                        <div class="d-flex flex-column flex-sm-row gap-3 justify-content-center">
                            <button class="btn btn-primary btn-lg" @click="navigateTo('accounts')">
                                <i class="bi bi-bank me-2"></i>Cadastrar Contas
                            </button>
                            <button class="btn btn-outline-primary btn-lg" @click="navigateTo('transactions')">
                                <i class="bi bi-receipt me-2"></i>Registrar Transações
                            </button>
                        </div>
                    </div>
                </div>
            </template>
        </div>
    `,
}
/**
/**
 * AccountForm — modal Bootstrap 5 para criação e edição de Contas Bancárias.
 *
 * Modos de operação:
 *  - Criação: `editingAccount` é null. Gera novo UUID e define criadoEm/atualizadoEm.
 *  - Edição: `editingAccount` contém a conta original. Preserva id e criadoEm;
 *    atualiza apenas os campos editáveis e atualizadoEm.
 *
 * Props:
 *   editingAccount {Object|null} — conta sendo editada ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingAccount).
 *
 * Req 2.1: campos, limites de tamanho e range de saldo inicial.
 * Req 2.2: salvar conta e exibir na lista ao submeter com campos válidos.
 * Req 2.3: exibir mensagem de validação e impedir salvamento.
 * Req 2.5: editar conta e atualizar saldos.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 */
const AccountForm = {
    props: {
        /** Conta sendo editada, ou null para criar nova */
        editingAccount: {
            type: Object,
            default: null,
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
            nome: '',
            tipo: '',
            instituicao: '',
            saldoInicial: null,
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateAccount */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            props.editingAccount ? 'Editar Conta' : 'Nova Conta'
        )

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingAccount !== null)

        /**
         * Preenche o formulário com os dados da conta sendo editada,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingAccount) {
                form.nome = props.editingAccount.nome ?? ''
                form.tipo = props.editingAccount.tipo ?? ''
                form.instituicao = props.editingAccount.instituicao ?? ''
                form.saldoInicial = props.editingAccount.saldoInicial ?? null
            } else {
                form.nome = ''
                form.tipo = ''
                form.instituicao = ''
                form.saldoInicial = null
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo AccountsView via ref de componente (accountForm.value.open()).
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
         * Valida e persiste a conta no store.
         * - Criação: gera UUID, define criadoEm e atualizadoEm.
         * - Edição: preserva id e criadoEm, atualiza atualizadoEm.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 2.2: salvar conta válida e exibir na lista.
         * Req 2.3: exibir erros inline e bloquear salvamento.
         * Req 9.4: UUID gerado na criação e preservado na edição.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            // Monta o payload de validação (trimming do nome e instituição)
            const payload = {
                nome: form.nome?.trim() ?? '',
                tipo: form.tipo,
                instituicao: form.instituicao?.trim() || null,
                saldoInicial: form.saldoInicial,
            }

            // Valida via ValidationService antes de persistir (Req 2.3)
            const validation = ValidationService.validateAccount(payload)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id e criadoEm (Req 9.4)
                    const index = store.data.accounts.findIndex(
                        a => a.id === props.editingAccount.id
                    )
                    if (index !== -1) {
                        store.data.accounts[index] = {
                            id: props.editingAccount.id,
                            criadoEm: props.editingAccount.criadoEm,
                            nome: payload.nome,
                            tipo: payload.tipo,
                            instituicao: payload.instituicao,
                            saldoInicial: payload.saldoInicial,
                            atualizadoEm: now,
                        }
                    }
                    NotificationService.success(`Conta "${payload.nome}" atualizada com sucesso.`)
                } else {
                    // Modo criação: gera UUID (Req 9.4)
                    const newAccount = {
                        id: crypto.randomUUID(),
                        nome: payload.nome,
                        tipo: payload.tipo,
                        instituicao: payload.instituicao,
                        saldoInicial: payload.saldoInicial,
                        criadoEm: now,
                        atualizadoEm: now,
                    }
                    store.data.accounts.push(newAccount)
                    NotificationService.success(`Conta "${payload.nome}" criada com sucesso.`)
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
                // Limpa o estado ao fechar pelo backdrop ou teclado (Esc com backdrop:static é ignorado)
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        // Quando editingAccount muda de fora (ex.: usuário clica em "editar" outra conta),
        // atualiza o formulário sem precisar reabrir o modal
        watch(
            () => props.editingAccount,
            () => {
                if (props.editingAccount !== undefined) {
                    resetForm()
                }
            }
        )

        return {
            modalEl,
            form,
            errors,
            isSubmitting,
            modalTitle,
            isEditing,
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
            :aria-labelledby="isEditing ? 'accountFormTitleEdit' : 'accountFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'accountFormTitleEdit' : 'accountFormTitleNew'"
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
                            id="account-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Nome da conta -->
                            <div class="mb-3">
                                <label for="accountNome" class="form-label">
                                    Nome da conta
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="accountNome"
                                    v-model="form.nome"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.nome }"
                                    maxlength="100"
                                    placeholder="Ex.: Conta Corrente Nubank"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.nome ? 'accountNomeError' : undefined"
                                    :aria-invalid="errors.nome ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.nome"
                                    id="accountNomeError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.nome }}
                                </div>
                            </div>

                            <!-- Tipo da conta -->
                            <div class="mb-3">
                                <label for="accountTipo" class="form-label">
                                    Tipo
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="accountTipo"
                                    v-model="form.tipo"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.tipo }"
                                    required
                                    aria-required="true"
                                    :aria-describedby="errors.tipo ? 'accountTipoError' : undefined"
                                    :aria-invalid="errors.tipo ? 'true' : undefined"
                                >
                                    <option value="" disabled>Selecione o tipo</option>
                                    <option value="corrente">Conta Corrente</option>
                                    <option value="poupanca">Poupança</option>
                                    <option value="investimento">Investimento</option>
                                    <option value="outro">Outro</option>
                                </select>
                                <div
                                    v-if="errors.tipo"
                                    id="accountTipoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.tipo }}
                                </div>
                            </div>

                            <!-- Instituição financeira (opcional) -->
                            <div class="mb-3">
                                <label for="accountInstituicao" class="form-label">
                                    Instituição financeira
                                    <span class="text-muted small ms-1">(opcional)</span>
                                </label>
                                <input
                                    id="accountInstituicao"
                                    v-model="form.instituicao"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.instituicao }"
                                    maxlength="100"
                                    placeholder="Ex.: Nubank, Itaú, Bradesco"
                                    autocomplete="off"
                                    :aria-describedby="errors.instituicao ? 'accountInstituicaoError' : undefined"
                                    :aria-invalid="errors.instituicao ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.instituicao"
                                    id="accountInstituicaoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.instituicao }}
                                </div>
                            </div>

                            <!-- Saldo inicial -->
                            <currency-input
                                id="accountSaldoInicial"
                                v-model="form.saldoInicial"
                                label="Saldo inicial"
                                :min="-9999999.99"
                                :max="9999999.99"
                                :required="true"
                            />
                            <div
                                v-if="errors.saldoInicial"
                                class="text-danger small mt-n2 mb-3"
                                role="alert"
                            >
                                {{ errors.saldoInicial }}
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
                            form="account-form"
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
                            {{ isEditing ? 'Salvar alterações' : 'Criar conta' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

// ============================================================
// VIEWS
// ============================================================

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

// ============================================================
// CARD FORM — Modal de criação e edição de cartões de crédito
// ============================================================

/**
 * CardForm — modal Bootstrap 5 para criação e edição de Cartões de Crédito.
 *
 * Modos de operação:
 *  - Criação: `editingCard` é null. Gera novo UUID e define criadoEm/atualizadoEm.
 *  - Edição: `editingCard` contém o cartão original. Preserva id e criadoEm;
 *    atualiza apenas os campos editáveis e atualizadoEm.
 *
 * Props:
 *   editingCard {Object|null} — cartão sendo editado ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingCard).
 *
 * Req 3.1: campos, limites de tamanho, range de limite e dia de fechamento 1–31.
 * Req 3.2: salvar cartão e exibir na lista ao submeter com campos válidos.
 * Req 3.3: exibir cartão na lista imediatamente após salvar.
 * Req 3.4: exibir mensagem de validação e impedir salvamento.
 * Req 3.7: editar cartão e recalcular totais de fatura.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 */
const CardForm = {
    props: {
        /** Cartão sendo editado, ou null para criar novo */
        editingCard: {
            type: Object,
            default: null,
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
            nome: '',
            bandeira: '',
            limite: null,
            diaFechamento: '',
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateCard */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            props.editingCard ? 'Editar Cartão' : 'Novo Cartão'
        )

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingCard !== null)

        /**
         * Preenche o formulário com os dados do cartão sendo editado,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingCard) {
                form.nome = props.editingCard.nome ?? ''
                form.bandeira = props.editingCard.bandeira ?? ''
                form.limite = props.editingCard.limite ?? null
                form.diaFechamento = props.editingCard.diaFechamento ?? ''
            } else {
                form.nome = ''
                form.bandeira = ''
                form.limite = null
                form.diaFechamento = ''
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo CardsView via ref de componente (cardFormRef.value.open()).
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
         * Valida e persiste o cartão no store.
         * - Criação: gera UUID, define criadoEm e atualizadoEm.
         * - Edição: preserva id e criadoEm, atualiza atualizadoEm.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 3.2: salvar cartão válido no Arquivo de Dados.
         * Req 3.3: exibir cartão na lista imediatamente.
         * Req 3.4: exibir erros inline e bloquear salvamento.
         * Req 9.4: UUID gerado na criação e preservado na edição.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            // Limpa erros anteriores
            Object.keys(errors).forEach(k => delete errors[k])

            // Parseia diaFechamento como inteiro
            const diaFechamentoRaw = form.diaFechamento
            const diaFechamento = diaFechamentoRaw !== '' && diaFechamentoRaw !== null
                ? parseInt(diaFechamentoRaw, 10)
                : ''

            // Monta o payload de validação
            const payload = {
                nome: form.nome?.trim() ?? '',
                bandeira: form.bandeira?.trim() || null,
                limite: form.limite,
                diaFechamento: Number.isNaN(diaFechamento) ? '' : diaFechamento,
            }

            // Valida via ValidationService antes de persistir (Req 3.4)
            const validation = ValidationService.validateCard(payload)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id e criadoEm (Req 9.4)
                    const index = store.data.cards.findIndex(
                        c => c.id === props.editingCard.id
                    )
                    if (index !== -1) {
                        store.data.cards[index] = {
                            id: props.editingCard.id,
                            criadoEm: props.editingCard.criadoEm,
                            nome: payload.nome,
                            bandeira: payload.bandeira,
                            limite: payload.limite,
                            diaFechamento: payload.diaFechamento,
                            atualizadoEm: now,
                        }
                    }
                    NotificationService.success(`Cartão "${payload.nome}" atualizado com sucesso.`)
                } else {
                    // Modo criação: gera UUID (Req 9.4)
                    const newCard = {
                        id: crypto.randomUUID(),
                        nome: payload.nome,
                        bandeira: payload.bandeira,
                        limite: payload.limite,
                        diaFechamento: payload.diaFechamento,
                        criadoEm: now,
                        atualizadoEm: now,
                    }
                    store.data.cards.push(newCard)
                    NotificationService.success(`Cartão "${payload.nome}" criado com sucesso.`)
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
                // Emite 'close' quando o modal é fechado pelo Bootstrap (ex.: botão X)
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        // Quando editingCard muda externamente (usuário clica em "editar" outro cartão),
        // atualiza o formulário sem precisar reabrir o modal
        watch(
            () => props.editingCard,
            () => {
                if (props.editingCard !== undefined) {
                    resetForm()
                }
            }
        )

        return {
            modalEl,
            form,
            errors,
            isSubmitting,
            modalTitle,
            isEditing,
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
            :aria-labelledby="isEditing ? 'cardFormTitleEdit' : 'cardFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'cardFormTitleEdit' : 'cardFormTitleNew'"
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
                            id="card-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Nome do cartão -->
                            <div class="mb-3">
                                <label for="cardNome" class="form-label">
                                    Nome do cartão
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="cardNome"
                                    v-model="form.nome"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.nome }"
                                    maxlength="100"
                                    placeholder="Ex.: Nubank Roxinho"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.nome ? 'cardNomeError' : undefined"
                                    :aria-invalid="errors.nome ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.nome"
                                    id="cardNomeError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.nome }}
                                </div>
                            </div>

                            <!-- Bandeira (opcional) -->
                            <div class="mb-3">
                                <label for="cardBandeira" class="form-label">
                                    Bandeira
                                    <span class="text-muted small ms-1">(opcional)</span>
                                </label>
                                <input
                                    id="cardBandeira"
                                    v-model="form.bandeira"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.bandeira }"
                                    maxlength="100"
                                    placeholder="Ex.: Visa, Mastercard, Elo"
                                    autocomplete="off"
                                    :aria-describedby="errors.bandeira ? 'cardBandeiraError' : undefined"
                                    :aria-invalid="errors.bandeira ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.bandeira"
                                    id="cardBandeiraError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.bandeira }}
                                </div>
                            </div>

                            <!-- Limite de crédito -->
                            <currency-input
                                id="cardLimite"
                                v-model="form.limite"
                                label="Limite de crédito"
                                :min="0.01"
                                :max="9999999.99"
                                :required="true"
                            />
                            <div
                                v-if="errors.limite"
                                class="text-danger small mt-n2 mb-3"
                                role="alert"
                            >
                                {{ errors.limite }}
                            </div>

                            <!-- Dia de fechamento da fatura -->
                            <div class="mb-3">
                                <label for="cardDiaFechamento" class="form-label">
                                    Dia de fechamento da fatura
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="cardDiaFechamento"
                                    v-model="form.diaFechamento"
                                    type="number"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.diaFechamento }"
                                    min="1"
                                    max="31"
                                    step="1"
                                    placeholder="Ex.: 10"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.diaFechamento ? 'cardDiaFechamentoError' : undefined"
                                    :aria-invalid="errors.diaFechamento ? 'true' : undefined"
                                />
                                <div class="form-text">
                                    Informe um dia entre 1 e 31.
                                </div>
                                <div
                                    v-if="errors.diaFechamento"
                                    id="cardDiaFechamentoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.diaFechamento }}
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
                            form="card-form"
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
                            {{ isEditing ? 'Salvar alterações' : 'Criar cartão' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

// ============================================================
// INVOICE PAYMENT MODAL — Modal de pagamento de fatura de cartão
// ============================================================

/**
 * InvoicePaymentModal — modal Bootstrap 5 para pagamento de fatura de cartão de crédito.
 *
 * Exibe o total calculado da fatura do período corrente, permite selecionar a conta
 * bancária de débito e informar o valor pago. Exibe aviso quando o valor pago difere
 * do total da fatura calculado.
 *
 * Props:
 *   card {Object|null} — CartaoCredito selecionado para pagamento. Modal abre quando
 *                         este prop é não-nulo.
 *
 * Emits:
 *   close — solicitado ao cancelar ou após confirmar pagamento.
 *
 * Req 10.5: marcar transações pendentes como efetivadas + registrar despesa na conta de débito.
 * Req 10.6: exibir aviso quando valor pago difere do total da fatura.
 */
const InvoicePaymentModal = {
    props: {
        /** Cartão selecionado para pagamento; null = modal fechado */
        card: {
            type: Object,
            default: null,
        },
    },

    emits: ['close'],

    setup(props, { emit }) {
        /** Referência ao elemento DOM do modal Bootstrap */
        const modalEl = ref(null)
        /** Instância Bootstrap.Modal (criada em onMounted) */
        let bsModal = null

        /** ID da conta bancária de débito selecionada */
        const debitAccountId = ref('')

        /** Valor pago informado pelo usuário */
        const amountPaid = ref(0)

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** Lista de contas bancárias disponíveis para débito */
        const accounts = computed(() => store.data.accounts)

        /**
         * Período de faturamento corrente do cartão selecionado.
         * @returns {{ start: Date, end: Date } | null}
         */
        const invoicePeriod = computed(() => {
            if (!props.card) return null
            return CalculationService.getCardInvoicePeriod(props.card, new Date())
        })

        /**
         * Total calculado da fatura do período corrente.
         * @returns {number}
         */
        const invoiceTotal = computed(() => {
            if (!props.card || !invoicePeriod.value) return 0
            return CalculationService.getCardInvoiceTotal(
                props.card.id,
                invoicePeriod.value,
                store.data.transactions
            )
        })

        /**
         * Diferença entre o valor pago e o total da fatura.
         * Positivo: pagou a mais. Negativo: pagou a menos.
         * @returns {number}
         */
        const amountDiff = computed(() => amountPaid.value - invoiceTotal.value)

        /**
         * Indica se há divergência significativa (> R$ 0,01) entre valor pago e total da fatura.
         * Req 10.6: exibir aviso quando valor pago difere do total da fatura.
         * @returns {boolean}
         */
        const hasDivergence = computed(() => Math.abs(amountDiff.value) > 0.01)

        /**
         * Formata o período de faturamento para exibição: "DD/MM/AAAA – DD/MM/AAAA".
         * @returns {string}
         */
        const periodLabel = computed(() => {
            if (!invoicePeriod.value) return ''
            const pad = n => String(n).padStart(2, '0')
            const fmt = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
            return `${fmt(invoicePeriod.value.start)} – ${fmt(invoicePeriod.value.end)}`
        })

        /**
         * Reinicia o formulário com os valores padrão para o cartão atual.
         * Pré-seleciona a primeira conta bancária disponível.
         */
        function resetForm() {
            amountPaid.value = invoiceTotal.value
            debitAccountId.value = accounts.value.length > 0 ? accounts.value[0].id : ''
            isSubmitting.value = false
        }

        /**
         * Abre o modal e inicializa o formulário.
         * Chamado pelo watch em props.card.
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
         * Confirma o pagamento da fatura:
         * - Chama payCardInvoice para efetivar transações e registrar despesa.
         * - Fecha o modal após sucesso.
         *
         * Req 10.5: delega a lógica de negócio para payCardInvoice().
         */
        async function onConfirm() {
            if (isSubmitting.value) return
            if (!props.card || !invoicePeriod.value) return
            if (!debitAccountId.value) {
                NotificationService.error('Selecione uma conta bancária para débito.')
                return
            }
            if (!amountPaid.value || amountPaid.value <= 0) {
                NotificationService.error('Informe um valor de pagamento válido.')
                return
            }

            isSubmitting.value = true
            try {
                payCardInvoice(props.card.id, invoicePeriod.value, debitAccountId.value, amountPaid.value)
                close()
            } finally {
                isSubmitting.value = false
            }
        }

        // Inicializa o modal Bootstrap 5 após montagem
        onMounted(() => {
            if (modalEl.value) {
                bsModal = new bootstrap.Modal(modalEl.value, { backdrop: 'static' })
                // Emite 'close' quando o Bootstrap esconde o modal (ex.: tecla Esc)
                modalEl.value.addEventListener('hidden.bs.modal', () => {
                    emit('close')
                })
            }
        })

        onUnmounted(() => {
            if (bsModal) {
                bsModal.dispose()
                bsModal = null
            }
        })

        // Abre/fecha o modal reativamente quando props.card muda
        watch(
            () => props.card,
            (newCard) => {
                if (newCard) {
                    open()
                } else {
                    bsModal?.hide()
                }
            }
        )

        // Quando invoiceTotal muda (ex.: após atualização de transações), sincroniza amountPaid
        // somente se o usuário ainda não editou o valor (permanece igual ao total anterior)
        watch(invoiceTotal, (newTotal) => {
            amountPaid.value = newTotal
        })

        return {
            modalEl,
            accounts,
            debitAccountId,
            amountPaid,
            isSubmitting,
            invoiceTotal,
            amountDiff,
            hasDivergence,
            periodLabel,
            formatCurrency,
            close,
            onConfirm,
        }
    },

    template: `
        <div
            ref="modalEl"
            class="modal fade"
            tabindex="-1"
            role="dialog"
            aria-labelledby="invoicePaymentModalTitle"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header bg-primary text-white">
                        <h5
                            id="invoicePaymentModalTitle"
                            class="modal-title d-flex align-items-center gap-2"
                        >
                            <i class="bi bi-cash-coin" aria-hidden="true"></i>
                            Pagar Fatura
                            <span v-if="card" class="fw-normal opacity-75">— {{ card.nome }}</span>
                        </h5>
                        <button
                            type="button"
                            class="btn-close btn-close-white"
                            aria-label="Fechar"
                            :disabled="isSubmitting"
                            @click="close"
                        ></button>
                    </div>

                    <!-- Corpo -->
                    <div class="modal-body">

                        <!-- Resumo da fatura -->
                        <div class="card bg-light border-0 mb-4">
                            <div class="card-body py-3">
                                <div class="d-flex align-items-center justify-content-between mb-2">
                                    <span class="text-muted small d-flex align-items-center gap-1">
                                        <i class="bi bi-calendar-range" aria-hidden="true"></i>
                                        Período
                                    </span>
                                    <span class="small fw-semibold">{{ periodLabel }}</span>
                                </div>
                                <div class="d-flex align-items-center justify-content-between">
                                    <span class="text-muted small d-flex align-items-center gap-1">
                                        <i class="bi bi-receipt" aria-hidden="true"></i>
                                        Total da fatura
                                    </span>
                                    <span
                                        class="fw-bold fs-5 text-danger"
                                        :aria-label="'Total da fatura: ' + formatCurrency(invoiceTotal)"
                                    >
                                        {{ formatCurrency(invoiceTotal) }}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <form
                            id="invoice-payment-form"
                            novalidate
                            @submit.prevent="onConfirm"
                        >
                            <!-- Conta bancária de débito -->
                            <div class="mb-3">
                                <label for="invoiceDebitAccount" class="form-label">
                                    Conta bancária de débito
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="invoiceDebitAccount"
                                    v-model="debitAccountId"
                                    class="form-select"
                                    required
                                    aria-required="true"
                                >
                                    <option value="" disabled>Selecione uma conta</option>
                                    <option
                                        v-for="account in accounts"
                                        :key="account.id"
                                        :value="account.id"
                                    >
                                        {{ account.nome }}
                                        <template v-if="account.instituicao"> — {{ account.instituicao }}</template>
                                    </option>
                                </select>
                                <div
                                    v-if="accounts.length === 0"
                                    class="form-text text-warning"
                                >
                                    <i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
                                    Nenhuma conta bancária cadastrada.
                                    <a href="#accounts" @click.prevent="$emit('close'); $router && $router.push('accounts')">Cadastre uma conta</a> antes de pagar a fatura.
                                </div>
                            </div>

                            <!-- Valor pago -->
                            <currency-input
                                id="invoiceAmountPaid"
                                v-model="amountPaid"
                                label="Valor pago"
                                :min="0.01"
                                :max="9999999.99"
                                :required="true"
                            />

                            <!-- Aviso de divergência — Req 10.6 -->
                            <div
                                v-if="hasDivergence"
                                class="alert alert-warning d-flex align-items-start gap-2 mt-2"
                                role="alert"
                                aria-live="polite"
                            >
                                <i class="bi bi-exclamation-triangle-fill flex-shrink-0 mt-1" aria-hidden="true"></i>
                                <div>
                                    <strong>Atenção:</strong> o valor informado difere do total da fatura.
                                    <br />
                                    <span v-if="amountDiff > 0">
                                        Você está pagando
                                        <strong class="text-success">{{ formatCurrency(amountDiff) }} a mais</strong>
                                        que o total da fatura.
                                    </span>
                                    <span v-else>
                                        Você está pagando
                                        <strong class="text-danger">{{ formatCurrency(Math.abs(amountDiff)) }} a menos</strong>
                                        que o total da fatura.
                                    </span>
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
                            form="invoice-payment-form"
                            class="btn btn-primary d-flex align-items-center gap-2"
                            :disabled="isSubmitting || accounts.length === 0"
                            :aria-busy="isSubmitting"
                        >
                            <span
                                v-if="isSubmitting"
                                class="spinner-border spinner-border-sm"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            <i v-else class="bi bi-check-lg" aria-hidden="true"></i>
                            {{ hasDivergence ? 'Confirmar mesmo assim' : 'Confirmar pagamento' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

/**
 * CardsView — listagem de cartões de crédito com totais de fatura e limite disponível.
 *
 * Exibe para cada cartão:
 *  - Nome, bandeira (ou "—"), limite de crédito
 *  - Total da fatura do período corrente (pendentes + efetivadas)
 *  - Limite disponível (limite − total da fatura corrente)
 *  - Total de despesas pendentes do período corrente
 *  - Botão "Pagar Fatura" por cartão
 *
 * Integra CardForm (modal) para criação e edição — adicionado na tarefa 8.2.
 * Integra InvoicePaymentModal para pagamento de fatura — adicionado na tarefa 8.3.
 *
 * Req 3.9: listagem com nome, bandeira, limite, total da fatura e limite disponível.
 * Req 10.10: exibir total de despesas pendentes e botão "Pagar Fatura" por cartão.
 */
const CardsView = {
    components: { CardForm, InvoicePaymentModal },

    setup() {
        const cards = computed(() => store.data.cards)
        const transactions = computed(() => store.data.transactions)

        /** Ref para o componente CardForm — será conectado na tarefa 8.2 */
        const cardFormRef = ref(null)

        /** Cartão sendo editado; null quando o modal está em modo criação */
        const editingCard = ref(null)

        /** Cartão selecionado para pagamento de fatura; null = modal fechado */
        const payingCard = ref(null)

        /**
         * Retorna o período de faturamento corrente de um cartão.
         * @param {Object} card
         * @returns {{ start: Date, end: Date }}
         */
        function getCurrentPeriod(card) {
            return CalculationService.getCardInvoicePeriod(card, new Date())
        }

        /**
         * Retorna o total da fatura do período corrente (pendentes + efetivadas).
         * Req 3.9: total da fatura do período corrente.
         * @param {Object} card
         * @returns {number}
         */
        function getInvoiceTotal(card) {
            const period = getCurrentPeriod(card)
            return CalculationService.getCardInvoiceTotal(card.id, period, transactions.value)
        }

        /**
         * Retorna o limite disponível do cartão no período corrente.
         * Req 3.9: limite disponível = limite − total da fatura corrente.
         * @param {Object} card
         * @returns {number}
         */
        function getAvailableLimit(card) {
            return CalculationService.getCardAvailableLimit(card, transactions.value)
        }

        /**
         * Retorna o total de despesas PENDENTES do cartão no período corrente.
         * Req 10.10: exibir total de despesas pendentes por cartão.
         * @param {Object} card
         * @returns {number}
         */
        function getPendingTotal(card) {
            const period = getCurrentPeriod(card)
            return transactions.value
                .filter(t => {
                    if (t.origemTipo !== 'cartao' || t.origemId !== card.id) return false
                    if (t.tipo !== 'despesa' || t.status !== 'pendente') return false
                    const txDate = new Date(t.data)
                    const txDay = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate())
                    const startDay = new Date(period.start.getFullYear(), period.start.getMonth(), period.start.getDate())
                    const endDay = new Date(period.end.getFullYear(), period.end.getMonth(), period.end.getDate())
                    return txDay >= startDay && txDay <= endDay
                })
                .reduce((sum, t) => sum + t.valor, 0)
        }

        /**
         * Retorna a classe CSS para colorir o limite disponível:
         * verde quando positivo, vermelho quando negativo, cinza quando zero.
         * @param {number} value
         * @returns {string}
         */
        function limitColorClass(value) {
            if (value > 0) return 'text-success'
            if (value < 0) return 'text-danger'
            return 'text-secondary'
        }

        /**
         * Formata o período de faturamento para exibição: "DD/MM/AAAA – DD/MM/AAAA".
         * @param {{ start: Date, end: Date }} period
         * @returns {string}
         */
        function formatPeriodLabel(period) {
            function pad(n) { return String(n).padStart(2, '0') }
            function fmt(d) {
                return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
            }
            return `${fmt(period.start)} – ${fmt(period.end)}`
        }

        /**
         * Abre o CardForm em modo criação.
         * Req 3.1–3.3: criar novo cartão via formulário (implementado na tarefa 8.2).
         */
        function onNewCard() {
            editingCard.value = null
            cardFormRef.value?.open()
        }

        /**
         * Abre o CardForm em modo edição com o cartão selecionado.
         * Req 3.7: editar cartão e recalcular totais.
         * @param {Object} card — Cartão a ser editado.
         */
        function onEditCard(card) {
            editingCard.value = card
            cardFormRef.value?.open()
        }

        /**
         * Limpa o estado de edição quando o modal é fechado.
         */
        function onFormClose() {
            editingCard.value = null
        }

        /**
         * Abre o InvoicePaymentModal para o cartão selecionado.
         * Req 10.10: botão "Pagar Fatura" por cartão.
         * @param {Object} card
         */
        function onPayInvoice(card) {
            payingCard.value = card
        }

        /**
         * Fecha o InvoicePaymentModal e limpa o cartão selecionado.
         */
        function onPaymentClose() {
            payingCard.value = null
        }

        /**
         * Exibe confirmação e exclui o cartão com todas as transações associadas.
         * Req 3.8: confirmação antes de excluir + remoção em cascata.
         * Req 9.5: remoção em cascata + recálculo reativo de orçamentos.
         * @param {Object} card — Cartão a ser excluído.
         */
        async function onDeleteCard(card) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir o cartão "${card.nome}"? ` +
                `Todas as transações associadas a este cartão também serão removidas permanentemente. ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Cartão'
            )
            if (!confirmed) return

            // Remove todas as transações vinculadas ao cartão (remoção em cascata)
            store.data.transactions = store.data.transactions.filter(
                t => !(t.origemTipo === 'cartao' && t.origemId === card.id)
            )

            // Remove o cartão do store
            store.data.cards = store.data.cards.filter(c => c.id !== card.id)

            scheduleAutoSave()
            NotificationService.success(`Cartão "${card.nome}" e suas transações foram removidos com sucesso.`)
        }

        return {
            cards,
            cardFormRef,
            editingCard,
            payingCard,
            getCurrentPeriod,
            getInvoiceTotal,
            getAvailableLimit,
            getPendingTotal,
            limitColorClass,
            formatPeriodLabel,
            formatCurrency,
            onNewCard,
            onEditCard,
            onFormClose,
            onPayInvoice,
            onPaymentClose,
            onDeleteCard,
        }
    },

    template: `
        <div class="container py-4">

            <!-- Cabeçalho da página -->
            <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                <div>
                    <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                        <i class="bi bi-credit-card text-primary" aria-hidden="true"></i>
                        Cartões de Crédito
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ cards.length }} {{ cards.length === 1 ? 'cartão cadastrado' : 'cartões cadastrados' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewCard"
                    aria-label="Adicionar novo cartão de crédito"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Novo Cartão
                </button>
            </div>

            <!-- Estado vazio -->
            <div
                v-if="cards.length === 0"
                class="text-center py-5 bg-white rounded-3 border shadow-sm"
                role="status"
                aria-label="Nenhum cartão cadastrado"
            >
                <i class="bi bi-credit-card-2-front display-3 text-muted mb-3 d-block" aria-hidden="true"></i>
                <h5 class="fw-semibold text-dark mb-2">Nenhum cartão cadastrado</h5>
                <p class="text-muted mb-4 px-3">
                    Adicione seus cartões de crédito para acompanhar faturas e limites disponíveis.
                </p>
                <button
                    class="btn btn-primary d-inline-flex align-items-center gap-2"
                    @click="onNewCard"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Adicionar primeiro cartão
                </button>
            </div>

            <!-- Lista de cartões -->
            <div v-else class="row g-3" role="list" aria-label="Lista de cartões de crédito">
                <div
                    v-for="card in cards"
                    :key="card.id"
                    class="col-12 col-md-6 col-xl-4"
                    role="listitem"
                >
                    <article class="card h-100 shadow-sm border-0">
                        <div class="card-body d-flex flex-column gap-3">

                            <!-- Cabeçalho: nome + bandeira + ações -->
                            <div class="d-flex align-items-start justify-content-between gap-2">
                                <div class="flex-grow-1 min-width-0">
                                    <h5 class="card-title mb-1 fw-semibold text-truncate d-flex align-items-center gap-2" :title="card.nome">
                                        <i class="bi bi-credit-card text-primary flex-shrink-0" aria-hidden="true"></i>
                                        {{ card.nome }}
                                    </h5>
                                    <div class="d-flex align-items-center gap-2 flex-wrap">
                                        <!-- Bandeira -->
                                        <span class="badge bg-secondary rounded-pill">
                                            {{ card.bandeira || '—' }}
                                        </span>
                                        <!-- Fechamento -->
                                        <span class="text-muted small d-flex align-items-center gap-1">
                                            <i class="bi bi-calendar-event" aria-hidden="true"></i>
                                            Fecha dia {{ card.diaFechamento }}
                                        </span>
                                    </div>
                                </div>

                                <!-- Botões de ação -->
                                <div class="d-flex gap-1 flex-shrink-0">
                                    <button
                                        class="btn btn-sm btn-outline-secondary"
                                        :aria-label="'Editar cartão ' + card.nome"
                                        :title="'Editar ' + card.nome"
                                        @click="onEditCard(card)"
                                    >
                                        <i class="bi bi-pencil" aria-hidden="true"></i>
                                    </button>
                                    <button
                                        class="btn btn-sm btn-outline-danger"
                                        :aria-label="'Excluir cartão ' + card.nome"
                                        :title="'Excluir ' + card.nome"
                                        @click="onDeleteCard(card)"
                                    >
                                        <i class="bi bi-trash" aria-hidden="true"></i>
                                    </button>
                                </div>
                            </div>

                            <!-- Divisor -->
                            <hr class="my-0" />

                            <!-- Informações financeiras -->
                            <div class="d-flex flex-column gap-2">

                                <!-- Limite total -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-wallet2" aria-hidden="true"></i>
                                        <span>Limite</span>
                                    </div>
                                    <span
                                        class="fw-semibold"
                                        :aria-label="'Limite total: ' + formatCurrency(card.limite)"
                                    >
                                        {{ formatCurrency(card.limite) }}
                                    </span>
                                </div>

                                <!-- Período de faturamento corrente -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-calendar-range" aria-hidden="true"></i>
                                        <span>Período atual</span>
                                    </div>
                                    <span
                                        class="small text-muted"
                                        :aria-label="'Período de faturamento: ' + formatPeriodLabel(getCurrentPeriod(card))"
                                    >
                                        {{ formatPeriodLabel(getCurrentPeriod(card)) }}
                                    </span>
                                </div>

                                <!-- Total da fatura do período corrente -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-receipt" aria-hidden="true"></i>
                                        <span>Total da fatura</span>
                                    </div>
                                    <span
                                        class="fw-bold"
                                        :class="getInvoiceTotal(card) > 0 ? 'text-danger' : 'text-secondary'"
                                        :aria-label="'Total da fatura: ' + formatCurrency(getInvoiceTotal(card))"
                                    >
                                        {{ formatCurrency(getInvoiceTotal(card)) }}
                                    </span>
                                </div>

                                <!-- Despesas pendentes -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-hourglass-split text-warning" aria-hidden="true"></i>
                                        <span>Pendentes</span>
                                    </div>
                                    <span
                                        class="fw-semibold"
                                        :class="getPendingTotal(card) > 0 ? 'text-warning' : 'text-secondary'"
                                        :aria-label="'Total de despesas pendentes: ' + formatCurrency(getPendingTotal(card))"
                                    >
                                        {{ formatCurrency(getPendingTotal(card)) }}
                                    </span>
                                </div>

                                <!-- Limite disponível -->
                                <div class="d-flex align-items-center justify-content-between">
                                    <div class="d-flex align-items-center gap-2 text-muted small">
                                        <i class="bi bi-check-circle-fill text-success" aria-hidden="true"></i>
                                        <span>Disponível</span>
                                    </div>
                                    <span
                                        class="fw-bold fs-6"
                                        :class="limitColorClass(getAvailableLimit(card))"
                                        :aria-label="'Limite disponível: ' + formatCurrency(getAvailableLimit(card))"
                                    >
                                        {{ formatCurrency(getAvailableLimit(card)) }}
                                    </span>
                                </div>

                            </div>

                            <!-- Divisor -->
                            <hr class="my-0" />

                            <!-- Botão Pagar Fatura -->
                            <!-- Req 10.10: botão de ação para registrar pagamento da fatura -->
                            <div class="d-grid">
                                <button
                                    class="btn btn-outline-primary d-flex align-items-center justify-content-center gap-2"
                                    :disabled="getInvoiceTotal(card) === 0"
                                    :aria-label="'Pagar fatura do cartão ' + card.nome"
                                    :title="getInvoiceTotal(card) === 0 ? 'Nenhuma despesa na fatura atual' : 'Registrar pagamento da fatura'"
                                    @click="onPayInvoice(card)"
                                >
                                    <i class="bi bi-cash-coin" aria-hidden="true"></i>
                                    Pagar Fatura
                                    <span
                                        v-if="getInvoiceTotal(card) > 0"
                                        class="badge bg-primary ms-1"
                                    >
                                        {{ formatCurrency(getInvoiceTotal(card)) }}
                                    </span>
                                </button>
                            </div>

                        </div>
                    </article>
                </div>
            </div>

            <!--
                InvoicePaymentModal — Req 10.5, 10.6
                Abre reativamente quando payingCard é não-nulo.
            -->
            <invoice-payment-modal
                :card="payingCard"
                @close="onPaymentClose"
            />

            <!-- CardForm modal — Req 3.1–3.4, 3.7, 9.4 -->
            <card-form
                ref="cardFormRef"
                :editing-card="editingCard"
                @close="onFormClose"
            />

        </div>
    `,
}
/**
 * TransactionsView — listagem de transações com filtros e resumo financeiro.
 *
 * Funcionalidades:
 *  - Painel de filtros: período (mês/ano), tipo, categoria, origem e status.
 *  - Barra de resumo: total receitas, total despesas e saldo líquido do conjunto filtrado.
 *  - Lista ordenada por data decrescente com distinção visual entre pendente e efetivada.
 *
 * Req 5.8: filtros por período, tipo, categoria, origem e status.
 * Req 5.9: totais de receitas, despesas e saldo líquido (pendentes + efetivadas).
 * Req 5.10: distinção visual entre transações pendentes e efetivadas.
 */
const TransactionsView = {
    setup() {
        const now = new Date()

        // -------------------------------------------------------
        // Estado dos filtros (Req 5.8)
        // -------------------------------------------------------

        /** Mês selecionado (1–12); padrão: mês corrente */
        const filterMonth = ref(now.getMonth() + 1)

        /** Ano selecionado; padrão: ano corrente */
        const filterYear = ref(now.getFullYear())

        /** Tipo selecionado: '' = todos, 'receita' ou 'despesa' */
        const filterTipo = ref('')

        /** ID de categoria selecionado; '' = todas */
        const filterCategoria = ref('')

        /** Origem composta: '' = todas, ou 'conta:ID' / 'cartao:ID' */
        const filterOrigem = ref('')

        /** Status selecionado: '' = todos, 'pendente' ou 'efetivada' */
        const filterStatus = ref('')

        // -------------------------------------------------------
        // Dados computados do store
        // -------------------------------------------------------

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /**
         * Categorias filtradas pelo tipo selecionado.
         * Se tipo for '' exibe todas as categorias.
         */
        const categoriasFiltradas = computed(() => {
            if (!filterTipo.value) return todasCategorias.value
            return todasCategorias.value.filter(c => c.tipo === filterTipo.value)
        })

        /**
         * Lista de origens para o select: contas e cartões unificados.
         * Cada item: { key: 'conta:ID' | 'cartao:ID', label: string }
         */
        const origens = computed(() => {
            const contas = store.data.accounts.map(a => ({
                key: `conta:${a.id}`,
                label: a.nome,
                tipo: 'conta',
            }))
            const cartoes = store.data.cards.map(c => ({
                key: `cartao:${c.id}`,
                label: c.nome,
                tipo: 'cartao',
            }))
            return [...contas, ...cartoes]
        })

        /** Array de anos disponíveis no selector (5 anos atrás até 2 anos à frente) */
        const anosDisponiveis = computed(() => {
            const anos = []
            for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 2; y++) {
                anos.push(y)
            }
            return anos
        })

        // -------------------------------------------------------
        // Lógica de filtragem (Req 5.8)
        // -------------------------------------------------------

        /**
         * Transações filtradas e ordenadas por data decrescente (mais recente primeiro).
         * Aplica: período, tipo, categoria, origem e status.
         */
        const transacoesFiltradas = computed(() => {
            // 1. Filtrar pelo período (mês/ano) usando CalculationService
            let resultado = CalculationService.getTransactionsByPeriod(
                store.data.transactions,
                filterMonth.value,
                filterYear.value
            )

            // 2. Filtrar por tipo
            if (filterTipo.value) {
                resultado = resultado.filter(t => t.tipo === filterTipo.value)
            }

            // 3. Filtrar por categoria
            if (filterCategoria.value) {
                resultado = resultado.filter(t => t.categoriaId === filterCategoria.value)
            }

            // 4. Filtrar por origem
            if (filterOrigem.value) {
                const [origemTipo, origemId] = filterOrigem.value.split(':')
                resultado = resultado.filter(
                    t => t.origemTipo === origemTipo && t.origemId === origemId
                )
            }

            // 5. Filtrar por status
            if (filterStatus.value) {
                resultado = resultado.filter(t => t.status === filterStatus.value)
            }

            // 6. Ordenar por data decrescente (mais recente primeiro)
            return [...resultado].sort((a, b) => b.data.localeCompare(a.data))
        })

        // -------------------------------------------------------
        // Resumo financeiro (Req 5.9)
        // -------------------------------------------------------

        /**
         * Totais calculados sobre o conjunto filtrado (pendentes + efetivadas).
         * Req 5.9: inclui ambos os status.
         */
        const totais = computed(() => {
            const txs = transacoesFiltradas.value
            const totalReceitas = txs
                .filter(t => t.tipo === 'receita')
                .reduce((sum, t) => sum + t.valor, 0)
            const totalDespesas = txs
                .filter(t => t.tipo === 'despesa')
                .reduce((sum, t) => sum + t.valor, 0)
            return {
                receitas: totalReceitas,
                despesas: totalDespesas,
                saldo: totalReceitas - totalDespesas,
            }
        })

        // -------------------------------------------------------
        // Resolução de nomes (categorias e origens)
        // -------------------------------------------------------

        /**
         * Retorna o nome de uma categoria pelo seu ID.
         * Busca primeiro nas padrão, depois nas personalizadas.
         *
         * @param {string} categoriaId
         * @returns {string}
         */
        function getNomeCategoria(categoriaId) {
            const cat = todasCategorias.value.find(c => c.id === categoriaId)
            return cat ? cat.nome : '—'
        }

        /**
         * Retorna o nome da origem (conta ou cartão) de uma transação.
         *
         * @param {{ origemTipo: string, origemId: string }} transacao
         * @returns {string}
         */
        function getNomeOrigem(transacao) {
            if (transacao.origemTipo === 'conta') {
                const conta = store.data.accounts.find(a => a.id === transacao.origemId)
                return conta ? conta.nome : '—'
            }
            if (transacao.origemTipo === 'cartao') {
                const cartao = store.data.cards.find(c => c.id === transacao.origemId)
                return cartao ? cartao.nome : '—'
            }
            return '—'
        }

        // -------------------------------------------------------
        // Ações dos filtros
        // -------------------------------------------------------

        /**
         * Reseta todos os filtros para os valores padrão.
         * Mantém período no mês/ano corrente (padrão de Req 5.8).
         */
        function limparFiltros() {
            filterMonth.value = now.getMonth() + 1
            filterYear.value = now.getFullYear()
            filterTipo.value = ''
            filterCategoria.value = ''
            filterOrigem.value = ''
            filterStatus.value = ''
        }

        /**
         * Quando o tipo muda, limpa a categoria se ela não pertence ao novo tipo.
         * Evita filtros inconsistentes (ex.: categoria de receita com tipo despesa).
         */
        watch(filterTipo, (novoTipo) => {
            if (!filterCategoria.value) return
            const cat = todasCategorias.value.find(c => c.id === filterCategoria.value)
            if (cat && novoTipo && cat.tipo !== novoTipo) {
                filterCategoria.value = ''
            }
        })

        // -------------------------------------------------------
        // Helpers de apresentação
        // -------------------------------------------------------

        /** Nomes abreviados dos meses para o seletor */
        const NOMES_MESES = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
        ]

        // -------------------------------------------------------
        // Integração com TransactionForm
        // -------------------------------------------------------

        /** Referência ao componente TransactionForm para chamar open() */
        const transactionFormRef = ref(null)

        /** Transação sendo editada; null quando o modal está em modo criação */
        const editingTransaction = ref(null)

        /** Abre o TransactionForm em modo criação */
        function onNewTransaction() {
            editingTransaction.value = null
            transactionFormRef.value?.open()
        }

        /** Abre o TransactionForm em modo edição com a transação selecionada */
        function onEditTransaction(transaction) {
            editingTransaction.value = transaction
            transactionFormRef.value?.open()
        }

        /** Limpa o estado de edição quando o modal é fechado */
        function onFormClose() {
            editingTransaction.value = null
        }

        /**
         * Exibe confirmação e exclui a transação.
         * Req 5.7: confirmação antes de excluir + recálculo da conta/fatura afetados.
         *
         * @param {Object} transaction — Transação a ser excluída.
         */
        async function onDeleteTransaction(transaction) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir a transação "${transaction.descricao}"? ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Transação'
            )
            if (!confirmed) return

            store.data.transactions = store.data.transactions.filter(
                t => t.id !== transaction.id
            )

            scheduleAutoSave()
            NotificationService.success(`Transação "${transaction.descricao}" excluída com sucesso.`)
        }

        /**
         * Alterna o status de uma transação de conta bancária entre "pendente" e "efetivada".
         * Req 10.4: efetivar manualmente transação pendente de conta bancária.
         * Req 10.9: reverter de "efetivada" para "pendente" com recálculo do saldo.
         *
         * O recálculo do saldo da conta associada ocorre automaticamente via
         * CalculationService.getAccountBalance, que filtra por status.
         *
         * @param {Object} transaction — Transação a ser alternada.
         */
        function toggleTransactionStatus(transaction) {
            if (transaction.origemTipo !== 'conta') return

            const novoStatus = transaction.status === 'pendente' ? 'efetivada' : 'pendente'
            transaction.status = novoStatus
            transaction.atualizadoEm = new Date().toISOString()

            scheduleAutoSave()

            const mensagem = novoStatus === 'efetivada'
                ? `Transação "${transaction.descricao}" efetivada com sucesso.`
                : `Transação "${transaction.descricao}" revertida para pendente.`
            NotificationService.success(mensagem)
        }

        return {
            // filtros
            filterMonth,
            filterYear,
            filterTipo,
            filterCategoria,
            filterOrigem,
            filterStatus,
            // dados
            categoriasFiltradas,
            origens,
            anosDisponiveis,
            transacoesFiltradas,
            totais,
            NOMES_MESES,
            // helpers
            getNomeCategoria,
            getNomeOrigem,
            limparFiltros,
            formatCurrency,
            formatDate,
            // form
            transactionFormRef,
            editingTransaction,
            onNewTransaction,
            onEditTransaction,
            onDeleteTransaction,
            toggleTransactionStatus,
            onFormClose,
        }
    },

    template: `
        <div class="container py-4">

            <!-- ================================================
                 Cabeçalho
                 ================================================ -->
            <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                <div>
                    <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                        <i class="bi bi-arrow-left-right text-primary" aria-hidden="true"></i>
                        Transações
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ transacoesFiltradas.length }}
                        {{ transacoesFiltradas.length === 1 ? 'transação encontrada' : 'transações encontradas' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewTransaction"
                    aria-label="Adicionar nova transação"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Nova Transação
                </button>
            </div>

            <!-- ================================================
                 Painel de filtros (Req 5.8)
                 ================================================ -->
            <section
                class="card border-0 shadow-sm mb-4"
                aria-label="Filtros de transações"
            >
                <div class="card-body">
                    <div class="d-flex align-items-center justify-content-between mb-3">
                        <h6 class="card-title mb-0 d-flex align-items-center gap-2 fw-semibold">
                            <i class="bi bi-funnel text-primary" aria-hidden="true"></i>
                            Filtros
                        </h6>
                        <button
                            type="button"
                            class="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
                            aria-label="Limpar todos os filtros"
                            @click="limparFiltros"
                        >
                            <i class="bi bi-x-circle" aria-hidden="true"></i>
                            Limpar filtros
                        </button>
                    </div>

                    <div class="row g-3">

                        <!-- Mês -->
                        <div class="col-6 col-sm-4 col-md-2">
                            <label for="filtroMes" class="form-label form-label-sm">Mês</label>
                            <select
                                id="filtroMes"
                                v-model.number="filterMonth"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por mês"
                            >
                                <option
                                    v-for="(nome, idx) in NOMES_MESES"
                                    :key="idx + 1"
                                    :value="idx + 1"
                                >
                                    {{ nome }}
                                </option>
                            </select>
                        </div>

                        <!-- Ano -->
                        <div class="col-6 col-sm-4 col-md-2">
                            <label for="filtroAno" class="form-label form-label-sm">Ano</label>
                            <select
                                id="filtroAno"
                                v-model.number="filterYear"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por ano"
                            >
                                <option
                                    v-for="ano in anosDisponiveis"
                                    :key="ano"
                                    :value="ano"
                                >
                                    {{ ano }}
                                </option>
                            </select>
                        </div>

                        <!-- Tipo -->
                        <div class="col-12 col-sm-4 col-md-2">
                            <label for="filtroTipo" class="form-label form-label-sm">Tipo</label>
                            <select
                                id="filtroTipo"
                                v-model="filterTipo"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por tipo de transação"
                            >
                                <option value="">Todos</option>
                                <option value="receita">Receitas</option>
                                <option value="despesa">Despesas</option>
                            </select>
                        </div>

                        <!-- Categoria -->
                        <div class="col-12 col-sm-6 col-md-2">
                            <label for="filtroCategoria" class="form-label form-label-sm">Categoria</label>
                            <select
                                id="filtroCategoria"
                                v-model="filterCategoria"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por categoria"
                            >
                                <option value="">Todas</option>
                                <option
                                    v-for="cat in categoriasFiltradas"
                                    :key="cat.id"
                                    :value="cat.id"
                                >
                                    {{ cat.nome }}
                                </option>
                            </select>
                        </div>

                        <!-- Origem -->
                        <div class="col-12 col-sm-6 col-md-2">
                            <label for="filtroOrigem" class="form-label form-label-sm">Origem</label>
                            <select
                                id="filtroOrigem"
                                v-model="filterOrigem"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por origem (conta ou cartão)"
                            >
                                <option value="">Todas</option>
                                <optgroup v-if="origens.filter(o => o.tipo === 'conta').length" label="Contas Bancárias">
                                    <option
                                        v-for="o in origens.filter(o => o.tipo === 'conta')"
                                        :key="o.key"
                                        :value="o.key"
                                    >
                                        {{ o.label }}
                                    </option>
                                </optgroup>
                                <optgroup v-if="origens.filter(o => o.tipo === 'cartao').length" label="Cartões de Crédito">
                                    <option
                                        v-for="o in origens.filter(o => o.tipo === 'cartao')"
                                        :key="o.key"
                                        :value="o.key"
                                    >
                                        {{ o.label }}
                                    </option>
                                </optgroup>
                            </select>
                        </div>

                        <!-- Status -->
                        <div class="col-12 col-sm-6 col-md-2">
                            <label for="filtroStatus" class="form-label form-label-sm">Status</label>
                            <select
                                id="filtroStatus"
                                v-model="filterStatus"
                                class="form-select form-select-sm"
                                aria-label="Filtrar por status da transação"
                            >
                                <option value="">Todos</option>
                                <option value="pendente">Pendente</option>
                                <option value="efetivada">Efetivada</option>
                            </select>
                        </div>

                    </div>
                </div>
            </section>

            <!-- ================================================
                 Barra de resumo — Req 5.9
                 Inclui pendentes + efetivadas do conjunto filtrado
                 ================================================ -->
            <section
                class="row g-3 mb-4"
                aria-label="Resumo financeiro do período filtrado"
            >
                <!-- Total Receitas -->
                <div class="col-12 col-md-4">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body d-flex align-items-center gap-3">
                            <div
                                class="rounded-circle bg-success bg-opacity-10 d-flex align-items-center justify-content-center flex-shrink-0"
                                style="width:48px;height:48px"
                                aria-hidden="true"
                            >
                                <i class="bi bi-arrow-up-circle-fill text-success fs-4"></i>
                            </div>
                            <div>
                                <p class="text-muted small mb-1">Total Receitas</p>
                                <p
                                    class="fw-bold fs-5 mb-0 text-success"
                                    :aria-label="'Total de receitas: ' + formatCurrency(totais.receitas)"
                                >
                                    {{ formatCurrency(totais.receitas) }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Total Despesas -->
                <div class="col-12 col-md-4">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body d-flex align-items-center gap-3">
                            <div
                                class="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center flex-shrink-0"
                                style="width:48px;height:48px"
                                aria-hidden="true"
                            >
                                <i class="bi bi-arrow-down-circle-fill text-danger fs-4"></i>
                            </div>
                            <div>
                                <p class="text-muted small mb-1">Total Despesas</p>
                                <p
                                    class="fw-bold fs-5 mb-0 text-danger"
                                    :aria-label="'Total de despesas: ' + formatCurrency(totais.despesas)"
                                >
                                    {{ formatCurrency(totais.despesas) }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Saldo Líquido -->
                <div class="col-12 col-md-4">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body d-flex align-items-center gap-3">
                            <div
                                class="rounded-circle bg-opacity-10 d-flex align-items-center justify-content-center flex-shrink-0"
                                :class="totais.saldo >= 0 ? 'bg-primary' : 'bg-danger'"
                                style="width:48px;height:48px"
                                aria-hidden="true"
                            >
                                <i
                                    class="fs-4"
                                    :class="totais.saldo >= 0 ? 'bi bi-wallet2 text-primary' : 'bi bi-wallet2 text-danger'"
                                ></i>
                            </div>
                            <div>
                                <p class="text-muted small mb-1">Saldo Líquido</p>
                                <p
                                    class="fw-bold fs-5 mb-0"
                                    :class="totais.saldo >= 0 ? 'text-primary' : 'text-danger'"
                                    :aria-label="'Saldo líquido: ' + formatCurrency(totais.saldo)"
                                >
                                    {{ formatCurrency(totais.saldo) }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ================================================
                 Lista de transações (Req 5.10)
                 ================================================ -->

            <!-- Estado vazio -->
            <div
                v-if="transacoesFiltradas.length === 0"
                class="text-center py-5 bg-white rounded-3 border shadow-sm"
                role="status"
                aria-label="Nenhuma transação encontrada"
            >
                <i class="bi bi-inbox display-3 text-muted mb-3 d-block" aria-hidden="true"></i>
                <h5 class="fw-semibold text-dark mb-2">Nenhuma transação encontrada</h5>
                <p class="text-muted mb-0 px-3">
                    Nenhuma transação corresponde aos filtros aplicados para o período selecionado.
                </p>
            </div>

            <!-- Tabela de transações -->
            <div
                v-else
                class="card border-0 shadow-sm"
                role="list"
                aria-label="Lista de transações"
            >
                <!-- Cabeçalho da tabela (visível em telas médias+) -->
                <div
                    class="d-none d-md-flex align-items-center px-3 py-2 border-bottom bg-light text-muted small fw-semibold rounded-top"
                    aria-hidden="true"
                >
                    <div style="width:90px" class="flex-shrink-0">Data</div>
                    <div class="flex-grow-1 px-2">Descrição</div>
                    <div style="width:130px" class="flex-shrink-0 px-2">Categoria</div>
                    <div style="width:140px" class="flex-shrink-0 px-2">Origem</div>
                    <div style="width:85px" class="flex-shrink-0 px-2 text-end">Valor</div>
                    <div style="width:100px" class="flex-shrink-0 text-center">Status</div>
                </div>

                <!-- Linhas de transação -->
                <article
                    v-for="tx in transacoesFiltradas"
                    :key="tx.id"
                    role="listitem"
                    class="d-flex flex-column flex-md-row align-items-md-center px-3 py-3 border-bottom gap-2"
                    :class="tx.status === 'pendente' ? 'opacity-75' : ''"
                    :aria-label="tx.descricao + ', ' + (tx.tipo === 'receita' ? 'receita' : 'despesa') + ', ' + formatCurrency(tx.valor) + ', ' + (tx.status === 'pendente' ? 'pendente' : 'efetivada')"
                >

                    <!-- Data -->
                    <div
                        class="flex-shrink-0 text-muted small"
                        style="width:90px"
                        :class="tx.status === 'pendente' ? 'fst-italic' : ''"
                    >
                        {{ formatDate(tx.data) }}
                    </div>

                    <!-- Descrição + tipo badge (mobile: linha principal) -->
                    <div class="flex-grow-1 px-md-2 min-width-0">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                            <span
                                class="text-truncate fw-semibold"
                                :class="tx.status === 'pendente' ? 'text-muted fst-italic' : 'text-dark'"
                                :title="tx.descricao"
                                style="max-width:100%"
                            >
                                {{ tx.descricao }}
                            </span>
                            <!-- Badge tipo: Receita / Despesa -->
                            <span
                                class="badge rounded-pill flex-shrink-0"
                                :class="tx.tipo === 'receita' ? 'bg-success' : 'bg-danger'"
                            >
                                {{ tx.tipo === 'receita' ? 'Receita' : 'Despesa' }}
                            </span>
                        </div>
                    </div>

                    <!-- Categoria -->
                    <div
                        class="flex-shrink-0 small text-muted d-flex align-items-center gap-1"
                        style="width:130px"
                    >
                        <i class="bi bi-tag" aria-hidden="true"></i>
                        <span class="text-truncate" :title="getNomeCategoria(tx.categoriaId)">
                            {{ getNomeCategoria(tx.categoriaId) }}
                        </span>
                    </div>

                    <!-- Origem: conta ou cartão -->
                    <div
                        class="flex-shrink-0 small text-muted d-flex align-items-center gap-1"
                        style="width:140px"
                    >
                        <!-- Ícone diferenciado: banco para conta, cartão para cartão (Req 5.10) -->
                        <i
                            class="flex-shrink-0"
                            :class="tx.origemTipo === 'conta' ? 'bi bi-bank' : 'bi bi-credit-card'"
                            :aria-label="tx.origemTipo === 'conta' ? 'Conta bancária' : 'Cartão de crédito'"
                        ></i>
                        <span class="text-truncate" :title="getNomeOrigem(tx)">
                            {{ getNomeOrigem(tx) }}
                        </span>
                    </div>

                    <!-- Valor: verde para receita, vermelho para despesa -->
                    <div
                        class="flex-shrink-0 fw-semibold text-md-end"
                        style="width:85px"
                        :class="tx.tipo === 'receita' ? 'text-success' : 'text-danger'"
                        :aria-label="formatCurrency(tx.valor)"
                    >
                        {{ tx.tipo === 'receita' ? '+' : '−' }}{{ formatCurrency(tx.valor) }}
                    </div>

                    <!-- Status com ícone — Req 5.10: distinção visual pendente vs efetivada -->
                    <div
                        class="flex-shrink-0 text-center d-flex align-items-center justify-content-md-center gap-1"
                        style="width:100px"
                    >
                        <template v-if="tx.status === 'pendente'">
                            <!--
                                Pendente: ícone de relógio amarelo + texto em muted/itálico.
                                Req 5.10: indicador visual para transações pendentes.
                            -->
                            <i
                                class="bi bi-clock text-warning"
                                aria-hidden="true"
                                title="Pendente"
                            ></i>
                            <span class="small text-muted fst-italic">Pendente</span>
                        </template>
                        <template v-else>
                            <!--
                                Efetivada: ícone de check verde.
                                Req 5.10: indicador visual para transações efetivadas.
                            -->
                            <i
                                class="bi bi-check-circle-fill text-success"
                                aria-hidden="true"
                                title="Efetivada"
                            ></i>
                            <span class="small text-success">Efetivada</span>
                        </template>
                    </div>

                    <!-- Ações da linha -->
                    <div class="d-flex gap-1 flex-shrink-0 ms-md-2">
                        <!-- Botão de efetivação/reversão — apenas para transações de conta bancária (Req 10.4, 10.9) -->
                        <button
                            v-if="tx.origemTipo === 'conta'"
                            class="btn btn-sm"
                            :class="tx.status === 'pendente' ? 'btn-outline-success' : 'btn-outline-warning'"
                            :aria-label="tx.status === 'pendente' ? 'Efetivar transação ' + tx.descricao : 'Reverter transação ' + tx.descricao + ' para pendente'"
                            :title="tx.status === 'pendente' ? 'Marcar como efetivada' : 'Reverter para pendente'"
                            @click="toggleTransactionStatus(tx)"
                        >
                            <i
                                :class="tx.status === 'pendente' ? 'bi bi-check-circle' : 'bi bi-arrow-counterclockwise'"
                                aria-hidden="true"
                            ></i>
                        </button>
                        <button
                            class="btn btn-sm btn-outline-secondary"
                            :aria-label="'Editar transação ' + tx.descricao"
                            :title="'Editar ' + tx.descricao"
                            @click="onEditTransaction(tx)"
                        >
                            <i class="bi bi-pencil" aria-hidden="true"></i>
                        </button>
                        <button
                            class="btn btn-sm btn-outline-danger"
                            :aria-label="'Excluir transação ' + tx.descricao"
                            :title="'Excluir ' + tx.descricao"
                            @click="onDeleteTransaction(tx)"
                        >
                            <i class="bi bi-trash" aria-hidden="true"></i>
                        </button>
                    </div>

                </article>
            </div>

        </div>

        <!-- Modal de criação/edição de transação -->
        <transaction-form
            ref="transactionFormRef"
            :editing-transaction="editingTransaction"
            @close="onFormClose"
        />

    `,
}

// ============================================================
// TRANSACTION FORM — Modal de criação e edição de transações
// ============================================================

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
                const today = new Date()
                form.descricao = ''
                form.valor = null
                form.data = today.toISOString().split('T')[0]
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
                        store.data.transactions[index] = {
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

const BudgetView = {
    setup() {
        const now = new Date()

        // -------------------------------------------------------
        // Estado dos filtros de período
        // -------------------------------------------------------

        /** Mês selecionado (1–12); padrão: mês corrente */
        const filterMonth = ref(now.getMonth() + 1)

        /** Ano selecionado; padrão: ano corrente */
        const filterYear = ref(now.getFullYear())

        /** Array de anos disponíveis (5 anos atrás até 2 anos à frente) */
        const anosDisponiveis = computed(() => {
            const anos = []
            for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 2; y++) {
                anos.push(y)
            }
            return anos
        })

        /** Nomes completos dos meses para o seletor */
        const NOMES_MESES = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
        ]

        // -------------------------------------------------------
        // Dados computados
        // -------------------------------------------------------

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /**
         * Orçamentos filtrados pelo período selecionado com dados
         * calculados: categoria nome, valor realizado, diferença e flag de alerta.
         *
         * Req 6.3: valor planejado, valor realizado e diferença por categoria.
         * Req 6.7: destaque visual para despesas onde realizado > planejado.
         */
        const orcamentosPeriodo = computed(() => {
            const budgets = store.data.budgets.filter(
                b => b.mes === filterMonth.value && b.ano === filterYear.value
            )

            return budgets.map(budget => {
                const categoria = todasCategorias.value.find(c => c.id === budget.categoriaId)
                const nomeCategoria = categoria ? categoria.nome : '—'
                const realizado = CalculationService.getBudgetRealized(
                    budget.categoriaId,
                    filterMonth.value,
                    filterYear.value,
                    store.data.transactions
                )
                const diferenca = budget.valorPlanejado - realizado
                // Req 6.7: destaque em vermelho para despesas onde realizado > planejado
                const excedido = budget.tipo === 'despesa' && realizado > budget.valorPlanejado

                return {
                    ...budget,
                    nomeCategoria,
                    realizado,
                    diferenca,
                    excedido,
                }
            })
        })

        /**
         * Resumo do orçamento do período.
         * Req 6.6: total planejado/realizado de receitas e despesas,
         * saldo líquido planejado e realizado.
         */
        const resumo = computed(() => {
            const items = orcamentosPeriodo.value

            const receitasPlanejado = items
                .filter(i => i.tipo === 'receita')
                .reduce((sum, i) => sum + i.valorPlanejado, 0)

            const receitasRealizado = items
                .filter(i => i.tipo === 'receita')
                .reduce((sum, i) => sum + i.realizado, 0)

            const despesasPlanejado = items
                .filter(i => i.tipo === 'despesa')
                .reduce((sum, i) => sum + i.valorPlanejado, 0)

            const despesasRealizado = items
                .filter(i => i.tipo === 'despesa')
                .reduce((sum, i) => sum + i.realizado, 0)

            return {
                receitasPlanejado,
                receitasRealizado,
                despesasPlanejado,
                despesasRealizado,
                saldoLiquidoPlanejado: receitasPlanejado - despesasPlanejado,
                saldoLiquidoRealizado: receitasRealizado - despesasRealizado,
            }
        })

        // -------------------------------------------------------
        // BudgetForm — estado do modal
        // -------------------------------------------------------

        /** Referência ao componente BudgetForm para chamar open() */
        const budgetFormRef = ref(null)

        /** Orçamento sendo editado; null quando o modal está em modo criação */
        const editingBudget = ref(null)

        // -------------------------------------------------------
        // Ações
        // -------------------------------------------------------

        /**
         * Abre o BudgetForm em modo criação.
         * Req 6.1: formulário de novo orçamento.
         */
        function onNewBudget() {
            editingBudget.value = null
            budgetFormRef.value?.open()
        }

        /**
         * Abre o BudgetForm em modo edição com o orçamento selecionado.
         * Req 6.4: editar valor planejado do orçamento.
         */
        function onEditBudget(budget) {
            editingBudget.value = budget
            budgetFormRef.value?.open()
        }

        /**
         * Callback quando o BudgetForm é fechado.
         * Limpa o estado de edição.
         */
        function onFormClose() {
            editingBudget.value = null
        }

        /**
         * Exclui um orçamento com confirmação.
         * Req 6.5: confirmação antes de excluir, remove apenas o planejamento sem afetar transações.
         */
        async function onDeleteBudget(budget) {
            const confirmed = await NotificationService.confirm(
                `Tem certeza que deseja excluir o orçamento de "${budget.nomeCategoria}"? ` +
                `Esta ação não pode ser desfeita.`,
                'Excluir Orçamento'
            )
            if (!confirmed) return

            store.data.budgets = store.data.budgets.filter(b => b.id !== budget.id)
            scheduleAutoSave()
            NotificationService.success(`Orçamento de "${budget.nomeCategoria}" excluído com sucesso.`)
        }

        return {
            // Filtros
            filterMonth,
            filterYear,
            anosDisponiveis,
            NOMES_MESES,
            // Dados
            orcamentosPeriodo,
            resumo,
            // BudgetForm
            budgetFormRef,
            editingBudget,
            onFormClose,
            // Ações
            onNewBudget,
            onEditBudget,
            onDeleteBudget,
            // Utilitários
            formatCurrency,
        }
    },

    template: `
        <div class="container py-4">

            <!-- ================================================
                 Cabeçalho
                 ================================================ -->
            <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                <div>
                    <h2 class="mb-0 fw-bold d-flex align-items-center gap-2">
                        <i class="bi bi-piggy-bank text-primary" aria-hidden="true"></i>
                        Orçamento
                    </h2>
                    <p class="text-muted small mb-0 mt-1">
                        {{ orcamentosPeriodo.length }}
                        {{ orcamentosPeriodo.length === 1 ? 'item de orçamento' : 'itens de orçamento' }}
                    </p>
                </div>
                <button
                    class="btn btn-primary d-flex align-items-center gap-2"
                    @click="onNewBudget"
                    aria-label="Adicionar novo orçamento"
                >
                    <i class="bi bi-plus-circle" aria-hidden="true"></i>
                    Novo Orçamento
                </button>
            </div>

            <!-- ================================================
                 Seletor de período
                 ================================================ -->
            <section
                class="card border-0 shadow-sm mb-4"
                aria-label="Seletor de período do orçamento"
            >
                <div class="card-body">
                    <h6 class="card-title mb-3 d-flex align-items-center gap-2 fw-semibold">
                        <i class="bi bi-calendar3 text-primary" aria-hidden="true"></i>
                        Período
                    </h6>
                    <div class="row g-3">
                        <!-- Mês -->
                        <div class="col-6 col-sm-4 col-md-3">
                            <label for="budgetFiltroMes" class="form-label form-label-sm">Mês</label>
                            <select
                                id="budgetFiltroMes"
                                v-model.number="filterMonth"
                                class="form-select form-select-sm"
                                aria-label="Selecionar mês do orçamento"
                            >
                                <option
                                    v-for="(nome, idx) in NOMES_MESES"
                                    :key="idx + 1"
                                    :value="idx + 1"
                                >
                                    {{ nome }}
                                </option>
                            </select>
                        </div>

                        <!-- Ano -->
                        <div class="col-6 col-sm-4 col-md-3">
                            <label for="budgetFiltroAno" class="form-label form-label-sm">Ano</label>
                            <select
                                id="budgetFiltroAno"
                                v-model.number="filterYear"
                                class="form-select form-select-sm"
                                aria-label="Selecionar ano do orçamento"
                            >
                                <option
                                    v-for="ano in anosDisponiveis"
                                    :key="ano"
                                    :value="ano"
                                >
                                    {{ ano }}
                                </option>
                            </select>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ================================================
                 Resumo do orçamento — Req 6.6
                 ================================================ -->
            <section
                class="row g-3 mb-4"
                aria-label="Resumo do orçamento do período"
            >
                <!-- Total Receitas Planejado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Receitas Planejadas</p>
                            <p class="fw-bold text-success mb-0">
                                {{ formatCurrency(resumo.receitasPlanejado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Total Receitas Realizado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Receitas Realizadas</p>
                            <p class="fw-bold text-success mb-0">
                                {{ formatCurrency(resumo.receitasRealizado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Total Despesas Planejado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Despesas Planejadas</p>
                            <p class="fw-bold text-danger mb-0">
                                {{ formatCurrency(resumo.despesasPlanejado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Total Despesas Realizado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Despesas Realizadas</p>
                            <p class="fw-bold text-danger mb-0">
                                {{ formatCurrency(resumo.despesasRealizado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Saldo Líquido Planejado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Saldo Planejado</p>
                            <p
                                class="fw-bold mb-0"
                                :class="resumo.saldoLiquidoPlanejado >= 0 ? 'text-primary' : 'text-danger'"
                            >
                                {{ formatCurrency(resumo.saldoLiquidoPlanejado) }}
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Saldo Líquido Realizado -->
                <div class="col-12 col-md-4 col-lg-2">
                    <div class="card border-0 shadow-sm h-100">
                        <div class="card-body text-center">
                            <p class="text-muted small mb-1">Saldo Realizado</p>
                            <p
                                class="fw-bold mb-0"
                                :class="resumo.saldoLiquidoRealizado >= 0 ? 'text-primary' : 'text-danger'"
                            >
                                {{ formatCurrency(resumo.saldoLiquidoRealizado) }}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ================================================
                 Tabela de orçamento — Req 6.3, 6.7
                 ================================================ -->
            <section
                class="card border-0 shadow-sm"
                aria-label="Tabela de orçamento do período"
            >
                <div class="card-body">
                    <h6 class="card-title mb-3 d-flex align-items-center gap-2 fw-semibold">
                        <i class="bi bi-table text-primary" aria-hidden="true"></i>
                        Itens do Orçamento
                    </h6>

                    <!-- Tabela visível quando há itens -->
                    <div v-if="orcamentosPeriodo.length > 0" class="table-responsive">
                        <table class="table table-hover align-middle mb-0">
                            <thead class="table-light">
                                <tr>
                                    <th scope="col">Categoria</th>
                                    <th scope="col">Tipo</th>
                                    <th scope="col" class="text-end">Planejado</th>
                                    <th scope="col" class="text-end">Realizado</th>
                                    <th scope="col" class="text-end">Diferença</th>
                                    <th scope="col" class="text-center">Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="item in orcamentosPeriodo"
                                    :key="item.id"
                                    :class="{ 'table-danger': item.excedido }"
                                >
                                    <td>
                                        <span class="fw-medium">{{ item.nomeCategoria }}</span>
                                        <i
                                            v-if="item.excedido"
                                            class="bi bi-exclamation-triangle-fill text-danger ms-2"
                                            title="Orçamento excedido"
                                            aria-label="Orçamento excedido"
                                        ></i>
                                    </td>
                                    <td>
                                        <span
                                            class="badge"
                                            :class="item.tipo === 'receita' ? 'bg-success' : 'bg-danger'"
                                        >
                                            {{ item.tipo === 'receita' ? 'Receita' : 'Despesa' }}
                                        </span>
                                    </td>
                                    <td class="text-end">{{ formatCurrency(item.valorPlanejado) }}</td>
                                    <td class="text-end">
                                        <span :class="item.excedido ? 'text-danger fw-bold' : ''">
                                            {{ formatCurrency(item.realizado) }}
                                        </span>
                                    </td>
                                    <td class="text-end">
                                        <span
                                            :class="item.diferenca < 0 ? 'text-danger fw-bold' : 'text-success'"
                                        >
                                            {{ formatCurrency(item.diferenca) }}
                                        </span>
                                    </td>
                                    <td class="text-center">
                                        <div class="btn-group btn-group-sm">
                                            <button
                                                type="button"
                                                class="btn btn-outline-primary"
                                                @click="onEditBudget(item)"
                                                :aria-label="'Editar orçamento de ' + item.nomeCategoria"
                                                title="Editar"
                                            >
                                                <i class="bi bi-pencil" aria-hidden="true"></i>
                                            </button>
                                            <button
                                                type="button"
                                                class="btn btn-outline-danger"
                                                @click="onDeleteBudget(item)"
                                                :aria-label="'Excluir orçamento de ' + item.nomeCategoria"
                                                title="Excluir"
                                            >
                                                <i class="bi bi-trash" aria-hidden="true"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- Mensagem quando não há itens -->
                    <div v-else class="text-center py-5">
                        <i class="bi bi-piggy-bank text-muted" style="font-size: 3rem;" aria-hidden="true"></i>
                        <p class="text-muted mt-3 mb-1">Nenhum orçamento cadastrado para este período.</p>
                        <p class="text-muted small">
                            Clique em <strong>Novo Orçamento</strong> para começar a planejar.
                        </p>
                    </div>
                </div>
            </section>

            <!-- Modal de criação/edição de orçamento -->
            <budget-form
                ref="budgetFormRef"
                :editing-budget="editingBudget"
                :filter-month="filterMonth"
                :filter-year="filterYear"
                @close="onFormClose"
            />

        </div>
    `,
}

// ============================================================
// BUDGET FORM — Modal de criação e edição de orçamentos
// ============================================================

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

const ReportsView = {
    setup() {
        const now = new Date()

        // -------------------------------------------------------
        // Estado dos filtros de período
        // -------------------------------------------------------

        /** Mês selecionado (1–12); padrão: mês corrente */
        const filterMonth = ref(now.getMonth() + 1)

        /** Ano selecionado; padrão: ano corrente */
        const filterYear = ref(now.getFullYear())

        /** Array de anos disponíveis (5 anos atrás até 2 anos à frente) */
        const anosDisponiveis = computed(() => {
            const anos = []
            for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 2; y++) {
                anos.push(y)
            }
            return anos
        })

        /** Nomes completos dos meses para o seletor */
        const NOMES_MESES = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
        ]

        // -------------------------------------------------------
        // Dados computados
        // -------------------------------------------------------

        /** Todas as categorias: padrão + personalizadas */
        const todasCategorias = computed(() =>
            [...CATEGORIAS_PADRAO, ...store.data.categories]
        )

        /** Transações do período selecionado */
        const transacoesPeriodo = computed(() =>
            CalculationService.getTransactionsByPeriod(
                store.data.transactions,
                filterMonth.value,
                filterYear.value
            )
        )

        /** Indica se há transações no período selecionado */
        const temTransacoesPeriodo = computed(() => transacoesPeriodo.value.length > 0)

        // -------------------------------------------------------
        // Relatório 1: Fluxo de Caixa (Req 7.1)
        // -------------------------------------------------------

        /**
         * Receitas e despesas agrupadas por categoria no período selecionado.
         * Exibe categoria, total, e totais gerais (receitas, despesas, saldo líquido).
         */
        const fluxoDeCaixa = computed(() => {
            const txs = transacoesPeriodo.value
            if (txs.length === 0) return null

            // Agrupar receitas por categoria
            const receitasMap = {}
            const despesasMap = {}

            txs.forEach(t => {
                const cat = todasCategorias.value.find(c => c.id === t.categoriaId)
                const catNome = cat ? cat.nome : 'Sem categoria'
                if (t.tipo === 'receita') {
                    receitasMap[t.categoriaId] = receitasMap[t.categoriaId] || { nome: catNome, total: 0 }
                    receitasMap[t.categoriaId].total += t.valor
                } else {
                    despesasMap[t.categoriaId] = despesasMap[t.categoriaId] || { nome: catNome, total: 0 }
                    despesasMap[t.categoriaId].total += t.valor
                }
            })

            const receitas = Object.values(receitasMap).sort((a, b) => b.total - a.total)
            const despesas = Object.values(despesasMap).sort((a, b) => b.total - a.total)

            const totalReceitas = receitas.reduce((sum, r) => sum + r.total, 0)
            const totalDespesas = despesas.reduce((sum, d) => sum + d.total, 0)
            const saldoLiquido = totalReceitas - totalDespesas

            return { receitas, despesas, totalReceitas, totalDespesas, saldoLiquido }
        })

        // -------------------------------------------------------
        // Relatório 2: Orçado vs Realizado (Req 7.3)
        // -------------------------------------------------------

        /**
         * Comparativo de valores planejados vs realizados por categoria.
         * Destaque vermelho: despesa com realizado > planejado.
         * Destaque verde: despesa com realizado < planejado.
         */
        const orcadoVsRealizado = computed(() => {
            const budgets = store.data.budgets.filter(
                b => b.mes === filterMonth.value && b.ano === filterYear.value
            )
            if (budgets.length === 0 && !temTransacoesPeriodo.value) return null

            return budgets.map(budget => {
                const cat = todasCategorias.value.find(c => c.id === budget.categoriaId)
                const nomeCategoria = cat ? cat.nome : '—'
                const realizado = CalculationService.getBudgetRealized(
                    budget.categoriaId,
                    filterMonth.value,
                    filterYear.value,
                    store.data.transactions
                )
                const diferenca = budget.valorPlanejado - realizado

                // Classe de destaque: apenas para despesas
                let classeDestaque = ''
                if (budget.tipo === 'despesa') {
                    if (realizado > budget.valorPlanejado) {
                        classeDestaque = 'text-danger'
                    } else if (realizado < budget.valorPlanejado) {
                        classeDestaque = 'text-success'
                    }
                }

                return {
                    ...budget,
                    nomeCategoria,
                    realizado,
                    diferenca,
                    classeDestaque,
                }
            })
        })

        // -------------------------------------------------------
        // Relatório 3: Despesas por Cartão de Crédito (Req 7.4)
        // -------------------------------------------------------

        /**
         * Total de despesas agrupado por cartão de crédito no período selecionado.
         */
        const despesasPorCartao = computed(() => {
            const txs = transacoesPeriodo.value
            if (txs.length === 0) return null

            const despesasCartao = txs.filter(t => t.tipo === 'despesa' && t.origemTipo === 'cartao')
            if (despesasCartao.length === 0) return null

            const cartaoMap = {}
            despesasCartao.forEach(t => {
                cartaoMap[t.origemId] = (cartaoMap[t.origemId] || 0) + t.valor
            })

            const resultado = Object.entries(cartaoMap).map(([cardId, total]) => {
                const card = store.data.cards.find(c => c.id === cardId)
                return {
                    id: cardId,
                    nome: card ? card.nome : 'Cartão removido',
                    total,
                }
            })

            resultado.sort((a, b) => b.total - a.total)
            return resultado
        })

        // -------------------------------------------------------
        // Relatório 4: Evolução Patrimonial (Req 7.2)
        // -------------------------------------------------------

        /**
         * Saldo total de todas as contas ao final de cada um dos últimos 12 meses.
         * Janela fixa: independe do período selecionado (Req 7.8).
         */
        const evolucaoPatrimonial = computed(() =>
            CalculationService.getLast12MonthsData(store.data.transactions, store.data.accounts)
        )

        // -------------------------------------------------------
        // Gráfico de Pizza: Despesas por Categoria (Req 7.5)
        // -------------------------------------------------------

        const CHART_COLORS = [
            '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF',
            '#FF9F40', '#C9CBCF', '#7BC8A4', '#E7E9ED', '#76D7C4',
            '#F7DC6F', '#BB8FCE', '#85C1E9', '#F1948A', '#82E0AA',
        ]

        const despesasPorCategoriaChart = computed(() => {
            const expenses = CalculationService.getExpensesByCategory(
                store.data.transactions,
                filterMonth.value,
                filterYear.value
            )
            if (expenses.length === 0) return null

            return {
                labels: expenses.map(e => e.categoryName),
                datasets: [{
                    data: expenses.map(e => e.total),
                    backgroundColor: expenses.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
                    borderWidth: 1,
                }],
            }
        })

        /** Opções customizadas para o gráfico de pizza (tooltip com percentual) */
        const despesasPorCategoriaOptions = {
            plugins: {
                legend: {
                    position: 'bottom',
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const value = formatCurrency(ctx.parsed)
                            const total = ctx.dataset.data.reduce((sum, v) => sum + v, 0)
                            const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0.0'
                            return `${ctx.label}: ${value} (${pct}%)`
                        },
                    },
                },
            },
        }

        // -------------------------------------------------------
        // Gráfico de Barras: Receitas vs Despesas - 12 meses (Req 7.6)
        // -------------------------------------------------------

        /**
         * Dados formatados para o Chart.js bar chart comparando receitas e despesas
         * dos últimos 12 meses. Janela fixa, independente do período selecionado.
         */
        const monthlyBarChartData = computed(() => {
            const data = evolucaoPatrimonial.value
            if (!data || data.length === 0) return null

            return {
                labels: data.map(d => d.label),
                datasets: [
                    {
                        label: 'Receitas',
                        data: data.map(d => d.income),
                        backgroundColor: '#4BC0C0',
                    },
                    {
                        label: 'Despesas',
                        data: data.map(d => d.expense),
                        backgroundColor: '#FF6384',
                    },
                ],
            }
        })

        /** Opções customizadas para o gráfico de barras mensal */
        const monthlyBarChartOptions = {
            plugins: {
                legend: {
                    position: 'bottom',
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
                    },
                },
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: (value) => formatCurrency(value),
                    },
                },
            },
        }

        // -------------------------------------------------------
        // Gráfico de Linha: Saldo Líquido Mensal - 12 meses (Req 7.7)
        // -------------------------------------------------------

        /**
         * Dados formatados para o Chart.js line chart exibindo o saldo líquido
         * (receitas - despesas) dos últimos 12 meses. Janela fixa, independente do período selecionado.
         */
        const netBalanceLineChartData = computed(() => {
            const data = evolucaoPatrimonial.value
            if (!data || data.length === 0) return null

            return {
                labels: data.map(d => d.label),
                datasets: [
                    {
                        label: 'Saldo Líquido',
                        data: data.map(d => d.net),
                        borderColor: '#36A2EB',
                        backgroundColor: 'rgba(54, 162, 235, 0.1)',
                        fill: true,
                        tension: 0.3,
                        pointBackgroundColor: '#36A2EB',
                        pointBorderColor: '#36A2EB',
                        pointRadius: 4,
                        pointHoverRadius: 6,
                    },
                ],
            }
        })

        /** Opções customizadas para o gráfico de linha de saldo líquido */
        const netBalanceLineChartOptions = {
            plugins: {
                legend: {
                    position: 'bottom',
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
                    },
                },
            },
            scales: {
                y: {
                    ticks: {
                        callback: (value) => formatCurrency(value),
                    },
                },
            },
        }

        return {
            filterMonth,
            filterYear,
            anosDisponiveis,
            NOMES_MESES,
            temTransacoesPeriodo,
            fluxoDeCaixa,
            orcadoVsRealizado,
            despesasPorCartao,
            despesasPorCategoriaChart,
            despesasPorCategoriaOptions,
            monthlyBarChartData,
            monthlyBarChartOptions,
            netBalanceLineChartData,
            netBalanceLineChartOptions,
            evolucaoPatrimonial,
            formatCurrency,
        }
    },

    template: `
        <div class="container py-4">
            <!-- Título e Seletor de Período -->
            <div class="row mb-4">
                <div class="col-12 d-flex flex-wrap align-items-center justify-content-between gap-3">
                    <h2 class="mb-0"><i class="bi bi-bar-chart-line me-2"></i>Relatórios</h2>
                    <div class="d-flex align-items-center gap-2">
                        <select class="form-select form-select-sm" style="width: auto;" v-model.number="filterMonth" aria-label="Mês">
                            <option v-for="(nome, idx) in NOMES_MESES" :key="idx" :value="idx + 1">{{ nome }}</option>
                        </select>
                        <select class="form-select form-select-sm" style="width: auto;" v-model.number="filterYear" aria-label="Ano">
                            <option v-for="ano in anosDisponiveis" :key="ano" :value="ano">{{ ano }}</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- Relatório 1: Fluxo de Caixa -->
            <div class="card mb-4">
                <div class="card-header bg-primary bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-cash-stack me-2"></i>Fluxo de Caixa</h5>
                </div>
                <div class="card-body">
                    <template v-if="fluxoDeCaixa">
                        <!-- Receitas -->
                        <h6 class="text-success mb-2">Receitas</h6>
                        <div class="table-responsive mb-3">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th class="text-end">Valor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in fluxoDeCaixa.receitas" :key="item.nome">
                                        <td>{{ item.nome }}</td>
                                        <td class="text-end">{{ formatCurrency(item.total) }}</td>
                                    </tr>
                                </tbody>
                                <tfoot>
                                    <tr class="fw-bold">
                                        <td>Total Receitas</td>
                                        <td class="text-end text-success">{{ formatCurrency(fluxoDeCaixa.totalReceitas) }}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <!-- Despesas -->
                        <h6 class="text-danger mb-2">Despesas</h6>
                        <div class="table-responsive mb-3">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th class="text-end">Valor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in fluxoDeCaixa.despesas" :key="item.nome">
                                        <td>{{ item.nome }}</td>
                                        <td class="text-end">{{ formatCurrency(item.total) }}</td>
                                    </tr>
                                </tbody>
                                <tfoot>
                                    <tr class="fw-bold">
                                        <td>Total Despesas</td>
                                        <td class="text-end text-danger">{{ formatCurrency(fluxoDeCaixa.totalDespesas) }}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <!-- Saldo Líquido -->
                        <div class="d-flex justify-content-between align-items-center p-2 rounded" :class="fluxoDeCaixa.saldoLiquido >= 0 ? 'bg-success bg-opacity-10' : 'bg-danger bg-opacity-10'">
                            <strong>Saldo Líquido</strong>
                            <strong :class="fluxoDeCaixa.saldoLiquido >= 0 ? 'text-success' : 'text-danger'">{{ formatCurrency(fluxoDeCaixa.saldoLiquido) }}</strong>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há transações para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Gráfico de Pizza: Despesas por Categoria (Req 7.5) -->
            <div class="card mb-4">
                <div class="card-header bg-danger bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-pie-chart me-2"></i>Despesas por Categoria</h5>
                </div>
                <div class="card-body">
                    <template v-if="despesasPorCategoriaChart">
                        <div style="position: relative; height: 350px;">
                            <chart-wrapper type="pie" :data="despesasPorCategoriaChart" :options="despesasPorCategoriaOptions"></chart-wrapper>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há despesas para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Gráfico de Barras: Receitas vs Despesas - últimos 12 meses (Req 7.6) -->
            <div class="card mb-4">
                <div class="card-header bg-primary bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-bar-chart me-2"></i>Receitas vs Despesas (últimos 12 meses)</h5>
                </div>
                <div class="card-body">
                    <template v-if="monthlyBarChartData">
                        <div style="position: relative; height: 350px;">
                            <chart-wrapper type="bar" :data="monthlyBarChartData" :options="monthlyBarChartOptions"></chart-wrapper>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há dados disponíveis para exibir o gráfico.
                    </div>
                </div>
            </div>

            <!-- Gráfico de Linha: Saldo Líquido Mensal - últimos 12 meses (Req 7.7) -->
            <div class="card mb-4">
                <div class="card-header bg-primary bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-graph-up me-2"></i>Saldo Líquido Mensal (últimos 12 meses)</h5>
                </div>
                <div class="card-body">
                    <template v-if="netBalanceLineChartData">
                        <div style="position: relative; height: 350px;">
                            <chart-wrapper type="line" :data="netBalanceLineChartData" :options="netBalanceLineChartOptions"></chart-wrapper>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há dados disponíveis para exibir o gráfico.
                    </div>
                </div>
            </div>

            <!-- Relatório 2: Orçado vs Realizado -->
            <div class="card mb-4">
                <div class="card-header bg-warning bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-clipboard-data me-2"></i>Orçado vs Realizado</h5>
                </div>
                <div class="card-body">
                    <template v-if="orcadoVsRealizado && orcadoVsRealizado.length > 0">
                        <div class="table-responsive">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Categoria</th>
                                        <th>Tipo</th>
                                        <th class="text-end">Planejado</th>
                                        <th class="text-end">Realizado</th>
                                        <th class="text-end">Diferença</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in orcadoVsRealizado" :key="item.id" :class="item.classeDestaque">
                                        <td>{{ item.nomeCategoria }}</td>
                                        <td><span class="badge" :class="item.tipo === 'receita' ? 'bg-success' : 'bg-danger'">{{ item.tipo === 'receita' ? 'Receita' : 'Despesa' }}</span></td>
                                        <td class="text-end">{{ formatCurrency(item.valorPlanejado) }}</td>
                                        <td class="text-end">{{ formatCurrency(item.realizado) }}</td>
                                        <td class="text-end fw-bold">{{ formatCurrency(item.diferenca) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há transações para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Relatório 3: Despesas por Cartão de Crédito -->
            <div class="card mb-4">
                <div class="card-header bg-info bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-credit-card me-2"></i>Despesas por Cartão de Crédito</h5>
                </div>
                <div class="card-body">
                    <template v-if="despesasPorCartao">
                        <div class="table-responsive">
                            <table class="table table-sm table-striped">
                                <thead>
                                    <tr>
                                        <th>Cartão</th>
                                        <th class="text-end">Total de Despesas</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="item in despesasPorCartao" :key="item.id">
                                        <td>{{ item.nome }}</td>
                                        <td class="text-end">{{ formatCurrency(item.total) }}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </template>
                    <div v-else class="text-muted text-center py-3">
                        <i class="bi bi-info-circle me-1"></i>Não há transações para o período selecionado.
                    </div>
                </div>
            </div>

            <!-- Relatório 4: Evolução Patrimonial (janela fixa - 12 meses) -->
            <div class="card mb-4">
                <div class="card-header bg-success bg-opacity-10">
                    <h5 class="card-title mb-0"><i class="bi bi-graph-up me-2"></i>Evolução Patrimonial (últimos 12 meses)</h5>
                </div>
                <div class="card-body">
                    <div class="table-responsive">
                        <table class="table table-sm table-striped">
                            <thead>
                                <tr>
                                    <th>Mês/Ano</th>
                                    <th class="text-end">Saldo Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="item in evolucaoPatrimonial" :key="item.label">
                                    <td>{{ item.label }}</td>
                                    <td class="text-end" :class="item.totalBalance >= 0 ? 'text-success' : 'text-danger'">{{ formatCurrency(item.totalBalance) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `,
}
// ============================================================
// CATEGORY FORM — Modal de criação e edição de categorias personalizadas
// ============================================================

/**
 * CategoryForm — modal Bootstrap 5 para criação e edição de Categorias personalizadas.
 *
 * Modos de operação:
 *  - Criação: `editingCategory` é null. Gera novo UUID e define criadoEm.
 *  - Edição: `editingCategory` contém a categoria original. Preserva id, tipo e criadoEm;
 *    permite editar apenas o nome.
 *
 * Props:
 *   editingCategory {Object|null} — categoria sendo editada ou null para criação.
 *
 * Emits:
 *   close — solicitação de fechar o modal (parent limpa editingCategory).
 *
 * Req 4.2: nome obrigatório (max 50), tipo obrigatório.
 * Req 4.3: unicidade case-insensitive via ValidationService.validateCategory.
 * Req 4.4: editar nome, tipo é somente-leitura na edição.
 * Req 9.4: UUID gerado na criação e preservado na edição.
 */
const CategoryForm = {
    props: {
        /** Categoria sendo editada, ou null para criar nova */
        editingCategory: {
            type: Object,
            default: null,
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
            nome: '',
            tipo: '',
        })

        /** Erros de validação por campo — mapeados de ValidationService.validateCategory */
        const errors = reactive({})

        /** Indica se o formulário está sendo submetido (evita duplo envio) */
        const isSubmitting = ref(false)

        /** true quando está em modo edição */
        const isEditing = computed(() => props.editingCategory !== null)

        /** Título do modal baseado no modo */
        const modalTitle = computed(() =>
            isEditing.value ? 'Editar Categoria' : 'Nova Categoria'
        )

        /**
         * Preenche o formulário com os dados da categoria sendo editada,
         * ou limpa tudo para criação.
         */
        function resetForm() {
            Object.keys(errors).forEach(k => delete errors[k])

            if (props.editingCategory) {
                form.nome = props.editingCategory.nome ?? ''
                form.tipo = props.editingCategory.tipo ?? ''
            } else {
                form.nome = ''
                form.tipo = ''
            }
        }

        /**
         * Abre o modal Bootstrap 5 programaticamente e reinicia o formulário.
         * Chamado pelo SettingsView via ref de componente (categoryFormRef.value.open()).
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
         * Valida e persiste a categoria no store.
         * - Criação: gera UUID, define criadoEm.
         * - Edição: preserva id, tipo e criadoEm; atualiza apenas o nome.
         * Chama scheduleAutoSave() após a mutação.
         *
         * Req 4.2: validar nome e tipo.
         * Req 4.3: unicidade case-insensitive via ValidationService.validateCategory.
         * Req 9.4: UUID gerado na criação e preservado na edição.
         */
        async function onSubmit() {
            if (isSubmitting.value) return

            Object.keys(errors).forEach(k => delete errors[k])

            const payload = {
                nome: form.nome?.trim() ?? '',
                tipo: form.tipo,
            }

            const editingId = isEditing.value ? props.editingCategory.id : null
            const validation = ValidationService.validateCategory(payload, editingId)
            if (!validation.valid) {
                Object.assign(errors, validation.errors)
                return
            }

            isSubmitting.value = true
            try {
                const now = new Date().toISOString()

                if (isEditing.value) {
                    // Modo edição: preserva id, tipo e criadoEm (Req 4.4, 9.4)
                    const index = store.data.categories.findIndex(
                        c => c.id === props.editingCategory.id
                    )
                    if (index !== -1) {
                        store.data.categories[index] = {
                            id: props.editingCategory.id,
                            tipo: props.editingCategory.tipo,
                            criadoEm: props.editingCategory.criadoEm,
                            nome: payload.nome,
                        }
                    }
                    NotificationService.success(`Categoria "${payload.nome}" atualizada com sucesso.`)
                } else {
                    // Modo criação: gera UUID (Req 9.4)
                    const newCategory = {
                        id: crypto.randomUUID(),
                        nome: payload.nome,
                        tipo: payload.tipo,
                        criadoEm: now,
                    }
                    store.data.categories.push(newCategory)
                    NotificationService.success(`Categoria "${payload.nome}" criada com sucesso.`)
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

        // Quando editingCategory muda de fora, atualiza o formulário
        watch(
            () => props.editingCategory,
            () => {
                if (props.editingCategory !== undefined) {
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
            :aria-labelledby="isEditing ? 'categoryFormTitleEdit' : 'categoryFormTitleNew'"
            aria-modal="true"
        >
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">

                    <!-- Cabeçalho -->
                    <div class="modal-header">
                        <h5
                            class="modal-title d-flex align-items-center gap-2"
                            :id="isEditing ? 'categoryFormTitleEdit' : 'categoryFormTitleNew'"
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
                            id="category-form"
                            novalidate
                            @submit.prevent="onSubmit"
                        >

                            <!-- Nome da categoria -->
                            <div class="mb-3">
                                <label for="categoryNome" class="form-label">
                                    Nome
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <input
                                    id="categoryNome"
                                    v-model="form.nome"
                                    type="text"
                                    class="form-control"
                                    :class="{ 'is-invalid': errors.nome }"
                                    maxlength="50"
                                    placeholder="Ex.: Pets, Academia, Streaming"
                                    required
                                    autocomplete="off"
                                    aria-required="true"
                                    :aria-describedby="errors.nome ? 'categoryNomeError' : undefined"
                                    :aria-invalid="errors.nome ? 'true' : undefined"
                                />
                                <div
                                    v-if="errors.nome"
                                    id="categoryNomeError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.nome }}
                                </div>
                            </div>

                            <!-- Tipo da categoria -->
                            <div class="mb-3">
                                <label for="categoryTipo" class="form-label">
                                    Tipo
                                    <span class="text-danger ms-1" aria-hidden="true">*</span>
                                </label>
                                <select
                                    id="categoryTipo"
                                    v-model="form.tipo"
                                    class="form-select"
                                    :class="{ 'is-invalid': errors.tipo }"
                                    required
                                    :disabled="isEditing"
                                    aria-required="true"
                                    :aria-describedby="errors.tipo ? 'categoryTipoError' : (isEditing ? 'categoryTipoHint' : undefined)"
                                    :aria-invalid="errors.tipo ? 'true' : undefined"
                                >
                                    <option value="" disabled>Selecione o tipo</option>
                                    <option value="receita">Receita</option>
                                    <option value="despesa">Despesa</option>
                                </select>
                                <div
                                    v-if="isEditing"
                                    id="categoryTipoHint"
                                    class="form-text text-muted"
                                >
                                    O tipo não pode ser alterado após a criação.
                                </div>
                                <div
                                    v-if="errors.tipo"
                                    id="categoryTipoError"
                                    class="invalid-feedback"
                                    role="alert"
                                >
                                    {{ errors.tipo }}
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
                            form="category-form"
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
                            {{ isEditing ? 'Salvar alterações' : 'Criar categoria' }}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    `,
}

// ============================================================
// SETTINGS VIEW — Configurações da aplicação (com CategoryManager)
// ============================================================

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
// Registra modais de formulário globalmente
app.component('AccountForm', AccountForm)
app.component('BudgetForm', BudgetForm)
app.component('CardForm', CardForm)
app.component('CategoryForm', CategoryForm)
app.component('InvoicePaymentModal', InvoicePaymentModal)
app.component('TransactionForm', TransactionForm)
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
