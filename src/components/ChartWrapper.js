import { ref, watch, onMounted, onUnmounted } from '../core/vue.js'
import { formatCurrency } from '../core/index.js'

/**
 * ChartWrapper — encapsula o ciclo de vida de uma instância Chart.js em um componente Vue 3.
 *
 * Responsabilidades:
 * - Cria a instância Chart.js sobre o <canvas> após o componente ser montado (onMounted).
 * - Atualiza o gráfico de forma reativa via watch profundo nos dados recebidos via prop.
 * - Destrói a instância Chart.js quando o componente é desmontado (onUnmounted),
 *   evitando memory leaks.
 *
 * Props:
 *   type    {string} — Tipo do gráfico Chart.js (ex.: 'bar', 'pie', 'line').
 *   data    {Object} — Objeto de dados Chart.js ({ labels, datasets }).
 *   options {Object} — Opções adicionais do Chart.js (mescladas com as padrão).
 *
 * Configurações padrão aplicadas:
 * - responsive: true, maintainAspectRatio: false
 * - Legenda posicionada na parte inferior (plugins.legend.position: 'bottom')
 * - Tooltip formatado com formatCurrency (plugins.tooltip.callbacks.label)
 * - As `options` recebidas via prop sobrepõem as configurações padrão via spread.
 *
 * Req 7.5: gráfico de pizza de despesas por categoria com tooltips formatados.
 * Req 7.6: gráfico de barras de receitas vs despesas (12 meses) com tooltips.
 * Req 7.7: gráfico de linha de evolução do saldo líquido com tooltips.
 */
const ChartWrapper = {
    props: ['type', 'data', 'options'],

    template: `<canvas ref="canvas"></canvas>`,

    setup(props) {
        const canvas = ref(null)
        /** @type {import('chart.js').Chart|null} */
        let chartInstance = null

        onMounted(() => {
            // Chart é exposto como global UMD pelo script carregado antes do módulo ES
            chartInstance = new Chart(canvas.value, {
                type: props.type,
                data: props.data,
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                        },
                        tooltip: {
                            callbacks: {
                                /**
                                 * Formata o label do tooltip no padrão monetário brasileiro.
                                 * ctx.parsed.y é usado para gráficos cartesianos (bar, line);
                                 * ctx.parsed é o valor direto para gráficos radiais (pie, doughnut).
                                 *
                                 * @param {import('chart.js').TooltipItem} ctx
                                 * @returns {string}
                                 */
                                label: (ctx) => formatCurrency(ctx.parsed.y ?? ctx.parsed),
                            },
                        },
                    },
                    // As opções específicas do gráfico sobrepõem as configurações padrão acima
                    ...props.options,
                },
            })
        })

        // Observa mudanças profundas nos dados e atualiza o gráfico de forma incremental,
        // evitando a destruição e recriação custosa da instância Chart.js.
        watch(
            () => props.data,
            (newData) => {
                if (chartInstance) {
                    chartInstance.data = newData
                    chartInstance.update()
                }
            },
            { deep: true }
        )

        // Garante que a instância Chart.js seja destruída ao desmontar o componente,
        // liberando os event listeners internos e evitando memory leaks.
        onUnmounted(() => {
            if (chartInstance) {
                chartInstance.destroy()
                chartInstance = null
            }
        })

        return { canvas }
    },
}

export default ChartWrapper
