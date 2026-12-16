// =========================================================================
// ТАЙМЕР ДЛИТЕЛЬНОСТИ ТРЕНИРОВКИ (СЕССИИ)
// =========================================================================

let lastSessionClock = null, lastSessionRunning = null, lastPreviewEl = null, lastPreviewText = null;
function updateSessionTimerUI() {
  if (typeof document !== 'undefined' && document.hidden) return;
  if (state.editingWorkoutId) {
    const saved = state.history.find(item => item.id === state.editingWorkoutId);
    document.getElementById('statDuration').textContent = saved?.durationSec ? formatDurationClock(saved.durationSec) : '';
    return;
  }
  const draft = state.activeDay == null ? null : state.drafts[String(state.activeDay)];
  const running = !!draft?.startedAt;
  const time = running ? formatDurationClock(Math.floor((Date.now() - draft.startedAt) / 1000)) : '';
  const clockText = time || 'Старт';
  if (lastSessionRunning !== running) {
    lastSessionRunning = running;
    const toggle = document.getElementById('sessionTimerToggle');
    toggle.disabled = running;
    toggle.title = running ? 'Время тренировки' : 'Запустить таймер тренировки';
    document.getElementById('sessionTimerReset').hidden = !running;
  }
  if (lastSessionClock !== clockText) {
    lastSessionClock = clockText;
    document.getElementById('focusClock').textContent = clockText;
  }
  const preview = document.getElementById('previewClock');
  if (preview && (preview !== lastPreviewEl || lastPreviewText !== time)) {
    lastPreviewEl = preview;
    lastPreviewText = time;
    preview.textContent = time;
  }
}

// =========================================================================
// ТАЙМЕР ОТДЫХА
// =========================================================================

function isRestTimerEnabled() {
  return state.settings.restTimerEnabled === true;
}

function syncRestTimerSetting() {
  const enabled = isRestTimerEnabled();
  document.getElementById('restTimerEnabled').checked = enabled;
  document.getElementById('autoRestOption').hidden = !enabled;
  for (const id of ['profileAutoRest','autoStartTimerCheckbox']) {
    document.getElementById(id).checked = state.settings.autoStartTimer === true;
  }
  for (const id of ['headerTimerBtn','sessionRest','timerWidget']) {
    document.getElementById(id).hidden = !enabled;
  }
  if (!enabled) {
    document.getElementById('timerWidget').classList.add('hidden');
    timerState.secondsLeft = timerState.defaultSeconds;
    stopTimer();
  }
}

let audioCtx = null;
let restGeneration=0;
const beepWindowMs=2000;

// iOS разрешает звук только если контекст создан или разбужен по касанию
async function unlockAudio() {
  if (!isRestTimerEnabled()) return;
  if (audioCtx && audioCtx.state==='running') return audioCtx;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx || audioCtx.state==='closed') audioCtx = new AudioCtx();
    const ctx=audioCtx;
    if(ctx.state!=='running') await ctx.resume();
    return ctx.state==='running'?ctx:null;
  } catch (_) {}
}

async function playBeepSound(deadline=Date.now()) {
  const generation=restGeneration;
  const expired=()=>!isRestTimerEnabled() || generation!==restGeneration || timerState.running || Date.now()-deadline>beepWindowMs;
  if(expired()) return;
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    const ctx=await unlockAudio();
    if (!ctx || ctx!==audioCtx || expired()) return;
    const now = audioCtx.currentTime;
    [0, 0.22, 0.44].forEach((offset, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 2 ? 1046.5 : 880, now + offset);
      gain.gain.setValueAtTime(0.22, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.19);
    });
  } catch (_) {}
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

let lastTimerPreset = null;
function updateTimerUI() {
  const formatted = formatTimer(timerState.secondsLeft);
  document.getElementById('headerTimerText').classList.toggle('ios-running',timerState.running);
  const dial = document.getElementById('timerDisplay');
  dial.textContent = formatted;
  const fraction = Math.min(1, timerState.secondsLeft / Math.max(1, timerState.defaultSeconds));
  dial.style.setProperty('--elapsed', (100*fraction)+'%');
  if (lastTimerPreset !== timerState.defaultSeconds) {
    lastTimerPreset = timerState.defaultSeconds;
    for(const btn of document.querySelectorAll('.timer-preset-btn')){
      btn.setAttribute('aria-pressed',String(Number(btn.dataset.preset)===timerState.defaultSeconds));
    }
  }
  document.getElementById('headerTimerText').textContent = timerState.running ? formatted : 'Таймер';
  document.getElementById('timerToggleBtn').textContent = timerState.running ? 'Пауза' : 'Старт';
}

function syncTimerTick() {
  if (!timerState.running || !timerState.endTime) return;
  const remaining = Math.ceil((timerState.endTime - Date.now()) / 1000);
  if (remaining <= 0) {
    const deadline=timerState.endTime;
    timerState.secondsLeft = 0;
    stopTimer();
    playBeepSound(deadline);
    showToast('Время отдыха вышло! Пора к подходу 💪', 'info');
    return;
  }
  if (remaining !== timerState.secondsLeft) {
    timerState.secondsLeft = remaining;
    updateTimerUI();
  }
}

