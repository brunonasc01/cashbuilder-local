import { computed } from '../core/vue.js'
import { store, Router } from '../core/index.js'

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

export default NavBar
