import { initBackupEvents, showRecoveryScreen } from './backup.js';
import { HistoryDB } from './history-db.js';
import { initNavigationEvents, initSideMenu, switchTab } from './navigation.js';
import { initPWA, initUpdates } from './pwa.js';
import { initHelp, setupRelease } from './screens/faq.js';
import { initHistoryEvents } from './screens/history.js';
import { initModalEvents } from './screens/modals.js';
import { initProfileEvents, updateProfileUI } from './screens/profile.js';
import { initProgramEvents } from './screens/program.js';
import { initProgressEvents } from './screens/progress.js';
import { initTrainingOptions } from './screens/recovery.js';
import { initTemplateEvents } from './screens/templates-catalog.js';
import { initVolumeEvents } from './screens/volume.js';
import { initDayRefresh, initWorkoutEvents } from './screens/workout.js';
import { loadState } from './storage.js';
import { blockedKeys, loadProblems, storageWarning } from './local-store.js';
import { TabSync } from './sync.js';
import { storeEvents } from './store-events.js';
import { initTimerEvents } from './timers.js';

// =========================================================================
// ИНИЦИАЛИЗАЦИЯ И СОБЫТИЯ
// =========================================================================

async function initApp() {
  storeEvents.addEventListener('commit',e=>TabSync.publish(e.detail));
  storeEvents.addEventListener('input-idle',TabSync.resume);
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
  document.documentElement.dataset.ironlogReady='true';
  if (loadProblems.length) {
    storageWarning(blockedKeys.size?'Есть повреждённые данные. Для восстановления загрузи полную копию JSON.':'Часть данных повреждена. Исходные значения сохранены отдельно.');
  }
}

window.addEventListener('DOMContentLoaded', initApp);
