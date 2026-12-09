/* ═══════════════════════════════════════════════════════════════
   КАРТОЧНЫЙ ШУЛЕР — ШАГ 1: движок (чистая логика, БЕЗ DOM и БЕЗ таймеров)
   Глобал: ShulerEngine   (в Node: module.exports)

   Принципы:
   • state — обычный объект; все функции его мутируют и возвращают
     { ok, error?, events[] } — UI/боты/катсцены читают events;
   • время передаётся параметром now (мс) — движок сам ничего не ждёт;
   • стартовая карта всегда числовая (спецкарта на старте — частый источник багов);
   • хуки под будущие шаги: cloneState (бот), devilGift (сделка), handScore (блиц).
   ═══════════════════════════════════════════════════════════════ */
(function(root){
'use strict';

const COLORS = ['red', 'blue', 'green', 'yellow'];
const T = { NUM:'num', SKIP:'skip', REVERSE:'reverse', DRAW2:'draw2', WILD:'wild', WILD4:'wild4' };

const DEFAULTS = {
  players: 2,
  handSize: 7,
  stackDraw2: true,     // +2 на +2 (по ТЗ)
  stackWild4: false,    // +4 на +4 (по ТЗ не нужно; флаг на будущее)
  unoGraceMs: 2000,     // сколько даётся на «УНО!»
  unoPenalty: 2,        // штраф картами
  seed: null            // число → воспроизводимая раздача (для тестов/реплеев)
};

/* ─────────── ГСЧ ─────────── */
function makeRng(seed){
  if (seed == null) return Math.random;
  let a = seed >>> 0;
  return function(){                       // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rand){
  rand = rand || Math.random;
  for (let i = arr.length - 1; i > 0; i--){
    const j = Math.floor(rand() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

/* ─────────── КОЛОДА (108 карт, как в классике) ───────────
   на цвет: 0 ×1, 1–9 ×2, skip ×2, reverse ×2, draw2 ×2 = 25
   дикие: wild ×4, wild4 ×4                             */
function createDeck(){
  const deck = [];
  let n = 0;
  const add = (color, type, value) => deck.push({ id: 'c' + (n++), color, type, value: value == null ? null : value });

  COLORS.forEach(color => {
    add(color, T.NUM, 0);
    for (let v = 1; v <= 9; v++){ add(color, T.NUM, v); add(color, T.NUM, v); }
    for (let i = 0; i < 2; i++){ add(color, T.SKIP); add(color, T.REVERSE); add(color, T.DRAW2); }
  });
  for (let i = 0; i < 4; i++){ add('wild', T.WILD); add('wild', T.WILD4); }
  return deck;
}

const isWild   = c => c.type === T.WILD || c.type === T.WILD4;
const isAction = c => c.type !== T.NUM;
const topCard  = s => s.discardPile[s.discardPile.length - 1];

/* ─────────── СОЗДАНИЕ ИГРЫ ─────────── */
function createGame(opts){
  const cfg = Object.assign({}, DEFAULTS, opts || {});
  const rand = makeRng(cfg.seed);
  const drawPile = shuffle(createDeck(), rand);

  const players = [];
  for (let i = 0; i < cfg.players; i++){
    players.push({
      id: i,
      name: (cfg.names && cfg.names[i]) || (i === 0 ? 'Игрок' : 'Бот ' + i),
      hand: [],
      saidUno: false
    });
  }
  for (let r = 0; r < cfg.handSize; r++){
    players.forEach(p => p.hand.push(drawPile.pop()));
  }

  /* стартовая карта — только числовая, остальные уходят на дно */
  let start = drawPile.pop();
  while (start.type !== T.NUM){
    drawPile.unshift(start);
    start = drawPile.pop();
  }

  return {
    cfg, rand,
    players,
    drawPile,
    discardPile: [start],
    current: 0,
    direction: 1,
    color: start.color,
    pending: { type: null, count: 0 },   // накопленный штраф (+2/+4), который надо отбить или взять
    drawn: null,                         // { player, cardId } — взял карту и может сыграть только её
    uno: null,                           // { player, since } — ждёт «УНО!»
    winner: null,
    turn: 0
  };
}

/* ─────────── ВСПОМОГАТЕЛЬНОЕ ─────────── */
function nextIndex(state, from, steps){
  const n = state.players.length;
  return (((from + state.direction * (steps || 1)) % n) + n) % n;
}

function advance(state, steps){
  state.current = nextIndex(state, state.current, steps);
  state.drawn = null;
  state.turn++;
}

/* Добор из колоды; если пуста — тасуем сброс (верхнюю карту оставляем) */
function drawFromPile(state, n){
  const out = [];
  for (let i = 0; i < n; i++){
    if (state.drawPile.length === 0 && state.discardPile.length > 1){
      const top = state.discardPile.pop();
      state.drawPile = shuffle(state.discardPile, state.rand);
      state.discardPile = [top];
    }
    if (state.drawPile.length === 0) break;      // карт больше нет вообще
    out.push(state.drawPile.pop());
  }
  return out;
}

function refreshUnoFlag(p){ if (p.hand.length > 1) p.saidUno = false; }

/* ─────────── ВАЛИДНОСТЬ ХОДА ───────────
   1) есть штраф (+2/+4): можно только отбить такой же картой;
   2) дикие — всегда можно;
   3) иначе совпадение по цвету (текущему!), либо по значению/типу. */
function canPlay(state, card){
  const pend = state.pending;
  if (pend.count > 0){
    if (card.type !== pend.type) return false;
    return pend.type === T.DRAW2 ? state.cfg.stackDraw2 : state.cfg.stackWild4;
  }
  if (isWild(card)) return true;
  if (card.color === state.color) return true;
  const top = topCard(state);
  if (card.type !== T.NUM) return card.type === top.type;
  return top.type === T.NUM && card.value === top.value;
}

function getPlayableCards(state, p){
  if (state.winner != null || p !== state.current) return [];
  const hand = state.players[p].hand;
  if (state.drawn && state.drawn.player === p){
    return hand.filter(c => c.id === state.drawn.cardId && canPlay(state, c));
  }
  return hand.filter(c => canPlay(state, c));
}

function validatePlay(state, p, cardId, chosenColor){
  if (state.winner != null) return { ok: false, error: 'game_over' };
  if (p !== state.current)  return { ok: false, error: 'not_your_turn' };
  const hand = state.players[p].hand;
  const index = hand.findIndex(c => c.id === cardId);
  if (index < 0) return { ok: false, error: 'no_such_card' };
  const card = hand[index];
  if (state.drawn && state.drawn.cardId !== cardId) return { ok: false, error: 'must_play_drawn_or_pass' };
  if (!canPlay(state, card)) return { ok: false, error: 'illegal_card' };
  if (isWild(card) && COLORS.indexOf(chosenColor) < 0) return { ok: false, error: 'color_required' };
  return { ok: true, index };
}

/* ─────────── ХОД: СЫГРАТЬ КАРТУ ───────────
   chosenColor — обязателен для wild / wild4.                      */
function playCard(state, p, cardId, chosenColor, now){
  now = now == null ? Date.now() : now;
  const v = validatePlay(state, p, cardId, chosenColor);
  if (!v.ok) return v;

  const pl = state.players[p];
  const card = pl.hand.splice(v.index, 1)[0];
  state.discardPile.push(card);
  state.color = isWild(card) ? chosenColor : card.color;
  state.uno = null;
  state.drawn = null;
  refreshUnoFlag(pl);

  const events = [{ type: 'play', player: p, card, color: state.color }];

  /* победа */
  if (pl.hand.length === 0){
    state.winner = p;
    events.push({ type: 'win', player: p });
    return { ok: true, events };
  }

  /* ждём «УНО!» */
  if (pl.hand.length === 1 && !pl.saidUno){
    state.uno = { player: p, since: now };
    events.push({ type: 'uno_watch', player: p });
  }

  /* эффекты карт */
  const n = state.players.length;
  switch (card.type){
    case T.SKIP: {
      const skipped = nextIndex(state, state.current, 1);
      events.push({ type: 'skip', player: skipped });
      advance(state, 2);                           // при 2 игроках ход вернётся к тому же
      break;
    }
    case T.REVERSE:
      state.direction *= -1;
      events.push({ type: 'reverse' });
      if (n === 2){ advance(state, 2); }           // при 2 игроках реверс = скип
      else        { advance(state, 1); }
      break;
    case T.DRAW2:
      state.pending = { type: T.DRAW2, count: state.pending.count + 2 };
      events.push({ type: 'pending', count: state.pending.count });
      advance(state, 1);
      break;
    case T.WILD4:
      state.pending = { type: T.WILD4, count: state.pending.count + 4 };
      events.push({ type: 'pending', count: state.pending.count });
      advance(state, 1);
      break;
    default:                                       // num, wild
      advance(state, 1);
  }
  return { ok: true, events };
}

/* ─────────── ХОД: ВЗЯТЬ КАРТУ ───────────
   • есть штраф → берёт всё накопленное, ход переходит дальше;
   • иначе берёт 1; если она подходит — ход остаётся (сыграть её или passTurn). */
function drawCard(state, p){
  if (state.winner != null) return { ok: false, error: 'game_over' };
  if (p !== state.current)  return { ok: false, error: 'not_your_turn' };
  if (state.drawn)          return { ok: false, error: 'already_drawn' };

  const pl = state.players[p];

  if (state.pending.count > 0){
    const want = state.pending.count;
    const cards = drawFromPile(state, want);
    pl.hand.push.apply(pl.hand, cards);
    refreshUnoFlag(pl);
    state.pending = { type: null, count: 0 };
    advance(state, 1);
    return { ok: true, forced: true, drawn: cards, turnEnded: true,
             events: [{ type: 'draw', player: p, count: cards.length, forced: true }] };
  }

  const cards = drawFromPile(state, 1);
  if (!cards.length){                               // колода и сброс пусты
    advance(state, 1);
    return { ok: true, drawn: [], turnEnded: true, events: [{ type: 'draw', player: p, count: 0 }] };
  }
  pl.hand.push(cards[0]);
  refreshUnoFlag(pl);

  const events = [{ type: 'draw', player: p, count: 1 }];
  if (canPlay(state, cards[0])){
    state.drawn = { player: p, cardId: cards[0].id };
    return { ok: true, drawn: cards, canPlayDrawn: true, turnEnded: false, events };
  }
  advance(state, 1);
  return { ok: true, drawn: cards, canPlayDrawn: false, turnEnded: true, events };
}

/* Отказаться играть взятую карту */
function passTurn(state, p){
  if (state.winner != null) return { ok: false, error: 'game_over' };
  if (p !== state.current)  return { ok: false, error: 'not_your_turn' };
  if (!state.drawn || state.drawn.player !== p) return { ok: false, error: 'nothing_to_pass' };
  advance(state, 1);
  return { ok: true, events: [{ type: 'pass', player: p }] };
}

/* ─────────── УНО ───────────
   callUno: кнопка. Разрешена при 1 карте (в окне грации) и заранее — при 2.
   checkUnoPenalty: звать из UI-тикера (например раз в 250 мс). */
function callUno(state, p){
  const pl = state.players[p];
  if (!pl || state.winner != null) return { ok: false, error: 'game_over' };
  if (state.uno && state.uno.player === p){
    state.uno = null;
    pl.saidUno = true;
    return { ok: true, events: [{ type: 'uno', player: p }] };
  }
  if (pl.hand.length === 2){                        // «заранее»: до выкладывания предпоследней
    pl.saidUno = true;
    return { ok: true, early: true, events: [{ type: 'uno', player: p, early: true }] };
  }
  return { ok: false, error: 'uno_not_needed' };
}

function checkUnoPenalty(state, now){
  now = now == null ? Date.now() : now;
  const u = state.uno;
  if (!u || state.winner != null) return null;
  if (now - u.since < state.cfg.unoGraceMs) return null;

  const pl = state.players[u.player];
  const cards = drawFromPile(state, state.cfg.unoPenalty);
  pl.hand.push.apply(pl.hand, cards);
  refreshUnoFlag(pl);
  state.uno = null;
  return { type: 'uno_penalty', player: u.player, count: cards.length };
}

/* ─────────── ХУКИ ПОД СЛЕДУЮЩИЕ ШАГИ ─────────── */

/* Очки в руке (Блиц): цифры = номинал, skip/reverse/+2 = 20, wild/+4 = 50 */
function cardPoints(c){
  if (c.type === T.NUM) return c.value;
  if (isWild(c)) return 50;
  return 20;
}
const handScore = hand => hand.reduce((s, c) => s + cardPoints(c), 0);

/* Блиц: кто победил по таймеру — меньше карт, при равенстве меньше очков. -1 = ничья */
function blitzWinner(state){
  let best = -1, bestKey = null, tie = false;
  state.players.forEach((p, i) => {
    const key = [p.hand.length, handScore(p.hand)];
    if (bestKey === null || key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])){
      best = i; bestKey = key; tie = false;
    } else if (key[0] === bestKey[0] && key[1] === bestKey[1]){
      tie = true;
    }
  });
  return tie ? -1 : best;
}

/* «Вес» карты для сделки с Дьяволом: чем больше, тем она хуже для получателя */
function cardWeight(c){
  if (c.type === T.WILD4) return 100;
  if (c.type === T.DRAW2) return 80;
  if (c.type === T.WILD)  return 60;
  if (c.type === T.SKIP || c.type === T.REVERSE) return 40;
  return c.value;
}

/* Дьявол кидает игроку ХУДШУЮ карту из сброса (кроме верхней), игнорируя ходы и правила.
   Если в сбросе нечего взять — чеканит новую +4 (работает и при пустой колоде). */
function devilGift(state, p){
  let idx = -1, w = -1;
  for (let i = 0; i < state.discardPile.length - 1; i++){
    const cw = cardWeight(state.discardPile[i]);
    if (cw > w){ w = cw; idx = i; }
  }
  let card;
  if (idx >= 0) card = state.discardPile.splice(idx, 1)[0];
  else card = { id: 'devil' + state.turn + '_' + state.players[p].hand.length, color: 'wild', type: T.WILD4, value: null };
  const pl = state.players[p];
  pl.hand.push(card);
  refreshUnoFlag(pl);
  return { ok: true, card, events: [{ type: 'devil_gift', player: p, card }] };
}

/* Глубокая копия состояния — для перебора ходов ботом (шаг 3) */
function cloneState(state){
  const c = JSON.parse(JSON.stringify(state, (k, v) => k === 'rand' ? undefined : v));
  c.rand = state.rand;
  return c;
}

/* ─────────── ЭКСПОРТ ─────────── */
const api = {
  COLORS, TYPES: T, DEFAULTS,
  makeRng, shuffle, createDeck,
  createGame,
  isWild, isAction, topCard, nextIndex,
  canPlay, getPlayableCards, validatePlay,
  playCard, drawCard, passTurn,
  callUno, checkUnoPenalty,
  cardPoints, handScore, blitzWinner, cardWeight, devilGift, cloneState
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.ShulerEngine = api;

})(typeof window !== 'undefined' ? window : globalThis);
