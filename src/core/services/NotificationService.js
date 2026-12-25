import { store } from '../store.js'

/**
 * NotificationService — gerencia toasts e notificações de UI.
 *
 * Adiciona mensagens ao array store.notifications, que será consumido
 * pelo componente ToastContainer para exibição visual.
 *
 * Req 1.6: notificar o usuário em caso de falha na gravação.
 * Req 8.5: notificações visíveis por 3–10 segundos.
 */
export const NotificationService = {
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
