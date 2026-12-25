import { ref, computed, watch } from '../core/vue.js'
import { ValidationService, formatDate, parseDate } from '../core/index.js'

/**
 * DateInput — campo de entrada de data com máscara DD/MM/AAAA.
 *
 * Comportamento:
 * - Aceita entrada do usuário no formato DD/MM/AAAA.
 * - Aplica máscara automática enquanto o usuário digita (insere '/' nas posições corretas).
 * - Valida semanticamente a data (ex.: rejeita 31/02/2024).
 * - Armazena e emite o valor no formato ISO YYYY-MM-DD (formato interno).
 * - Exibe mensagem de erro abaixo do campo se a data for inválida.
 * - Aceita `modelValue` no formato YYYY-MM-DD via v-model.
 *
 * Props:
 *   modelValue {string}  — data no formato YYYY-MM-DD (v-model)
 *   label      {string}  — rótulo do campo
 *   id         {string}  — atributo id do input
 *   required   {boolean} — campo obrigatório
 *   disabled   {boolean} — campo desabilitado
 *
 * Req 8.7: datas exibidas no formato DD/MM/AAAA.
 * Req 5.2: rejeitar datas semanticamente inválidas.
 */
const DateInput = {
    props: {
        modelValue: {
            type: String,
            default: '',
        },
        label: {
            type: String,
            default: '',
        },
        id: {
            type: String,
            default: () => `date-input-${crypto.randomUUID().slice(0, 8)}`,
        },
        required: {
            type: Boolean,
            default: false,
        },
        disabled: {
            type: Boolean,
            default: false,
        },
    },

    emits: ['update:modelValue'],

    setup(props, { emit }) {
        // O texto exibido ao usuário no formato DD/MM/AAAA
        const displayValue = ref('')
        // Mensagem de erro de validação
        const validationError = ref('')

        /**
         * Verifica se uma data no formato DD/MM/AAAA é semanticamente válida.
         * Reutiliza a lógica do ValidationService._isValidDate para consistência.
         *
         * @param {string} ddmmyyyy
         * @returns {boolean}
         */
        function isValidDate(ddmmyyyy) {
            if (!ddmmyyyy || typeof ddmmyyyy !== 'string') return false
            const match = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
            if (!match) return false

            const day = parseInt(match[1], 10)
            const month = parseInt(match[2], 10)
            const year = parseInt(match[3], 10)

            if (month < 1 || month > 12) return false

            // Usa overflow do construtor Date para detectar datas inválidas
            const date = new Date(year, month - 1, day)
            return (
                date.getFullYear() === year &&
                date.getMonth() === month - 1 &&
                date.getDate() === day
            )
        }

        /**
         * Aplica a máscara DD/MM/AAAA sobre uma string de dígitos brutos.
         * Insere '/' automaticamente após o dia (posição 2) e o mês (posição 4).
         *
         * @param {string} digits — String contendo apenas dígitos
         * @returns {string} String com a máscara aplicada
         */
        function applyMask(digits) {
            // Limita a 8 dígitos (DDMMAAAA)
            const d = digits.slice(0, 8)
            if (d.length <= 2) return d
            if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
            return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
        }

        // Sincroniza displayValue quando modelValue (YYYY-MM-DD) muda externamente
        watch(
            () => props.modelValue,
            (newVal) => {
                if (!newVal || typeof newVal !== 'string') {
                    displayValue.value = ''
                    return
                }
                // Converte YYYY-MM-DD para DD/MM/AAAA
                const converted = formatDate(newVal)
                // Só atualiza se o valor exibido for diferente (evita loop)
                if (converted !== displayValue.value) {
                    displayValue.value = converted
                }
            },
            { immediate: true }
        )

        function onInput(event) {
            const rawInput = event.target.value
            // Extrai apenas dígitos do que foi digitado
            const digitsOnly = rawInput.replace(/\D/g, '')
            const masked = applyMask(digitsOnly)

            displayValue.value = masked
            // Força a atualização do DOM de forma imperativa para que o cursor não salte
            event.target.value = masked

            // Valida e emite apenas quando a data está completa (10 chars: DD/MM/AAAA)
            if (masked.length === 10) {
                if (isValidDate(masked)) {
                    validationError.value = ''
                    emit('update:modelValue', parseDate(masked))
                } else {
                    validationError.value = 'Data inválida. Verifique se o dia, mês e ano existem no calendário.'
                    emit('update:modelValue', '')
                }
            } else {
                // Data incompleta — limpa o erro e emite string vazia
                validationError.value = ''
                emit('update:modelValue', '')
            }
        }

        function onBlur() {
            // Na perda de foco, valida novamente se há algo digitado mas incompleto
            if (displayValue.value.length > 0 && displayValue.value.length < 10) {
                validationError.value = 'Data incompleta. Use o formato DD/MM/AAAA.'
                emit('update:modelValue', '')
            }
        }

        const inputId = computed(() => props.id)
        const errorId = computed(() => `${props.id}-error`)
        const hasError = computed(() => validationError.value !== '')

        return {
            displayValue,
            validationError,
            hasError,
            inputId,
            errorId,
            onInput,
            onBlur,
        }
    },

    template: `
        <div class="mb-3">
            <label
                v-if="label"
                :for="inputId"
                class="form-label"
            >
                {{ label }}
                <span v-if="required" class="text-danger ms-1" aria-hidden="true">*</span>
            </label>
            <input
                :id="inputId"
                type="text"
                inputmode="numeric"
                class="form-control"
                :class="{ 'is-invalid': hasError }"
                :value="displayValue"
                :required="required"
                :disabled="disabled"
                :aria-describedby="hasError ? errorId : undefined"
                :aria-invalid="hasError ? 'true' : undefined"
                maxlength="10"
                placeholder="DD/MM/AAAA"
                autocomplete="off"
                @input="onInput"
                @blur="onBlur"
            />
            <div
                v-if="hasError"
                :id="errorId"
                class="invalid-feedback"
                role="alert"
            >
                {{ validationError }}
            </div>
        </div>
    `,
}

export default DateInput
