import { historyStats } from '../history-data.js';
import { state } from '../state.js';
import { MUSCLE_GROUPS } from '../templates.js';
import {
  chartAccent,
  chartColor,
  escapeHtml,
  formatISODate,
  formatWeekRangeShort,
  formatWeekRangeText,
  getExerciseMuscle,
  getWeekKeyFromISO,
  getWeekMonday,
  isCountedSet,
  usesChecks
} from '../utils.js';
import { Chart } from '../charts.js';

let volumeChartInstance = null;

// =========================================================================
// ЭКРАН 4: ОБЪЁМ ПО МЫШЦАМ ЗА НЕДЕЛЮ
// =========================================================================

function aggregateWeeklyVolume() {
  const map = {};
  state.history.forEach(w => {
    if (!w.date) return;
    const wk = getWeekKeyFromISO(w.date);
    if (!map[wk]) {
      map[wk] = { total: 0, byMuscle: {} };
      MUSCLE_GROUPS.forEach(m => { map[wk].byMuscle[m] = 0; });
    }
    const onlyDone = usesChecks(w.exercises);
    (w.exercises || []).forEach(ex => {
      const muscle = getExerciseMuscle(ex);
      const count = (ex.sets || []).filter(s => isCountedSet(s, onlyDone)).length;
      if (count > 0) {
        map[wk].byMuscle[muscle] = (map[wk].byMuscle[muscle] || 0) + count;
        map[wk].total += count;
      }
    });
  });
  return map;
}

