/* ═══════════════════════════════════════════════════════════════
   AZ5.JS — режим «АЗ-5», расширенная альфа (v0.7)
   Canvas, вид сверху, свободное движение, граф комнат.

   Что уже работает:
   • карта из 25 помещений увеличенного масштаба, с петлями и альтернативными маршрутами;
   • 11 стартовых сценариев без повторения двух одинаковых подряд;
   • управление: левый палец — движение, правый — прицел, отдельная кнопка огня;
     ПК: WASD, мышь, Shift, R, E (ДЕЙСТВИЕ), Esc;
   • охрана: 7–10 случайно размещаемых NPC, случайные патрули, предупреждение перед огнём;
   • камеры и добыча случайно размещаются; стартовая зона защищена от обнаружения первые 8 секунд;
   • C.A.S.S.I.E.: копит улики (не реагирует на каждый шаг);
   • Epsilon-11: прибывают после тревоги, ищут по комнатам,
     общий интел отряда, подкрепление при потерях;
   • все двери закрыты; открываются через ДЕЙСТВИЕ, с ключ-картами Level 1–3;
   • визуальный пост интеркома с мебелью, радио и сигнализацией;
   • Epsilon-11 входит через дверь выбранного удалённого сектора, не появляется в вестибюле;
   • цель: ключ-карта → «Альфа» → удерживать ДЕЙСТВИЕ 3 с.

   Не сделано (заглушки в плане): гранаты, формации «живая стена»,
   ПНВ/свет, SCP-207/330, стерилизация, «Мёртвая Рука», события.

   API:  AZ5.play(overlayEl) → Promise({win,time,kills})
         AZ5.stop()
   Зависимости (необязательные): Storage, WeaponFX из игры.
   ═══════════════════════════════════════════════════════════════ */
(function(){
'use strict';

const T = 40, MW = 60, MH = 73, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function angDiff(a, b){ let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

/* ─────────────────────────────────────────────────────────────
   НАСТРОЙКИ БАЛАНСА
   ───────────────────────────────────────────────────────────── */
const CFG = {
  PLAYER_HP: 100, MAG: 12, RESERVE: 36, RELOAD_S: 1.3, FIRE_CD: 0.28, PLAYER_DMG: 20,
  MP5_MAG: 25, MP5_RELOAD_S: 1.6, MP5_FIRE_CD: 0.13, MP5_DMG: 16,
  ARMOR_MAX: 75, ARMOR_REDUCE: 0.15,
  MED_INSTANT_HEAL: 35, MED_INV_HEAL: 30, MED_INV_MAX: 2,
  ADR_INV_MAX: 2, ADR_USE_TIME: 2.0, ADR_DURATION: 15.0, ADR_SPEED_MULT: 1.15, ADR_TOTAL_HEAL: 65, ADR_SPAWN_CHANCE: 0.45,
  DEAD_HAND_INTRO: 16.7,
  DEAD_HAND_TIME: 90.0,
  DEAD_HAND_AUDIO: 'sounds/az5/dead-hand-protocol.mp3',
  ALPHA_RANDOM_AUDIO: 'sounds/az5/alpha-random-detonation.mp3',
  ALPHA_RANDOM_INTRO: 15.0,
  ALPHA_RANDOM_TIME: 90.0,
  ALPHA_RANDOM_CHANCE_NORMAL: 0.002,
  ALPHA_RANDOM_CHANCE_SECURITY: 0.006,
  ALPHA_RANDOM_HIGH_MULT: 2.0,
  STERIL_START: 15 * 60,
  // Сжатый таймер ЗЛС как в SCP:SL: на экранах 15:00 -> 10:00 -> 05:00 -> 01:00 -> 00:30 -> 00:00,
  // а реального времени проходит ровно 11:45 (705 с): три ускоренных блока по 3:35 и честная 1:1 последняя минута.
  STERIL_REAL_START: 11 * 60 + 45,
  STERIL_REAL_AT_10M: 490,
  STERIL_REAL_AT_5M: 275,
  STERIL_REAL_AT_1M: 60,
  STERIL_GAS_DPS_SHARE: 0.25,
  WALK: 95, RUN: 170, STICK_R: 62, RUN_AT: 0.85,
  VIS: 380,                       // дальность обзора игрока (px)
  GUARDS_HP: 55, EPS_HP: 100,
  CASSIE_LIMIT: 5.0,              // накопленные подтверждённые улики до общей тревоги
  CASSIE_DECAY: 0.12,             // постепенное затухание улик в сек
  MOGA_DELAY: 20,                 // сек от тревоги до прибытия Epsilon-11
  SQUAD: 10,
  REINF_LOSS: 0.5, REINF_CHANCE: 0.5, REINF_DELAY: 15,
  GLASS_CAM_SHARE: [0.05, 0.15],  // доля уязвимых камер за забег
  ALPHA_HOLD: 3.0,
  GUARD_VISION: 235, GUARD_FOV: 1.65, GUARD_REACTION: 1.05,
  GUARD_DAMAGE: 6, GUARD_SPREAD: 0.11, GUARD_FIRE_CD: 0.95,
  GUARD_COUNT_MIN: 20, GUARD_COUNT_MAX: 20, CHALLENGE_TIME: 3.5,
  KPP_AUTO_CLOSE: 7.0, KPP_BLINK_WIN: 1.8,
  RADIO_REINF_MAX: 3, RADIO_REINF_HOPS: 4, ALARM_REINF_MAX: 4,
  FLANK_MIN_UNITS: 2, FLANK_AVOID_COST: 7,
  SCIENTIST_COUNT_MIN: 6, SCIENTIST_COUNT_MAX: 10,
  ENGINEER_COUNT_MIN: 6, ENGINEER_COUNT_MAX: 10
};

/* ─────────────────────────────────────────────────────────────
   КАРТА: комнаты (в тайлах) и двери. Граф связей считается сам.
   ───────────────────────────────────────────────────────────── */
const AZ5_MAP = (window.AZ5_DATA && window.AZ5_DATA.createMap)
  ? window.AZ5_DATA.createMap(T)
  : (() => { throw new Error('AZ-5: не подключён js/az5/az5_map.js'); })();
const { ROOMS, ROOM, GLASS_TILES, GATE_ROOM_IDS, LCZ_ROOMS, START_SCENARIOS, SAFE_START_ROOMS, DOORS, GATE_DEFS, INTERCOM, ALPHA_PAD, POWER_PANEL, CORRIDOR_ROOMS, KPP_LINK_WALLS } = AZ5_MAP;
const AZ5_LORE = (window.AZ5_DATA && window.AZ5_DATA.LORE) || { docs: [], notes: [] };
const AZ5_LOOT = (window.AZ5_DATA && window.AZ5_DATA.LOOT) || {
  rareStoreChance: 0.12, goldCoinBonusChance: 0.18, goldCoinFloorChance1: 0.35, goldCoinFloorChance2: 0.15,
  goldCoinScore: 5000, extraArmorChance: 0.5, powerFlashlightChance: 0.55, lczMedChance: 0.65, lczExtraAmmoChance: 0.6,
  score: { evacLift: 15000, evacAlpha: 32000, killBase: 250, killBonusSciEng: 250, killBonusGuard: 1000, killBonusEps: 2500, lootItem: 25, note: 125, multDeadHand: 1.25, multPacifist: 1.55, ptsPerCoin: 250 },
  getPools: () => ({ guaranteedL3: [], mainLoot: [], mainMed: [], adr: [], lczMed: [], lczAmmo: [], extraArmor: [], flashlight: [], coin: [] })
};
const LOOT_POOLS = AZ5_LOOT.getPools(ROOM);
const AZ5_DECOR = (window.AZ5_DATA && window.AZ5_DATA.DECOR) || {
  buildWallLamps: () => [],
  drawWallLamps: () => {},
  drawCustomFurniture: () => false,
  groupHistory: (h) => (h || []).map(item => ({ isSeries: false, item })),
  drawKppScreens: () => {}
};
const ALPHA_RANDOM_SECURITY_ROOMS = new Set([2, 7, 8, 25, 26, 33, 46, 50, 51, 52, 53, 54, 55, 56, 57]);
const NO_CAM_ROOMS = new Set([
  ROOM.REST, ROOM.LCZ_REST_D,
  ROOM.LCZ_LAUNDRY, ROOM.LCZ_WC, ROOM.LCZ_LOCKER,
  ROOM.LCZ_D1, ROOM.LCZ_D2, ROOM.LCZ_CELL_A, ROOM.LCZ_CELL_B, ROOM.LCZ_RES_CELL,
  ROOM.MED, ROOM.LCZ_MED
]);
let wallLamps = [];
let dialogueOpen = false;
const AZ5_DIALOGUES = (window.AZ5_DATA && window.AZ5_DATA.DIALOGUES) || {
  drawSpecialDetails: () => {},
  openModal: () => {},
  closeModal: () => {}
};
const RESTRICTED_CIVILIAN_ROOMS = new Set([
  ROOM.ARMORY, ROOM.CHECK, ROOM.LCZ_SEC_A, ROOM.LCZ_SEC_B,
  ROOM.KPP_A_BOOTH, ROOM.KPP_B_BOOTH, ROOM.GATE_A, ROOM.GATE_B, ROOM.ALPHA
]);
let lastCardKeys = {};
const ROOM_ACCESS = { [ROOM.LOBBY]:0, [ROOM.OFFICE]:1, [ROOM.CHECK]:0, [ROOM.LAB]:1, [ROOM.SERVER]:2, [ROOM.CORR]:0, [ROOM.STORE]:0, [ROOM.ARMORY]:2, [ROOM.ALPHA]:2, [ROOM.ENTRY]:0, [ROOM.STAFF]:0, [ROOM.MED]:1, [ROOM.TECH]:1, [ROOM.POWER]:1, [ROOM.NORTH]:0, [ROOM.EAST]:0, [ROOM.ELEC_LAB]:2, [ROOM.SOUTH]:0, [ROOM.ARCHIVE]:3, [ROOM.LOADING]:0, [ROOM.VERT]:0, [ROOM.REST]:0, [ROOM.STAFF_ARCHIVE]:1, [ROOM.WORKSHOP]:1, [ROOM.STORE_ARMORY_PASS]:0, [ROOM.GATE_A]:3, [ROOM.GATE_B]:3 };
let grid, roomAt, doorMap, doors, gateMap, gates, glassMap, adj, hopsM, explored;
let furniture = []; // физические объекты окружения; создаются заново на каждый забег

function setDoorOpen(d, open){
  if (!d) return;
  const target = !!open;
  if (d.linkGroup && Array.isArray(doors)){
    const groupDoors = doors.filter(od => od.linkGroup === d.linkGroup);
    const wasOpen = groupDoors.some(od => od.open);
    groupDoors.forEach(od => { if (!od.sterilLocked) od.open = target; });
    if (G){
      if (!G.kppTimers) G.kppTimers = { kpp_a: 0, kpp_b: 0 };
      if (target && !wasOpen) G.kppTimers[d.linkGroup] = CFG.KPP_AUTO_CLOSE;
      else if (!target) G.kppTimers[d.linkGroup] = 0;
    }
  } else {
    d.open = target;
  }
}
function updateKppAutoClose(dt){
  if (!G || !Array.isArray(doors)) return;
  if (!G.kppTimers) G.kppTimers = { kpp_a: 0, kpp_b: 0 };
  for (const g of Object.keys(KPP_LINK_WALLS)){
    const gd = doors.filter(od => od.linkGroup === g);
    if (!gd.length) continue;
    if (G.steril && !G.steril.active && G.steril.timeLeft <= 30){
      G.kppTimers[g] = CFG.KPP_AUTO_CLOSE;
      continue;
    }
    const isOpen = gd.some(od => od.open);
    if (!isOpen){ G.kppTimers[g] = 0; continue; }
    if (G.kppTimers[g] <= 0) G.kppTimers[g] = CFG.KPP_AUTO_CLOSE;
    G.kppTimers[g] = Math.max(0, G.kppTimers[g] - dt);
    if (G.kppTimers[g] <= 0){
      if (gd.some(od => someoneInDoor(od))){
        G.kppTimers[g] = 0.15;
      } else {
        setDoorOpen(gd[0], false);
        const w = KPP_LINK_WALLS[g];
        if (G.p && dist(G.p.x, G.p.y, (w.x + 0.5) * T, (w.y + 0.5) * T) < 520){
          try { sfx.door(); } catch(e){}
        }
      }
    }
  }
}
function buildMap(){
  grid = new Uint8Array(MW * MH).fill(1);
  roomAt = new Int16Array(MW * MH).fill(-1);
  doorMap = {};
  gateMap = {};
  glassMap = new Set(GLASS_TILES.map(gt => gt.y * MW + gt.x));
  gates = [];
  ROOMS.forEach((r, i) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++){
      grid[y * MW + x] = 0; roomAt[y * MW + x] = i;
    }
    r.cx = (r.x + r.w / 2) * T; r.cy = (r.y + r.h / 2) * T;
  });
  adj = ROOMS.map(() => new Set());
  doors = [];
  DOORS.forEach((src, index) => {
    const x = src.x, y = src.y, cell = y * MW + x;
    // Дверь разрешена только в исходной стене, с двумя разными зонами
    // по противоположным сторонам. Клетки внутри пола/комнаты отбрасываем.
    if (x <= 0 || y <= 0 || x >= MW - 1 || y >= MH - 1 || grid[cell] === 0) return;
    const lr = [roomAt[cell - 1], roomAt[cell + 1]], ud = [roomAt[cell - MW], roomAt[cell + MW]];
    const pair = lr[0] >= 0 && lr[1] >= 0 && lr[0] !== lr[1] ? lr :
                 ud[0] >= 0 && ud[1] >= 0 && ud[0] !== ud[1] ? ud : null;
    if (!pair) return;
    const d = { x, y, id: index + 1, open: false, locked: false, req: 0, rooms: pair.slice(), linkGroup: src.linkGroup || null };
    grid[cell] = 0; roomAt[cell] = -2; doorMap[cell] = d; doors.push(d);
    const roomSide = pair.filter(id => !CORRIDOR_ROOMS.has(id));
    d.req = (typeof src.req === 'number') ? src.req : (roomSide.length ? Math.max(...roomSide.map(id => ROOM_ACCESS[id] || 0)) : 0);
    d.label = src.label || (d.req === 0 ? 'без карты' : 'Level ' + d.req);
    adj[pair[0]].add(pair[1]); adj[pair[1]].add(pair[0]);
  });
  // Гарантируем каждой стартовой комнате хотя бы один выход без карты.
  // Если единственная дверь была уровня выше, стартовая дверь получает аварийный режим L0.
  START_SCENARIOS.forEach(sc => {
    const exits=doors.filter(d=>d.rooms.includes(sc.room));
    if(exits.length && !exits.some(d=>d.req===0)){
      exits.sort((a,b)=>a.req-b.req);
      exits[0].req=0; exits[0].label='аварийный выход'; exits[0].startSafe=true;
    }
  });
  // «Альфа» должна иметь ровно один вход, требующий не ниже Level 2.
  const alphaDoors = doors.filter(d => d.rooms.includes(ROOM.ALPHA));
  alphaDoors.forEach((d, i) => { d.req = 2; d.label = 'Level 2'; });
  // Альфа-доступ контролируется отдельно; остальные прямые проёмы к комнате блокируются.
  alphaDoors.slice(1).forEach(d => { d.req = 3; d.label = 'Level 3'; });

  // Связка обходного прохода КПП с правым шлюзом (без прохода через пост охраны)
  adj[ROOM.KPP_A_PASS].add(ROOM.KPP_A_R); adj[ROOM.KPP_A_R].add(ROOM.KPP_A_PASS);
  adj[ROOM.KPP_B_PASS].add(ROOM.KPP_B_R); adj[ROOM.KPP_B_R].add(ROOM.KPP_B_PASS);
  // Оружейная: все входы строго Level 2 (не ниже и не выше).
  doors.filter(d => d.rooms.includes(ROOM.ARMORY)).forEach(d => {
    d.req = 2;
    d.label = 'Level 2';
    d.startSafe = false;
  });

  // Гермоворота Gate A и Gate B: единый двухклеточный проём, ровно один вход со стороны комплекса.
  GATE_DEFS.forEach(def => {
    const tiles = def.tiles.map(t => ({ x: t.x, y: t.y }));
    const cx = tiles.reduce((s, t) => s + (t.x + 0.5) * T, 0) / tiles.length;
    const cy = tiles.reduce((s, t) => s + (t.y + 0.5) * T, 0) / tiles.length;
    const gt = {
      id: def.id,
      name: def.name,
      room: def.room,
      fromRoom: def.fromRoom,
      tiles,
      orientation: def.orientation,
      openTime: def.openTime,
      req: def.req,
      label: 'Level ' + def.req,
      state: 'closed', // 'closed' | 'opening' | 'open'
      openProgress: 0,
      open: false,
      isGate: true,
      cx, cy,
      rooms: [def.fromRoom, def.room],
      elevator: {
        x: def.elevator.x,
        y: def.elevator.y,
        r: def.elevator.r,
        evacTime: def.elevator.evacTime,
        state: 'idle', // 'idle' | 'evacuating' | 'done'
        progress: 0
      }
    };
    tiles.forEach(t => {
      const cell = t.y * MW + t.x;
      grid[cell] = 0;
      roomAt[cell] = -3; // -3 = двухклеточные гермоворота Gate
      gateMap[cell] = gt;
    });
    adj[def.fromRoom].add(def.room);
    adj[def.room].add(def.fromRoom);
    gates.push(gt);
  });

  const n = ROOMS.length;
  hopsM = [];
  for (let s = 0; s < n; s++){
    const dd = new Array(n).fill(99); dd[s] = 0; const q = [s];
    while (q.length){ const a = q.shift(); adj[a].forEach(b => { if (dd[b] === 99){ dd[b] = dd[a] + 1; q.push(b); } }); }
    hopsM.push(dd);
  }
  explored = new Uint8Array(MW * MH);
}

function solid(tx, ty, forPlayer){
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true;
  const i = ty * MW + tx;
  if (grid[i]) return true;
  const d = doorMap[i]; if (d && !d.open && forPlayer) return true;
  const gt = gateMap[i]; if (gt && gt.state !== 'open') return true;
  return false;
}
function blocked(x, y, r, pl){
  const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
  const y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty, pl)) return true;
  // Мебель и ящики — полноценные препятствия, а не только декорации.
  for (const f of furniture) {
    if (!f.solid) continue;
    const cx = clamp(x, f.x - f.w/2, f.x + f.w/2), cy = clamp(y, f.y - f.h/2, f.y + f.h/2);
    if (dist(x, y, cx, cy) < r) return true;
  }
  return false;
}
function roomOf(x, y){
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return -1;
  const id = roomAt[ty * MW + tx];
  if (id === -2) return doorMap[ty * MW + tx].rooms[0];
  if (id === -3) return gateMap[ty * MW + tx].fromRoom;
  return id;
}
function walkable(x, y){ return !blocked(x, y, 8, false); }
function randPointInRoom(id){
  const r = ROOMS[id];
  for (let i = 0; i < 12; i++){
    const x = (r.x + 0.8 + Math.random() * (r.w - 1.6)) * T, y = (r.y + 0.8 + Math.random() * (r.h - 1.6)) * T;
    if (walkable(x, y)) return { x, y };
  }
  return { x: r.cx, y: r.cy };
}

/* Видимость по прямой (шаг 8 px). Закрытые двери взгляд не блокируют. */
function los(x1, y1, x2, y2, blockGlass){
  const d = dist(x1, y1, x2, y2), n = Math.ceil(d / 8);
  for (let i = 1; i < n; i++){
    const t = i / n;
    const tx = Math.floor((x1 + (x2 - x1) * t) / T), ty = Math.floor((y1 + (y2 - y1) * t) / T);
    if (solid(tx, ty, false) && (blockGlass || !(glassMap && glassMap.has(ty * MW + tx)))) return false;
    const di = doorMap[ty * MW + tx]; if (di && !di.open) return false;
    const gi = gateMap[ty * MW + tx]; if (gi && gi.state !== 'open') return false;
  }
  return true;
}
function castRay(x, y, a, maxD, mark, blockGlass){
  const c = Math.cos(a), s = Math.sin(a);
  let d = 0;
  while (d < maxD){
    d += 6;
    const tx = Math.floor((x + c * d) / T), ty = Math.floor((y + s * d) / T);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return d;
    if (mark) explored[ty * MW + tx] = 1;
    const ti = ty * MW + tx;
    const isGlass = glassMap && glassMap.has(ti);
    if ((grid[ti] && (!isGlass || blockGlass)) || (doorMap[ti] && !doorMap[ti].open) || (gateMap[ti] && gateMap[ti].state !== 'open')) return d;
  }
  return maxD;
}

/* Поиск пути по тайлам с учётом уровня доступа и опционального штрафа для обхода/фланга. */
function findPath(sx, sy, tx, ty, maxDoorReq = 99, flankCtx = null){
  const s = Math.floor(sy / T) * MW + Math.floor(sx / T);
  const g = Math.floor(ty / T) * MW + Math.floor(tx / T);
  if (s === g) return [{ x: tx, y: ty }];
  if (grid[g]) return [];
  const total = MW * MH;
  const prev = new Int32Array(total).fill(-1);
  let found = false;
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  if (!flankCtx || !flankCtx.avoidTiles || flankCtx.avoidTiles.size === 0){
    prev[s] = s;
    const q = [s]; let h = 0;
    while (h < q.length){
      const a = q[h++];
      if (a === g){ found = true; break; }
      const ax = a % MW, ay = (a / MW) | 0;
      for (let k = 0; k < 4; k++){
        const bx = ax + nb[k][0], by = ay + nb[k][1];
        if (bx < 0 || by < 0 || bx >= MW || by >= MH) continue;
        const b = by * MW + bx;
        if (grid[b] || prev[b] !== -1) continue;
        const dObj = doorMap[b];
        if (dObj && dObj.req > maxDoorReq) continue;
        const gObj = gateMap[b];
        if (gObj && gObj.state !== 'open' && maxDoorReq < 3) continue;
        prev[b] = a; q.push(b);
      }
    }
  } else {
    const avoid = flankCtx.avoidTiles;
    const avoidCost = Math.max(2, flankCtx.avoidCost || 7);
    const distArr = new Int32Array(total).fill(0x3fffffff);
    distArr[s] = 0; prev[s] = s;
    const buckets = [[]];
    buckets[0].push(s);
    let curCost = 0, queued = 1;
    while (queued > 0){
      while (curCost < buckets.length && (!buckets[curCost] || buckets[curCost].length === 0)) curCost++;
      if (curCost >= buckets.length) break;
      const a = buckets[curCost].pop();
      queued--;
      if (curCost > distArr[a]) continue;
      if (a === g){ found = true; break; }
      const ax = a % MW, ay = (a / MW) | 0;
      for (let k = 0; k < 4; k++){
        const bx = ax + nb[k][0], by = ay + nb[k][1];
        if (bx < 0 || by < 0 || bx >= MW || by >= MH) continue;
        const b = by * MW + bx;
        if (grid[b]) continue;
        const dObj = doorMap[b];
        if (dObj && dObj.req > maxDoorReq) continue;
        const gObj = gateMap[b];
        if (gObj && gObj.state !== 'open' && maxDoorReq < 3) continue;
        const stepCost = (b !== g && avoid.has(b)) ? avoidCost : 1;
        const nd = curCost + stepCost;
        if (nd < distArr[b]){
          distArr[b] = nd;
          prev[b] = a;
          if (!buckets[nd]) buckets[nd] = [];
          buckets[nd].push(b);
          queued++;
        }
      }
    }
  }
  if (!found) return [];
  const out = []; let c = g;
  while (c !== s){ out.push({ x: (c % MW) * T + T / 2, y: ((c / MW) | 0) * T + T / 2 }); c = prev[c]; }
  out.reverse();
  out[out.length - 1] = { x: tx, y: ty };
  return out;
}

/* ─────────────────────────────────────────────────────────────
   ЗВУК (WeaponFX из игры, если подключён)
   ───────────────────────────────────────────────────────────── */
const sfx = {
  shot(){ fx('noise', { dur: .13, filter: 'lowpass', freq: 1900, gain: .4 }); fx('tone', { type: 'square', f0: 300, f1: 70, dur: .1, gain: .12 }); },
  far(){ fx('noise', { dur: .1, filter: 'lowpass', freq: 900, gain: .16 }); },
  reload(){ fx('noise', { dur: .04, filter: 'bandpass', freq: 2200, q: 5, gain: .2 }); fx('tone', { type: 'square', f0: 500, f1: 300, dur: .05, gain: .05, delay: .5 }); },
  pick(){ fx('tone', { type: 'sine', f0: 800, f1: 1200, dur: .1, gain: .12 }); },
  hit(){ fx('tone', { type: 'sine', f0: 160, f1: 60, dur: .12, gain: .3 }); },
  alarm(){ fx('tone', { type: 'sawtooth', f0: 520, f1: 340, dur: .5, gain: .14 }); fx('tone', { type: 'sawtooth', f0: 520, f1: 340, dur: .5, gain: .14, delay: .6 }); },
  glass(){ fx('noise', { dur: .15, filter: 'highpass', freq: 3000, gain: .2 }); },
  win(){ fx('tone', { type: 'sine', f0: 660, f1: 990, dur: .4, gain: .2 }); }
};
function fx(kind, o){ try { if (typeof WeaponFX !== 'undefined' && WeaponFX[kind]) WeaponFX[kind](o); } catch(e){} }

/* ─────────────────────────────────────────────────────────────
   СОСТОЯНИЕ
   ───────────────────────────────────────────────────────────── */
let host, cv, ctx, cssW = 0, cssH = 0, dpr = 1, S = 1;
let raf = 0, lastT = 0, running = false, resolveFn = null;
let G = null;                 // мир забега
let alphaTerminalActive = false;
let alphaTerminalInst = null;
let lastStartScenario = -1;
let now = 0;                  // игровое время, сек
const inp = {
  mv: { id: null, ox: 0, oy: 0, x: 0, y: 0 },
  aim: { id: null, ox: 0, oy: 0, x: 0, y: 0 },
  keys: {}, mouse: { x: 0, y: 0, has: false, down: false },
  use: false, useId: null, fire: false, fireId: null
};
const bound = [];

/* Достижимость с учётом уже имеющегося уровня карты доступа. */
function reachableRooms(startRoom, accessLevel){
  const seen = new Set([startRoom]), q = [startRoom];
  for (let h = 0; h < q.length; h++){
    const a = q[h];
    doors.forEach(d => {
      if (d.req > accessLevel || d.rooms.length !== 2 || !d.rooms.includes(a)) return;
      const b = d.rooms[0] === a ? d.rooms[1] : d.rooms[0];
      if (!seen.has(b)){ seen.add(b); q.push(b); }
    });
  }
  return seen;
}
function validStartScenario(s){
  const r = reachableRooms(s.room, 0);
  return r.size > 1 && [...r].some(id => id !== ROOM.ALPHA && ROOMS[id].w >= 3 && ROOMS[id].h >= 3);
}
function heldCardLevel(P){ return [3, 2, 1].find(level => P.cards[level]) || 0; }
function hasAccess(P, requiredLevel){ return requiredLevel <= 0 || heldCardLevel(P) >= requiredLevel; }
function safeItemPoint(roomId){
  const r = ROOMS[roomId];
  for (let i=0;i<30;i++){
    const x=(r.x+1+Math.random()*Math.max(.1,r.w-2))*T;
    const y=(r.y+1+Math.random()*Math.max(.1,r.h-2))*T;
    if (walkable(x, y) &&
  !furniture.some(f => Math.abs(f.x - x) < f.w / 2 + 13 && Math.abs(f.y - y) < f.h / 2 + 13) &&
  !(G && G.items && G.items.some(it => !it.taken && dist(it.x, it.y, x, y) < 30)) &&
  !(G && G.guards && G.guards.some(g => !g.dead && dist(g.x, g.y, x, y) < 36)) &&
  !(G && G.eps && G.eps.some(e => !e.dead && dist(e.x, e.y, x, y) < 36))) return { x, y };
  }
  return {x:r.cx,y:r.cy};
}
function safeItemPointNear(fx, fy, roomId){
  const radii = [22, 30, 38];
  const angles = [Math.PI/2, -Math.PI/2, 0, Math.PI, Math.PI/4, 3*Math.PI/4, -Math.PI/4, -3*Math.PI/4];
  for (const rad of radii){
    for (const ang of angles){
      const x = fx + Math.cos(ang) * rad;
      const y = fy + Math.sin(ang) * rad;
      if (roomOf(x, y) !== roomId) continue;
      if (!walkable(x, y)) continue;
      if (furniture.some(o => Math.abs(o.x - x) < o.w / 2 + 6 && Math.abs(o.y - y) < o.h / 2 + 6)) continue;
      return { x, y };
    }
  }
  return safeItemPoint(roomId);
}
function placeProgressionCards(startRoom){
  const excludedRooms = new Set([ROOM.CHECK, ROOM.ALPHA, ...GATE_ROOM_IDS]);
  const isCardFurniture = f => f.searchable && (f.type === 'crate' || f.type === 'desk') && !excludedRooms.has(f.room);
  const usedIds = new Set();
  const usedRoomsThisRun = new Set();
  const keyOf = f => f.room + ':' + Math.round(f.x) + ',' + Math.round(f.y);

  const ensurePool = (reachableSet) => {
    const pool = furniture.filter(f => isCardFurniture(f) && reachableSet.has(f.room) && !usedIds.has(f.id));
    if (pool.length) return pool;
    // Резервный ящик: только в достижимой комнате, не в интеркоме/Альфе/Гейтах и не в коридоре.
    const candidates = [...reachableSet].filter(id =>
      id !== ROOM.CHECK && id !== ROOM.ALPHA && !CORRIDOR_ROOMS.has(id) && !GATE_ROOM_IDS.has(id) &&
      ROOMS[id] && ROOMS[id].w >= 4 && ROOMS[id].h >= 4);
    if (!candidates.length) return [];
    let prefer = candidates.filter(id => !usedRoomsThisRun.has(id));
    if (!prefer.length) prefer = candidates;
    const roomId = prefer[Math.floor(Math.random() * prefer.length)];
    const pos = safeItemPoint(roomId);
    const f = { id: 'fc' + (furniture.length + 1 + ((Math.random() * 1000) | 0)), room: roomId,
                type: 'crate', x: pos.x, y: pos.y, w: 26, h: 26,
                solid: true, searchable: true, searched: false, contents: [] };
    furniture.push(f);
    return [f];
  };

  const placeCard = (level, kind) => {
    const reachable = new Set(reachableRooms(startRoom, level));
    const pool = ensurePool(reachable);
    if (!pool.length) return false;

    // Приоритеты:
    //  1) не тот же ящик, что в прошлом забеге, и не комната, где уже лежит другая карта;
    //  2) не комната, где уже лежит другая карта;
    //  3) не тот же ящик, что в прошлом забеге;
    //  4) любой из пула.
    let filtered = pool.filter(f => keyOf(f) !== lastCardKeys[kind] && !usedRoomsThisRun.has(f.room));
    if (!filtered.length) filtered = pool.filter(f => !usedRoomsThisRun.has(f.room));
    if (!filtered.length) filtered = pool.filter(f => keyOf(f) !== lastCardKeys[kind]);
    if (!filtered.length) filtered = pool;

    const f = filtered[Math.floor(Math.random() * filtered.length)];
    f.contents.length = 0;
    f.contents.push(kind);
    usedIds.add(f.id);
    usedRoomsThisRun.add(f.room);
    lastCardKeys[kind] = keyOf(f);
    return true;
  };

  placeCard(0, 'card1');
  placeCard(1, 'card2');
  placeCard(2, 'card3');
}


