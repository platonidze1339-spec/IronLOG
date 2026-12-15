import { applySeason } from './screens/faq.js';
import { renderHistoryScreen } from './screens/history.js';
import { renderAwards, renderStrength, tabAvailable, visibleTabs } from './screens/labs.js';
import { openProfileDrawer } from './screens/profile.js';
import { renderProgramScreen } from './screens/program.js';
import { renderProgressScreen } from './screens/progress.js';
import { renderRecoveryScreen } from './screens/recovery.js';
import { renderVolumeScreen } from './screens/volume.js';
import { focusedDay, renderWorkoutScreen } from './screens/workout.js';
import { STORAGE_KEYS, state } from './state.js';
import { flushDraftInput } from './storage.js';
import { writeKey } from './local-store.js';

// =========================================================================
// НАВИГАЦИЯ
// =========================================================================

function renderActiveTab() {
  if (state.activeTab==='strength') renderStrength();
  if (state.activeTab==='awards') renderAwards();
  if (state.activeTab === 'recovery') renderRecoveryScreen();
  if (state.activeTab === 'workout') renderWorkoutScreen();
  if (state.activeTab === 'history') renderHistoryScreen();
  if (state.activeTab === 'progress') renderProgressScreen();
  if (state.activeTab === 'volume') renderVolumeScreen();
  if (state.activeTab === 'program') renderProgramScreen();
}

let lastMainTab = 'workout';
let returnScroll = 0;

function switchTab(tabName) {
  if (!tabAvailable(tabName)) tabName='workout';
  const openingHelp = tabName === 'faq';
  const restore = state.activeTab === 'faq' && tabName === lastMainTab;
  if (openingHelp && state.activeTab !== 'faq') returnScroll = window.scrollY;
  if (!openingHelp) lastMainTab = tabName;
  if (state.activeTab !== tabName) window.scrollTo(0,0);
  if(state.activeTab==='workout' && tabName!=='workout') flushDraftInput();
  if(tabName!=='workout'){
    document.body.classList.remove('training-now');
    const undo=document.getElementById('undoSet');
    undo.hidden=true;
    undo.querySelector('button').onclick=null;
  }
  state.activeTab = tabName;
  document.querySelectorAll('.tab-section').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');

  const help = document.getElementById('faqShortcut');
  help.setAttribute('aria-current', openingHelp ? 'page' : 'false');
  help.setAttribute('aria-label', openingHelp ? 'Закрыть FAQ и вернуться' : 'Открыть FAQ');
  document.querySelectorAll('.glass-tabs').forEach(bar => {
    bar.classList.toggle('showing-help', openingHelp);
    visibleTabs(bar).forEach((btn, index) => {
      const active = btn.dataset.tab === tabName;
      btn.setAttribute('aria-current', active ? 'page' : 'false');
      if (active) {
        bar.style.setProperty('--tab-index', index);
        glassMotion.get(bar)?.(index);
      }
    });
  });
  renderActiveTab();
  if (restore) window.scrollTo(0, returnScroll);
}

