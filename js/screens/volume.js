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

function volumeWeekName(monday, offset) {
  const end = new Date(monday);
  end.setDate(end.getDate() + 6);
  const year = monday.getFullYear();
  if (end.getFullYear() !== year) return year + '–' + end.getFullYear();
  return offset === 0 ? 'Эта неделя' : offset === -1 ? 'Прошлая неделя' : String(year);
}

function volumeRange(monday) {
  const end = new Date(monday);
  end.setDate(end.getDate() + 6);
  if (monday.getMonth() !== end.getMonth()) return formatWeekRangeText(monday).replace(/\./g, '');
  return monday.getDate() + '–' + end.toLocaleDateString('ru-RU', {day:'numeric', month:'long'});
}

function volumeSets(week, muscle) {
  return muscle === 'all' ? week?.total || 0 : week?.byMuscle[muscle] || 0;
}

function renderVolumeWeek(monday, week, previous, muscle) {
  const offset = state.volumeWeekOffset;
  const total = week?.total || 0;
  const value = volumeSets(week, muscle);
  const all = muscle === 'all';
  const groups = new Map(Object.entries(week?.byMuscle || {}).filter(([,n]) => n > 0));
  const amount = document.getElementById('volAmount');
  const caption = document.getElementById('volCaption');
  const change = document.getElementById('volChange');
  const ring = document.getElementById('volRing');
  document.getElementById('volWeekName').textContent = volumeWeekName(monday, offset);
  document.getElementById('volWeekLabel').textContent = volumeRange(monday);
  document.getElementById('volToday').hidden = offset === 0;
  document.getElementById('volNextWeekBtn').disabled = offset >= 0;

  const count = `<span id="volWeekTotalSets">${total}</span>`;
  amount.innerHTML = all ? count : `${value} <small>из ${count}</small>`;
  caption.textContent = all ? quantityForm(total, ['рабочий подход','рабочих подхода','рабочих подходов']) : muscle;
  if (previous?.total) {
    const delta = value - volumeSets(previous, muscle);
    change.dataset.direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
    change.innerHTML = `<b>${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta)}</b>
      <span>${offset === 0 ? 'к прошлой неделе' : 'к предыдущей'}</span>`;
  } else {
    delete change.dataset.direction;
    change.textContent = value ? 'Без разминки' : total ? 'Нет подходов' : 'Нет записей за неделю';
  }

  const share = total ? Math.round(value * 100 / total) + '%' : '—';
  const groupLabel = quantityForm(groups.size, ['группа','группы','групп']);
  ring.innerHTML = `
    <svg viewBox="0 0 80 80" fill="none" stroke-width="8" aria-hidden="true">
      <circle cx="40" cy="40" r="35" stroke="var(--subpanel)"/>${muscleRingArcs(groups,total)}
    </svg>
    <strong>${all ? groups.size : share}</strong>
    <span>${all ? groupLabel : 'объёма'}</span>`;
  if (!all) {
    ring.querySelectorAll('[data-muscle]').forEach(arc => {
      arc.classList.toggle('muted',arc.dataset.muscle !== muscle);
    });
  }
}

function renderVolumeGroups(week, muscle) {
  const grid = document.getElementById('volumeMuscleGrid');
  const max = Math.max(1,...MUSCLE_GROUPS.map(m => volumeSets(week, m)));
  document.getElementById('volAll').setAttribute('aria-pressed',String(muscle === 'all'));
  // Обновляем существующие кнопки, чтобы не терять фокус при выборе группы.
  for (const button of grid.children) {
    const m = button.dataset.muscle;
    const sets = volumeSets(week, m);
    button.setAttribute('aria-pressed',String(m === muscle));
    button.setAttribute('aria-label',m + ', ' + planQuantity(sets, ['подход','подхода','подходов']));
    button.classList.toggle('no-sets',!sets);
    button.querySelector('b').textContent = sets;
    button.style.setProperty('--share',sets * 100 / max + '%');
  }
  document.getElementById('volumeMuscleSelect').value = muscle;
  document.getElementById('volTrendTitle').textContent = muscle === 'all' ? 'Все мышцы' : muscle;
}

