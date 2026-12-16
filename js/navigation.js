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
  const changed = state.activeTab !== tabName;
  if (changed) window.scrollTo(0,0);
  if(state.activeTab==='workout' && tabName!=='workout') flushDraftInput();
  if(tabName!=='workout'){
    document.body.classList.remove('training-now');
    const undo=document.getElementById('undoSet');
    undo.hidden=true;
    undo.querySelector('button').onclick=null;
  }
  state.activeTab = tabName;
  const nextId = `tab-${tabName}`;
  document.querySelectorAll('.tab-section:not(.hidden)').forEach(el => {
    if (el.id !== nextId) el.classList.add('hidden');
  });
  document.getElementById(nextId).classList.remove('hidden');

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
      }
    });
    mainSliders.get(bar)?.moveToActive();
  });
  renderActiveTab();
  if (changed && tabName==='program') ZeriMotion.openProgram();
  if (restore) window.scrollTo(0, returnScroll);
}

const mainSliders = new WeakMap();

function initCompactDock() {
  const dock = document.querySelector('.mobile-dock');
  const media = window.matchMedia('(max-width:767px)');
  let previous = 0, travel = 0, isCompact = false, ticking = false;
  const position = () => {
    const y = window.scrollY;
    if (y <= 0) return 0;
    return Math.min(y, Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
  };
  function setCompact(next) {
    if (isCompact === next) return;
    isCompact = next;
    dock.classList.toggle('compact', next);
  }
  function reset() {
    ticking = false;
    previous = window.scrollY > 0 ? position() : 0;
    travel = 0;
    setCompact(false);
  }
  function update() {
    ticking = false;
    if (window.scrollY < 32 || !media.matches || document.documentElement.classList.contains('winter')) return reset();
    const y = position();
    const delta = y - previous;
    previous = y;
    if (delta * travel < 0) travel = 0;
    travel += delta;
    if (travel > 22 && y > 68) setCompact(true);
    else if (travel < -9) setCompact(false);
  }
  function scroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }
  window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('resize',reset,{passive:true});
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


// Один жест — один выбор. Нативный клик после перетаскивания может прийти
// уже в следующем кадре, поэтому сброс привязан к новому нажатию, не к таймеру.
function bindSliderDrag(bar, start, signal, twoAxes=false) {
  let drag = null, suppress = false;
  function finish(commit) {
    if (!drag) return;
    const g = drag;
    drag = null;
    if (g.capture.hasPointerCapture(g.id)) g.capture.releasePointerCapture(g.id);
    if (!g.moved) {
      if (!commit) suppress=true;
      return;
    }
    suppress = true;
    bar.classList.remove('dragging');
    g.finish(commit);
  }
  function track(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      if (Math.max(dx,dy) < (e.pointerType === 'touch' ? 7 : 5)) return;
      // На сенсорном экране вертикальный жест оставляем прокрутке страницы.
      if ((!twoAxes || e.pointerType==='touch') && dy > dx) {
        finish(false);
        return;
      }
      drag.moved = true;
      bar.classList.add('dragging');
    }
    drag.move(e);
  }
  bar.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    suppress = false;
    const handlers = start(e);
    if (!handlers) return;
    const capture = e.target.closest('button,input') || bar;
    drag = {...handlers,capture,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    capture.setPointerCapture(e.pointerId);
  }, {signal,passive:true});
  bar.addEventListener('pointermove', track, {signal,passive:true});
  // Без отмены браузер может принять быстрый горизонтальный жест за инерционную
  // прокрутку. Тогда следующее касание расходуется на её остановку вместо клика.
  bar.addEventListener('touchmove', e => {
    if (drag?.moved && e.cancelable && e.touches.length===1) e.preventDefault();
  }, {passive:false,signal});
  bar.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    track(e);
    finish(true);
  }, {signal,passive:true});
  for (const type of ['pointercancel','lostpointercapture']) {
    bar.addEventListener(type, e => {
      if (drag?.id === e.pointerId) finish(false);
    }, {signal,passive:true});
  }
  bar.addEventListener('click', e => {
    if (!suppress || !e.detail) return;
    suppress = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, {capture:true,signal});
  const cancel = () => finish(false);
  window.addEventListener('blur',cancel,{signal});
  document.addEventListener('visibilitychange',cancel,{signal});
  signal.addEventListener('abort',cancel,{once:true});
  return cancel;
}