function startTimer(seconds = null) {
  if (!isRestTimerEnabled()) return;
  restGeneration++;
  if (seconds !== null) {
    timerState.secondsLeft = seconds;
    timerState.defaultSeconds = seconds;
  }
  if (timerState.secondsLeft <= 0) timerState.secondsLeft = timerState.defaultSeconds;
  clearInterval(timerState.intervalId);
  timerState.running = true;
  timerState.endTime = Date.now() + timerState.secondsLeft * 1000;
  updateTimerUI();
  timerState.intervalId = setInterval(syncTimerTick, 500);
  rememberRest();
}

function stopTimer() {
  restGeneration++;
  clearInterval(timerState.intervalId);
  timerState.running = false;
  timerState.endTime = null;
  rememberRest();
  updateTimerUI();
}

// Отдых принадлежит вкладке, чтобы два открытых дневника не меняли таймер друг друга.
const restKey='ironlog_rest_deadline';
function rememberRest() {
  try {
    if (timerState.running) sessionStorage.setItem(restKey,String(timerState.endTime));
    else sessionStorage.removeItem(restKey);
  } catch {}
}
function restoreRest() {
  if (!isRestTimerEnabled()) return rememberRest();
  let end;
  try { end=Number(sessionStorage.getItem(restKey)); } catch { return; }
  if (!Number.isFinite(end) || end<=Date.now()) { rememberRest(); return; }
  timerState.secondsLeft=Math.ceil((end-Date.now())/1000);
  startTimer();
  timerState.endTime=end;
  rememberRest();
  document.getElementById('timerWidget').classList.remove('hidden');
}


function initTimerEvents() {
  // Таймер длительности тренировки
  document.getElementById('sessionTimerToggle').addEventListener('click', () => {
    if (state.editingWorkoutId) return;
    const draft = getOrCreateDraft(state.activeDay);
    if (draft && !draft.startedAt) {
      draft.startedAt = Date.now();
      saveDrafts();
      updateSessionTimerUI();
      showToast('Отсчёт тренировки запущен ⏱');
    }
  });

  document.getElementById('sessionTimerReset').addEventListener('click', () => {
    if (state.editingWorkoutId) return;
    const draft = getOrCreateDraft(state.activeDay);
    if (!draft) return;
    draft.startedAt = null;
    saveDrafts();
    updateSessionTimerUI();
    showToast('Время сессии сброшено', 'info');
  });

  if (!document.hidden) sessionTimerInterval = setInterval(updateSessionTimerUI, 1000);

  // Таймер отдыха
  const timerWidget = document.getElementById('timerWidget');
  document.getElementById('headerTimerBtn').addEventListener('click', () => isRestTimerEnabled() && timerWidget.classList.toggle('hidden'));
  document.getElementById('closeTimerWidget').addEventListener('click', () => timerWidget.classList.add('hidden'));
  document.querySelectorAll('.timer-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const sec = parseInt(btn.dataset.preset, 10);
      state.settings.defaultRestSeconds = sec;
      saveSettings();
      startTimer(sec);
    });
  });
  document.getElementById('timerToggleBtn').addEventListener('click', () => {
    if (timerState.running) stopTimer(); else startTimer();
  });
  document.getElementById('timerPlus15').addEventListener('click', () => {
    timerState.secondsLeft += 15;
    if (timerState.running && timerState.endTime) timerState.endTime += 15000;
    rememberRest();
    updateTimerUI();
  });
  document.getElementById('timerMinus15').addEventListener('click', () => {
    timerState.secondsLeft = Math.max(0, timerState.secondsLeft - 15);
    if (timerState.running && timerState.endTime) {
      timerState.endTime = Date.now() + timerState.secondsLeft * 1000;
      if (timerState.secondsLeft <= 0) stopTimer();
      rememberRest();
    }
    updateTimerUI();
  });
  document.getElementById('timerResetBtn').addEventListener('click', () => {
    stopTimer();
    timerState.secondsLeft = timerState.defaultSeconds;
    updateTimerUI();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInterval(sessionTimerInterval);
      sessionTimerInterval = null;
      return;
    }
    if (!sessionTimerInterval) sessionTimerInterval = setInterval(updateSessionTimerUI, 1000);
    syncTimerTick();
    updateSessionTimerUI();
    const draft = state.activeTab === 'workout' ? (state.editingWorkoutId ? state.editDraft : state.drafts[state.activeDay]) : null;
    if (draft) document.getElementById('workoutDate').value = draft.date;
  });

  for (const id of ['restTimerEnabled','profileAutoRest','autoStartTimerCheckbox']) {
    document.getElementById(id).addEventListener('change', e => {
      const key = id === 'restTimerEnabled' ? id : 'autoStartTimer';
      const next = {...state.settings, [key]:e.target.checked};
      if (writeKey(STORAGE_KEYS.SETTINGS, next)) state.settings = next;
      syncRestTimerSetting();
    });
  }

  timerState.defaultSeconds = state.settings.defaultRestSeconds || 90;
  timerState.secondsLeft = timerState.defaultSeconds;
  updateTimerUI();
  restoreRest();
  ['pointerdown', 'touchend', 'keydown'].forEach(type =>
    document.addEventListener(type, unlockAudio, { passive: true }));
}
