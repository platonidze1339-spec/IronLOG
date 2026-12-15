import { HistoryData } from '../history-data.js';
import { state } from '../state.js';
import {
  calcExerciseStats,
  chartAccent,
  chartColor,
  escapeHtml,
  formatDateRU,
  idsForName,
  isCountedSet,
  normName,
  parseReps,
  parseWeight,
  sameExercise,
  usesChecks
} from '../utils.js';
import { Chart } from '../charts.js';

let progressChartInstance = null;

// =========================================================================
// ЭКРАН 3: ПРОГРЕСС (ТОЛЬКО УПРАЖНЕНИЯ ТЕКУЩЕЙ ПРОГРАММЫ + ДОБАВЛЕННЫЕ ТОБОЙ)
// =========================================================================

function getProgramExerciseNames() {
  const map = new Map();
  const addName = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!map.has(key)) map.set(key, clean);
  };

  // Все упражнения из выбранной/настроенной программы (включая добавленные пользователем)
  state.program.forEach(d => {
    (d.exercises || []).forEach(ex => addName(ex.name));
  });

  // Также учитываем упражнения из активных черновиков текущих дней (например, временную замену)
  const activeDayIds = new Set(state.program.map(d => String(d.day)));
  Object.entries(state.drafts || {}).forEach(([dayKey, draft]) => {
    if (!activeDayIds.has(dayKey) || !draft?.exercises) return;
    draft.exercises.forEach(ex => addName(ex.name));
  });

  return Array.from(map.values());
}

function renderProgressScreen() {
  const select = document.getElementById('progressExerciseSelect');
  const names = getProgramExerciseNames();
  const prevVal = select.value;

  if (names.length === 0) {
    select.innerHTML = `<option value="">Сначала выбери программу или добавь упражнения</option>`;
  } else {
    select.innerHTML = names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    if (prevVal && names.includes(prevVal)) select.value = prevVal;
  }

  updateProgressChartAndPRs();
}

function showProgressMetric(metric,repsOnly){
  document.querySelectorAll('.metric-btn').forEach(btn => {
    btn.disabled=repsOnly && btn.dataset.metric!=='maxReps';
    const active = btn.dataset.metric === metric;
    btn.setAttribute('aria-pressed',String(active));
    btn.className = active
      ? 'metric-btn py-2 px-2 rounded-xl text-xs font-extrabold bg-primary text-black border border-primary transition'
      : 'metric-btn py-2 px-2 rounded-xl text-xs font-bold bg-surfaceInput text-zinc-400 border border-borderSubtle hover:text-white transition';
  });
}

