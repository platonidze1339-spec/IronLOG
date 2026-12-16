// Эффекты сопровождают уже выполненное действие. Повторный ввод не ждёт анимацию.
const ZeriMotion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Set();

  function play(el, frames, duration, easing='cubic-bezier(.2,.8,.25,1)', delay=0) {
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
    const from = direction ? 'translateX('+Math.sign(direction)*12+'px)' : 'translateY(6px)';
    play(el,[{opacity:.65,transform:from},{opacity:1,transform:'none'}],230);
  }

  function check(button, set) {
    if (!button || reduced.matches) return;
    if (set.done) button.classList.add('just-checked');
    if (set.isWarmup) return;
    change(document.getElementById('statSetsDone'));
    if (parseWeight(set.weight)>0) change(document.getElementById('statTonnage'));
  }

  function openProgram() {
    if (reduced.matches) return;
    // Только при открытии вкладки. Редактирование дней не перезапускает кольца.
    const rings = document.querySelectorAll('#programEditorList .program-day:nth-child(-n+5) .program-ring');
    rings.forEach((ring,i) => play(ring,[
      {opacity:.3,transform:'scale(.65) rotate(-65deg)'},
      {opacity:1,transform:'scale(1.05) rotate(4deg)',offset:.73},
      {opacity:1,transform:'none'}
    ],420,'ease-out',i*44));
  }

  // Две короткие дуги конфетти. Траектории рассчитываются один раз,
  // а движение между точками выполняет браузер без покадрового кода.
  function burst(host) {
    if (reduced.matches || document.hidden || !host.animate) return;
    const layer = document.createElement('div');
    layer.className = 'finish-burst';
    layer.setAttribute('aria-hidden','true');
    host.prepend(layer);
    const reach = Math.min(innerWidth*.46,260);
    for (let i=0; i<32; i++) {
      const flake = document.createElement('i');
      const sign = i%2 ? 1 : -1;
      const speed = .24 + Math.random()*.62;
      const lift = 65 + Math.random()*122;
      const spin = sign*(200+Math.random()*490);
      const start = .26 + Math.random()*.32;
      const frames = Array.from({length:13},(_,n)=>{
        const t=n/12;
        const x=sign*reach*(start+speed*(1-Math.exp(-3*t)));
        const y=58-lift*t+350*t*t;
        return {
          transform:'translate3d('+x+'px,'+y+'px,0) rotate('+spin*t+'deg) rotateY('+spin*1.6*t+'deg)',
          opacity:Math.min(t*8,1,(1-t)*3)
        };
      });
      layer.append(flake);
      play(flake,frames,930+Math.random()*380,'linear',i*4);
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
