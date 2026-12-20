/* ═══════════════════════════════════════════════════════════════
   АФК-комната (мини-игра). Зависит от lounge_radio.js (подключить раньше).
   AfkRoom.open()  — войти (радио включается само)
   AfkRoom.close() — выйти (радио выключается)
   События на document: 'afk:open', 'afk:closed'.

   Человек сидит в профиль, лицом к радио. Правая рука — двухзвенный
   манипулятор (IK): каждый кадр считаем локоть по положению запястья,
   поэтому кружка всегда в руке и никогда не переворачивается.
   ═══════════════════════════════════════════════════════════════ */

const AfkRoom = (() => {
  'use strict';

  const STATUS = { off:'выключено', connecting:'ловим волну…', playing:'в эфире', error:'нет сигнала' };
  const hasRadio = () => typeof LoungeRadio !== 'undefined';
  let root = null, isOpen = false;
  const els = {};

  const btn = (a, x, y, label, glyph) =>
    `<g class="afk-btn" data-a="${a}" role="button" tabindex="0" aria-label="${label}">` +
    `<circle cx="${x}" cy="${y}" r="17" fill="transparent"/><circle class="face" cx="${x}" cy="${y}" r="11"/>${glyph}</g>`;
  const txt = (x, y, t) => `<text x="${x}" y="${y + 4}" text-anchor="middle">${t}</text>`;
  const power = (x, y) => `<path d="M${x - 4} ${y - 3}A5.5 5.5 0 1 0 ${x + 4} ${y - 3}M${x} ${y - 7}V${y}"/>`;

  function sceneSVG(){
    const stripes = 'M30 0V640M90 0V640M150 0V640M210 0V640M270 0V640M330 0V640M390 0V640M450 0V640M510 0V640M570 0V640';
    let pips = '', grille = '';
    for (let i = 0; i < 10; i++) pips += `<rect class="afk-pip" data-i="${i}" x="${358 + i * 11}" y="552" width="7" height="9" rx="1.5"/>`;
    for (let y = 570; y <= 592; y += 6) grille += `M358 ${y}H440`;

    return `
<svg viewBox="0 0 600 800" role="img" aria-label="Комната: человек в кресле пьёт какао и слушает радио">
 <defs>
  <mask id="afk-hole"><rect width="600" height="800" fill="#fff"/><rect x="70" y="70" width="460" height="330" fill="#000"/></mask>
  <radialGradient id="afk-vig" cx="50%" cy="62%" r="75%">
    <stop offset=".45" stop-color="#07050b" stop-opacity="0"/><stop offset="1" stop-color="#07050b" stop-opacity=".62"/></radialGradient>
  <radialGradient id="afk-glow"><stop offset="0" stop-color="#ffb867" stop-opacity=".55"/><stop offset="1" stop-color="#ffb867" stop-opacity="0"/></radialGradient>
  <clipPath id="afk-torso"><path d="M168 494Q160 545 170 590L232 592Q238 545 230 508Q225 482 200 480Q176 480 168 494Z"/></clipPath>
  <clipPath id="afk-winclip"><rect x="77" y="77" width="446" height="316"/></clipPath>
 </defs>

 <!-- стена и пол (в стене вырезано окно) -->
 <g mask="url(#afk-hole)">
  <rect width="600" height="800" fill="#2d2836"/>
  <rect class="ny" width="600" height="800" fill="#8a2f2f" opacity=".12"/>
  <path d="${stripes}" stroke="#352f40" stroke-width="10" opacity=".6"/>
  <rect y="640" width="600" height="160" fill="#2a2024"/><rect y="628" width="600" height="14" fill="#1d1519"/>
  <ellipse cx="215" cy="712" rx="215" ry="40" fill="#4a3040" opacity=".55"/>
  <ellipse cx="215" cy="712" rx="170" ry="28" fill="none" stroke="#6b4658" stroke-width="3" opacity=".5"/>
 </g>

 <!-- окно, подоконник, шторы -->
 <rect x="70" y="70" width="460" height="330" fill="none" stroke="#1f171b" stroke-width="14"/>
 <rect x="296" y="70" width="8" height="330" fill="#1f171b"/><rect x="70" y="231" width="460" height="8" fill="#1f171b"/>
 <polygon points="90,80 190,80 120,390 70,390" fill="#fff" opacity=".05"/>
 <rect x="48" y="400" width="504" height="22" rx="3" fill="#3a2a2f"/><rect x="48" y="420" width="504" height="6" fill="#000" opacity=".25"/>
 <path d="M0 30H84C74 160 94 300 80 440H0Z" fill="#7a4a44"/>
 <path d="M516 30H600V440H520C506 300 526 160 516 30Z" fill="#7a4a44"/>
 <path d="M26 30V440M54 30V440M546 30V440M574 30V440" stroke="#000" stroke-opacity=".18" stroke-width="6"/>
 <rect y="24" width="600" height="8" fill="#2a1d1f"/>

${nySceneSVG()}

 <!-- кресло (вид сбоку) -->
 <rect x="104" y="628" width="14" height="32" rx="3" fill="#241a1c"/><rect x="278" y="628" width="14" height="32" rx="3" fill="#241a1c"/>
 <rect x="86" y="420" width="96" height="214" rx="42" fill="#3b5746"/>
 <rect x="96" y="440" width="22" height="170" rx="11" fill="#fff" opacity=".05"/>
 <rect x="86" y="598" width="224" height="38" rx="16" fill="#44624f"/>
 <rect x="94" y="602" width="208" height="6" rx="3" fill="#fff" opacity=".07"/>

 <!-- ноги -->
 <path d="M196 584L300 580" stroke="#2c3146" stroke-width="30" stroke-linecap="round"/>
 <path d="M300 582L306 636" stroke="#2c3146" stroke-width="24" stroke-linecap="round"/>
 <ellipse cx="322" cy="646" rx="21" ry="8" fill="#1b1316"/>
 <path d="M188 584L288 578" stroke="#3b425d" stroke-width="32" stroke-linecap="round"/>
 <path d="M290 580L294 636" stroke="#3b425d" stroke-width="26" stroke-linecap="round"/>
 <path d="M283 583H297" stroke="#2c3146" stroke-width="2" opacity=".6"/>
 <ellipse cx="309" cy="647" rx="22" ry="8.5" fill="#241a1c"/>
 <path d="M290 640Q310 636 330 644" stroke="#fff" stroke-opacity=".12" stroke-width="2" fill="none"/>

 <!-- верхняя часть тела (дышит) -->
 <g id="afk-upper">
  <rect x="200" y="456" width="20" height="34" rx="9" fill="#c99674"/>
  <!-- дальняя рука: спокойно лежит на колене -->
  <path class="sw-far" d="M204 510Q230 540 252 566" fill="none" stroke="#3f4e6c" stroke-width="20" stroke-linecap="round"/>
  <ellipse cx="260" cy="566" rx="9" ry="7" fill="#c18f70"/>
  <!-- свитер -->
  <path class="sw-main" d="M168 494Q160 545 170 590L232 592Q238 545 230 508Q225 482 200 480Q176 480 168 494Z" fill="#5b6f94"/>
  <g class="ny" clip-path="url(#afk-torso)" fill="none" stroke="#f6ece2" stroke-linecap="round" stroke-linejoin="round">
   <path d="M160 524l8-7 8 7 8-7 8 7 8-7 8 7 8-7 8 7 8-7" stroke-width="3"/>
   <path d="M160 548l8-7 8 7 8-7 8 7 8-7 8 7 8-7 8 7 8-7" stroke-width="3" opacity=".8"/>
   <path d="M204 566l0-10M199 561l10 0M200.5 557.5l7 7M207.5 557.5l-7 7" stroke-width="1.6"/>
  </g>
  <path d="M176 500Q172 545 180 586" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="5" stroke-linecap="round"/>
  <path class="sw-dark" d="M184 482Q202 492 224 484" fill="none" stroke="#465d80" stroke-width="6" stroke-linecap="round"/>
  <path class="sw-dark ny-cuff" d="M170 588L232 590" stroke="#465d80" stroke-width="8" stroke-linecap="round"/>
  <!-- голова: вращается вокруг шеи -->
  <g id="afk-head">
   <circle cx="212" cy="440" r="33" fill="#2a2024"/>
   <ellipse cx="226" cy="447" rx="23" ry="29" fill="#d9a583"/>
   <path d="M196 438Q196 406 224 404Q251 404 251 428Q236 420 220 427Q206 433 204 448Z" fill="#2a2024"/>
   <path d="M200 424Q210 404 236 408" fill="none" stroke="#4a3a42" stroke-width="2" opacity=".6" stroke-linecap="round"/>
   <ellipse cx="208" cy="451" rx="6" ry="9" fill="#c99674"/>
   <path d="M247 444L258 455Q256 459 248 458Z" fill="#d9a583" stroke="#c4906d" stroke-width="1"/>
   <circle cx="236" cy="456" r="5" fill="#e08a7a" opacity=".25"/>
   <path d="M235 434Q241 431 246 434" fill="none" stroke="#2a2024" stroke-width="2" stroke-linecap="round"/>
   <ellipse id="afk-eye" cx="240" cy="441" rx="2.2" ry="2.8" fill="#2a2024"/>
   <path d="M242 462Q245 464 248 461" fill="none" stroke="#a8665a" stroke-width="1.6" stroke-linecap="round"/>
   <g class="ny">
    <path d="M214 378C190 366 166 380 158 404" fill="none" stroke="#c9302c" stroke-width="15" stroke-linecap="round"/>
    <path d="M185 426C186 394 208 372 234 374C248 376 253 402 253 428Z" fill="#d6372f"/>
    <path d="M196 410C200 392 214 382 228 380" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="4" stroke-linecap="round"/>
    <path d="M182 424Q216 410 255 426L252 440Q216 424 184 438Z" fill="#f7f3ea"/>
    <circle cx="159" cy="408" r="9.5" fill="#fbf8f1"/>
   </g>
  </g>
 </g>

 <!-- правая (ближняя) рука с кружкой: рисуется из JS каждый кадр -->
 <g id="afk-arm">
  <path class="sw-arm" id="afk-up"   d="M208 500L216 555" fill="none" stroke="#6a7fa6" stroke-width="22" stroke-linecap="round"/>
  <path class="sw-arm" id="afk-fore" d="M216 555L270 562" fill="none" stroke="#6a7fa6" stroke-width="19" stroke-linecap="round"/>
  <circle class="sw-arm-f" id="afk-elbow" cx="216" cy="555" r="11" fill="#6a7fa6"/>
  <g id="afk-mug">
   <g id="afk-steam" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round">
    <path d="M-6 -18c-6-8 6-13 0-22"/><path d="M1 -18c-6-8 6-13 0-24"/><path d="M8 -18c-6-8 6-13 0-22"/>
   </g>
   <g class="ny"><path d="M5 -10L14 -26Q16 -31 21 -28" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><path d="M5 -10L14 -26Q16 -31 21 -28" fill="none" stroke="#d6322e" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="3.2 3.6"/></g>
   <path d="M-12 -14H12L10.5 12Q10 14.5 8 14.5H-8Q-10 14.5 -10.5 12Z" fill="#e8dfcf" stroke="#b9ad9d" stroke-width="1.5"/>
   <g class="ny"><path d="M-11 -14Q-9 -21 -3 -19Q1 -24 6 -19Q12 -20 11 -14Z" fill="#fbf6ee"/></g>
   <path d="M12 -8H17Q26 -8 24 3Q23 11 11 9" fill="none" stroke="#e8dfcf" stroke-width="4" stroke-linecap="round"/>
   <path d="M-8 -11V8" stroke="#fffaf0" stroke-width="2" opacity=".7" stroke-linecap="round"/>
   <!-- кисть -->
   <ellipse cx="-1" cy="5" rx="10" ry="8" fill="#d9a583"/>
   <path d="M-9 -2Q-5 -9 3 -8" fill="none" stroke="#d9a583" stroke-width="4.5" stroke-linecap="round"/>
   <path d="M-7 1Q1 -1 9 2M-7 5Q1 3 9 6M-6 9Q1 7 8 10" fill="none" stroke="#bd896d" stroke-width="2" stroke-linecap="round"/>
  </g>
 </g>

 <!-- столик и радио (без изменений) -->
 <rect x="330" y="600" width="250" height="14" rx="4" fill="#4a3426"/>
 <rect x="350" y="614" width="14" height="190" fill="#3a281d"/><rect x="546" y="614" width="14" height="190" fill="#3a281d"/>

 <g id="afk-radio">
  <line x1="362" y1="504" x2="318" y2="430" stroke="#c9ccd2" stroke-width="3" stroke-linecap="round"/>
  <rect x="340" y="500" width="230" height="100" rx="16" fill="#c8793a"/>
  <rect x="356" y="512" width="114" height="34" rx="6" fill="#161d1a"/>
  <text id="afk-t1" x="364" y="528">—</text><text id="afk-t2" x="364" y="541"></text>
  ${pips}
  <path d="${grille}" stroke="#4a2c1d" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round"/>
  ${btn('prev', 488, 528, 'Предыдущая станция', txt(488, 528, '◀'))}
  ${btn('pow',  522, 528, 'Включить или выключить радио', power(522, 528))}
  ${btn('next', 556, 528, 'Следующая станция', txt(556, 528, '▶'))}
  ${btn('vd',   488, 568, 'Тише', txt(488, 568, '−'))}
  <circle id="afk-led" cx="522" cy="568" r="4"/>
  ${btn('vu',   556, 568, 'Громче', txt(556, 568, '+'))}
 </g>

 <g class="ny" pointer-events="none"><path d="M342 503Q344 494 353 495Q357 489 366 494Q372 488 380 494Q387 490 393 497Q403 492 408 499L414 503Z M492 503Q496 495 504 497Q509 490 518 495Q526 492 530 499Q540 495 545 503Z M556 503Q558 497 564 498L568 503Z" fill="#f4f8ff"/></g>
 <g mask="url(#afk-hole)" pointer-events="none">
  <circle cx="450" cy="545" r="230" fill="url(#afk-glow)" style="mix-blend-mode:screen"/>
  <rect width="600" height="800" fill="#0a0710" opacity=".18"/>
  <rect width="600" height="800" fill="url(#afk-vig)"/>
 </g>
</svg>`;
  }


  /* ───────────── Новогодний декор ───────────── */
  const FLAKES = Array.from({ length: 36 }, () => ({
    x: 82 + Math.random() * 436, y: Math.random() * 312, r: .9 + Math.random() * 2.3,
    v: 10 + Math.random() * 22, ph: Math.random() * 6.3, a: 5 + Math.random() * 11
  }));
  const BULB_COLORS = ['#ff5d5d', '#ffd24a', '#59d0ff', '#7dff8f', '#ff8ad8'];
  const TREE_LIGHTS = [[44,365],[30,420],[56,432],[16,462],[44,470],[72,468],[6,510],[34,520],[62,518],[86,512],
                       [14,556],[42,566],[70,560],[90,574],[28,590]];

  function nySceneSVG(){
    // гирлянда по карнизу: провод + лампочки по кривым Безье
    const segs = [[-10,38,75,88,150,44],[150,44,225,88,300,44],[300,44,375,88,450,44],[450,44,525,88,610,38]];
    let wire = 'M-10 38', bulbs = '', n = 0;
    for (const [x0,y0,cx,cy,x1,y1] of segs){
      wire += `Q${cx} ${cy} ${x1} ${y1}`;
      for (let i = 1; i <= 5; i++){
        const t = i / 6, u = 1 - t;
        const x = u*u*x0 + 2*u*t*cx + t*t*x1, y = u*u*y0 + 2*u*t*cy + t*t*y1;
        const c = BULB_COLORS[n++ % BULB_COLORS.length];
        bulbs += `<g class="afk-bulb" transform="translate(${x.toFixed(1)} ${(y + 6).toFixed(1)})"><circle r="11" fill="${c}" opacity=".28"/><circle r="4.4" fill="${c}"/></g>`;
      }
    }
    let tl = '';
    TREE_LIGHTS.forEach(([x, y], i) => {
      const c = BULB_COLORS[(i * 2) % BULB_COLORS.length];
      tl += `<g class="afk-bulb" transform="translate(${x} ${y})"><circle r="8" fill="${c}" opacity=".3"/><circle r="3.2" fill="${c}"/></g>`;
    });
    const flakes = FLAKES.map(() => '<circle class="afk-flake" r="1.5" fill="#fff"/>').join('');
    const sock = (x, col, trim) =>
      `<g transform="translate(${x} 426)"><path d="M0 0v-6" stroke="#d9b45a" stroke-width="2"/>` +
      `<path d="M-9 0H9V30Q9 42 -3 46Q-14 48 -16 39Q-10 37 -9 31Z" fill="${col}"/>` +
      `<rect x="-10.5" y="0" width="21" height="8" rx="3" fill="${trim}"/></g>`;

    return `
 <g class="ny" pointer-events="none">
  <!-- снег за окном -->
  <g clip-path="url(#afk-winclip)">${flakes}</g>

  <!-- ёлка слева -->
  <rect x="38" y="582" width="12" height="46" fill="#4a2f22"/>
  <path d="M44 468L-6 586H94Z" fill="#1e5a3a"/>
  <path d="M44 398L2 520H86Z" fill="#256b45"/>
  <path d="M44 340L12 440H76Z" fill="#2c7a50"/>
  <path d="M-2 540Q40 560 90 534M6 488Q46 506 80 484M18 428Q46 442 70 424" fill="none" stroke="#e8c15a" stroke-width="3" stroke-linecap="round" opacity=".85"/>
  <circle cx="22" cy="470" r="5" fill="#d6372f"/><circle cx="66" cy="540" r="5" fill="#59d0ff"/><circle cx="30" cy="560" r="5" fill="#ffd24a"/>
  <circle cx="58" cy="412" r="4.5" fill="#d6372f"/><circle cx="38" cy="504" r="4.5" fill="#ff8ad8"/><circle cx="80" cy="500" r="4.5" fill="#ffd24a"/>
  ${tl}
  <g id="afk-star"><circle cx="44" cy="334" r="16" fill="#ffd24a" opacity=".25"/>
   <polygon points="44,320 48,330 59,330 50,336 54,347 44,340 34,347 38,336 29,330 40,330" fill="#ffd24a"/></g>

  <!-- подарки -->
  <rect x="8" y="618" width="46" height="32" rx="2" fill="#c8342e"/><rect x="28" y="618" width="7" height="32" fill="#f1d27a"/><rect x="8" y="630" width="46" height="6" fill="#f1d27a"/>
  <path d="M31 618Q22 604 16 612Q22 620 31 618ZM31 618Q40 604 46 612Q40 620 31 618Z" fill="#f1d27a"/>
  <rect x="52" y="630" width="32" height="22" rx="2" fill="#2f7d55"/><rect x="64" y="630" width="7" height="22" fill="#f6efe2"/>
  <rect x="14" y="596" width="30" height="22" rx="2" fill="#3b6fc4"/><rect x="26" y="596" width="6" height="22" fill="#f6efe2"/>

  <!-- венок на окне -->
  <path d="M300 112V124" stroke="#d9b45a" stroke-width="2"/>
  <circle cx="300" cy="158" r="32" fill="none" stroke="#2a7048" stroke-width="14"/>
  <circle cx="300" cy="158" r="32" fill="none" stroke="#3d9160" stroke-width="5" stroke-dasharray="3 7"/>
  <circle cx="282" cy="140" r="3.2" fill="#d6372f"/><circle cx="321" cy="172" r="3.2" fill="#d6372f"/><circle cx="283" cy="178" r="3.2" fill="#d6372f"/><circle cx="318" cy="138" r="3.2" fill="#d6372f"/>
  <path d="M300 190Q286 178 276 188Q288 198 300 190ZM300 190Q314 178 324 188Q312 198 300 190Z" fill="#d6372f"/><circle cx="300" cy="190" r="4" fill="#a82723"/>

  <!-- носки на подоконнике -->
  ${sock(392, '#d6372f', '#f6efe2')}${sock(440, '#2f7d55', '#f6efe2')}${sock(488, '#3b6fc4', '#f6efe2')}

  <!-- гирлянда -->
  <path d="${wire}" fill="none" stroke="#1b1316" stroke-width="2"/>
  ${bulbs}
 </g>`;
  }

  /* ───────────── Анимация человека ───────────── */
  const CYCLE = 15;                       // секунд на один цикл
  const SHOULDER = [208, 500];            // плечо (ближняя рука)
  const L1 = 56, L2 = 54;                 // плечо→локоть, локоть→запястье
  const NECK = [210, 480];                // ось вращения головы
  const MOUTH = [246, 461];               // рот в системе головы
  const REST = [272, 548];                // центр кружки, когда она стоит на колене
  const RAD = Math.PI / 180;

  const ease = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const seg  = (t, a, b) => ease((t - a) / (b - a));
  const rot  = (x, y, deg) => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [x * c - y * s, x * s + y * c]; };

  // k — поднята ли кружка к лицу, s — насколько наклонена (глоток)
  const liftAt = t => seg(t, 3, 5) - seg(t, 11.2, 13.2);
  const sipAt  = t => seg(t, 5.5, 6.4) - seg(t, 7.6, 8.4) + .7 * (seg(t, 9, 9.7) - seg(t, 10.2, 10.9));

  function ik(sx, sy, tx, ty){
    let dx = tx - sx, dy = ty - sy;
    let d = Math.hypot(dx, dy);
    d = Math.min(L1 + L2 - 0.5, Math.max(Math.abs(L1 - L2) + 0.5, d));
    const a = Math.atan2(dy, dx);
    const phi = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
    const u = a + phi;                              // локоть всегда «снизу»
    return [sx + L1 * Math.cos(u), sy + L1 * Math.sin(u)];
  }

  let raf = 0, t0 = 0, ny = false;
  const MODE_KEY = 'afk_mode';
  const loadMode = () => { try { return localStorage.getItem(MODE_KEY) === 'ny'; } catch(e){ return false; } };

  function setMode(on){
    ny = !!on;
    if (root) root.classList.toggle('afk-ny', ny);
    if (els.mode){
      els.mode.textContent = ny ? '🏠 Обычная' : '🎄 Новый год';
      els.mode.setAttribute('aria-pressed', ny ? 'true' : 'false');
    }
    try { localStorage.setItem(MODE_KEY, ny ? 'ny' : 'day'); } catch(e){}
    if (root && !raf) frame(0, true);
  }

  function frame(now, still){
    const sec = now / 1000;
    const t = still ? 0 : ((now - t0) / 1000) % CYCLE;
    const k = still ? 0 : liftAt(t), s = still ? 0 : sipAt(t);

    const dy = still ? 0 : Math.sin(sec * 2 * Math.PI / 4.2) * 1.1;          // дыхание
    const h  = still ? 0 : Math.sin(sec * 2 * Math.PI / 9) * 1.2 - 5 * s;     // кивок + запрокидывание
    els.upper.setAttribute('transform', `translate(0 ${dy.toFixed(2)})`);
    els.head.setAttribute('transform', `rotate(${h.toFixed(2)} ${NECK[0]} ${NECK[1]})`);

    // рот с учётом наклона головы и дыхания
    const [mx, my] = rot(MOUTH[0] - NECK[0], MOUTH[1] - NECK[1], h);
    const M = [NECK[0] + mx, NECK[1] + my + dy];

    // кружка: наклон, центр, запястье
    const theta = -(6 * k + 22 * s);
    const [rx, ry] = rot(-12, -14, theta);                 // ближний к лицу край ободка
    const cMouth = [M[0] - rx + 0.5, M[1] - ry];
    const C = [REST[0] + (cMouth[0] - REST[0]) * k, REST[1] + (cMouth[1] - REST[1]) * k];
    const [wx, wy] = rot(-2, 14, theta);
    const W = [C[0] + wx, C[1] + wy];

    const S = [SHOULDER[0], SHOULDER[1] + dy];
    const E = ik(S[0], S[1], W[0], W[1]);

    els.up.setAttribute('d', `M${S[0]} ${S[1].toFixed(1)}L${E[0].toFixed(1)} ${E[1].toFixed(1)}`);
    els.fore.setAttribute('d', `M${E[0].toFixed(1)} ${E[1].toFixed(1)}L${W[0].toFixed(1)} ${W[1].toFixed(1)}`);
    els.elbow.setAttribute('cx', E[0].toFixed(1));
    els.elbow.setAttribute('cy', E[1].toFixed(1));
    els.mug.setAttribute('transform', `translate(${C[0].toFixed(1)} ${C[1].toFixed(1)}) rotate(${theta.toFixed(2)})`);

    // моргание
    const tb = sec % 4.3;
    const blink = !still && tb < .15 ? 1 - Math.sin(Math.PI * tb / .15) * .92 : 1;
    els.eye.setAttribute('transform', `translate(240 441) scale(1 ${blink.toFixed(2)}) translate(-240 -441)`);

    if (ny) animateNY(sec, still);

    // пар над какао: гаснет, когда кружку наклоняют
    const fade = 1 - ease(s * 2.2);
    els.steamPaths.forEach((p, i) => {
      const ph = still ? 0.4 : ((sec / 3.2) + i / 3) % 1;
      p.setAttribute('opacity', (Math.sin(Math.PI * ph) * .5 * fade).toFixed(2));
      p.setAttribute('transform', `translate(0 ${(-ph * 20).toFixed(1)})`);
    });
  }

  function animateNY(sec, still){
    if (!els.bulbs) return;
    els.bulbs.forEach((b, i) => {
      const o = still ? .9 : .5 + .5 * Math.sin(sec * 2.6 + i * 1.9) * Math.sin(sec * .9 + i);
      b.setAttribute('opacity', Math.max(.25, Math.min(1, .6 + o * .5)).toFixed(2));
    });
    if (els.star) els.star.setAttribute('opacity', (still ? 1 : .8 + .2 * Math.sin(sec * 2.2)).toFixed(2));
    els.flakes.forEach((f, i) => {
      const d = FLAKES[i];
      const y = 77 + ((d.y + (still ? 0 : sec * d.v)) % 316);
      const x = d.x + (still ? 0 : Math.sin(sec * .8 + d.ph) * d.a);
      f.setAttribute('cx', x.toFixed(1)); f.setAttribute('cy', y.toFixed(1));
      f.setAttribute('r', d.r.toFixed(1)); f.setAttribute('opacity', (.45 + d.r / 5).toFixed(2));
    });
  }

  function loop(now){ frame(now, false); raf = requestAnimationFrame(loop); }

  function startAnim(){
    if (raf) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches){ frame(0, true); return; }
    t0 = performance.now() - 1500;           // первый глоток начнётся через пару секунд
    raf = requestAnimationFrame(loop);
  }
  function stopAnim(){ cancelAnimationFrame(raf); raf = 0; }

  /* ───────────── UI ───────────── */
  function build(){
    root = document.createElement('div');
    root.id = 'afk-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'АФК: комната отдыха');
    root.innerHTML = `<div id="afk-stage">${sceneSVG()}</div>` +
                 `<button id="afk-exit" class="nav-back" type="button" data-a="exit" aria-label="Выйти">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                  </button>` +
                 `<button id="afk-mode" type="button" data-a="mode" aria-label="Переключить режим комнаты"></button>`;
    document.body.appendChild(root);
    els.t1 = root.querySelector('#afk-t1');
    els.t2 = root.querySelector('#afk-t2');
    els.led = root.querySelector('#afk-led');
    els.pips = root.querySelectorAll('.afk-pip');

    els.upper = root.querySelector('#afk-upper');
    els.head  = root.querySelector('#afk-head');
    els.eye   = root.querySelector('#afk-eye');
    els.up    = root.querySelector('#afk-up');
    els.fore  = root.querySelector('#afk-fore');
    els.elbow = root.querySelector('#afk-elbow');
    els.mug   = root.querySelector('#afk-mug');
    els.steamPaths = Array.from(root.querySelectorAll('#afk-steam path'));
    els.bulbs  = Array.from(root.querySelectorAll('.afk-bulb'));
    els.flakes = Array.from(root.querySelectorAll('.afk-flake'));
    els.star   = root.querySelector('#afk-star');
    els.mode   = root.querySelector('#afk-mode');
    setMode(loadMode());
    frame(0, true);                                   // стартовая поза до первого кадра

    root.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a);
    });
    root.addEventListener('keydown', e => {
      const b = e.target.closest && e.target.closest('[data-a]');
      if (b && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); act(b.dataset.a); }
    });
    document.addEventListener('keydown', e => {
      if (!isOpen) return;
      if (e.key === 'Escape')     act('exit');
      if (e.key === 'ArrowLeft')  act('prev');
      if (e.key === 'ArrowRight') act('next');
      if (e.key === 'ArrowUp')    act('vu');
      if (e.key === 'ArrowDown')  act('vd');
    });
    document.addEventListener('visibilitychange', () => {
      if (!isOpen || !hasRadio()) return;
      if (document.hidden) LoungeRadio.suspend(); else LoungeRadio.resume();
    });
    if (hasRadio()) LoungeRadio.onStatus(render);
  }

  function act(a){
    if (a === 'exit') return close();
    if (a === 'mode') return setMode(!ny);
    if (!hasRadio()) return;
    if (a === 'prev') LoungeRadio.prev();
    if (a === 'next') LoungeRadio.next();
    if (a === 'pow')  LoungeRadio.power();
    if (a === 'vu')   LoungeRadio.volUp();
    if (a === 'vd')   LoungeRadio.volDown();
    render();
  }

  function render(){
    if (!root) return;
    if (!hasRadio()){ els.t1.textContent = '—'; els.t2.textContent = 'нет радио'; return; }
    const i = LoungeRadio.info();
    els.t1.textContent = i.station ? i.station.short : '—';
    els.t2.textContent = i.count ? (STATUS[i.status] || '') : 'нет станций';
    els.led.classList.toggle('on', i.on);
    els.pips.forEach((p, k) => p.classList.toggle('on', k < i.vol));
  }

  function open(){
    if (!root) build();
    isOpen = true;
    root.classList.add('afk-open'); document.body.classList.add('afk-room-open');
    document.body.classList.add('afk-active');

    if (typeof MusicManager !== 'undefined') MusicManager.suspend('afk');

    if (hasRadio()) LoungeRadio.start();
    render();
    startAnim();
    document.dispatchEvent(new CustomEvent('afk:open'));
  }

  function close(){
    if (!isOpen) return;
    isOpen = false;
    stopAnim();
    root.classList.remove('afk-open'); document.body.classList.remove('afk-room-open');
    document.body.classList.remove('afk-active');

    if (typeof MusicManager !== 'undefined') MusicManager.resume('afk');

    if (hasRadio()) LoungeRadio.stop();
    document.dispatchEvent(new CustomEvent('afk:closed'));
  }

  return { open, close, isOpen: () => isOpen };
})();

document.addEventListener('afk:closed', () => {
    const m = document.getElementById('screenMain');
    if (m) m.classList.remove('hidden');
});
