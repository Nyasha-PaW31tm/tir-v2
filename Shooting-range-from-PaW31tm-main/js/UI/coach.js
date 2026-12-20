/* ═══════════════════════════════════════════════════════════════
   COACH — интерактивное обучение (подсветка элементов + задания)
   ───────────────────────────────────────────────────────────────
   Обучение идёт ВНУТРИ игры: тёмный экран с «дыркой» над нужной
   кнопкой, подсказка-карточка и задание, которое надо выполнить
   (навести, выстрелить, попасть, пригнуться…). Выполнил — само
   переходит дальше.

   Coach.run(id)    → Promise<'play'|'menu'>. Если тема уже пройдена —
                      сразу 'play'. Темы-тренировки (normal, infinite,
                      night) сами запускают тренировочный забег.
   Coach.replay(id) — сбросить «пройдено» (кнопки «❓ Как играть»).
   Coach.seen(id)   — проходил ли.

   Темы: normal, infinite, night, shuler, afk.
   Положить: js/UI/coach.js + styles/coach.css (после minigames.js)
   ═══════════════════════════════════════════════════════════════ */

const Coach = (() => {

  const KEY = id => 'coach_' + id;
  const seen = id => Storage.get(KEY(id), '0') === '1';
  const markSeen = id => Storage.set(KEY(id), '1');
  const replaying = {};
  const fine = () => window.matchMedia && matchMedia('(pointer:fine)').matches;   // ПК: показываем клавиши
  const key = (pc, touch) => fine() ? pc : touch;
  const $ = s => document.querySelector(s);

  /* ═════════════ интерфейс (спотлайт + карточка) ═════════════ */
  let root, hole, bubble, block, els = {};
  let steps = [], idx = 0, ctx = null, loopId = 0, doneAt = 0, entered = false, session = 0;

  function build(){
    if (root) return;
    root = document.createElement('div');
    root.id = 'coach';
    root.className = 'coach hidden';
    root.innerHTML =
      '<div class="coach-block"></div>' +
      '<div class="coach-hole"></div>' +
      '<div class="coach-bubble">' +
        '<div class="cb-head"><span class="cb-step"></span><button type="button" class="cb-skip">Пропустить</button></div>' +
        '<div class="cb-bar"><i></i></div>' +
        '<div class="cb-ico"></div>' +
        '<h3 class="cb-title"></h3>' +
        '<p class="cb-text"></p>' +
        '<div class="cb-task"><span class="cb-chk"></span><span class="cb-task-t"></span></div>' +
        '<div class="cb-btns"></div>' +
      '</div>';
    document.body.appendChild(root);
    hole = root.querySelector('.coach-hole');
    bubble = root.querySelector('.coach-bubble');
    block = root.querySelector('.coach-block');
    els = {
      step: root.querySelector('.cb-step'), skip: root.querySelector('.cb-skip'),
      bar: root.querySelector('.cb-bar i'), ico: root.querySelector('.cb-ico'),
      title: root.querySelector('.cb-title'), text: root.querySelector('.cb-text'),
      task: root.querySelector('.cb-task'), taskT: root.querySelector('.cb-task-t'),
      btns: root.querySelector('.cb-btns')
    };
    els.skip.onclick = () => finish(ctx && ctx.skipResult);
  }

  /* элемент(ы) под подсветку → общий прямоугольник */
  function targetRect(sel){
    if (!sel) return null;
    const list = typeof sel === 'function' ? sel() : document.querySelectorAll(sel);
    const arr = !list ? [] : (list.nodeType ? [list] : Array.from(list));
    let r = null;
    arr.forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) return;
      r = r ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) }
            : { l: b.left, t: b.top, r: b.right, b: b.bottom };
    });
    return r;
  }

  function place(rect, isInfo){
    const H = innerHeight, W = innerWidth, pad = 8;
    if (rect){
      hole.style.display = 'block';
      hole.style.left = (rect.l - pad) + 'px';
      hole.style.top = (rect.t - pad) + 'px';
      hole.style.width = (rect.r - rect.l + pad * 2) + 'px';
      hole.style.height = (rect.b - rect.t + pad * 2) + 'px';
    } else hole.style.display = 'none';
    root.classList.toggle('nohole', !rect);
    root.classList.toggle('info', isInfo);

    const bh = bubble.offsetHeight, gap = 14;
    let top;
    if (!rect){
      top = isInfo ? (H - bh) / 2 : 64;                       // без цели: центр / сверху (не закрываем кнопки)
    } else if (rect.b + gap + bh < H * 0.78 && rect.t < H * 0.5){
      top = rect.b + pad + gap;                               // цель вверху → карточка под ней
    } else if (rect.t - pad - gap - bh > 56){
      top = rect.t - pad - gap - bh;                          // цель внизу → карточка над ней
    } else top = 64;
    top = Math.max(8, Math.min(H - bh - 8, top));
    bubble.style.top = top + 'px';
  }

  /* ═════════════ движок шагов ═════════════ */
  function showStep(){
    const s = steps[idx];
    entered = false; doneAt = 0;
    els.step.textContent = s.final ? '🏁 Готово' : 'Шаг ' + (idx + 1) + ' из ' + steps.length;
    els.bar.style.width = ((idx + 1) / steps.length * 100) + '%';
    els.ico.textContent = s.ico || '';
    els.ico.style.display = s.ico ? 'block' : 'none';
    els.title.textContent = s.title || '';
    els.text.innerHTML = s.text || '';
    els.skip.style.visibility = s.final ? 'hidden' : 'visible';

    const action = typeof s.wait === 'function';
    els.task.classList.toggle('hidden', !s.task);
    els.task.classList.remove('done');
    els.taskT.textContent = s.task || '';
    root.classList.toggle('action', action);

    els.btns.innerHTML = '';
    if (s.final){
      (s.buttons || []).forEach(b => {
        const e = document.createElement('button');
        e.type = 'button'; e.className = 'cb-btn ' + (b.cls || ''); e.textContent = b.t;
        e.onclick = b.fn; els.btns.appendChild(e);
      });
    } else if (!action){
      const e = document.createElement('button');
      e.type = 'button'; e.className = 'cb-btn primary'; e.textContent = s.btn || 'Понятно →';
      e.onclick = nextStep; els.btns.appendChild(e);
    }
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
  }

  function nextStep(){
    const s = steps[idx];
    try { if (s && s.exit) s.exit(ctx); } catch(e){ console.error('[coach]', e); }
    if (idx >= steps.length - 1) return;
    idx++; showStep();
  }

  function tick(){
    loopId = requestAnimationFrame(tick);
    if (!ctx || !steps.length) return;
    const s = steps[idx];
    if (!s) return;
    const action = typeof s.wait === 'function';
    try {
      if (!entered){ entered = true; if (s.enter) s.enter(ctx); }
      if (s.keep) s.keep(ctx);
      place(targetRect(s.sel), !action);
      if (action && !doneAt && s.wait(ctx)){
        doneAt = performance.now();
        els.task.classList.add('done');
        if (s.ok) els.text.innerHTML = s.ok;
      }
      if (doneAt && performance.now() - doneAt > (s.delay || 900)) nextStep();
    } catch(e){ console.error('[coach]', e); }
  }

  function openUI(list, c){
    build();
    steps = list; idx = 0; ctx = c; session++;
    root.classList.remove('hidden');
    document.body.classList.add('coach-on');
    showStep();
    cancelAnimationFrame(loopId);
    loopId = requestAnimationFrame(tick);
  }
  function closeUI(){
    cancelAnimationFrame(loopId); loopId = 0;
    if (root) root.classList.add('hidden');
    document.body.classList.remove('coach-on');
    steps = []; ctx = null;
  }

  let finisher = null;
  function finish(result){ if (finisher) finisher(result); }

  /* ═════════════ темы: тренировка тира (normal / infinite) ═════════════ */
  const ultState = () => { const m = /(\d+)\s*\/\s*(\d+)/.exec(($('#ult') || {}).textContent || ''); return m ? { a: +m[1], b: +m[2] } : { a: 0, b: 5 }; };
  const missState = () => { const m = /(\d+)\s*\/\s*(\d+)/.exec(($('#misses') || {}).textContent || ''); return m ? +m[1] : 0; };
  const T = () => Game._internals.getTargets();
  let lastSpawnTry = 0;
  const keep = (type, n) => {                       // держим на поле n мишеней типа
    const now = performance.now();
    if (now - lastSpawnTry < 350) return;
    lastSpawnTry = now;
    const have = T().filter(t => t.type === type).length;
    if (have < n) Game._devSpawn(type);
  };
  const keepAny = (n) => { if (T().length < n) keep('normal', 99); };

  function coreSteps(mode, c){
    const inf = mode === 'infinite';
    const st = c.st;
    const base = [];

    if (!inf){
      base.push(
        { ico: '🎯', title: 'Добро пожаловать в тир', text: 'За пару минут разберёмся, как тут всё устроено. Это <b>тренировка</b> — очки и рекорд не засчитываются, промахи не страшны.', btn: 'Поехали →' },
        { ico: '👆', title: 'Прицеливание',
          text: key('Двигай <b>мышью</b> по полю — ствол всегда смотрит на курсор.', 'Води <b>пальцем</b> по полю — ствол следует за ним.'),
          task: key('Подвигай мышью по полю', 'Проведи пальцем по полю'),
          ok: 'Отлично, ствол слушается!',
          enter: () => keep('normal', 1), keep: () => keep('normal', 1),
          wait: () => st.moved > 160 },
        { ico: '💥', title: 'Выстрел', sel: '#fire',
          text: 'Кнопка <b>ВЫСТРЕЛ</b> — одним пальцем целишься, другим стреляешь. На ПК: <b>Space</b> (Пробел).',
          task: 'Нажми ВЫСТРЕЛ', ok: 'Бах! Теперь попадём.',
          keep: () => keep('normal', 1),
          wait: () => st.shots >= 1 },
        { ico: '🎯', title: 'Попади в мишень', sel: () => document.querySelectorAll('.target'),
          text: 'Наведи ствол на мишень и стреляй. За попадание — очки.',
          task: 'Попади по мишени', ok: 'Есть попадание!',
          enter: () => { st.score0 = Game._internals.getScore(); },
          keep: () => keep('normal', 1),
          wait: () => Game._internals.getScore() > st.score0 },
        { ico: '🔥', title: 'Комбо', sel: '#comboBlock',
          text: 'Каждое попадание <b>подряд</b> увеличивает множитель очков. <b>Промах сбрасывает комбо</b> — не пали наугад.',
          task: 'Попади 3 раза подряд', ok: 'Комбо растёт — это и есть главный источник очков.',
          keep: () => keep('normal', 3),
          wait: () => Game._internals.getCombo() >= 3 },
        { ico: '🎪', title: 'Виды мишеней',
          text: '<b>Быстрые</b> бегают по линии. <b>Бронированные</b> держат 2 попадания. <b>Манёвренные</b> дёргаются и перепрыгивают на другую линию. <b>Золотые</b> — самые дорогие.',
          btn: 'Показать →',
          enter: () => { T().slice().forEach(t => Game._internals.removeTarget(t)); ['fast', 'armored', 'maneuver', 'gold'].forEach((tp, i) => setTimeout(() => Game._devSpawn(tp), 80 + i * 120)); } },
        { ico: '🧹', title: 'Зачистка', sel: () => document.querySelectorAll('.target'),
          text: 'Сбей <b>все</b> мишени на поле. Бронированную придётся бить дважды.',
          task: 'Сбей все мишени', ok: 'Чисто!',
          wait: () => T().length === 0, delay: 700 },
        { ico: '⚡', title: 'Ультимейт', sel: '#ultBlock',
          text: 'Попадания копят шкалу <b>ULT</b>. Когда она заполнена — можно выпустить залп ×3.',
          task: 'Накопи ULT — попадай по мишеням', ok: 'ULT готова!',
          keep: () => keepAny(3),
          wait: () => { const u = ultState(); return u.a >= u.b; }, delay: 700 },
        { ico: '🚀', title: 'Залп!', sel: '#ultimate',
          text: 'Нажми <b>ULT</b> — выпустится залп по мишеням. На ПК: клавиша <b>E</b>.',
          task: 'Нажми ULT', ok: 'Вот это залп!',
          keep: () => keepAny(3),
          wait: () => window._ultJustFired || ultState().a === 0, delay: 1400 },
        { ico: '⏸', title: 'Пауза', sel: '#pauseBtn',
          text: 'Эта кнопка ставит игру на паузу. Там же — громкость и выход в меню.', btn: 'Ясно →' },
        { final: true, ico: '🏁', title: 'Обучение пройдено!',
          text: 'Цель обычного режима — <b>10 000 очков</b>. На ПК: <b>Space</b> — выстрел, <b>E</b> — ульта. Перед забегом можно включить лазерный указатель и реализм. Удачи!',
          buttons: [
            { t: '▶ Начать забег', cls: 'primary', fn: () => finish('play') },
            { t: '↻ Пройти ещё раз', cls: 'ghost', fn: () => finish('again') },
            { t: 'В меню', cls: 'text', fn: () => finish('menu') }
          ] }
      );
    } else {
      base.push(
        { ico: '♾', title: 'Бесконечный режим', text: 'Здесь нет победы по очкам: играй, пока не кончатся <b>промахи</b>. Цель — побить свой рекорд.', btn: 'Дальше →',
          enter: () => keep('normal', 1) },
        { ico: '❌', title: 'Счётчик промахов', sel: '#missesBlock',
          text: 'Каждый выстрел <b>мимо</b> — один промах. На <b>8/8</b> забег заканчивается.',
          task: 'Выстрели мимо мишени', ok: 'Промах засчитан — комбо сбросилось.',
          keep: () => keep('normal', 1),
          wait: () => missState() >= 1 },
        { ico: '🏆', title: 'Рекорд', sel: '.score',
          text: 'Когда очки обгоняют твой личный рекорд, счёт <b>загорается золотым</b>. Держи комбо и целься аккуратно.',
          btn: 'Понятно →' },
        { final: true, ico: '🏁', title: 'Готов к бесконечному!',
          text: 'Помни: <b>8 промахов</b> — и конец. Беречь комбо важнее, чем стрелять быстро.',
          buttons: [
            { t: '▶ Начать забег', cls: 'primary', fn: () => finish('play') },
            { t: '↻ Пройти ещё раз', cls: 'ghost', fn: () => finish('again') },
            { t: 'В меню', cls: 'text', fn: () => finish('menu') }
          ] }
      );
    }
    return base;
  }

  function runCore(id){
    return new Promise(resolve => {
      const prev = {
        ult: Storage.getActiveUlt(), inf: Storage.isInfiniteMode(),
        laser: Storage.isLaserEnabled(), real: Storage.isRealismEnabled()
      };
      const st = { shots: 0, moved: 0, score0: 0 };
      const range = document.getElementById('range');
      let lx = null, ly = null;
      const mv = e => { if (lx !== null) st.moved += Math.hypot(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; };
      const up = () => { lx = ly = null; };
      range.addEventListener('pointermove', mv);
      range.addEventListener('pointerup', up);

      Storage.setActiveUlt('classic'); Storage.setInfiniteMode(id === 'infinite');
      Storage.setLaserEnabled(false); Storage.setRealismEnabled(false);

      let over = false;
      const cleanup = result => {
        if (over) return; over = true;
        range.removeEventListener('pointermove', mv);
        range.removeEventListener('pointerup', up);
        closeUI();
        const mg = window._miniGame;
        if (mg) mg.onExit = () => {};
        if (Game.isRunning()) Game.exitToMenu();
        window._miniGame = null;
        Storage.setActiveUlt(prev.ult); Storage.setInfiniteMode(prev.inf);
        Storage.setLaserEnabled(prev.laser); Storage.setRealismEnabled(prev.real);
        finisher = null;
        resolve(result);
      };
      finisher = r => {
        if (r === 'again'){ cleanup('again'); return; }
        markSeen(id); cleanup(r === 'menu' ? 'menu' : 'play');
      };

      window._miniGame = { id: 'tutorial', noSpawn: true, onFire(){ st.shots++; }, onEnd(){}, onExit(){ finisher && finisher('menu'); } };
      if (typeof Menu !== 'undefined' && Menu.hideMenu) Menu.hideMenu();
      Game.start();
      const c = { st, skipResult: replaying[id] ? 'menu' : 'play' };
      openUI(coreSteps(id, c), c);
    }).then(r => r === 'again' ? runCore(id) : r);
  }

  /* ═════════════ тема: Ночная смена (тренировка в самой смене) ═════════════ */
  function runNight(){
    return new Promise(resolve => {
      const dbg = () => NightShift._debug();
      const enemy = () => document.querySelector('.ns-enemy');
      const flags = {};
      let over = false;
      const cleanup = result => {
        if (over) return; over = true;
        closeUI();
        try { NightShift.setTraining(false); NightShift.setFrozen(false); } catch(e){}
        if (Game.isRunning()) Game.exitToMenu();
        finisher = null;
        resolve(result);
      };
      finisher = r => {
        if (r === 'again'){ cleanup('again'); return; }
        markSeen('night'); cleanup(r === 'menu' ? 'menu' : 'play');
      };
      NightShift.start();
      NightShift.setFrozen(true);
      NightShift.setTraining(true);

      const list = [
        { ico: '🌙', title: 'Ночная смена', sel: '#nightHud',
          text: 'Ты в окопе. Нужно <b>продержаться 5 минут до рассвета</b>. Полоса — сколько ночи прошло, справа — сколько осталось.',
          enter: () => NightShift.setFrozen(true), btn: 'Дальше →' },
        { ico: '❤', title: 'Здоровье', sel: '#nsHp',
          text: 'Твои <b>100 ХП</b>. Попадания врагов отнимают их — на нуле смена провалена. В тренировке ХП не тратится.', btn: 'Дальше →' },
        { ico: '🔦', title: 'Темнота',
          text: 'Ночью видно только вокруг прицела, пуль и вспышек. <b>Стреляй — выстрелы освещают местность.</b> К рассвету светлеет.', btn: 'Дальше →' },
        { ico: '🧎', title: 'Пригнуться', sel: '#nsCrouch',
          text: 'Зажми и держи <b>ПРИГНУТЬСЯ</b> — пули летят над головой. В приседе стрелять нельзя. На ПК: удерживай <b>C</b> или <b>↓</b>.',
          task: 'Зажми ПРИГНУТЬСЯ', ok: 'Так и прячутся от пуль. Отпусти кнопку.',
          wait: () => dbg().crouch, delay: 1100 },
        { ico: '🎯', title: 'Первый враг', sel: () => document.querySelectorAll('.ns-enemy'),
          text: 'Появился солдат! Наведи ствол и стреляй. Бронированные и в жилетах держат больше одного попадания.',
          task: 'Убей врага', ok: 'Минус один!',
          enter: () => { flags.kills0 = dbg().kills; NightShift.setFrozen(false); },
          wait: () => dbg().kills > flags.kills0, delay: 700 },
        { ico: '⚠️', title: 'Следи за врагами',
          text: 'Враг <b>краснеет и вспыхивает стволом</b> перед выстрелом. Это твой шанс пригнуться или убить первым.',
          task: 'Дождись, пока враг прицелится…',
          enter: () => NightShift.setFrozen(false),
          wait: () => !!document.querySelector('.ns-enemy.ns-tele'), delay: 50 },
        { ico: '🛡', title: 'Он целится!', sel: () => document.querySelectorAll('.ns-enemy.ns-tele'),
          text: 'Красный — <b>сейчас выстрелит</b>! Зажми <b>ПРИГНУТЬСЯ</b> (на ПК: <b>C</b> или <b>↓</b>).',
          task: 'Пригнись!', ok: 'Пуля прошла над головой.',
          enter: () => NightShift.setFrozen(true),
          wait: () => dbg().crouch, delay: 700 },
        { ico: '✋', title: 'Отпусти кнопку', sel: '#nsCrouch',
          text: 'В приседе стрелять нельзя — вставай и отвечай огнём.',
          task: 'Отпусти ПРИГНУТЬСЯ', enter: () => NightShift.setFrozen(false),
          wait: () => !dbg().crouch, delay: 400 },
        { ico: '🥽', title: 'Враги с ПНВ',
          text: 'У некоторых на глазах <b>4 зелёных круга</b> — это ПНВ. Они <b>не подсвечены в темноте</b>, и их вспышки тоже. Видны только трассеры — ищи по линиям огня.',
          enter: () => NightShift.setFrozen(true), btn: 'Дальше →' },
        { ico: '💣', title: 'Гранаты',
          text: 'Если долго не отвечать огнём, начнётся <b>давление</b>: враги бросают гранаты. Приседание от гранаты <b>не спасает</b> — убей бросающего во время замаха, и бросок сорван.',
          btn: 'Понятно →' },
        { final: true, ico: '🌅', title: 'Готов к смене!',
          text: 'Дожить до рассвета — награда: фон «Ночь». На ПК: <b>C</b> / <b>↓</b> — пригнуться, клик — выстрел. Начинаем настоящую смену?',
          buttons: [
            { t: '🌙 Начать смену', cls: 'primary', fn: () => finish('play') },
            { t: '↻ Пройти ещё раз', cls: 'ghost', fn: () => finish('again') },
            { t: 'В меню', cls: 'text', fn: () => finish('menu') }
          ] }
      ];
      openUI(list, { skipResult: replaying.night ? 'menu' : 'play' });
    }).then(r => r === 'again' ? runNight() : r);
  }

  /* ═════════════ темы поверх готового экрана: Шулер / Радио ═════════════ */
  function runOverlay(id, list, onLeave){
    return new Promise(resolve => {
      let over = false;
      const end = result => {
        if (over) return; over = true;
        if (ctx && ctx.h) document.removeEventListener('click', ctx.h, true);
        closeUI(); finisher = null;
        if (result === 'menu' && onLeave) onLeave();
        resolve(result);
      };
      finisher = r => { if (r === 'again'){ end('again'); return; } markSeen(id); end(r === 'menu' ? 'menu' : 'play'); };
      const c = { skipResult: 'play' };
      setTimeout(() => openUI(list, c), 350);
    }).then(r => r === 'again' ? runOverlay(id, list, onLeave) : r);
  }

  const finalBtns = (playLabel) => [
    { t: playLabel, cls: 'primary', fn: () => finish('play') },
    { t: '↻ Ещё раз', cls: 'ghost', fn: () => finish('again') }
  ];

  function shulerSteps(){
    const hand = () => document.querySelectorAll('#sh-hand .sh-card').length;
    const flags = {};
    return [
      { ico: '🃏', title: 'Карточный Шулер', text: 'Играем в стиле «УНО» против Дилера. Нужно <b>первым избавиться от всех карт</b>.', btn: 'Дальше →' },
      { ico: '🎩', title: 'Дилер', sel: '#sh-opp', text: 'Это соперник. Число на значке — сколько карт у него осталось.', btn: 'Дальше →' },
      { ico: '♻️', title: 'Стол', sel: '#sh-mid', text: 'Справа — верхняя карта сброса и <b>цвет</b>, который сейчас в игре. Слева — колода.', btn: 'Дальше →' },
      { ico: '✋', title: 'Твои карты', sel: '#sh-hand', text: 'Подсвечены те карты, которые можно сыграть: <b>того же цвета</b> или с <b>таким же числом/значком</b>.', btn: 'Дальше →' },
      { ico: '👆', title: 'Твой ход', sel: '#sh-hand',
        text: 'Дождись своего хода и нажми на подсвеченную карту. Если подходящих нет — нажми на колоду.',
        task: 'Сыграй карту или возьми из колоды', ok: 'Ход сделан!',
        enter: () => { flags.n = hand(); flags.t = Date.now(); },
        wait: () => hand() !== flags.n && Date.now() - flags.t > 400, delay: 1200 },
      { ico: '✨', title: 'Особые карты',
        text: '<b>Пропуск</b> — соперник пропускает ход. <b>Разворот</b> — меняет направление. <b>+2</b> — соперник берёт 2 карты (можно перебить своим +2). <b>Дикая</b> — выбираешь цвет. <b>+4</b> — цвет и 4 карты сопернику.', btn: 'Дальше →' },
      { final: true, ico: '📣', title: 'И главное — УНО!',
        text: 'Когда у тебя останется <b>одна карта</b>, появится кнопка <b>УНО!</b> — нажми её. Удачи за столом!',
        buttons: [{ t: '🃏 Играть', cls: 'primary', fn: () => finish('play') }, { t: '↻ Ещё раз', cls: 'ghost', fn: () => finish('again') }] }
    ];
  }

  function afkSteps(){
    return [
      { ico: '📻', title: 'Комната Отдыха', text: 'Тут нет очков и монет — просто расслабься. Радио играет само, а его можно настроить.', btn: 'Покажи →' },
      { ico: '⏻', title: 'Питание', sel: '[data-a="pow"]', text: 'Средняя кнопка включает и выключает радио.', btn: 'Дальше →' },
      { ico: '📡', title: 'Станции', sel: '[data-a="prev"],[data-a="next"]', text: '<b>◀ ▶</b> переключают станции: lo-fi, джаз, дождь и другие.',
        task: 'Нажми ◀ или ▶', ok: 'Другая волна!',
        enter: c => { c.hit = false; c.h = e => { if (e.target.closest && e.target.closest('[data-a="prev"],[data-a="next"]')) c.hit = true; }; document.addEventListener('click', c.h, true); },
        exit: c => { document.removeEventListener('click', c.h, true); },
        wait: c => c.hit, delay: 700 },
      { ico: '🔊', title: 'Громкость', sel: '[data-a="vd"],[data-a="vu"]', text: '<b>−</b> и <b>+</b> меняют громкость.', btn: 'Дальше →' },
      { final: true, ico: '☕', title: 'Хорошего отдыха', text: 'Выйти можно кнопкой назад вверху.',
        buttons: [{ t: 'Остаться', cls: 'primary', fn: () => finish('play') }, { t: '↻ Ещё раз', cls: 'ghost', fn: () => finish('again') }] }
    ];
  }

  function az5Steps(){
    const setPaused = v => { try { const w = window.AZ5 && AZ5.debug && AZ5.debug.world && AZ5.debug.world(); if (w && !w.end) w.paused = v; } catch(e){} };
    return [
      { ico: '☢️', title: 'AZ-5',
        enter: () => setPaused(true),
        text: 'Ты в закрытом подземном комплексе. Цель — дойти до боеголовки <b>«Альфа»</b> или выбраться через лифты <b>Gate A / Gate B</b>.',
        btn: 'Дальше →' },
      { ico: '🎮', title: 'Управление и бой',
        text: 'Движение: <b>WASD</b> (или левый джойстик), <b>Shift</b> — бег. Стрельба, перезарядка (<b>R</b>), действие (<b>E</b>), смена оружия (<b>Q</b>).',
        btn: 'Дальше →' },
      { ico: '🧰', title: 'Карты и снаряжение',
        text: 'Обыскивай столы и шкафы за ключ-картами (<b>L1–L3</b>), патронами и записками. В оружейной (<b>L2</b>) ждут <b>MP-5</b> и броня. Аптечки при полном HP уходят в резерв (<b>+</b> / <b>H</b>), адреналин (<b>⚡</b> / <b>G</b>) даёт скорость и плавный реген.',
        btn: 'Дальше →' },
      { ico: '⚠️', title: 'Угрозы комплекса',
        text: 'Охрана и камеры поднимают тревогу и вызывают <b>Epsilon-11</b>. Без подкрепления после их гибели запустится необратимая <b>«Мёртвая Рука»</b> (90 с). Через 15 минут начнётся стерилизация <b>ЗЛС</b> газом.',
        btn: 'Дальше →' },
      { final: true, ico: '🚪', title: 'Удачи в комплексе',
        exit: () => setPaused(false),
        text: 'Повторить обучение можно кнопкой <b>«❓ Как играть»</b> на карточке AZ-5.',
        buttons: [
          { t: '☢️ Играть', cls: 'primary', fn: () => { setPaused(false); finish('play'); } },
          { t: '↻ Ещё раз', cls: 'ghost', fn: () => finish('again') }
        ] }
    ];
  }

  /* ═════════════ публичное API ═════════════ */
  function run(id){
    const replay = !!replaying[id];
    if (seen(id) && !replay) return Promise.resolve('play');
    if (finisher) return Promise.resolve('play');                    // уже идёт обучение
    let p;
    if (id === 'normal' || id === 'infinite') p = runCore(id);
    else if (id === 'night') p = runNight();
    else if (id === 'shuler') p = runOverlay('shuler', shulerSteps(), () => { try { ShulerUI.close(); } catch(e){} });
    else if (id === 'afk') p = runOverlay('afk', afkSteps(), () => { try { AfkRoom.close(); } catch(e){} });
    else if (id === 'az5') p = runOverlay('az5', az5Steps(), () => { try { const w = window.AZ5 && AZ5.debug && AZ5.debug.world && AZ5.debug.world(); if (w && !w.end) w.paused = false; } catch(e){} });
    else return Promise.resolve('play');
    return p.then(r => { delete replaying[id]; return r; });
  }

  function replay(id){ replaying[id] = true; }
  const has = id => ['normal', 'infinite', 'night', 'shuler', 'afk', 'az5'].indexOf(id) >= 0;

  return { run, replay, seen, has };
})();

window.Coach = Coach;
