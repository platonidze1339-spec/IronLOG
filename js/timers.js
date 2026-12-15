import { state, timerState } from './state.js';
import { getOrCreateDraft, saveDrafts, saveSettings } from './storage.js';
import { formatDurationClock, showToast } from './utils.js';

let sessionTimerInterval = null;

// =========================================================================
// ТАЙМЕР ДЛИТЕЛЬНОСТИ ТРЕНИРОВКИ (СЕССИИ)
// =========================================================================

function updateSessionTimerUI() {
  const el = document.getElementById('statDuration');
  const dot = document.getElementById('sessionTimerDot');
  const resetBtn = document.getElementById('sessionTimerReset');
  const focusClock = document.getElementById('focusClock');
  if (focusClock) focusClock.textContent = '';
  if (!el) return;

  if (state.editingWorkoutId) {
    const w = state.history.find(item => item.id === state.editingWorkoutId);
    el.textContent = w && w.durationSec ? formatDurationClock(w.durationSec) : '—';
    el.className = 'font-extrabold text-zinc-300 tabular-nums';
    dot.classList.add('hidden');
    resetBtn.classList.add('hidden');
    return;
  }

  const draft = state.activeDay==null ? null : state.drafts[String(state.activeDay)];
  if (!draft) {
    el.textContent = '00:00';
    dot.classList.add('hidden');
    resetBtn.classList.add('hidden');
    return;
  }

  if (draft.startedAt) {
    const elapsed = Math.floor((Date.now() - draft.startedAt) / 1000);
    el.textContent = formatDurationClock(elapsed);
    if (focusClock) focusClock.textContent = el.textContent;
    const preview = document.getElementById('previewClock');
    if (preview) preview.textContent = el.textContent;
    el.className = 'font-extrabold text-highlight tabular-nums';
    dot.classList.remove('hidden');
    resetBtn.classList.remove('hidden');
  } else {
    el.textContent = '00:00';
    el.className = 'font-extrabold text-zinc-400 group-hover:text-white tabular-nums transition';
    dot.classList.add('hidden');
    resetBtn.classList.add('hidden');
  }
}

// =========================================================================
// ТАЙМЕР ОТДЫХА
// =========================================================================

let audioCtx = null;
let restGeneration=0;
const beepWindowMs=2000;

// iOS разрешает звук только если контекст создан или разбужен по касанию
async function unlockAudio() {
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
  const expired=()=>generation!==restGeneration || timerState.running || Date.now()-deadline>beepWindowMs;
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

function updateTimerUI() {
  const formatted = formatTimer(timerState.secondsLeft);
  document.getElementById('timerDisplay').textContent = formatted;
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
  } else {
    timerState.secondsLeft = remaining;
  }
  updateTimerUI();
}

function startTimer(seconds = null) {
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

  sessionTimerInterval = setInterval(updateSessionTimerUI, 1000);

  // Таймер отдыха
  const timerWidget = document.getElementById('timerWidget');
  document.getElementById('headerTimerBtn').addEventListener('click', () => timerWidget.classList.toggle('hidden'));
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
    if (!document.hidden) {
      syncTimerTick();
      updateSessionTimerUI();
      const draft = state.activeTab === 'workout' ? (state.editingWorkoutId ? state.editDraft : state.drafts[state.activeDay]) : null;
      if (draft) document.getElementById('workoutDate').value = draft.date;
    }
  });

  const autoTimerCb = document.getElementById('autoStartTimerCheckbox');
  autoTimerCb.checked = state.settings.autoStartTimer;
  autoTimerCb.addEventListener('change', (e) => {
    state.settings.autoStartTimer = e.target.checked;
    saveSettings();
  });

  timerState.defaultSeconds = state.settings.defaultRestSeconds || 90;
  timerState.secondsLeft = timerState.defaultSeconds;
  updateTimerUI();
  restoreRest();
  ['pointerdown', 'touchend', 'keydown'].forEach(type =>
    document.addEventListener(type, unlockAudio, { passive: true }));
}

export { initTimerEvents, startTimer, stopTimer, updateSessionTimerUI, updateTimerUI };
