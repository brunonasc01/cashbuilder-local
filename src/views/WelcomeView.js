import { ref } from '../core/vue.js'
import { store, Router, FileSystemService } from '../core/index.js'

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

export default WelcomeView
