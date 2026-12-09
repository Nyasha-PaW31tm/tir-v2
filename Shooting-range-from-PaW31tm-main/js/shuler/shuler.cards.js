/* ═══════════════════════════════════════════════════════════════
   КАРТОЧНЫЙ ШУЛЕР — ШАГ 2а: внешний вид карт (чистый SVG, без картинок)
   Глобал: ShulerCards
   • цифры 0–9      — мишени-прицелы с номером в центре
   • Скип           — перечёркнутый прицел
   • Реверс         — два магазина со стрелками
   • +2             — две гильзы
   • +4             — радиационный знак (МЛРС)
   • Дикая          — мишень из четырёх цветов
   ═══════════════════════════════════════════════════════════════ */
(function(root){
'use strict';

const HEX  = { red:'#ff2d55', blue:'#1fa2ff', green:'#2dff7a', yellow:'#ffe14a', wild:'#c9d1ff' };
const GLOW = { red:'rgba(255,45,85,.6)', blue:'rgba(31,162,255,.6)', green:'rgba(45,255,122,.55)',
               yellow:'rgba(255,225,74,.55)', wild:'rgba(180,160,255,.55)' };
const NAME = { red:'Красный', blue:'Синий', green:'Зелёный', yellow:'Жёлтый' };
const GLYPH = { skip:'✕', reverse:'⇄', draw2:'+2', wild:'★', wild4:'+4' };
const FONT = 'font-family="Arial,sans-serif" font-weight="900"';

const pt = (r, a) => {
  const t = a * Math.PI / 180;
  return (50 + r * Math.cos(t)).toFixed(1) + ' ' + (75 + r * Math.sin(t)).toFixed(1);
};
const blade = (a1, a2, R, r) =>
  `M${pt(r, a1)} L${pt(R, a1)} A${R} ${R} 0 0 1 ${pt(R, a2)} L${pt(r, a2)} A${r} ${r} 0 0 0 ${pt(r, a1)}Z`;

const rings = (c, rs) => rs.map((r, i) =>
  `<circle cx="50" cy="75" r="${r}" fill="none" stroke="${c}" stroke-width="${i ? 2 : 3}"${i ? ' stroke-opacity=".7"' : ''}/>`).join('');

const ticks = c =>
  `<path d="M50 32V48M50 102V118M25 75H41M59 75H75" stroke="${c}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;

const corners = (txt, c) =>
  `<g fill="${c}" ${FONT} font-size="${txt.length > 1 ? 13 : 16}">` +
  `<text x="8" y="21">${txt}</text>` +
  `<text x="92" y="129" transform="rotate(180 92 129)">${txt}</text></g>`;

const halo = c => `<circle cx="50" cy="75" r="40" fill="${c}" fill-opacity=".07"/>`;

/* ─── цифры ─── */
function faceNum(card){
  const c = HEX[card.color];
  return halo(c) + rings(c, [35, 24]) + ticks(c) +
    `<text x="50" y="87" text-anchor="middle" ${FONT} font-size="36" fill="#fff" stroke="${c}" stroke-width="1.2" paint-order="stroke">${card.value}</text>` +
    corners(String(card.value), c);
}

/* ─── скип: перечёркнутый прицел ─── */
function faceSkip(card){
  const c = HEX[card.color];
  return halo(c) + rings(c, [35, 22]) + ticks(c) +
    `<path d="M27 52L73 98" stroke="${c}" stroke-opacity=".5" stroke-width="12" stroke-linecap="round"/>` +
    `<path d="M27 52L73 98" stroke="#fff" stroke-width="6" stroke-linecap="round"/>` +
    corners(GLYPH.skip, c);
}

/* ─── реверс: два магазина со стрелками ─── */
const mag = c =>
  `<rect x="-28" y="-10" width="42" height="20" rx="3" fill="#0c0e18" stroke="${c}" stroke-width="2"/>` +
  `<g fill="${c}"><circle cx="-18" cy="0" r="3.4"/><circle cx="-8" cy="0" r="3.4"/><circle cx="2" cy="0" r="3.4"/></g>` +
  `<path d="M14 -15L32 0L14 15Z" fill="${c}"/>`;

function faceReverse(card){
  const c = HEX[card.color];
  return halo(c) +
    `<g transform="translate(46 56)">${mag(c)}</g>` +
    `<g transform="translate(54 94) rotate(180)">${mag(c)}</g>` +
    corners(GLYPH.reverse, c);
}

/* ─── +2: две гильзы ─── */
const shell = (x, y, rot, c) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})">` +
  `<rect x="-8" y="-2" width="16" height="30" rx="3" fill="#e6c27a" stroke="#7a5a1c"/>` +
  `<path d="M-8 -2L-8 -8Q0 -26 8 -8L8 -2Z" fill="${c}" stroke="#fff" stroke-opacity=".5"/>` +
  `<rect x="-9" y="25" width="18" height="5" rx="1.5" fill="#b58a3a"/></g>`;

function faceDraw2(card){
  const c = HEX[card.color];
  return halo(c) + shell(38, 56, -12, c) + shell(62, 60, 12, c) +
    `<text x="50" y="116" text-anchor="middle" ${FONT} font-size="22" fill="#fff" stroke="${c}" stroke-width="1" paint-order="stroke">+2</text>` +
    corners(GLYPH.draw2, c);
}

/* ─── +4: радиационный знак (МЛРС) ─── */
function faceWild4(){
  const y = HEX.yellow;
  const blades = [-90, 30, 150].map(a => `<path d="${blade(a - 30, a + 30, 27, 8)}" fill="${y}"/>`).join('');
  return `<circle cx="50" cy="75" r="36" fill="#0a0b12" stroke="${y}" stroke-width="2.5"/>` +
    blades + `<circle cx="50" cy="75" r="5.5" fill="${y}"/>` +
    `<text x="50" y="23" text-anchor="middle" ${FONT} font-size="9" letter-spacing="3" fill="${y}">МЛРС</text>` +
    `<text x="50" y="133" text-anchor="middle" ${FONT} font-size="20" fill="#fff" stroke="${y}" stroke-width="1" paint-order="stroke">+4</text>` +
    corners(GLYPH.wild4, '#fff');
}

/* ─── дикая: мишень из четырёх цветов ─── */
function faceWild(){
  const q = (d, c) => `<path d="${d}" fill="${c}"/>`;
  return q('M50 75L50 41A34 34 0 0 1 84 75Z', HEX.red) +
         q('M50 75L84 75A34 34 0 0 1 50 109Z', HEX.blue) +
         q('M50 75L50 109A34 34 0 0 1 16 75Z', HEX.green) +
         q('M50 75L16 75A34 34 0 0 1 50 41Z', HEX.yellow) +
         `<circle cx="50" cy="75" r="14" fill="#0a0b12" stroke="#fff" stroke-width="2"/>` +
         `<circle cx="50" cy="75" r="40" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>` +
         ticks('#fff') + corners(GLYPH.wild, '#fff');
}

function face(card){
  switch (card.type){
    case 'num':     return faceNum(card);
    case 'skip':    return faceSkip(card);
    case 'reverse': return faceReverse(card);
    case 'draw2':   return faceDraw2(card);
    case 'wild4':   return faceWild4(card);
    default:        return faceWild(card);
  }
}

/* ─── публичное API ─── */
function cardHTML(card, o){
  o = o || {};
  if (o.back) return backHTML(o);
  const st = o.style ? ` style="${o.style}"` : '';
  return `<div class="sh-card c-${card.color}${o.cls ? ' ' + o.cls : ''}" data-id="${card.id}"${st}>` +
         `<svg viewBox="0 0 100 150" xmlns="http://www.w3.org/2000/svg">${face(card)}</svg></div>`;
}

function backHTML(o){
  o = o || {};
  const st = o.style ? ` style="${o.style}"` : '';
  const c = HEX.red;
  return `<div class="sh-card back${o.cls ? ' ' + o.cls : ''}"${st}>` +
    `<svg viewBox="0 0 100 150" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><pattern id="shbk" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<path d="M0 0H8" stroke="${c}" stroke-opacity=".12" stroke-width="2"/></pattern></defs>` +
    `<rect x="0" y="0" width="100" height="150" fill="url(#shbk)"/>` +
    `<rect x="7" y="7" width="86" height="136" rx="8" fill="none" stroke="${c}" stroke-opacity=".6" stroke-width="1.5"/>` +
    `<g fill="none" stroke="${c}" stroke-width="2">` +
    `<circle cx="50" cy="75" r="26"/><circle cx="50" cy="75" r="14" stroke-opacity=".7"/>` +
    `<path d="M50 38V56M50 94V112M13 75H31M69 75H87" stroke-linecap="round"/></g>` +
    `<circle cx="50" cy="75" r="3" fill="${c}"/>` +
    `<text x="50" y="132" text-anchor="middle" ${FONT} font-size="9" letter-spacing="3" fill="${c}">DEADEYE</text>` +
    `</svg></div>`;
}

root.ShulerCards = { HEX, GLOW, NAME, cardHTML, backHTML };

})(typeof window !== 'undefined' ? window : globalThis);
