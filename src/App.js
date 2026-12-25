import { computed, onMounted } from './core/vue.js'
import { store, Router } from './core/index.js'
import NavBar from './components/NavBar.js'
import RouterView from './components/RouterView.js'
import ToastContainer from './components/ToastContainer.js'
import ConfirmDialog from './components/ConfirmDialog.js'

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

export default App
