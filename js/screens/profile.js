// =========================================================================
// ЖУРНАЛ СОБСТВЕННОГО ВЕСА + 7-ДНЕВНАЯ СКОЛЬЗЯЩАЯ СРЕДНЯЯ
// =========================================================================

function isoDayNumber(date){
  return Date.parse(date+'T00:00:00Z')/86400000;
}

function previousWeightWeek(entries,lastDate){
  const end=isoDayNumber(lastDate)-7;
  return entries.filter(item=>{
    const day=isoDayNumber(item.date);
    return day>=end-6 && day<=end;
  });
}

function computeWeightSeriesWithAvg7() {
  normalizeWeightLog();
  const entries = state.weightLog;
  // ISO-даты считаем по календарным дням независимо от смены часового пояса.
  const days=entries.map(e=>isoDayNumber(e.date));
  let left=0, tenths=0;
  return entries.map(({date,weight},right)=>{
    tenths+=Math.round(weight*10);
    while(days[left]<days[right]-6){
      tenths-=Math.round(entries[left++].weight*10);
    }
    return {date,weight,avg7:Math.round(tenths*10/(right-left+1))/100};
  });
}

function addOrUpdateWeightEntry(dateISO, rawWeight, syncToProfile = true) {
  const w = Math.round(parseWeight(rawWeight) * 10) / 10;
  if (!validDateISO(dateISO) || !validBodyWeight(rawWeight) || w<=0) return false;

  const idx = state.weightLog.findIndex(item => item.date === dateISO);
  if (idx !== -1) state.weightLog[idx].weight = w;
  else state.weightLog.push({ date: dateISO, weight: w });
  saveWeightLog();

  if (syncToProfile && state.weightLog.length > 0) {
    const latest = state.weightLog[state.weightLog.length - 1];
    state.profile.weight = String(latest.weight);
    saveProfile();
  }
  return true;
}

function renderWeightLogUI() {
  const series = computeWeightSeriesWithAvg7();
  const latestEl = document.getElementById('wLogLatest');
  const avg7El = document.getElementById('wLogAvg7');
  const trendEl = document.getElementById('wLogTrend');
  const emptyEl = document.getElementById('weightChartEmpty');
  const chartCont = document.getElementById('weightChartContainer');
  const listEl = document.getElementById('weightLogList');

  weightChartInstance?.destroy();
  weightChartInstance = null;
  const period = document.getElementById('trendPeriod');
  period.textContent='За неделю';
  if (series.length === 0) {
    latestEl.textContent = '—';
    avg7El.textContent = '—';
    trendEl.textContent = '—';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }

  const last = series[series.length - 1];
  latestEl.textContent = `${last.weight.toFixed(1)} кг`;
  avg7El.textContent = `${last.avg7.toFixed(1)} кг`;

  const prevWindow=previousWeightWeek(state.weightLog,last.date);

  let change = null;
  if (prevWindow.length) {
    const prevAvg = prevWindow.reduce((sum, entry) => sum + entry.weight, 0) / prevWindow.length;
    change = last.avg7 - prevAvg;
  } else if (series.length >= 2) {
    period.textContent='С начала';
    change = last.weight - series[0].weight;
  }
  const delta = Math.round(change * 10) / 10;
  trendEl.textContent = change === null ? '—' : (delta>0 ? '+' : '') + delta.toFixed(1) + ' кг';

  if (typeof Chart === 'undefined') {
    emptyEl.textContent = 'График станет доступен после загрузки с интернетом.';
    emptyEl.classList.remove('hidden');
    chartCont.classList.add('hidden');
  } else {
    emptyEl.classList.add('hidden');
    chartCont.classList.remove('hidden');

    const recent = series.slice(-30);
    const ctx = document.getElementById('weightChart').getContext('2d');
    const dot = chartColor('#94d4ff','#2162d8');
    const fill = ctx.createLinearGradient(0,0,0,chartCont.clientHeight || 176);
    fill.addColorStop(0, chartAccent(0.28));
    fill.addColorStop(1, chartAccent(0));

    weightChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: recent.map(p => formatDateShortRU(p.date)),
        datasets: [
          {
            label: 'Вес (кг)',
            data: recent.map(p => p.weight),
            borderColor: dot,
            backgroundColor: dot,
            borderWidth: 1.5,
            borderDash: [4, 4],
            pointRadius: 3,
            pointBackgroundColor: dot,
            tension: 0.2
          },
          {
            label: 'Средняя 7 дн. (кг)',
            data: recent.map(p => p.avg7),
            borderColor: chartAccent(),
            backgroundColor: fill,
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointBackgroundColor: chartAccent(),
            pointBorderColor: chartColor('#15161b','#ffffff'),
            pointBorderWidth: 1.5,
            fill: true,
            tension: 0.35
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 220 },
        plugins: {
          legend: {
            display: true,
            position:'bottom', labels: { color: chartColor('#b2b5c2','#505562'), usePointStyle:true, pointStyle:'circle', boxWidth:6, boxHeight:6, font: { size: 10, weight: 'bold' } }
          },
          tooltip: {
            backgroundColor: '#16181f',
            borderColor: '#262934',
            borderWidth: 1,
            titleColor: '#a1a1aa',
            bodyColor: '#ffffff',
            padding: 8
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: chartColor('#71717a','#51594c'), font: { size: 10 }, maxTicksLimit: 4, maxRotation: 0 } },
          y: { beginAtZero: false, grace:'10%', grid: { color: chartColor('rgba(255,255,255,0.06)','#18201419') }, ticks: { maxTicksLimit:5, color: chartColor('#9ca3af','#51594c'), font: { size: 10 } } }
        }
      }
    });
  }

  listEl.innerHTML = [...series].reverse().map(item => `
    <div class="weight-row">
      <time datetime="${item.date}">${formatDateRU(item.date)}</time>
      <strong>${item.weight.toFixed(1)} кг</strong>
      <span title="Среднее за 7 дней">7д · ${item.avg7.toFixed(1)}</span>
      <button type="button" data-action="delete-weight-entry" data-date="${escapeHtml(item.date)}"
        aria-label="Удалить взвешивание за ${formatDateRU(item.date)}">${iosSymbol('trash')}</button>
    </div>`).join('');
}

