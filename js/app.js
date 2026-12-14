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
    const message=document.createElement('p');
    message.style.cssText='padding:32px;line-height:1.6';
    message.textContent='Не удалось открыть историю IronLog. Проверь доступ к IndexedDB и свободное место, закрой другие вкладки и обнови страницу. Не очищай данные сайта.';
    document.body.replaceChildren(message);
    return;
  }
  document.body.inert=false;
  initPWA();
  loadState();
  initHelp();
  initSideMenu();
  initTrainingOptions();
  initWinterBanner();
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
  setupRelease();
  window.ironlogReady=true;
  if (loadProblems.length) {
    showToast('Часть данных повреждена, копия сохранена', 'error');
  }
}

window.addEventListener('DOMContentLoaded', initApp);