function makeFurniture(){
  furniture = [];
  const add = (room, type, x, y, w, h, searchable=false, contents=[]) => {
  const obj={id:'f'+(furniture.length+1),room,type,x,y,w,h,solid:true,searchable,searched:false,contents:contents.slice()};
  if (furniture.some(a => Math.abs(a.x-x) < (a.w+w)/2+7 && Math.abs(a.y-y) < (a.h+h)/2+7)) return null;
  // Не ставим мебель на точку старта любого сценария (иначе игрок застрянет).
  if (START_SCENARIOS.some(sc => {
    const nx = clamp(sc.x, x - w/2, x + w/2), ny = clamp(sc.y, y - h/2, y + h/2);
    return dist(sc.x, sc.y, nx, ny) < 26;
  })) return null;
  // Не перекрываем стены и дверные проёмы углами мебели.
  const corners = [[x-w/2,y-h/2],[x+w/2,y-h/2],[x-w/2,y+h/2],[x+w/2,y+h/2]];
  for (const [cx2, cy2] of corners){
    const tx = Math.floor(cx2 / T), ty = Math.floor(cy2 / T);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null;
    const ci = ty * MW + tx;
    if (grid[ci]) return null;
    if (doorMap[ci]) return null;
  }
  furniture.push(obj); return obj;
};
  // Компактные схемы по назначению помещений. Объекты ставятся в безопасной зоне пола.
  ROOMS.forEach((r,id)=>{ if(CORRIDOR_ROOMS.has(id)||r.w<4||r.h<4||id===ROOM.ALPHA||id===ROOM.CHECK||GATE_ROOM_IDS.has(id)) return;
    const cx=r.cx, cy=r.cy;
    const xL=(r.x+1.1)*T, xR=(r.x+r.w-1.1)*T, yT=(r.y+1.1)*T, yB=(r.y+r.h-1.1)*T;
    const randEmpty = (arr) => Math.random() < 0.25 ? [] : arr;
    if([ROOM.OFFICE,ROOM.CHECK,ROOM.STAFF,ROOM.REST,ROOM.ARCHIVE,ROOM.STAFF_ARCHIVE].includes(id)){
      add(id,'desk',cx-22,cy-15,48,25,true,id===ROOM.ARCHIVE||id===ROOM.STAFF_ARCHIVE?['letter']:['note']);
      add(id,'locker',cx+25,cy+18,24,34,true,['ammo','letter']);
      add(id,'cabinet',xL,yT,24,28,true,randEmpty(['note','letter']));
      add(id,'crate',xR,yB,25,25,true,randEmpty(['ammo','med','note']));
      if(r.w>=7&&r.h>=5) add(id,'shelf',xR,yT+4,24,36,true,randEmpty(['letter','note']));
      if(id===ROOM.REST){ add(id,'sofa',xL+14,yB-4,44,20,true,randEmpty(['note','coin'])); add(id,'sofa',cx+16,yT+4,44,20,true,randEmpty(['med','note'])); add(id,'dining',cx-16,yB-4,40,18,true,randEmpty(['note','letter'])); }
      if(id===ROOM.STAFF){ add(id,'sofa',xL+14,yB-4,44,20,true,randEmpty(['note'])); }
    } else if([ROOM.LAB,ROOM.ELEC_LAB,ROOM.TECH,ROOM.POWER,ROOM.WORKSHOP].includes(id)){
      add(id,'workbench',cx-22,cy-17,48,24,true,['med','note']);
      add(id,'cabinet',cx+24,cy+18,25,32,true,['ammo']);
      add(id,'crate',xL,yB,26,26,true,randEmpty(['ammo','note','med']));
      add(id,'shelf',xR,yT+4,24,34,true,randEmpty(['letter','note']));
      if(r.w>=7) add(id,'crate',xR-4,yB,24,24,true,randEmpty(['ammo','note']));
      if(id===ROOM.POWER){ add(id,'cabinet',cx-24,cy+20,24,30,true,['rare_power_note']); add(id,'crate',cx+24,cy-18,25,25,true,['flashlight','ammo']); add(id,'crate',cx+2,cy+22,25,25,true,['flashlight']); }
    } else if([ROOM.SERVER,ROOM.STORE,ROOM.ARMORY,ROOM.LOADING].includes(id)){
      add(id,'shelf',cx-23,cy-16,24,46,true,['ammo','letter']);
      add(id,'crate',cx+18,cy+16,27,27,true,['ammo']);
      add(id,'crate',xL,yT,26,26,true,randEmpty(['ammo','note']));
      add(id,'cabinet',xR,yB,24,28,true,randEmpty(['letter','ammo','med']));
      if(id===ROOM.STORE||id===ROOM.LOADING) add(id,'crate',cx-16,cy+19,26,26,true,['med']);
      if(id===ROOM.STORE){ add(id,'crate',cx-20,cy-20,25,25,true,['flashlight','ammo']); add(id,'crate',cx+2,cy-20,25,25,true,['flashlight']); add(id,'shelf',cx+24,cy+20,24,46,true,['ammo','med']); }
      if(id===ROOM.ARMORY||id===ROOM.LOADING) add(id,'crate',xR,yT,26,26,true,randEmpty(['ammo','med']));
    } else if(id===ROOM.MED){
      add(id,'bed',cx-22,cy-12,48,27,false,[]); add(id,'nightstand',cx-22,cy+18,18,16,true,randEmpty(['med','note']));
      add(id,'cabinet',cx+24,cy+18,24,30,true,['med','note']);
      add(id,'crate',xL,yT,25,25,true,randEmpty(['med','note']));
      add(id,'cabinet',xR,yB,24,28,true,randEmpty(['med','letter']));
    } else if(id===ROOM.LOBBY || id===ROOM.ENTRY){
      add(id,'desk',xL+12,yT,44,22,true,randEmpty(['note','letter']));
      add(id,'crate',xR,yB,26,26,true,randEmpty(['ammo','note']));
      add(id,'cabinet',xL,yB,24,28,true,randEmpty(['med','note']));
    } else if(id===ROOM.LCZ_SERVER){
      add(id,'server',xL+6,yT+10,24,42,true,['letter','note','coin']);
      add(id,'server',xL+6,yB-10,24,42,true,randEmpty(['note','flashlight']));
      add(id,'server',xR-6,yT+10,24,42,true,randEmpty(['letter','ammo']));
      add(id,'server',xR-6,yB-10,24,42,true,randEmpty(['note','coin']));
    } else if(id===ROOM.LCZ_UTIL || id===ROOM.LCZ_SUPPLY){
      add(id,'shelf',xL+4,yT+10,22,44,true,['ammo','flashlight','note']);
      add(id,'shelf',xR-4,yT+10,22,44,true,['ammo','med']);
      add(id,'crate',xL+4,yB-4,26,26,true,['ammo','med']);
      add(id,'crate',xR-4,yB-4,26,26,true,randEmpty(['ammo','flashlight','coin']));
      add(id,'shelf',cx,cy,22,40,true,randEmpty(['ammo','letter']));
    } else if(id===ROOM.LCZ_CANTEEN){
      add(id,'dining',cx-32,cy-18,46,20,true,randEmpty(['note','med']));
      add(id,'dining',cx+32,cy-18,46,20,true,randEmpty(['note','letter']));
      add(id,'dining',cx-32,cy+22,46,20,true,randEmpty(['med','coin']));
      add(id,'dining',cx+32,cy+22,46,20,true,randEmpty(['note']));
      add(id,'cabinet',xL,yT,22,26,true,randEmpty(['med','note']));
    } else if(id===ROOM.LCZ_MED){
      add(id,'bed',xL+10,yT+4,44,24,false,[]);
      add(id,'nightstand',xL+44,yT+4,16,16,true,randEmpty(['med','note']));
      add(id,'bed',xL+10,yB-4,44,24,false,[]);
      add(id,'nightstand',xL+44,yB-4,16,16,true,randEmpty(['med']));
      add(id,'cabinet',xR,yT,24,28,true,['med','med','note']);
      add(id,'crate',xR,yB,25,25,true,['med','adrenaline']);
    } else if(id===ROOM.LCZ_SEC_A || id===ROOM.LCZ_SEC_B){
      add(id,'desk',cx-22,cy-14,44,22,true,['ammo','letter']);
      add(id,'locker',xR,yT+4,24,34,true,['ammo','ammo']);
      add(id,'crate',xL,yB,26,26,true,['ammo','flashlight']);
      add(id,'cabinet',xR,yB,24,28,true,randEmpty(['ammo','med']));
    } else if([ROOM.LCZ_D1,ROOM.LCZ_D2,ROOM.LCZ_CELL_A,ROOM.LCZ_CELL_B,ROOM.LCZ_RES_CELL].includes(id)){
      add(id,'bed',xL+10,yT+4,42,22,false,[]);
      add(id,'nightstand',xL+44,yT+4,16,16,true,randEmpty(['note','coin']));
      add(id,'locker',xR,yB,22,30,true,randEmpty(['note','med']));
      add(id,'crate',xL,yB,22,22,true,randEmpty(['note','coin']));
    } else if(id===ROOM.LCZ_LAUNDRY){
      add(id,'washer',xL,yT+4,24,24,true,randEmpty(['note','coin']));
      add(id,'washer',xL+28,yT+4,24,24,true,randEmpty(['med','note']));
      add(id,'washer',xL,yB-4,24,24,true,randEmpty(['note']));
      add(id,'washer',xL+28,yB-4,24,24,true,randEmpty(['flashlight','note']));
      add(id,'cabinet',xR,yT+4,22,28,true,randEmpty(['med','note']));
      add(id,'crate',xR,yB,24,24,true,randEmpty(['med','note']));
    } else if(id===ROOM.LCZ_WC){
      add(id,'sink',xL,yT+4,22,20,false,[]);
      add(id,'sink',xL+26,yT+4,22,20,false,[]);
      add(id,'toilet',xR,yT+6,20,24,false,[]);
      add(id,'toilet',xR,yB-4,20,24,false,[]);
      add(id,'cabinet',xL,yB,22,24,true,randEmpty(['med','note']));
    } else if(id===ROOM.LCZ_LOCKER){
      add(id,'locker',xL,yT+6,22,34,true,randEmpty(['med','note','flashlight']));
      add(id,'locker',xR,yT+6,22,34,true,randEmpty(['ammo','note']));
      add(id,'dining',cx,cy,38,18,true,randEmpty(['note','letter']));
      add(id,'crate',xR,yB,25,25,true,randEmpty(['med','note']));
    } else if(id===ROOM.LCZ_REST_D){
      add(id,'sofa',xL+14,yT+4,46,20,true,randEmpty(['note','med']));
      add(id,'sofa',xL+14,yB-4,46,20,true,randEmpty(['note','coin']));
      add(id,'dining',cx+10,cy,44,20,true,randEmpty(['med','letter']));
      add(id,'shelf',xR,yT+6,22,38,true,['letter','note']);
      add(id,'cabinet',xR,yB,24,28,true,randEmpty(['med','note']));
    } else if(id===ROOM.LCZ_ARCHIVE || id===ROOM.LCZ_BRIEF){
      add(id,'desk',cx-18,cy-14,46,22,true,['letter','note']);
      add(id,'shelf',xR,yT+4,22,38,true,['letter','note']);
      add(id,'cabinet',xL,yB,24,28,true,randEmpty(['note','coin','med']));
    } else if(id===ROOM.LCZ_LAB_B || id===ROOM.LCZ_ELEC){
      add(id,'workbench',cx-16,cy-14,46,22,true,id===ROOM.LCZ_ELEC?['flashlight','note']:['med','note']);
      add(id,'cabinet',xR,yT,24,28,true,id===ROOM.LCZ_ELEC?['flashlight','ammo']:['note','letter']);
      add(id,'crate',xL,yB,25,25,true,randEmpty(['ammo','med']));
    }
  });
}
function furnitureAtPlayer(){
  return furniture.filter(f=>!f.searched && f.searchable && dist(G.p.x,G.p.y,f.x,f.y)<Math.max(f.w,f.h)/2+28).sort((a,b)=>dist(G.p.x,G.p.y,a.x,a.y)-dist(G.p.x,G.p.y,b.x,b.y))[0]||null;
}
const FOLDER_ROOMS = new Set([
  ROOM.ARCHIVE, ROOM.STAFF_ARCHIVE, ROOM.OFFICE, ROOM.STAFF, ROOM.SERVER, ROOM.LAB,
  ROOM.LCZ_ARCHIVE, ROOM.LCZ_BRIEF, ROOM.LCZ_SERVER, ROOM.LCZ_LAB_B, ROOM.LCZ_SEC_A, ROOM.LCZ_SEC_B,
  ROOM.KPP_A_BOOTH, ROOM.KPP_B_BOOTH
].filter(r => r !== undefined));

function collectFolder(prefix){
  const docs = (AZ5_LORE && AZ5_LORE.docs) ? AZ5_LORE.docs : [];
  const notes = (AZ5_LORE && AZ5_LORE.notes) ? AZ5_LORE.notes : [];
  const used = new Set((G.history || []).map(h => h.title));
  const count = 2 + Math.floor(Math.random() * 4); // от 2 до 5 документов в папке
  const picked = [];
  const pickedTitles = new Set();
  const canPick = (d) => d && d.title && !used.has(d.title) && !pickedTitles.has(d.title);

  // 1) Приоритет: незавершённые скреплённые серии, которые игрок уже начал
  const bySeries = {};
  docs.forEach(d => {
    if (!d.series) return;
    if (!bySeries[d.series]) bySeries[d.series] = [];
    bySeries[d.series].push(d);
  });
  const startedIncomplete = [];
  const unstartedSeries = [];
  Object.keys(bySeries).forEach(sk => {
    const allParts = bySeries[sk].slice().sort((a, b) => (a.part || 0) - (b.part || 0));
    const foundCount = allParts.filter(p => used.has(p.title)).length;
    const missing = allParts.filter(p => !used.has(p.title));
    if (missing.length > 0){
      if (foundCount > 0) startedIncomplete.push(missing);
      else unstartedSeries.push(missing);
    }
  });
  // Перемешаем группы, чтобы папки не были одинаковыми
  const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
  shuffle(startedIncomplete);
  shuffle(unstartedSeries);

  for (const group of startedIncomplete){
    for (const d of group){
      if (picked.length >= count) break;
      if (canPick(d)){ picked.push({ kind: 'document', d }); pickedTitles.add(d.title); }
    }
    if (picked.length >= count) break;
  }
  if (picked.length < count){
    for (const group of unstartedSeries){
      for (const d of group){
        if (picked.length >= count) break;
        if (canPick(d)){ picked.push({ kind: 'document', d }); pickedTitles.add(d.title); }
      }
      if (picked.length >= count) break;
    }
  }
  // 2) Добиваем свежими одиночными документами и записками
  if (picked.length < count){
    const restDocs = shuffle(docs.filter(canPick));
    for (const d of restDocs){
      if (picked.length >= count) break;
      picked.push({ kind: 'document', d }); pickedTitles.add(d.title);
    }
  }
  if (picked.length < count){
    const restNotes = shuffle(notes.filter(canPick));
    for (const n of restNotes){
      if (picked.length >= count) break;
      picked.push({ kind: 'note', d: n }); pickedTitles.add(n.title);
    }
  }
  // Если вообще всё собрано — положим случайные 2 бумаги (не дублируем сверх меры)
  if (!picked.length && docs.length){
    const pool = shuffle(docs.slice());
    for (let i = 0; i < Math.min(2, pool.length); i++) picked.push({ kind: 'document', d: pool[i] });
  }

  let hasPhoto = false;
  const seriesNames = new Set();
  picked.forEach(({ kind, d }) => {
    G.history.push({
      type: kind,
      title: d.title,
      text: d.text,
      img: d.img || null,
      imgCaption: d.imgCaption || null,
      series: d.series || null,
      seriesTitle: d.seriesTitle || null,
      part: d.part || 0,
      total: d.total || 0,
      at: Math.floor(now)
    });
    if (d.img) hasPhoto = true;
    if (d.seriesTitle) seriesNames.add(d.seriesTitle);
  });
  const sLabel = seriesNames.size ? ' · ' + Array.from(seriesNames).slice(0, 2).join(', ') : '';
  msg((prefix || 'Найдена папка') + ': ' + picked.length + ' док.' + (hasPhoto ? ' (+ фото)' : '') + sLabel, '#ffe28a', 6);
  sfx.pick();
  return picked.length;
}

function searchFurniture(f){
  f.searched=true;
  let found=f.contents.length?f.contents[Math.floor(Math.random()*f.contents.length)]:null;
  // Не спавним новые фонари в ящиках/мебели, если у игрока уже есть фонарик
  if (found === 'flashlight' && G.p && G.p.flashlight){
    const alt = f.contents.filter(c => c !== 'flashlight');
    const fallback = ['ammo', 'med', 'letter', 'note'];
    const pool = alt.length ? alt : fallback;
    found = pool[Math.floor(Math.random() * pool.length)];
  }
  const pickUnseen = (pool) => {
    const used = new Set((G.history || []).map(h => h.title));
    const fresh = pool.filter(d => !used.has(d.title));
    const src = fresh.length ? fresh : pool;
    return src[Math.floor(Math.random() * src.length)];
  };
  if(found==='letter'){
    const folderChance = FOLDER_ROOMS.has(f.room) ? 0.35 : 0.12;
    if (Math.random() < folderChance){
      collectFolder('В мебели найдена папка');
    } else {
      const docs=AZ5_LORE.docs;
      const doc=pickUnseen(docs); G.history.push({type:'document',title:doc.title,text:doc.text,img:doc.img||null,imgCaption:doc.imgCaption||null,series:doc.series||null,seriesTitle:doc.seriesTitle||null,part:doc.part||0,total:doc.total||0,at:Math.floor(now)}); msg('Найден документ: '+doc.title+(doc.img?' (+ фото)':'')+' · добавлен в историю', '#a8dfff',5);
    }
    if (Math.random() < AZ5_LOOT.goldCoinBonusChance){ G.items.push({ kind: 'coin', ...safeItemPointNear(f.x, f.y, f.room), taken: false }); msg('Вместе с документом блеснула золотая монетка!', '#ffd95a', 4); }
  } else if(found==='ammo'){G.items.push({kind:'ammo',...safeItemPointNear(f.x,f.y,f.room),taken:false});msg('В мебели найдены патроны.','#ffe08a',3);}
  else if(found==='med'){G.items.push({kind:'med',...safeItemPointNear(f.x,f.y,f.room),taken:false});msg('В мебели найдена аптечка.','#7dffa0',3);}
  else if(found==='coin'){G.items.push({kind:'coin',...safeItemPointNear(f.x,f.y,f.room),taken:false});msg('Внутри блеснула золотая монетка!','#ffd95a',4);}
  else if(found==='flashlight'){G.items.push({kind:'flashlight',...safeItemPointNear(f.x,f.y,f.room),taken:false});msg('Найден фонарь!','#ffe88a',4);}
  else if(found==='adrenaline'){G.items.push({kind:'adrenaline',...safeItemPointNear(f.x,f.y,f.room),taken:false});msg('Найден шприц адреналина!','#7ce8ff',4);}
  else if(found==='note'){ const notes=AZ5_LORE.notes;
    const nt=pickUnseen(notes); G.history.push({type:'note',title:nt.title,text:nt.text,img:nt.img||null,imgCaption:nt.imgCaption||null,series:nt.series||null,seriesTitle:nt.seriesTitle||null,part:nt.part||0,total:nt.total||0,at:Math.floor(now)}); msg('Найдена записка: '+nt.title+(nt.img?' (+ фото)':'')+' · сохранена в истории', '#a8dfff',4);
    if (Math.random() < AZ5_LOOT.goldCoinBonusChance){ G.items.push({ kind: 'coin', ...safeItemPointNear(f.x, f.y, f.room), taken: false }); msg('Под запиской найдена золотая монетка!', '#ffd95a', 4); }
  }
  else if (found && found.startsWith('card')) {
    const lv = Number(found.slice(4));
    const P = G.p;
    const held = heldCardLevel(P);
    if (lv > held){
      for (let k = 1; k < P.cards.length; k++) P.cards[k] = 0;
      P.cards[lv] = 1;
      P.key = true;
      msg('Получена ключ-карта Level ' + lv + '. Она заменяет только карту более низкого уровня.', '#8dffb0', 5);
    } else {
      msg('Найдена карта Level ' + lv + ', но у вас уже есть Level ' + held + '. Высшая карта сохранена.', '#8dffb0', 4);
    }
  } else msg('Ничего полезного.','#c5cbd4',2);
}

function newGame(){
  buildMap();
  now = 0;
  const validScenarios = START_SCENARIOS.map((v, i) => ({ v, i })).filter(x => validStartScenario(x.v));
  const lczValid = validScenarios.filter(x => !x.v.rare);
  const storeValid = validScenarios.filter(x => x.v.rare);
  const pickRareStore = storeValid.length > 0 && Math.random() < AZ5_LOOT.rareStoreChance;
  let scenarioPool = pickRareStore ? storeValid : (lczValid.length ? lczValid : validScenarios);
  const noRepeat = scenarioPool.filter(x => x.i !== lastStartScenario);
  if (noRepeat.length) scenarioPool = noRepeat;
  if (!scenarioPool.length) throw new Error('AZ-5: карта не имеет безопасного проходимого старта');
  const chosen = scenarioPool[Math.floor(Math.random() * scenarioPool.length)];
  const scenario = chosen.v; lastStartScenario = chosen.i;
  const start = { x: scenario.x, y: scenario.y };
  G = {
    startScenario: scenario.name, spawnRoom: scenario.room,
    p: { x: start.x, y: start.y, r: 10, hp: CFG.PLAYER_HP, armor: 0, exitPass: false, cardName: null, ang: scenario.ang,
         weapons: ['pistol'], activeWeapon: 'pistol', magByW: { pistol: CFG.MAG, mp5: CFG.MP5_MAG },
         mag: CFG.MAG, reserve: CFG.RESERVE, spawnGrace: 8, moving: false,
         reload: 0, cd: 0, key: false, cards: [0, 0, 0, 0], medkits: 0, adrenaline: 0, adrUseT: 0, adrActiveT: 0, dead: false, hurt: 0, lastShot: -99, step: 0, room: scenario.room, alphaT: 0, escapeT: 0, room0: scenario.room },
    guards: [], scientists: [], engineers: [], eps: [], squads: [], cams: [], bodies: [], items: [], tracers: [], msgs: [], history: [], historyOpen:false, flashlight:false, powerOut:false, breakers:[],
    alarm: false, alarmSrc: '', alarmRoom: 0, mogaT: -1, moga: false, intercomBusy: false,
    reinfRolled: false, reinfT: -1, heavy: false, epsTotal: 0, epsDead: 0, kills: 0,
    bodyReports: 0, assaultReports: 0, sightReports: 0, lastAssaultShot: -99,
    cas: { ev: 0, lastRoom: -1, lastT: -99, lastPos: null, lastShotEvidence: -99 },
    contact: false, end: null, endT: 0, t0: 0, evac: null, escapeGate: null,
    alphaActive: false, alphaDefused: false, alphaTimeLeft: 120.0, alphaLastTick: 0,
    alphaRandom: { active: false, phase: 'idle', introLeft: 0, timeLeft: CFG.ALPHA_RANDOM_TIME, audioOk: false },
    flowers: { active: false, left: 0, max: 7, placed: [], orbs: [] },
    deadHand: { active: false, phase: 'idle', introLeft: CFG.DEAD_HAND_INTRO, timeLeft: CFG.DEAD_HAND_TIME, done: false, lastSirenT: 0, audioOk: false },
    kppTimers: { kpp_a: 0, kpp_b: 0 },
    lastChallengeMsgT: -99,
    steril: { timeLeft: CFG.STERIL_START, realLeft: CFG.STERIL_REAL_START, lastDisplayLeft: CFG.STERIL_START, active: false, gasOn: false, announced: new Set(), lastCountdown: -1, evacOpened: false, earlyEvacRolled: false, escortMsgShown: false },
    paused: false, startedAt: Date.now(), endedAt: null,
    coinsAwarded: false,
    stats: { shotsFired: 0, ammoCollected: 0, medsCollected: 0, adrCollected: 0, goldCoins: 0, peacefulKilled: 0, hpLost: 0, killsByKind: { guard: 0, eps: 0, scientist: 0, engineer: 0 } }
  };
  makeFurniture();
  wallLamps = AZ5_DECOR.buildWallLamps(ROOMS, grid, doorMap, MW, MH, T, CORRIDOR_ROOMS, GLASS_TILES);
const pr = ROOMS[ROOM.POWER];
G.breakers = [];
{
  const wanted = 2 + Math.floor(Math.random() * 4); // 2..5 рубильников
  let tries = 0;
  while (G.breakers.length < wanted && tries < 400){
    tries++;
    const bx = (pr.x + 1 + Math.random() * Math.max(0.1, pr.w - 2)) * T;
    const by = (pr.y + 1 + Math.random() * Math.max(0.1, pr.h - 2)) * T;
    if (!walkable(bx, by)) continue;
    if (furniture.some(f => Math.abs(f.x - bx) < f.w/2 + 16 && Math.abs(f.y - by) < f.h/2 + 16)) continue;
    if (G.breakers.some(b => dist(b.x, b.y, bx, by) < 44)) continue;
    if (Math.abs(bx - POWER_PANEL.x) < 80 && Math.abs(by - POWER_PANEL.y) < 40) continue; // не залезаем на щиток
    G.breakers.push({ x: bx, y: by, on: true, id: G.breakers.length + 1, required: false });
  }
  if (!G.breakers.length) G.breakers.push({ x: pr.cx, y: pr.cy, on: true, id: 1, required: false });

  // Случайное непустое подмножество "главных" рубильников (1..N).
  // Питание уходит только когда все главные OFF и все резервные ON.
  // Набор и количество главных — разные каждый забег.
  const n = G.breakers.length;
  const reqCount = 1 + Math.floor(Math.random() * n);
  const idxs = G.breakers.map((_, i) => i);
  for (let i = idxs.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [idxs[i], idxs[j]] = [idxs[j], idxs[i]]; }
  idxs.slice(0, reqCount).forEach(i => { G.breakers[i].required = true; });
}
  /* Охрана распределяется заново в каждом забеге. Стартовая комната и её
     непосредственные соседи временно исключены, чтобы не было мгновенного контакта. */
  const protectedStartRooms = new Set([scenario.room, ...Array.from(adj[scenario.room] || [])]);
  const guardBufferRooms = new Set(protectedStartRooms);
  protectedStartRooms.forEach(rid => (adj[rid] || []).forEach(n => guardBufferRooms.add(n)));
  const patrolRooms = ROOMS.map((_, i) => i).filter(i => !SAFE_START_ROOMS.has(i) && !guardBufferRooms.has(i) && !GATE_ROOM_IDS.has(i) && i !== ROOM.ALPHA && i !== ROOM.VERT);
  for (let i = patrolRooms.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [patrolRooms[i], patrolRooms[j]] = [patrolRooms[j], patrolRooms[i]]; }
  const guardCount = Math.floor(rnd(CFG.GUARD_COUNT_MIN, CFG.GUARD_COUNT_MAX + 1));
  for (let i = 0; i < guardCount; i++){
    const rid = patrolRooms[i % patrolRooms.length], pos = randPointInRoom(rid);
    const a = randPointInRoom(rid), b = randPointInRoom(rid);
    G.guards.push(mkGuard(pos.x, pos.y, [a, b]));
  }
  /* Учёные и инженеры: спавнятся и патрулируют только в помещениях с доступом L0–L1. */
  const civAllowed = [...reachableRooms(scenario.room, 1)].filter(i => !RESTRICTED_CIVILIAN_ROOMS.has(i) && i !== ROOM.VERT && !CORRIDOR_ROOMS.has(i) && ROOMS[i].w >= 4 && ROOMS[i].h >= 4);
  const sciPrefer = civAllowed.filter(i => [ROOM.LAB, ROOM.MED, ROOM.OFFICE, ROOM.STAFF_ARCHIVE, ROOM.STAFF, ROOM.REST, ROOM.LCZ_LAB_B, ROOM.LCZ_MED, ROOM.LCZ_ARCHIVE].includes(i));
  const engPrefer = civAllowed.filter(i => [ROOM.POWER, ROOM.TECH, ROOM.WORKSHOP, ROOM.STORE, ROOM.LOADING, ROOM.LCZ_ELEC, ROOM.LCZ_SERVER, ROOM.LCZ_UTIL].includes(i));
  const sciPool = sciPrefer.length ? sciPrefer : (civAllowed.length ? civAllowed : [scenario.room]);
  const engPool = engPrefer.length ? engPrefer : (civAllowed.length ? civAllowed : [scenario.room]);
  const sciCount = Math.floor(rnd(CFG.SCIENTIST_COUNT_MIN, CFG.SCIENTIST_COUNT_MAX + 1));
  for (let i = 0; i < sciCount; i++){
    const rid = sciPool[i % sciPool.length];
    const r2 = sciPool[(i + 1) % sciPool.length];
    const pos = randPointInRoom(rid);
    G.scientists.push(mkScientist(pos.x, pos.y, [randPointInRoom(rid), randPointInRoom(r2)]));
  }
  const engCount = Math.floor(rnd(CFG.ENGINEER_COUNT_MIN, CFG.ENGINEER_COUNT_MAX + 1));
  for (let i = 0; i < engCount; i++){
    const rid = engPool[i % engPool.length];
    const r2 = engPool[(i + 1) % engPool.length];
    const pos = randPointInRoom(rid);
    G.engineers.push(mkEngineer(pos.x, pos.y, [randPointInRoom(rid), randPointInRoom(r2)]));
  }
  const hanjiRooms = [ROOM.LCZ_ELEC, ROOM.LCZ_SERVER, ROOM.POWER, ROOM.TECH, ROOM.WORKSHOP].filter(rid => ROOMS[rid] && !RESTRICTED_CIVILIAN_ROOMS.has(rid));
  if (hanjiRooms.length){
    const hR1 = hanjiRooms[Math.floor(Math.random() * hanjiRooms.length)];
    const hR2 = hanjiRooms[(hanjiRooms.indexOf(hR1) + 1) % hanjiRooms.length];
    const hp = randPointInRoom(hR1);
    const hanji = mkEngineer(hp.x, hp.y, [randPointInRoom(hR1), randPointInRoom(hR2)]);
    hanji.special = 'hanji';
    hanji.displayName = 'Инженер Ханджи';
    hanji.brave = false;
    hanji.maxDoorReq = 2;
    hanji.noKillBonus = true;
    hanji.gaveCard = false;
    G.engineers.push(hanji);
  }
  const qRooms = [ROOM.LCZ_LAB_B, ROOM.LCZ_ARCHIVE, ROOM.LCZ_MED, ROOM.LAB, ROOM.MED, ROOM.OFFICE].filter(rid => ROOMS[rid] && !RESTRICTED_CIVILIAN_ROOMS.has(rid));
  if (qRooms.length){
    const qR1 = qRooms[Math.floor(Math.random() * qRooms.length)];
    const qR2 = qRooms[(qRooms.indexOf(qR1) + 1) % qRooms.length];
    const qp = randPointInRoom(qR1);
    const profQ = mkScientist(qp.x, qp.y, [randPointInRoom(qR1), randPointInRoom(qR2)]);
    profQ.special = 'professor_q';
    profQ.displayName = 'Профессор Кью';
    profQ.brave = false;
    profQ.maxDoorReq = 2;
    profQ.noKillBonus = true;
    profQ.gaveCard = false;
    profQ.gaveExitPass = false;
    G.scientists.push(profQ);
  }
  const floweryRooms = [ROOM.LCZ_CELL_A, ROOM.LCZ_CELL_B].filter(rid => ROOMS[rid]);
  if (floweryRooms.length){
    const fRid = floweryRooms[Math.floor(Math.random() * floweryRooms.length)];
    const fp = { x: ROOMS[fRid].cx, y: ROOMS[fRid].cy };
    const flowery = mkScientist(fp.x, fp.y, [fp]);
    flowery.special = 'flowery';
    flowery.displayName = 'Флаури';
    flowery.brave = false;
    flowery.maxDoorReq = 0;
    flowery.noKillBonus = true;
    flowery.trust = 0;
    flowery.strikes = 0;
    flowery.gaveL3Hint = false;
    flowery.didDistract = false;
    flowery.gaveCoin = false;
    flowery.gaveSecret = false;
    flowery.gaveFlowers = false;
    flowery.speed = 0;
    flowery.runSp = 0;
    G.scientists.push(flowery);
  }
  /* Камеры стоят в случайных точках обычных помещений и имеют разный сектор обзора. */
  ROOMS.forEach((r, i) => {
    if (SAFE_START_ROOMS.has(i) || NO_CAM_ROOMS.has(i) || protectedStartRooms.has(i) || GATE_ROOM_IDS.has(i)) return;
    const pos = randPointInRoom(i), dir = rnd(0, TAU);
    G.cams.push({ x: pos.x, y: pos.y, room: i, dir, cur: dir, sweep: rnd(0, 6), range: rnd(230, 330), fov: rnd(Math.PI * 0.48, Math.PI * 0.76),
                  hearT: 0, hearAng: 0, glass: false, hp: 30, dead: false, sees: false, lastShotSeen: -99 });
  });
  G.cams.forEach(c => c.cur = c.dir);
  const nGlass = Math.max(1, Math.round(G.cams.length * rnd(CFG.GLASS_CAM_SHARE[0], CFG.GLASS_CAM_SHARE[1])));
  for (let i = 0; i < nGlass; i++) G.cams[Math.floor(Math.random() * G.cams.length)].glass = true;
  /* Предметы распределяются случайно по подходящим помещениям. Ключ всегда один. */
  const putItem = (kind, rooms) => {
    const candidates = rooms.filter(rid => !protectedStartRooms.has(rid));
    const pool = candidates.length ? candidates : rooms;
    const rid = pool[Math.floor(Math.random() * pool.length)], pos = randPointInRoom(rid);
    G.items.push({ kind, x: pos.x, y: pos.y, taken: false });
  };
  placeProgressionCards(scenario.room);
  // Гарантированный дополнительный источник карты Level 3 в L2-доступном секторе повышенной безопасности
  // (не меняет спавн ящиков и базовую логику карт DeepSeek, но исключает ситуацию без найденной L3).
  const guaranteedL3Rooms = LOOT_POOLS.guaranteedL3.filter(rid => ROOMS[rid]);
  const l3Room = guaranteedL3Rooms[Math.floor(Math.random() * guaranteedL3Rooms.length)];
  const l3Pos = safeItemPoint(l3Room);
  G.items.push({ kind: 'card3', x: l3Pos.x, y: l3Pos.y, taken: false, guaranteedL3: true });
  // Снаряжение в Оружейной (доступ строго Level 2): MP-5, бронежилет и дополнительные патроны
  G.items.push({ kind: 'mp5', ...safeItemPoint(ROOM.ARMORY), taken: false });
  G.items.push({ kind: 'armor', ...safeItemPoint(ROOM.ARMORY), taken: false });
  for (let i = 0; i < 3; i++) G.items.push({ kind: 'ammo', ...safeItemPoint(ROOM.ARMORY), taken: false });
  const lootRooms = LOOT_POOLS.mainLoot;
  const ammoCount = Math.floor(rnd(4, 7)), medCount = Math.floor(rnd(2, 4));
  for (let i = 0; i < ammoCount; i++) putItem('ammo', lootRooms);
  for (let i = 0; i < medCount; i++) putItem('med', LOOT_POOLS.mainMed);
  // Посты КПП ЗЛС A и B: охрана и патроны (по схеме 10279.png)
  [ROOM.KPP_A_BOOTH, ROOM.KPP_B_BOOTH].forEach(rid => {
    const r = ROOMS[rid];
    if (!r) return;
    const gx = (r.x + 2.5) * T, gy = (r.y + 1.5) * T;
    if (walkable(gx, gy)){
      const a = randPointInRoom(rid), b = randPointInRoom(rid);
      G.guards.push(mkGuard(gx, gy, [a, b]));
    }
    G.items.push({ kind: 'ammo', ...safeItemPoint(rid), taken: false });
    G.items.push({ kind: 'ammo', ...safeItemPoint(rid), taken: false });
  });
  // Шанс на спавн адреналина в медблоке, комнате персонала, оружейной и медпункте ЗЛС
  LOOT_POOLS.adr.forEach(rid => {
    if (ROOMS[rid] && Math.random() < CFG.ADR_SPAWN_CHANCE){
      G.items.push({ kind: 'adrenaline', ...safeItemPoint(rid), taken: false });
    }
  });
  // Насыщенный лут ЗЛС по профилю комнат
  LOOT_POOLS.lczMed.forEach((rid, idx) => {
    if (ROOMS[rid] && (idx === 0 || Math.random() < AZ5_LOOT.lczMedChance)){
      G.items.push({ kind: 'med', ...safeItemPoint(rid), taken: false });
    }
  });
  LOOT_POOLS.lczAmmo.forEach(rid => {
    if (ROOMS[rid]){
      G.items.push({ kind: 'ammo', ...safeItemPoint(rid), taken: false });
      if (Math.random() < AZ5_LOOT.lczExtraAmmoChance) G.items.push({ kind: 'ammo', ...safeItemPoint(rid), taken: false });
    }
  });
  // Дополнительные места спавна бронежилета
  LOOT_POOLS.extraArmor.forEach((pool, idx) => {
    const valid = pool.filter(rid => ROOMS[rid]);
    if (valid.length && (idx === 0 || Math.random() < AZ5_LOOT.extraArmorChance)){
      const rid = valid[Math.floor(Math.random() * valid.length)];
      G.items.push({ kind: 'armor', ...safeItemPoint(rid), taken: false });
    }
  });
  // Фонари (увеличивают обзор в темноте в 2,5 раза)
  const flPool = LOOT_POOLS.flashlight.filter(rid => ROOMS[rid]);
  if (flPool.length){
    G.items.push({ kind: 'flashlight', ...safeItemPoint(flPool[Math.floor(Math.random() * flPool.length)]), taken: false });
  }
  if (ROOMS[ROOM.POWER] && Math.random() < AZ5_LOOT.powerFlashlightChance){
    G.items.push({ kind: 'flashlight', ...safeItemPoint(ROOM.POWER), taken: false });
  }
  // Редкий спавн золотой монетки (+5000 очков в конце забега)
  const coinRooms = LOOT_POOLS.coin.filter(rid => ROOMS[rid]);
  if (coinRooms.length && Math.random() < AZ5_LOOT.goldCoinFloorChance1){
    G.items.push({ kind: 'coin', ...safeItemPoint(coinRooms[Math.floor(Math.random() * coinRooms.length)]), taken: false });
  }
  if (coinRooms.length && Math.random() < AZ5_LOOT.goldCoinFloorChance2){
    G.items.push({ kind: 'coin', ...safeItemPoint(coinRooms[Math.floor(Math.random() * coinRooms.length)]), taken: false });
  }
  // Папки с документами (2–5 бумаг в каждой, приоритет незавершённым сериям)
  const fRooms = Array.from(FOLDER_ROOMS).filter(rid => ROOMS[rid]);
  if (fRooms.length){
    const shuffledFR = fRooms.slice();
    for (let i = shuffledFR.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); const t = shuffledFR[i]; shuffledFR[i] = shuffledFR[j]; shuffledFR[j] = t; }
    const folderCount = Math.min(shuffledFR.length, 2 + (Math.random() < 0.65 ? 1 : 0));
    for (let i = 0; i < folderCount; i++){
      G.items.push({ kind: 'folder', ...safeItemPoint(shuffledFR[i]), taken: false });
    }
  }
  msg('Стартовый сценарий: ' + scenario.name + '. Найдите путь к боеголовке «Альфа».', '#9fd0ff', 7);
}

