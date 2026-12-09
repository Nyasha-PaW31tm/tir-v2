/* ═══════════════════════════════════════════════════════════════
   LOUNGE RADIO — радио для «Комнаты отдыха»
   • Радио Ulitka — интернет-поток (вставь ссылку в ULITKA_URL)
   • 3 станции, которые играют САМИ (синтез WebAudio, mp3 не нужны):
       LO-FI  — «Вечерний чай»      (электропиано, бит, шум винила)
       ДЖАЗ   — «Тихий клуб»        (свинг, контрабас, райд, соло)
       ДОЖДЬ  — «Дождь за окном»    (дождь, капли, гром, мягкий пэд)
   Громкость: 0..10, учитывает общий ползунок звука игры.
   ═══════════════════════════════════════════════════════════════ */

const LoungeRadio = (() => {
  'use strict';

  /* ★ ВСТАВЬ СЮДА ПРЯМУЮ ССЫЛКУ НА ПОТОК (https, mp3/aac).
     Пока пусто — станция «Улитка» просто не показывается. */
  const ULITKA_URL = 'http://air.radioulitka.ru:8000/ulitka_192';
  const ZaycevRU_URL = 'https://abs.zaycev.fm/rus256k';

  const mf    = m => 440 * Math.pow(2, (m - 69) / 12);
  const rnd   = (a, b) => a + Math.random() * (b - a);
  const pick  = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const STATIONS = [
    /* РЕАЛЬНЫЕ СТАНЦИИ */
    
    { id:'ulitka', short:'УЛИТКА', title:'Радио Ulitka',               kind:'stream', url:ULITKA_URL },
    
    { id:'zaycevRU', short:'Зайцы', title:'Радио ZaycevRus',               kind:'stream', url:ZaycevRU_URL },
    
    /*ВЫМЫШЛЕННЫЕ СТАНЦИИ*/
    
    { id:'lofi',   short:'LO-FI',  title:'Lo-fi · «Вечерний чай»',     kind:'synth',  make:makeLofi, lp:3400, level:1 },
    { id:'jazz',   short:'ДЖАЗ',   title:'Jazz · «Тихий клуб»',        kind:'synth',  make:makeJazz, lp:5200, level:1 },
    { id:'rain',   short:'ДОЖДЬ',  title:'Ambient · «Дождь за окном»', kind:'synth',  make:makeRain, lp:9000, level:.9 }
  ].filter(s => s.kind !== 'stream' || s.url);

  let ctx = null, master = null, revSend = null, noiseBuf = null, crackleBuf = null;
  let on = false, suspended = false, status = 'off', token = 0, cur = null;
  let idx = clamp(parseInt(Storage.get('lounge_st', '0'), 10) || 0, 0, Math.max(0, STATIONS.length - 1));
  let vol = parseInt(Storage.get('lounge_vol', '7'), 10);
  if (!Number.isFinite(vol)) vol = 7;
  vol = clamp(vol, 0, 10);
  const listeners = [];

  /* ─────────── AudioContext и общие узлы ─────────── */
  function makeNoise(sec){
    const n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function makeCrackle(){
    const n = Math.floor(ctx.sampleRate * 4);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++){
      const r = Math.random();
      d[i] = r < 0.0009 ? (Math.random() * 2 - 1) * (0.4 + Math.random() * 0.6) : (Math.random() * 2 - 1) * 0.012;
    }
    return b;
  }
  function makeImpulse(sec, decay){
    const n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++){
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }

  function ensureCtx(){
    if (ctx){
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    master.connect(comp); comp.connect(ctx.destination);
    const reverb = ctx.createConvolver(); reverb.buffer = makeImpulse(2.2, 2.8);
    revSend = ctx.createGain(); revSend.gain.value = 0.55;
    revSend.connect(reverb); reverb.connect(master);
    noiseBuf = makeNoise(2);
    crackleBuf = makeCrackle();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function level(){
    let sys = 70;
    try { sys = Storage.getVolume(); } catch(e){}
    if (!Number.isFinite(sys)) sys = 70;
    return Math.pow(vol / 10, 1.5) * clamp(sys / 70, 0, 1);
  }
  function applyVol(){
    const l = level();
    if (master && ctx) master.gain.setTargetAtTime(l * 0.9, ctx.currentTime, 0.05);
    if (cur && cur.audio) cur.audio.volume = clamp(l, 0, 1);
  }

  function setStatus(s){
    status = s;
    listeners.forEach(fn => { try { fn(s, STATIONS[idx]); } catch(e){} });
  }

  /* ─────────── Кирпичики звука ─────────── */
  function voice(st, o){
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, o.t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), o.t + o.d);
    if (o.det) osc.detune.value = o.det;
    const a = o.a || 0.005;
    g.gain.setValueAtTime(0.0001, o.t);
    g.gain.linearRampToValueAtTime(o.v, o.t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, o.t + a + o.d);
    osc.connect(g); g.connect(st.dry);
    if (o.wet){ const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(st.wet); }
    osc.start(o.t); osc.stop(o.t + a + o.d + 0.05);
  }

  function hit(st, o){
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = o.type || 'highpass'; f.frequency.value = o.freq || 6000;
    if (o.q) f.Q.value = o.q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.v, o.t);
    g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.d);
    s.connect(f); f.connect(g); g.connect(st.dry);
    s.start(o.t, Math.random() * 1.4); s.stop(o.t + o.d + 0.02);
  }

  function ep(st, m, t, dur, v, wet){            /* электропиано */
    const f = mf(m);
    voice(st, { type:'sine',     f,         t, a:.004, d:dur,                 v,        wet });
    voice(st, { type:'sine',     f:f*2,     t, a:.003, d:Math.min(.5,dur*.4), v:v*.28,  wet });
    voice(st, { type:'triangle', f,         t, a:.006, d:dur*.7,              v:v*.35, det:7, wet });
  }
  function bass(st, m, t, dur, v){
    voice(st, { type:'triangle', f:mf(m), t, a:.01, d:dur, v });
    voice(st, { type:'sine',     f:mf(m), t, a:.01, d:dur, v:v*.8 });
  }
  const kick  = (st, t, v) => voice(st, { type:'sine', f:130, f2:42, t, a:.002, d:.2, v });
  const snare = (st, t, v) => { hit(st, { t, d:.17, v, type:'bandpass', freq:1900, q:.7 }); voice(st, { type:'triangle', f:190, f2:130, t, a:.002, d:.08, v:v*.5 }); };
  const hat   = (st, t, v) => hit(st, { t, d:.045, v, type:'highpass', freq:7500 });

  function scheduler(st, bpm, spb, onStep, swing){
    const stepDur = 60 / bpm / spb;
    let step = 0, next = ctx.currentTime + 0.1;
    const id = setInterval(() => {
      if (!st.alive) return;
      while (next < ctx.currentTime + 0.25){
        const sw = (swing && step % 2 === 1) ? swing * stepDur : 0;
        onStep(step, next + sw, stepDur);
        next += stepDur; step++;
      }
    }, 40);
    st.timers.push(id);
  }

  function every(st, a, b, fn, first){
    const h = { id: 0 };
    const loop = () => { if (!st.alive) return; fn(); h.id = setTimeout(loop, rnd(a, b)); };
    h.id = setTimeout(loop, first == null ? rnd(a, b) : first);
    st.cancel.push(() => clearTimeout(h.id));
  }

  /* ═══════════ СТАНЦИЯ 1: LO-FI «Вечерний чай» ═══════════ */
  function makeLofi(st){
    const BPM = 74;
    const CH = [
      { b:38, v:[53,57,60,64] },   /* Dm9   */
      { b:43, v:[55,59,64,65] },   /* G13   */
      { b:48, v:[55,59,62,64] },   /* Cmaj9 */
      { b:45, v:[55,58,61,64] }    /* A7b9  */
    ];
    const PENT = [62,65,67,69,72,74,77,79];
    let mi = 3;

    const cr = ctx.createBufferSource(); cr.buffer = crackleBuf; cr.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const cg = ctx.createGain(); cg.gain.value = 0.16;
    cr.connect(hp); hp.connect(cg); cg.connect(st.dry); cr.start();
    st.stoppers.push(() => cr.stop());

    const strum = (notes, t, dur, v) =>
      notes.forEach((m, i) => ep(st, m, t + i * 0.016 + Math.random() * 0.006, dur, v * rnd(.85, 1.15), .35));

    scheduler(st, BPM, 4, (step, t, sd) => {
      const ch = CH[Math.floor(step / 16) % 4], s = step % 16;

      if (s === 0 || s === 6 || s === 10) kick(st, t, s === 0 ? .5 : .3);
      if (s === 4 || s === 12) snare(st, t, .16);
      if (s % 2 === 0) hat(st, t, (s % 4 === 2 ? .08 : .05) * rnd(.8, 1.2));
      else if (Math.random() < .16) hat(st, t, .03);

      if (s === 0) bass(st, ch.b, t, sd * 6, .38);
      if (s === 10 && Math.random() < .7) bass(st, ch.b + (Math.random() < .5 ? 7 : 0), t, sd * 4, .3);

      if (s === 0) strum(ch.v, t, sd * 10, .05);
      if ((s === 6 || s === 10) && Math.random() < .55) strum(ch.v, t, sd * 5, .035);

      if ((s === 2 || s === 3 || s === 8 || s === 11 || s === 14) && Math.random() < .22){
        mi = clamp(mi + pick([-2,-1,-1,1,1,2]), 0, PENT.length - 1);
        const f = mf(PENT[mi]);
        voice(st, { type:'sine',     f,     t, a:.01, d:1.3, v:.06,  wet:.7 });
        voice(st, { type:'triangle', f:f*2, t, a:.01, d:.5,  v:.012, wet:.7 });
      }
    }, 0.2);
  }

  /* ═══════════ СТАНЦИЯ 2: ДЖАЗ «Тихий клуб» ═══════════ */
  function makeJazz(st){
    const BPM = 132;
    const CH = [
      { r:38, t:[38,41,45,48], c:[53,57,60,64], sc:[62,64,65,67,69,71,72,74,76] },   /* Dm7    */
      { r:43, t:[43,47,50,53], c:[53,59,62,64], sc:[67,69,71,72,74,76,77,79] },      /* G7     */
      { r:36, t:[36,40,43,47], c:[52,55,59,62], sc:[64,65,67,69,71,72,74,76] },      /* Cmaj7  */
      { r:45, t:[45,49,52,55], c:[55,61,64,67], sc:[64,66,67,69,71,73,74,76] }       /* A7     */
    ];
    const ORDER = [0,1,2,3,0,1,2,1];
    let walk = [38,41,45,38], phrase = [];

    scheduler(st, BPM, 3, (step, t, sd) => {
      const bar = Math.floor(step / 12) % 8, s = step % 12;
      const ch = CH[ORDER[bar]];

      if (s === 0){
        const nextRoot = CH[ORDER[(bar + 1) % 8]].r;
        walk = [ch.t[0], pick(ch.t.slice(1)), pick([ch.t[1], ch.t[2]]), nextRoot + (Math.random() < .5 ? 1 : -1)];
        phrase = [];
        if (Math.random() < .5){
          let p = pick([0,2,3,5]), mi = Math.floor(Math.random() * ch.sc.length);
          const n = 3 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n && p < 12; i++){
            phrase.push({ s:p, m:ch.sc[mi] });
            p += pick([1,2,2,3]);
            mi = clamp(mi + pick([-2,-1,1,2]), 0, ch.sc.length - 1);
          }
        }
      }

      if (s === 0 || s === 3 || s === 5 || s === 6 || s === 9 || s === 11)
        hit(st, { t, d:.12, v:(s % 3 === 0 ? .06 : .04) * rnd(.85, 1.15), type:'highpass', freq:8500 });
      if (s === 3 || s === 9) hit(st, { t, d:.05, v:.07, type:'highpass', freq:5000 });
      if (s % 3 === 0) voice(st, { type:'sine', f:75, f2:50, t, a:.003, d:.12, v:.1 });
      if ((s === 8 || s === 11) && Math.random() < .2) hit(st, { t, d:.1, v:.05, type:'bandpass', freq:3000, q:.8 });

      if (s % 3 === 0) bass(st, walk[s / 3], t, .5, .4);

      if ((s === 0 && Math.random() < .55) || (s === 5 && Math.random() < .55) || (s === 11 && Math.random() < .35))
        ch.c.forEach((m, i) => ep(st, m, t + i * 0.012, .9, .04 * rnd(.8, 1.2), .3));

      for (const n of phrase) if (n.s === s) ep(st, n.m, t, .8, .06, .5);
    }, 0);
  }

  /* ═══════════ СТАНЦИЯ 3: ДОЖДЬ «Дождь за окном» ═══════════ */
  function makeRain(st){
    const layer = (type, freq, q, base) => {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = base;
      s.connect(f); f.connect(g); g.connect(st.dry); s.start();
      st.stoppers.push(() => { try { s.stop(); } catch(e){} });
      every(st, 3500, 6000, () => g.gain.setTargetAtTime(base * rnd(.7, 1.25), ctx.currentTime, 1.2));
    };
    layer('lowpass',  700,  .4, .30);
    layer('bandpass', 2400, .5, .20);
    layer('highpass', 5500, .4, .10);

    every(st, 70, 380, () => {
      const t = ctx.currentTime + 0.01, f = rnd(1500, 3600);
      voice(st, { type:'sine', f, f2:f * .5, t, a:.002, d:.05, v:rnd(.02, .06), wet:.7 });
      if (Math.random() < .25) voice(st, { type:'sine', f:rnd(500, 800), f2:260, t:t + .01, a:.003, d:.09, v:.03, wet:.8 });
    }, 0);

    every(st, 22000, 45000, () => {
      const t = ctx.currentTime + 0.05;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(60, t + 6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.9, t + 1.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 6.5);
      s.connect(f); f.connect(g); g.connect(st.dry); s.start(t); s.stop(t + 7);
      voice(st, { type:'sine', f:58, f2:32, t:t + .2, a:1.2, d:5, v:.25 });
    }, 9000);

    const PADS = [[57,60,64,67], [53,57,60,64], [55,60,64,67], [55,59,62,64]];
    let pi = 0;
    every(st, 13000, 13000, () => {
      PADS[pi++ % 4].forEach((m, i) =>
        voice(st, { type:'sine', f:mf(m), t:ctx.currentTime + i * .12, a:3.5, d:10, v:.02, wet:.8, det:rnd(-5, 5) }));
    }, 300);
  }

  /* ─────────── Радио-логика ─────────── */
  function staticBurst(sec){
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .8;
    f.frequency.setValueAtTime(1200, t); f.frequency.linearRampToValueAtTime(4200, t + sec);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.35, t + .03); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + sec + .05);
  }

  function stopCurrent(){
    const st = cur; cur = null;
    if (!st) return;
    st.alive = false;
    st.timers.forEach(clearInterval);
    st.cancel.forEach(f => { try { f(); } catch(e){} });
    if (st.kind === 'stream'){
      clearTimeout(st.tmo);
      try { st.audio.pause(); st.audio.removeAttribute('src'); st.audio.load(); } catch(e){}
      return;
    }
    if (ctx){
      const t = ctx.currentTime;
      st.dry.gain.cancelScheduledValues(t); st.dry.gain.setTargetAtTime(0, t, .06);
      st.wet.gain.cancelScheduledValues(t); st.wet.gain.setTargetAtTime(0, t, .06);
    }
    setTimeout(() => {
      st.stoppers.forEach(f => { try { f(); } catch(e){} });
      try { st.dry.disconnect(); st.lp.disconnect(); st.wet.disconnect(); } catch(e){}
    }, 700);
  }

  function startSynth(s){
    const c = ensureCtx();
    if (!c){ setStatus('error'); return; }
    const st = { alive:true, kind:'synth', timers:[], cancel:[], stoppers:[] };
    st.lp = c.createBiquadFilter(); st.lp.type = 'lowpass'; st.lp.frequency.value = s.lp || 6000;
    st.dry = c.createGain(); st.dry.gain.value = 0.0001; st.dry.gain.setTargetAtTime(s.level || 1, c.currentTime, .35);
    st.wet = c.createGain(); st.wet.gain.value = 0.0001; st.wet.gain.setTargetAtTime(1, c.currentTime, .35);
    st.dry.connect(st.lp); st.lp.connect(master); st.wet.connect(revSend);
    cur = st;
    try { s.make(st); } catch(e){ console.warn('[lounge radio]', e); setStatus('error'); return; }
    setStatus('playing');
  }

  function startStream(s){
    const a = new Audio();
    a.preload = 'none';
    a.src = s.url;
    a.volume = clamp(level(), 0, 1);
    const st = { alive:true, kind:'stream', audio:a, timers:[], cancel:[], stoppers:[] };
    cur = st;
    a.addEventListener('playing', () => { if (cur === st){ clearTimeout(st.tmo); setStatus('playing'); } });
    a.addEventListener('waiting', () => { if (cur === st) setStatus('connecting'); });
    a.addEventListener('error',   () => { if (cur === st){ clearTimeout(st.tmo); setStatus('error'); } });
    st.tmo = setTimeout(() => { if (cur === st && status !== 'playing') setStatus('error'); }, 15000);
    const p = a.play();
    if (p && p.catch) p.catch(() => { if (cur === st) setStatus('error'); });
  }

  function play(){
    stopCurrent();
    const my = ++token;
    const s = STATIONS[idx];
    if (!s){ setStatus('error'); return; }
    setStatus('connecting');
    if (ensureCtx()){ applyVol(); staticBurst(.28); }
    if (s.kind === 'stream'){ startStream(s); return; }      /* сразу, внутри жеста пользователя */
    setTimeout(() => { if (my === token && on && !suspended) startSynth(s); }, 230);
  }

  function start(){
    if (!STATIONS.length){ setStatus('error'); return false; }
    on = true; suspended = false; play(); return true;
  }
  function stop(){ on = false; token++; stopCurrent(); setStatus('off'); }
  function power(){ if (on) stop(); else start(); return on; }
  function tune(d){
    if (!STATIONS.length) return;
    idx = (idx + d + STATIONS.length) % STATIONS.length;
    Storage.set('lounge_st', idx);
    on = true; suspended = false; play();
  }
  function setVol(n){
    vol = clamp(n, 0, 10);
    Storage.set('lounge_vol', vol);
    ensureCtx(); applyVol();
  }
  function suspend(){
    if (!on) return;
    suspended = true; token++; stopCurrent();
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }
  function resume(){
    if (!suspended) return;
    suspended = false;
    if (on) play();
  }

  return {
    start, stop, power,
    next: () => tune(1), prev: () => tune(-1),
    volUp: () => setVol(vol + 1), volDown: () => setVol(vol - 1),
    suspend, resume,
    isOn: () => on,
    onStatus: fn => listeners.push(fn),
    info: () => ({ on, idx, vol, status, station: STATIONS[idx] || null, count: STATIONS.length })
  };
})();
