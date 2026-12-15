// Единственная граница с локальной UMD-сборкой Chart.js.
import '../vendor/chart.umd.js';

export const Chart = globalThis.Chart;
