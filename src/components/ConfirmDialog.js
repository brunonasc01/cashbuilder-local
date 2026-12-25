import { ref, computed, watch, onMounted, onUnmounted } from '../core/vue.js'
import { store } from '../core/index.js'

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

export default ConfirmDialog
