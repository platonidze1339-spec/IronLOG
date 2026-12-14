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

  const draft = getOrCreateDraft(state.activeDay);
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
    el.className = 'font-extrabold text-[#b8ff3b] tabular-nums';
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

// iOS разрешает звук только если контекст создан или разбужен по касанию
function unlockAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
  } catch (_) {}
}

function playBeepSound() {
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    unlockAudio();
    if (!audioCtx) return;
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
    timerState.secondsLeft = 0;
    stopTimer();
    playBeepSound();
    showToast('Время отдыха вышло! Пора к подходу 💪', 'info');
  } else {
    timerState.secondsLeft = remaining;
  }
  updateTimerUI();
}

function startTimer(seconds = null) {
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
}

function stopTimer() {
  clearInterval(timerState.intervalId);
  timerState.running = false;
  timerState.endTime = null;
  updateTimerUI();
}
