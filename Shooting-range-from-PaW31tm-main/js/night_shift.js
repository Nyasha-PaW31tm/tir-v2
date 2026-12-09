/* ═══════════════════════════════════════════════════════════════
   NIGHT SHIFT — «Ночная смена»: боевой режим выживания в окопе
   ───────────────────────────────────────────────────────────────
   • Это обычный забег Game с флагом window._miniGame (хуки в game.js):
     обычные мишени не появляются, победа по очкам, история и отправка
     на сервер отключены.
   • Враги — js/night_enemies.js; они лежат в Game targets, поэтому
     ВСЕ оружия игрока попадают по ним штатно.
   • Всё время режима — «игровое» (gt): стоит на паузе и после финиша,
     поэтому таймеры атак/гранат не живут сами по себе.
   • Приседание: кнопка «ПРИГНУТЬСЯ» (держать) или C / ↓.
     В приседе стрелять нельзя; обычные пули и дробь летят поверх,
     граната — нет.
   • Анти-AFK: враги, появившиеся без ответного огня, копят счётчик.
     5 штук → давление: гранаты + АКС стреляют чаще.

   ВСЕ ЦИФРЫ БАЛАНСА — в CFG ниже.
   Порядок подключения: night.js → night_shift.js → night_enemies.js
   Положить: js/night_shift.js
   ═══════════════════════════════════════════════════════════════ */

