// Только для Playwright. Исходные модули в архиве не публикуют переменные в window.
// Явно перечисленные тестовые точки добавляются при перехвате локального HTTP-ответа.
const path=require('node:path');
const fs=require('node:fs');
const probes={
  "js/release.js": "IRONLOG_RELEASE",
  "js/templates.js": "PROGRAM_TEMPLATES",
  "js/state.js": "STORAGE_KEYS state timerState",
  "js/utils.js": "formatISODate getTodayISO getWeekMonday formatWeekRangeShort calcExerciseStats workoutTotals findExerciseIdByName showConfirmModal",
  "js/write-queue.js": "withHistoryLock",
  "js/history-db.js": "HistoryDB",
  "js/history-data.js": "getLastExerciseHistory historyStats exerciseCatalog",
  "js/local-store.js": "validBodyWeight historyConflict blockedKeys",
  "js/storage.js": "commitHistory appendWorkout saveProgram programBusy changeProgram saveSettings saveDrafts stopEditing getActiveDraft syncDraftWithProgram",
  "js/backup.js": "backupSnapshot prepareBackup backupValues restoreBackup",
  "js/screens/templates-catalog.js": "applyProgramTemplate",
  "js/screens/profile.js": "computeWeightSeriesWithAvg7 refreshWeightDate openProfileDrawer closeProfileDrawer renderStorageInfo",
  "js/screens/builder.js": "moveKey",
  "js/screens/modals.js": "swapExerciseIdx openDayModal closeDayModal openExerciseModal closeExerciseModal openSwapModal closeSwapModal",
  "js/timers.js": "updateSessionTimerUI audioCtx playBeepSound stopTimer",
  "js/navigation.js": "switchTab",
  "js/standards.js": "benchmarks",
  "js/screens/labs.js": "strengthRecords renderStrength awardData renderAwards",
  "js/screens/workout.js": "focusedDay enterSession leaveSession renderWorkoutScreen updateWorkoutSummary addSet removeSet toggleWarmup toggleSetDone chooseSets saveCurrentWorkout",
  "js/screens/history.js": "renderHistoryScreen calendarDate renderCalendar",
  "js/screens/progress.js": "progressChartInstance renderProgressScreen updateProgressChartAndPRs",
  "js/screens/volume.js": "volumeChartInstance renderVolumeScreen",
  "js/screens/program.js": "renderProgramScreen",
  "js/screens/faq.js": "applySeason"
};
const writable=new Set(['audioCtx','calendarDate','calcExerciseStats']);
module.exports=function serve(route,root,file){
  const filename=path.join(root,file);
  if(!probes[file] || !fs.existsSync(path.join(root,'js/package.json'))) return route.fulfill({path:filename});
  const source=fs.readFileSync(filename,'utf8');
  const hooks=probes[file].split(' ').map(name=>{
    const setter=writable.has(name)?',set:value=>{'+name+'=value}':'';
    return 'Object.defineProperty(window,"'+name+'",{configurable:true,get:()=>'+name+setter+'});';
  });
  return route.fulfill({contentType:'text/javascript',body:[source,...hooks].join('\n')});
};
