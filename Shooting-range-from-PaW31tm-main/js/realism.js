/* ═══════════════════════════════════════════════════════════════
   РЕАЛИЗМ — прицел колеблется, дыхание и шкала кислорода
   • Тумблер «Реализм» в подготовке к забегу; складывается с лазером
     (множители очков перемножаются: лазер ×0.65, реализм ×1.15).
   • Зажми ВЫСТРЕЛ — задерживаешь дыхание, колебание почти исчезает.
     Отпустил — выстрел. Кислород тратится, пока держишь.
   • Кислород = 0 → ОДЫШКА: ~2.5 с колебание ×3, задержать нельзя.
   • Звуки синтезируются в WeaponFX (mp3 не нужны).
   API для game.js: onStart, onStop, tick, isActive, getOffset,
                    scoreMult, blocksFire
   ═══════════════════════════════════════════════════════════════ */

const Realism = (() => {

  /* ─── Настройки (крути под баланс) ─── */
  const CFG = {
    BONUS:        1.15,   // множитель очков
    AMP_X:        4.5,    // амплитуда колебания по X, % ширины поля
    AMP_Y:        3.2,    // по Y, % высоты поля
    HOLD_MUL:     0.06,   // остаточное колебание при задержке дыхания
    GASP_MUL:     3.0,    // колебание при одышке
    GASP_MS:      2500,   // длительность одышки
    O2_DRAIN:     25,     // %/сек пока держишь дыхание (~4 с на полную шкалу)
    O2_REGEN:     15,     // %/сек восстановление
    SHOT_COST:    10,     // % кислорода за выстрел из задержки
    GASP_RESTORE: 30,     // сколько кислорода после одышки
    TAU_HOLD:     0.15,   // сек: как быстро «успокаивается» прицел
    TAU_FREE:     0.30,   // сек: как быстро колебание возвращается
    TAU_GASP:     0.12,
    WEAPON_SCALE: { shotgun: 0.6 }   // у дробовика и так разброс
  };

  let active = false, pressed = false, holding = false, exhausted = false;
  let o2 = 100, gaspUntil = 0, amp = 1, ox = 0, oy = 0, lastT = 0, pid = null;
  let allowFire = false, bound = false;
  let px = [0, 0, 0], py = [0, 0, 0];
  let barEl, fillEl, txtEl, vigEl, fireBtn;
  let uiKey = '';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU2 = Math.PI * 2;

  /* ─── Колебание: три синуса разной частоты ─── */
  function wave(t, f, p){
    return 0.58 * Math.sin(TAU2 * 0.55 * f * t + p[0])
         + 0.28 * Math.sin(TAU2 * 1.45 * f * t + p[1])
         + 0.14 * Math.sin(TAU2 * 3.70 * f * t + p[2]);
  }

  /* ─── Звуки ─── */
  function sfx(kind){
    if (typeof WeaponFX === 'undefined') return;
    try {
      if (kind === 'inhale') WeaponFX.noise({ dur: .35, filter: 'bandpass', freq: 1100, q: .8, gain: .10 });
      else if (kind === 'exhale') WeaponFX.noise({ dur: .45, filter: 'lowpass', freq: 1400, gain: .12 });
      else if (kind === 'gasp'){
        [0, .55, 1.1, 1.65].forEach(d =>
          WeaponFX.noise({ delay: d, dur: .4, filter: 'bandpass', freq: 900, q: .7, gain: .16 }));
      }
    } catch(e){}
  }

  /* ─── UI ─── */
  function ensureUi(){
    const range = document.getElementById('range');
    if (!range) return;
    if (!document.getElementById('o2Bar')){
      barEl = document.createElement('div');
      barEl.id = 'o2Bar';
      barEl.innerHTML =
        '<span class="o2-ico">🫁</span>' +
        '<div class="o2-track"><div class="o2-fill" id="o2Fill"></div></div>' +
        '<span class="o2-txt" id="o2Txt"></span>';
      range.appendChild(barEl);
    }
    if (!document.getElementById('realismVig')){
      vigEl = document.createElement('div');
      vigEl.id = 'realismVig';
      range.appendChild(vigEl);
    }
    barEl  = document.getElementById('o2Bar');
    fillEl = document.getElementById('o2Fill');
    txtEl  = document.getElementById('o2Txt');
    vigEl  = document.getElementById('realismVig');
    fireBtn = document.getElementById('fire');
  }

  function paintUi(gasp){
    if (!barEl) return;
    fillEl.style.transform = 'scaleX(' + (o2 / 100).toFixed(3) + ')';
    const st = gasp ? 'gasp' : (o2 < 15 ? 'crit' : (o2 < 30 ? 'low' : 'ok'));
    const key = st + (holding ? 'H' : '') + (pressed ? 'P' : '');
    if (key === uiKey) return;
    uiKey = key;
    barEl.className = st;
    txtEl.textContent = gasp ? 'ОДЫШКА' : '';
    vigEl.className = gasp ? 'gasp' : (holding ? 'hold' : '');
    if (fireBtn){
      fireBtn.classList.toggle('holding', holding);
      fireBtn.classList.toggle('gasping', gasp);
    }
  }

  /* ─── Одышка ─── */
  function startGasp(now){
    gaspUntil = now + CFG.GASP_MS;
    exhausted = true;
    holding = false;
    o2 = 0;
    sfx('gasp');
  }

  /* ─── Кадр (вызывается из game.js → loop) ─── */
  function tick(now){
    if (!active) return;
    if (!lastT) lastT = now;
    const dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;

    if (gaspUntil && now >= gaspUntil){ gaspUntil = 0; o2 = CFG.GASP_RESTORE; }
    const gasp = now < gaspUntil;

    holding = pressed && !exhausted && !gasp;

    if (holding){
      o2 -= CFG.O2_DRAIN * dt;
      if (o2 <= 0) startGasp(now);
    } else if (!gasp){
      o2 = Math.min(100, o2 + CFG.O2_REGEN * dt);
    }

    const g2 = now < gaspUntil;
    const target = g2 ? CFG.GASP_MUL : (holding ? CFG.HOLD_MUL : 1);
    const tau = g2 ? CFG.TAU_GASP : (holding ? CFG.TAU_HOLD : CFG.TAU_FREE);
    amp += (target - amp) * (1 - Math.exp(-dt / tau));

    let scale = 1;
    try {
      const id = (typeof Weapons !== 'undefined' && Weapons.getActive) ? Weapons.getActive() : null;
      if (id && CFG.WEAPON_SCALE[id]) scale = CFG.WEAPON_SCALE[id];
    } catch(e){}

    const t = now / 1000;
    ox = CFG.AMP_X * amp * scale * wave(t, 1, px);
    oy = CFG.AMP_Y * amp * scale * (0.75 * wave(t, 0.8, py) + 0.25 * Math.sin(TAU2 * 0.28 * t));

    paintUi(g2);
  }

  /* ─── Нажатие / отпускание ВЫСТРЕЛа ─── */
  function pauseOpen(){
    const p = document.getElementById('pauseScreen');
    return !!(p && !p.classList.contains('hidden'));
  }

  function press(id){
    if (!active || pressed) return;
    pressed = true; pid = id;
    if (performance.now() >= gaspUntil && o2 > 0) sfx('inhale');
  }

  function release(doFire){
    if (!pressed) return;
    const wasHolding = holding;
    pressed = false; pid = null; exhausted = false;

    if (doFire && active && typeof Game !== 'undefined' && Game.isRunning() && !pauseOpen()){
      allowFire = true;
      try { Game.fire(); } finally { allowFire = false; }
      if (wasHolding && amp < 0.5){
        o2 = Math.max(0, o2 - CFG.SHOT_COST);
        if (o2 <= 0) startGasp(performance.now());
      }
    }
    holding = false;
    if (wasHolding) sfx('exhale');
  }

  function bind(){
    if (bound) return;
    bound = true;
    const btn = document.getElementById('fire');
    if (btn){
      btn.addEventListener('pointerdown', e => {
        if (!active) return;
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch(err){}
        press(e.pointerId);
      });
    }
    window.addEventListener('pointerup',     e => { if (pressed && e.pointerId === pid) release(true); });
    window.addEventListener('pointercancel', e => { if (pressed && e.pointerId === pid) release(false); });
    window.addEventListener('blur', () => release(false));
    document.addEventListener('keydown', e => {
      if (!active || e.code !== 'Space' || e.repeat) return;
      press('key');
    });
    document.addEventListener('keyup', e => {
      if (!active || e.code !== 'Space') return;
      release(true);
    });
  }

  /* ─── Жизненный цикл забега ─── */
  function onStart(){
    active = (typeof Storage !== 'undefined') && Storage.isRealismEnabled();
    pressed = holding = exhausted = false;
    o2 = 100; gaspUntil = 0; amp = 1; ox = oy = 0; lastT = 0; pid = null; uiKey = '';
    px = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];
    py = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];
    ensureUi();
    bind();
    document.body.classList.toggle('realism-on', active);
    if (fireBtn) fireBtn.textContent = active ? '🫁 ЗАДЕРЖАТЬ' : 'ВЫСТРЕЛ';
    if (active) paintUi(false);
  }

  function onStop(){
    active = false; pressed = holding = false; ox = oy = 0;
    document.body.classList.remove('realism-on');
    if (vigEl) vigEl.className = '';
    if (fireBtn){
      fireBtn.textContent = 'ВЫСТРЕЛ';
      fireBtn.classList.remove('holding', 'gasping');
    }
  }

  return {
    onStart, onStop, tick,
    isActive:   () => active,
    getOffset:  () => ({ x: ox, y: oy }),
    scoreMult:  () => (active ? CFG.BONUS : 1),
    blocksFire: () => active && !allowFire,
    CFG
  };
})();

window.Realism = Realism;
