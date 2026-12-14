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

  document.querySelectorAll('.metric-btn').forEach(btn => {
    const active = btn.dataset.metric === state.progressMetric;
    btn.setAttribute('aria-pressed',String(active));
    btn.className = active
      ? 'metric-btn py-2 px-2 rounded-xl text-xs font-extrabold bg-primary text-black border border-primary transition'
      : 'metric-btn py-2 px-2 rounded-xl text-xs font-bold bg-surfaceInput text-zinc-400 border border-borderSubtle hover:text-white transition';
  });

  updateProgressChartAndPRs();
}

function updateProgressChartAndPRs() {
  const exName = document.getElementById('progressExerciseSelect').value;
  const emptyEl = document.getElementById('chartEmptyState');
  const chartCont = document.getElementById('chartContainer');

  if (!exName) {
    document.getElementById('prMaxWeight').textContent = '—';
    document.getElementById('prBest1RM').textContent = '—';
    document.getElementById('prMaxTonnage').textContent = '—';
    emptyEl.textContent = 'Выбери готовую программу или добавь упражнения в свой день, чтобы отслеживать прогресс.';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
    return;
  }

  const points = [];
  let prMaxWeight = 0, prBest1RM = 0, prMaxTonnage = 0;

  const ids = idsForName(exName);
  const sorted = HistoryData.index(state.history).oldest;
  sorted.forEach(w => {
    const found = w.exercises.filter(ex => sameExercise(ex, exName, ids));
    if (found.length) {
      const stats = calcExerciseStats(found.flatMap(ex=>ex.sets), usesChecks(w.exercises));
      if (stats.maxReps > 0) {
        if (stats.maxWeight > prMaxWeight) prMaxWeight = stats.maxWeight;
        if (stats.best1RM > prBest1RM) prBest1RM = stats.best1RM;
        if (stats.tonnage > prMaxTonnage) prMaxTonnage = stats.tonnage;
        points.push({
          date: formatDateRU(w.date),
          maxWeight: stats.maxWeight,
          best1RM: stats.best1RM,
          tonnage: stats.tonnage,
          maxReps: stats.maxReps
        });
      }
    }
  });

  document.getElementById('prMaxWeight').textContent = prMaxWeight > 0 ? `${prMaxWeight} кг` : '—';
  document.getElementById('prBest1RM').textContent = prBest1RM > 0 ? `${prBest1RM} кг` : '—';
  document.getElementById('prMaxTonnage').textContent = prMaxTonnage > 0 ? `${Math.round(prMaxTonnage).toLocaleString('ru-RU')} кг` : '—';

  if (points.length === 0 || typeof Chart === 'undefined') {
    emptyEl.textContent = typeof Chart === 'undefined'
      ? 'График станет доступен после первого запуска с интернетом.'
      : 'Недостаточно данных для графика. Сохрани хотя бы одну тренировку с рабочими подходами в этом упражнении.';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  chartCont.classList.remove('hidden');

  // Упражнение без отягощения: показываем повторы
  const metric = prMaxWeight === 0 ? 'maxReps' : state.progressMetric;
  const labels = points.map(p => p.date);
  const data = points.map(p => p[metric]);
  const metricLabels = { maxWeight: 'Макс. вес (кг)', best1RM: 'Расчётный 1ПМ (кг)', tonnage: 'Тоннаж (кг)', maxReps: 'Макс. повторов в подходе' };
  const lineColor = metric === 'best1RM' ? chartAccent(1,true) : chartAccent();

  const ctx = document.getElementById('progressChart').getContext('2d');
  if (progressChartInstance) progressChartInstance.destroy();

  progressChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: metricLabels[metric],
        data,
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