// Геометрия снимается до начала движения. Выделение следует за указателем
// напрямую, плавное доведение до границ кнопки выполняет CSS после отпускания.
function initSegmentSlider(bar, onSelect, options={}) {
  const {selector='button', active=b=>b.getAttribute('aria-pressed')==='true',
    grid=false, scrollable=false, optional=false, nativeClick=false, locked=()=>false} = options;
  const abort = new AbortController();
  const {signal} = abort;
  const buttons = Array.from(bar.querySelectorAll(selector));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
  let lastWidth=0, lastX=null, lastW=null, lastY=null, lastH=null, lastTint=null;
  bar.classList.add('has-slider');
  function bounds(button) {
    const x=button.offsetLeft, y=button.offsetTop, w=button.offsetWidth, h=button.offsetHeight;
    return {button,x,y,w,h,cx:x+w/2,cy:y+h/2};
  }
  function paint(box) {
    if (lastX!==box.x) { lastX=box.x; bar.style.setProperty('--slide-x',box.x+'px'); }
    if (lastW!==box.w) { lastW=box.w; bar.style.setProperty('--slide-w',box.w+'px'); }
    if (grid) {
      if (lastY!==box.y) { lastY=box.y; bar.style.setProperty('--slide-y',box.y+'px'); }
      if (lastH!==box.h) { lastH=box.h; bar.style.setProperty('--slide-h',box.h+'px'); }
    }
    if (optional && lastTint!==box.button.dataset.reason) {
      lastTint=box.button.dataset.reason;
      bar.dataset.tint=lastTint;
    }
  }
  function moveToActive(animate=true, reveal=true) {
    if (signal.aborted || bar.classList.contains('dragging')) return;
    const width=bar.clientWidth;
    const selected=buttons.find(b=>active(b) && b.offsetWidth);
    const smooth=animate && !reduced.matches && width===lastWidth;
    lastWidth=width;
    bar.classList.toggle('glide',smooth);
    if (optional) bar.classList.toggle('has-active',!!selected);
    if (!width || !selected) return;
    const box=bounds(selected);
    paint(box);
    if (!scrollable) return;
    const overflow=bar.scrollWidth > width+2;
    bar.classList.toggle('is-scrollable',overflow);
    if (overflow && reveal && (box.x<bar.scrollLeft+3 || box.x+box.w>bar.scrollLeft+width-3)) {
      bar.scrollTo({left:box.cx-width/2,behavior:smooth?'smooth':'instant'});
    }
  }
  function start(e) {
    const first=e.target.closest(selector);
    if (!first || first.disabled || locked()) return;
    const items=buttons.filter(b=>!b.disabled && b.offsetWidth).map(bounds);
    if (items.length<2) return;
    const overflow=scrollable && bar.scrollWidth>bar.clientWidth+2;
    // На длинной ленте свайп по другим кнопкам свободно прокручивает её.
    if (overflow && e.pointerType==='touch' && !active(first)) return;
    if (overflow) bar.scrollTo({left:bar.scrollLeft,behavior:'instant'});
    const rect=bar.getBoundingClientRect();
    const left=rect.left+bar.clientLeft, top=rect.top+bar.clientTop;
    const edge=items.at(-1);
    const origin=items.find(box=>box.button===first);
    if (!origin) return;
    const grab=active(first) ? e.clientX-left+bar.scrollLeft-origin.cx : 0;
    let pointX, pointY, next, frame=0, lastTime=0;
    function preview() {
      const x=overflow ? pointX+bar.scrollLeft : pointX, y=pointY;
      let best, distance=Infinity;
      for (const box of items) {
        // Попадание внутрь широкой кнопки важнее близости центра соседней.
        const dx=Math.max(0,Math.abs(x-box.cx)-box.w/2);
        const dy=grid ? Math.abs(y-box.cy) : 0;
        const d=dx*dx+dy*dy;
        if (d<distance) { best=box; distance=d; }
      }
      if (next!==best.button) {
        next?.classList.remove('preview');
        next=best.button;
        next.classList.add('preview');
      }
      if (grid) return paint(best);
      // Интерполяция ширины исключает скачок между разными по длине подписями.
      const right=items.findIndex(b=>b.cx>=x);
      const a=right<0?edge:items[Math.max(0,right-1)];
      const b=right<0?edge:items[right];
      const w=a===b?a.w:a.w+(b.w-a.w)*(x-a.cx)/(b.cx-a.cx);
      const offset=grab*Math.max(0,1-Math.abs(pointX+left-e.clientX)/origin.w);
      const px=clamp(x-offset-w/2,items[0].x,edge.x+edge.w-w);
      paint({...best,x:px,w});
    }
    function pan(time) {
      frame=0;
      const dt=lastTime ? Math.min(time-lastTime,32) : 16;
      lastTime=time;
      const width=bar.clientWidth;
      const speed=clamp((pointX-clamp(pointX,30,width-30))/30,-1,1);
      const before=bar.scrollLeft;
      if (!speed) return;
      bar.scrollLeft+=speed*.44*dt;
      if (bar.scrollLeft!==before) {
        preview();
        frame=requestAnimationFrame(pan);
      }
    }
    return {
      move(event) {
        pointX=event.clientX-left;
        pointY=event.clientY-top;
        preview();
        if (overflow && !frame) frame=requestAnimationFrame(pan);
      },
      finish(commit) {
        cancelAnimationFrame(frame);
        next?.classList.remove('preview');
        if (signal.aborted) return;
        if (commit && next && !next.disabled && !locked() && !active(next)) {
          // Экран сам выставляет активную кнопку при отрисовке. Второй вызов
          // прокрутки к ней прерывал доведение длинной ленты до выбранного дня.
          onSelect(next);
          if (document.activeElement===first && next.isConnected) next.focus({preventScroll:true});
        } else moveToActive(true,commit);
      }
    };
  }
  const cancel=bindSliderDrag(bar,start,signal,grid);
  if (!nativeClick) bar.addEventListener('click', e => {
    const target=e.target.closest(selector);
    if (target && !target.disabled && !locked() && !active(target)) onSelect(target);
  },{signal});
  const snap=()=>moveToActive(false);
  const resize=()=>{
    if (bar.clientWidth!==lastWidth) cancel();
    snap();
  };
  const observer=new ResizeObserver(resize);
  observer.observe(bar);
  window.addEventListener('resize',resize,{signal});
  snap();
  return {moveToActive,snap,destroy(){abort.abort();observer.disconnect()}};
}