function mkGuard(x, y, route){
  return { kind: 'guard', x, y, r: 11, hp: CFG.GUARDS_HP, maxHp: CFG.GUARDS_HP, ang: rnd(0, TAU),
    state: 'patrol', route, ri: 0, wait: rnd(0, 2.5), path: [], pathT: 0, goal: null, tgt: null, cd: 0, react: 0, reportT: 0,
    vision: CFG.GUARD_VISION, fov: CFG.GUARD_FOV, speed: 62, runSp: 105, dmg: CFG.GUARD_DAMAGE, spread: CFG.GUARD_SPREAD, hold: 205, dead: false, seenT: -99,
    lastSeen: null, searchT: 0, itT: 0, hearBonus: 0, room: roomOf(x, y), look: 0, closingDoors: [], doorCooldown: {}, maxDoorReq: 2,
    reinfDelay: 0, reinfTgt: null, reinfRoom: -1, tactRole: 'push' };
}
function mkScientist(x, y, route){
  const weapons = ['планшет', 'нож', 'ножницы'];
  const meleeWeapon = weapons[Math.floor(Math.random() * weapons.length)];
  const dmgMap = { 'планшет': 5, 'ножницы': 7, 'нож': 9 };
  return { kind: 'scientist', x, y, r: 10, hp: 40, maxHp: 40, ang: rnd(0, TAU),
    state: 'patrol', route, ri: 0, wait: rnd(0.5, 2.5), path: [], pathT: 0, goal: null, cd: 0, react: 0,
    vision: 205, fov: 1.55, speed: 54, runSp: 86, dmg: dmgMap[meleeWeapon] || 6, meleeWeapon,
    brave: Math.random() < 0.45, dead: false, hurt: 0, seenT: -99, lastSeen: null, room: roomOf(x, y),
    closingDoors: [], doorCooldown: {}, maxDoorReq: 1, warnedShot: -99 };
}
function mkEngineer(x, y, route){
  const weapons = ['ножницы', 'нож', 'разводной ключ'];
  const meleeWeapon = weapons[Math.floor(Math.random() * weapons.length)];
  const dmgMap = { 'ножницы': 7, 'нож': 9, 'разводной ключ': 11 };
  return { kind: 'engineer', x, y, r: 10, hp: 50, maxHp: 50, ang: rnd(0, TAU),
    state: 'patrol', route, ri: 0, wait: rnd(0.5, 2.5), path: [], pathT: 0, goal: null, cd: 0, react: 0,
    vision: 205, fov: 1.55, speed: 58, runSp: 92, dmg: dmgMap[meleeWeapon] || 8, meleeWeapon,
    brave: Math.random() < 0.50, dead: false, hurt: 0, seenT: -99, lastSeen: null, room: roomOf(x, y),
    closingDoors: [], doorCooldown: {}, maxDoorReq: 1, warnedShot: -99 };
}
function mkEps(x, y, sq){
  const hv = G.heavy ? 1 : 0;
  return { kind: 'eps', x, y, r: 11, hp: CFG.EPS_HP + hv * 40, maxHp: CFG.EPS_HP + hv * 40, ang: rnd(0, TAU), sq,
    state: 'hunt', path: [], pathT: 0, goal: null, cd: 0, react: 0, vision: 380, fov: 2.1, speed: 105, runSp: 125,
    dmg: 6 + hv * 2, spread: 0.06, hold: 215, dead: false, seenT: -99, lastSeen: null, searchT: 0, hearBonus: 1,
    room: roomOf(x, y), off: { x: rnd(-26, 26), y: rnd(-26, 26) }, look: 0, closingDoors: [], doorCooldown: {}, maxDoorReq: 99,
    reinfDelay: 0, reinfTgt: null, reinfRoom: -1, tactRole: 'push', reportT: 0 };
}

function msg(txt, col, ttl){ G.msgs.push({ txt, col: col || '#fff', t: now, ttl: ttl || 5 }); if (G.msgs.length > 5) G.msgs.shift(); }

/* ─────────────────────────────────────────────────────────────
   ШУМ / РАЦИЯ / ИНТЕРКОМ / C.A.S.S.I.E.
   ───────────────────────────────────────────────────────────── */
function allNpc(){ return G.guards.concat(G.eps, G.scientists || [], G.engineers || []); }
function isCivilian(e){ return e && (e.kind === 'scientist' || e.kind === 'engineer'); }

/* hops — на сколько комнат слышно. Слышимость даёт ПРИБЛИЗИТЕЛЬНУЮ комнату, не координаты. */
function emitNoise(x, y, hops){
  const sr = roomOf(x, y); if (sr < 0) return;
  allNpc().forEach(e => {
    if (e.dead || isCivilian(e)) return;
    if (e.kind === 'eps' && !G.moga) return;
    const d = hopsM[sr][e.room];
    if (d > hops + (e.hearBonus || 0)) return;
    if (e.state === 'combat' || e.state === 'intercom') return;
    if (e.kind === 'eps') e.sq.hear(sr);
    else {
      e.state = 'investigate'; e.wait = 0; e.path = []; e.goal = null;
      const jx = x + rnd(-70, 70), jy = y + rnd(-70, 70);
      e.tgt = d === 0 && walkable(jx, jy) ? { x: jx, y: jy } : randPointInRoom(sr);
    }
  });
  G.cams.forEach(c => { if (!c.dead && hopsM[sr][c.room] === 0){ c.hearAng = Math.atan2(y - c.y, x - c.x); c.hearT = 3; } });
}

/* Выбор ближайшего подкрепления (не всей карты) с разнесением по задержке. */
function assignNearestReinforcements(candidates, room, from, maxCount, maxHops, staggerStep){
  if (!candidates || !candidates.length || room < 0 || !ROOMS[room]) return [];
  const rcx = ROOMS[room].cx, rcy = ROOMS[room].cy;
  const pool = [];
  for (let i = 0; i < candidates.length; i++){
    const e = candidates[i];
    if (!e || e === from || e.dead) continue;
    if (e.state === 'combat' || e.state === 'intercom' || e.state === 'challenge' || e.state === 'melee') continue;
    if (e.kind === 'eps' && e.entering) continue;
    const h = (e.room >= 0 && hopsM[room] && hopsM[room][e.room] !== undefined) ? hopsM[room][e.room] : 99;
    const d = dist(e.x, e.y, rcx, rcy);
    pool.push({ e, h, d });
  }
  pool.sort((a, b) => (a.h - b.h) || (a.d - b.d));
  let chosen = pool.filter(x => x.h <= maxHops).slice(0, maxCount);
  if (chosen.length === 0 && pool.length > 0){
    chosen = pool.slice(0, Math.min(2, maxCount));
  }
  const step = staggerStep || 0.7;
  for (let i = 0; i < chosen.length; i++){
    const e = chosen[i].e;
    e.reinfRoom = room;
    e.reinfTgt = randPointInRoom(room);
    if (i === 0){
      e.reinfDelay = 0;
      e.state = 'investigate';
      e.tgt = e.reinfTgt;
      e.wait = 0; e.path = []; e.goal = null;
    } else {
      e.reinfDelay = i * step + rnd(0, 0.45);
    }
  }
  return chosen.map(x => x.e);
}

/* Координация «взятия в котёл» для Охраны и Epsilon-11: распределение ролей и штраф на общий проход. */
function buildFlankContext(e, tx, ty){
  if (!e || (e.kind !== 'guard' && e.kind !== 'eps')) return null;
  const active = [];
  const collect = (arr) => {
    for (let i = 0; i < arr.length; i++){
      const o = arr[i];
      if (!o || o.dead || (o.kind === 'eps' && o.entering)) continue;
      if (o.state === 'combat' || o.state === 'search' || o.state === 'investigate'){
        active.push(o);
      }
    }
  };
  collect(G.guards || []);
  if (G.moga) collect(G.eps || []);
  if (active.length < CFG.FLANK_MIN_UNITS){ e.tactRole = 'push'; return null; }
  active.sort((a, b) => dist(a.x, a.y, tx, ty) - dist(b.x, b.y, tx, ty));
  const idx = active.indexOf(e);
  if (idx <= 0){ e.tactRole = 'push'; return null; }
  const roles = ['push', 'flank_l', 'flank_r', 'rear'];
  const role = idx < roles.length ? roles[idx] : ((idx % 2 === 1) ? 'flank_l' : 'flank_r');
  e.tactRole = role;
  const pushU = active[0];
  const baseAng = Math.atan2(pushU.y - ty, pushU.x - tx);
  let offAng = 0;
  if (role === 'flank_l') offAng = Math.PI * 0.65;
  else if (role === 'flank_r') offAng = -Math.PI * 0.65;
  else if (role === 'rear') offAng = Math.PI;
  const desiredAng = baseAng + offAng;
  const avoidTiles = new Set();
  const markAround = (px, py, rad) => {
    const cx = Math.floor(px / T), cy = Math.floor(py / T);
    for (let dy = -rad; dy <= rad; dy++){
      for (let dx = -rad; dx <= rad; dx++){
        const x = cx + dx, y = cy + dy;
        if (x >= 0 && y >= 0 && x < MW && y < MH) avoidTiles.add(y * MW + x);
      }
    }
  };
  // Штрафуем прямую линию от ведущего бойца до цели, чтобы фланговые шли в обход (через байпас/другую дверь)
  const segDist = dist(pushU.x, pushU.y, tx, ty);
  const steps = Math.min(18, Math.max(2, Math.floor(segDist / T)));
  for (let i = 0; i < steps; i++){
    const f = i / steps;
    markAround(pushU.x + (tx - pushU.x) * f, pushU.y + (ty - pushU.y) * f, 1);
  }
  // И слегка штрафуем тайлы, где уже идут ближайшие союзники
  const allyLimit = Math.min(idx, 6);
  for (let i = 0; i < allyLimit; i++){
    markAround(active[i].x, active[i].y, 1);
  }
  // Подбираем ближайшую проходимую точку со стороны фланга
  let gx = tx, gy = ty;
  const rds = [T * 2.2, T * 1.4, T * 3.0];
  for (let i = 0; i < rds.length; i++){
    const cx = tx + Math.cos(desiredAng) * rds[i];
    const cy = ty + Math.sin(desiredAng) * rds[i];
    if (walkable(cx, cy)){ gx = cx; gy = cy; break; }
  }
  return { avoidTiles, avoidCost: CFG.FLANK_AVOID_COST, gx, gy };
}

/* Рация: зовёт только ближайших 2–3 бойцов охраны и (после прибытия) ближайших 2–3 Epsilon-11. */
function radio(from, room, kind){
  const gCalled = assignNearestReinforcements(G.guards, room, from, CFG.RADIO_REINF_MAX, CFG.RADIO_REINF_HOPS, 0.7);
  const eCalled = G.moga ? assignNearestReinforcements(G.eps, room, from, CFG.RADIO_REINF_MAX, CFG.RADIO_REINF_HOPS, 0.55) : [];
  const tags = [];
  if (gCalled.length) tags.push('охрана: ' + gCalled.length);
  if (eCalled.length) tags.push('МОГ: ' + eCalled.length);
  const suffix = tags.length ? ' (' + tags.join(', ') + ')' : '';
  if (kind === 'saw') msg('📻 «Нарушитель! ' + ROOMS[room].n + '!»' + suffix, '#8fd0ff', 3.5);
  else if (kind === 'body') msg('📻 «Нашли тело! ' + ROOMS[room].n + '!»' + suffix, '#8fd0ff', 3.5);
  else if (kind === 'down') msg('📻 «Потери!»' + suffix, '#8fd0ff', 2.5);
  // Обычное сообщение по рации не вызывает общую тревогу. Интерком нужен
  // только после нескольких подтверждённых эпизодов или прямого нападения.
  if (kind === 'assault' && G.lastAssaultShot !== G.p.lastShot){ G.assaultReports++; G.lastAssaultShot = G.p.lastShot; }
  if (kind === 'saw') G.sightReports++;
  if (G.bodyReports >= 2 || G.assaultReports >= 2 || G.sightReports >= 3) assignIntercom(from);
}
function assignIntercom(from){
  if (G.alarm || G.intercomBusy || G.powerOut) return;
  let best = null, bd = 1e9;
  G.guards.forEach(g => {
    if (g.dead || g === from && from.state === 'combat' || g.state === 'combat') return;
    const d = dist(g.x, g.y, INTERCOM.x, INTERCOM.y); if (d < bd){ bd = d; best = g; }
  });
  if (best && Math.random() < 0.65){ best.state = 'intercom'; best.itT = 0; best.path = []; best.goal = null; G.intercomBusy = true; msg('Охранник направляется к интеркому. На посту он передаст тревогу.', '#ffd27a', 4); }
}

function raiseAlarm(src){
  if (G.alarm) return;
  if (src === 'intercom' && G.powerOut){
    G.intercomBusy = false;
    msg('Интерком обесточен — охрана не смогла вызвать тревогу.', '#8dffb0', 3.5);
    return;
  }
  G.alarm = true; G.alarmSrc = src; G.alarmRoom = (now - G.cas.lastT < 15 && G.cas.lastRoom >= 0) ? G.cas.lastRoom : G.p.room;
  G.mogaT = CFG.MOGA_DELAY;
  sfx.alarm();
  if (src === 'cassie') msg('C.A.S.S.I.E.: «Обнаружена угроза. Объявлена общая тревога.»', '#ff9a5a', 7);
  else msg('ИНТЕРКОМ: «Внимание всему персоналу! В комплексе нарушитель!»', '#ff9a5a', 7);
  msg('Подразделение Epsilon-11 вызвано.', '#ff6a6a', 6);
  assignNearestReinforcements(G.guards, G.alarmRoom, null, CFG.ALARM_REINF_MAX, 99, 0.85);
}

function spawnSquad(heavy){
  G.heavy = G.heavy || !!heavy;
  const sq = {
    members: [], goal: null, visited: new Set(), lastKnown: null, lastKnownT: -99,
    spot(P){ this.lastKnown = { x: P.x, y: P.y }; this.lastKnownT = now; this.goal = { x: P.x, y: P.y }; },
    hear(r){ if (now - this.lastKnownT < 5) return; this.goal = randPointInRoom(r); },
    leader(){ return this.members.find(m => !m.dead); },
    advance(room){
      this.visited.add(room);
      if (G.cas.lastT > now - 5 && G.cas.lastRoom >= 0){ this.goal = randPointInRoom(G.cas.lastRoom); return; }   // запрос камер у C.A.S.S.I.E.
      if (now - this.lastKnownT < 8 && this.lastKnown){ this.goal = { x: this.lastKnown.x, y: this.lastKnown.y }; return; }
      let best = -1, bd = 99;
      ROOMS.forEach((_, i) => { if (this.visited.has(i)) return; const d = hopsM[room][i]; if (d < bd){ bd = d; best = i; } });
      if (best < 0){ this.visited.clear(); best = (room + 1 + Math.floor(Math.random() * (ROOMS.length - 1))) % ROOMS.length; }
      this.goal = randPointInRoom(best);
    }
  };
  const prev = G.squads[0];
  if (prev){ sq.lastKnown = prev.lastKnown; sq.lastKnownT = prev.lastKnownT; }   // новые группы получают накопленный интел
  sq.goal = randPointInRoom(G.alarmRoom);
  // МОГ Epsilon-11 всегда разделяется равномерно на оба лифта: по 5 бойцов в Gate A и Gate B.
  let chosenGates = [];
  if (gates && gates.length >= 2){
    chosenGates = [gates[0], gates[1]];
  } else if (gates && gates.length === 1){
    chosenGates = [gates[0]];
  }
  if (chosenGates.length){
    chosenGates.forEach(gt => {
      if (gt.state === 'closed'){
        gt.state = 'opening';
      }
    });
    const names = chosenGates.map(gt => gt.name).join(' и ');
    msg('Лифт ' + names + ': прибыло подразделение Epsilon-11!', '#ff7a6a', 5);
    for (let i = 0; i < CFG.SQUAD; i++){
      const gt = chosenGates[i % chosenGates.length];
      const pos = { x: gt.elevator.x + rnd(-22, 22), y: gt.elevator.y + rnd(-22, 22) };
      const e = mkEps(pos.x, pos.y, sq);
      e.entryGate = gt;
      e.entryRoom = gt.fromRoom;
      e.entering = true;
      e.entryT = 1.5 + i * 0.3;
      sq.members.push(e); G.eps.push(e); G.epsTotal++;
    }
  } else {
    const arrivalRoom = ROOM.LOADING;
    for (let i = 0; i < CFG.SQUAD; i++){
      const pos = randPointInRoom(arrivalRoom);
      const e = mkEps(pos.x, pos.y, sq);
      e.entryRoom = arrivalRoom; e.entering = true; e.entryT = 2.0 + i * 0.35;
      sq.members.push(e); G.eps.push(e); G.epsTotal++;
    }
  }
  G.squads.push(sq);
  G.moga = true;
}

function noteContact(){ if (!G.contact){ G.contact = true; } }
function awareness(){
  if (G.epsDead >= 2 && G.epsDead >= G.epsTotal * 0.5 || G.reinfT >= 0 || G.squads.length > 1) return 4;
  if (G.moga) return 3;
  if (G.alarm) return 2;
  if (G.contact) return 1;
  return 0;
}

/* ─────────────────────────────────────────────────────────────
   СТРЕЛЬБА (hitscan)
   ───────────────────────────────────────────────────────────── */