function renderVolumeScreen() {
  const weeklyMap = historyStats(aggregateWeeklyVolume);
  const currentMonday = getWeekMonday(new Date());
  const viewedMonday = new Date(currentMonday.getFullYear(), currentMonday.getMonth(), currentMonday.getDate() + state.volumeWeekOffset * 7);
  const viewedKey = formatISODate(viewedMonday);

  document.getElementById('volWeekLabel').textContent = state.volumeWeekOffset === 0
    ? `Эта нед. (${formatWeekRangeShort(viewedMonday)})`
    : formatWeekRangeText(viewedMonday);

  const nextBtn = document.getElementById('volNextWeekBtn');
  nextBtn.disabled = state.volumeWeekOffset >= 0;
  nextBtn.classList.toggle('opacity-30', state.volumeWeekOffset >= 0);

  const viewedData = weeklyMap[viewedKey] || { total: 0, byMuscle: {} };
  document.getElementById('volWeekTotalSets').textContent = viewedData.total || 0;

  const maxInWeek = Math.max(12, ...MUSCLE_GROUPS.map(m => viewedData.byMuscle[m] || 0));
  document.getElementById('volumeMuscleGrid').innerHTML = MUSCLE_GROUPS.map(m => {
    const sets = viewedData.byMuscle[m] || 0;
    const pct = Math.min(100, Math.round((sets / maxInWeek) * 100));
    const selected = state.volumeMuscle === m;
    return `
      <button type="button" data-action="select-volume-muscle" data-muscle="${escapeHtml(m)}"
        class="text-left p-3 rounded-xl border transition-all active:scale-[0.98] ${
          selected
            ? 'bg-primary/15 border-primary'
            : 'bg-surfaceInput border-borderSubtle hover:border-zinc-600'
        }">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-bold ${selected ? 'text-highlight' : 'text-zinc-300'} truncate">${escapeHtml(m)}</span>
          <span class="text-sm font-black tabular-nums ${sets > 0 ? 'text-white' : 'text-zinc-600'}">${sets}</span>
        </div>
        <div class="mt-2 h-1.5 w-full bg-card rounded-full overflow-hidden">
          <div class="h-full rounded-full transition-all duration-300 ${selected ? 'bg-primary' : 'bg-primary/75'}" style="width: ${pct}%"></div>
        </div>
      </button>
    `;
  }).join('');

  const select = document.getElementById('volumeMuscleSelect');
  select.innerHTML = [
    `<option value="all">Все мышцы (суммарно)</option>`,
    ...MUSCLE_GROUPS.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`)
  ].join('');
  select.value = state.volumeMuscle;

  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const mon = new Date(viewedMonday.getFullYear(), viewedMonday.getMonth(), viewedMonday.getDate() - i * 7);
    const key = formatISODate(mon);
    const wData = weeklyMap[key];
    const val = !wData ? 0 : (state.volumeMuscle === 'all' ? wData.total : (wData.byMuscle[state.volumeMuscle] || 0));
    weeks.push({ key, label: formatWeekRangeShort(mon), value: val });
  }

  const allWeekKeys = Object.keys(weeklyMap);
  const currentKey = viewedKey;
  document.getElementById('volStatCurrent').previousElementSibling.textContent=
    state.volumeWeekOffset===0?'Эта неделя':'Выбрано';
  const curVal = weeklyMap[currentKey]
    ? (state.volumeMuscle === 'all' ? weeklyMap[currentKey].total : (weeklyMap[currentKey].byMuscle[state.volumeMuscle] || 0))
    : 0;

  const activeWeekValues = allWeekKeys
    .map(k => state.volumeMuscle === 'all' ? weeklyMap[k].total : (weeklyMap[k].byMuscle[state.volumeMuscle] || 0))
    .filter(v => v > 0);

  const avgVal = activeWeekValues.length > 0
    ? Math.round((activeWeekValues.reduce((a, b) => a + b, 0) / activeWeekValues.length) * 10) / 10
    : 0;
  const maxVal = activeWeekValues.length > 0 ? Math.max(...activeWeekValues) : 0;

  document.getElementById('volStatCurrent').textContent = `${curVal} подх.`;
  document.getElementById('volStatAvg').textContent = `${avgVal}`;
  document.getElementById('volStatMax').textContent = `${maxVal}`;

  const emptyEl = document.getElementById('volumeChartEmpty');
  const chartCont = document.getElementById('volumeChartContainer');

  if(volumeChartInstance){
    volumeChartInstance.destroy();
    volumeChartInstance=null;
  }
  if (activeWeekValues.length === 0 || typeof Chart === 'undefined') {
    emptyEl.textContent = typeof Chart === 'undefined'
      ? 'График станет доступен после первого запуска с интернетом.'
      : 'Пока нет сохранённых рабочих подходов для выбранной группы мышц.';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  chartCont.classList.remove('hidden');

  const ctx = document.getElementById('volumeChart').getContext('2d');


  volumeChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: weeks.map(w => w.label),
      datasets: [{
        label: state.volumeMuscle === 'all' ? 'Всего подходов' : `Подходы: ${state.volumeMuscle}`,
        data: weeks.map(w => w.value),
        backgroundColor: weeks.map(w => w.key === viewedKey ? chartAccent() : chartAccent(0.35)),
        borderColor: chartAccent(),
        borderWidth: 1.5,
        borderRadius: 8,
        maxBarThickness: 36
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#16181f',
          borderColor: '#262934',
          borderWidth: 1,
          titleColor: '#a1a1aa',
          bodyColor: '#ffffff',
          bodyFont: { weight: 'bold', size: 13 },
          padding: 10,
          callbacks: { label: (ctx) => `${ctx.parsed.y} раб. подх.` }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: chartColor('#9ca3af','#51594c'), font: { size: 10 } } },
        y: { beginAtZero: true, grid: { color: chartColor('rgba(255,255,255,0.06)','#18201419') }, ticks: { color: chartColor('#9ca3af','#51594c'), font: { size: 11 }, stepSize: 2 } }
      }
    }
  });
}


function initVolumeEvents() {
  // Экран 4: Объём
  document.getElementById('volPrevWeekBtn').addEventListener('click', () => {
    state.volumeWeekOffset -= 1;
    renderVolumeScreen();
  });
  document.getElementById('volNextWeekBtn').addEventListener('click', () => {
    if (state.volumeWeekOffset < 0) {
      state.volumeWeekOffset += 1;
      renderVolumeScreen();
    }
  });
  document.getElementById('volumeMuscleGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="select-volume-muscle"]');
    if (!btn) return;
    const m = btn.dataset.muscle;
    state.volumeMuscle = state.volumeMuscle === m ? 'all' : m;
    renderVolumeScreen();
  });
  document.getElementById('volumeMuscleSelect').addEventListener('change', (e) => {
    state.volumeMuscle = e.target.value;
    renderVolumeScreen();
  });
}

export { initVolumeEvents, renderVolumeScreen };
