/**
 * FileSystemService — encapsula toda a interação com a File System Access API.
 *
 * É o único ponto de acesso ao sistema de arquivos da aplicação.
 * Gerencia criação, abertura, leitura e gravação do arquivo JSON de dados.
 *
 * Req 1.2, 1.3, 1.6, 1.7, 1.9, 9.6
 */
export const FileSystemService = {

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

        this._migrarPagamentosDeFatura(parsed)
        return parsed
    },

    /**
     * Marca com `pagamentoFatura: true` os pagamentos de fatura gravados antes dessa marcação existir.
     *
     * Versões anteriores registravam o pagamento como despesa comum em "Outros", o que contava
     * em dobro os gastos do cartão. O registro antigo é reconhecido pela forma exata que
     * payCardInvoice gerava: despesa de conta, categoria cat-outros-desp e descrição
     * "Pagamento fatura <cartão> <MM/AAAA>". A marcação é gravada no próximo salvamento.
     *
     * Req 10.5.
     *
     * @param {Object} data — Dados já validados do arquivo (alterados no lugar).
     */
    _migrarPagamentosDeFatura(data) {
        for (const t of data.transactions) {
            if (t.pagamentoFatura === true) continue
            const legado = t.tipo === 'despesa' && t.origemTipo === 'conta' &&
                t.categoriaId === 'cat-outros-desp' &&
                typeof t.descricao === 'string' && /^Pagamento fatura .+ \d{2}\/\d{4}$/.test(t.descricao)
            if (!legado) continue
            t.pagamentoFatura = true
            const card = data.cards.find(c => t.descricao === `Pagamento fatura ${c.nome} ${t.descricao.slice(-7)}`)
            if (card) t.cartaoPagoId = card.id
        }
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
