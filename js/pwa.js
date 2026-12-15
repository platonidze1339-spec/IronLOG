import { HistoryDB } from './history-db.js';
import { IRONLOG_RELEASE } from './release.js';
import { closeProfileDrawer } from './screens/profile.js';
import { editingDays } from './screens/program.js';
import { focusedDay } from './screens/workout.js';
import { state, timerState } from './state.js';
import { inputDelay, programBusy } from './storage.js';
import { showToast } from './utils.js';

// =========================================================================
// PWA: ИКОНКА iOS, SERVICE WORKER И ОФЛАЙН-СТАТУС
// =========================================================================

function generateAppleTouchIcon() {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, 180, 180);

    const grad = ctx.createRadialGradient(90, 90, 12, 90, 90, 84);
    grad.addColorStop(0, 'rgba(184, 255, 59, 0.28)');
    grad.addColorStop(1, 'rgba(184, 255, 59, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 180, 180);

    const x = 32, y = 32, w = 116, h = 116, r = 28;
    ctx.fillStyle = '#b8ff3b';
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0c0d10';
    ctx.beginPath();
    ctx.moveTo(98, 48);
    ctx.lineTo(62, 96);
    ctx.lineTo(88, 96);
    ctx.lineTo(82, 132);
    ctx.lineTo(118, 84);
    ctx.lineTo(92, 84);
    ctx.closePath();
    ctx.fill();

    const link = document.getElementById('appleTouchIcon');
    if (link) link.href = canvas.toDataURL('image/png');
  } catch (_) {}
}

function updateOnlineStatus() {
  const badge = document.getElementById('offlineBadge');
  if (badge) badge.classList.toggle('hidden', navigator.onLine);
}

function initPWA() {
  generateAppleTouchIcon();
  updateOnlineStatus();
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    initUpdates();
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
}

// Активацию запрашивает только вкладка, в которой нажали «Обновить».
async function initUpdates(recovery=false){
  const sw=navigator.serviceWorker;
  const bar=document.getElementById('updateBar'),text=document.getElementById('updateText');
  const check=document.getElementById('checkUpdate'),apply=document.getElementById('updateNow');
  let registration,waiting,controllerChanged=false,accepted=false,lastCheck=0;
  let previous=sw.controller,deadline,attempt=0;
  if(recovery){
    const panel=document.getElementById('rescue');
    panel.append(check);
    check.classList.remove('season-switch');
  }
  function cancelAttempt(){
    clearTimeout(deadline);
    attempt++;
    accepted=false;
    apply.disabled=false;
  }
  function unsafe(){
    if(recovery) return document.getElementById('rescue').inert || !!document.querySelector('dialog[open]');
    return !document.documentElement.dataset.ironlogReady || focusedDay!==null || state.editingWorkoutId!=null ||
      timerState.running || programBusy || editingDays.size>0 || inputDelay!==null ||
      document.querySelector('dialog[open]') || !document.getElementById('profileDrawer').inert ||
      !document.getElementById('storageWarning').hidden ||
      document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
  }
  function offer(worker){
    cancelAttempt();
    waiting=worker;
    text.textContent='Доступно обновление IronLog';
    apply.disabled=false;
    bar.hidden=false;
  }
  function finish(){
    clearTimeout(deadline);
    if(accepted&&!unsafe()) location.reload();
    else offer(null);
  }
  sw.addEventListener('controllerchange',()=>{
    const first=!previous;
    previous=sw.controller;
    if(first&&!accepted) return;
    controllerChanged=true;
    finish();
  });
  document.getElementById('updateLater').onclick=()=>{bar.hidden=true;cancelAttempt();};
  apply.onclick=async()=>{
    if(unsafe()){
      text.textContent='Заверши тренировку, таймер или редактирование перед обновлением.';
      return;
    }
    const token=++attempt;
    apply.disabled=true;
    await HistoryDB.idle();
    if(token!==attempt) return;
    if(unsafe()||bar.hidden){apply.disabled=false;return;}
    accepted=true;
    if(controllerChanged&&!registration?.waiting) return finish();
    const worker=registration?.waiting||waiting;
    if(!worker||worker.state==='redundant'){
      accepted=false;
      apply.disabled=false;
      text.textContent='Повтори проверку обновлений в настройках.';
      return;
    }
    worker.postMessage({type:'IRONLOG_ACTIVATE'});
    deadline=setTimeout(()=>{
      if(token!==attempt||!accepted)return;
      accepted=false;
      apply.disabled=false;
      text.textContent='Обновление задерживается. Повтори попытку.';
    },12000);
  };
  function watch(worker){
    if(!worker)return;
    const inspect=()=>{
      if(worker.state==='installed'&&sw.controller) offer(worker);
      if(worker.state==='redundant'&&waiting===worker) bar.hidden=true;
    };
    worker.addEventListener('statechange',inspect);
    inspect();
  }
  async function poll(manual=false){
    if(!manual&&Date.now()-lastCheck<900000)return;
    lastCheck=Date.now();
    try{
      if(!registration.waiting && !controllerChanged) await registration.update();
      if(registration.waiting||controllerChanged) offer(registration.waiting);
      else if(manual) showToast(registration.installing?'Загрузка обновления':'Установлена актуальная версия','info');
    }catch{if(manual)showToast('Не удалось проверить обновления','error');}
  }
  try{
    registration=await sw.register('./sw.js',{updateViaCache:'none'});
    lastCheck=Date.now();
    registration.addEventListener('updatefound',()=>watch(registration.installing));
    watch(registration.installing);
    if(registration.waiting&&sw.controller) offer(registration.waiting);
    check.hidden=false;
    check.onclick=()=>{if(!recovery)closeProfileDrawer();poll(true);};
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
    window.addEventListener('online',()=>poll());
    if(sw.controller){
      const channel=new MessageChannel();
      channel.port1.onmessage=e=>{
        if(e.data!==IRONLOG_RELEASE.build){controllerChanged=true;offer(registration.waiting);}
        channel.port1.close();
      };
      sw.controller.postMessage({type:'IRONLOG_BUILD'},[channel.port2]);
      setTimeout(()=>channel.port1.close(),5000);
    }
  }catch(error){console.warn('IronLog PWA',error);}
}

export { initPWA, initUpdates };