// =========================================================================
// ПРОФИЛЬ (БОКОВАЯ ПАНЕЛЬ)
// =========================================================================

function switchProfileDrawerTab(tabName) {
  const statsPanel = document.getElementById('profileTabStats');
  statsPanel.parentElement.scrollTop = 0;
  statsPanel.classList.toggle('hidden', tabName !== 'stats');
  document.getElementById('profileTabSettings').classList.toggle('hidden', tabName !== 'settings');
  const changed = state.profileTab !== tabName;
  state.profileTab = tabName;
  if(tabName==='settings') renderStorageInfo();
  document.querySelectorAll('.profile-drawer-tab').forEach(btn => {
    const active = btn.dataset.profileTab === tabName;
    btn.setAttribute('aria-pressed',String(active));
    if (active) document.getElementById('profileSectionTitle').textContent = btn.textContent.trim();
  });

  profileSlider?.moveToActive(changed);
  document.getElementById('profileTabInfo').classList.toggle('hidden', tabName !== 'info');
  document.getElementById('profileTabPrograms').classList.toggle('hidden', tabName !== 'programs');

  if (tabName === 'info') {
    renderWeightLogUI();
  } else if (tabName === 'stats') {
    renderLifetimeStats();
  } else if (tabName === 'programs') {
    if(!document.getElementById('profilePlanFilter').children.length) initProfilePrograms();
  }
}

function updateProfileUI() {
  const p = state.profile;
  const name = (p.name || '').trim();
  const initial = Array.from(name)[0]?.toUpperCase() || '';
  const weight = parseWeight(p.weight);
  const height = parseInt(p.height, 10) || 0;
  const age = parseInt(p.age, 10) || 0;

  document.getElementById('headerProfileAvatar').textContent = initial;
  document.getElementById('headerProfileName').textContent = name || 'Профиль';
  document.getElementById('drawerAvatar').textContent = initial || 'ZL';

  document.getElementById('profileDefaultTitle').textContent=name || 'Мой профиль';
  const parts = [
    weight > 0 ? `${weight} кг` : null,
    height > 0 ? `${height} см` : null,
    age > 0 ? planQuantity(age,['год','года','лет']) : null
  ].filter(Boolean);

  document.getElementById('headerSubtext').textContent = name
    ? `${name}${parts.length ? ' • ' + parts.join(' • ') : ''}`
    : 'ДНЕВНИК СИЛОВЫХ';

  document.getElementById('drawerSummaryLine').textContent = parts.length
    ? parts.join(' • ')
    : 'Заполни свои параметры';

  document.getElementById('profName').value = p.name || '';
  document.getElementById('profHeight').value = p.height || '';
  document.getElementById('profWeight').value = p.weight || '';
  document.getElementById('profSex').value=p.sex||'';
  document.getElementById('profAge').value = p.age || '';

  const bmiEl = document.getElementById('profBmiValue');
  if (weight > 0 && height > 0) {
    bmiEl.textContent = (weight / Math.pow(height / 100, 2)).toFixed(1);
  } else {
    bmiEl.textContent = '—';
  }
  document.getElementById('profWorkoutsCount').textContent = state.history.length;
}

