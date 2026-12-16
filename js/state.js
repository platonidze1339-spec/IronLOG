const STORAGE_KEYS = {
  // При переходе на неделю старый выбор v1 не активируется. История остаётся в общей базе.
  PROGRAM: 'ironlog_program_v20',
  HISTORY: 'ironlog_history_v1',
  DRAFT: 'ironlog_draft_v1',
  SETTINGS: 'ironlog_settings_v1',
  PROFILE: 'ironlog_profile_v1',
  WEIGHT_LOG: 'ironlog_weight_log_v1',
  EDIT: 'ironlog_edit_v1'
};

let state = {
  activeTab: 'workout',
  emptySetupTab: 'templates',
  profileTab: 'info',
  program: [],
  history: [],
  drafts: {},
  profile: { name: '', height: '', weight: '', age: '' },
  weightLog: [],
  activeDay: null,
  editingWorkoutId: null,
  editDraft: null,
  editPrevDay: null,
  historyFilter: 'all',
  progressMetric: 'maxWeight',
  volumeWeekOffset: 0,
  volumeMuscle: 'all',
  settings: {
    weekSuggest: false, weekProgress: false, weekMove: false,
    ratingEnabled: true,
    restTimerEnabled: false,
    autoStartTimer: false,
    defaultRestSeconds: 90
  }
};

let dayModalContext = { mode: 'add', dayId: null };
let exerciseModalDayId = null;
let swapExerciseIdx = null;

let timerState = {
  secondsLeft: 90,
  defaultSeconds: 90,
  running: false,
  endTime: null,
  intervalId: null
};

let sessionTimerInterval = null;
let progressChartInstance = null;
let volumeChartInstance = null;
let weightChartInstance = null;
let toastTimeout = null;
