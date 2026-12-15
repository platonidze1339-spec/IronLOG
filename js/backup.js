import { HistoryData, exerciseCatalog, historyStats } from './history-data.js';
import { HistoryDB } from './history-db.js';
import { renderActiveTab } from './navigation.js';
import { applySeason } from './screens/faq.js';
import { resetCalendar } from './screens/history.js';
import { updateProfileUI } from './screens/profile.js';
import { editingDays } from './screens/program.js';
import { resetWorkoutFocus } from './screens/workout.js';
import { STORAGE_KEYS, state, timerState } from './state.js';
import { clearEditState, completeProgram, flushDraftInput, initialProfile, loadState } from './storage.js';
import {
  blockedKeys,
  isObject,
  sanitizeHistory,
  sanitizeProgram,
  validBodyWeight,
  validDateISO
} from './local-store.js';
import { stopTimer, updateTimerUI } from './timers.js';
import {
  getExerciseMuscle,
  getTodayISO,
  hasSetData,
  isCountedSet,
  newId,
  showConfirmModal,
  showToast,
  usesChecks
} from './utils.js';
import { withHistoryLock } from './write-queue.js';

// Формат JSON v2 и совместимость со старыми файлами.
function backupSnapshot() {
  return {
    version: 2, exportedAt: new Date().toISOString(),
    program: state.program, history: state.history, profile: state.profile,
    weightLog: state.weightLog, settings: state.settings, drafts: state.drafts,
    activeDay: state.activeDay,
    edit: state.editingWorkoutId
      ? { workoutId: state.editingWorkoutId, draft: state.editDraft, prevDay: state.editPrevDay }
      : null
  };
}

function prepareBackup(data) {
  if(data?.partial) throw Error('Partial rescue export');
  const validList = list => Array.isArray(list) && list.every(isObject);
  const validDraft = d => isObject(d) && validList(d.exercises) &&
    d.exercises.every(ex => validList(ex.sets));
  if (!isObject(data) || !validList(data.program) || !validList(data.history) ||
      !data.program.every(d => validList(d.exercises)) || !data.history.every(validDraft) ||
      (data.version !== undefined && data.version !== 2)) throw new Error('Invalid backup');
  const full = data.version === 2;
  if(data.history.some(w=>w.date!=null&&!validDateISO(w.date))) throw Error('Invalid date');
  const history = sanitizeHistory(data.history);
  const ids=new Set();
  for(const w of history){
    if(ids.has(w.id)){
      if(data.edit?.workoutId===w.id) throw Error('Ambiguous edit');
      w.id=newId('w');
    }
    ids.add(w.id);
  }
  const program=sanitizeProgram(data.program);
  const days=new Set();
  for(const d of program){
    if(d.day==null){
      let candidate=program.indexOf(d)+1;
      while(program.some(other=>String(other.day)===String(candidate))) candidate++;
      d.day=candidate;
    }
    const key=String(d.day);
    if(days.has(key)||Object.hasOwn(Object.prototype,key)) throw Error('Duplicate day');
    days.add(key);
  }
  if(Array.isArray(data.weightLog)&&data.weightLog.some(w=>!validDateISO(w?.date)||!validBodyWeight(w.weight))) throw Error('Invalid weight log');
  completeProgram(program,history);
  const profile=isObject(data.profile)?{...data.profile}:undefined;
  let notice='';
  if(profile && profile.weight!=null && profile.weight!=='' && !validBodyWeight(profile.weight)){
    const cleaned=String(profile.weight).trim().replace(/\s*(кг|kg)$/i,'').trim();
    profile.weight=validBodyWeight(cleaned)?cleaned.replace(',','.'):'';
    notice=profile.weight?' Единица измерения веса в профиле будет убрана.':' Некорректный вес профиля будет пропущен.';
  }
  const edit = full ? data.edit : null;
  if (full && (!isObject(data.profile) || !validList(data.weightLog) ||
      !isObject(data.settings) || !isObject(data.drafts) ||
      !Object.values(data.drafts).every(validDraft) ||
      (edit !== null && (!isObject(edit) || !validDraft(edit.draft) ||
        !history.some(w => w.id === edit.workoutId))))) throw new Error('Incomplete backup');
  return {
    full, history, program,
    profile, notice, weightLog: data.weightLog, settings: data.settings,
    drafts: full ? data.drafts : {}, edit, activeDay: data.activeDay
  };
}

function backupValues(data){
  const keys = STORAGE_KEYS;
  return {
    [keys.PROGRAM]: data.program,
    [keys.PROFILE]: isObject(data.profile) ? { ...initialProfile, ...data.profile } : state.profile,
    [keys.WEIGHT_LOG]: Array.isArray(data.weightLog) ? data.weightLog : state.weightLog,
    [keys.SETTINGS]: data.full ? data.settings : state.settings,
    [keys.DRAFT]: data.drafts, [keys.EDIT]: data.edit
  };
}

