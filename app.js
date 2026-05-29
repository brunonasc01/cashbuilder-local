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
// INICIALIZAÇÃO DA APLICAÇÃO (placeholder — expandido nas próximas tarefas)
// ============================================================

Router.init()

const app = createApp({
    template: '<div>CashBuilder carregando...</div>',
})

app.mount('#app')
