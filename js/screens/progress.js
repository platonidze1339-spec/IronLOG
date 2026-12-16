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

let currentProgress;
let metricSlider;
const progressMetrics = {
  maxWeight: { label: 'Макс. вес', unit: 'кг', color: '--mark' },
  best1RM:   { label: 'Расчётный 1ПМ', unit: 'кг', color: '--one-rep' },
  tonnage:   { label: 'Тоннаж', unit: 'кг', color: '--load' },
  maxReps:   { label: 'Макс. повторов', unit: 'повт.', color: '--reps' }
};

function renderProgressScreen() {
  const select = document.getElementById('progressExerciseSelect');
  const names = getProgramExerciseNames();
  const prev = select.value;
  select.replaceChildren(...names.map(name => new Option(name, name)));
  if (names.includes(prev)) select.value = prev;
  updateProgressChartAndPRs();
}

function progressPoints(exName) {
  const points = [];
  if (!exName) return points;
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
        points.push({
          date: w.date,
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

  return points;
}

function showProgressRecords(points, repsOnly) {
  const records = document.getElementById('progressRecords');
  records.hidden = !points.length;
  const fields = repsOnly
    ? [['За подход', 'maxReps', 'повт.'], ['За занятие', 'totalReps', 'повт.'], ['Подходов за занятие', 'count', '']]
    : [['Макс. вес', 'maxWeight', 'кг'], ['Расч. 1ПМ', 'best1RM', 'кг'], ['Тоннаж', 'tonnage', 'кг']];
  records.querySelectorAll('strong').forEach((value, i) => {
    const [label, key, unit] = fields[i];
    const best = points.reduce((n, p) => Math.max(n, p[key] ?? 0), 0);
    value.previousElementSibling.textContent = label;
    setProgressValue(value, best, unit);
  });
}

function setProgressValue(el, n, unit) {
  el.textContent = n ? n.toLocaleString('ru-RU') : '—';
  if (!n || !unit) return;
  const suffix = document.createElement('small');
  suffix.textContent = unit;
  el.append(' ', suffix);
}

function updateProgressChartAndPRs() {
  const select = document.getElementById('progressExerciseSelect');
  const name = select.value;
  document.getElementById('progressExerciseName').textContent = name;
  select.closest('label').hidden = !name;
  const points = progressPoints(name);
  const repsOnly = points.length > 0 && points.every(p => p.maxWeight == null);
  showProgressRecords(points, repsOnly);

  const picker = document.querySelector('#tab-progress .metric-picker');
  picker.hidden = !points.length;
  picker.querySelectorAll('button').forEach(btn => {
    btn.disabled = repsOnly && btn.dataset.metric !== 'maxReps';
  });
  currentProgress = {name, points};
  showProgressMetric(repsOnly ? 'maxReps' : state.progressMetric, false);
}

// При выборе показателя используем точки уже открытого упражнения.
function showProgressMetric(metric, animate) {
  const picker = document.querySelector('#tab-progress .metric-picker');
  picker.querySelectorAll('button').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric));
  });
  if (!picker.hidden) metricSlider.moveToActive(animate);
  renderProgressChart(currentProgress.name, currentProgress.points, metric);
  if (animate) ZeriMotion.change(document.getElementById('progressValue'));
}