function gauss(){ return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

function hitscan(sx, sy, ang, range, shooterIsPlayer, dmg){
  const wallD = castRay(sx, sy, ang, range, false, true);
  const c = Math.cos(ang), s = Math.sin(ang);
  let bestT = wallD, victim = null;
  const targets = [];
  if (shooterIsPlayer){ allNpc().forEach(t => { if (!t.dead) targets.push(t); }); G.cams.forEach(cm => { if (cm.glass && !cm.dead) targets.push({ x: cm.x, y: cm.y, r: 8, cam: cm }); }); }
  else if (!G.p.dead) targets.push(G.p);
  targets.forEach(t => {
    const px = t.x - sx, py = t.y - sy, along = px * c + py * s;
    if (along < 0 || along > bestT) return;
    if (Math.abs(px * s - py * c) <= t.r + 2){ bestT = along; victim = t; }
  });
  G.tracers.push({ x1: sx, y1: sy, x2: sx + c * bestT, y2: sy + s * bestT, t: now, c: shooterIsPlayer ? '#ffe9a8' : '#ff9a7a' });
  if (victim) damage(victim, dmg, shooterIsPlayer);
  return !!victim;
}

function damage(t, dmg, byPlayer){
  if (t.cam){
    t.cam.hp -= dmg;
    if (t.cam.hp <= 0 && !t.cam.dead){ t.cam.dead = true; sfx.glass(); msg('Камера разбита.', '#cfd8e6', 2.5); }
    return;
  }
  if (t === G.p){
    let incoming = dmg;
    if (G.p.armor > 0){
      const reduced = Math.max(1, dmg * (1 - CFG.ARMOR_REDUCE));
      if (G.p.armor >= reduced){
        G.p.armor = Math.max(0, G.p.armor - reduced);
        incoming = 0;
        if (G.p.armor <= 0){ G.p.armor = 0; msg('Бронежилет разрушен!', '#ff9a6a', 3.5); }
      } else {
        const overflow = reduced - G.p.armor;
        G.p.armor = 0;
        incoming = overflow;
        msg('Бронежилет разрушен!', '#ff9a6a', 3.5);
      }
    }
    if (incoming > 0){
      const prevHp = Math.max(0, G.p.hp);
      G.p.hp -= incoming;
      if (G.stats) G.stats.hpLost += Math.min(prevHp, incoming);
    }
    G.p.hurt = 0.3; sfx.hit();
    if (G.p.hp <= 0) die();
    return;
  }
  t.hp -= dmg; t.hurt = 0.25; sfx.hit();
  if (isCivilian(t)){ noteContact(); if (t.brave && G.p && dist(t.x, t.y, G.p.x, G.p.y) < 140){ t.state = 'melee'; t.seenT = now; t.lastSeen = { x: G.p.x, y: G.p.y }; t.meleeHome = { x: t.x, y: t.y }; t.meleeT = 4.5; } if (t.hp <= 0) killNpc(t); return; }
  if (t.state === 'intercom') G.intercomBusy = false;
  if (t.state !== 'combat'){ t.state = 'combat'; t.react = 0.2; t.lastSeen = { x: G.p.x, y: G.p.y }; t.seenT = now; }
  if (t.hp <= 0) killNpc(t);
}

function checkDeadHandActivation(){
  if (!G || G.end || !G.deadHand || G.deadHand.active || G.deadHand.done) return;
  if (!G.moga || G.epsTotal <= 0) return;
  const allDead = G.eps.length > 0 && G.eps.every(e => e.dead);
  const noReinfPlanned = G.reinfRolled && G.reinfT < 0;
  if (allDead && noReinfPlanned){
    G.deadHand.active = true;
    G.deadHand.phase = 'intro';
    G.deadHand.introLeft = CFG.DEAD_HAND_INTRO;
    G.deadHand.timeLeft = CFG.DEAD_HAND_TIME;
    G.deadHand.done = false;
    G.deadHand.lastSirenT = now;
    startDeadHandAudio();
    sfx.alarm();
    msg('C.A.S.S.I.E.: «Восстановление комплекса... ПРОВАЛЕНО! Активирован протокол — "Мёртвая Рука". Подземная часть комплекса будет уничтожена в течение... 90 секунд!»', '#ff3a3a', 10);
  }
}

function killNpc(t, cause = 'player'){
  t.dead = true;
  t.deathCause = cause;
  const byPlayer = cause === 'player';
  if (byPlayer){
    G.kills++;
    if (G.stats && G.stats.killsByKind && !t.noKillBonus){ G.stats.killsByKind[t.kind] = (G.stats.killsByKind[t.kind] || 0) + 1; }
    if (G.stats && isCivilian(t) && !t.brave){ G.stats.peacefulKilled = (G.stats.peacefulKilled || 0) + 1; }
    if (G.flowers && G.flowers.active && G.flowers.left > 0){
      G.flowers.active = false;
      G.flowers.left = 0;
      msg('🥀 Вы пролили кровь — оставшиеся лепестки Флаури завяли…', '#ff7a6a', 5.5);
    }
  }
  // Если NPC погиб уже за дверью, которую должен был закрыть, закрываем её если в проёме никого нет
  if (t.closingDoors && t.closingDoors.length){
    t.closingDoors.forEach(d => { if (d && d.open && !someoneInDoor(d)) setDoorOpen(d, false); });
    t.closingDoors.length = 0;
  }
  G.bodies.push({ x: t.x, y: t.y, kind: t.kind, room: t.room, camSeen: !byPlayer, reported: !byPlayer, deathCause: cause });
  if (t.kind === 'guard' || isCivilian(t)){
    // Сам факт одного убийства не передаётся по рации: сначала тело должен найти NPC или камера.
  } else {
    G.epsDead++;
    if (!G.reinfRolled && G.epsDead / G.epsTotal >= CFG.REINF_LOSS){
      G.reinfRolled = true;
      if (Math.random() < CFG.REINF_CHANCE){
        G.reinfT = CFG.REINF_DELAY;
        msg('Epsilon-11 запрашивают подкрепление.', '#ff6a6a', 5);
      } else {
        msg('Запрос подкрепления Epsilon-11: связь не установлена.', '#ff9a6a', 5);
      }
    }
    checkDeadHandActivation();
  }
}
function die(){ G.p.dead = true; G.end = 'lose'; G.endT = now; }

/* ─────────────────────────────────────────────────────────────
   ДВИЖЕНИЕ NPC
   ───────────────────────────────────────────────────────────── */
function npcCanOpenDoor(e, d){
  if (!d || d.sterilLocked) return false;
  if (isCivilian(e)) return d.req <= 1;
  if (e.kind === 'guard') return d.req <= 2;
  return true; // Epsilon-11 может открывать любые двери (включая L3)
}
function someoneInDoor(d){
  const dcx = d.x * T + T / 2, dcy = d.y * T + T / 2;
  if (G && G.p && !G.p.dead && dist(G.p.x, G.p.y, dcx, dcy) < T * 0.56 + G.p.r) return true;
  if (!G) return false;
  const list = allNpc();
  for (let i = 0; i < list.length; i++){
    const o = list[i];
    if (o.dead) continue;
    if (dist(o.x, o.y, dcx, dcy) < T * 0.56 + o.r) return true;
  }
  return false;
}
function updateNpcClosingDoors(e){
  if (!e.closingDoors || !e.closingDoors.length) return;
  for (let i = e.closingDoors.length - 1; i >= 0; i--){
    const d = e.closingDoors[i];
    if (!d.open){ e.closingDoors.splice(i, 1); continue; }
    const dcx = d.x * T + T / 2, dcy = d.y * T + T / 2;
    if (dist(e.x, e.y, dcx, dcy) > T * 0.65 + e.r){
      if (!someoneInDoor(d)){
        setDoorOpen(d, false);
        if (!e.doorCooldown) e.doorCooldown = {};
        e.doorCooldown[d.id] = now + 1.2;
        e.closingDoors.splice(i, 1);
      }
    }
  }
}
function handleNpcDoorsAt(e, x, y){
  const x0 = Math.floor((x - e.r) / T), x1 = Math.floor((x + e.r) / T);
  const y0 = Math.floor((y - e.r) / T), y1 = Math.floor((y + e.r) / T);
  let blockedByAccess = false;
  for (let ty = y0; ty <= y1; ty++){
    for (let tx = x0; tx <= x1; tx++){
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
      const d = doorMap[ty * MW + tx];
      if (!d) continue;
      if (!d.open){
        if (!npcCanOpenDoor(e, d)){ blockedByAccess = true; continue; }
        if (e.doorCooldown && e.doorCooldown[d.id] > now){ blockedByAccess = true; continue; }
        setDoorOpen(d, true);
      }
      if (e.closingDoors && !e.closingDoors.includes(d)) e.closingDoors.push(d);
    }
  }
  return !blockedByAccess;
}
function resolveEntityCollisions(){
  if (!G || !G.p) return;
  const ents = [];
  if (!G.p.dead) ents.push({ e: G.p, pl: true });
  const npcs = allNpc();
  for (let i = 0; i < npcs.length; i++){
    if (!npcs[i].dead) ents.push({ e: npcs[i], pl: false });
  }
  const pushSafely = (obj, dx, dy) => {
    const nx = obj.e.x + dx;
    if (!blocked(nx, obj.e.y, obj.e.r, obj.pl)) obj.e.x = nx;
    const ny = obj.e.y + dy;
    if (!blocked(obj.e.x, ny, obj.e.r, obj.pl)) obj.e.y = ny;
  };
  for (let iter = 0; iter < 2; iter++){
    for (let i = 0; i < ents.length; i++){
      const A = ents[i];
      for (let j = i + 1; j < ents.length; j++){
        const B = ents[j];
        let dx = B.e.x - A.e.x;
        let dy = B.e.y - A.e.y;
        let d = Math.hypot(dx, dy);
        const minD = (A.e.r || 10) + (B.e.r || 10) + 2;
        if (d < minD){
          if (d < 0.001){
            const a = ((i * 7 + j * 13) % 16) * (TAU / 16);
            dx = Math.cos(a); dy = Math.sin(a); d = 1;
          } else {
            dx /= d; dy /= d;
          }
          const overlap = (minD - d) * 0.5;
          // Если два NPC встретились в дверном проёме — добавляем боковой шаг, чтобы они разошлись, а не упёрлись лбом
          let sx = 0, sy = 0;
          if (!A.pl && !B.pl){
            const mx = (A.e.x + B.e.x) * 0.5, my = (A.e.y + B.e.y) * 0.5;
            const ti = Math.floor(my / T) * MW + Math.floor(mx / T);
            if (doorMap[ti]){
              sx = -dy * 2.5;
              sy = dx * 2.5;
            }
          }
          pushSafely(A, -dx * overlap - sx, -dy * overlap - sy);
          pushSafely(B, dx * overlap + sx, dy * overlap + sy);
        }
      }
    }
  }
}
function moveEnt(e, vx, vy, pl){
  const nx = e.x + vx;
  const okX = pl ? true : handleNpcDoorsAt(e, nx, e.y);
  if (okX && !blocked(nx, e.y, e.r, pl)) e.x = nx;
  const ny = e.y + vy;
  const okY = pl ? true : handleNpcDoorsAt(e, e.x, ny);
  if (okY && !blocked(e.x, ny, e.r, pl)) e.y = ny;
}
function turnTo(e, a, dt, k){ e.ang += angDiff(e.ang, a) * Math.min(1, dt * (k || 8)); }

function moveTo(e, gx, gy, dt, sp, flankCtx = null){
  e.pathT -= dt;
  if (!e.goal || dist(e.goal.x, e.goal.y, gx, gy) > 24 || e.pathT <= 0){
    e.goal = { x: gx, y: gy }; e.path = findPath(e.x, e.y, gx, gy, e.maxDoorReq !== undefined ? e.maxDoorReq : 99, flankCtx); e.pathT = flankCtx ? 1.05 : 0.8;
  }
  while (e.path.length > 1 && los(e.x, e.y, e.path[1].x, e.path[1].y)) e.path.shift();
  const p = e.path[0];
  if (!p) return dist(e.x, e.y, gx, gy) < 26;
  const d = dist(e.x, e.y, p.x, p.y);
  if (d < 6){ e.path.shift(); return e.path.length === 0 && dist(e.x, e.y, gx, gy) < 26; }
  // Защита от застревания двух NPC друг в друге в узких дверях
  const prevX = e.x, prevY = e.y;
  if (e.yieldT > 0){
    e.yieldT -= dt;
    const ya = e.yieldAng || 0;
    moveEnt(e, Math.cos(ya) * sp * 0.75 * dt, Math.sin(ya) * sp * 0.75 * dt, false);
    return false;
  }
  const a = Math.atan2(p.y - e.y, p.x - e.x);
  moveEnt(e, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt, false);
  if (dist(e.x, e.y, prevX, prevY) < sp * dt * 0.18){
    e.stuckT = (e.stuckT || 0) + dt;
    if (e.stuckT > 0.65){
      e.stuckT = 0;
      const side = ((Math.floor(e.x + e.y) & 1) ? 1 : -1) * (Math.PI / 2);
      e.yieldAng = a + side;
      e.yieldT = 0.45;
      e.goal = null;
      e.path = [];
      // На патруле можно спокойно сменить точку маршрута, чтобы не тереться в одной двери
      if (e.state === 'patrol' && e.route && e.route.length > 1){
        e.ri = (e.ri + 1) % e.route.length;
      }
    }
  } else {
    e.stuckT = 0;
  }
  turnTo(e, a, dt);
  return e.path.length === 1 && dist(e.x, e.y, gx, gy) < 14;
}

function moveToFlank(e, tx, ty, dt, sp){
  const fc = buildFlankContext(e, tx, ty);
  const gx = fc ? fc.gx : tx;
  const gy = fc ? fc.gy : ty;
  return moveTo(e, gx, gy, dt, sp, fc);
}

function canSee(e, tx, ty){
  const d = dist(e.x, e.y, tx, ty);
  if (d > e.vision) return false;
  if (d > 26 && Math.abs(angDiff(e.ang, Math.atan2(ty - e.y, tx - e.x))) > e.fov / 2) return false;
  return los(e.x, e.y, tx, ty);
}

const SEVEN_FLOWER_COLORS = ['#ffe04d', '#ff8c3a', '#4de07a', '#52c8ff', '#a87dff', '#ff6eb4', '#f0f4fa'];

function npcShoot(e, d){
  // Если в этого бойца уже летит цветочный шарик — его выстрел заблокирован
  if (e.flowerIncoming) return;
  // Защита семёрки цветов от Флаури: от игрока летит светящийся шарик цвета цветка и превращает нападавшего
  if (G.flowers && G.flowers.active && G.flowers.left > 0 && !e.dead && !e.flowerized && (e.kind === 'guard' || e.kind === 'eps')){
    const usedIdx = 7 - G.flowers.left;
    const col = SEVEN_FLOWER_COLORS[usedIdx % SEVEN_FLOWER_COLORS.length];
    G.flowers.left = Math.max(0, G.flowers.left - 1);
    e.flowerIncoming = true;
    e.cd = 1.5;
    if (!G.flowers.orbs) G.flowers.orbs = [];
    G.flowers.orbs.push({
      x: G.p.x, y: G.p.y,
      target: e,
      col,
      speed: 460,
      trail: [],
      leftAfter: G.flowers.left
    });
    if (G.flowers.left <= 0) G.flowers.active = false;
    try { sfx.pick(); } catch(err){}
    return;
  }
  e.cd = e.kind === 'eps' ? 0.68 : CFG.GUARD_FIRE_CD;
  const a = Math.atan2(G.p.y - e.y, G.p.x - e.x) + gauss() * (e.spread + d * 0.00022);
  hitscan(e.x, e.y, a, 520, false, e.dmg);
  sfx.far(); emitNoise(e.x, e.y, 1);
}

function civilianUpdate(e, dt){
  if (e.dead) return;
  const P = G.p;
  e.room = roomOf(e.x, e.y);
  e.cd = Math.max(0, e.cd - dt);
  e.hurt = Math.max(0, (e.hurt || 0) - dt);
  updateNpcClosingDoors(e);

  const dangerous = (awareness() >= 2 || G.alarm) && !e.special;
  const d = dist(e.x, e.y, P.x, P.y);
  const sees = !P.dead && P.spawnGrace <= 0 && canSee(e, P.x, P.y);

  // Ситуативная ближняя самооборона: ТОЛЬКО при опасном игроке, на короткой дистанции и без погони через карту
  if (dangerous && sees && e.brave && d < 125 && e.state !== 'melee'){
    e.state = 'melee';
    e.seenT = now;
    e.lastSeen = { x: P.x, y: P.y };
    e.meleeHome = { x: e.x, y: e.y };
    e.meleeT = 4.5;
  }
  if (e.state === 'melee'){
    e.meleeT = (e.meleeT || 0) - dt;
    const fromHome = e.meleeHome ? dist(e.x, e.y, e.meleeHome.x, e.meleeHome.y) : 0;
    const lostTarget = !sees && (now - e.seenT > 1.5);
    if (!dangerous || P.dead || e.meleeT <= 0 || d > 155 || fromHome > 180 || lostTarget){
      e.state = 'patrol';
      e.goal = null;
      e.meleeHome = null;
      e.meleeT = 0;
      e.wait = 1.0;
    } else if (sees){
      e.seenT = now;
      const a = Math.atan2(P.y - e.y, P.x - e.x);
      turnTo(e, a, dt, 10);
      if (d > 26){
        moveTo(e, P.x, P.y, dt, e.runSp);
      } else if (e.cd <= 0){
        e.cd = 1.35;
        const role = e.kind === 'scientist' ? 'Учёный' : 'Инженер';
        msg(role + ' контратакует (' + e.meleeWeapon + ')!', '#ffae78', 2.4);
        damage(P, e.dmg, false);
      }
      return;
    } else {
      // Не бегут вслепую за игроком через комнаты
      e.state = 'patrol';
      e.goal = null;
      e.meleeHome = null;
      return;
    }
  }

  // Инженеры: если питание отключено, один свободный инженер идёт в Электрощитовую и включает свет обратно.
  if (e.kind === 'engineer' && G.powerOut && e.state !== 'melee'){
    const someoneRestoring = G.engineers && G.engineers.some(o => !o.dead && o !== e && o.state === 'restore_power');
    if (e.state !== 'restore_power' && !someoneRestoring){
      e.state = 'restore_power';
      e.repairT = 0;
      e.goal = null;
      msg('Инженер направляется в электрощитовую для восстановления питания.', '#ffd27a', 4);
    }
  }
  if (e.kind === 'engineer' && e.state === 'restore_power'){
    if (!G.powerOut){
      e.state = 'patrol';
      e.repairT = 0;
      e.goal = null;
    } else {
      const target = (G.breakers && G.breakers.find(b => b.required && !b.on)) || POWER_PANEL;
      const dPow = dist(e.x, e.y, target.x, target.y);
      if (dPow > 46){
        moveTo(e, target.x, target.y, dt, e.speed * 1.15);
      } else {
        e.repairT = (e.repairT || 0) + dt;
        if (e.repairT >= 2.5){
          if (G.breakers) G.breakers.forEach(b => { b.on = true; });
          G.powerOut = false;
          e.state = 'patrol';
          e.repairT = 0;
          e.goal = null;
          msg('Инженер восстановил питание: свет, камеры и C.A.S.S.I.E. снова работают!', '#ffd27a', 5);
        }
      }
      return;
    }
  }

  // Эвакуация персонала из ЗЛС перед стерилизацией (первые с 5 мин, все остальные с 1 мин)
  if (G.steril && e.state !== 'melee' && e.special !== 'flowery'){
    const tl = G.steril.timeLeft;
    const inDangerZone = LCZ_ROOMS.has(e.room) || KPP_ROOM_IDS.has(e.room);
    const shouldEvac = !G.steril.gasOn && ((tl <= 60) || (tl <= 300 && e.sterilEvacEarly));
    if ((shouldEvac && inDangerZone) || (e.sterilEvac && !e.sterilEvacDone)){
      e.sterilEvac = true;
      if (!e.sterilTarget) e.sterilTarget = getSterilExitTarget(e);
      const sp = tl <= 30 ? e.runSp * 1.15 : e.runSp * 0.98;
      const arrived = moveTo(e, e.sterilTarget.x, e.sterilTarget.y, dt, sp);
      if (!inDangerZone && (arrived || dist(e.x, e.y, e.sterilTarget.x, e.sterilTarget.y) < 42)){
        // Полностью вышли за пределы ЗЛС и КПП — выдаём новый маршрут по главному корпусу
        assignMainComplexRoute(e);
      }
      return;
    }
    if ((tl <= 60 || G.steril.gasOn) && !inDangerZone && !e.sterilEvacDone){
      const wpCheck = e.route && e.route[e.ri];
      if (wpCheck){
        const wr = roomOf(wpCheck.x, wpCheck.y);
        if (LCZ_ROOMS.has(wr) || KPP_ROOM_IDS.has(wr)) assignMainComplexRoute(e);
      }
    }
  }

  // Обычное перемещение по комплексу в пределах L0–L1
  const wp = e.route && e.route[e.ri];
  if (!wp) return;
  if (e.wait > 0){
    e.wait -= dt;
    e.ang += Math.sin(now * 1.1 + e.x) * dt * 0.5;
    return;
  }
  if (moveTo(e, wp.x, wp.y, dt, e.speed)){
    e.ri = (e.ri + 1) % e.route.length;
    e.wait = rnd(1.5, 3.5);
    e.goal = null;
  }
}

const KPP_ROOM_IDS = new Set([50, 51, 52, 53, 54, 55, 56, 57]);
const STERIL_SAFE_EXIT_ROOMS = [21, 22, 23, 18, 19, 5, 17, 6, 1, 0, 10, 11, 12];
function getSterilExitTarget(e){
  const candidates = STERIL_SAFE_EXIT_ROOMS.filter(rid => ROOMS[rid] && (!isCivilian(e) || !RESTRICTED_CIVILIAN_ROOMS.has(rid)));
  candidates.sort((a, b) => dist(e.x, e.y, ROOMS[a].cx, ROOMS[a].cy) - dist(e.x, e.y, ROOMS[b].cx, ROOMS[b].cy));
  // Рассеиваем поток по нескольким ближайшим комнатам главного корпуса, чтобы не толкались в одной точке за дверью
  const pickPool = candidates.slice(0, Math.min(5, candidates.length));
  const best = pickPool[Math.floor(Math.random() * pickPool.length)] || 5;
  const pt = randPointInRoom(best);
  return { x: pt.x, y: pt.y, room: best };
}
function assignMainComplexRoute(e){
  const safePool = STERIL_SAFE_EXIT_ROOMS.filter(rid => ROOMS[rid] && !LCZ_ROOMS.has(rid) && !KPP_ROOM_IDS.has(rid) && (!isCivilian(e) || !RESTRICTED_CIVILIAN_ROOMS.has(rid)));
  if (!safePool.length) return;
  const r1 = (e.sterilTarget && safePool.includes(e.sterilTarget.room)) ? e.sterilTarget.room : safePool[Math.floor(Math.random() * safePool.length)];
  let r2 = safePool[Math.floor(Math.random() * safePool.length)];
  if (r2 === r1 && safePool.length > 1) r2 = safePool[(safePool.indexOf(r1) + 1) % safePool.length];
  e.route = [randPointInRoom(r1), randPointInRoom(r2)];
  e.ri = 0;
  e.wait = 0;
  e.goal = null;
  e.path = [];
  e.sterilEvac = false;
  e.sterilEvacDone = true;
  e.sterilTarget = null;
}

function npcUpdate(e, dt){
  if (e.dead) return;
  updateNpcClosingDoors(e);
  const P = G.p;
  e.room = roomOf(e.x, e.y);
  e.cd -= dt;
  const d = dist(e.x, e.y, P.x, P.y);
  const sees = !P.dead && P.spawnGrace <= 0 && canSee(e, P.x, P.y);
  if (e.kind === 'eps' && e.entering){
    if (e.entryGate && e.entryGate.state !== 'open'){
      // Ждут у выхода из лифта, пока гермоворота Gate полностью откроются
      if (e.entryGate.state === 'closed') e.entryGate.state = 'opening';
      moveTo(e, e.entryGate.cx + T * 0.85, e.entryGate.cy, dt, e.speed * 0.65);
      return;
    }
    e.entryT -= dt;
    if (e.entryT <= 0){ e.entering = false; e.sq.goal = randPointInRoom(e.entryRoom); }
    else { moveTo(e, ROOMS[e.entryRoom].cx, ROOMS[e.entryRoom].cy, dt, e.speed * 0.85); return; }
  }

  /* интерком важнее боя, пока игрок не рядом (при выключенном питании не работает) */
  if (e.kind === 'guard' && e.state === 'intercom' && !(sees && d < 130)){
    if (G.powerOut){ G.intercomBusy = false; e.state = 'patrol'; e.itT = 0; e.goal = null; return; }
    const arrived = moveTo(e, INTERCOM.x, INTERCOM.y, dt, e.runSp);
    if (arrived || dist(e.x, e.y, INTERCOM.x, INTERCOM.y) < 26){
      e.itT += dt;
      if (e.itT >= 2.5){ G.intercomBusy = false; e.state = 'patrol'; raiseAlarm('intercom'); }
    }
    return;
  }

  // Отложенный выход по рации (подкрепление идёт волной, а не все разом)
  if (e.reinfDelay > 0 && (e.kind === 'guard' || e.kind === 'eps') && e.state !== 'combat' && e.state !== 'challenge' && e.state !== 'intercom' && e.state !== 'melee'){
    e.reinfDelay -= dt;
    if (e.reinfDelay <= 0 && e.reinfTgt){
      e.state = 'investigate';
      e.tgt = e.reinfTgt;
      e.wait = 0; e.path = []; e.goal = null;
    }
  }

  // Эвакуация охраны из ЗЛС за 1 минуту до стерилизации (+ сопровождение мирных НПС по пути)
  if (e.kind === 'guard' && G.steril && !G.steril.gasOn){
    const tl = G.steril.timeLeft;
    const inDangerZone = LCZ_ROOMS.has(e.room) || KPP_ROOM_IDS.has(e.room);
    if (((tl <= 60 && inDangerZone) || (e.sterilEvac && !e.sterilEvacDone)) && (e.state !== 'combat' && e.state !== 'intercom' || tl <= 25)){
      e.sterilEvac = true;
      if (!e.sterilTarget) e.sterilTarget = getSterilExitTarget(e);
      let escortTarget = null;
      if (tl > 20 && inDangerZone){
        const civs = (G.scientists || []).concat(G.engineers || []);
        let bestD = 160;
        for (let i = 0; i < civs.length; i++){
          const c = civs[i];
          if (!c || c.dead || c.special === 'flowery' || (!LCZ_ROOMS.has(c.room) && !KPP_ROOM_IDS.has(c.room))) continue;
          const dc = dist(e.x, e.y, c.x, c.y);
          if (dc < bestD){ bestD = dc; escortTarget = c; }
        }
      }
      let arrived = false;
      if (escortTarget){
        if (!G.steril.escortMsgShown){
          G.steril.escortMsgShown = true;
          msg('Охрана сопровождает персонал к выходам КПП!', '#ffd27a', 4);
        }
        const et = escortTarget.sterilTarget || e.sterilTarget;
        arrived = moveTo(e, et.x, et.y, dt, Math.min(e.runSp, 92));
      } else {
        arrived = moveTo(e, e.sterilTarget.x, e.sterilTarget.y, dt, e.runSp * (tl <= 30 ? 1.15 : 1.0));
      }
      if (!inDangerZone && (arrived || dist(e.x, e.y, e.sterilTarget.x, e.sterilTarget.y) < 42)){
        assignMainComplexRoute(e);
        if (e.state !== 'combat') e.state = 'patrol';
      }
      if (sees && e.state === 'combat' && los(e.x, e.y, P.x, P.y, true) && e.cd <= 0){
        npcShoot(e, d);
      }
      return;
    }
  }

  if (sees){
    if (e.state === 'intercom') G.intercomBusy = false;
    if (e.kind === 'guard' && e.state !== 'combat' && e.state !== 'challenge'){
      if (awareness() >= 2 || G.alarm){
        e.state = 'combat'; e.react = 0.25; e.reportT = 0.4;
        noteContact();
      } else {
        e.state = 'challenge'; e.react = CFG.CHALLENGE_TIME; e.reportT = 0;
        noteContact(); if (now - (G.lastChallengeMsgT || -99) > 2.5){ G.lastChallengeMsgT = now; msg('Охрана: «Стоять! Не двигаться!»', '#ffd36a', 3.5); }
      }
    } else if (e.kind === 'guard' && e.state === 'challenge' && (awareness() >= 2 || G.alarm)){
      e.state = 'combat'; e.react = 0.2; e.reportT = 0.4;
    } else if (e.kind === 'eps' && e.state !== 'combat'){
      e.state = 'combat'; e.react = 0.55; e.reportT = (now - (G.lastEpsRadioT || -99) > 6) ? 0.55 : 0; noteContact(); e.sq.spot(P);
    }
    e.seenT = now; e.lastSeen = { x: P.x, y: P.y };
    if (e.kind === 'eps') e.sq.spot(P);
  }

  // Охранник сначала требует остановиться. Пока игрок стоит, огонь не открывается.
  // Движение после предупреждения или выстрел по охране переводит контакт в бой.
  if (e.state === 'challenge' && e.kind === 'guard'){
    if (sees){
      const canShoot = los(e.x, e.y, P.x, P.y, true);
      if (!canShoot) moveTo(e, P.x, P.y, dt, e.speed * 1.15);
      else turnTo(e, Math.atan2(P.y - e.y, P.x - e.x), dt, 10);
      if (now - P.lastShot < 0.22){ e.state = 'combat'; e.react = 0.15; radio(e, P.room, 'assault'); }
      else if (P.moving){ e.react -= dt; if (e.react <= 0){ e.state = 'combat'; e.react = 0.35; e.reportT = 0.7; } }
      else e.react = Math.max(e.react, 0.8);
    } else {
      e.react -= dt;
      if (e.react <= 0){ e.state = 'search'; e.searchT = 5; }
    }
    return;
  }

  if (e.state === 'combat'){
    if (sees){
      const canShoot = los(e.x, e.y, P.x, P.y, true);
      const fireReport = () => {
        if (e.reportT > 0){
          e.reportT -= dt;
          if (e.reportT <= 0){
            if (e.kind === 'eps') G.lastEpsRadioT = now;
            radio(e, P.room, 'saw');
          }
        }
      };
      if (canShoot){
        turnTo(e, Math.atan2(P.y - e.y, P.x - e.x), dt, 14);
        const holdDist = (e.tactRole && e.tactRole !== 'push') ? e.hold * 0.85 : e.hold;
        if (d > holdDist) moveToFlank(e, P.x, P.y, dt, e.runSp);
        e.react -= dt;
        fireReport();
        if (e.react <= 0 && e.cd <= 0) npcShoot(e, d);
      } else {
        // Игрок за пуленепробиваемым стеклом или укрытием: не стреляем в преграду, обходим с фланга!
        moveToFlank(e, P.x, P.y, dt, e.runSp);
        fireReport();
      }
    } else if (now - e.seenT > 0.5){
      e.state = 'search'; e.searchT = 7; e.goal = null;
    }
    return;
  }

  if (e.state === 'search'){
    const ls = e.lastSeen;
    let arrived = true;
    if (ls) arrived = moveToFlank(e, ls.x, ls.y, dt, e.runSp * 0.9);
    if (arrived){ e.look += dt; e.ang += dt * 2.2; e.searchT -= dt; }
    if (e.searchT <= 0 || (!ls && e.searchT <= 0)){ e.state = e.kind === 'eps' ? 'hunt' : 'patrol'; e.goal = null; e.lastSeen = null; }
    return;
  }

  if (e.state === 'investigate' && (e.kind === 'guard' || e.kind === 'eps')){
    const sp = e.kind === 'eps' ? e.speed * 1.15 : e.speed * 1.3;
    const arrived = e.tgt ? moveToFlank(e, e.tgt.x, e.tgt.y, dt, sp) : true;
    if (arrived){
      e.wait += dt; e.ang += dt * 1.8;
      if (e.wait > (e.kind === 'eps' ? 2.5 : 3)){
        e.state = e.kind === 'eps' ? 'hunt' : 'patrol';
        e.goal = null; e.reinfTgt = null;
      }
    }
    return;
  }

  if (e.kind === 'eps'){
    const sq = e.sq;
    if (!sq.goal) sq.advance(e.room);
    const gp = sq.goal;
    const arrived = moveTo(e, gp.x + e.off.x * 0.6, gp.y + e.off.y * 0.6, dt, e.speed);
    if ((arrived || dist(e.x, e.y, gp.x, gp.y) < 50) && e === sq.leader()){ e.look += dt; if (e.look > 1.2){ e.look = 0; sq.advance(e.room); } }
    else if (arrived){ e.ang += dt * 1.6; }
    return;
  }

  /* патруль охраны */
  const wp = e.route[e.ri];
  if (e.wait > 0){ e.wait -= dt; e.ang += Math.sin(now * 1.3 + e.x) * dt * 0.8; return; }
  if (moveTo(e, wp.x, wp.y, dt, e.speed)){ e.ri = (e.ri + 1) % e.route.length; e.wait = rnd(1, 2.4); e.goal = null; }

  /* заметил тело */
  if (!sees){
    for (const b of G.bodies){
      if (b.reported) continue;
      if (dist(e.x, e.y, b.x, b.y) < e.vision && Math.abs(angDiff(e.ang, Math.atan2(b.y - e.y, b.x - e.x))) < e.fov / 2 && los(e.x, e.y, b.x, b.y)){
        b.reported = true; G.bodyReports++; noteContact(); radio(e, b.room, 'body'); break;
      }
    }
  }
}

/* ─────────────────────────────────────────────────────────────
   КАМЕРЫ + C.A.S.S.I.E.
   ───────────────────────────────────────────────────────────── */
function camUpdate(c, dt){
  if (c.dead) return;
  const P = G.p;
  c.sweep += dt;
  c.hearT -= dt;
  const target = c.hearT > 0 ? c.hearAng : c.dir + Math.sin(c.sweep * 0.5) * 0.7;
  c.cur += angDiff(c.cur, target) * Math.min(1, dt * 3);
  const d = dist(c.x, c.y, P.x, P.y);
  c.sees = !P.dead && P.spawnGrace <= 0 && d < c.range && Math.abs(angDiff(c.cur, Math.atan2(P.y - c.y, P.x - c.x))) < (c.fov || Math.PI) / 2 && los(c.x, c.y, P.x, P.y);
  const cas = G.cas;
  if (c.sees){
    cas.lastRoom = P.room; cas.lastT = now; cas.lastPos = { x: P.x, y: P.y };
    noteContact();
    if (now - P.lastShot < 0.12 && c.lastShotSeen !== P.lastShot){
      c.lastShotSeen = P.lastShot;
      if (cas.lastShotEvidence !== P.lastShot){ cas.ev += 1.0; cas.lastShotEvidence = P.lastShot; }
    } // один учёт на выстрел на весь комплекс, даже если его видели несколько камер
  }
  G.bodies.forEach(b => {                              // видел тело
    if (b.camSeen) return;
    if (dist(c.x, c.y, b.x, b.y) < c.range && Math.abs(angDiff(c.cur, Math.atan2(b.y - c.y, b.x - c.x))) < (c.fov || Math.PI) / 2 && los(c.x, c.y, b.x, b.y)){
      b.camSeen = true; cas.ev += 1.2;
    }
  });
}
function cassieUpdate(dt){
  const cas = G.cas;
  cas.ev = Math.max(0, cas.ev - CFG.CASSIE_DECAY * dt);
  if (!G.alarm && cas.ev >= CFG.CASSIE_LIMIT) raiseAlarm('cassie');
}

/* ─────────────────────────────────────────────────────────────
   ИГРОК
   ───────────────────────────────────────────────────────────── */
function playerUpdate(dt){
  const P = G.p;
  P.room = roomOf(P.x, P.y);
  if (P.dead) return;
  P.cd -= dt; P.hurt = Math.max(0, P.hurt - dt);
  P.spawnGrace = Math.max(0, (P.spawnGrace || 0) - dt);
  if (P.adrUseT > 0){
    P.adrUseT = Math.max(0, P.adrUseT - dt);
    if (P.adrUseT === 0){
      P.adrActiveT = CFG.ADR_DURATION;
      msg('Адреналин действует: +15% скорости, реген 65 HP / 15 с!', '#5be8ff', 3);
    }
  } else if (P.adrActiveT > 0){
    const tick = Math.min(dt, P.adrActiveT);
    P.adrActiveT = Math.max(0, P.adrActiveT - dt);
    const heal = (CFG.ADR_TOTAL_HEAL / CFG.ADR_DURATION) * tick;
    P.hp = Math.min(CFG.PLAYER_HP, P.hp + heal);
  }

  let mx = 0, my = 0, run = false, mag = 0;
  const mv = inp.mv, R = CFG.STICK_R;
  if (mv.id !== null){
    let dx = (mv.x - mv.ox) / R, dy = (mv.y - mv.oy) / R; let m = Math.hypot(dx, dy);
    if (m > 0.12){ if (m > 1){ dx /= m; dy /= m; m = 1; } mx = dx; my = dy; mag = m; run = m > CFG.RUN_AT; }
  } else {
    const k = inp.keys;
    mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    my = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
    const l = Math.hypot(mx, my);
    if (l > 0){ mx /= l; my /= l; mag = 1; run = !!(k.ShiftLeft || k.ShiftRight); }
  }
  if (mag > 0){
    const adrMult = P.adrActiveT > 0 ? CFG.ADR_SPEED_MULT : 1;
    const sp = (run ? CFG.RUN : CFG.WALK * Math.min(1, mag / CFG.RUN_AT)) * adrMult;
    const wasRoom = P.room;
    moveEnt(P, mx * sp * dt, my * sp * dt, true);
    if (run){ P.step -= dt; if (P.step <= 0){ P.step = 0.42; emitNoise(P.x, P.y, 0); } }
    P.moving = true; P.mvAng = Math.atan2(my, mx);
  } else P.moving = false;

  /* прицел и огонь */
  let fire = inp.fire, aimed = false;
  const am = inp.aim;
  if (am.id !== null){
    const dx = am.x - am.ox, dy = am.y - am.oy, m = Math.hypot(dx, dy);
    if (m > 10){ P.ang = Math.atan2(dy, dx); aimed = true; }
    fire = inp.fire;
  } else if (inp.mouse.has){
    const wx = (inp.mouse.x - cssW / 2) / S + G.cam.x, wy = (inp.mouse.y - cssH / 2) / S + G.cam.y;
    P.ang = Math.atan2(wy - P.y, wx - P.x); aimed = true; fire = inp.mouse.down || inp.fire;
  }
  if (!aimed && P.moving) turnTo(P, P.mvAng, dt, 10);

  /* перезарядка */
  const isMp5 = P.activeWeapon === 'mp5';
  const curMagCap = isMp5 ? CFG.MP5_MAG : CFG.MAG;
  const curCd = isMp5 ? CFG.MP5_FIRE_CD : CFG.FIRE_CD;
  const curDmg = isMp5 ? CFG.MP5_DMG : CFG.PLAYER_DMG;
  if (P.reload > 0){
    P.reload -= dt;
    if (P.reload <= 0){ const take = Math.min(curMagCap - P.mag, P.reserve); P.mag += take; P.reserve -= take; if (P.magByW) P.magByW[P.activeWeapon] = P.mag; }
  }
  if (fire && P.reload <= 0 && P.cd <= 0){
    if (P.mag > 0){
      P.mag--; if (P.magByW) P.magByW[P.activeWeapon] = P.mag;
      P.cd = curCd; P.lastShot = now; if (G.stats) G.stats.shotsFired++;
      const sp = isMp5
        ? (0.08 + (run && P.moving ? 0.08 : P.moving ? 0.05 : 0))
        : (0.02 + (run && P.moving ? 0.09 : P.moving ? 0.03 : 0));
      hitscan(P.x + Math.cos(P.ang) * 12, P.y + Math.sin(P.ang) * 12, P.ang + gauss() * sp, isMp5 ? 580 : 640, true, curDmg);
      sfx.shot(); emitNoise(P.x, P.y, 1);
    } else startReload();
  }

  /* предметы */
  G.items.forEach(it => {
    if (it.taken || dist(P.x, P.y, it.x, it.y) > 20) return;
    if (it.kind === 'med'){
      if (P.hp >= CFG.PLAYER_HP){
        if ((P.medkits || 0) >= CFG.MED_INV_MAX) return;
        P.medkits = (P.medkits || 0) + 1;
        msg('Аптечка в резерв (' + P.medkits + '/' + CFG.MED_INV_MAX + ')', '#7dffa0', 2.5);
      } else {
        P.hp = Math.min(CFG.PLAYER_HP, P.hp + CFG.MED_INSTANT_HEAL);
        msg('+' + CFG.MED_INSTANT_HEAL + ' HP', '#7dffa0', 2);
      }
      if (G.stats) G.stats.medsCollected = (G.stats.medsCollected || 0) + 1;
    }
    else if (it.kind === 'adrenaline'){
      if ((P.adrenaline || 0) >= CFG.ADR_INV_MAX) return;
      P.adrenaline = (P.adrenaline || 0) + 1;
      if (G.stats) G.stats.adrCollected = (G.stats.adrCollected || 0) + 1;
      msg('Найден адреналин (' + P.adrenaline + '/' + CFG.ADR_INV_MAX + ')', '#5be8ff', 3);
    }
    else if (it.kind === 'ammo'){ P.reserve += 12; if (G.stats) G.stats.ammoCollected += 12; msg('+12 патронов', '#ffe08a', 2); }
    else if (it.kind === 'mp5'){
      if (!P.weapons.includes('mp5')) P.weapons.push('mp5');
      if (P.magByW) P.magByW[P.activeWeapon] = P.mag;
      P.activeWeapon = 'mp5';
      P.mag = P.magByW.mp5 !== undefined ? P.magByW.mp5 : CFG.MP5_MAG;
      P.reserve += 50;
      if (G.stats) G.stats.ammoCollected += 50;
      P.reload = 0;
      msg('Найден ПП MP-5 (25 патр., авто-огонь)! +50 патронов. Смена: Q / кнопка оружия.', '#8dffb0', 5);
    }
    else if (it.kind === 'armor'){
      if ((P.armor || 0) >= CFG.ARMOR_MAX) return;
      const prevArm = Math.round(P.armor || 0);
      P.armor = CFG.ARMOR_MAX;
      msg(prevArm > 0 ? 'Бронежилет заменён (' + prevArm + ' → ' + CFG.ARMOR_MAX + ' прочности).' : 'Надет бронежилет (75 прочности, −15% урона).', '#7ad4f5', 4.5);
    }
    else if (it.kind === 'folder'){
      collectFolder('Найдена папка');
      it.taken = true;
      return;
    }
    else if (it.kind === 'coin'){
      if (!G.stats) G.stats = { shotsFired: 0, ammoCollected: 0, medsCollected: 0, adrCollected: 0, goldCoins: 0, hpLost: 0, killsByKind: {} };
      G.stats.goldCoins = (G.stats.goldCoins || 0) + 1;
      msg('Найдена золотая монетка! (+5 000 очков в конце забега)', '#ffd95a', 5);
    }
    else if (it.kind === 'flashlight'){
      if (P.flashlight) return;
      P.flashlight = true;
      msg('Найден фонарь! Обзор в темноте увеличен в 2,5 раза.', '#ffe88a', 5);
    }
    else if (it.kind.startsWith('card')){ const lv = Number(it.kind.slice(4)), held = heldCardLevel(P); if (lv > held){ for (let k = 1; k < P.cards.length; k++) P.cards[k] = 0; P.cards[lv] = 1; P.key = true; msg('Получена ключ-карта Level ' + lv + '. Она заменяет только карту более низкого уровня.', '#8dffb0', 5); } else { msg('Найдена карта Level ' + lv + ', но у вас уже есть Level ' + held + '. Высшая карта сохранена.', '#8dffb0', 4); } }
    it.taken = true; sfx.pick();
  });

  /* Двери, гермоворота Gate A/B и лифты эвакуации: открываются по E/кнопке ДЕЙСТВИЕ. */
  const useHeld = inp.use || inp.keys.KeyE;
  const nearGate = gates.map(gt => {
    const dd = Math.min(...gt.tiles.map(t => dist(P.x, P.y, (t.x + 0.5) * T, (t.y + 0.5) * T)), dist(P.x, P.y, gt.cx, gt.cy));
    return { gt, dd };
  }).filter(v => v.dd < 62).sort((a, b) => a.dd - b.dd)[0] || null;
  const nearElevator = gates.map(gt => ({ gt, dd: dist(P.x, P.y, gt.elevator.x, gt.elevator.y) }))
    .filter(v => v.dd < v.gt.elevator.r + 22).sort((a, b) => a.dd - b.dd)[0] || null;
  // nearDoor must exist in the full update scope: furniture interaction below
  // checks it even when the door-use latch branch did not run.
  const nearDoor = doors.map(d => ({ d, x: d.x * T + T / 2, y: d.y * T + T / 2, dd: dist(P.x, P.y, d.x * T + T / 2, d.y * T + T / 2) })).filter(v => v.dd < 48).sort((a,b) => a.dd - b.dd)[0] || null;
  const nearDialogueNpc = allNpc().filter(n => !n.dead && n.special && dist(P.x, P.y, n.x, n.y) < 58).sort((a, b) => dist(P.x, P.y, a.x, a.y) - dist(P.x, P.y, b.x, b.y))[0] || null;
  if (useHeld && !P.doorUseLatch){
    if (nearDialogueNpc){
      P.doorUseLatch = true;
      dialogueOpen = true;
      AZ5_DIALOGUES.openModal(host, nearDialogueNpc, {
        peacefulKilled: (G.stats && G.stats.peacefulKilled) || 0,
        totalKills: G.kills || 0,
        grantSevenFlowers: () => {
          if (!G.flowers) G.flowers = { active: false, left: 0, max: 7, placed: [] };
          G.flowers.active = true;
          G.flowers.left = 7;
          sfx.pick();
          msg('🌸 Защита семёрки активна! 7 нападавших будут превращены в цветы.', '#ffe04d', 6);
        },
        grantSpecialCard: (lv, cardTitle) => {
          const held = heldCardLevel(P);
          if (lv >= held){
            for (let k = 1; k < P.cards.length; k++) P.cards[k] = 0;
            P.cards[lv] = 1;
            P.key = true;
            P.cardName = cardTitle;
          }
          sfx.pick();
          msg('Получена ' + cardTitle + ' (доступ Level ' + lv + ').', '#8dffb0', 5);
        },
        grantExitPass: () => {
          P.exitPass = true;
          sfx.pick();
          msg('Получен одноразовый Пропуск на Выход (только Gate A / Gate B)!', '#ffe27a', 6);
        },
        notify: (txt, col, dur) => msg(txt, col || '#ffd36a', dur || 4),
        addSecretDoc: (doc) => {
          if (!G.history) G.history = [];
          if (!G.history.some(h => h.title === doc.title)){
            G.history.push({ type: doc.type || 'document', title: doc.title, text: doc.text, img: doc.img || null, imgCaption: doc.imgCaption || null, at: Math.floor(now) });
          }
          sfx.pick();
        },
        isCrisis: () => !!(G.alphaActive || (G.deadHand && G.deadHand.active) || (G.steril && G.steril.timeLeft <= 60)),
        getL3Hint: () => {
          const found = [];
          (G.items || []).forEach(it => {
            if (!it.taken && (it.kind === 'key' || (it.kind === 'card' && it.lv === 3))){
              const rr = roomOf(it.x, it.y);
              if (rr >= 0 && ROOMS[rr] && !found.includes(ROOMS[rr].n)) found.push(ROOMS[rr].n);
            }
          });
          if (found.length) return 'загляни в «' + found.slice(0, 2).join('» или «') + '» — карта Level 3 прямо там.';
          return 'ищи в «Архиве» или «Оружейной» основного корпуса.';
        },
        triggerDistraction: () => {
          let targetRoom = ROOM.LOADING;
          let bestH = -1;
          for (let rid = 0; rid < ROOMS.length; rid++){
            if (RESTRICTED_CIVILIAN_ROOMS.has(rid) || rid === P.room) continue;
            const h = (P.room >= 0 && hopsM[P.room] && hopsM[P.room][rid] !== undefined) ? hopsM[P.room][rid] : 0;
            if (h > bestH && h < 90){ bestH = h; targetRoom = rid; }
          }
          assignNearestReinforcements(G.guards, targetRoom, null, CFG.RADIO_REINF_MAX, 99, 0.5);
          if (G.moga) assignNearestReinforcements(G.eps, targetRoom, null, CFG.RADIO_REINF_MAX, 99, 0.5);
          msg('📻 [Помехи] «Ложная тревога! Слышу нарушителя в: ' + (ROOMS[targetRoom] ? ROOMS[targetRoom].n : 'секторе') + '!»', '#ffe04d', 5);
          sfx.pick();
        },
        grantGoldCoin: () => {
          if (!G.stats) G.stats = { shotsFired: 0, ammoCollected: 0, medsCollected: 0, adrCollected: 0, goldCoins: 0, hpLost: 0, killsByKind: {} };
          G.stats.goldCoins = (G.stats.goldCoins || 0) + 1;
          sfx.pick();
          msg('Получена золотая монетка от Флаури (+5000 очков в конце забега)!', '#ffe27a', 5);
        },
        onClose: () => { dialogueOpen = false; }
      });
    } else if (nearGate){
      const gt = nearGate.gt; P.doorUseLatch = true;
      if (gt.state === 'open'){
        msg('Гермоворота ' + gt.name + ' уже открыты. Пройдите к лифту.', '#8dffb0', 2.5);
      } else if (gt.state === 'opening'){
        const left = Math.max(0.1, (1 - gt.openProgress) * gt.openTime).toFixed(1);
        msg('Гермоворота ' + gt.name + ' открываются (' + left + ' с)...', '#ffd27a', 2.5);
      } else if (hasAccess(P, gt.req)){
        gt.state = 'opening';
        sfx.pick();
        msg('Гермоворота ' + gt.name + ': запуск привода (' + gt.openTime.toFixed(0) + ' с)...', '#8dffb0', 3.5);
      } else if (P.exitPass){
        P.exitPass = false;
        gt.state = 'opening';
        sfx.pick();
        msg('Использован одноразовый Пропуск на Выход! Гермоворота ' + gt.name + ' открываются (' + gt.openTime.toFixed(0) + ' с)...', '#ffe27a', 5);
      } else {
        const held = heldCardLevel(P);
        msg('Гермоворота ' + gt.name + ' требуют карту Level ' + gt.req + '. У вас: ' + (held ? 'Level ' + held : 'нет карт') + '.', '#ffcf78', 4);
      }
    } else if (nearElevator){
      const gt = nearElevator.gt; P.doorUseLatch = true;
      if (G.end) {
        // забег уже завершён
      } else if (G.evac && G.evac.active){
        const left = Math.max(0.1, G.evac.duration - G.evac.elapsed).toFixed(1);
        msg('Эвакуация через ' + G.evac.gateName + ' уже выполняется (' + left + ' с).', '#ffd27a', 2.5);
      } else if (G.evac && G.evac.done){
        // уже эвакуирован
      } else {
        G.evac = {
          active: true,
          gateId: gt.id,
          gateName: gt.name,
          elapsed: 0,
          duration: gt.elevator.evacTime,
          done: false
        };
        gt.elevator.state = 'evacuating';
        gt.elevator.progress = 0;
        sfx.pick();
        msg(gt.name + ': лифт вызван. Эвакуация на поверхность (' + gt.elevator.evacTime.toFixed(0) + ' с)...', '#8dffb0', 4.5);
      }
    } else if (nearDoor){ const d = nearDoor.d; P.doorUseLatch = true;
      if (d.sterilLocked){ msg('Дверь ' + d.id + ': ЗАБЛОКИРОВАНА (стерилизация ЗЛС).', '#ff6a6a', 3); }
      else if (d.open){ setDoorOpen(d, false); msg(d.linkGroup ? 'Шлюзовые двери КПП закрыты.' : 'Дверь ' + d.id + ': закрыта.', '#cfd8e6', 2); }
      else if (hasAccess(P, d.req)){ setDoorOpen(d, true); msg(d.linkGroup ? 'Шлюзовые двери КПП открыты (' + d.label + ').' : 'Дверь ' + d.id + ': открыта (' + d.label + ').', '#8dffb0', 2.5); maybeTriggerRandomAlphaOnDoor(d); }
      else msg('Дверь ' + d.id + ' требует ключ-карту ' + d.label + '. У вас: ' + (P.cards.slice(1).map((v,i)=>v?'Level '+(i+1):null).filter(Boolean).join(', ') || 'нет карт') + '.', '#ffcf78', 4);
    }
  }
if (useHeld && !P.furnitureLatch && !nearDoor && !nearGate && !nearElevator) {
  const f = furnitureAtPlayer();
  if (f){
    P.furnitureLatch = true;
    searchFurniture(f);
  } else {
    const sw = G.breakers
      .filter(b => dist(P.x, P.y, b.x, b.y) < 42)
      .sort((a, b) => dist(P.x, P.y, a.x, a.y) - dist(P.x, P.y, b.x, b.y))[0];
    if (sw) {
  P.furnitureLatch = true;
  sw.on = !sw.on;
  const req = G.breakers.filter(b => b.required);
  const decoys = G.breakers.filter(b => !b.required);
  const reqAllOff = req.every(b => !b.on);
  const decoysAllOn = decoys.every(b => b.on);
  const wasOut = G.powerOut;
  G.powerOut = reqAllOff && decoysAllOn;
  if (G.powerOut && !wasOut) {
    msg('Питание отключено: свет, камеры и C.A.S.S.I.E. обесточены.', '#8dffb0', 5);
  } else if (!G.powerOut && wasOut) {
    msg('Резервное питание включено: системы наблюдения восстановлены.', '#ffd27a', 5);
  } else if (!sw.required && !sw.on) {
    msg('Резервный контур Q' + sw.id + ' отключён — подача питания заблокирована. Включите его обратно.', '#ff9a6a', 4);
  } else if (sw.required && sw.on) {
    msg('Главный контур Q' + sw.id + ' включён — питание не отключено.', '#ffd27a', 3);
  }
}
  }
}
if (!useHeld){ P.doorUseLatch = false; P.furnitureLatch = false; }
  // Старый запасной выход (6*T, 5*T) отключён: эвакуация идёт только через лифты в Gate A / Gate B.
  P.escapeT = 0;
  const nearPad = dist(P.x, P.y, ALPHA_PAD.x, ALPHA_PAD.y) < ALPHA_PAD.r;
  if (nearPad && useHeld && !G.alphaDefused && !alphaTerminalActive){
    if (G.deadHand && G.deadHand.active){
      if (!P.doorUseLatch){ P.doorUseLatch = true; msg('ПРОТОКОЛ «МЁРТВАЯ РУКА»: отмена невозможна (даже с ключом O5)!', '#ff4444', 4); }
      P.alphaT = 0;
    } else {
      P.alphaT += dt;
    if (P.alphaT >= CFG.ALPHA_HOLD || G.alphaActive){
      P.alphaT = 0;
      if (!G.alphaActive){
        G.alphaActive = true;
        G.alphaLastTick = performance.now();
        // Аварийное питание включается при запуске Альфы даже при обесточенном комплексе
        msg('БОЕГОЛОВКА «АЛЬФА» АКТИВИРОВАНА! Включено аварийное освещение!', '#ff5a5a', 6);
      }
      if (typeof window.openAlphaTerminal === 'function'){
        window.openAlphaTerminal();
      } else {
        msg('Терминал «Альфа» недоступен в этом режиме.', '#ff9a5a', 4);
      }
    }
    }
  } else P.alphaT = Math.max(0, P.alphaT - dt * 2);
}
function switchWeapon(){
  if (!G || !G.p || G.p.dead) return;
  const P = G.p;
  if (!P.weapons || P.weapons.length < 2) return;
  if (P.magByW) P.magByW[P.activeWeapon] = P.mag;
  const idx = (P.weapons.indexOf(P.activeWeapon) + 1) % P.weapons.length;
  P.activeWeapon = P.weapons[idx];
  P.mag = P.magByW && P.magByW[P.activeWeapon] !== undefined ? P.magByW[P.activeWeapon] : (P.activeWeapon === 'mp5' ? CFG.MP5_MAG : CFG.MAG);
  P.reload = 0;
  sfx.pick();
  msg('Оружие: ' + (P.activeWeapon === 'mp5' ? 'MP-5 (авто, 25)' : 'Пистолет (12)'), '#ffe08a', 2);
}
function useMedkit(){
  if (!G || !G.p || G.p.dead || G.paused || G.historyOpen || G.end) return false;
  const P = G.p;
  if ((P.medkits || 0) <= 0) return false;
  if (P.hp >= CFG.PLAYER_HP){ msg('Полное здоровье.', '#c5cbd4', 1.8); return false; }
  P.medkits--;
  P.hp = Math.min(CFG.PLAYER_HP, P.hp + CFG.MED_INV_HEAL);
  sfx.pick();
  msg('Аптечка из резерва: +' + CFG.MED_INV_HEAL + ' HP (' + P.medkits + '/' + CFG.MED_INV_MAX + ')', '#7dffa0', 2.5);
  return true;
}
function useAdrenaline(){
  if (!G || !G.p || G.p.dead || G.paused || G.historyOpen || G.end) return false;
  const P = G.p;
  if ((P.adrenaline || 0) <= 0) return false;
  if (P.adrUseT > 0) return false;
  P.adrenaline--;
  P.adrUseT = CFG.ADR_USE_TIME;
  sfx.pick();
  msg('Применение адреналина… (2 с)', '#5be8ff', 2.2);
  return true;
}
function getItemBtns(){
  const bw = Math.min(180, cssW * 0.45);
  const hasSwitch = G && G.p && G.p.weapons && G.p.weapons.length > 1;
  const baseX = 12 + bw + 18 + (hasSwitch ? 68 : 0);
  const btnY = cssH - 42;
  const med = { x: baseX, y: btnY, w: 42, h: 30 };
  const adr = { x: baseX + 48, y: btnY, w: 48, h: 30 };
  return { med, adr };
}
function startReload(){
  const P = G.p;
  const cap = P.activeWeapon === 'mp5' ? CFG.MP5_MAG : CFG.MAG;
  const rel = P.activeWeapon === 'mp5' ? CFG.MP5_RELOAD_S : CFG.RELOAD_S;
  if (P.dead || P.reload > 0 || P.mag >= cap || P.reserve <= 0) return;
  P.reload = rel; sfx.reload();
}

/* ─────────────────────────────────────────────────────────────
   ОБНОВЛЕНИЕ МИРА
   ───────────────────────────────────────────────────────────── */
function getAlphaTimeLeft(){
  if (!G || !G.alphaActive || G.alphaDefused) return null;
  if (alphaTerminalInst && typeof alphaTerminalInst.getState === 'function'){
    const st = alphaTerminalInst.getState();
    if (st && typeof st.timeLeft === 'number') return st.timeLeft;
  }
  return G.alphaTimeLeft;
}
let dhAudio = null;
function getGameVol(){
  try {
    if (window.Storage && typeof Storage.get === 'function'){
      const v = parseFloat(Storage.get('volume', '0.7'));
      if (Number.isFinite(v)) return clamp(v, 0, 1);
    }
  } catch(e){}
  return 0.8;
}
function startDeadHandAudio(){
  try {
    stopDeadHandAudio();
    if (typeof Audio === 'undefined'){ if (G && G.deadHand) G.deadHand.audioOk = false; return; }
    dhAudio = new Audio(CFG.DEAD_HAND_AUDIO);
    dhAudio.preload = 'auto';
    dhAudio.volume = getGameVol();
    dhAudio.currentTime = 0;
    const p = dhAudio.play();
    if (G && G.deadHand) G.deadHand.audioOk = true;
    if (p && typeof p.catch === 'function'){
      p.catch(() => { if (G && G.deadHand) G.deadHand.audioOk = false; });
    }
  } catch(e){
    if (G && G.deadHand) G.deadHand.audioOk = false;
  }
}
function pauseDeadHandAudio(paused){
  try {
    if (!dhAudio || !G || !G.deadHand || !G.deadHand.active || G.deadHand.done || G.end) return;
    if (paused){ if (!dhAudio.paused) dhAudio.pause(); }
    else if (G.deadHand.audioOk && dhAudio.paused && !dhAudio.ended){
      dhAudio.volume = getGameVol();
      const p = dhAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch(e){}
}
function stopDeadHandAudio(){
  try {
    if (dhAudio){ dhAudio.pause(); dhAudio.currentTime = 0; }
  } catch(e){}
  dhAudio = null;
  if (G && G.deadHand) G.deadHand.audioOk = false;
}
let alphaRandAudio = null;
function startAlphaRandomAudio(){
  stopAlphaRandomAudio();
  try {
    if (typeof Audio === 'undefined') return;
    alphaRandAudio = new Audio(CFG.ALPHA_RANDOM_AUDIO);
    alphaRandAudio.preload = 'auto';
    alphaRandAudio.volume = 0.9;
    const pr = alphaRandAudio.play();
    if (pr && typeof pr.then === 'function'){
      pr.then(() => { if (G && G.alphaRandom) G.alphaRandom.audioOk = true; })
        .catch(() => { if (G && G.alphaRandom) G.alphaRandom.audioOk = false; });
    } else if (G && G.alphaRandom){
      G.alphaRandom.audioOk = true;
    }
  } catch(e){
    if (G && G.alphaRandom) G.alphaRandom.audioOk = false;
  }
}
function pauseAlphaRandomAudio(pause){
  try {
    if (!alphaRandAudio) return;
    if (pause && !alphaRandAudio.paused) alphaRandAudio.pause();
    else if (!pause && G && G.alphaRandom && G.alphaRandom.active && alphaRandAudio.paused && !alphaRandAudio.ended){
      const pr = alphaRandAudio.play();
      if (pr && typeof pr.catch === 'function') pr.catch(() => {});
    }
  } catch(e){}
}
function stopAlphaRandomAudio(){
  try {
    if (alphaRandAudio){ alphaRandAudio.pause(); alphaRandAudio.currentTime = 0; }
  } catch(e){}
  alphaRandAudio = null;
  if (G && G.alphaRandom){ G.alphaRandom.audioOk = false; }
}
function getDoorAlphaChance(d){
  if (!d) return 0;
  const isSecurity = !!(
    d.linkGroup ||
    (d.req && d.req >= 2) ||
    ALPHA_RANDOM_SECURITY_ROOMS.has(d.a) ||
    ALPHA_RANDOM_SECURITY_ROOMS.has(d.b)
  );
  let chance = isSecurity ? CFG.ALPHA_RANDOM_CHANCE_SECURITY : CFG.ALPHA_RANDOM_CHANCE_NORMAL;
  if (typeof awareness === 'function' && awareness() >= 2) chance *= CFG.ALPHA_RANDOM_HIGH_MULT;
  return chance;
}
function triggerRandomAlpha(source){
  if (!G || G.end || G.alphaActive || G.alphaDefused) return false;
  if (G.deadHand && G.deadHand.active) return false;
  if (G.alphaRandom && G.alphaRandom.active) return false;
  G.alphaActive = true;
  G.alphaTimeLeft = CFG.ALPHA_RANDOM_TIME;
  G.alphaLastTick = (typeof performance !== 'undefined' ? performance.now() : 0);
  G.alphaRandom = {
    active: true,
    phase: 'intro',
    introLeft: CFG.ALPHA_RANDOM_INTRO,
    timeLeft: CFG.ALPHA_RANDOM_TIME,
    audioOk: false,
    source: source || 'door'
  };
  startAlphaRandomAudio();
  msg('АВАРИЙНЫЙ ПРОЦЕСС ДЕТОНАЦИИ АКТИВИРОВАН. Подземная часть комплекса подлежит самоуничтожению через 90 секунд.', '#ff5555', 10);
  return true;
}
function maybeTriggerRandomAlphaOnDoor(d){
  if (!G || G.end || !d || d.alphaChecked) return false;
  if (G.alphaActive || G.alphaDefused) return false;
  if (G.deadHand && G.deadHand.active) return false;
  if (G.alphaRandom && G.alphaRandom.active) return false;
  d.alphaChecked = true;
  if (Math.random() < getDoorAlphaChance(d)){
    return triggerRandomAlpha('door:' + d.id);
  }
  return false;
}
function stopAlphaAudio(){
  stopAlphaRandomAudio();
  try { if (alphaTerminalInst && typeof alphaTerminalInst.stopAudio === 'function') alphaTerminalInst.stopAudio(); } catch(e){}
}
function update(dt){
  if (dialogueOpen) return;
  if (G.end){
    if (!G.endedAt) G.endedAt = Date.now();
    stopDeadHandAudio();
  stopAlphaAudio();
    showEndReport();
    return;
  }
  updateKppAutoClose(dt);
  if (G.flowers && G.flowers.orbs && G.flowers.orbs.length){
    for (let i = G.flowers.orbs.length - 1; i >= 0; i--){
      const o = G.flowers.orbs[i];
      const t = o.target;
      if (!t || t.dead || t.flowerized){
        G.flowers.orbs.splice(i, 1);
        continue;
      }
      o.trail.push({ x: o.x, y: o.y });
      if (o.trail.length > 8) o.trail.shift();
      const dx = t.x - o.x, dy = t.y - o.y;
      const d = Math.hypot(dx, dy);
      const step = o.speed * dt;
      if (d <= step + 12){
        t.dead = true;
        t.flowerized = true;
        t.flowerIncoming = false;
        t.deathCause = 'flower';
        if (t.closingDoors && t.closingDoors.length){
          t.closingDoors.forEach(dr => { if (dr && dr.open && !someoneInDoor(dr)) setDoorOpen(dr, false); });
          t.closingDoors.length = 0;
        }
        if (!G.flowers.placed) G.flowers.placed = [];
        G.flowers.placed.push({ x: t.x, y: t.y, col: o.col, t: now, kind: t.kind });
        try { sfx.pick(); } catch(err){}
        if (o.leftAfter > 0){
          msg('🌸 Нападавший расцвёл и стал безобидным цветком! Осталось лепестков: ' + o.leftAfter + '/7.', o.col, 4.5);
        } else {
          msg('🌸 Седьмой цветок распустился. Защита семёрки полностью израсходована.', o.col, 5.5);
        }
        G.flowers.orbs.splice(i, 1);
      } else {
        o.x += (dx / d) * step;
        o.y += (dy / d) * step;
      }
    }
  }
  // Резервный отсчёт таймера боеголовки (если экземпляр терминала без getState)
  if (G.alphaActive && !G.alphaDefused && !(G.alphaRandom && G.alphaRandom.active)){
    const tNow = performance.now();
    if (!G.alphaLastTick) G.alphaLastTick = tNow;
    const realDt = Math.max(0, (tNow - G.alphaLastTick) / 1000);
    G.alphaLastTick = tNow;
    const live = getAlphaTimeLeft();
    if (alphaTerminalInst && typeof alphaTerminalInst.getState === 'function'){
      const st = alphaTerminalInst.getState();
      if (st && st.timeLeft <= 0 && !G.end){
        G.end = 'boom'; G.endT = now; G.endedAt = Date.now();
        stopDeadHandAudio();
  stopAlphaAudio();
        showEndReport();
        return;
      }
      G.alphaTimeLeft = live !== null ? live : 0;
    } else {
      G.alphaTimeLeft = Math.max(0, G.alphaTimeLeft - realDt);
      if (G.alphaTimeLeft <= 0){
        G.end = 'boom'; G.endT = now; G.endedAt = Date.now();
        showEndReport();
        return;
      }
    }
  }
  // Пауза при открытых документах или ручной паузе
  if (G.paused || G.historyOpen){ pauseDeadHandAudio(true); pauseAlphaRandomAudio(true); return; }
  pauseDeadHandAudio(false);
  pauseAlphaRandomAudio(false);
  now += dt;

  // === СЛУЧАЙНАЯ ДЕТОНАЦИЯ «АЛЬФА» (15 с диктор -> 90 с отсчёт) ===
  if (G.alphaRandom && G.alphaRandom.active && !G.alphaDefused && !G.end){
    const arPlaying = !!(alphaRandAudio && G.alphaRandom.audioOk && !alphaRandAudio.paused && !alphaRandAudio.ended);
    if (G.alphaRandom.phase === 'intro'){
      if (arPlaying && Number.isFinite(alphaRandAudio.currentTime)){
        G.alphaRandom.introLeft = Math.max(0, CFG.ALPHA_RANDOM_INTRO - alphaRandAudio.currentTime);
      } else {
        G.alphaRandom.introLeft = Math.max(0, G.alphaRandom.introLeft - dt);
      }
      G.alphaTimeLeft = CFG.ALPHA_RANDOM_TIME;
      if (G.alphaRandom.introLeft <= 0){
        G.alphaRandom.phase = 'countdown';
        G.alphaRandom.timeLeft = CFG.ALPHA_RANDOM_TIME;
        msg('БОЕГОЛОВКА «АЛЬФА»: запущен отсчёт 90 секунд!', '#ff4444', 6);
      }
    } else {
      if (alphaTerminalActive && alphaTerminalInst && typeof alphaTerminalInst.getState === 'function'){
        const tst = alphaTerminalInst.getState();
        if (tst && tst.timerRunning && Number.isFinite(tst.timeLeft)){
          G.alphaRandom.timeLeft = Math.max(0, tst.timeLeft);
        }
      } else {
        G.alphaRandom.timeLeft = Math.max(0, G.alphaRandom.timeLeft - dt);
      }
      G.alphaTimeLeft = G.alphaRandom.timeLeft;
      if (G.alphaRandom.timeLeft <= 0){
        G.end = 'boom'; G.endT = now; G.endedAt = Date.now();
        stopDeadHandAudio();
        stopAlphaAudio();
        showEndReport();
        return;
      }
    }
  }

  // === ПРОТОКОЛ «МЁРТВАЯ РУКА» (16.7 с диктор -> 90 с независимый отсчёт) ===
  if (G.deadHand && G.deadHand.active && !G.deadHand.done && !G.end){
    const audioPlaying = !!(dhAudio && G.deadHand.audioOk && !dhAudio.paused && !dhAudio.ended);
    if (G.deadHand.phase === 'intro'){
      if (audioPlaying && Number.isFinite(dhAudio.currentTime)){
        G.deadHand.introLeft = Math.max(0, CFG.DEAD_HAND_INTRO - dhAudio.currentTime);
      } else {
        G.deadHand.introLeft = Math.max(0, G.deadHand.introLeft - dt);
      }
      if (G.deadHand.introLeft <= 0){
        G.deadHand.phase = 'countdown';
        G.deadHand.timeLeft = CFG.DEAD_HAND_TIME;
        G.deadHand.lastSirenT = now;
      }
    } else {
      G.deadHand.timeLeft = Math.max(0, G.deadHand.timeLeft - dt);
      if (!audioPlaying && now - G.deadHand.lastSirenT >= 12){
        G.deadHand.lastSirenT = now;
        sfx.alarm();
      }
      if (G.deadHand.timeLeft <= 0){
        G.deadHand.done = true;
        G.end = 'boom'; G.endT = now; G.endedAt = Date.now();
        stopDeadHandAudio();
        stopDeadHandAudio();
  stopAlphaAudio();
        showEndReport();
        return;
      }
    }
  }

  // === СТЕРИЛИЗАЦИЯ ЗЛС (таймер в стиле SCP:SL: дисплейные 15:00 = реальные 11:45, последняя минута 1:1) ===
  if (G.steril && !G.end){
    if (!G.steril.active){
      const R15 = CFG.STERIL_REAL_START, R10 = CFG.STERIL_REAL_AT_10M, R5 = CFG.STERIL_REAL_AT_5M, R1 = CFG.STERIL_REAL_AT_1M;
      const sterilDisplayFromReal = (r) => {
        if (r <= R1) return Math.max(0, r);
        if (r <= R5) return 60 + ((r - R1) / (R5 - R1)) * (300 - 60);
        if (r <= R10) return 300 + ((r - R5) / (R10 - R5)) * (600 - 300);
        return 600 + ((r - R10) / (R15 - R10)) * (900 - 600);
      };
      const sterilRealFromDisplay = (d) => {
        if (d <= 60) return Math.max(0, d);
        if (d <= 300) return R1 + ((d - 60) / (300 - 60)) * (R5 - R1);
        if (d <= 600) return R5 + ((d - 300) / (600 - 300)) * (R10 - R5);
        return R10 + (Math.min(900, d) - 600) / (900 - 600) * (R15 - R10);
      };
      if (typeof G.steril.realLeft !== 'number'){
        G.steril.realLeft = sterilRealFromDisplay(G.steril.timeLeft);
      } else if (typeof G.steril.lastDisplayLeft === 'number' && Math.abs(G.steril.timeLeft - G.steril.lastDisplayLeft) > 0.5){
        // Поддержка ручной перемотки s.timeLeft из консоли / автотестов
        G.steril.realLeft = sterilRealFromDisplay(G.steril.timeLeft);
      }
      G.steril.realLeft = Math.max(0, G.steril.realLeft - dt);
      G.steril.timeLeft = sterilDisplayFromReal(G.steril.realLeft);
      G.steril.lastDisplayLeft = G.steril.timeLeft;
      const tl = G.steril.timeLeft;
      const schedule = [
        [900, 'm15', 'C.A.S.S.I.E.: «До стерилизации зоны Лёгкого Содержания осталось 15 минут.»'],
        [600, 'm10', 'C.A.S.S.I.E.: «До стерилизации зоны Лёгкого Содержания осталось 10 минут.»'],
        [300, 'm5',  'C.A.S.S.I.E.: «До стерилизации зоны Лёгкого Содержания осталось 5 минут.»'],
        [60,  'm1',  'C.A.S.S.I.E.: «Внимание! До стерилизации ЗЛС осталась 1 минута!»'],
        [30,  's30', 'C.A.S.S.I.E.: «Внимание! Общая стерилизация Зоны Лёгкого Содержания начнётся через 30 секунд. Все контрольно-пропускные пункты временно открыты. Объявляется эвакуация!»']
      ];
      for (const [sec, key, text] of schedule){
        if (tl <= sec && !G.steril.announced.has(key)){
          G.steril.announced.add(key);
          msg(text, sec <= 60 ? '#ff9a5a' : '#ffd27a', sec <= 30 ? 9 : (sec <= 60 ? 6 : 5));
        }
      }
      // За 5 минут до стерилизации часть мирных НПС начинает раннюю эвакуацию из ЗЛС
      if (tl <= 300 && !G.steril.earlyEvacRolled){
        G.steril.earlyEvacRolled = true;
        const civs = (G.scientists || []).concat(G.engineers || []);
        civs.forEach((c, idx) => {
          if (!c || c.dead || !LCZ_ROOMS.has(c.room)) return;
          if (idx % 2 === 0 || Math.random() < 0.35) c.sterilEvacEarly = true;
        });
      }
      // За 30 секунд до стерилизации открываем ВООБЩЕ ВСЕ двери ЗЛС и КПП и держим их открытыми
      if (tl <= 30 && tl > 0 && !G.steril.evacOpened){
        G.steril.evacOpened = true;
        doors.forEach(d => {
          const isLczOrKpp = !!(d.linkGroup || (d.rooms && d.rooms.some(rid => LCZ_ROOMS.has(rid))) || LCZ_ROOMS.has(d.a) || LCZ_ROOMS.has(d.b));
          if (isLczOrKpp){
            d.sterilLocked = false;
            setDoorOpen(d, true);
          }
        });
        if (G.kppTimers){
          Object.keys(G.kppTimers).forEach(k => { G.kppTimers[k] = CFG.KPP_AUTO_CLOSE; });
        }
      }
      if (tl <= 20 && tl > 0){
        const c = Math.ceil(tl);
        if (c >= 1 && c <= 20 && c !== G.steril.lastCountdown){
          G.steril.lastCountdown = c;
          msg('Стерилизация ЗЛС через: ' + c + ' с', '#ff6a5a', 1.2);
        }
      }
      if (tl <= 0){
        G.steril.active = true;
        G.steril.gasOn = true;
        // Закрываем и блокируем двери ЗЛС и КПП (другие зоны и Gate A/B НЕ затрагиваются)
        doors.forEach(d => {
          const isLczOrKpp = !!(d.linkGroup || (d.rooms && d.rooms.some(rid => LCZ_ROOMS.has(rid))) || LCZ_ROOMS.has(d.a) || LCZ_ROOMS.has(d.b));
          if (isLczOrKpp){
            setDoorOpen(d, false);
            d.sterilLocked = true;
          }
        });
        sfx.alarm();
        msg('C.A.S.S.I.E.: «Зона Лёгкого Содержания заблокирована. Начата подача едкого газа.»', '#7dff6a', 8);
      }
    } else if (G.steril.gasOn){
      // Едкий газ в ЗЛС: 25% максимального HP в секунду (только внутри ЗЛС!)
      const gasDmg = CFG.PLAYER_HP * CFG.STERIL_GAS_DPS_SHARE * dt;
      if (!G.p.dead && LCZ_ROOMS.has(G.p.room)){
        G.p.hp -= gasDmg;
        if (G.stats) G.stats.hpLost += gasDmg;
        G.p.hurt = Math.max(G.p.hurt, 0.2);
        if (G.p.hp <= 0){ die(); }
      }
      // Газ также поражает NPC внутри ЗЛС
      allNpc().forEach(e => {
        if (e.dead || !LCZ_ROOMS.has(e.room)) return;
        e.hp -= e.maxHp * CFG.STERIL_GAS_DPS_SHARE * dt;
        if (e.hp <= 0) killNpc(e, 'gas');
      });
    }
  }
  // При открытом терминале «Альфа» останавливаем движение/бой, но НЕ аварийные таймеры
  if (alphaTerminalActive){ return; }
  playerUpdate(dt);
  // Независимый таймер открытия гермоворот Gate A/B (3–5 с).
  gates.forEach(gt => {
    if (gt.state === 'opening'){
      gt.openProgress = Math.min(1, gt.openProgress + dt / gt.openTime);
      if (gt.openProgress >= 1){
        gt.state = 'open';
        gt.open = true;
        msg('Гермоворота ' + gt.name + ' открыты. Пройдите к лифту.', '#8dffb0', 4);
      }
    }
  });
  // Эвакуация через лифт: игрок ОБЯЗАН оставаться в зоне площадки лифта (как у пульта «Альфы»).
  if (G.evac && G.evac.active && !G.evac.done && !G.end){
    const activeGate = gates.find(g => g.id === G.evac.gateId);
    const inEvacZone = activeGate && !G.p.dead && dist(G.p.x, G.p.y, activeGate.elevator.x, activeGate.elevator.y) <= activeGate.elevator.r + 28;
    if (!inEvacZone){
      if (activeGate){ activeGate.elevator.state = 'idle'; activeGate.elevator.progress = 0; }
      const gName = G.evac.gateName;
      G.evac = null;
      msg('Вы покинули зону лифта ' + gName + ' — эвакуация прервана!', '#ff9a6a', 3.5);
    } else {
      G.evac.elapsed += dt;
      if (activeGate) activeGate.elevator.progress = clamp(G.evac.elapsed / G.evac.duration, 0, 1);
      if (G.evac.elapsed >= G.evac.duration){
        G.evac.done = true;
        G.evac.active = false;
        if (activeGate){ activeGate.elevator.state = 'done'; activeGate.elevator.progress = 1; }
        G.escapeGate = G.evac.gateName;
        G.end = 'escape';
        G.endT = now;
        sfx.win();
        msg('Эвакуация через ' + G.evac.gateName + ' успешна.', '#8dffb0', 4);
      }
    }
  }
  G.guards.forEach(e => npcUpdate(e, dt));
  G.eps.forEach(e => npcUpdate(e, dt));
  if (G.scientists) G.scientists.forEach(e => civilianUpdate(e, dt));
  if (G.engineers) G.engineers.forEach(e => civilianUpdate(e, dt));
  resolveEntityCollisions();
  // Повторная проверка закрытия дверей после разделения коллизий (чтобы последний Epsilon-11/охранник не оставлял дверь открытой)
  allNpc().forEach(e => { if (!e.dead) updateNpcClosingDoors(e); });
  if(!G.powerOut){ G.cams.forEach(c => camUpdate(c, dt)); cassieUpdate(dt); } else { G.cams.forEach(c=>c.sees=false); }

  if (G.mogaT >= 0){
    G.mogaT -= dt;
    if (G.mogaT < 0){
      spawnSquad(false);
      msg('Epsilon-11 в комплексе. Связь объединена в общий канал.', '#ff6a6a', 6);
    }
  }
  if (G.reinfT >= 0){
    G.reinfT -= dt;
    if (G.reinfT < 0){ G.reinfT = -2; spawnSquad(true); msg('Прибыло подкрепление Epsilon-11 (тяжёлое снаряжение).', '#ff6a6a', 6); }
  }
  G.tracers = G.tracers.filter(t => now - t.t < 0.09);
  G.msgs = G.msgs.filter(m => now - m.t < m.ttl);

  /* камера мира */
  const P = G.p;
  const lx = Math.cos(P.ang) * 36, ly = Math.sin(P.ang) * 36;
  G.cam.x += (P.x + lx - G.cam.x) * Math.min(1, dt * 5);
  G.cam.y += (P.y + ly - G.cam.y) * Math.min(1, dt * 5);
}

/* ─────────────────────────────────────────────────────────────
   ОТРИСОВКА
   ───────────────────────────────────────────────────────────── */
function currentVis(){
  if (G && ((G.alphaActive && !G.alphaDefused) || (G.deadHand && G.deadHand.active))) return Math.max(CFG.VIS * 0.9, G.p && G.p.flashlight ? CFG.VIS * 1.65 : CFG.VIS * 0.9);
  return G && G.powerOut ? (G.p && G.p.flashlight ? CFG.VIS * 1.05 : CFG.VIS * 0.42) : CFG.VIS;
}
function seen(x, y){
  const P = G.p, d = dist(P.x, P.y, x, y);
  if (d < 34) return true;
  return d < currentVis() && los(P.x, P.y, x, y);
}

function render(){
  const P = G.p;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#06080c'; ctx.fillRect(0, 0, cssW, cssH);

  /* полигон видимости (заодно «исследует» тайлы) */
  const poly = [];
  const N = 96;
  for (let i = 0; i < N; i++){ const a = i / N * TAU; const d = castRay(P.x, P.y, a, currentVis(), true); poly.push([P.x + Math.cos(a) * d, P.y + Math.sin(a) * d]); }
  explored[Math.floor(P.y / T) * MW + Math.floor(P.x / T)] = 1;

  ctx.save();
  ctx.translate(cssW / 2 - G.cam.x * S, cssH / 2 - G.cam.y * S);
  ctx.scale(S, S);

  drawTiles();
  drawCamCones();

  /* затемнение всего, кроме поля зрения */
  ctx.beginPath();
  ctx.rect(-200, -200, MW * T + 400, MH * T + 400);
  ctx.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < N; i++) ctx.lineTo(poly[i][0], poly[i][1]);
  ctx.closePath();
  ctx.fillStyle = 'rgba(2,4,8,.74)';
  ctx.fill('evenodd');

  drawWorldThings();
  AZ5_DECOR.drawKppScreens(ctx, G, { now, T, ROOM });
  ctx.restore();
  // Аварийное красное освещение (Альфа или Мёртвая Рука)
  if ((G.alphaActive && !G.alphaDefused) || (G.deadHand && G.deadHand.active)){
    const pulse = 0.12 + 0.10 * (0.5 + 0.5 * Math.sin(performance.now() * 0.006));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(200,18,18,' + pulse.toFixed(3) + ')';
    ctx.fillRect(0, 0, cssW, cssH);
  }
  // Едкий газ в ЗЛС (зелёная дымка, если игрок находится внутри стерилизованной зоны)
  if (G.steril && G.steril.gasOn && LCZ_ROOMS.has(G.p.room)){
    const gp = 0.18 + 0.08 * (0.5 + 0.5 * Math.sin(performance.now() * 0.005));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(60,200,70,' + gp.toFixed(3) + ')';
    ctx.fillRect(0, 0, cssW, cssH);
  }
  drawHUD();
}

function drawTiles(){
  const x0 = Math.max(0, Math.floor((G.cam.x - cssW / 2 / S) / T)), x1 = Math.min(MW - 1, Math.ceil((G.cam.x + cssW / 2 / S) / T));
  const y0 = Math.max(0, Math.floor((G.cam.y - cssH / 2 / S) / T)), y1 = Math.min(MH - 1, Math.ceil((G.cam.y + cssH / 2 / S) / T));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++){
    const i = ty * MW + tx;
    if (!explored[i]) continue;
    const X = tx * T, Y = ty * T;
    if (grid[i]){
      ctx.fillStyle = '#151a23'; ctx.fillRect(X, Y, T, T);
      ctx.fillStyle = '#252d3a'; ctx.fillRect(X, Y, T, 4); ctx.fillRect(X, Y, 4, T);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(X + 4, Y + 4, T - 4, T - 4);
      ctx.strokeStyle = 'rgba(130,155,185,.10)'; ctx.lineWidth = 1; ctx.strokeRect(X + 7, Y + 7, T - 14, T - 14);
      if (ty + 1 < MH && !grid[i + MW]){ ctx.fillStyle = '#344153'; ctx.fillRect(X, Y + T - 6, T, 6); }
      continue;
    }
    const id = roomAt[i];
    if (id === -2){
      const d = doorMap[i];
      ctx.fillStyle = d.open ? '#264a37' : d.req > 0 ? '#6e1d1d' : '#5a4220'; ctx.fillRect(X, Y, T, T);
      ctx.fillStyle = d.open ? '#5dce88' : d.req > 0 ? '#ff5555' : '#c49a52'; ctx.fillRect(X + 4, Y + 4, T - 8, T - 8);
      ctx.fillStyle = d.open ? '#264a37' : d.req > 0 ? '#6e1d1d' : '#5a4220'; ctx.fillRect(X + 7, Y + 7, T - 14, T - 14);
      if (!d.open){ ctx.fillStyle = '#f2e7d0'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText(d.req ? 'L' + d.req : 'E', X + T / 2, Y + T / 2 + 3); ctx.textAlign = 'left'; }
      if (d.rooms && d.rooms.includes(ROOM.ALPHA)){
        ctx.fillStyle = '#ff9a7a'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('АЛЬФА', X + T / 2, Y - 3);
        ctx.textAlign = 'left';
      }
      continue;
    }
    if (id === -3){
      // Пол под двухклеточными гермоворотами (сама конструкция ворот рисуется единым объектом в drawWorldThings)
      ctx.fillStyle = '#252c35'; ctx.fillRect(X, Y, T, T);
      ctx.strokeStyle = 'rgba(220,180,70,.22)'; ctx.lineWidth = 1; ctx.strokeRect(X + 2, Y + 2, T - 4, T - 4);
      continue;
    }
    ctx.fillStyle = ROOMS[id].c; ctx.fillRect(X, Y, T, T);
    // Пол: мелкая фактура, швы плитки и мягкая глубина вместо плоской заливки.
    ctx.fillStyle = 'rgba(0,0,0,.10)'; ctx.fillRect(X, Y + T - 2, T, 2); ctx.fillRect(X + T - 2, Y, 2, T);
    ctx.strokeStyle = 'rgba(190,210,230,.035)'; ctx.lineWidth = 1; ctx.strokeRect(X + 5, Y + 5, T - 10, T - 10);
    if ((tx + ty) & 1){ ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(X + 1, Y + 1, T - 2, T - 2); }
    if ((tx * 7 + ty * 11) % 13 === 0){ ctx.fillStyle = 'rgba(120,160,190,.045)'; ctx.fillRect(X + 8, Y + 9, 3, 3); ctx.fillRect(X + 25, Y + 27, 2, 2); }
  }
  /* интерком, пульт */
  if (explored[Math.floor(INTERCOM.y / T) * MW + Math.floor(INTERCOM.x / T)]){
    // Декорации поста интеркома: стол, радиопульт, мониторы, кресло и лампа.
    ctx.fillStyle = '#242b34'; ctx.fillRect(INTERCOM.x - 34, INTERCOM.y - 24, 68, 34);
    ctx.fillStyle = '#526170'; ctx.fillRect(INTERCOM.x - 28, INTERCOM.y - 18, 18, 12);
    ctx.fillStyle = '#7bdcff'; ctx.fillRect(INTERCOM.x - 25, INTERCOM.y - 15, 12, 6);
    ctx.fillStyle = '#45505d'; ctx.fillRect(INTERCOM.x - 5, INTERCOM.y - 19, 20, 15);
    ctx.fillStyle = '#ffb84d'; ctx.fillRect(INTERCOM.x + 2, INTERCOM.y - 15, 5, 5);
    ctx.fillStyle = '#3a4652'; ctx.fillRect(INTERCOM.x - 10, INTERCOM.y + 16, 20, 12);
    ctx.fillStyle = '#a8b7c8'; ctx.fillRect(INTERCOM.x - 3, INTERCOM.y + 20, 6, 4);
    ctx.fillStyle = '#ff5d52'; ctx.beginPath(); ctx.arc(INTERCOM.x + 27, INTERCOM.y - 27, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9fe6ff'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('ИНТЕРКОМ', INTERCOM.x, INTERCOM.y + 35); ctx.textAlign = 'left';
  }
  if (explored[Math.floor(ALPHA_PAD.y / T) * MW + Math.floor(ALPHA_PAD.x / T)]){
    ctx.strokeStyle = '#ff6a3a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ALPHA_PAD.x, ALPHA_PAD.y, ALPHA_PAD.r * 0.6, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,106,58,.25)'; ctx.fill();
  }
}

function camPolygon(c){
  const pts = [[c.x, c.y]];
  const n = 22;
  for (let i = 0; i <= n; i++){
    const fov = c.fov || Math.PI;
    const a = c.cur - fov / 2 + i / n * fov;
    const d = castRay(c.x, c.y, a, c.range, false);
    pts.push([c.x + Math.cos(a) * d, c.y + Math.sin(a) * d]);
  }
  return pts;
}
function drawCamCones(){
  G.cams.forEach(c => {
    if (c.dead) return;
    if (!explored[Math.floor(c.y / T) * MW + Math.floor(c.x / T)]) return;
    const pts = camPolygon(c);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = c.sees ? 'rgba(255,60,60,.26)' : 'rgba(255,200,80,.07)'; ctx.fill();
    ctx.fillStyle = c.sees ? '#ff4444' : '#b8c2d0';
    ctx.beginPath(); ctx.arc(c.x, c.y, 6, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = 2; ctx.stroke();
  });
}

/* Тактический top-down спрайт: силуэт, броня, шлем, конечности и оружие. */
function drawCharacter(x,y,angle,kind,hurt=false){
  if (kind === 'scientist' || kind === 'engineer'){
    const isSci = kind === 'scientist';
    const c = isSci
      ? { body: '#dce3ea', inner: '#5a6e82', head: '#d8b798', hat: '#46525e', limb: '#2b333d', edge: '#8aa0b5', accent: '#62c4f0' }
      : { body: '#303742', inner: '#e07218', head: '#d4b292', hat: '#e57b1c', limb: '#1f252d', edge: '#f5d07a', accent: '#ffcf70' };
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    // Тень и ботинки — единые пропорции с игроком/охраной/Epsilon-11
    ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.beginPath(); ctx.ellipse(-1, 3, 14, 10, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c.limb; ctx.strokeStyle = '#10151b'; ctx.lineWidth = 1.5;
    ctx.fillRect(-8, -8, 5, 12); ctx.strokeRect(-8, -8, 5, 12); ctx.fillRect(-8, 3, 5, 7); ctx.strokeRect(-8, 3, 5, 7);
    ctx.fillRect(4, -8, 5, 12); ctx.strokeRect(4, -8, 5, 12); ctx.fillRect(4, 3, 5, 7); ctx.strokeRect(4, 3, 5, 7);
    // Корпус: белый халат (учёный) или тёмная форма с оранжевым жилетом (инженер)
    ctx.fillStyle = hurt ? '#9b3939' : c.body; ctx.beginPath(); ctx.roundRect(-7, -10, 15, 20, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.inner; ctx.fillRect(-5, -8, 11, 15); ctx.strokeRect(-5, -8, 11, 15);
    if (isSci){
      // Полы белого халата поверх рубашки
      ctx.fillStyle = hurt ? '#9b3939' : '#e6ecf2';
      ctx.fillRect(-5, -8, 11, 5); ctx.fillRect(-5, 2, 11, 5);
      ctx.fillStyle = c.accent; ctx.globalAlpha = .55; ctx.fillRect(-2, -6, 2, 3); ctx.globalAlpha = 1; // бейдж
    } else {
      // Светоотражающие полосы на оранжевом жилете
      ctx.fillStyle = c.edge; ctx.globalAlpha = .8;
      ctx.fillRect(-3, -7, 2, 13); ctx.fillRect(2, -7, 2, 13);
      ctx.globalAlpha = 1;
    }
    // Руки вперёд в той же технике, что у охраны
    ctx.strokeStyle = c.body; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, -7); ctx.lineTo(9, -3); ctx.lineTo(12, 1); ctx.moveTo(2, 6); ctx.lineTo(8, 3); ctx.lineTo(12, 1); ctx.stroke();
    if (isSci){
      // Научный планшет в руках
      ctx.fillStyle = '#1b2430'; ctx.strokeStyle = '#10151b'; ctx.lineWidth = 1;
      ctx.fillRect(8, -5, 8, 11); ctx.strokeRect(8, -5, 8, 11);
      ctx.fillStyle = '#7ad4f5'; ctx.fillRect(9.5, -3.5, 5, 8);
    } else {
      // Разводной ключ в руках
      ctx.fillStyle = '#9aa6b2'; ctx.strokeStyle = '#10151b'; ctx.lineWidth = 1;
      ctx.fillRect(7, -1.5, 13, 3); ctx.strokeRect(7, -1.5, 13, 3);
      ctx.fillStyle = '#c4cfd9'; ctx.fillRect(18, -3.5, 4, 7); ctx.strokeRect(18, -3.5, 4, 7);
    }
    // Голова и головной убор в том же стиле, что у охраны/Epsilon-11
    ctx.fillStyle = c.head; ctx.strokeStyle = '#10151b'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(1, 0, 6.2, 0, TAU); ctx.fill(); ctx.stroke();
    if (isSci){
      // Волосы + аккуратные очки
      ctx.fillStyle = c.hat; ctx.beginPath(); ctx.arc(-0.5, 0, 5.8, Math.PI * 0.45, Math.PI * 1.55); ctx.fill();
      ctx.fillStyle = '#2d4e66'; ctx.fillRect(4.2, -3.8, 2.2, 3); ctx.fillRect(4.2, 0.8, 2.2, 3);
      ctx.fillStyle = '#9ad4f5'; ctx.globalAlpha = .7; ctx.fillRect(5, -3.2, 1.1, 1.8); ctx.fillRect(5, 1.4, 1.1, 1.8); ctx.globalAlpha = 1;
    } else {
      // Оранжевая защитная каска с козырьком и полосой
      ctx.fillStyle = c.hat; ctx.beginPath(); ctx.ellipse(2, 0, 6.2, 6.6, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.accent; ctx.fillRect(5, -2.5, 2.5, 5);
      ctx.fillStyle = '#fff'; ctx.globalAlpha = .3; ctx.fillRect(-3, -3.5, 4.5, 1.8); ctx.globalAlpha = 1;
    }
    ctx.restore();
    return;
  }
  const player=kind==='player', eps=kind==='eps';
  const colors=player?{body:'#6b7058',vest:'#343a30',helmet:'#555b46',limb:'#454b3b',edge:'#b8b99a',gun:'#171b20'}:
    eps?{body:'#26382d',vest:'#18251e',helmet:'#394c3a',limb:'#202b23',edge:'#8da58a',gun:'#101713'}:
       {body:'#385b83',vest:'#263c58',helmet:'#4d6c91',limb:'#263e5a',edge:'#a7c3df',gun:'#151c25'};
  ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
  // Ground shadow and boots
  ctx.fillStyle='rgba(0,0,0,.42)'; ctx.beginPath(); ctx.ellipse(-1,3,14,10,0,0,TAU); ctx.fill();
  ctx.fillStyle=colors.limb; ctx.strokeStyle='#10151b'; ctx.lineWidth=1.5;
  ctx.fillRect(-8,-8,5,12); ctx.strokeRect(-8,-8,5,12); ctx.fillRect(-8,3,5,7); ctx.strokeRect(-8,3,5,7);
  ctx.fillRect(4,-8,5,12); ctx.strokeRect(4,-8,5,12); ctx.fillRect(4,3,5,7); ctx.strokeRect(4,3,5,7);
  // Torso / plate carrier
  ctx.fillStyle=hurt?'#9b3939':colors.body; ctx.beginPath(); ctx.roundRect(-7,-10,15,20,4); ctx.fill(); ctx.stroke();
  ctx.fillStyle=colors.vest; ctx.fillRect(-5,-8,11,15); ctx.strokeRect(-5,-8,11,15);
  ctx.fillStyle=colors.edge; ctx.globalAlpha=.35; ctx.fillRect(-3,-6,2,11); ctx.fillRect(2,-6,2,11); ctx.globalAlpha=1;
  // Arms + weapon held forward
  ctx.strokeStyle=colors.body; ctx.lineWidth=5; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(2,-7); ctx.lineTo(9,-3); ctx.lineTo(12,2); ctx.moveTo(2,6); ctx.lineTo(8,3); ctx.lineTo(12,2); ctx.stroke();
  ctx.fillStyle=colors.gun; ctx.fillRect(7,-1,17,4); ctx.fillRect(11,2,4,5); ctx.fillStyle='#59616b'; ctx.fillRect(20,-1,4,2);
  // Helmet/head with visor and distinct shoulder patches
  ctx.fillStyle=colors.body; ctx.beginPath(); ctx.arc(1,0,6.2,0,TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle=colors.helmet; ctx.beginPath(); ctx.ellipse(2,0,6,6.5,0,0,TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle=eps?'#c58a43':player?'#c7b879':'#c6d6e5'; ctx.fillRect(5,-2,3,4);
  ctx.fillStyle=colors.edge; ctx.globalAlpha=.45; ctx.fillRect(-3,-4,4,1.5); ctx.globalAlpha=1;
  ctx.restore();
}
function drawGatesAndElevators(){
  gates.forEach(gt => {
    // 1) Лифт эвакуации внутри помещения Gate
    const el = gt.elevator;
    const elTileX = Math.floor(el.x / T), elTileY = Math.floor(el.y / T);
    if (explored[elTileY * MW + elTileX] || seen(el.x, el.y)){
      const s = el.r * 1.65;
      ctx.save();
      ctx.translate(el.x, el.y);
      // Видимая зона эвакуации вокруг лифта (игрок должен оставаться внутри)
      const zR = el.r + 26;
      const pulse = el.state === 'evacuating' ? 0.45 + 0.35 * Math.sin(now * 8) : 0.25;
      ctx.strokeStyle = el.state === 'evacuating' ? 'rgba(255,210,60,' + pulse.toFixed(2) + ')' : 'rgba(102,255,153,' + pulse.toFixed(2) + ')';
      ctx.lineWidth = el.state === 'evacuating' ? 3 : 2;
      ctx.beginPath(); ctx.arc(0, 0, zR, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#1b222a';
      ctx.fillRect(-s/2, -s/2, s, s);
      ctx.strokeStyle = el.state === 'evacuating' ? '#ffd23c' : el.state === 'done' ? '#66ff99' : '#66d19a';
      ctx.lineWidth = 3;
      ctx.strokeRect(-s/2, -s/2, s, s);
      // Створки кабины лифта
      const doorShift = el.state === 'evacuating' ? Math.sin(now * 6) * 1.5 : 0;
      ctx.fillStyle = '#2d3743';
      ctx.fillRect(-s/2 + 6, -s/2 + 6, s/2 - 8, s - 12);
      ctx.fillRect(2, -s/2 + 6, s/2 - 8, s - 12);
      ctx.strokeStyle = '#8da0b3';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(doorShift, -s/2 + 6); ctx.lineTo(doorShift, s/2 - 6); ctx.stroke();
      // Индикатор над лифтом
      const beacon = el.state === 'evacuating' ? (Math.sin(now * 10) > 0 ? '#ffd23c' : '#ff8a2a') : '#66ff99';
      ctx.fillStyle = beacon;
      ctx.beginPath(); ctx.arc(0, -s/2 - 7, 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#dfffe9';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ЛИФТ', 0, -2);
      ctx.font = 'bold 7px system-ui, sans-serif';
      ctx.fillStyle = '#a8c8b8';
      ctx.fillText('ПОВЕРХНОСТЬ', 0, 9);
      ctx.fillText(gt.name.toUpperCase(), 0, s/2 + 12);
      if (el.state === 'evacuating'){
        ctx.fillStyle = 'rgba(0,0,0,.75)';
        ctx.fillRect(-s/2, s/2 + 16, s, 8);
        ctx.fillStyle = '#ffd23c';
        ctx.fillRect(-s/2 + 1, s/2 + 17, (s - 2) * clamp(el.progress, 0, 1), 6);
      }
      ctx.restore();
    }

    // 2) Единые массивные двухклеточные гермоворота Gate
    const vis = gt.tiles.some(t => explored[t.y * MW + t.x]);
    if (!vis) return;
    const minX = Math.min(...gt.tiles.map(t => t.x)) * T;
    const minY = Math.min(...gt.tiles.map(t => t.y)) * T;
    const totalW = T;
    const totalH = T * gt.tiles.length; // ровно 2 клетки (80 px)
    const prog = clamp(gt.openProgress, 0, 1);
    const leafH = (totalH / 2) * (1 - prog * 0.92);

    ctx.save();
    // Порог / направляющие
    ctx.fillStyle = '#181e26';
    ctx.fillRect(minX, minY, totalW, totalH);
    // Предупреждающая разметка по краям проёма
    ctx.fillStyle = '#c89b2d';
    ctx.fillRect(minX + 1, minY, 4, totalH);
    ctx.fillRect(minX + totalW - 5, minY, 4, totalH);

    // Створки раздвигаются от центра вверх и вниз
    const statusCol = gt.state === 'open' ? '#4de088' : gt.state === 'opening' ? '#ffd23c' : '#e05050';
    if (prog < 1){
      // Верхняя створка
      ctx.fillStyle = '#39434f';
      ctx.fillRect(minX + 5, minY, totalW - 10, leafH);
      ctx.strokeStyle = '#6c7a89'; ctx.lineWidth = 2;
      ctx.strokeRect(minX + 6, minY + 1, totalW - 12, Math.max(2, leafH - 2));
      // Нижняя створка
      ctx.fillStyle = '#39434f';
      ctx.fillRect(minX + 5, minY + totalH - leafH, totalW - 10, leafH);
      ctx.strokeRect(minX + 6, minY + totalH - leafH + 1, totalW - 12, Math.max(2, leafH - 2));
      // Световая полоса блокировки
      ctx.fillStyle = statusCol;
      ctx.fillRect(minX + 14, minY + leafH - 4, totalW - 28, 3);
      ctx.fillRect(minX + 14, minY + totalH - leafH + 1, totalW - 28, 3);
    } else {
      // Полностью открытый 2-клеточный проход с зелёной индикацией
      ctx.fillStyle = 'rgba(77,224,136,.16)';
      ctx.fillRect(minX + 5, minY, totalW - 10, totalH);
      ctx.fillStyle = '#4de088';
      ctx.fillRect(minX + 6, minY + 2, totalW - 12, 4);
      ctx.fillRect(minX + 6, minY + totalH - 6, totalW - 12, 4);
    }

    // Подпись ворот (единый объект)
    ctx.fillStyle = statusCol;
    ctx.font = 'bold 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(gt.name, gt.cx, minY - 6);
    if (gt.state === 'closed'){
      ctx.fillStyle = '#f5e7c8';
      ctx.fillText('L' + gt.req, gt.cx, gt.cy + 3);
    } else if (gt.state === 'opening'){
      ctx.fillStyle = 'rgba(0,0,0,.78)';
      ctx.fillRect(minX - 6, minY + totalH + 4, totalW + 12, 7);
      ctx.fillStyle = '#ffd23c';
      ctx.fillRect(minX - 5, minY + totalH + 5, (totalW + 10) * prog, 5);
    }
    ctx.textAlign = 'left';
    ctx.restore();
  });
}

function drawWorldThings(){
  const P = G.p;
  drawGatesAndElevators();
  if (G.flowers && G.flowers.placed && G.flowers.placed.length){
    G.flowers.placed.forEach(fl => {
      if (!seen(fl.x, fl.y)) return;
      const pulse = 1 + Math.sin(now * 2.8 + fl.x) * 0.08;
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.scale(pulse, pulse);
      // 7 нежных лепестков
      ctx.fillStyle = fl.col;
      for (let k = 0; k < 7; k++){
        const a = (k / 7) * TAU;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 4.6, 2.8, a, 0, TAU);
        ctx.fill();
      }
      // Тёплая сердцевина
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    });
  }
  if (G.flowers && G.flowers.orbs && G.flowers.orbs.length){
    G.flowers.orbs.forEach(o => {
      if (o.trail && o.trail.length){
        for (let i = 0; i < o.trail.length; i++){
          const pt = o.trail[i];
          const a = (i + 1) / (o.trail.length + 1);
          ctx.save();
          ctx.globalAlpha = a * 0.55;
          ctx.fillStyle = o.col;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2 + a * 3.5, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.fillStyle = o.col;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    });
  }
  if(G.breakers) G.breakers.forEach(b=>{
  if(!seen(b.x,b.y)) return;
  ctx.fillStyle = b.on ? '#59634e' : '#262b31';
  ctx.fillRect(b.x-9, b.y-13, 18, 26);
  ctx.strokeStyle = b.required ? '#ff5a5a' : '#aab4bd';
  ctx.lineWidth = b.required ? 2 : 1;
  ctx.strokeRect(b.x-9, b.y-13, 18, 26);
  ctx.fillStyle = b.on ? '#8cff75' : '#e35b55';
  ctx.fillRect(b.x-3, b.y-5, 6, 10);
  ctx.fillStyle = b.required ? '#ff9a8a' : '#d5dbe2';
  ctx.font = '7px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('Q' + b.id, b.x, b.y + 20);
});
if (seen(POWER_PANEL.x, POWER_PANEL.y)){
  ctx.fillStyle = '#151a20';
  ctx.fillRect(POWER_PANEL.x - 62, POWER_PANEL.y - 20, 124, 42);
  ctx.strokeStyle = '#7e9aaf'; ctx.lineWidth = 1.5;
  ctx.strokeRect(POWER_PANEL.x - 62, POWER_PANEL.y - 20, 124, 42);
  ctx.fillStyle = '#ff9a8a';
  ctx.font = 'bold 9px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('ГЛАВНЫЙ ЩИТ:', POWER_PANEL.x, POWER_PANEL.y - 6);
  const reqIds = G.breakers.filter(b => b.required).map(b => 'Q' + b.id).join(' ') || '—';
  ctx.fillStyle = '#e7edf5';
  ctx.font = 'bold 12px system-ui';
  ctx.fillText(reqIds, POWER_PANEL.x, POWER_PANEL.y + 12);
  ctx.textAlign = 'left';
}
  furniture.forEach(f=>{ if(!seen(f.x,f.y))return; ctx.save(); ctx.translate(f.x,f.y); ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(-f.w/2+3,-f.h/2+5,f.w,f.h); ctx.fillStyle=f.searched?'#252a30':({desk:'#343c46',dining:'#4b4238',server:'#1c222b',locker:'#46515d',workbench:'#3d454b',cabinet:'#4b5057',shelf:'#4a4034',crate:'#6b5439',bed:'#4b535d'}[f.type]||'#343c46');ctx.fillRect(-f.w/2,-f.h/2,f.w,f.h);ctx.strokeStyle=f.type==='server'?'#5c7288':'#8794a2';ctx.lineWidth=1.5;ctx.strokeRect(-f.w/2,-f.h/2,f.w,f.h); if(AZ5_DECOR.drawCustomFurniture(ctx,f,G.powerOut,now)){}else if(f.type==='shelf'){ctx.strokeStyle='#a18b68';for(let yy=-f.h/2+8;yy<f.h/2;yy+=10){ctx.beginPath();ctx.moveTo(-f.w/2+2,yy);ctx.lineTo(f.w/2-2,yy);ctx.stroke();}}else if(f.type==='crate'){ctx.strokeStyle='#a98a5d';ctx.beginPath();ctx.moveTo(-f.w/2,-f.h/2);ctx.lineTo(f.w/2,f.h/2);ctx.moveTo(f.w/2,-f.h/2);ctx.lineTo(-f.w/2,f.h/2);ctx.stroke();}else if(f.type==='server'){ctx.fillStyle='#2a3340';for(let yy=-f.h/2+5;yy<f.h/2-4;yy+=9){ctx.fillRect(-f.w/2+3,yy,f.w-6,5);const ph=now*4.5+(f.x+f.y)*0.1+yy*0.7;const col=Math.sin(ph)>0.15?'#3dff8a':(Math.cos(ph*1.3)>0.55?'#ffd24a':'#ff4c3d');if(!G.powerOut){ctx.fillStyle=col;ctx.fillRect(-f.w/2+5,yy+1.5,3,2);ctx.fillStyle=Math.sin(ph*1.7)>0?'#5be8ff':'#22303c';ctx.fillRect(-f.w/2+10,yy+1.5,3,2);}ctx.fillStyle='#2a3340';}}else if(f.type==='dining'){ctx.fillStyle='#c9b89c';ctx.fillRect(-f.w/2+6,-f.h/2+4,12,8);ctx.fillStyle='#8c7a62';ctx.fillRect(f.w/2-18,f.h/2-12,12,8);}else{ctx.fillStyle='#9bb0c2';ctx.fillRect(-f.w/2+4,-f.h/2+4,f.w-8,3);} if(f.searchable){ctx.fillStyle=f.searched?'#7b858f':'#e0bd67';ctx.font='bold 8px system-ui';ctx.textAlign='center';ctx.fillText(f.searched?'ОБЫСКАНО':'E · ОБЫСК',0,f.h/2+10);}ctx.restore(); });
  GLASS_TILES.forEach(gt => {
    const gx = gt.x * T, gy = gt.y * T;
    const isExp = explored[gt.y * MW + gt.x];
    const visNow = seen(gx + T/2, gy + T/2);
    if (!isExp && !visNow) return;
    ctx.save();
    ctx.globalAlpha = visNow ? 1 : 0.45;
    ctx.fillStyle = 'rgba(92, 208, 255, 0.42)';
    ctx.fillRect(gx, gy + 11, T, 18);
    ctx.strokeStyle = '#a8eaff';
    ctx.lineWidth = 2;
    ctx.strokeRect(gx, gy + 11, T, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(gx + 6, gy + 15, T - 12, 3);
    ctx.restore();
  });
  AZ5_DECOR.drawWallLamps(ctx, wallLamps, {
    now,
    alarmActive: !!(G.alphaActive || (G.deadHand && G.deadHand.active)),
    explored, seen, MW, T
  });
  Object.keys(KPP_LINK_WALLS).forEach(gk => {
    const w = KPP_LINK_WALLS[gk];
    const wx = w.x * T, wy = w.y * T, cy = wy + T / 2;
    const isExp = explored[w.y * MW + w.x];
    const visL = seen(wx - 4, cy), visR = seen(wx + T + 4, cy);
    if (!isExp && !visL && !visR) return;
    const gd = doors.filter(od => od.linkGroup === gk);
    const isOpen = gd.some(od => od.open);
    const tLeft = (G.kppTimers && G.kppTimers[gk]) || 0;
    const blinking = isOpen && tLeft > 0 && tLeft <= CFG.KPP_BLINK_WIN;
    const blinkOn = blinking && (((tLeft / (CFG.KPP_BLINK_WIN / 3)) % 1) > 0.45);
    const sides = [wx + 3, wx + T - 3];
    sides.forEach((lx, si) => {
      if (!isExp && ((si === 0 && !visL) || (si === 1 && !visR))) return;
      ctx.save();
      if (blinkOn){
        ctx.fillStyle = 'rgba(255, 50, 40, 0.42)';
        ctx.beginPath(); ctx.arc(lx, cy, 11, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff382c';
        ctx.beginPath(); ctx.arc(lx, cy, 4.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffd6d0';
        ctx.beginPath(); ctx.arc(lx, cy, 1.8, 0, TAU); ctx.fill();
      } else if (isOpen && !blinking){
        ctx.fillStyle = 'rgba(67, 217, 134, 0.25)';
        ctx.beginPath(); ctx.arc(lx, cy, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = '#43d986';
        ctx.beginPath(); ctx.arc(lx, cy, 3.2, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#5a1e1e';
        ctx.beginPath(); ctx.arc(lx, cy, 3.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#993636'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(lx, cy, 3.2, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    });
  });
  if (seen(ALPHA_PAD.x, ALPHA_PAD.y)){ ctx.save(); ctx.translate(ALPHA_PAD.x,ALPHA_PAD.y); const pulse = 0.55 + 0.45 * Math.sin(now * 5); ctx.strokeStyle='rgba(255,90,66,' + pulse.toFixed(2) + ')'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,0,ALPHA_PAD.r,0,TAU); ctx.stroke(); ctx.fillStyle='#151a20'; ctx.fillRect(-22,-19,44,38); ctx.strokeStyle='#ff5a42'; ctx.lineWidth=3; ctx.strokeRect(-22,-19,44,38); ctx.fillStyle='#b8e4ef'; ctx.fillRect(-13,-11,26,13); ctx.fillStyle='#ff5a42'; ctx.beginPath(); ctx.arc(0,10,4.5,0,TAU); ctx.fill(); ctx.fillStyle='#ffd2c2'; ctx.font='bold 9px system-ui'; ctx.textAlign='center'; ctx.fillText('АЛЬФА',0,-26); ctx.restore(); }
  G.items.forEach(it => {
    if (it.taken || !seen(it.x, it.y)) return;
    if (it.kind === 'med'){ ctx.fillStyle = '#eaf2ee'; ctx.fillRect(it.x - 8, it.y - 8, 16, 16); ctx.fillStyle = '#d33'; ctx.fillRect(it.x - 2, it.y - 6, 4, 12); ctx.fillRect(it.x - 6, it.y - 2, 12, 4); }
    else if (it.kind === 'adrenaline'){ ctx.save(); ctx.translate(it.x, it.y); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-5, -10, 10, 20); ctx.fillStyle = '#14303c'; ctx.strokeStyle = '#5be8ff'; ctx.lineWidth = 1.5; ctx.fillRect(-4, -9, 8, 18); ctx.strokeRect(-4, -9, 8, 18); ctx.fillStyle = '#5be8ff'; ctx.fillRect(-2, -6, 4, 10); ctx.fillStyle = '#e8fbff'; ctx.fillRect(-1, -13, 2, 4); ctx.fillStyle = '#9cf2ff'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'center'; ctx.fillText('АДР', 0, -15); ctx.restore(); }
    else if (it.kind === 'ammo'){ ctx.fillStyle = '#c9a23a'; ctx.fillRect(it.x - 7, it.y - 5, 14, 10); ctx.fillStyle = '#6b5214'; ctx.fillRect(it.x - 7, it.y - 1, 14, 2); }
    else if (it.kind === 'mp5'){ ctx.save(); ctx.translate(it.x, it.y); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-13, -5, 26, 12); ctx.fillStyle = '#222830'; ctx.strokeStyle = '#8fa3b8'; ctx.lineWidth = 1.2; ctx.fillRect(-12, -4, 24, 6); ctx.strokeRect(-12, -4, 24, 6); ctx.fillRect(-2, 2, 4, 6); ctx.fillStyle = '#ffe08a'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'center'; ctx.fillText('MP-5', 0, -7); ctx.restore(); }
    else if (it.kind === 'armor'){ ctx.save(); ctx.translate(it.x, it.y); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-9, -9, 18, 19); ctx.fillStyle = '#2d4b66'; ctx.strokeStyle = '#7ad4f5'; ctx.lineWidth = 1.6; ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16); ctx.fillStyle = '#bfeaff'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'center'; ctx.fillText('БРОНЯ', 0, -11); ctx.restore(); }
    else if (it.kind === 'coin'){ const gl=0.7+0.3*Math.sin(now*5+it.x); ctx.save(); ctx.translate(it.x, it.y); ctx.fillStyle = 'rgba(255,215,70,'+(0.28*gl).toFixed(2)+')'; ctx.beginPath(); ctx.arc(0,0,12,0,TAU); ctx.fill(); ctx.fillStyle = '#f5c230'; ctx.strokeStyle = '#fff0a8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0,0,6.5,0,TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffe994'; ctx.beginPath(); ctx.arc(-2,-2,2,0,TAU); ctx.fill(); ctx.fillStyle = '#ffe27a'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'center'; ctx.fillText('МОНЕТА', 0, -10); ctx.restore(); }
    else if (it.kind === 'folder'){ const gl=0.65+0.35*Math.sin(now*3.5+it.y); ctx.save(); ctx.translate(it.x, it.y); ctx.fillStyle='rgba(255,214,106,'+(0.18*gl).toFixed(2)+')'; ctx.beginPath(); ctx.arc(0,0,13,0,TAU); ctx.fill(); ctx.fillStyle='rgba(0,0,0,.45)'; ctx.fillRect(-10,-7,22,16); ctx.fillStyle='#c99a44'; ctx.strokeStyle='#ffe28a'; ctx.lineWidth=1.2; ctx.fillRect(-11,-6,20,14); ctx.strokeRect(-11,-6,20,14); ctx.fillStyle='#e5bc66'; ctx.fillRect(-11,-9,9,4); ctx.fillStyle='#f4f0e4'; ctx.fillRect(-8,-4,14,10); ctx.fillStyle='#c43c3c'; ctx.fillRect(-11,-2,3,6); ctx.fillStyle='#ffe28a'; ctx.font='bold 7px system-ui'; ctx.textAlign='center'; ctx.fillText('ПАПКА', 0, -11); ctx.restore(); }
    else if (it.kind === 'flashlight'){ ctx.save(); ctx.translate(it.x, it.y); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-10,-5,20,10); ctx.fillStyle = '#39424f'; ctx.strokeStyle = '#c8d4e3'; ctx.lineWidth = 1.2; ctx.fillRect(-9,-4,14,8); ctx.strokeRect(-9,-4,14,8); ctx.fillStyle = '#ffe87a'; ctx.fillRect(5,-5,4,10); ctx.fillStyle = '#ffe88a'; ctx.font = 'bold 7px system-ui'; ctx.textAlign = 'center'; ctx.fillText('ФОНАРЬ', 0, -8); ctx.restore(); }
    else if (it.kind.startsWith('card')){ const lv=Number(it.kind.slice(4)), col=['','#43b8ff','#e0b84c','#c17aff'][lv]; ctx.save(); ctx.translate(it.x,it.y); ctx.rotate(-0.18); ctx.fillStyle='rgba(0,0,0,.45)'; ctx.fillRect(-11,-7,24,16); ctx.fillStyle=col; ctx.fillRect(-12,-8,24,16); ctx.fillStyle='#10151d'; ctx.fillRect(-8,-4,16,8); ctx.fillStyle=col; ctx.font='900 9px system-ui'; ctx.textAlign='center'; ctx.fillText('L'+lv,0,3); ctx.fillStyle='#fff'; ctx.fillRect(7,-6,2,2); ctx.restore(); }
    else { ctx.fillStyle = '#3ad07a'; ctx.fillRect(it.x - 9, it.y - 6, 18, 12); ctx.fillStyle = '#0c3'; ctx.fillRect(it.x - 6, it.y - 3, 7, 3); }
  });
  G.bodies.forEach(b => {
    if (!seen(b.x, b.y)) return;
    ctx.fillStyle = b.kind === 'eps' ? '#1b2a1c' : b.kind === 'scientist' ? '#cfd8e3' : b.kind === 'engineer' ? '#3a3026' : '#2a3a5c';
    ctx.beginPath(); ctx.ellipse(b.x, b.y, 12, 8, 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(160,20,20,.7)'; ctx.beginPath(); ctx.arc(b.x + 3, b.y + 2, 5, 0, TAU); ctx.fill();
  });
  allNpc().forEach(e => {
    if (e.dead || !seen(e.x, e.y)) return;
    drawCharacter(e.x,e.y,e.ang,e.kind,e.hurt>0);
    if (e.special) AZ5_DIALOGUES.drawSpecialDetails(ctx, e, dist(P.x, P.y, e.x, e.y));
    if (e.hp < e.maxHp){ ctx.fillStyle = '#300'; ctx.fillRect(e.x - 12, e.y - 20, 24, 3); ctx.fillStyle = '#e44'; ctx.fillRect(e.x - 12, e.y - 20, 24 * e.hp / e.maxHp, 3); }
    const mark = (e.state === 'combat' || e.state === 'melee') ? '!' : e.state === 'challenge' ? '!' : (e.state === 'investigate' || e.state === 'search') ? '?' : e.state === 'intercom' ? '☎' : '';
    if (mark){ ctx.fillStyle = (e.state === 'combat' || e.state === 'melee') ? '#ff5050' : '#ffd23c'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillText(mark, e.x, e.y - 26); }
  });
  G.tracers.forEach(t => { ctx.strokeStyle = t.c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke(); });
  if (!P.dead){
    drawCharacter(P.x,P.y,P.ang,'player',P.hurt>0);
  }
}

/* HUD и кнопки */
let az5SysPauseBound = false;
let az5UsingSysPause = false;
function closeAz5SysPause(){
  az5UsingSysPause = false;
  const ps = typeof document !== 'undefined' ? document.getElementById('pauseScreen') : null;
  if (ps) ps.classList.add('hidden');
}
function bindAz5SysPause(){
  if (az5SysPauseBound || typeof document === 'undefined') return;
  const resBtn = document.getElementById('pauseResume');
  const exitBtn = document.getElementById('pauseExit');
  if (resBtn){
    resBtn.addEventListener('click', (ev) => {
      if (!az5UsingSysPause) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      closeAz5SysPause();
      if (G && !G.end) G.paused = false;
    }, true);
  }
  if (exitBtn){
    exitBtn.addEventListener('click', (ev) => {
      if (!az5UsingSysPause) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      closeAz5SysPause();
      finish();
    }, true);
  }
  az5SysPauseBound = true;
}
function toggleAz5Pause(){
  if (!G || G.end) return;
  const ps = typeof document !== 'undefined' ? document.getElementById('pauseScreen') : null;
  if (!G.paused){
    G.paused = true;
    if (ps){
      bindAz5SysPause();
      az5UsingSysPause = true;
      ps.classList.remove('hidden');
    }
  } else {
    G.paused = false;
    if (ps && az5UsingSysPause) closeAz5SysPause();
  }
}
function btnPos(){
  const cc = (typeof window !== 'undefined' && window.ControlsCfg && typeof window.ControlsCfg.get === 'function') ? window.ControlsCfg.get() : null;
  const sc = (cc && cc.enabled) ? Math.min(1.35, Math.max(0.8, cc.scale || 1)) : 1;
  const mir = !!(cc && cc.enabled && cc.mirror);
  const bottom = Math.max(250, cssH - 54);
  const fx = mir ? Math.round(58 * sc) : cssW - Math.round(58 * sc);
  const rx = mir ? Math.round(142 * sc) : cssW - Math.round(142 * sc);
  return {
    fire: { x: fx, y: bottom - Math.round(52 * sc), r: Math.round(38 * sc) },
    reload: { x: rx, y: bottom - Math.round(52 * sc), r: Math.round(30 * sc) },
    use: { x: fx, y: bottom - Math.round(132 * sc), r: Math.round(31 * sc) },
    exit: { x: 30, y: 30, r: 20 },
    pause: { x: cssW - 102, y: 30, r: 20 },
    history: { x: cssW - 56, y: 30, r: 22 }
  };
}

function drawHUD(){
  const P = G.p, B = btnPos();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'left'; ctx.font = '600 13px system-ui, sans-serif';

  if (P.hurt > 0){ ctx.fillStyle = 'rgba(200,0,0,' + (P.hurt * 0.9) + ')'; ctx.fillRect(0, 0, cssW, cssH); }

  /* верхняя панель */
  const lvl = awareness();
  const names = ['Не обнаружен', 'Контакт', 'Тревога', 'МОГ в комплексе', 'Критическая угроза'];
  const cols = ['#7fe39a', '#ffd23c', '#ff9a3a', '#ff5a5a', '#ff2a6a'];
  ctx.fillStyle = 'rgba(8,10,14,.72)'; ctx.fillRect(58, 8, cssW - 66, 46);
  const rightEdge = B.pause.x - B.pause.r - 8;
  const topRightTxt = G.mogaT > 0 ? 'Epsilon-11: ' + Math.ceil(G.mogaT) + ' с' : '';
  const botRightTxt = P.spawnGrace > 0 ? 'Адаптация: ' + Math.ceil(P.spawnGrace) + ' с'
    : (G.cas.ev > 0.3 ? 'C.A.S.S.I.E.: ' + Math.min(99, Math.round(G.cas.ev / CFG.CASSIE_LIMIT * 100)) + '%' : '');
  const topLeftMaxW = Math.max(80, rightEdge - 68 - (topRightTxt ? ctx.measureText(topRightTxt).width + 10 : 0));
  const botLeftMaxW = Math.max(80, rightEdge - 68 - (botRightTxt ? ctx.measureText(botRightTxt).width + 10 : 0));
  ctx.fillStyle = cols[lvl]; ctx.fillText('Угроза ' + lvl + ': ' + names[lvl], 68, 26, topLeftMaxW);
  ctx.fillStyle = '#9aa6b6'; ctx.fillText(P.room >= 0 ? ROOMS[P.room].n : '', 68, 44, botLeftMaxW);
  ctx.textAlign = 'right';
  if (topRightTxt){ ctx.fillStyle = '#ff6a6a'; ctx.fillText(topRightTxt, rightEdge, 26); }
  if (botRightTxt){ ctx.fillStyle = '#c9d2de'; ctx.fillText(botRightTxt, rightEdge, 44); }
  ctx.textAlign = 'left';

  /* Схематичная мини-карта (без NPC и лута; только открытые комнаты и главные точки) */
  {
    const mmW = Math.min(132, Math.max(96, Math.round(cssW * 0.28)));
    const mmH = Math.round(mmW * (MH / MW));
    const mmX = 12, mmY = cssH - (P.armor > 0 ? 74 : 60) - mmH - 6;
    const sx = mmW / MW, sy = mmH / MH;
    ctx.fillStyle = 'rgba(8,10,14,.78)';
    ctx.fillRect(mmX, mmY, mmW, mmH);
    ctx.strokeStyle = 'rgba(130,155,185,.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(mmX, mmY, mmW, mmH);
    for (let ty = 0; ty < MH; ty++){
      for (let tx = 0; tx < MW; tx++){
        const i = ty * MW + tx;
        if (!explored[i] || grid[i]) continue;
        ctx.fillStyle = roomAt[i] === -3 ? '#59c78a' : roomAt[i] === -2 ? '#8ea0b2' : '#3a4a5e';
        ctx.fillRect(mmX + tx * sx, mmY + ty * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }
    // Маркеры главных помещений (показываются когда комната хотя бы частично исследована)
    const roomExplored = (rid) => {
      const r = ROOMS[rid]; if (!r) return false;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++){ if (explored[y * MW + x]) return true; }
      return false;
    };
    const drawMark = (rid, lbl, col) => {
      if (!roomExplored(rid)) return;
      const r = ROOMS[rid];
      ctx.fillStyle = col;
      ctx.font = 'bold 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, mmX + (r.x + r.w / 2) * sx, mmY + (r.y + r.h / 2) * sy + 3);
    };
    drawMark(ROOM.ALPHA, 'A', '#ff6a5a');
    drawMark(ROOM.POWER, '⚡', '#ffd24d');
    drawMark(ROOM.GATE_A, 'Gate A', '#66ff99');
    drawMark(ROOM.GATE_B, 'Gate B', '#66ff99');
    // Позиция игрока
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mmX + (P.x / T) * sx, mmY + (P.y / T) * sy, 2.2, 0, TAU);
    ctx.fill();
    ctx.textAlign = 'left';
  }

  /* HP, броня и патроны */
  const bw = Math.min(180, cssW * 0.45);
  const hasArm = P.armor > 0;
  const hpBoxH = hasArm ? 58 : 44;
  const hpBoxY = cssH - hpBoxH - 12;
  ctx.fillStyle = 'rgba(8,10,14,.72)'; ctx.fillRect(12, hpBoxY, bw + 12, hpBoxH);
  let barY = hpBoxY + 8;
  if (hasArm){
    ctx.fillStyle = '#183044'; ctx.fillRect(18, barY, bw, 8);
    ctx.fillStyle = '#4fc3f7'; ctx.fillRect(18, barY, bw * clamp(P.armor / CFG.ARMOR_MAX, 0, 1), 8);
    barY += 12;
  }
  ctx.fillStyle = '#3a1414'; ctx.fillRect(18, barY, bw, 10);
  ctx.fillStyle = P.hp > 35 ? '#4bd06a' : '#e04a4a'; ctx.fillRect(18, barY, bw * Math.max(0, P.hp) / CFG.PLAYER_HP, 10);
  const wName = P.activeWeapon === 'mp5' ? 'MP-5' : 'ПМ';
  ctx.fillStyle = '#fff'; ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(P.reload > 0 ? 'Перезарядка…' : wName + ': ' + P.mag + ' / ' + P.reserve, 18, cssH - 20);
  if (P.weapons && P.weapons.length > 1){
    const wb = { x: 12 + bw + 18, y: cssH - 42, w: 62, h: 30 };
    ctx.fillStyle = 'rgba(28,38,52,.85)'; ctx.fillRect(wb.x, wb.y, wb.w, wb.h);
    ctx.strokeStyle = '#7ea2c4'; ctx.lineWidth = 1.5; ctx.strokeRect(wb.x, wb.y, wb.w, wb.h);
    ctx.fillStyle = '#ffe08a'; ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(wName + ' ⇄', wb.x + wb.w / 2, wb.y + 19);
    ctx.textAlign = 'left';
  }
  {
    const ib = getItemBtns();
    const mc = P.medkits || 0;
    ctx.save();
    ctx.globalAlpha = mc > 0 ? 1 : 0.45;
    ctx.fillStyle = mc > 0 ? 'rgba(22,48,32,.90)' : 'rgba(20,26,34,.75)';
    ctx.fillRect(ib.med.x, ib.med.y, ib.med.w, ib.med.h);
    ctx.strokeStyle = mc > 0 ? '#7dffa0' : '#6c7c8c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ib.med.x, ib.med.y, ib.med.w, ib.med.h);
    ctx.fillStyle = mc > 0 ? '#7dffa0' : '#9aa8b8';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('+', ib.med.x + 14, ib.med.y + 20);
    ctx.fillStyle = '#fff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(String(mc), ib.med.x + 31, ib.med.y + 19);
    ctx.restore();

    const ac = P.adrenaline || 0;
    if (ac > 0 || P.adrUseT > 0 || P.adrActiveT > 0){
      const using = P.adrUseT > 0;
      const active = P.adrActiveT > 0;
      ctx.save();
      ctx.fillStyle = active ? 'rgba(18,62,78,.94)' : using ? 'rgba(56,48,18,.94)' : 'rgba(18,40,52,.90)';
      ctx.fillRect(ib.adr.x, ib.adr.y, ib.adr.w, ib.adr.h);
      ctx.strokeStyle = active ? '#5be8ff' : using ? '#ffd24d' : '#4cc6e0';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ib.adr.x, ib.adr.y, ib.adr.w, ib.adr.h);
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#5be8ff' : using ? '#ffd24d' : '#a8f0ff';
      ctx.font = '700 11px system-ui, sans-serif';
      const lbl = using ? '…' + P.adrUseT.toFixed(1) : active ? '⚡' + Math.ceil(P.adrActiveT) : '⚡ ' + ac;
      ctx.fillText(lbl, ib.adr.x + ib.adr.w / 2, ib.adr.y + 19);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  /* Постоянная панель игрока: цель, карта доступа, питание, активная эвакуация */
  const panelX = 58, panelW = Math.min(cssW - 66, 380);
  const panelTop = 58;
  const heldLv = heldCardLevel(P);
  const cardColors = ['#9aa6b6', '#43b8ff', '#e0b84c', '#c17aff'];
  const evacActive = !!(G.evac && G.evac.active);
  const rowH = 19;
  const panelRows = 2 + (G.powerOut ? 1 : 0) + (evacActive ? 1 : 0);
  const panelH = 8 + panelRows * rowH;

  ctx.fillStyle = 'rgba(8,10,14,.80)';
  ctx.fillRect(panelX, panelTop, panelW, panelH);
  ctx.strokeStyle = 'rgba(130,155,185,.25)'; ctx.lineWidth = 1;
  ctx.strokeRect(panelX, panelTop, panelW, panelH);

  let ry = panelTop + 17;
  // Строка 1: цель
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = '#d7c07a';
  const objTxt = heldLv >= 3
    ? 'Цель: Gate A/B (лифт) или «Альфа»'
    : !P.key
      ? 'Цель: найти ключ-карту (Level 3 — для Gate A/B)'
      : 'Цель: «Альфа» или карта Level 3 для Gate A/B';
  ctx.fillText(objTxt, panelX + 8, ry, panelW - 16);
  ry += rowH;

  // Строка 2: карта доступа (постоянная защищённая строка)
  ctx.fillStyle = cardColors[heldLv] || '#c9d2de';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('Карта доступа: ' + (heldLv ? 'Level ' + heldLv : 'нет'), panelX + 8, ry, panelW - 16);
  ry += rowH;

  // Строка 3 (опционально): питание отключено — отдельной строкой, не перекрывает карту
  if (G.powerOut){
    ctx.fillStyle = '#ff7777';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('ПИТАНИЕ ОТКЛЮЧЕНО · КАМЕРЫ / C.A.S.S.I.E. ВЫКЛ', panelX + 8, ry, panelW - 16);
    ry += rowH;
  }

  // Строка 4 (опционально): статус активной эвакуации через лифт
  if (evacActive){
    const left = Math.max(0, G.evac.duration - G.evac.elapsed).toFixed(1);
    ctx.fillStyle = '#8dffb0';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('ЭВАКУАЦИЯ (' + G.evac.gateName + '): ' + left + ' с', panelX + 8, ry, panelW - 16);
    ry += rowH;
  }

  // Контекстная подсказка у двери / гермоворот / лифта — под панелью
  let hudBottomY = panelTop + panelH;
  const closeGate = gates.map(gt => {
    const dd = Math.min(...gt.tiles.map(t => dist(P.x, P.y, (t.x + 0.5) * T, (t.y + 0.5) * T)), dist(P.x, P.y, gt.cx, gt.cy));
    return { gt, dd };
  }).filter(v => v.dd < 64).sort((a, b) => a.dd - b.dd)[0];
  const closeEl = gates.map(gt => ({ gt, dd: dist(P.x, P.y, gt.elevator.x, gt.elevator.y) }))
    .filter(v => v.dd < v.gt.elevator.r + 28).sort((a, b) => a.dd - b.dd)[0];
  const closeDoor = doors.map(d => ({d, dd:dist(P.x,P.y,d.x*T+T/2,d.y*T+T/2)})).filter(v=>v.dd<58).sort((a,b)=>a.dd-b.dd)[0];

  const hintText = closeGate
    ? (closeGate.gt.state === 'open'
        ? closeGate.gt.name + ': ворота открыты'
        : closeGate.gt.state === 'opening'
          ? closeGate.gt.name + ': открытие... ' + Math.max(0, (1 - closeGate.gt.openProgress) * closeGate.gt.openTime).toFixed(1) + ' с'
          : 'E: открыть ' + closeGate.gt.name + ' · Level ' + closeGate.gt.req)
    : closeEl
      ? (G.evac && G.evac.active
          ? 'Эвакуация выполняется...'
          : 'E: вызвать лифт ' + closeEl.gt.name + ' (эвакуация)')
      : closeDoor
        ? 'E: ' + (closeDoor.d.open ? 'закрыть дверь' : 'открыть дверь · ' + closeDoor.d.label)
        : '';

  if (hintText){
    const hintY = hudBottomY + 4;
    ctx.fillStyle = 'rgba(8,10,14,.76)';
    ctx.fillRect(panelX, hintY, panelW, 20);
    ctx.fillStyle = closeGate && closeGate.gt.state === 'closed' && heldLv < closeGate.gt.req ? '#ffcf78' : '#8dffb0';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(hintText, panelX + 8, hintY + 14, panelW - 16);
    hudBottomY = hintY + 20;
  }

  /* Отдельная область журнала уведомлений Альфа/системы — строго ниже постоянной панели */
  const msgFont = '600 12px system-ui, sans-serif';
  const msgLineH = 16;
  const maxMsgBoxW = Math.min(cssW - 24, 420);
  const maxMsgTextW = maxMsgBoxW - 20;
  const maxMsgBottom = cssH - 125;
  let msgY = hudBottomY + 8;

  const wrapMsg = (txt) => {
    const words = txt.split(' ');
    const lines = [];
    let line = '';
    for (let i = 0; i < words.length; i++){
      const w = words[i];
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxMsgTextW && line){
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  ctx.textAlign = 'left';
  ctx.font = msgFont;
  // Показываем свежие уведомления последовательно сверху вниз в своей зоне
  const recentMsgs = G.msgs.slice(-4);
  for (let i = 0; i < recentMsgs.length; i++){
    const m = recentMsgs[i];
    const lines = wrapMsg(m.txt);
    const boxH = lines.length * msgLineH + 10;
    if (msgY + boxH > maxMsgBottom) break;
    const maxLineW = Math.max(...lines.map(l => ctx.measureText(l).width), 40);
    const boxW = Math.min(maxMsgBoxW, maxLineW + 20);
    const a = clamp(Math.min(1, (m.ttl - (now - m.t)) / 0.8), 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,10,14,.78)';
    ctx.fillRect(12, msgY, boxW, boxH);
    ctx.fillStyle = m.col;
    ctx.fillRect(12, msgY, 3, boxH);
    lines.forEach((ln, li) => {
      ctx.fillText(ln, 21, msgY + 15 + li * msgLineH, maxMsgTextW);
    });
    msgY += boxH + 5;
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';

  /* прогресс пульта Альфа / лифта эвакуации */
  if (P.alphaT > 0){
    ctx.fillStyle = 'rgba(8,10,14,.8)'; ctx.fillRect(cssW / 2 - 90, cssH / 2 + 60, 180, 16);
    ctx.fillStyle = '#ff7a3a'; ctx.fillRect(cssW / 2 - 88, cssH / 2 + 62, 176 * P.alphaT / CFG.ALPHA_HOLD, 12);
  } else if (dist(P.x, P.y, ALPHA_PAD.x, ALPHA_PAD.y) < ALPHA_PAD.r + 30){
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd9a0'; ctx.fillText(G.deadHand && G.deadHand.active ? 'МЁРТВАЯ РУКА: отмена невозможна!' : G.alphaDefused ? 'Боеголовка «Альфа» обезврежена' : G.alphaActive ? 'Удерживайте ДЕЙСТВИЕ: терминал «Альфа»' : 'Удерживайте ДЕЙСТВИЕ: открыть терминал «Альфа»', cssW / 2, cssH / 2 + 74); ctx.textAlign = 'left';
  } else if (evacActive){
    const ep = clamp(G.evac.elapsed / G.evac.duration, 0, 1);
    ctx.fillStyle = 'rgba(8,10,14,.85)'; ctx.fillRect(cssW / 2 - 100, cssH / 2 + 60, 200, 18);
    ctx.fillStyle = '#4de088'; ctx.fillRect(cssW / 2 - 98, cssH / 2 + 62, 196 * ep, 14);
    ctx.textAlign = 'center'; ctx.fillStyle = '#dfffe9'; ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('Лифт ' + G.evac.gateName + ': ' + Math.max(0, G.evac.duration - G.evac.elapsed).toFixed(1) + ' с', cssW / 2, cssH / 2 + 54);
    ctx.textAlign = 'left';
  }

  /* кнопки */
  const drawBtn = (b, label, on) => {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fillStyle = on ? 'rgba(255,180,80,.5)' : 'rgba(20,26,36,.7)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(label, b.x, b.y + 4); ctx.textAlign = 'left';
  };
  drawBtn(B.pause, G.paused ? '▶' : '⏸', G.paused);
  drawBtn(B.history, '📁', G.historyOpen);
  drawBtn(B.fire, 'ОГОНЬ', inp.fire); drawBtn(B.reload, 'ПЕРЕЗАР.', P.reload > 0); drawBtn(B.use, 'ДЕЙСТВИЕ', inp.use);

  // Независимые таймеры аварийных процедур в правом верхнем углу (не перекрывают друг друга)
  let widgetY = 60;
  const drawRightTimer = (title, tSec, borderCol, titleCol, urgent, statusText) => {
    const bw2 = 136, bh2 = 40, bx2 = cssW - bw2 - 10;
    const blink = urgent && Math.floor(performance.now() / 250) % 2 === 0;
    ctx.fillStyle = blink ? 'rgba(90,10,10,.92)' : 'rgba(16,12,14,.88)';
    ctx.fillRect(bx2, widgetY, bw2, bh2);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx2, widgetY, bw2, bh2);
    ctx.textAlign = 'center';
    ctx.fillStyle = titleCol;
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.fillText(title, bx2 + bw2 / 2, widgetY + 13);
    ctx.fillStyle = urgent ? '#ff4a4a' : '#ffd24d';
    ctx.font = '900 16px "Courier New", monospace';
    if (statusText){
      ctx.fillText(statusText, bx2 + bw2 / 2, widgetY + 32);
    } else {
      const mm = String(Math.floor(tSec / 60)).padStart(2, '0');
      const ss = String(Math.floor(tSec % 60)).padStart(2, '0');
      const cs = String(Math.floor((tSec % 1) * 100)).padStart(2, '0');
      ctx.fillText(mm + ':' + ss + ':' + cs, bx2 + bw2 / 2, widgetY + 32);
    }
    ctx.textAlign = 'left';
    widgetY += bh2 + 5;
  };
  if (G.deadHand && G.deadHand.active){
    if (G.deadHand.phase === 'intro'){
      drawRightTimer('МЁРТВАЯ РУКА', 0, '#ff3a3a', '#ff9a8a', true, 'ЗАПУСК…');
    } else {
      const dhSec = Math.max(0, G.deadHand.timeLeft);
      drawRightTimer('МЁРТВАЯ РУКА', dhSec, '#ff3a3a', '#ff9a8a', dhSec <= 30, null);
    }
  }
  if (G.alphaActive && !G.alphaDefused && !alphaTerminalActive){
    if (G.alphaRandom && G.alphaRandom.active && G.alphaRandom.phase === 'intro'){
      drawRightTimer('АВАРИЙНАЯ «АЛЬФА»', 0, '#ff3a3a', '#ff9a8a', true, 'ЗАПУСК…');
    } else {
      const aSec = Math.max(0, (G.alphaRandom && G.alphaRandom.active ? G.alphaRandom.timeLeft : getAlphaTimeLeft()) || 0);
      drawRightTimer('БОЕГОЛОВКА «АЛЬФА»', aSec, aSec <= 30 ? '#ff3a3a' : '#ff8a3a', '#ffb89a', aSec <= 30, null);
      if (aSec > 0 && aSec <= 10){
        const blink = Math.floor(now * 4) % 2 === 0;
        const secI = Math.floor(aSec);
        const cs = Math.min(99, Math.floor((aSec - secI) * 100 + 1e-6));
        const txt = '00:' + String(secI).padStart(2, '0') + ':' + String(cs).padStart(2, '0');
        ctx.save();
        const bw = Math.min(cssW - 24, 300), bh = 86;
        const bx = (cssW - bw) / 2, by = 78;
        ctx.fillStyle = 'rgba(0,0,0,0.82)';
        ctx.fillRect(bx, by, bw, bh);
        const grad = ctx.createLinearGradient(0, by + bh - 26, 0, by + bh);
        grad.addColorStop(0, 'rgba(255,20,20,0)');
        grad.addColorStop(1, blink ? 'rgba(255,20,20,0.42)' : 'rgba(180,10,10,0.18)');
        ctx.fillStyle = grad;
        ctx.fillRect(bx, by + bh - 26, bw, 26);
        ctx.strokeStyle = blink ? '#ff2a2a' : 'rgba(255,42,42,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ff1f1f';
        ctx.font = '900 34px "Courier New", monospace';
        ctx.fillText(txt, cssW / 2, by + 30);
        if (blink){
          ctx.font = '800 11px system-ui, sans-serif';
          ctx.fillStyle = '#ff4040';
          ctx.fillText('ОТМЕНА ДЕТОНАЦИИ НЕВОЗМОЖНА', cssW / 2, by + 64);
        }
        ctx.restore();
      }
    }
  }
  if (G.flowers && G.flowers.active && G.flowers.left > 0){
    const fx = cssW - 14, fy = 72;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,22,0.78)';
    ctx.strokeStyle = 'rgba(255,224,77,0.55)';
    ctx.lineWidth = 1.2;
    const pw = 114, ph = 24;
    ctx.fillRect(fx - pw, fy, pw, ph);
    ctx.strokeRect(fx - pw, fy, pw, ph);
    for (let i = 0; i < 7; i++){
      const alive = i < G.flowers.left;
      ctx.beginPath();
      ctx.arc(fx - pw + 12 + i * 15, fy + ph / 2, 4.8, 0, TAU);
      ctx.fillStyle = alive ? SEVEN_FLOWER_COLORS[i] : 'rgba(120,130,145,0.28)';
      ctx.fill();
    }
    ctx.restore();
  }
  if (G.steril){
    if (G.steril.gasOn){
      if (LCZ_ROOMS.has(G.p.room)){
        drawRightTimer('СТЕРИЛИЗАЦИЯ ЗЛС', 0, '#4de06a', '#a8ffaa', true, 'ГАЗ 25%/с');
      }
    } else if (G.steril.timeLeft <= 60){
      const sSec = Math.max(0, G.steril.timeLeft);
      drawRightTimer('СТЕРИЛИЗАЦИЯ ЗЛС', sSec, sSec <= 20 ? '#ff6a3a' : '#c8b84a', '#e8e2a0', sSec <= 20, null);
    }
  }

  // Оверлей ручной паузы (только если нет системного #pauseScreen Deadeye)
  const sysPauseOpen = !!(typeof document !== 'undefined' && document.getElementById('pauseScreen') && !document.getElementById('pauseScreen').classList.contains('hidden'));
  if (G.paused && !G.historyOpen && !G.end && !sysPauseOpen){
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e7edf5';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText('ПАУЗА', cssW / 2, cssH / 2 - 8);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#9aa6b6';
    ctx.fillText('Нажмите ▶ чтобы продолжить', cssW / 2, cssH / 2 + 18);
    ctx.textAlign = 'left';
  }

  /* стики */
  [[inp.mv, 'rgba(120,200,255,.45)'], [inp.aim, 'rgba(255,170,90,.45)']].forEach(([s, col]) => {
    if (s.id === null) return;
    const dx = s.x - s.ox, dy = s.y - s.oy, m = Math.hypot(dx, dy), k = m > CFG.STICK_R ? CFG.STICK_R / m : 1;
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.ox, s.oy, CFG.STICK_R, 0, TAU); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(s.ox + dx * k, s.oy + dy * k, 22, 0, TAU); ctx.fill();
  });

  /* Кэш изображений, прикреплённых к документам лора */
  const _loreImgCache = (typeof window !== 'undefined') ? (window.__az5LoreImgCache || (window.__az5LoreImgCache = {})) : {};
  function getLoreImg(src){
    if (!src || typeof Image === 'undefined') return null;
    if (!_loreImgCache[src]){ const im = new Image(); im.src = src; _loreImgCache[src] = im; }
    return _loreImgCache[src];
  }
  function drawLoreImgInHistory(src, caption, x, y, maxW, maxY){
    const im = getLoreImg(src);
    if (!im || !im.complete || !im.naturalWidth) return y;
    const availH = maxY - y - (caption ? 15 : 6);
    if (availH < 44) return y;
    const targetW = Math.min(maxW, 240);
    let dw = targetW, dh = Math.round(targetW * (im.naturalHeight / im.naturalWidth));
    if (dh > availH){ dh = availH; dw = Math.round(dh * (im.naturalWidth / im.naturalHeight)); }
    if (dw < 40 || dh < 30) return y;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(x - 1, y - 1, dw + 2, dh + 2);
    ctx.drawImage(im, x, y, dw, dh);
    ctx.strokeStyle = 'rgba(255,214,106,.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y - 0.5, dw + 1, dh + 1);
    ctx.restore();
    y += dh + 4;
    if (caption && y <= maxY - 2){
      ctx.fillStyle = '#9db4cc';
      ctx.font = '10px monospace';
      ctx.fillText(caption, x, y + 8, maxW);
      y += 14;
      ctx.font = '12px system-ui';
    }
    return y + 4;
  }
  /* Архив найденных документов/предметов */
  if(G.historyOpen){ const hy=120, hh=cssH-190, maxY=hy+hh-16; ctx.fillStyle='rgba(0,0,0,.86)';ctx.fillRect(12,hy,cssW-24,hh);ctx.strokeStyle='#7e9aaf';ctx.strokeRect(12,hy,cssW-24,hh);ctx.fillStyle='#e7edf5';ctx.textAlign='left';ctx.font='bold 16px system-ui';ctx.fillText('ПАУЗА · ИНВЕНТАРЬ И ЗАПИСИ',24,145,cssW-48);ctx.font='11px system-ui';ctx.fillStyle='#bfeaff';const invW=P.weapons.map(w=>w==='mp5'?'MP-5':'ПМ').join(', ');const invA=P.armor>0?Math.round(P.armor)+'/'+CFG.ARMOR_MAX:'нет';const invC=heldCardLevel(P)?(P.cardName||'Level '+heldCardLevel(P)):'нет';const invEx=P.exitPass?' + Пропуск':'';ctx.fillText('Оружие: '+invW+' | Броня: '+invA+' | Карта: '+invC+invEx+' | Фонарь: '+(P.flashlight?'да':'нет'),24,164,cssW-48);ctx.font='12px system-ui';let yy=186; if(!G.history.length){ctx.fillStyle='#b9c3cf';ctx.fillText('Пока ничего не найдено. Обыскивайте шкафы, столы и ящики.',24,yy,cssW-48);} const hist=AZ5_DECOR.groupHistory(G.history).slice(-10).reverse(); for(let hi=0;hi<hist.length;hi++){ const g=hist[hi]; if(yy>maxY-14) break; if(g.isSeries){ ctx.fillStyle='#ffe28a'; ctx.fillText('📎 '+g.seriesTitle+' ('+g.parts.length+'/'+g.total+')',24,yy,cssW-48); yy+=17; g.parts.forEach(pt=>{ if(yy>maxY-14) return; ctx.fillStyle='#9fd8ff'; ctx.fillText('  • '+pt.title,24,yy,cssW-48); yy+=14; ctx.fillStyle='#d5dbe3'; const words=pt.text.split(' '); let line=''; for(let wi=0;wi<words.length;wi++){const w=words[wi];if(ctx.measureText(line+' '+w).width>cssW-60){if(yy>maxY) break;ctx.fillText(line,28,yy);yy+=13;line=w;}else line+=(line?' ':'')+w;} if(line&&yy<=maxY){ctx.fillText(line,28,yy);yy+=16;} if(pt.img&&yy<=maxY-52){yy=drawLoreImgInHistory(pt.img,pt.imgCaption,28,yy,cssW-68,maxY);} }); yy+=6; } else { const h=g.item; ctx.fillStyle='#9fd8ff';ctx.fillText('▸ '+h.title,24,yy,cssW-48);yy+=17;ctx.fillStyle='#d5dbe3';const words=h.text.split(' ');let line='';for(let wi=0;wi<words.length;wi++){const w=words[wi];if(ctx.measureText(line+' '+w).width>cssW-60){if(yy>maxY) break; ctx.fillText(line,24,yy);yy+=14;line=w;}else line+=(line?' ':'')+w;}if(line&&yy<=maxY){ctx.fillText(line,24,yy);yy+=22;} if(h.img&&yy<=maxY-52){yy=drawLoreImgInHistory(h.img,h.imgCaption,24,yy,cssW-60,maxY);} } } ctx.textAlign='left';}
  /* конец: подробная статистика и найденные записи выводятся HTML-оверлеем showEndReport() */
  if (G.end){
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, cssW, cssH);
  }
}

/* ─────────────────────────────────────────────────────────────
   ВВОД
   ───────────────────────────────────────────────────────────── */
function inCirc(b, x, y){ return Math.hypot(x - b.x, y - b.y) <= b.r + 8; }
function localXY(e){ const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

function onDown(e){
  e.preventDefault();
  try { cv.setPointerCapture(e.pointerId); } catch(_){}
  const [x, y] = localXY(e), B = btnPos();
  if (inCirc(B.pause, x, y)){ if(G && !G.end) toggleAz5Pause(); return; }
  if (inCirc(B.history, x, y)){ if(G) G.historyOpen=!G.historyOpen; return; }
  if (G && (G.paused || G.historyOpen)){ return; }
  if (G.end){ return; }
  // HUD controls are checked before the mouse/touch routing.
  if (inCirc(B.fire, x, y)){ inp.fire = true; inp.fireId = e.pointerId; return; }
  if (G && G.p && G.p.weapons && G.p.weapons.length > 1){
    const bw = Math.min(180, cssW * 0.45);
    const wbX = 12 + bw + 18, wbY = cssH - 42, wbW = 62, wbH = 30;
    if (x >= wbX - 6 && x <= wbX + wbW + 6 && y >= wbY - 6 && y <= wbY + wbH + 6){ switchWeapon(); return; }
  }
  if (G && G.p && !G.p.dead){
    const ib = getItemBtns();
    if (x >= ib.med.x - 4 && x <= ib.med.x + ib.med.w + 4 && y >= ib.med.y - 4 && y <= ib.med.y + ib.med.h + 4){ useMedkit(); return; }
    if (((G.p.adrenaline || 0) > 0 || G.p.adrUseT > 0) && x >= ib.adr.x - 4 && x <= ib.adr.x + ib.adr.w + 4 && y >= ib.adr.y - 4 && y <= ib.adr.y + ib.adr.h + 4){ useAdrenaline(); return; }
  }
  if (inCirc(B.reload, x, y)){ startReload(); return; }
  if (inCirc(B.use, x, y)){ inp.use = true; inp.useId = e.pointerId; return; }
  if (e.pointerType === 'mouse'){ inp.mouse.down = true; inp.mouse.x = x; inp.mouse.y = y; inp.mouse.has = true; return; }
  if (x < cssW / 2){ if (inp.mv.id === null) inp.mv = { id: e.pointerId, ox: x, oy: y, x, y }; }
  else if (inp.aim.id === null) inp.aim = { id: e.pointerId, ox: x, oy: y, x, y };
}
function onMove(e){
  const [x, y] = localXY(e);
  if (e.pointerType === 'mouse'){ inp.mouse.x = x; inp.mouse.y = y; inp.mouse.has = true; return; }
  if (inp.mv.id === e.pointerId){ inp.mv.x = x; inp.mv.y = y; }
  if (inp.aim.id === e.pointerId){ inp.aim.x = x; inp.aim.y = y; }
}
function onUp(e){
  if (inp.mv.id === e.pointerId) inp.mv = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  if (inp.aim.id === e.pointerId) inp.aim = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  if (inp.useId === e.pointerId){ inp.use = false; inp.useId = null; }
  if (inp.fireId === e.pointerId){ inp.fire = false; inp.fireId = null; }
  if (e.pointerType === 'mouse') inp.mouse.down = false;
}
function onKeyDown(e){
  if (e.code === 'Escape'){ e.preventDefault(); finish(); return; }
  if (e.code === 'KeyQ'){
    e.preventDefault();
    if (!e.repeat) switchWeapon();
    return;
  }
  if (e.code === 'KeyR'){
    e.preventDefault();
    if (!e.repeat) startReload();
    return;
  }
  if (e.code === 'KeyH' || e.code === 'Digit1'){
    e.preventDefault();
    if (!e.repeat) useMedkit();
    return;
  }
  if (e.code === 'KeyG' || e.code === 'Digit2'){
    e.preventDefault();
    if (!e.repeat) useAdrenaline();
    return;
  }
  if (e.code === 'KeyE') e.preventDefault();
  inp.keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) !== -1) e.preventDefault();
}
function onKeyUp(e){ inp.keys[e.code] = false; }
function onCtx(e){ e.preventDefault(); }

function on(t, ev, fn, opt){ t.addEventListener(ev, fn, opt); bound.push([t, ev, fn, opt]); }
function bindAll(){
  on(cv, 'pointerdown', onDown, { passive: false });
  on(cv, 'pointermove', onMove, { passive: true });
  on(cv, 'pointerup', onUp); on(cv, 'pointercancel', onUp);
  on(cv, 'contextmenu', onCtx);
  on(window, 'keydown', onKeyDown); on(window, 'keyup', onKeyUp);
  on(window, 'resize', resize);
}
function unbindAll(){ bound.forEach(b => b[0].removeEventListener(b[1], b[2], b[3])); bound.length = 0; }

/* ─────────────────────────────────────────────────────────────
   ЦИКЛ И ЖИЗНЕННЫЙ ЦИКЛ
   ───────────────────────────────────────────────────────────── */
function resize(){
  if (!cv || !host) return;
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  cssW = host.clientWidth || window.innerWidth; cssH = host.clientHeight || window.innerHeight;
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  S = clamp(Math.min(cssW, cssH) / 360, 0.85, 1.7);
}

function loop(t){
  if (!running) return;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  update(dt);
  render();
  raf = requestAnimationFrame(loop);
}

let endReportEl = null;
function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function calcRunScore(){
  if (!G) return { score: 0, coins: 0, base: 0, mult: 1, mults: [], evacPts: 0, killPts: 0, lootPts: 0, ammo: 0, meds: 0, adr: 0 };
  const st = G.stats || { ammoCollected: 0, medsCollected: 0, adrCollected: 0, killsByKind: {} };
  const kb = st.killsByKind || {};
  const guards = kb.guard || 0;
  const eps = kb.eps || 0;
  const scientists = kb.scientist || 0;
  const engineers = kb.engineer || 0;
  const totalKills = guards + eps + scientists + engineers;

  let evacPts = 0;
  if (G.end === 'win'){
    evacPts = 32000;
  } else if (G.end === 'escape'){
    evacPts = (G.alphaActive || G.alphaDefused) ? 32000 : 15000;
  }

  // За каждое убийство: 250 базовых + бонус роли (учёный/инженер +250 = 500, охрана +1000 = 1250, Epsilon-11 +2500 = 2750)
  const killPts = totalKills * 250 + (scientists + engineers) * 250 + guards * 1000 + eps * 2500;
  const ammo = st.ammoCollected || 0;
  const meds = st.medsCollected || 0;
  const adr = st.adrCollected || 0;
  const notes = (G.history && G.history.length) || 0;
  const goldCoins = st.goldCoins || 0;
  const goldPts = goldCoins * AZ5_LOOT.goldCoinScore;
  const lootPts = (ammo + meds + adr) * 25;
  const notesPts = notes * 125;
  const base = evacPts + killPts + lootPts + notesPts + goldPts;

  let mult = 1;
  const mults = [];
  const escaped = G.end === 'win' || G.end === 'escape';
  if (escaped && G.deadHand && G.deadHand.active){
    mult *= 1.25;
    mults.push('Мёртвая Рука ×1,25');
  }
  if (escaped && totalKills === 0){
    mult *= 1.55;
    mults.push('Пацифист ×1,55');
  }
  const score = Math.round(base * mult);
  const coins = Math.floor(score / 250);
  return { score, coins, base, mult, mults, evacPts, killPts, lootPts, notesPts, goldCoins, goldPts, ammo, meds, adr, notes };
}
function showEndReport(){
  if (!host || !G || !G.end || endReportEl) return;
  const st = G.stats || { shotsFired: 0, ammoCollected: 0, hpLost: 0, killsByKind: { guard: 0, eps: 0, scientist: 0, engineer: 0 } };
  const kb = st.killsByKind || {};
  const isGood = G.end === 'win' || G.end === 'escape';
  const sc = calcRunScore();
  if (!G.coinsAwarded){
    G.coinsAwarded = true;
    const dur = Math.max(1, Math.round(((G.endedAt || Date.now()) - (G.startedAt || Date.now())) / 1000));
    const runPayload = {
      score: Math.floor(sc.score),
      duration: dur,
      shots: (G.stats && G.stats.shotsFired) || 0,
      ults: 0,
      maxCombo: G.kills || 0,
      isWin: isGood,
      mode: 'normal',
      laser: 0,
      realism: 0
    };
    try {
      const tgReady = !!(window.API && typeof API.isTelegramReady === 'function' && API.isTelegramReady());
      if (tgReady && window.Sync && typeof Sync.submitRun === 'function'){
        Sync.submitRun(runPayload).catch(() => {});
      } else if (tgReady && window.API && typeof API.submitRun === 'function'){
        API.submitRun({
          score: runPayload.score,
          duration: runPayload.duration,
          shots: runPayload.shots,
          ults: 0,
          max_combo: Number(runPayload.maxCombo),
          is_win: !!runPayload.isWin,
          mode: runPayload.mode,
          laser: 0,
          realism: 0
        }).then(data => {
          if (data && data.ok && typeof data.total_coins === 'number' && window.Storage && typeof Storage.setCoins === 'function'){
            Storage.setCoins(data.total_coins);
          }
        }).catch(() => {});
      } else if (sc.coins > 0 && window.Storage && typeof Storage.getCoins === 'function' && typeof Storage.setCoins === 'function'){
        // Локальный фолбэк вне Telegram WebApp
        Storage.setCoins(Storage.getCoins() + sc.coins);
      }
    } catch(e){}
  }
  const title = G.end === 'win' ? 'БОЕГОЛОВКА ОБЕЗВРЕЖЕНА' : G.end === 'escape' ? 'ЭВАКУАЦИЯ УСПЕШНА' : G.end === 'boom' ? 'КОМПЛЕКС ВЗОРВАН' : 'ВЫ ПОГИБЛИ';
  const subtitle = G.end === 'escape'
    ? 'Вы эвакуировались на поверхность' + (G.escapeGate ? ' через лифт ' + escHtml(G.escapeGate) : '') + (G.alphaDefused ? ' (боеголовка «Альфа» обезврежена — бонус начислен).' : '.')
    : G.end === 'win'
      ? 'Терминал «Альфа» успешно деактивирован.'
      : G.end === 'boom'
        ? (G.deadHand && G.deadHand.active ? 'Протокол «Мёртвая Рука» сработал — подземный комплекс уничтожен.' : 'Вы не успели обезвредить боеголовку или покинуть комплекс.')
        : 'Вы не выбрались из комплекса.';
  const fmtClock = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0') + ':' + String(d.getSeconds()).padStart(2,'0'); };
  const sAt = G.startedAt || Date.now();
  const eAt = G.endedAt || Date.now();
  const totalSec = Math.max(0, Math.round((eAt - sAt) / 1000));
  const durStr = Math.floor(totalSec / 60) + ' мин ' + String(totalSec % 60).padStart(2, '0') + ' с';
  const groupedNotes = AZ5_DECOR.groupHistory(G.history);
  const notesHtml = groupedNotes.length
    ? groupedNotes.map(g => {
        if (g.isSeries){
          const renderLoreImgHtml = (src, cap) => !src ? '' :
            '<figure style="margin:6px 0 2px;padding:4px;background:rgba(0,0,0,.45);border:1px solid rgba(255,214,106,.35);border-radius:6px;">' +
            '<img src="' + escHtml(src) + '" alt="' + escHtml(cap || 'Фото') + '" data-lore-zoom="1" style="width:100%;max-height:240px;object-fit:contain;border-radius:4px;display:block;cursor:zoom-in;" />' +
            (cap ? '<figcaption style="margin-top:4px;font-size:10px;font-family:monospace;color:#9db4cc;text-align:center;">' + escHtml(cap) + '</figcaption>' : '') +
            '</figure>';
          const partsHtml = g.parts.map(pt =>
            '<div style="padding:6px 0;border-top:1px solid rgba(126,154,175,.18);">' +
            '<div style="color:#ffe28a;font-size:12px;font-weight:700;margin-bottom:2px;">' + escHtml(pt.title) + '</div>' +
            '<div style="color:#d5dbe3;font-size:12px;line-height:1.42;">' + escHtml(pt.text) + '</div>' +
            renderLoreImgHtml(pt.img, pt.imgCaption) +
            '</div>'
          ).join('');
          const badge = g.parts.length >= g.total ? 'ПОЛНЫЙ' : (g.parts.length + ' из ' + g.total);
          return '<details style="padding:9px 10px;border:1px solid rgba(255,214,106,.45);border-radius:6px;background:rgba(28,24,14,.92);margin-bottom:8px;">' +
            '<summary style="cursor:pointer;color:#ffe28a;font-weight:700;font-size:13px;list-style:none;">📎 ' + escHtml(g.seriesTitle) + ' <span style="font-size:11px;opacity:.85;">(' + badge + ')</span></summary>' +
            '<div style="margin-top:6px;">' + partsHtml + '</div></details>';
        }
        const h = g.item;
        return '<div style="padding:9px 10px;border:1px solid rgba(126,154,175,.3);border-radius:6px;background:rgba(18,24,32,.9);margin-bottom:8px;">' +
          '<div style="color:#9fd8ff;font-weight:700;font-size:13px;margin-bottom:4px;">▸ ' + escHtml(h.title) + '</div>' +
          '<div style="color:#d5dbe3;font-size:12px;line-height:1.42;">' + escHtml(h.text) + '</div>' +
          (h.img ? '<figure style="margin:6px 0 0;padding:4px;background:rgba(0,0,0,.45);border:1px solid rgba(159,216,255,.35);border-radius:6px;"><img src="' + escHtml(h.img) + '" alt="' + escHtml(h.imgCaption || 'Фото') + '" data-lore-zoom="1" style="width:100%;max-height:240px;object-fit:contain;border-radius:4px;display:block;cursor:zoom-in;" />' + (h.imgCaption ? '<figcaption style="margin-top:4px;font-size:10px;font-family:monospace;color:#9db4cc;text-align:center;">' + escHtml(h.imgCaption) + '</figcaption>' : '') + '</figure>' : '') +
          '</div>';
      }).join('')
    : '<div style="color:#9aa6b6;font-size:12px;">Записи и документы во время забега не найдены.</div>';

  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;inset:0;z-index:20;background:rgba(6,8,12,.92);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;color:#e7edf5;';
  wrap.innerHTML =
    '<div style="width:100%;max-width:520px;max-height:100%;display:flex;flex-direction:column;background:#0f141c;border:1px solid #3c4d60;border-radius:10px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.6);">' +
      '<div style="padding:14px 16px;border-bottom:1px solid #263240;text-align:center;">' +
        '<div style="font-size:20px;font-weight:900;color:' + (isGood ? '#7dffa0' : '#ff6a6a') + ';">' + title + '</div>' +
        '<div style="font-size:12px;color:#b8c4d4;margin-top:4px;">' + subtitle + '</div>' +
        '<div style="font-size:11px;color:#93a4b8;margin-top:4px;">Забег: ' + fmtClock(sAt) + ' — ' + fmtClock(eAt) + ' · Длительность: ' + durStr + '</div>' +
      '</div>' +
      '<div style="padding:12px 16px;overflow-y:auto;flex:1 1 auto;-webkit-overflow-scrolling:touch;">' +
        '<div style="padding:10px 12px;background:linear-gradient(135deg,#182332,#121a24);border:1px solid #3c546e;border-radius:8px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
          '<div>' +
            '<div style="font-size:10px;font-weight:700;color:#8ea6bf;text-transform:uppercase;letter-spacing:.06em;">Итоговый счёт</div>' +
            '<div style="font-size:22px;font-weight:900;color:#ffe08a;">' + sc.score.toLocaleString('ru-RU') + '</div>' +
            (sc.mults.length ? '<div style="font-size:10px;color:#7dffa0;margin-top:2px;">' + escHtml(sc.mults.join(' · ')) + '</div>' : '') +
          '</div>' +
          '<div style="text-align:right;">' +
            '<div style="font-size:10px;font-weight:700;color:#8ea6bf;text-transform:uppercase;letter-spacing:.06em;">Награда</div>' +
            '<div style="font-size:20px;font-weight:900;color:#ffd24d;">+' + sc.coins + ' 🪙</div>' +
            '<div style="font-size:10px;color:#93a4b8;">250 очк. = 1 монета</div>' +
          '</div>' +
        '</div>' +
        '<div style="font-size:12px;font-weight:700;color:#8ea6bf;text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px;">Статистика забега</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;font-size:13px;">' +
          '<div style="padding:8px 10px;background:#161e29;border-radius:6px;">Выстрелов: <b style="color:#ffe08a;">' + st.shotsFired + '</b></div>' +
          '<div style="padding:8px 10px;background:#161e29;border-radius:6px;">Патронов собрано: <b style="color:#ffe08a;">' + st.ammoCollected + '</b></div>' +
          '<div style="padding:8px 10px;background:#161e29;border-radius:6px;">Потеряно HP: <b style="color:#ff8a7a;">' + Math.round(st.hpLost) + '</b></div>' +
          '<div style="padding:8px 10px;background:#161e29;border-radius:6px;">Всего убито: <b style="color:#fff;">' + G.kills + '</b></div>' +
          (sc.goldCoins > 0 ? '<div style="grid-column:1/-1;padding:8px 10px;background:#26200f;border:1px solid #9c7c22;border-radius:6px;color:#ffe27a;">Золотых монеток: <b>' + sc.goldCoins + '</b> (+' + sc.goldPts + ' очков)</div>' : '') +
        '</div>' +
        '<div style="padding:8px 10px;background:#161e29;border-radius:6px;margin-bottom:14px;font-size:12px;line-height:1.5;color:#cbd5e1;">' +
          'Охрана: <b>' + (kb.guard || 0) + '</b> · Epsilon-11: <b>' + (kb.eps || 0) + '</b> · Учёные: <b>' + (kb.scientist || 0) + '</b> · Инженеры: <b>' + (kb.engineer || 0) + '</b>' +
        '</div>' +
        '<div style="font-size:12px;font-weight:700;color:#8ea6bf;text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px;">Найденные записи (' + ((G.history && G.history.length) || 0) + ')</div>' +
        notesHtml +
      '</div>' +
      '<div style="padding:12px 16px;border-top:1px solid #263240;display:flex;justify-content:center;">' +
        '<button type="button" id="az5-report-close" style="padding:10px 26px;font-size:14px;font-weight:700;color:#e7edf5;background:#243447;border:1px solid #4c647d;border-radius:6px;cursor:pointer;">Закрыть</button>' +
      '</div>' +
    '</div>';
  wrap.addEventListener('click', (ev) => {
    const img = ev.target && ev.target.closest ? ev.target.closest('img[data-lore-zoom]') : null;
    if (!img) return;
    const lb = document.createElement('div');
    lb.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;cursor:zoom-out;';
    lb.innerHTML = '<img src="' + escHtml(img.src) + '" style="max-width:100%;max-height:86vh;border-radius:8px;border:1px solid rgba(255,214,106,.5);box-shadow:0 12px 48px rgba(0,0,0,.8);" />' + (img.alt ? '<div style="margin-top:8px;color:#b8c8d8;font-size:12px;font-family:monospace;">' + escHtml(img.alt) + '</div>' : '');
    lb.addEventListener('click', () => lb.remove());
    document.body.appendChild(lb);
  });
  host.appendChild(wrap);
  endReportEl = wrap;
  const btn = wrap.querySelector('#az5-report-close');
  if (btn) btn.addEventListener('click', () => finish());
}

function finish(){
  if (!running && !resolveFn) return;
  if (az5UsingSysPause) closeAz5SysPause();
  const res = G ? { win: G.end === 'win', escaped: G.end === 'escape', end: G.end, gate: G.escapeGate || null, time: Math.round(now), kills: G.kills, stats: G.stats || null, notesCount: (G.history && G.history.length) || 0, score: calcRunScore().score, coins: calcRunScore().coins } : { win: false, escaped: false, end: null, gate: null, time: 0, kills: 0, stats: null, notesCount: 0, score: 0, coins: 0 };
  running = false;
  cancelAnimationFrame(raf);
  unbindAll();
  try {
    if (res.win && typeof Storage !== 'undefined' && Storage.get){
      const best = parseInt(Storage.get('az5_best', '0'), 10);
      if (!best || res.time < best) Storage.set('az5_best', String(res.time));
      Storage.set('az5_wins', String((parseInt(Storage.get('az5_wins', '0'), 10) || 0) + 1));
    }
  } catch(e){}
  stopDeadHandAudio();
  stopAlphaAudio();
  alphaTerminalActive = false;
  alphaTerminalInst = null;
  endReportEl = null;
  if (host){ host.classList.add('hidden'); host.innerHTML = ''; }
  host = cv = ctx = null;
  inp.mv = { id: null, ox: 0, oy: 0, x: 0, y: 0 }; inp.aim = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  inp.use = false; inp.useId = null; inp.fire = false; inp.fireId = null; inp.keys = {}; inp.mouse = { x: 0, y: 0, has: false, down: false };
  const r = resolveFn; resolveFn = null;
  if (r) r(res);
}

function play(overlay){
  if (running) finish();
  return new Promise(resolve => {
    resolveFn = resolve;
    host = overlay;
    host.classList.remove('hidden'); host.innerHTML = '';
    cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;display:block;background:#06080c;touch-action:none;user-select:none;-webkit-user-select:none';
    host.appendChild(cv);
    ctx = cv.getContext('2d');
    resize();
    newGame();
    G.cam = { x: G.p.x, y: G.p.y };
    bindAll();
    running = true; lastT = performance.now();
    raf = requestAnimationFrame(loop);
  });
}

function setAlphaTerminalActive(active){ alphaTerminalActive = !!active; }
function setAlphaTerminalInstance(inst){ alphaTerminalInst = inst || null; }
function alphaResult(win){
  if (!G || G.end) return;
  alphaTerminalActive = false;
  if (G.deadHand && G.deadHand.active) return;
  if (win){
    // Обезвреживание «Альфы» — дополнительная цель и бонус очков; победа только через эвакуацию!
    G.alphaDefused = true;
    G.alphaActive = false;
    if (G.alphaRandom){ G.alphaRandom.active = false; G.alphaRandom.phase = 'defused'; }
    stopDeadHandAudio();
    stopAlphaAudio();
    sfx.pick();
    msg('Боеголовка «Альфа» обезврежена! Теперь эвакуируйтесь через Gate A или Gate B (+бонус очков).', '#8dffb0', 7);
    return;
  } else {
    G.end = 'boom';
    G.endT = now;
    G.endedAt = Date.now();
    stopDeadHandAudio();
  stopAlphaAudio();
  }
  showEndReport();
}

window.AZ5 = {
  play, stop: finish,
  setAlphaTerminalActive, setAlphaTerminalInstance, alphaResult,
  getAlphaTerminalSyncState: () => ({
    active: !!(G && G.alphaActive && !G.alphaDefused),
    isRandom: !!(G && G.alphaRandom && G.alphaRandom.active),
    phase: (G && G.alphaRandom && G.alphaRandom.active) ? G.alphaRandom.phase : 'manual',
    timeLeft: (G && G.alphaRandom && G.alphaRandom.active) ? Math.max(0.1, G.alphaRandom.timeLeft) : (G ? G.alphaTimeLeft : 120)
  }),
  /* для отладки и тестов */
  debug: { world: () => G, step: dt => { if (!G.cam) G.cam = { x: G.p.x, y: G.p.y }; update(dt); }, newGame, CFG, ROOMS, LCZ_ROOMS, GLASS_TILES, KPP_LINK_WALLS, NO_CAM_ROOMS, RESTRICTED_CIVILIAN_ROOMS, safeItemPointNear, wallLamps: () => wallLamps, updateKppAutoClose, setDoorOpen, getDoorAlphaChance, maybeTriggerRandomAlphaOnDoor, triggerRandomAlpha, los, castRay, solid, START_SCENARIOS, checkDeadHandActivation, useMedkit, useAdrenaline, getItemBtns, calcRunScore, hops: () => hopsM, doors: () => doors, gates: () => gates, reach: reachableRooms, map: () => ({grid,roomAt,doorMap,gateMap}) }
};

if (window.TIR_DEBUG) console.log('[az5] loaded');

})();