// Во время жеста меняется только положение линзы. Переход — при отпускании.
function enableGlassDrag(bar) {
  let tabs = Array.from(bar.querySelectorAll('[data-tab]'));
  let gesture = null;
  let suppressClick = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

  function track(event) {
    const g = gesture;
    const dx = event.clientX - g.start;
    if (!g.dragging && Math.abs(dx) < 5) return;
    if (!g.dragging) {
      g.dragging = true;
      bar.classList.add('dragging');
    }
    const position = clamp(g.from + dx / g.step, 0, tabs.length - 1);
    g.index = Math.round(position);
    glassMotion.get(bar)?.(position,true);
    bar.style.setProperty('--drag-index', reduced.matches ? g.index : position);
    bar.style.setProperty('--shine', clamp(50 + (event.clientX - g.left) / g.width * 60 - 30, 20, 80) + '%');
    const speed = Math.abs(event.clientX - g.lastX) / Math.max(8, event.timeStamp - g.time);
    bar.style.setProperty('--stretch', reduced.matches ? 1 : 1.035 + Math.min(.13, speed * .065));
    g.lastX = event.clientX;
    g.time = event.timeStamp;
    tabs.forEach((tab,i) => tab.classList.toggle('preview', i === g.index));
  }

  function end(commit) {
    const g = gesture;
    if (!g) return;
    gesture = null;
    if (g.dragging) {
      suppressClick = true;
      bar.classList.remove('dragging');
      for (const prop of ['--drag-index','--shine','--stretch']) bar.style.removeProperty(prop);
      tabs.forEach(tab => tab.classList.remove('preview'));
      const next = tabs[g.index].dataset.tab;
      if (commit && next !== state.activeTab) switchTab(next);
      else glassMotion.get(bar)?.(Math.max(0,tabs.findIndex(t=>t.dataset.tab===state.activeTab)));
    }
    if (g.button.hasPointerCapture(g.id)) g.button.releasePointerCapture(g.id);
  }

  bar.addEventListener('pointerdown', event => {
    if (gesture || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const button = event.target.closest('[data-tab]');
    tabs = visibleTabs(bar);
    const index = tabs.indexOf(button);
    if (index < 0) return;
    const rect = bar.getBoundingClientRect();
    const step = rect.width / tabs.length;
    gesture = {
      id:event.pointerId, button, index, step, left:rect.left, width:rect.width,
      from:button.getAttribute('aria-current') === 'page' ? index : (event.clientX - rect.left) / step - .5,
      start:event.clientX, lastX:event.clientX, time:event.timeStamp, dragging:false
    };
    button.setPointerCapture(event.pointerId);
  });
  bar.addEventListener('pointermove', e => {
    if (gesture?.id === e.pointerId) track(e);
  });
  bar.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return;
    track(e);
    end(true);
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    bar.addEventListener(type, e => { if (gesture?.id === e.pointerId) end(false); });
  }
  window.addEventListener('blur', () => end(false));
  window.addEventListener('resize', () => end(false));
  bar.addEventListener('click', event => {
    // Не открываем исходную кнопку после перетаскивания. Клавиатурный клик остаётся доступен.
    if (suppressClick && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
    }
    suppressClick = false;
  }, true);
}

// Обе границы линзы следуют за целью с разной скоростью.
// Координаты измеряются в ширинах вкладки и не зависят от размера окна.
const glassMotion = new WeakMap();
function initGlassMotion(bar) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const left = { x:0, v:0 }, right = { x:0, v:0 };
  let target = 0, frame = 0, last = 0, dragging = false;

  function paint() {
    const center = (left.x + right.x) / 2;
    const spread = Math.max(-.075,Math.min(.33,right.x - left.x));
    const scale = .88 + spread;
    const tabs=visibleTabs(bar);
    const pos = Math.min(tabs.length - .5 - scale/2, Math.max((scale-1)/2, center));
    bar.style.setProperty('--fluid-x', pos.toFixed(4));
    bar.style.setProperty('--fluid-width', scale.toFixed(4));
    bar.style.setProperty('--fluid-height', (1-spread*.34).toFixed(4));
    const strength = Math.min(1, Math.abs(left.v+right.v)/15 + Math.abs(spread));
    const speed = Math.min(1,Math.max(-1,(left.v+right.v)/22));
    bar.style.setProperty('--ice-glint', (25+pos*12+speed*14).toFixed(2)+'%');
    bar.style.setProperty('--ice-light', strength.toFixed(3));
    tabs.forEach((tab,i) => {
      const distance = i-pos;
      const push = Math.sign(distance)*Math.max(0,1-Math.abs(Math.abs(distance)-.68)) * strength;
      tab.style.setProperty('--nudge', (push*2.7).toFixed(2)+'px');
    });
  }

  function snap() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    left.x = right.x = target;
    left.v = right.v = 0;
    paint();
  }

  function step(now) {
    frame = 0;
    if (reduced.matches) return snap();
    const dt = last ? Math.min((now-last)/1000,.033) : 1/60;
    last = now;
    const forward = target >= (left.x+right.x)/2;
    function advance(edge, leading) {
      const rate = dragging ? (leading ? 57 : 36) : (leading ? 26 : 20);
      const damping = dragging ? .92 : .74;
      const n = Math.max(1,Math.ceil(dt*240));
      for (let i=0;i<n;i++) {
        edge.v += ((target-edge.x)*rate*rate-2*damping*rate*edge.v)*dt/n;
        edge.x += edge.v*dt/n;
      }
    }
    advance(left,!forward);
    advance(right,forward);
    if ([left,right].every(e=>Math.abs(e.x-target)<.001 && Math.abs(e.v)<.02)) return snap();
    paint();
    frame = requestAnimationFrame(step);
  }

  glassMotion.set(bar,(index, held=false) => {
    target = index;
    dragging = held;
    if (reduced.matches || !bar.clientWidth) return snap();
    if (!frame) frame = requestAnimationFrame(step);
  });
}

