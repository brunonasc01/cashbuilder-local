import { computed } from '../core/vue.js'
import { store, ROUTES } from '../core/index.js'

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

export default RouterView