async function restoreBackup(data) {
  if(HistoryDB.remoteEditId() && !state.editingWorkoutId){
    showToast('Заверши правку тренировки в другой вкладке перед импортом','info');
    return false;
  }
  if(!await flushDraftInput()) return false;
  if(!await HistoryDB.save(data.history,backupValues(data),{backup:backupSnapshot()})) return false;
  if(!blockedKeys.size) document.getElementById('storageWarning').hidden=true;
  resetCalendar();
  state.selectedHeatmapDate=null;
  state.historyFilter="all";
  state.volumeWeekOffset=0;
  resetWorkoutFocus();
  editingDays.clear();
  clearEditState();
  state.activeDay = data.activeDay ?? null;
  loadState();
  return true;
}



function initBackupEvents() {
  document.getElementById('conflictExport').onclick=()=>document.getElementById('exportDataBtn').click();
  document.getElementById('conflictRefresh').onclick=()=>location.reload();
  function makeBackup(){
    return new Blob([JSON.stringify(backupSnapshot(),null,2)],{type:'application/json'});
  }
  const filename=()=>'ironlog-backup-'+getTodayISO()+'.json';
  function download(blob,name=filename()){
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download=name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
    showToast(name.endsWith('.csv')?'Скачивание CSV запрошено':'Скачивание JSON запрошено');
  }
  initCsvExport(download);
  document.getElementById('exportDataBtn').onclick=()=>download(makeBackup());
  const shareButtons=document.querySelectorAll('.share-backup');
  const payload=blob=>({files:[new File([blob],filename(),{type:blob.type})]});
  let supported=false,sharing=false;
  try{
    supported=typeof navigator.share==='function' && typeof navigator.canShare==='function' &&
      !!window.File && navigator.canShare(payload(new Blob(['{}'],{type:'application/json'})));
  }catch{ /* Скачивание JSON остаётся доступным. */ }
  for(const button of shareButtons){
    button.hidden=!supported;
    button.onclick=async()=>{
      if(sharing) return;
      const blob=makeBackup();
      sharing=true;
      shareButtons.forEach(btn=>btn.disabled=true);
      try{
        const data=payload(blob);
        if(!navigator.canShare(data)) return download(blob);
        await navigator.share(data);
      }catch(error){
        if(!['AbortError','InvalidStateError'].includes(error.name)) download(blob);
      }finally{
        sharing=false;
        shareButtons.forEach(btn=>btn.disabled=false);
      }
    };
  }

  document.getElementById('importDataInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = prepareBackup(JSON.parse(ev.target.result));
        const warning = data.full
          ? 'Черновики и настройки будут заменены данными из файла.'
          : 'Старая копия без черновиков. Незавершённые тренировки и правки будут сброшены. Настройки сохранятся.';
        showConfirmModal(
          'Заменить все данные?',
          `В файле тренировок: ${data.history.length}, дней: ${data.program.length}. ${warning}${data.notice} Перед заменой сохраним локальную копию.`,
          async () => {
            if (!await withHistoryLock(()=>restoreBackup(data))) return;
            applySeason();
            stopTimer();
            timerState.defaultSeconds = state.settings.defaultRestSeconds || 90;
            timerState.secondsLeft = timerState.defaultSeconds;
            document.getElementById('autoStartTimerCheckbox').checked = state.settings.autoStartTimer;
            updateTimerUI();
            updateProfileUI();
            renderActiveTab();
            showToast('Данные успешно импортированы!');
          }
        );
      } catch (_) {
        showToast(_?.message==='Duplicate day'?'Повторяются номера дней. Проверь программу в файле.':'Проверь формат, даты и значения в копии', 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });
}

