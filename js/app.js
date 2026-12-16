// =========================================================================
// ИНИЦИАЛИЗАЦИЯ И СОБЫТИЯ
// =========================================================================

async function initApp() {
  document.body.inert=true;
  try {
    await HistoryDB.init();
  } catch(error) {
    console.error(error);
    document.body.inert=false;
    showRecoveryScreen();
    if('serviceWorker' in navigator) initUpdates(true);
    return;
  }
  document.body.inert=false;
  initPWA();
  loadState();
  restoreBuilder();
  initWeekPress();
  initHelp();
  initSideMenu();
  initTrainingOptions();
  initDayRefresh();
  updateProfileUI();

  initNavigationEvents();
  initTemplateEvents();
  initProfileEvents();
  initWorkoutEvents();
  initHistoryEvents();
  initProgressEvents();
  initVolumeEvents();
  initProgramEvents();
  initModalEvents();
  initBackupEvents();
  initTimerEvents();
  switchTab('workout');
  TabSync.init();
  setupRelease();
  window.ironlogReady=true;
  if (loadProblems.length) {
    storageWarning(blockedKeys.size?'Есть повреждённые данные. Для восстановления загрузи полную копию JSON.':'Часть данных повреждена. Исходные значения сохранены отдельно.');
  }
}

window.addEventListener('DOMContentLoaded', initApp);