function refreshWeightDate(){
  const input=document.getElementById('weightLogDate');
  if(!input.value || !input.dataset.manual) input.value=getTodayISO();
}

let drawerFocus=null;
const drawerSiblings=new Set();
function openProfileDrawer(targetTab = 'info', trigger=document.activeElement) {
  const panel=document.getElementById('profileDrawer');
  if(panel.inert){
    drawerFocus=trigger;
    panel.inert=false;
    for(const node of document.body.children){
      if(node.matches('#profileDrawer,#profileBackdrop,dialog,script,#toast,#storageWarning')||node.inert) continue;
      drawerSiblings.add(node);
      node.inert=true;
    }
  }
  updateProfileUI();
  refreshWeightDate();

  document.getElementById('profileBackdrop').classList.remove('hidden');
  document.getElementById('profileDrawer').classList.remove('translate-x-full');
  switchProfileDrawerTab(targetTab);
  document.getElementById('closeProfileBtn').focus({preventScroll:true});
}

function closeProfileDrawer() {
  const panel=document.getElementById('profileDrawer');
  if(panel.inert) return;
  panel.inert=true;
  TabSync.resume();
  for(const node of drawerSiblings) node.inert=false;
  drawerSiblings.clear();
  delete document.getElementById('weightLogDate').dataset.manual;
  if(drawerFocus?.closest('dialog:not([open])')) drawerFocus=document.getElementById('menuOpen');
  if(drawerFocus?.isConnected) drawerFocus.focus({preventScroll:true});
  drawerFocus=null;
  document.getElementById('profileBackdrop').classList.add('hidden');
  document.getElementById('profileDrawer').classList.add('translate-x-full');
}

// Итоги пересчитываются из истории при каждом открытии вкладки.
function lifetimeStats(history) {
  let seconds = 0, timed = 0, totalTenths = 0;
  const groups = new Map();
  for (const workout of history) {
    const duration = Number(workout.durationSec);
    if (Number.isFinite(duration) && duration > 0) {
      seconds += duration;
      timed++;
    }
    const onlyDone = usesChecks(workout.exercises);
    for (const ex of workout.exercises || []) {
      const stats = calcExerciseStats(ex.sets, onlyDone);
      const muscle = getExerciseMuscle(ex);
      const row = groups.get(muscle) || { sets: 0, tenths: 0 };
      const tenths = Math.round(stats.tonnage * 10);
      row.sets += stats.countedSets;
      row.tenths += tenths;
      totalTenths += tenths;
      groups.set(muscle, row);
    }
  }
  function leaders(field) {
    let best = 0;
    const names = [];
    for (const [muscle, row] of groups) {
      if (row[field] > best) {
        best = row[field];
        names.length = 0;
      }
      if (best && row[field] === best) names.push(muscle);
    }
    return { names, value: field === 'tenths' ? best / 10 : best };
  }
  return {
    count: history.length, timed, seconds, groups,
    average: timed ? Math.round(seconds / timed) : 0,
    kg: totalTenths / 10,
    bySets: leaders('sets'), byWeight: leaders('tenths')
  };
}

