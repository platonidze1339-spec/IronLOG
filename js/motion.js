// Эффекты сопровождают уже выполненное действие. Повторный ввод не ждёт анимацию.
const ZeriMotion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Set();

  function play(el, frames, duration, easing='cubic-bezier(.22,1,.36,1)', delay=0) {
    if (!el?.animate || reduced.matches || document.hidden) return;
    const animation = el.animate(frames,{duration,easing,delay,fill:'backwards',id:'zerill'});
    running.add(animation);
    animation.onfinish = animation.oncancel = () => running.delete(animation);
    return animation;
  }

  function cancelAll() {
    for (const effect of running) effect.cancel();
    running.clear();
  }
  reduced.addEventListener?.('change',cancelAll);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) cancelAll(); });

  function change(el, direction=0) {
    if (!el?.getAnimations || reduced.matches) return;
    for (const effect of el.getAnimations()) {
      if (effect.id==='zerill') effect.cancel();
    }
    const from = direction ? 'translate3d('+(Math.sign(direction)*10)+'px,0,0)' : 'translate3d(0,5px,0)';
    play(el,[{opacity:.45,transform:from},{opacity:1,transform:'translate3d(0,0,0)'}],210,'cubic-bezier(.22,1,.36,1)');
  }

  function check(button, set) {
    if (!button || reduced.matches) return;
    clearTimeout(button._zlTimer);
    button._zlTimer = null;
    if (set.done) {
      button.classList.add('just-checked');
      button._zlTimer = setTimeout(() => {
        button._zlTimer = null;
        button.classList.remove('just-checked');
      }, 460);
    } else {
      button.classList.remove('just-checked');
    }
    if (set.isWarmup) return;
    change(document.getElementById('statSetsDone'));
    if (parseWeight(set.weight)>0) change(document.getElementById('statTonnage'));
  }

  function openProgram() {
    if (reduced.matches) return;
    // Только при открытии вкладки. Редактирование дней не перезапускает кольца.
    const rings = document.querySelectorAll('#programEditorList .program-day:nth-child(-n+5) .program-ring');
    rings.forEach((ring,i) => play(ring,[
      {opacity:.3,transform:'translate3d(0,0,0) scale3d(.72,.72,1) rotate(-42deg)'},
      {opacity:1,transform:'translate3d(0,0,0) scale3d(1.04,1.04,1) rotate(3deg)',offset:.72},
      {opacity:1,transform:'translate3d(0,0,0) scale3d(1,1,1) rotate(0deg)'}
    ],360,'ease-out',i*34));
  }

  // Две короткие дуги конфетти. Траектории рассчитываются один раз,
  // а движение между точками выполняет GPU-композитор без 3D-перспективы на iOS.
  function burst(host) {
    if (reduced.matches || document.hidden || !host?.animate) return;
    host.querySelector('.finish-burst')?.remove();
    const layer = document.createElement('div');
    layer.className = 'finish-burst';
    layer.setAttribute('aria-hidden','true');
    const reach = Math.min(innerWidth*.46,260);
    const items = [];
    for (let i=0; i<32; i++) {
      const flake = document.createElement('i');
      const sign = i%2 ? 1 : -1;
      const speed = .24 + Math.random()*.62;
      const lift = 65 + Math.random()*122;
      const spin = sign*(200+Math.random()*490);
      const start = .26 + Math.random()*.32;
      const frames = Array.from({length:9},(_,n)=>{
        const t=n/8;
        const x=(sign*reach*(start+speed*(1-Math.exp(-3*t)))).toFixed(1);
        const y=(58-lift*t+350*t*t).toFixed(1);
        const rot=(spin*t).toFixed(1);
        const sx=Math.cos(spin*.025*t).toFixed(2);
        return {
          transform:'translate3d('+x+'px,'+y+'px,0) rotate('+rot+'deg) scale3d('+sx+',1,1)',
          opacity:+Math.min(t*8,1,(1-t)*3).toFixed(2)
        };
      });
      layer.append(flake);
      items.push([flake, frames, 900+Math.random()*340, i*4]);
    }
    host.prepend(layer);
    for (const [flake, frames, dur, delay] of items) {
      play(flake,frames,dur,'linear',delay);
    }
  }

  function saved(totals, duration) {
    const metrics = [planQuantity(totals.sets,['подход','подхода','подходов'])];
    if (totals.tonnage) metrics.push(totals.tonnage.toLocaleString('ru-RU')+' кг');
    if (duration) metrics.push(formatDurationShort(duration));
    const card = document.createElement('div');
    card.className = 'finish-card';
    card.innerHTML = `<span class="finish-medal" aria-hidden="true">${iosSymbol('check')}</span>
      <div><strong>Тренировка сохранена</strong><small></small></div>`;
    card.querySelector('small').textContent = metrics.join(' · ');
    showToast(card,'workout');
    burst(document.getElementById('toastInner'));
  }

  return {change,check,openProgram,saved};
})();