// Аварийный экспорт не зависит от рабочего состояния IndexedDB.
function rescueLocalData(){
  const raw={};
  for(const key of Object.keys(localStorage)){
    if(key.startsWith('ironlog_')&&key!=='ironlog_sync_signal') raw[key]=localStorage.getItem(key);
  }
  const read=(key,fallback)=>{
    try{return JSON.parse(raw[key]??'null')??fallback;}catch{return fallback;}
  };
  const k=STORAGE_KEYS;
  const payload={partial:true,exportedAt:new Date().toISOString(),raw,
    program:read(k.PROGRAM,[]),history:read(k.HISTORY,[]),profile:read(k.PROFILE,{}),
    weightLog:read(k.WEIGHT_LOG,[]),settings:read(k.SETTINGS,{}),
    drafts:read(k.DRAFT,{}),edit:read(k.EDIT,null)};
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  link.href=url;
  link.download='ironlog-partial-'+getTodayISO()+'.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}

function showRecoveryScreen(){
  const panel=document.createElement('section');
  panel.id='rescue';
  panel.innerHTML=`<h1>Не удалось открыть историю IronLog</h1>
    <p>Закрой другие вкладки IronLog, проверь свободное место и доступ к хранилищу. Не очищай данные сайта.</p>
    <button id="rescueRetry">Повторить подключение</button>
    <p>Аварийный JSON содержит доступные данные localStorage. История и черновики из IndexedDB в него не входят. Это неполная копия.</p>
    <button id="rescueExport">Скачать уцелевшие данные</button>
    <button id="rescueImport">Восстановить из полной копии JSON</button>
    <input id="rescueFile" type="file" accept=".json,application/json" hidden>
    <button id="rescueRepair">Восстановить запуск без файла</button>
    <p role="status"></p>`;
  for(const child of document.body.children) if(child.id!=='toast' && child.id!=='historyConflict') child.hidden=true;
  document.body.append(panel);
  const el=id=>panel.querySelector('#rescue'+id);
  const status=panel.querySelector('[role=status]');
  document.getElementById('conflictRefresh').onclick=el('Retry').onclick=()=>location.reload();
  document.getElementById('conflictExport').onclick=()=>el('Export').click();
  el('Export').onclick=()=>{
    try{rescueLocalData();}catch{status.textContent='Браузер заблокировал чтение localStorage или скачивание.';}
  };
  el('Import').onclick=()=>el('File').click();
  el('File').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file) return;
    try {
      const data=prepareBackup(JSON.parse(await file.text()));
      if(!data.full) throw Error();
      await recover(data);
    } catch { status.textContent='Нужна корректная полная копия IronLog JSON версии 2.'; }
  };
  el('Repair').onclick=()=>recover(null);
  async function recover(data){
    const warning=data
      ? 'Заменить программу, историю, настройки и черновики данными из файла? Тренировок в файле — '+data.history.length+'.'+data.notice
      : 'Если история отсутствует, будет создана пустая база. Повреждённые черновики будут отложены отдельно. Существующая история не удаляется. Продолжить?';
    if(!confirm('Сначала скачай доступные данные. '+warning)) return;
    panel.inert=true;
    try {
      if(data){
        if(!await withHistoryLock(()=>HistoryDB.recoverBackup(data.history,backupValues(data)))) throw Error();
      }else await HistoryDB.init(true);
      location.reload();
    } catch {
      panel.inert=false;
      status.textContent='Не удалось завершить восстановление. Проверь доступ к IndexedDB, освободи место и повтори попытку.';
    }
  }
}

function initCsvExport(download){
  const el=id=>document.getElementById('csv'+id);
  const dialog=el('Dialog'), form=el('Form'), move=el('Move');
  let catalog;
  function collect(write){
    const from=el('From').value,to=el('To').value;
    const weight=el('Source').value==='weight',warm=el('Warm').checked;
    el('Options').hidden=weight;
    let count=0,sessions=0;
    const within=d=>(!from||d>=from)&&(!to||d<=to);
    const decimal=v=>el('Format').value===';'?String(v??'').replace('.',','):String(v??'').replace(',','.');
    if(weight){
      write?.(['date','weight']);
      for(const row of [...state.weightLog].sort((a,b)=>a.date.localeCompare(b.date))) if(within(row.date)){
        count++;
        write?.([row.date,decimal(row.weight)]);
      }
    }else{
      write?.(['date','day','exercise','muscle','set','weight','reps','rir','is_warmup','workout_id']);
      for(const w of HistoryData.index(state.history).oldest){
        if(!within(w.date)) continue;
        const before=count,checked=usesChecks(w.exercises);
        for(const ex of w.exercises){
          const key=catalog.key(ex);
          if(move.value && key!==move.value) continue;
          let number=0;
          ex.sets.forEach(s=>{
            if(s.isWarmup ? !warm||!hasSetData(s) : !isCountedSet(s,checked)) return;
            count++;
            number++;
            write?.([w.date,w.dayTitle||w.day,catalog.names.get(key),getExerciseMuscle(ex),number,decimal(s.weight),s.reps,decimal(s.rir),Number(!!s.isWarmup),w.id]);
          });
        }
        if(count>before) sessions++;
      }
    }
    const invalid=from&&to&&from>to;
    el('Count').textContent=invalid?'Дата начала позже даты окончания':!count?'Нет записей за выбранный период':weight?'Взвешиваний — '+count:'Тренировок — '+sessions+' · подходов — '+count;
    el('Save').disabled=!!invalid||!count;
    return !el('Save').disabled;
  }
  for(const btn of document.querySelectorAll('.export-csv')) btn.onclick=()=>{
    form.reset();
    catalog=historyStats(exerciseCatalog);
    const names=catalog.names;
    move.replaceChildren(new Option('Все упражнения',''));
    for(const [key,name] of [...names].sort((a,b)=>a[1].localeCompare(b[1],'ru'))) move.add(new Option(name,key));
    collect();
    if(!dialog.open) dialog.showModal();
  };
  form.oninput=()=>collect();
  el('Close').onclick=()=>dialog.close();
  form.onsubmit=e=>{
    e.preventDefault();
    const sep=el('Format').value,lines=[];
    const quote=value=>{
      let s=String(value??'');
      if(/^\s*[=+@-]/.test(s)) s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    };
    if(!collect(row=>lines.push(row.map(quote).join(sep))))return;
    const blob=new Blob(['\uFEFF',lines.join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8'});
    download(blob,'ironlog-'+el('Source').value+'-'+getTodayISO()+'.csv');
    dialog.close();
  };
}

export { backupSnapshot, initBackupEvents, prepareBackup, showRecoveryScreen };