function renderVolumeChart(weeks, {count,latest}, muscle) {
  const container = document.getElementById('volumeChartContainer');
  const empty = document.getElementById('volumeChartEmpty');
  const canvas = document.getElementById('volumeChart');
  const all = muscle === 'all';
  const noHistory = !count && all;
  const noChart = typeof Chart === 'undefined';
  const available = weeks.some(w => w.value);
  const trend = document.getElementById('volumeTrend');
  trend.querySelector('.exercise-picker').hidden = noHistory;
  document.getElementById('volumeStats').hidden = !count;
  document.getElementById('volumeStatsNote').hidden = !count;
  volumeChartInstance?.destroy();
  volumeChartInstance = null;
  container.hidden = !available || noChart;
  empty.hidden = !container.hidden;
  if (container.hidden) {
    let title, text, action;
    if (noHistory) {
      title = 'Здесь появится динамика';
      text = 'Сохрани тренировку с рабочими подходами. Разминка в объём не входит.';
      action = 'К тренировке';
    } else if (!available && latest) {
      title = 'За эти 8 недель нет подходов';
      text = 'Можно перейти к последней неделе с нагрузкой.';
      action = 'К последней записи';
    } else if (!available) {
      title = 'Пока нет подходов';
      text = 'У этой группы мышц пока нет рабочих подходов в истории.';
      action = 'Все мышцы';
    } else {
      title = 'График недоступен';
      text = 'Подходы по неделям — ' + weeks.map(w => w.value).join(' · ');
    }
    empty.innerHTML = `${iosSymbol('layers')}<h3>${title}</h3><p>${text}</p>${action ? '<button type="button">'+action+'</button>' : ''}`;
    if (action) empty.querySelector('button').onclick = () => {
      if (noHistory) return switchTab('workout');
      if (!latest) state.volumeMuscle = 'all';
      else {
        const last = parseISODateLocal(latest);
        state.volumeWeekOffset = Math.min(0, Math.round((last - getWeekMonday(new Date())) / 604800000));
      }
      renderVolumeScreen();
      document.getElementById('volumeMuscleSelect').focus({preventScroll:true});
    };
    return;
  }
  empty.replaceChildren();
  const name = all ? 'Все мышцы' : muscle;
  canvas.setAttribute('aria-label',name + '. Рабочие подходы по неделям. ' + weeks.map(w => w.label + ' — ' + w.value).join(', '));
  const style = getComputedStyle(canvas);
  const tone = key => style.getPropertyValue(key).trim();
  const color = getComputedStyle(document.getElementById('volStatCurrent')).color;
  const ticks = {color:tone('--dim'),font:{family:tone('--system'),size:11},padding:6};
  const last = weeks.length - 1;
  let height, gradient;
  volumeChartInstance = new Chart(canvas, {
    type:'bar',
    plugins:[{
      id:'weekValues',
      afterDatasetsDraw(chart) {
        const {ctx,chartArea} = chart;
        const bars = chart.getDatasetMeta(0).data;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.font = '650 ' + (chartArea.width < 300 ? 11 : 12) + 'px ' + tone('--system');
        bars.forEach((bar,i) => {
          ctx.fillStyle = i === last ? color : tone('--dim');
          ctx.fillText(weeks[i].value,bar.x,bar.y - 5,chartArea.width / bars.length - 3);
        });
        ctx.restore();
      }
    }],
    data:{
      labels:weeks.map(w => w.label),
      datasets:[{
        label:name, data:weeks.map(w => w.value),
        borderSkipped:false, borderRadius:7, maxBarThickness:44, barPercentage:.82,
        backgroundColor({chart,dataIndex}) {
          const area = chart.chartArea;
          if (!area || dataIndex === last) return color;
          if (height !== area.height) {
            height = area.height;
            gradient = chart.ctx.createLinearGradient(0,area.top,0,area.bottom);
            gradient.addColorStop(0,`color-mix(in srgb, ${color} 78%, transparent)`);
            gradient.addColorStop(1,`color-mix(in srgb, ${color} 18%, transparent)`);
          }
          return gradient;
        },
        hoverBackgroundColor:color
      }]
    },
    options:{
      layout:{padding:{top:21}},
      responsive:true, maintainAspectRatio:false, locale:'ru-RU',
      animation:matchMedia('(prefers-reduced-motion: reduce)').matches ? false : {duration:280},
      interaction:{intersect:false,mode:'index'},
      plugins:{
        legend:{display:false},
        tooltip:{
          backgroundColor:tone('--subpanel'), borderColor:tone('--rim'), borderWidth:1,
          titleColor:tone('--dim'), bodyColor:color, displayColors:false, padding:11,
          bodyFont:{size:14,weight:'bold'},
          callbacks:{
            title:items => volumeRange(weeks[items[0].dataIndex].monday),
            label:item => planQuantity(item.parsed.y,['подход','подхода','подходов'])
          }
        }
      },
      scales:{
        x:{
          grid:{display:false}, border:{display:false},
          ticks:{...ticks,maxRotation:0,autoSkip:false,padding:8,
            font:ctx=>({family:tone('--system'),size:ctx.chart.width < 320 ? 10 : 11}),
            color:ctx => ctx.index === last ? color : tone('--dim'),
            callback(index) {
              return weeks[index].label.slice(0,5);
            }
          }
        },
        y:{
          beginAtZero:true, ticks:{display:false,maxTicksLimit:5,precision:0},
          border:{display:false,dash:[4,4]},grid:{color:tone('--hair'),drawTicks:false}
        }
      }
    }
  });
}

