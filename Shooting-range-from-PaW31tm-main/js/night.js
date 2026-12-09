/* ═══════════════════════════════════════════════════════════════
   NIGHT — механика фона «Ночь» (data-bg="night")
   • слой тьмы (canvas #nightDark) поверх мишеней, под ружьём;
   • «налобный фонарь» — узкое пятно света вокруг прицела;
   • каждая пуля/болт/шарик/ракета несёт свет и оставляет тающий след;
   • вспышка света в момент выстрела (по появлению снаряда — работает
     для ВСЕХ оружий без правок в них);
   • далёкие вспышки на горизонте слегка подсвечивают всё поле;
   • ползунок яркости 5–50% и бонус к очкам (+20% при 5% … +0% при 50%).
   Оружия и ульты ничего не знают о фоне — всё живёт здесь.
   Положить: js/night.js  (подключить ПОСЛЕ game.js)
   ═══════════════════════════════════════════════════════════════ */

const NightMode = (() => {

  /* ─── Настройки (крути на глаз) ─── */
  const KEY = 'nightBrightness';
  const MIN = 5, MAX = 50, DEF = 25;       // яркость вне света, %
  const MAX_BONUS = 20;                    // бонус очков при минимуме яркости, %
  const SCALE = 0.5;                       // разрешение слоя тьмы (0.5 = дёшево для FPS)

  const FLASHLIGHT_R = 105;                // радиус фонаря, px
  const FLASHLIGHT_LAG = 0.35;             // 1 = без запаздывания, меньше = плавнее
  const BULLET_R = 42;                     // свет от снаряда
  const BULLET_LIFE = 420;                 // сколько тает след, мс
  const MUZZLE_R = 95;                     // вспышка выстрела
  const MUZZLE_LIFE = 240;
  const MAX_GLOWS = 220;                   // защита от лишней нагрузки

  /* что считаем летящим снарядом */
  const SRC = '.bullet,.cb-bolt-fly,.pb-ball,.pb-drop,.mlrs-rocket,.mlrs-shard';
  /* что светит, пока существует (радиус по классу) */
  const LIVE = [['.mlrs-explosion', 190], ['.cb-pierce', 60],
                 ['.ns-enemy:not(.ns-nvg) .ns-flash', 130], ['.ns-glow', 64], ['.ns-boom', 200]];   /* Night Shift: вспышки, силуэты врагов, взрыв гранаты */

  let range = null, cv = null, ctx = null;
  let raf = 0, bright = DEF;
  let glows = [];
  const seen = new WeakSet();
  let lastMuzzle = 0, lastIdle = 0;
  let flashT = -1e9, flashPeak = 0, nextSky = 0;
  const fl = { x: 0, y: 0, init: false };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const isActive = () => document.body.dataset.bg === 'night';
  
  let override = null, dawn = 0, lastDawnCss = -1;

function setRun(b){ override = b; }
function setDawn(d){
  dawn = clamp(d, 0, 1);
  if (Math.abs(dawn - lastDawnCss) > 0.004 || dawn === 0 || dawn === 1){
    lastDawnCss = dawn;
    const r = document.getElementById('range');
    if (r) r.style.setProperty('--dawn', dawn.toFixed(3));   // небо в CSS светлеет
  }
}
function clearRun(){
  override = null; dawn = 0; lastDawnCss = -1;
  const r = document.getElementById('range');
  if (r) r.style.removeProperty('--dawn');
}

  /* ═══════════ публичное: яркость и бонус ═══════════ */
  function readBright(){
    const v = parseInt(Storage.get(KEY, String(DEF)), 10);
    return clamp(isNaN(v) ? DEF : v, MIN, MAX);
  }
  function bonusFor(b){
    return Math.round((MAX - b) / (MAX - MIN) * MAX_BONUS);   // целое: 50→0, 25→11, 5→20
  }
  function getBonus(){ return (isActive() && override === null) ? bonusFor(bright) : 0; }
  function getBrightness(){ return bright; }

  /* ═══════════ слой тьмы ═══════════ */
  function ensureCanvas(){
    range = document.getElementById('range');
    if (!range) return false;
    if (!cv){
      cv = document.createElement('canvas');
      cv.id = 'nightDark';
      range.appendChild(cv);
      ctx = cv.getContext('2d');
    }
    return true;
  }

  function fit(){
    const w = range.clientWidth, h = range.clientHeight;
    if (!w || !h) return false;
    const cw = Math.max(1, Math.round(w * SCALE)), ch = Math.max(1, Math.round(h * SCALE));
    if (cv.width !== cw || cv.height !== ch){ cv.width = cw; cv.height = ch; }
    return true;
  }

  /* круг света: вырезаем дырку в тьме */
  function light(x, y, r, a){
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0,   'rgba(0,0,0,' + a + ')');
    g.addColorStop(.45, 'rgba(0,0,0,' + (a * .75).toFixed(3) + ')');
    g.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* далёкая вспышка на горизонте */
  function skyFlash(now){
    if (!range) return;
    const d = document.createElement('div');
    d.className = 'night-flash';
    d.style.left = (8 + Math.random() * 84) + '%';
    d.style.top = '51%';
    range.appendChild(d);
    setTimeout(() => d.remove(), 760);
    flashT = now;
    flashPeak = 0.04 + Math.random() * 0.04;       // общая подсветка поля
    nextSky = now + 2500 + Math.random() * 6500;
  }

  function frame(now){
    raf = requestAnimationFrame(frame);
    if (!range || !fit()) return;

    const running = (typeof Game !== 'undefined' && Game.isRunning && Game.isRunning());
    if (!running && now - lastIdle < 400) return;   // в меню рисуем редко
    lastIdle = now;

    if (running && now > nextSky) skyFlash(now);

    const rr = range.getBoundingClientRect();

    /* прицел → фонарь */
    let g = null;
    try { g = Game._internals.getAimGeom(); } catch(e){}
    if (g){
      if (!fl.init){ fl.x = g.tx; fl.y = g.ty; fl.init = true; }
      fl.x += (g.tx - fl.x) * FLASHLIGHT_LAG;
      fl.y += (g.ty - fl.y) * FLASHLIGHT_LAG;
    }

    /* снаряды → вспышка выстрела + тающий след */
    range.querySelectorAll(SRC).forEach(el => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2 - rr.left;
      const y = r.top + r.height / 2 - rr.top;
      if (!seen.has(el)){
        seen.add(el);
        if (now - lastMuzzle > 70){                 // дробь: одна вспышка на залп
          lastMuzzle = now;
          glows.push({ x, y, r: MUZZLE_R, a: .95, t: now, life: MUZZLE_LIFE });
        }
      }
      glows.push({ x, y, r: el.classList.contains('mlrs-rocket') ? 60 : BULLET_R, a: .85, t: now, life: BULLET_LIFE });
    });
    glows = glows.filter(o => now - o.t < o.life);
    if (glows.length > MAX_GLOWS) glows = glows.slice(-MAX_GLOWS);

    /* общая подсветка от далёкой вспышки (затухает за ~450 мс) */
    const boost = flashPeak * Math.max(0, 1 - (now - flashT) / 450);
    const base = (override !== null ? override : bright) / 100;
const vis = Math.min(1, base + (1 - base) * dawn + boost);

    /* рисуем тьму и вырезаем свет */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = 'rgba(2,4,10,' + (1 - vis).toFixed(3) + ')';
    ctx.fillRect(0, 0, cv.width, cv.height);

    ctx.globalCompositeOperation = 'destination-out';
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    if (g) {
  // Основной "фонарь" от прицела
  light(fl.x, fl.y, FLASHLIGHT_R, 1);
  
  // ★ Подсветка оружия
  // g.pivotX / g.pivotY — это точка вращения (рукоять/приклад внизу)
  // g.mx / g.my — это дуло
  light(g.pivotX, g.pivotY, 130, 0.9); // Свет из-под рукояти
  light(g.mx, g.my, 60, 0.6); // Легкий свет на дуле, чтобы ствол выделялся
}

    for (const o of glows) light(o.x, o.y, o.r, o.a * (1 - (now - o.t) / o.life));

    for (const [sel, rad] of LIVE){
      range.querySelectorAll(sel).forEach(el => {
        const r = el.getBoundingClientRect();
        const a = clamp(parseFloat(getComputedStyle(el).opacity) || 1, 0, 1);
        light(r.left + r.width / 2 - rr.left, r.top + r.height / 2 - rr.top, rad, a);
      });
    }

    /* лазер-ульта: подсвечиваем весь луч */
    if (g && document.getElementById('laserBeam')){
      const dx = g.tx - g.mx, dy = g.ty - g.my;
      const len = Math.hypot(dx, dy) || 1;
      for (let d = 0; d <= len; d += 36) light(g.mx + dx / len * d, g.my + dy / len * d, 46, .9);
    }
  }

  function start(){
    if (!ensureCanvas()) return;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function stop(){
    if (raf){ cancelAnimationFrame(raf); raf = 0; }
    glows = [];
    fl.init = false;
    document.querySelectorAll('.night-flash').forEach(e => e.remove());
    if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
  }
  function sync(){ if (isActive()) start(); else stop(); }

  /* ═══════════ ползунок в настройках ═══════════ */
  function renderUI(){
    const slider = document.getElementById('nightSlider');
    const val = document.getElementById('nightVal');
    const pts = document.getElementById('nightPts');
    if (val) val.textContent = bright + '%';
    if (pts) pts.textContent = 'Очки +' + bonusFor(bright) + '%';
    if (slider && +slider.value !== bright) slider.value = bright;
  }

  function initUI(){
    const slider = document.getElementById('nightSlider');
    if (!slider) return;
    slider.min = MIN; slider.max = MAX; slider.step = 1;

    /* тянем ползунок — выбор фона не срабатывает */
    ['click', 'pointerdown', 'touchstart'].forEach(ev =>
      slider.addEventListener(ev, e => e.stopPropagation(), { passive: true }));

    slider.addEventListener('input', () => {
      bright = clamp(parseInt(slider.value, 10) || DEF, MIN, MAX);
      Storage.set(KEY, String(bright));
      renderUI();
    });
    renderUI();
  }

  function init(){
    bright = readBright();
    initUI();
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-bg'] });
    window.addEventListener('resize', () => { if (cv && range) fit(); });
    sync();
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  const api = { isActive, getBonus, getBrightness, setRun, setDawn, clearRun };
  window.NightMode = api;
  return api;
})();