function renderProgressChart(name, points, metric) {
  const empty = document.getElementById('chartEmptyState');
  const container = document.getElementById('chartContainer');
  const summary = document.getElementById('progressSummary');
  const data = points.map(p => p[metric]);
  const last = data.findLastIndex(n => n != null);
  progressChartInstance?.destroy();
  progressChartInstance = null;
  summary.hidden = last < 0;
  container.hidden = last < 0 || typeof Chart === 'undefined';
  empty.hidden = !container.hidden;
  if (!empty.hidden) {
    const [title, hint] = !name
      ? ['Выбери программу', 'Добавь упражнения в свой план или выбери готовую программу. Здесь появятся графики и личные рекорды.']
      : !points.length
      ? ['Пока нет результатов', 'Сохрани тренировку с рабочими подходами в этом упражнении. Разминка в график не входит.']
      : last < 0
      ? ['Не хватает данных о весе', 'Для расчёта тоннажа укажи вес во всех рабочих подходах упражнения.']
      : ['График недоступен', 'Обнови страницу, чтобы загрузить график.'];
    empty.querySelector('h3').textContent = title;
    empty.querySelector('p').textContent = hint;
    document.getElementById('progressStart').hidden = !!points.length;
    if (last < 0) return;
  }

  const { label, unit, color } = progressMetrics[metric];
  const text = n => n.toLocaleString('ru-RU') + ' ' + unit;
  document.getElementById('progressCaption').textContent = label + ' · ' + formatDateRU(points[last].date).replace(/\s*г\.$/, '');
  setProgressValue(document.getElementById('progressValue'), data[last], unit);
  const change = document.getElementById('progressChange');
  // При пропусках сравниваем две последние записи с известным значением.
  const prev = data.findLastIndex((n, i) => i < last && n != null);
  change.hidden = prev < 0;
  if (prev >= 0) {
    const diff = Math.round((data[last] - data[prev]) * 10) / 10;
    change.dataset.direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    change.querySelector('b').textContent = diff ? (diff > 0 ? '+' : '−') + text(Math.abs(diff)) : 'Без изменений';
    change.querySelector('span').textContent = 'Было ' + text(data[prev]);
  }
  if (container.hidden) return;
  const canvas = document.getElementById('progressChart');
  canvas.setAttribute('aria-label', name + '. ' + label + '. ' + formatDateRU(points[last].date) + ' — ' + text(data[last]));
  const style = getComputedStyle(canvas);
  const tone = key => style.getPropertyValue(key).trim();
  const line = tone(color);
  const crossYear = points[0].date.slice(0,4) !== points.at(-1).date.slice(0,4);
  const labels = points.map(({ date }) => date.slice(8,10) + '.' + date.slice(5,7) + (crossYear ? '.' + date.slice(2,4) : ''));
  const ticks = { color: tone('--dim'), font: { size: 11, family: tone('--system') }, padding: 6 };
  let gradient, height;
  progressChartInstance = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: [{
      label, data, spanGaps: false, borderColor: line, borderWidth: 2.7,
      cubicInterpolationMode: 'monotone',
      backgroundColor({ chart }) {
        const area = chart.chartArea;
        if (!area) return 'transparent';
        if (height !== area.height) {
          height = area.height;
          gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
          gradient.addColorStop(0, line + '4a');
          gradient.addColorStop(1, line + '02');
        }
        return gradient;
      },
      fill: 'start',
      pointRadius: ctx => ctx.dataIndex === last ? 5 : points.length <= 24 ? 3.5 : 1.5,
      pointHoverRadius: 6, pointBackgroundColor: line, pointBorderColor: tone('--panel'),
      pointBorderWidth: points.length > 24 ? 1 : 1.6
    }] },
    options: {
      responsive: true, maintainAspectRatio: false, locale: 'ru-RU',
      devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 220 },
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tone('--subpanel'), borderColor: tone('--rim'), borderWidth: 1,
          titleColor: tone('--dim'), bodyColor: line, displayColors: false, padding: 11,
          bodyFont: { weight: 'bold', size: 14 },
          callbacks: {
            title: items => formatDateRU(points[items[0].dataIndex].date),
            label: item => label + ' · ' + text(item.parsed.y)
          }
        }
      },
      scales: {
        x: {
          offset: points.length === 1,
          grid: { display: false }, border: { display: false },
          // Подписи без наклона, включая даты первого и последнего занятия.
          afterBuildTicks(scale) {
            const all = scale.ticks;
            const count = Math.max(2, Math.min(8, Math.floor(scale.width / (crossYear ? 68 : 48))));
            if (all.length > count) {
              scale.ticks = Array.from({length: count}, (_, i) => all[Math.round(i * (all.length - 1) / (count - 1))]);
            }
          },
          ticks: { ...ticks, autoSkip: false, maxRotation: 0 }
        },
        y: {
          beginAtZero: false, suggestedMin: data[last] === 1 ? 0 : undefined,
          border: { display: false, dash: [4, 4] },
          grid: { color: tone('--hair'), drawTicks: false },
          ticks: { ...ticks, maxTicksLimit: 5, precision: metric === 'maxReps' ? 0 : 1 }
        }
      }
    }
  });
}

function initProgressEvents() {
  document.getElementById('progressExerciseSelect').addEventListener('change', updateProgressChartAndPRs);
  document.getElementById('progressStart').onclick = () => switchTab('workout');
  const picker = document.querySelector('#tab-progress .metric-picker');
  metricSlider = initSegmentSlider(picker, btn => {
    state.progressMetric = btn.dataset.metric;
    showProgressMetric(state.progressMetric, true);
  });
}