function renderLifetimeStats() {
  const data = historyStats(lifetimeStats);
  const number = n => n.toLocaleString('ru-RU');
  const duration = n => n ? formatDurationShort(n) : '—';
  const setsLabel = n => quantityForm(n,['подход','подхода','подходов']);
  function leader(label, result, suffix, icon) {
    const names = result.names.map(escapeHtml).join(', ');
    const prefix = result.names.length > 1 ? 'по ' : '';
    return `<div class="life-leader"><i>${iosSymbol(icon)}</i>
      <div><span>${label}</span><strong>${names || '—'}</strong></div>
      <b>${names ? prefix+number(result.value)+' '+suffix : ''}</b></div>`;
  }
  const timeNote = !data.count ? 'Сохрани первую тренировку, чтобы увидеть итоги.'
    : !data.timed ? 'Для расчёта времени начни тренировку кнопкой «Начать тренировку».'
    : `В расчёте среднего учтено ${number(data.timed)} из ${number(data.count)} тренировок.`;
  const awards = historyStats(awardData);
  const root = document.getElementById('profileTabStats');
  root.innerHTML = `
    <h3>Итоги за всё время</h3>
    <div class="life-grid">
      <div class="life-total"><span>Всего поднято</span><strong>${number(data.kg)} кг</strong>
        <small>${iosSymbol('barbell')}${planQuantity(data.count,['тренировка','тренировки','тренировок'])}</small>
      </div>
      <div class="life-time"><span>${iosSymbol('clock')}Общее время</span><strong>${duration(data.seconds)}</strong></div>
      <div class="life-time"><span>${iosSymbol('history')}В среднем</span><strong>${duration(data.average)}</strong></div>
    </div>
    <p>${timeNote}</p>
    <button type="button" class="profile-link" data-profile-link="awards">${iosSymbol('cup')}Достижения<b>${awards.filter(a=>a.done).length} из ${awards.length}</b>${iosSymbol('next')}</button>
    ${data.bySets.value ? `<h3>Группы мышц</h3>
      <div class="life-panel">
        ${leader('Лидер по подходам', data.bySets, setsLabel(data.bySets.value), 'layers')}
        ${leader('Лидер по тоннажу', data.byWeight, 'кг', 'barbell')}
      </div>
      <div class="life-bars">${[...data.groups].filter(([,row])=>row.sets).sort((a,b)=>b[1].sets-a[1].sets)
        .map(([name,row])=>`<div><strong>${escapeHtml(name)}</strong><b>${number(row.sets)} ${setsLabel(row.sets)}</b>
          <progress aria-label="${escapeHtml(name)}" value="${row.sets}" max="${data.bySets.value}"></progress></div>`).join('')}</div>
      <p>Тоннаж — сумма произведений веса и повторений в рабочих подходах. Разминка не учитывается.</p>` : ''}`;
}

let profileSlider;
function initProfilePrograms() {
  const list = document.getElementById('profileTemplatesList');
  const bar = document.getElementById('profilePlanFilter');
  const days = [...new Set(PROGRAM_TEMPLATES.map(t=>t.days.length))].sort((a,b)=>a-b);
  bar.innerHTML = [0,...days].map(n=>`<button type="button" data-days="${n}" aria-pressed="${!n}">${n ? planDays(n) : 'Все'}</button>`).join('');
  const slider = initSegmentSlider(bar, button => {
    for(const option of bar.children) option.setAttribute('aria-pressed',String(option===button));
    slider.moveToActive();
    filterPrograms();
  });
  function filterPrograms() {
    const selected = Number(bar.querySelector('[aria-pressed=true]').dataset.days);
    let count = 0;
    for(const row of list.querySelectorAll('.plan-row')) {
      row.hidden = !!selected && Number(row.dataset.days)!==selected;
      if(!row.hidden) count++;
    }
    document.getElementById('profilePlanCount').textContent = count;
  }
  list.innerHTML = buildTemplatesCardsHtml('prof');
  filterPrograms();
}