function initCompactDock() {
  const dock = document.querySelector('.mobile-dock');
  const media = window.matchMedia('(max-width:767px)');
  const position = () => Math.max(0,Math.min(window.scrollY,
    document.documentElement.scrollHeight-window.innerHeight));
  let previous = position(), travel = 0;
  function reset() {
    previous = position();
    travel = 0;
    dock.classList.remove('compact');
  }
  function scroll() {
    const y = position();
    if (!media.matches || document.documentElement.classList.contains('winter') || y<32) return reset();
    const delta = y-previous;
    previous = y;
    if (delta*travel<0) travel=0;
    travel += delta;
    if (travel>22 && y>68) dock.classList.add('compact');
    if (travel< -9) dock.classList.remove('compact');
  }
  window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('resize',reset);
  document.getElementById('themePicker').addEventListener('change',reset);
  dock.addEventListener('focusin',e=>{ if(e.target.matches(':focus-visible')) reset(); });
}

function initSideMenu() {
  const menu = document.getElementById('sideMenu');
  const tabs = document.getElementById('menuTabs');
  const mobile = window.matchMedia('(max-width:767px)');
  const toggle = document.getElementById('sideToggle');
  toggle.onchange = () => {
    const next = {...state.settings, sideMenu:toggle.checked};
    if (writeKey(STORAGE_KEYS.SETTINGS,next)) state.settings = next;
    applySeason();
    if (state.activeTab==='history') renderHistoryScreen();
    if (state.activeTab==='workout' && (state.editingWorkoutId || focusedDay!==null)) renderWorkoutScreen();
  };
  document.querySelectorAll('.phone-tabs button[data-tab]').forEach(source => {
    const button = document.createElement('button');
    button.dataset.route = source.dataset.tab;
    button.append(source.querySelector('svg').cloneNode(true),
      source.dataset.tab === 'recovery' ? 'Восстановление' : source.dataset.tab === 'workout' ? 'Тренировка' : source.textContent.trim());
    button.hidden=!tabAvailable(source.dataset.tab);
    tabs.append(button);
  });
  document.getElementById('menuOpen').onclick = () => {
    if(menu.open) return;
    menu.querySelectorAll('[data-route]').forEach(btn =>
      btn.setAttribute('aria-current',btn.dataset.route === state.activeTab ? 'page' : 'false'));
    menu.showModal();
  };
  document.getElementById('menuClose').onclick = () => menu.close();
  menu.onclick = e => {
    if (e.target === menu && e.clientX >= menu.getBoundingClientRect().right) return menu.close();
    const item = e.target.closest('[data-route],[data-panel]');
    if (!item) return;
    menu.close();
    if (item.dataset.panel) openProfileDrawer(item.dataset.panel,document.getElementById('menuOpen'));
    else if (item.dataset.route !== state.activeTab) switchTab(item.dataset.route);
  };
  mobile.addEventListener('change',()=>{ if (!mobile.matches && menu.open) menu.close(); });
}


function initNavigationEvents() {
  // Навигация
  initCompactDock();
  document.querySelectorAll('.glass-tabs').forEach(bar => {
    initGlassMotion(bar);
    enableGlassDrag(bar);
  });
  document.getElementById('faqShortcut').onclick = () => {
    switchTab(state.activeTab === 'faq' ? lastMainTab : 'faq');
  };
  document.querySelectorAll('.nav-btn, .nav-btn-mobile').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

export { glassMotion, initNavigationEvents, initSideMenu, renderActiveTab, switchTab };
