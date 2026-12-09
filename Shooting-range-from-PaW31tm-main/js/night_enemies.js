/* ═══════════════════════════════════════════════════════════════
   NIGHT ENEMIES — враги режима «Ночная смена»
   ───────────────────────────────────────────────────────────────
   • Враг = обычная цель Game (targets) + своя CSS-модель, поэтому
     дробовик, арбалет, краскопульт, ульты попадают по нему штатно.
   • Три линии = три .lane игры: 0 — дальняя, 1 — средняя, 2 — ближняя.
   • Ствол каждого врага КАЖДЫЙ КАДР поворачивается на нижний центр
     экрана (там наше оружие), даже когда враг движется.
   • Оружие врага: pistol (1 выстрел), akc (очередь из 3), shotgun
     (залп, любит ближнюю), paint (краска, любит дальнюю).
   • Бронежилет (+1 ХП) может быть у любого врага.
   • ПНВ (nvgChance) может быть у любого: без .ns-glow и без света от вспышки
     (night.js исключает .ns-nvg), видны только трассеры. ХП не даёт.
   • Все таймеры — в «игровом» времени gt из night_shift.js (пауза и
     финиш их останавливают). setTimeout не используется.
   Баланс — в NightShift.CFG.ENEMY.
   Порядок подключения: night.js → night_shift.js → night_enemies.js
   Положить: js/night_enemies.js
   ═══════════════════════════════════════════════════════════════ */