function initProfileEvents() {
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]') &&
       !document.getElementById('profileDrawer').inert){
      e.preventDefault();
      closeProfileDrawer();
    }
  });
  document.getElementById('storageExport').onclick=()=>document.getElementById('exportDataBtn').click();
  document.getElementById('storagePersist').onclick=async e=>{
    const button=e.currentTarget;
    button.disabled=true;
    try {
      const allowed=await navigator.storage.persist();
      await renderStorageInfo();
      if(!allowed) showToast('Браузер не разрешил постоянное хранение','info');
    } catch { showToast('Запрос недоступен в этом браузере','error'); }
    finally {button.disabled=false;}
  };
  // Боковой профиль
  document.getElementById('openProfileBtn').addEventListener('click', () => openProfileDrawer('info'));
  document.getElementById('sideProfileTab').addEventListener('click', () => openProfileDrawer('info'));
  document.getElementById('closeProfileBtn').addEventListener('click', closeProfileDrawer);
  document.getElementById('profileBackdrop').addEventListener('click', closeProfileDrawer);

  const drawer = document.getElementById('profileDrawer');
  for(const node of drawer.querySelectorAll('[data-symbol]')) node.innerHTML = iosSymbol(node.dataset.symbol);
  drawer.querySelectorAll('input[role=switch]').forEach(initSwitchDrag);
  profileSlider = initSegmentSlider(document.querySelector('#profileTabs>div'), btn=>switchProfileDrawerTab(btn.dataset.profileTab));
  drawer.addEventListener('click', e=>{
    const button = e.target.closest('[data-profile-link]');
    if (!button) return;
    closeProfileDrawer();
    switchTab(button.dataset.profileLink);
  });

  document.getElementById('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const prevWeight = state.profile.weight;
    const newWeight = document.getElementById('profWeight').value.trim();
    if(newWeight && !validBodyWeight(newWeight)) return showToast('Укажи вес больше нуля и до 400 кг','error');
    state.profile = {
      sex: document.getElementById("profSex").value,
      name: document.getElementById('profName').value.trim(),
      height: document.getElementById('profHeight').value.trim(),
      weight: newWeight,
      age: document.getElementById('profAge').value.trim()
    };
    saveProfile();
    if (newWeight && newWeight !== prevWeight && parseWeight(newWeight) > 0) {
      addOrUpdateWeightEntry(getTodayISO(), newWeight, false);
    }
    updateProfileUI();
    renderWeightLogUI();
    if(state.activeTab==='strength') renderStrength(true);
    showToast('Профиль сохранён!');
  });

  // Журнал собственного веса
  const weightDate=document.getElementById('weightLogDate');
  refreshWeightDate();
  weightDate.oninput=weightDate.onchange=()=>{weightDate.dataset.manual=weightDate.value?'1':'';};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refreshWeightDate()});
  window.addEventListener('pageshow',refreshWeightDate);
  document.getElementById('weightLogForm').addEventListener('submit', (e) => {
    e.preventDefault();
    refreshWeightDate();
    const dateVal = document.getElementById('weightLogDate').value || getTodayISO();
    const weightVal = document.getElementById('weightLogInput').value;
    if (!addOrUpdateWeightEntry(dateVal, weightVal, true)) {
      showToast('Введи корректный вес в кг', 'error');
      return;
    }
    delete weightDate.dataset.manual;
    refreshWeightDate();
    document.getElementById('weightLogInput').value = '';
    updateProfileUI();
    renderWeightLogUI();
    if(state.activeTab==='strength') renderStrength(true);
    showToast('Взвешивание записано ⚖️');
  });

  document.getElementById('weightLogList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="delete-weight-entry"]');
    if (!btn) return;
    const dateToDel = btn.dataset.date;
    state.weightLog = state.weightLog.filter(item => item.date !== dateToDel);
    saveWeightLog();
    if (state.weightLog.length > 0) {
      state.profile.weight = String(state.weightLog[state.weightLog.length - 1].weight);
      saveProfile();
    }
    updateProfileUI();
    renderWeightLogUI();
    if(state.activeTab==='strength') renderStrength(true);
    showToast('Запись удалена', 'info');
  });
}

let storageRequest=0;
async function renderStorageInfo(){
  const requestId=++storageRequest;
  const meter=document.getElementById('storageMeter');
  const label=document.getElementById('storageEstimate');
  const status=document.getElementById('storageStatus');
  const request=document.getElementById('storagePersist');
  const fmt=n=>(n/1048576).toLocaleString('ru-RU',{maximumFractionDigits:2})+' МБ';
  document.getElementById('storageCount').textContent='Тренировок в истории — '+state.history.length;
  meter.hidden=request.hidden=true;
  label.textContent='Браузер не сообщил объём хранилища.';
  status.textContent='Данные хранятся на устройстве. Сохраняй резервные копии.';
  try {
    const {usage,quota}=await navigator.storage.estimate();
    if(requestId!==storageRequest) return;
    if(Number.isFinite(usage)&&quota>0){
      const ratio=usage/quota;
      meter.value=Math.min(1,ratio);
      meter.hidden=false;
      label.textContent='Оценка для всего сайта с кешем — '+fmt(usage)+' из '+fmt(quota)+'.'+
        (ratio>=0.8?' Занято 80% или больше. Скачай резервную копию.':'');
    }
  } catch { /* Оценка доступна не во всех браузерах. */ }
  try {
    const saved=await navigator.storage.persisted();
    if(requestId!==storageRequest) return;
    status.textContent=saved?'Постоянное хранение разрешено. Очистка данных сайта удалит записи.':
      'Браузер может удалить данные при нехватке места. Сохраняй копии JSON.';
    request.hidden=saved || typeof navigator.storage.persist!=='function';
  } catch { /* Экспорт доступен и без StorageManager. */ }
}
