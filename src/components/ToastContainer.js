import { computed } from '../core/vue.js'
import { store } from '../core/index.js'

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

export default ToastContainer