function renderVolumeScreen() {
  const weeklyMap = historyStats(aggregateWeeklyVolume);
  const hasHistory = Object.values(weeklyMap).some(w => w.total);
  if (!hasHistory) state.volumeMuscle = 'all';
  const muscle = state.volumeMuscle;
  const current = getWeekMonday(new Date());
  const weeks = Array.from({length:8},(_,i) => {
    const monday = new Date(current);
    monday.setDate(current.getDate() + (state.volumeWeekOffset - 7 + i) * 7);
    const key = formatISODate(monday);
    return {key,monday,label:formatWeekRangeShort(monday),value:volumeSets(weeklyMap[key],muscle)};
  });
  const selected = weeks.at(-1);
  const week = weeklyMap[selected.key];
  const screen = document.getElementById('tab-volume');
  if (muscle === 'all') delete screen.dataset.muscle;
  else screen.dataset.muscle = muscle;
  renderVolumeWeek(selected.monday,week,weeklyMap[weeks.at(-2).key],muscle);
  renderVolumeGroups(week,muscle);

  // Как и прежде, среднее и максимум охватывают все активные недели, а график — восемь.
  let count = 0, sum = 0, best = 0, latest = '';
  const currentKey = formatISODate(current);
  for (const [key,data] of Object.entries(weeklyMap)) {
    const value = volumeSets(data,muscle);
    if (!value) continue;
    count++;
    sum += value;
    best = Math.max(best,value);
    if (key <= currentKey && key > latest) latest = key;
  }
  const mean = count ? sum / count : 0;
  document.getElementById('volStatCurrent').textContent = selected.value;
  document.getElementById('volStatAvg').textContent = mean.toLocaleString('ru-RU',{maximumFractionDigits:1});
  document.getElementById('volStatMax').textContent = best;
  screen.querySelector('.volume-groups').hidden = !hasHistory;
  renderVolumeChart(weeks, {count,latest}, muscle);
}

function initVolumeEvents() {
  const grid = document.getElementById('volumeMuscleGrid');
  const select = document.getElementById('volumeMuscleSelect');
  select.add(new Option('Все мышцы','all'));
  for (const m of MUSCLE_GROUPS) {
    select.add(new Option(m,m));
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.muscle = m;
    button.dataset.action = 'select-volume-muscle';
    button.innerHTML = `<span>${escapeHtml(m)}</span><b></b><i aria-hidden="true"></i>`;
    grid.append(button);
  }

  function showWeek(offset) {
    state.volumeWeekOffset = Math.min(0,offset);
    renderVolumeScreen();
  }
  function selectGroup(m) {
    state.volumeMuscle = m;
    renderVolumeScreen();
  }
  document.getElementById('volPrevWeekBtn').addEventListener('click',() => showWeek(state.volumeWeekOffset - 1));
  document.getElementById('volNextWeekBtn').addEventListener('click',() => showWeek(state.volumeWeekOffset + 1));
  document.getElementById('volToday').addEventListener('click',() => {
    showWeek(0);
    document.getElementById('volPrevWeekBtn').focus({preventScroll:true});
  });
  document.getElementById('volAll').addEventListener('click',() => selectGroup('all'));
  grid.addEventListener('click',e => {
    const button = e.target.closest('[data-action="select-volume-muscle"]');
    if (button) selectGroup(state.volumeMuscle === button.dataset.muscle ? 'all' : button.dataset.muscle);
  });
  select.addEventListener('change',() => selectGroup(select.value));
}