const NightEnemies = (() => {

  const FS = [11, 13.5, 17];                         // размер модели по линии (px): дальняя … ближняя
  const SPEED_K = [0.6, 0.8, 1];                     // дальние двигаются медленнее
  const GUN_LEN = { pistol: 1.5, akc: 2.9, shotgun: 2.8, paint: 2.1 };   // em от плеча до дула
  const SHOULDER_EM = 2.3;                           // высота плеча от верха модели, em
  const PELLETS = 5;

  let list = [];                                     // { t, el, arm, flash, pips, weapon, lane, vest, baseHp, ... }
  let fxList = [];                                   // { el, until }
  let nextSpawn = 0;
  let gen = 0;                                       // поколение: clear() посреди апдейта (смерть игрока) останавливает его

  const C = () => NightShift.CFG.ENEMY;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rangeEl = () => document.getElementById('range');

  /* ─── выбор оружия по линии ─── */
  function pickWeapon(lane){
    const W = C().weights;
    let sum = 0;
    for (const k in W) sum += W[k][lane];
    let r = Math.random() * sum;
    for (const k in W){ r -= W[k][lane]; if (r <= 0) return k; }
    return 'pistol';
  }

  /* ─── модель ─── */
  function buildEl(e){
    const el = document.createElement('div');
    el.className = 'target ns-enemy ns-l' + e.lane + ' ns-' + e.weapon +
      (e.heavy ? ' ns-heavy' : '') + (e.vest ? ' ns-vested' : '') + (e.nvg ? ' ns-nvg' : '') + ' ns-appear';
    el.style.fontSize = FS[e.lane] + 'px';
    el.innerHTML =
      (e.nvg ? '' : '<i class="ns-glow"></i>') +      // ПНВ: нет светящегося силуэта — в темноте не виден
      '<i class="ns-helm"></i><i class="ns-face"></i>' +
      (e.nvg ? '<span class="ns-nvg-eyes"><i></i><i></i><i></i><i></i></span>' : '') +
      '<i class="ns-vest"></i>' +
      '<div class="ns-arm"><div class="ns-gun"><i class="ns-flash"></i></div></div>' +
      '<span class="ns-bomb">💣</span>' +
      '<div class="ns-pips"></div>';
    e.arm = el.querySelector('.ns-arm');
    e.flash = el.querySelector('.ns-flash');
    e.pips = el.querySelector('.ns-pips');
    e.flash.addEventListener('animationend', () => e.flash.classList.remove('on'));
    el.addEventListener('animationend', ev => { if (ev.animationName === 'nsAppear') el.classList.remove('ns-appear'); });
    return el;
  }

  function renderPips(e){
    if (e.maxHp <= 1){ e.pips.innerHTML = ''; return; }
    let h = '';
    for (let i = 0; i < e.t.hp; i++){
      h += '<b' + (e.vest && i >= e.baseHp ? ' class="v"' : '') + '></b>';
    }
    e.pips.innerHTML = h;
  }

  /* ─── появление ─── */
  function spawn(gt, env){
    const cfg = C();
    const lanes = [0, 1, 2].filter(l => list.filter(x => x.lane === l).length < cfg.perLane);
    if (!lanes.length) return false;
    const lane = lanes[Math.floor(Math.random() * lanes.length)];

    const e = {
      lane,
      weapon: pickWeapon(lane),
      heavy: Math.random() < cfg.heavyChance,
      vest: Math.random() < cfg.vestChance,
      nvg: Math.random() < cfg.nvgChance,
      state: 'idle', until: 0, shotAt: 0, burstLeft: 0, flip: 1,
      nextAt: gt + rnd(cfg.firstAttackMs[0], cfg.firstAttackMs[1])
    };
    e.baseHp = e.heavy ? 2 : 1;
    e.maxHp = e.baseHp + (e.vest ? 1 : 0);

    const moving = Math.random() < cfg.moveChance;
    const dir = Math.random() < .5 ? 1 : -1;
    const t = {
      lane, x: 12 + Math.random() * 76, y: 50, hp: e.maxHp, el: null,
      dx: moving ? dir * rnd(cfg.speed[0], cfg.speed[1]) * SPEED_K[lane] : 0,
      enemy: e
    };
    e.t = t;
    e.el = t.el = buildEl(e);
    e.el.style.left = t.x + '%';
    e.el.style.top = t.y + '%';
    e.lastHp = t.hp;
    renderPips(e);

    Game._internals.addEnemyTarget(t);
    list.push(e);
    env.onSpawn();
    return true;
  }

  /* ─── геометрия ─── */
  function shoulder(e, rr){
    const r = e.el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - rr.left, y: r.top + FS[e.lane] * SHOULDER_EM - rr.top };
  }
  function tipPos(e, rr){
    const s = shoulder(e, rr);
    const L = GUN_LEN[e.weapon] * FS[e.lane];
    return { x: s.x + Math.cos(e.ang) * L, y: s.y + Math.sin(e.ang) * L };
  }
  function handPos(e){
    const rr = rangeEl().getBoundingClientRect();
    return shoulder(e, rr);
  }

  /* ─── эффекты (живут в игровом времени) ─── */
  /* fx(el, ms) — для вызова из night_shift.js: срок отсчитывается с ближайшего апдейта */
  function fx(el, ms){ fxList.push({ el, dur: ms, until: null }); }
  function pushFx(el, gt, ms){ fxList.push({ el, dur: ms, until: gt + ms }); }

  function tracer(from, to, cls, color){
    const dx = to.x - from.x, dy = to.y - from.y;
    const d = document.createElement('div');
    d.className = 'ns-shot ' + (cls || '');
    d.style.left = from.x + 'px';
    d.style.top = from.y + 'px';
    d.style.width = Math.hypot(dx, dy) + 'px';
    d.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
    if (color) d.style.setProperty('--c', color);
    rangeEl().appendChild(d);
    return d;
  }

  /* ─── звук выстрела врага ─── */
  function fireSound(weapon){
    try {
      const I = Game._internals;
      if (weapon === 'akc') I.playSfx('shotAkc');
      else if (weapon === 'shotgun') I.playSfx('shotgun');
      else if (weapon === 'paint'){ if (typeof WeaponFX !== 'undefined') WeaponFX.sfx.pop(); }
      else I.playSfx('shot');
    } catch(err){}
  }

  /* ─── один выстрел врага ─── */
  function shoot(e, gt, env, rr){
    const g = gen;
    const outcome = env.resolveShot(e.weapon);          // 'hit' | 'dodged' | 'miss'
    if (g !== gen) return false;                        // выстрел убил игрока — режим уже очищен
    const tip = tipPos(e, rr);
    const P = env.P;
    const color = e.weapon === 'paint'
      ? 'hsl(' + Math.floor(Math.random() * 360) + ',85%,58%)' : null;

    const n = e.weapon === 'shotgun' ? PELLETS : 1;
    for (let i = 0; i < n; i++){
      let end;
      if (outcome === 'hit'){
        end = { x: P.x + rnd(-14, 14) * (n > 1 ? 1.6 : 1), y: P.y - rnd(0, 26) };
      } else if (outcome === 'dodged'){
        end = { x: P.x + rnd(-26, 26), y: P.y - rnd(70, 110) };           // свистит над головой
      } else {
        const side = Math.random() < .5 ? -1 : 1;
        end = { x: P.x + side * rnd(45, 95), y: P.y - rnd(0, 40) };
      }
      const el = tracer(tip, end, 'w-' + e.weapon, color);
      pushFx(el, gt, 190);
    }

    e.flash.classList.remove('on'); void e.flash.offsetWidth; e.flash.classList.add('on');
    e.el.classList.remove('ns-kick'); void e.el.offsetWidth; e.el.classList.add('ns-kick');
    fireSound(e.weapon);
    return true;
  }

  function scheduleNext(e, gt, env){
    const cfg = C();
    const iv = cfg.interval[e.weapon];
    let ms = rnd(iv[0], iv[1]);
    if (e.weapon === 'akc' && env.pressure) ms *= NightShift.CFG.AFK.akcIntervalMul;   // давление: АКС чаще
    e.nextAt = gt + ms;
  }

  /* ─── броски гранат (управляет night_shift.js) ─── */
  function pickThrower(P){
    const rr = rangeEl().getBoundingClientRect();
    let best = null, bd = -1;
    for (const e of list){
      if (e.state !== 'idle' && e.state !== 'tele') continue;
      const r = e.el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - rr.left - P.x, r.top + r.height / 2 - rr.top - P.y);
      if (d > bd){ bd = d; best = e; }
    }
    return best;
  }
  function startThrow(e){
    e.state = 'throw';
    e.burstLeft = 0;
    e.el.classList.remove('ns-tele');
    e.el.classList.add('ns-throwing');
  }
  function endThrow(e, gt){
    e.state = 'idle';
    e.el.classList.remove('ns-throwing');
    e.nextAt = gt + rnd(1200, 2400);
  }
  function isAlive(e){ return list.indexOf(e) >= 0; }

  /* ─── главный апдейт ─── */
  function update(gt, env){
    const range = rangeEl();
    if (!range) return;
    const rr = range.getBoundingClientRect();
    const cfg = C();
    const tg = Game._internals.getTargets();
    const g0 = gen;

    /* эффекты */
    for (let i = fxList.length - 1; i >= 0; i--){
      const f = fxList[i];
      if (f.until === null) f.until = gt + f.dur;
      if (gt >= f.until){ f.el.remove(); fxList.splice(i, 1); }
    }

    /* спавн */
    if (gt >= nextSpawn){
      if (list.length < cfg.maxAlive && spawn(gt, env)){
        nextSpawn = gt + cfg.spawnMs;
      } else {
        nextSpawn = gt + 300;
      }
    }
    if (list.length === 0 && nextSpawn - gt > 500) nextSpawn = gt + 500;   // не оставляем поле пустым

    for (let i = list.length - 1; i >= 0; i--){
      if (g0 !== gen) return;
      const e = list[i];
      if (!e) continue;

      /* убит игроком (Game сам снял цель) */
      if (tg.indexOf(e.t) < 0){
        list.splice(i, 1);
        if (e.t.hp <= 0) env.onKilled(e);
        continue;
      }

      /* изменение ХП: попадание, слом жилета */
      if (e.t.hp !== e.lastHp){
        if (e.t.hp < e.lastHp){
          env.onDamaged(e);
          e.el.classList.remove('ns-hit'); void e.el.offsetWidth; e.el.classList.add('ns-hit');
          if (e.vest && e.t.hp <= e.baseHp){
            e.vest = false;
            e.el.classList.remove('ns-vested');
            e.el.classList.add('ns-vest-broken');
          }
        }
        e.lastHp = e.t.hp;
        renderPips(e);
      }

      /* прицеливание: ствол всегда на нижний центр экрана */
      const s = shoulder(e, rr);
      const throwing = e.state === 'throw';
      e.ang = Math.atan2(env.P.y - s.y, env.P.x - s.x);
      let deg = e.ang * 180 / Math.PI;
      e.flip = Math.abs(deg) > 90 ? -1 : 1;
      if (throwing) deg = -100;                                     // рука поднята для броска
      e.arm.style.transform = 'rotate(' + deg.toFixed(1) + 'deg) scaleY(' + (throwing ? 1 : e.flip) + ')';

      /* атака */
      if (e.state === 'idle'){
        if (gt >= e.nextAt){
          e.state = 'tele';
          e.until = gt + cfg.teleMs[e.weapon];
          e.el.classList.add('ns-tele');
        }
      } else if (e.state === 'tele'){
        if (gt >= e.until){
          e.state = 'fire';
          e.el.classList.remove('ns-tele');
          e.burstLeft = e.weapon === 'akc' ? 3 : 1;
          e.shotAt = gt;
        }
      }
      if (e.state === 'fire' && gt >= e.shotAt){
        if (!shoot(e, gt, env, rr)) return;
        e.burstLeft--;
        if (e.burstLeft <= 0){
          e.state = 'idle';
          scheduleNext(e, gt, env);
        } else {
          e.shotAt = gt + cfg.burstGapMs;
        }
      }
    }
  }

  /* ─── сброс / очистка ─── */
  function clear(){
    gen++;
    const I = Game._internals;
    const tg = I.getTargets();
    for (const e of list){
      if (tg.indexOf(e.t) >= 0) I.removeTarget(e.t);
      else if (e.el && e.el.parentNode) e.el.remove();
    }
    list = [];
    fxList.forEach(f => f.el.remove());
    fxList = [];
    document.querySelectorAll('.ns-shot,.ns-grenade,.ns-boom').forEach(n => n.remove());
  }
  function reset(){
    clear();
    nextSpawn = C().firstSpawnMs;
  }

  return { update, reset, clear, pickThrower, startThrow, endThrow, isAlive, handPos, fx, list: () => list.slice() };
})();

window.NightEnemies = NightEnemies;