// Сохраняем обычное поведение checkbox при клике и нажатии пробела.
function initSwitchDrag(input) {
  const controller = new AbortController();
  bindSliderDrag(input, ()=>{
    if (input.disabled) return;
    const rect=input.getBoundingClientRect();
    const range=input.clientWidth-input.clientHeight;
    let next=input.checked;
    return {
      move(event) {
        const x=Math.max(0,Math.min(range,event.clientX-rect.left-rect.width/2+range/2));
        next=x>range/2;
        input.style.setProperty('--switch-x',x+'px');
      },
      finish(commit) {
        input.style.removeProperty('--switch-x');
        if (commit && next!==input.checked) input.click();
      }
    };
  },controller.signal);
}

function initNavigationEvents() {
  // Навигация
  initCompactDock();
  document.getElementById('awardsShortcut').onclick=()=>switchTab(state.activeTab==='awards'?lastMainTab:'awards');
  progressPaneSlider=initSegmentSlider(document.querySelector('#progressHeader .progress-switch'),
    button=>switchTab(button.dataset.pane));
  document.querySelectorAll('.glass-tabs').forEach(bar => {
    const slider=initSegmentSlider(bar, b=>switchTab(b.dataset.tab), {
      selector:'[data-tab]',active:b=>b.getAttribute('aria-current')==='page',nativeClick:true
    });
    mainSliders.set(bar,slider);
  });
  document.getElementById('faqShortcut').onclick = () => {
    switchTab(state.activeTab === 'faq' ? lastMainTab : 'faq');
  };
  document.querySelectorAll('.nav-btn, .nav-btn-mobile').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}
