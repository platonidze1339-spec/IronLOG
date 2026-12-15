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

let progressPaneSlider;
let lastMainTab = 'workout';
let returnScroll = 0;

function mainRoute(name) {
  return name==='strength'?'progress':name;
}

function switchTab(tabName) {
  if (!tabAvailable(tabName)) tabName='workout';
  const openingHelp = tabName === 'faq';
  const secondary = openingHelp || tabName==='awards';
  const wasSecondary = ['faq','awards'].includes(state.activeTab);
  const restore = wasSecondary && tabName === lastMainTab;
  if (secondary && !wasSecondary) returnScroll = window.scrollY;
  if (!secondary) lastMainTab = tabName;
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

  const header=document.getElementById('progressHeader');
  const wasHidden=header.hidden;
  header.hidden=mainRoute(tabName)!=='progress';
  header.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===tabName)));
  if(!header.hidden) progressPaneSlider?.moveToActive(!wasHidden);
  const cup=document.getElementById('awardsShortcut');
  cup.setAttribute('aria-current',tabName==='awards'?'page':'false');
  cup.setAttribute('aria-label',tabName==='awards'?'Закрыть достижения и вернуться':'Достижения');
  const help = document.getElementById('faqShortcut');
  help.setAttribute('aria-current', openingHelp ? 'page' : 'false');
  help.setAttribute('aria-label', openingHelp ? 'Закрыть FAQ и вернуться' : 'Открыть FAQ');
  document.querySelectorAll('.glass-tabs').forEach(bar => {
    bar.classList.toggle('showing-help', secondary);
    visibleTabs(bar).forEach((btn, index) => {
      const active = btn.dataset.tab === mainRoute(tabName);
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
      else glassMotion.get(bar)?.(Math.max(0,tabs.findIndex(t=>t.dataset.tab===mainRoute(state.activeTab))));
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
      btn.setAttribute('aria-current',btn.dataset.route === mainRoute(state.activeTab) ? 'page' : 'false'));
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


// Общий ползунок фильтров истории и прогресса. Выбор фиксируется при отпускании.
function initSegmentSlider(bar, onSelect){
  const buttons = Array.from(bar.querySelectorAll('button'));
  bar.classList.add('has-slider');
  const abort = new AbortController();
  const { signal } = abort;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const bounds = btn => ({ l: btn.offsetLeft, r: btn.offsetLeft + btn.offsetWidth });
  const left = { x:0, v:0 }, right = { x:0, v:0 };
  let targetL = 0, targetR = 0, frame = 0, last = 0, dragging = false, gesture = null, suppressClick = false, sized = false;

  function syncScrollable(){
    bar.classList.toggle('is-scrollable', bar.scrollWidth > bar.clientWidth + 2);
  }
  function paint(){
    const w = Math.max(0, right.x - left.x);
    const baseW = Math.max(24, targetR - targetL);
    const extra = clamp((w - baseW) / baseW, -.08, .35);
    const sy = 1 - clamp(extra * .34, -.06, .28);
    bar.style.setProperty('--hf-x', left.x.toFixed(2) + 'px');
    bar.style.setProperty('--hf-w', w.toFixed(2) + 'px');
    bar.style.setProperty('--hf-sy', sy.toFixed(4));
    const thumbCenter = (left.x + right.x) / 2;
    const strength = Math.min(1, Math.abs(left.v + right.v) / 900 + Math.abs(extra));
    buttons.forEach(btn => {
      const distance = (btn.offsetLeft + btn.offsetWidth / 2 - thumbCenter) / baseW;
      const push = Math.sign(distance) * Math.max(0, 1 - Math.abs(Math.abs(distance) - .68)) * strength;
      btn.style.setProperty('--nudge', (push * 2.2).toFixed(2) + 'px');
    });
  }
  function snap(){
    cancelAnimationFrame(frame);
    frame = last = 0;
    const active = bar.querySelector('button[aria-pressed=true]') || buttons[0];
    const b = bounds(active);
    left.x = targetL = b.l;
    right.x = targetR = b.r;
    left.v = right.v = 0;
    sized = bar.clientWidth > 0 && active.offsetWidth > 0;
    paint();
    buttons.forEach(btn => btn.style.setProperty('--nudge', '0px'));
  }
  function step(now){
    frame = 0;
    if(reduced.matches || !bar.clientWidth) return snap();
    const dt = last ? Math.min((now - last) / 1000, .033) : 1 / 60;
    last = now;
    const forward = (targetL + targetR) >= (left.x + right.x);
    function advance(edge, dest, leading){
      const rate = dragging ? (leading ? 57 : 36) : (leading ? 26 : 20);
      const damping = dragging ? .92 : .74;
      const n = Math.max(1, Math.ceil(dt * 240));
      for(let i = 0; i < n; i++){
        edge.v += ((dest - edge.x) * rate * rate - 2 * damping * rate * edge.v) * dt / n;
        edge.x += edge.v * dt / n;
      }
    }
    advance(left, targetL, !forward);
    advance(right, targetR, forward);
    if(Math.abs(left.x - targetL) < .4 && Math.abs(right.x - targetR) < .4 && Math.abs(left.v) < 4 && Math.abs(right.v) < 4) return snap();
    paint();
    frame = requestAnimationFrame(step);
  }
  function moveToBounds(l, r, held = false){
    targetL = l; targetR = r; dragging = held;
    if(reduced.matches || !bar.clientWidth) return snap();
    if(!frame) frame = requestAnimationFrame(step);
  }
  function moveToActive(animate = true){
    const active = bar.querySelector('button[aria-pressed=true]') || buttons[0];
    const b = bounds(active);
    if(bar.scrollWidth > bar.clientWidth + 2){
      const leftPos = Math.max(0, active.offsetLeft - (bar.clientWidth - active.clientWidth) / 2);
      bar.scrollTo({ left: leftPos, behavior: animate && sized && !reduced.matches ? 'smooth' : 'auto' });
    }
    if(animate && sized) moveToBounds(b.l, b.r, false);
    else snap();
  }
  function track(event){
    const g = gesture;
    if(Math.abs(event.clientX - g.start) < 5 && !g.dragging) return;
    if(!g.dragging){
      g.dragging = true;
      bar.classList.add('dragging');
    }
    const px = event.clientX - bar.getBoundingClientRect().left + bar.scrollLeft;
    let bestIdx = 0, bestDist = Infinity;
    buttons.forEach((btn, i) => {
      const dist = Math.abs(btn.offsetLeft + btn.offsetWidth / 2 - px);
      if(dist < bestDist){ bestDist = dist; bestIdx = i; }
    });
    g.index = bestIdx;
    buttons.forEach((btn, i) => btn.classList.toggle('preview', i === bestIdx));
    const w = buttons[bestIdx].offsetWidth;
    const minL = buttons[0].offsetLeft;
    const maxR = buttons[buttons.length - 1].offsetLeft + buttons[buttons.length - 1].offsetWidth;
    const clampedL = clamp(px - w / 2, minL, Math.max(minL, maxR - w));
    moveToBounds(clampedL, clampedL + w, true);
  }
  function end(commit){
    const g = gesture;
    if(!g) return;
    gesture = null;
    if(g.dragging){
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
      bar.classList.remove('dragging');
      buttons.forEach(btn => btn.classList.remove('preview'));
      const next = buttons[g.index];
      if(commit && !next.disabled && next.getAttribute('aria-pressed') !== 'true') onSelect(next);
      else moveToActive(true);
    }
    if(g.button.hasPointerCapture(g.id)) g.button.releasePointerCapture(g.id);
  }
  bar.addEventListener('click', event => {
    const button = event.target.closest('button');
    if(!button || button.disabled || (event.detail && suppressClick)) return;
    if(button.getAttribute('aria-pressed') !== 'true') onSelect(button);
  }, { signal });
  bar.addEventListener('pointerdown', event => {
    if(gesture || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const button = event.target.closest('button');
    if(!button || buttons.some(b => b.disabled)) return;
    const scrollable = bar.scrollWidth > bar.clientWidth + 2;
    if(scrollable && button.getAttribute('aria-pressed') !== 'true') return;
    gesture = {
      id: event.pointerId, button, index: buttons.indexOf(button),
      start: event.clientX, dragging: false
    };
    button.setPointerCapture(event.pointerId);
  }, { signal });
  bar.addEventListener('pointermove', e => { if(gesture?.id === e.pointerId) track(e); }, { signal });
  bar.addEventListener('pointerup', e => {
    if(gesture?.id !== e.pointerId) return;
    track(e);
    end(true);
  }, { signal });
  for(const type of ['pointercancel', 'lostpointercapture']){
    bar.addEventListener(type, e => { if(gesture?.id === e.pointerId) end(false); }, { signal });
  }
  window.addEventListener('blur', () => end(false), { signal });
  window.addEventListener('resize', () => { end(false); syncScrollable(); snap(); }, { signal });
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => { syncScrollable(); if(!frame && !gesture && bar.clientWidth) snap(); })
    : null;
  ro?.observe(bar);
  syncScrollable();
  snap();
  return {
    moveToActive, snap,
    destroy(){ abort.abort(); ro?.disconnect(); cancelAnimationFrame(frame); }
  };
}

function initNavigationEvents() {
  // Навигация
  initCompactDock();
  document.getElementById('awardsShortcut').onclick=()=>switchTab(state.activeTab==='awards'?lastMainTab:'awards');
  progressPaneSlider=initSegmentSlider(document.querySelector('#progressHeader .progress-switch'),
    button=>switchTab(button.dataset.pane));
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