function updateProgressChartAndPRs() {
  const exName = document.getElementById('progressExerciseSelect').value;
  const emptyEl = document.getElementById('chartEmptyState');
  const chartCont = document.getElementById('chartContainer');

  const cards=['prMaxWeight','prBest1RM','prMaxTonnage'].map(id=>document.getElementById(id));
  function records(labels,values){
    cards.forEach((card,i)=>{
      card.previousElementSibling.textContent=labels[i];
      card.textContent=values[i];
    });
  }
  const weights=['Макс. вес','Лучший 1ПМ','Макс. тоннаж'];
  if(progressChartInstance){progressChartInstance.destroy();progressChartInstance=null;}
  if (!exName) {
    showProgressMetric(state.progressMetric,false);
    records(weights,['—','—','—']);
    emptyEl.textContent = 'Выбери готовую программу или добавь упражнения в свой день, чтобы отслеживать прогресс.';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
    return;
  }

  const points = [];
  let prMaxWeight = 0, prBest1RM = 0, prMaxTonnage = 0;

  const ids = idsForName(exName);
  // У временной замены может быть собственная история под прежним названием.
  if(!ids.size){
    const draftIds=new Set();
    for(const day of state.program){
      for(const ex of state.drafts[day.day]?.exercises||[]){
        if(ex.exId && normName(ex.name)===normName(exName)) draftIds.add(ex.exId);
      }
    }
    if(draftIds.size===1) ids.add(draftIds.values().next().value);
  }
  const sorted = HistoryData.index(state.history).oldest;
  sorted.forEach(w => {
    const found = w.exercises.filter(ex => sameExercise(ex, exName, ids));
    if (found.length) {
      const checked=usesChecks(w.exercises);
      const work=found.flatMap(ex=>ex.sets).filter(s=>isCountedSet(s,checked)&&parseReps(s.reps)>0);
      const stats=calcExerciseStats(work,checked);
      const complete=work.every(s=>parseWeight(s.weight)>0);
      if (stats.maxReps > 0) {
        if (stats.maxWeight > prMaxWeight) prMaxWeight = stats.maxWeight;
        if (stats.best1RM > prBest1RM) prBest1RM = stats.best1RM;
        if (complete && stats.tonnage > prMaxTonnage) prMaxTonnage = stats.tonnage;
        points.push({
          date: formatDateRU(w.date),
          maxWeight: stats.maxWeight||null,
          best1RM: stats.best1RM||null,
          tonnage: complete?stats.tonnage:null,
          totalReps:work.reduce((n,set)=>n+parseReps(set.reps),0),
          count:work.length,
          maxReps: stats.maxReps
        });
      }
    }
  });

  const repsOnly=points.length>0 && prMaxWeight===0;
  const metric=repsOnly?'maxReps':state.progressMetric;
  showProgressMetric(metric,repsOnly);
  if(repsOnly){
    const best=key=>points.reduce((n,p)=>Math.max(n,p[key]),0);
    records(['За подход','За занятие','Подходов за занятие'],
      [best('maxReps')+' повт.',best('totalReps')+' повт.',best('count')]);
  }else{
    const kg=n=>n>0?n.toLocaleString('ru-RU')+' кг':'—';
    records(weights,[kg(prMaxWeight),kg(prBest1RM),kg(prMaxTonnage)]);
  }
  const noMetric=points.length>0 && points.every(p=>p[metric]==null);
  if (noMetric || points.length === 0 || typeof Chart === 'undefined') {
    emptyEl.textContent = noMetric ? 'Для тоннажа укажи вес во всех рабочих подходах упражнения.' : typeof Chart === 'undefined'
      ? 'График станет доступен после первого запуска с интернетом.'
      : 'Недостаточно данных для графика. Сохрани хотя бы одну тренировку с рабочими подходами в этом упражнении.';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  chartCont.classList.remove('hidden');

  const labels = points.map(p => p.date);
  const data = points.map(p => p[metric]);
  const metricLabels = { maxWeight: 'Макс. вес (кг)', best1RM: 'Расчётный 1ПМ (кг)', tonnage: 'Тоннаж (кг)', maxReps: 'Макс. повторов в подходе' };
  const lineColor = metric === 'best1RM' ? chartAccent(1,true) : chartAccent();

  const ctx = document.getElementById('progressChart').getContext('2d');


  progressChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: metricLabels[metric],
        data,
        spanGaps:false,
        borderColor: lineColor,
        backgroundColor: metric === 'best1RM' ? chartAccent(0.14,true) : chartAccent(0.14),
        borderWidth: 3,
        pointBackgroundColor: lineColor,
        pointBorderColor: '#0c0d10',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7,
        fill: true,
        tension: 0.3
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
          padding: 10
        }
      },
      scales: {
        x: { grid: { color: chartColor('rgba(255,255,255,0.04)','#18201419') }, ticks: { color: chartColor('#9ca3af','#51594c'), font: { size: 11 } } },
        y: { beginAtZero: false, grid: { color: chartColor('rgba(255,255,255,0.06)','#18201419') }, ticks: { color: chartColor('#9ca3af','#51594c'), font: { size: 11 } } }
      }
    }
  });
}


function initProgressEvents() {
  // Экран 3: Прогресс
  document.getElementById('progressExerciseSelect').addEventListener('change', updateProgressChartAndPRs);
  document.querySelectorAll('.metric-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.progressMetric = btn.dataset.metric;
      renderProgressScreen();
    });
  });
}

export { initProgressEvents, renderProgressScreen, updateProgressChartAndPRs };
