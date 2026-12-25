import { store } from './store.js'
import { ROUTES, PROTECTED_ROUTES } from './constants.js'

/**
 * Roteador hash-based da aplicação.
 *
 * Utiliza window.location.hash para navegação client-side, garantindo
 * compatibilidade com o protocolo file:// (abertura direta do index.html)
 * e suporte nativo aos botões voltar/avançar do navegador.
 */
export const Router = {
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
