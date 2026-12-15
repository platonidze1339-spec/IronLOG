import { HistoryDB } from './history-db.js';
import { renderActiveTab } from './navigation.js';
import { applySeason } from './screens/faq.js';
import { resetCalendar } from './screens/history.js';
import { renderStrength } from './screens/labs.js';
import { updateProfileUI } from './screens/profile.js';
import { editingDays } from './screens/program.js';
import { focusedDay, renderWorkoutScreen } from './screens/workout.js';
import { STORAGE_KEYS, state, timerState } from './state.js';
import {
  completeProgram,
  getDayById,
  initialProfile,
  initialSettings,
  inputDelay,
  normalizeWeightLog,
  programBusy
} from './storage.js';
import {
  blockedKeys,
  isObject,
  programVersion,
  readKey,
  sanitizeProgram,
  setProgramVersion,
  storageWarning
} from './local-store.js';
import { updateTimerUI } from './timers.js';

// Передаём только сигналы после фиксации данных. Содержимое дневника остаётся в хранилищах.
const TabSync=(()=>{
  let channel, timer, running=false;
  const pending=new Set();
  const pulse='ironlog_sync_signal';
  function publish(kind){
    try {
      if(channel) channel.postMessage(kind);
      else {
        localStorage.setItem(pulse,kind+'-'+Date.now()+'-'+Math.random());
        localStorage.removeItem(pulse);
      }
    } catch { /* Вкладка также сверяет данные при возвращении из фона. */ }
  }
  function request(kind){
    pending.add(kind);
    clearTimeout(timer);
    timer=setTimeout(refresh,100);
  }
  function resume(){
    if(!pending.size||running||document.hidden) return;
    clearTimeout(timer);
    timer=setTimeout(refresh,100);
  }
  function busy(){
    const field=document.activeElement;
    return document.hidden || programBusy || state.editingWorkoutId!=null ||
      focusedDay!==null || inputDelay!==null || document.querySelector('dialog[open]') ||
      !document.getElementById('profileDrawer').inert ||
      field?.matches('input,textarea,select,[contenteditable=true]') ||
      (state.activeTab==='program' && editingDays.size>0);
  }
  async function refresh(){
    if(!pending.size||running||document.hidden) return;
    if(busy()) return;
    const batch=new Set(pending);
    pending.clear();
    running=true;
    try {
      const keys=STORAGE_KEYS;
      const imported=batch.has('import');
      const all=imported||batch.has('all');
      const preview=state.drafts[state.activeDay];
      const history=state.history;
      const program=localStorage.getItem(keys.PROGRAM);
      const changed=program!==programVersion;
      if(all||changed||batch.has('history')||batch.has('draft')){
        const applied=await HistoryDB.syncView(()=>!busy() && localStorage.getItem(keys.PROGRAM)===program);
        if(!applied){request(imported?'import':'all');return;}
      }
      if(busy()||localStorage.getItem(keys.PROGRAM)!==program){request(imported?'import':'all');return;}
      if(changed){
        const raw=JSON.parse(program??'[]');
        if(!Array.isArray(raw)) throw Error('Invalid program');
        const next=sanitizeProgram(raw);
        completeProgram(next,state.history);
        state.program=next;
        setProgramVersion(program);
        editingDays.clear();
        if(!getDayById(state.activeDay)) state.activeDay=state.program[0]?.day??null;
      }
      const settings=all||batch.has(keys.SETTINGS);
      const profile=all||batch.has(keys.PROFILE)||batch.has(keys.WEIGHT_LOG);
      if(settings){
        state.settings={...initialSettings,...readKey(keys.SETTINGS,{},isObject)};
        applySeason();
        document.getElementById('autoStartTimerCheckbox').checked=!!state.settings.autoStartTimer;
        const idle=!timerState.running && timerState.secondsLeft===timerState.defaultSeconds;
        timerState.defaultSeconds=state.settings.defaultRestSeconds||90;
        if(idle) timerState.secondsLeft=timerState.defaultSeconds;
        updateTimerUI();
      }
      if(profile){
        state.profile={...initialProfile,...readKey(keys.PROFILE,{},isObject)};
        state.weightLog=readKey(keys.WEIGHT_LOG,[],Array.isArray);
        normalizeWeightLog();
      }
      if(imported){
        resetCalendar();
        state.selectedHeatmapDate=null;
        state.volumeWeekOffset=0;
        state.historyFilter='all';
        if(!blockedKeys.size && !inputDelay && !HistoryDB.hasLocalChanges())
          document.getElementById('storageWarning').hidden=true;
      }
      if(profile||history!==state.history) updateProfileUI();
      if(state.activeTab==='workout'){
        if(changed||settings||profile||history!==state.history||preview!==state.drafts[state.activeDay]) renderWorkoutScreen(true);
      }else if(changed||settings||profile||history!==state.history){
        if(state.activeTab==='strength') renderStrength(true);
        else renderActiveTab();
      }
    } catch(error){
      console.warn('IronLog sync',error);
      storageWarning('Не удалось обновить данные другой вкладки. Сохрани копию перед перезагрузкой.');
    } finally {
      running=false;
      resume();
    }
  }
  function init(){
    for(const event of ['focusout','close','click']) document.addEventListener(event,resume,true);
    try{
      channel=new BroadcastChannel('ironlog-sync');
      channel.onmessage=e=>{if(['history','draft','all','import'].includes(e.data)) request(e.data);};
    }catch{channel=null;}
    window.addEventListener('storage',e=>{
      if(e.key===pulse){
        if(e.newValue) request(e.newValue.split('-')[0]);
      }else if(e.key===null) request('all');
      else if([STORAGE_KEYS.SETTINGS,STORAGE_KEYS.PROGRAM,STORAGE_KEYS.WEIGHT_LOG,STORAGE_KEYS.PROFILE].includes(e.key)) request(e.key);
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) request('all');});
    window.addEventListener('pageshow',e=>{if(e.persisted) request('all');});
  }
  return {init,publish,resume};
})();

export { TabSync };
