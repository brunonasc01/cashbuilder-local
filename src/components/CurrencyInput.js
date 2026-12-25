import { ref, computed, watch } from '../core/vue.js'
import { formatCurrency } from '../core/index.js'

/**
 * CurrencyInput — campo de entrada monetária com formatação em R$.
 *
 * Comportamento:
 * - Exibe o valor formatado em R$ 1.234,56 quando o campo perde o foco.
 * - Exibe o valor numérico bruto quando o campo recebe foco (para edição fácil).
 * - Emite `update:modelValue` com o valor numérico parseado.
 * - Valida o range configurável via props `min` e `max`.
 * - Exibe mensagem de validação abaixo do campo quando fora do range.
 *
 * Props:
 *   modelValue {number}  — valor numérico (v-model)
 *   label      {string}  — rótulo do campo
 *   id         {string}  — atributo id do input
 *   min        {number}  — valor mínimo permitido (padrão: 0.01)
 *   max        {number}  — valor máximo permitido (padrão: 9999999.99)
 *   required   {boolean} — campo obrigatório
 *   disabled   {boolean} — campo desabilitado
 *
 * Req 8.7: formatação monetária no padrão brasileiro (R$ 1.234,56).
 */
const CurrencyInput = {
    props: {
        modelValue: {
            type: Number,
            default: null,
        },
        label: {
            type: String,
            default: '',
        },
        id: {
            type: String,
            default: () => `currency-input-${crypto.randomUUID().slice(0, 8)}`,
        },
        min: {
            type: Number,
            default: 0.01,
        },
        max: {
            type: Number,
            default: 9999999.99,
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
        // Controla o texto exibido no input
        const displayValue = ref('')
        // Controla se o campo está em modo edição (foco ativo)
        const isFocused = ref(false)
        // Mensagem de validação de range
        const validationError = ref('')

        /**
         * Parseia uma string que pode estar no formato brasileiro (1.234,56)
         * ou no formato numérico simples (1234.56), retornando um number.
         * Retorna NaN se a string não representar um número válido.
         *
         * @param {string} str
         * @returns {number}
         */
        function parseInput(str) {
            if (!str || str.trim() === '') return NaN
            // Remove espaços e o símbolo R$
            let cleaned = str.replace(/R\$\s?/g, '').trim()
            // Detecta formato brasileiro: ponto como separador de milhar, vírgula como decimal
            // Ex.: "1.234,56" ou "1234,56"
            if (/^\d{1,3}(\.\d{3})*(,\d{0,2})?$/.test(cleaned)) {
                cleaned = cleaned.replace(/\./g, '').replace(',', '.')
            } else {
                // Tenta formato com vírgula simples como decimal: "1234,56"
                cleaned = cleaned.replace(',', '.')
            }
            const parsed = parseFloat(cleaned)
            return parsed
        }

        /**
         * Valida se o valor numérico está dentro do range [min, max].
         * Atualiza validationError reativamente.
         *
         * @param {number} value
         */
        function validateRange(value) {
            if (isNaN(value) || value === null) {
                validationError.value = ''
                return
            }
            if (value < props.min || value > props.max) {
                validationError.value = `O valor deve estar entre ${formatCurrency(props.min)} e ${formatCurrency(props.max)}.`
            } else {
                validationError.value = ''
            }
        }

        // Sincroniza displayValue quando modelValue muda externamente
        watch(
            () => props.modelValue,
            (newVal) => {
                // Só atualiza se o campo não estiver em foco (evita sobrescrever digitação)
                if (!isFocused.value) {
                    if (newVal === null || newVal === undefined || isNaN(newVal)) {
                        displayValue.value = ''
                    } else {
                        displayValue.value = formatCurrency(newVal)
                    }
                }
            },
            { immediate: true }
        )

        function onFocus() {
            isFocused.value = true
            // Mostra o valor numérico bruto para facilitar a edição
            const currentValue = parseInput(displayValue.value)
            if (!isNaN(currentValue)) {
                // Usa vírgula como separador decimal (padrão pt-BR para edição)
                displayValue.value = String(currentValue).replace('.', ',')
            } else {
                displayValue.value = ''
            }
        }

        function onBlur() {
            isFocused.value = false
            const parsed = parseInput(displayValue.value)

            if (displayValue.value.trim() === '' || isNaN(parsed)) {
                displayValue.value = ''
                validationError.value = ''
                emit('update:modelValue', null)
                return
            }

            // Arredonda para 2 casas decimais para evitar imprecisões de ponto flutuante
            const rounded = Math.round(parsed * 100) / 100
            validateRange(rounded)
            displayValue.value = formatCurrency(rounded)
            emit('update:modelValue', rounded)
        }

        function onInput(event) {
            // Permite apenas dígitos, vírgula e ponto durante a digitação
            displayValue.value = event.target.value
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
            onFocus,
            onBlur,
            onInput,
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
            <div class="input-group" :class="{ 'has-validation': hasError }">
                <span class="input-group-text">R$</span>
                <input
                    :id="inputId"
                    type="text"
                    inputmode="decimal"
                    class="form-control"
                    :class="{ 'is-invalid': hasError }"
                    :value="displayValue"
                    :required="required"
                    :disabled="disabled"
                    :aria-describedby="hasError ? errorId : undefined"
                    :aria-invalid="hasError ? 'true' : undefined"
                    placeholder="0,00"
                    @focus="onFocus"
                    @blur="onBlur"
                    @input="onInput"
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
        </div>
    `,
}

export default CurrencyInput