const NightShift = (() => {

  /* ═══════════ НАСТРОЙКИ БАЛАНСА ═══════════ */
  const CFG = {
    DURATION:   5 * 60 * 1000,   // длительность ночи, мс
    RUN_BRIGHT: 10,              // видимость вне света, % (в старой версии 3 — врагов не видно)
    FULL_AT:    0.95,            // к какой доле ночи рассвет полный
    CURVE:      1.8,             // >1 = долго темно, под конец быстро светлеет
    REWARD_KEY: 'owned_bg_night',
    ACH_ID:     'dawn',

    PLAYER_HP: 100,

    /* урон по игроку за одно попадание (АКС — за ПУЛЮ, очередь = 3 пули) */
    DMG: { pistol: 10, akc: 8, shotgun: 25, paint: 5, grenade: 60 },
    /* шанс попасть, если игрок НЕ в приседе */
    ACC: { pistol: 0.85, akc: 0.60, shotgun: 0.90, paint: 0.85 },

    PAINT_BLUR_MS: 5000,         // ухудшение видимости от краскопульта

    GRENADE: {
      instaKillChance: 0.15,     // шанс мгновенной смерти от гранаты
      windupMs:   600,           // замах (если убить бросающего — бросок сорван)
      flightMs:  1100,           // полёт гранаты — предупреждение для игрока
      cooldownMs: 7000,          // пауза между бросками
      cancelOnKill: true
    },

    /* анти-AFK */
    AFK: {
      enemies: 5,                // сколько появившихся врагов без ответа → давление
      reset: 'shot',             // 'shot' — сброс любым выстрелом из стойки; 'hit' — только попаданием по врагу
      akcIntervalMul: 0.75       // при давлении АКС стреляет чаще (интервал × 0.75)
    },

    ENEMY: {
      maxAlive: 5,
      perLane: 2,
      spawnMs: 2400,             // частота появления
      firstSpawnMs: 600,
      vestChance: 0.20,          // бронежилет: +1 ХП (любому врагу)
      nvgChance:  0.25,          // ПНВ (4 зелёные линзы): враг НЕ подсвечен в темноте, его вспышка тоже; видны только трассеры. ХП не даёт
      heavyChance: 0.20,         // «бронированный» тип: базовое ХП 2
      moveChance: 0.70,
      speed: [30, 60],           // px/сек
      firstAttackMs: [900, 2200],
      teleMs:   { pistol: 450, akc: 550, shotgun: 650, paint: 500 },   // предупреждение перед выстрелом
      interval: { pistol: [2200, 3800], akc: [3000, 4800], shotgun: [3200, 4800], paint: [2800, 4200] },
      burstGapMs: 140,           // между пулями очереди АКС
      /* вес выбора оружия по линии: [дальняя, средняя, ближняя] */
      weights: { pistol: [20, 25, 25], akc: [35, 40, 5], shotgun: [3, 12, 55], paint: [40, 15, 5] }
    }
  };

  /* ═══════════ состояние ═══════════ */
  let active = false, ended = false, finishing = false;
  let gt = 0, last = 0, raf = 0;
  let hp = CFG.PLAYER_HP, kills = 0;
  let crouch = false, wasPaused = false;
  let frozen = false, training = false;   /* обучение: заморозка времени смены / неуязвимость */
  let sinceReply = 0, nextGrenadeAt = 0, grenade = null;
  let blurUntil = 0;
  let prevBg = 'dark', prevInfinite = false;
  let menuObs = null;
  let els = {};                 // HUD-элементы
  let crouchBtn = null, boomAudio = null, previewBtn = null, previewOn = false;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rangeEl = () => document.getElementById('range');

  function toast(text, ms){
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText =
      'position:fixed;top:20px;left:50%;transform:translateX(-50%);' +
      'background:#171c25;color:#fff;padding:14px 22px;border-radius:14px;' +
      'border:1px solid #ffd23c;font-weight:700;font-size:14px;z-index:9999;' +
      'box-shadow:0 12px 40px rgba(0,0,0,.5);max-width:90vw;text-align:center;';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms || 3200);
  }

  /* точка, куда целятся враги: низ по центру (там наше оружие), px внутри #range */
  function playerPoint(){
    const r = rangeEl().getBoundingClientRect();
    return { x: r.width / 2, y: r.height - 18 };
  }

  function sfxTone(o){ try { if (typeof WeaponFX !== 'undefined') WeaponFX.tone(o); } catch(e){} }

  /* ═══════════ HUD / окоп ═══════════ */
  function buildHud(){
    removeHud();
    const range = rangeEl();
    if (!range) return;
    range.classList.add('ns-on');

    const mk = (id, html) => {
      const d = document.createElement('div');
      d.id = id; d.innerHTML = html || '';
      range.appendChild(d);
      return d;
    };

    els.time  = mk('nightHud', '<span>🌙</span><div class="nh-bar"><i></i></div><span>🌅</span><b class="nh-time">5:00</b>');
    els.fill  = els.time.querySelector('.nh-bar i');
    els.clock = els.time.querySelector('.nh-time');

    els.trench = mk('nsTrench');

    /* Мгновенный просмотр фона: временно снимает затемнение, не ускоряя смену. */
    previewOn = false;
    previewBtn = document.createElement('button');
    previewBtn.id = 'nsPreviewBg';
    previewBtn.type = 'button';
    previewBtn.textContent = 'ПОКАЗАТЬ ФОН';
    previewBtn.title = 'Временно включить полную яркость для проверки фона';
    previewBtn.style.cssText =
      'position:absolute;top:12px;right:10px;z-index:22;padding:7px 10px;' +
      'border:1px solid rgba(255,255,255,.28);border-radius:9px;' +
      'background:rgba(25,34,48,.92);color:#fff;font:800 10px/1.2 Arial,sans-serif;' +
      'letter-spacing:.3px;touch-action:manipulation;cursor:pointer;';
    previewBtn.addEventListener('click', () => {
      previewOn = !previewOn;
      NightMode.setRun(previewOn ? 100 : CFG.RUN_BRIGHT);
      previewBtn.textContent = previewOn ? 'ВЕРНУТЬ НОЧЬ' : 'ПОКАЗАТЬ ФОН';
      previewBtn.style.background = previewOn ? 'rgba(95,105,75,.96)' : 'rgba(25,34,48,.92)';
    });
    range.appendChild(previewBtn);

    els.hp     = mk('nsHp', '<span>❤</span><div class="ns-hpbar"><i></i></div><b>100</b>');
    els.hpFill = els.hp.querySelector('.ns-hpbar i');
    els.hpNum  = els.hp.querySelector('b');
    els.press  = mk('nsPress');
    els.warn   = mk('nsWarn');
    els.hurt   = mk('nsHurt');
    els.paint  = mk('nsPaint');
    els.warn.classList.add('hidden');
    els.press.classList.add('hidden');

    /* кнопка «Пригнуться» — рядом с ВЫСТРЕЛ и ULT, управление тира не трогаем */
    const controls = document.querySelector('.controls');
    if (controls){
      crouchBtn = document.createElement('button');
      crouchBtn.id = 'nsCrouch';
      crouchBtn.type = 'button';
      crouchBtn.textContent = 'ПРИГНУТЬСЯ';
      const down = e => { e.preventDefault(); try { crouchBtn.setPointerCapture(e.pointerId); } catch(_){} setCrouch(true); };
      const up   = e => { e.preventDefault(); setCrouch(false); };
      crouchBtn.addEventListener('pointerdown', down, { passive: false });
      crouchBtn.addEventListener('pointerup', up, { passive: false });
      crouchBtn.addEventListener('pointercancel', up, { passive: false });
      crouchBtn.addEventListener('lostpointercapture', () => setCrouch(false));
      crouchBtn.addEventListener('contextmenu', e => e.preventDefault());
      controls.appendChild(crouchBtn);
    }
    updateHud(0);
  }

  function removeHud(){
    for (const k in els){ if (els[k] && els[k].parentNode) els[k].parentNode.removeChild(els[k]); }
    els = {};
    if (crouchBtn && crouchBtn.parentNode) crouchBtn.parentNode.removeChild(crouchBtn);
    crouchBtn = null;
    if (previewBtn && previewBtn.parentNode) previewBtn.parentNode.removeChild(previewBtn);
    previewBtn = null;
    previewOn = false;
    const range = rangeEl();
    if (range) range.classList.remove('ns-on', 'ns-crouch', 'ns-paused', 'ns-grenwarn', 'ns-shake');
  }

  function updateHud(p){
    if (!els.time) return;
    els.fill.style.width = (p * 100).toFixed(1) + '%';
    const left = Math.max(0, Math.ceil((CFG.DURATION - gt) / 1000));
    els.clock.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');

    els.hpFill.style.width = (hp / CFG.PLAYER_HP * 100).toFixed(1) + '%';
    els.hpFill.classList.toggle('low', hp / CFG.PLAYER_HP <= 0.3);
    els.hpNum.textContent = Math.ceil(hp);

    const pressure = sinceReply >= CFG.AFK.enemies;
    els.press.classList.toggle('hidden', sinceReply === 0);
    els.press.classList.toggle('hot', pressure);
    els.press.textContent = pressure ? '🔥 ДАВЛЕНИЕ — стреляй!' : '🎯 без ответа: ' + sinceReply + '/' + CFG.AFK.enemies;
  }

  /* ═══════════ приседание ═══════════ */
  function setCrouch(v){
    if (v && (ended || !active || !Game.isRunning() || wasPaused)) v = false;
    if (crouch === v) return;
    crouch = v;
    const range = rangeEl();
    if (range) range.classList.toggle('ns-crouch', v);
    if (crouchBtn) crouchBtn.classList.toggle('active', v);
  }

  function onKeyDown(e){
    if (!active || e.repeat) return;
    if (e.code === 'KeyC' || e.code === 'ArrowDown'){ e.preventDefault(); setCrouch(true); }
  }
  function onKeyUp(e){
    if (!active) return;
    if (e.code === 'KeyC' || e.code === 'ArrowDown'){ setCrouch(false); }
  }

  /* ═══════════ урон по игроку ═══════════ */
  function hurt(dmg, kind){
    if (ended || finishing) return;
    if (training){ shake(); return; }          /* обучение: урона нет */
    hp = Math.max(0, hp - dmg);
    if (els.hurt){
      els.hurt.classList.remove('flash'); void els.hurt.offsetWidth; els.hurt.classList.add('flash');
    }
    shake();
    sfxTone({ type: 'sine', f0: 140, f1: 55, dur: .18, gain: .45 });
    updateHud(clamp(gt / CFG.DURATION, 0, 1));
    if (hp <= 0) die();
  }

  function shake(){
    const range = rangeEl();
    if (!range) return;
    range.classList.remove('ns-shake'); void range.offsetWidth; range.classList.add('ns-shake');
  }

  function die(){
    if (finishing) return;
    finishing = true; ended = true;
    setCrouch(false);
    const fin = Game._internals && Game._internals.finish;
    if (typeof fin === 'function') fin(false);
    else { console.error('[night] нет Game._internals.finish'); toast('Ошибка: смену не удалось завершить'); }
  }

  /* ═══════════ краскопульт: ухудшение видимости ═══════════ */
  function paintHit(){
    blurUntil = gt + CFG.PAINT_BLUR_MS;
    if (!els.paint) return;
    els.paint.classList.remove('fade');
    els.paint.classList.add('on');
    const hues = [8, 48, 140, 200, 285, 330];
    for (let i = 0; i < 4; i++){
      const s = document.createElement('i');
      const size = 70 + Math.random() * 110;
      s.style.cssText = 'left:' + rnd(0, 80) + '%;top:' + rnd(5, 70) + '%;width:' + size + 'px;height:' + size * rnd(.7, 1) +
        'px;background:radial-gradient(circle at 40% 40%,hsla(' + hues[Math.floor(Math.random() * hues.length)] + ',85%,55%,.92),hsla(' +
        hues[Math.floor(Math.random() * hues.length)] + ',80%,40%,.7) 65%,transparent 72%)';
      els.paint.appendChild(s);
    }
    try { if (typeof WeaponFX !== 'undefined') WeaponFX.sfx.splat(); } catch(e){}
  }

  function tickPaint(){
    if (!els.paint || !els.paint.classList.contains('on')) return;
    if (gt >= blurUntil){
      els.paint.classList.remove('on', 'fade');
      els.paint.innerHTML = '';
    } else if (blurUntil - gt < 900){
      els.paint.classList.add('fade');
    }
  }

  /* ═══════════ результат выстрела врага (вызывает NightEnemies) ═══════════ */
  function resolveShot(kind){
    if (ended) return 'miss';
    if (crouch) return 'dodged';
    if (Math.random() > CFG.ACC[kind]) return 'miss';
    hurt(CFG.DMG[kind], kind);
    if (kind === 'paint') paintHit();
    return 'hit';
  }

  /* ═══════════ гранаты ═══════════ */
  function pressureOn(){ return sinceReply >= CFG.AFK.enemies; }

  function setGrenWarn(on){
    const range = rangeEl();
    if (range) range.classList.toggle('ns-grenwarn', on);
    if (els.warn){
      els.warn.classList.toggle('hidden', !on);
      if (on) els.warn.textContent = '💣 ГРАНАТА! Приседание не спасёт';
    }
  }

  function tickGrenade(P){
    const G = CFG.GRENADE;
    if (grenade){
      if (grenade.phase === 'windup'){
        if (G.cancelOnKill && !NightEnemies.isAlive(grenade.e)){
          grenade = null; setGrenWarn(false);
          nextGrenadeAt = gt + G.cooldownMs * 0.5;
          return;
        }
        if (gt >= grenade.until){
          const o = NightEnemies.handPos(grenade.e);
          const el = document.createElement('div');
          el.className = 'ns-grenade';
          el.style.left = o.x + 'px';
          el.style.top = o.y + 'px';
          el.style.setProperty('--dx', (P.x - o.x) + 'px');
          el.style.setProperty('--dy', (P.y - o.y) + 'px');
          el.style.animationDuration = G.flightMs + 'ms';
          rangeEl().appendChild(el);
          NightEnemies.endThrow(grenade.e, gt);
          grenade.phase = 'flight';
          grenade.until = gt + G.flightMs;
          grenade.el = el;
          sfxTone({ type: 'square', f0: 1100, f1: 1100, dur: .08, gain: .16 });
        }
      } else if (gt >= grenade.until){
        explode(P);
      }
      return;
    }
    if (!pressureOn() || gt < nextGrenadeAt) return;
    const e = NightEnemies.pickThrower(P);
    if (!e) return;
    NightEnemies.startThrow(e);
    grenade = { phase: 'windup', e, until: gt + G.windupMs, el: null };
    setGrenWarn(true);
    sfxTone({ type: 'square', f0: 880, f1: 880, dur: .12, gain: .18 });
  }

  function explode(P){
    const G = CFG.GRENADE;
    if (grenade && grenade.el) grenade.el.remove();
    grenade = null;
    setGrenWarn(false);
    nextGrenadeAt = gt + G.cooldownMs;

    const b = document.createElement('div');
    b.className = 'ns-boom';
    b.style.left = P.x + 'px';
    b.style.top = (P.y - 30) + 'px';
    rangeEl().appendChild(b);
    NightEnemies.fx(b, 650);

    try {
      if (!boomAudio) boomAudio = new Audio('sounds/boom.mp3');
      boomAudio.currentTime = 0;
      boomAudio.volume = clamp(Storage.getVolume() / 100, 0, 1);
      boomAudio.play().catch(() => {});
    } catch(e){}
    shake();

    if (ended) return;
    /* граната бьёт ВСЕГДА — приседание не спасает */
    if (Math.random() < G.instaKillChance){ hurt(CFG.PLAYER_HP * 10, 'grenade'); }
    else hurt(CFG.DMG.grenade, 'grenade');
  }

  /* ═══════════ хуки анти-AFK ═══════════ */
  function onFire(){
    if (CFG.AFK.reset === 'shot') sinceReply = 0;
  }
  function onEnemyDamaged(){
    if (CFG.AFK.reset === 'hit') sinceReply = 0;
  }
  function onEnemySpawn(){ sinceReply++; }
  function onEnemyKilled(){ kills++; }

  /* ═══════════ главный цикл ═══════════ */
  function loop(now){
    raf = requestAnimationFrame(loop);
    const dt = Math.min(100, now - last);
    last = now;

    const running = Game.isRunning();
    const pauseEl = document.getElementById('pauseScreen');
    const paused = !!(pauseEl && !pauseEl.classList.contains('hidden'));

    if (paused !== wasPaused){
      wasPaused = paused;
      const range = rangeEl();
      if (range) range.classList.toggle('ns-paused', paused);
      if (paused) setCrouch(false);
    }

    if (!running || paused || frozen || ended) {
      NightMode.setDawn(Math.pow(clamp(gt / CFG.DURATION / CFG.FULL_AT, 0, 1), CFG.CURVE));
      return;
    }

    gt += dt;
    const p = clamp(gt / CFG.DURATION, 0, 1);
    NightMode.setDawn(Math.pow(clamp(p / CFG.FULL_AT, 0, 1), CFG.CURVE));

    const P = playerPoint();
    NightEnemies.update(gt, {
      P,
      pressure: pressureOn(),
      resolveShot,
      onSpawn: onEnemySpawn,
      onDamaged: onEnemyDamaged,
      onKilled: onEnemyKilled
    });
    tickGrenade(P);
    tickPaint();
    updateHud(p);

    if (gt >= CFG.DURATION && !ended){
      finishing = true; ended = true;
      setCrouch(false);
      const fin = Game._internals && Game._internals.finish;
      if (typeof fin === 'function') fin(true);
      else { console.error('[night] нет Game._internals.finish'); toast('Ошибка: смену не удалось завершить'); }
    }
  }

  /* ═══════════ хуки для game.js (window._miniGame) ═══════════ */
  function resetState(){
    gt = 0; ended = false; finishing = false;
    hp = CFG.PLAYER_HP; kills = 0;
    crouch = false; wasPaused = false; frozen = false;
    sinceReply = 0; nextGrenadeAt = 0; grenade = null; blurUntil = 0;
  }

  function onStart(){
    resetState();
    NightEnemies.reset();
    NightMode.setDawn(0);
    buildHud();
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function stopAll(){
    ended = true;
    grenade = null;
    crouch = false;
    NightEnemies.clear();
    const range = rangeEl();
    if (range) range.classList.remove('ns-crouch', 'ns-grenwarn');
    if (els.warn) els.warn.classList.add('hidden');
    if (els.paint){ els.paint.classList.remove('on', 'fade'); els.paint.innerHTML = ''; }
  }

  function onEnd(win){
    stopAll();
    const set = (id, text) => { const e = document.getElementById(id); if (e) e.textContent = text; };
    set('endTitle', win ? '🌅 РАССВЕТ' : '💀 СМЕНА ПРОВАЛЕНА');
    set('finalScore', kills + ' убито');

    const hide = id => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); };
    hide('coinsEarned'); hide('stickerBtn'); hide('catwifeImage');

    if (!win){ set('endReason', 'Ты не пережил ночь.'); return; }

    const first = Storage.get(CFG.REWARD_KEY, '0') !== '1';
    if (first){
      Storage.set(CFG.REWARD_KEY, '1');
      try { if (typeof API !== 'undefined' && API.unlockAchievement) API.unlockAchievement(CFG.ACH_ID); } catch(e){}
      set('endReason', 'Ты дожил до утра. 🎁 Получен фон «Ночь» — он в настройках.');
    } else {
      set('endReason', 'Ты дожил до утра. Смена окончена.');
    }
  }

  function onExit(){ cleanup(); }

  /* ═══════════ запуск / выход ═══════════ */
  function start(){
    if (active) return;
    if (typeof Game === 'undefined' || typeof NightMode === 'undefined' || typeof NightEnemies === 'undefined'){
      toast('Мини-игра не загрузилась'); return;
    }
    active = true;

    prevBg = document.body.dataset.bg || 'dark';
    prevInfinite = Storage.isInfiniteMode();
    Storage.setInfiniteMode(false);               // без лимита промахов

    document.body.dataset.bg = 'night';           // только на время смены, в Storage не пишем
    NightMode.setRun(CFG.RUN_BRIGHT);

    window._miniGame = {
      id: 'night', noSpawn: true,
      onStart, onEnd, onExit, onFire,
      blocksFire: () => crouch
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    if (typeof Menu !== 'undefined' && Menu.hideMenu) Menu.hideMenu();
    Game.start();                                 // внутри вызовется onStart()

    /* вернулись в главное меню — всё вернуть назад */
    const main = document.getElementById('screenMain');
    if (main && !menuObs){
      menuObs = new MutationObserver(() => {
        if (active && !main.classList.contains('hidden') && !Game.isRunning()) cleanup();
      });
      menuObs.observe(main, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function cleanup(){
    if (!active) return;
    active = false;
    stopAll();
    ended = false;
    if (raf){ cancelAnimationFrame(raf); raf = 0; }
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    removeHud();
    window._miniGame = null;
    NightMode.clearRun();
    document.body.dataset.bg = prevBg;
    Storage.setInfiniteMode(prevInfinite);
    if (menuObs){ menuObs.disconnect(); menuObs = null; }
  }

  /* кнопка «В МЕНЮ» на экране финиша — убираем режим до показа меню */
  document.addEventListener('click', e => {
    if (active && e.target && e.target.id === 'backMenu') cleanup();
  }, true);

  return { start, cleanup, CFG, DURATION: CFG.DURATION,
           setFrozen: v => { frozen = !!v; if (frozen) setCrouch(crouch); last = performance.now(); },
           setTraining: v => { training = !!v; },
           _debug: () => ({ gt, hp, kills, sinceReply, crouch, ended }) };
})();

window.NightShift = NightShift;
