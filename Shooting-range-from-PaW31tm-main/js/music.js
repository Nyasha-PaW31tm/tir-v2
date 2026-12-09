/* ═══════════════════════════════════════════════════════════════
   MUSIC — фоновая музыка игры
   • плейлист из sounds/music/*.mp3, идёт по кругу
   • виджет-плеер (.music-widget) вставляется в настройки и в паузу:
     что играет, прогресс, ◀ ⏯ ▶ (скип), 🔂 повтор одного трека, громкость
   • громкость музыки отдельная от звуков (SFX)
   • автозапуск — с первого касания (браузеры не дают раньше)
   API: play/pause (от пользователя), suspend(reason)/resume(reason)
        (временная тишина: комната отдыха, катсцены, свёрнутая вкладка)
   ═══════════════════════════════════════════════════════════════ */

const MusicManager = (() => {
  'use strict';

  const PLAYLIST = [
    { title: 'Before the sun breaks',     src: 'sounds/music/before_the_sun_breaks.mp3' },
    { title: 'Clockwork target practice', src: 'sounds/music/clockwork_target_practice.mp3' },
    { title: 'Last second override',      src: 'sounds/music/last_second_override.mp3' },
    { title: 'Locked in the core',        src: 'sounds/music/locked_in_the_core.mp3' },
    { title: 'Midwinter ballistics',      src: 'sounds/music/midwinter_ballistics.mp3' },
    { title: 'Point of impact',           src: 'sounds/music/point_of_impact.mp3' },
    {title: 'Target practice blitz',
      src: 'sounds/music/target_practice_blitz.mp3'
    },
    {title: 'Tactical Overdrive',
      src: 'sounds/music/tactical_overdrive.mp3'
    }
  ];

  const player = new Audio();
  player.preload = 'metadata';

  const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };

  let idx        = Math.min(PLAYLIST.length - 1, Math.max(0, parseInt(Storage.get('music_track', '0'), 10) || 0));
  let repeatOne  = Storage.get('music_repeat', '0') === '1';
  let userPaused = Storage.get('music_paused', '0') === '1';
  const holds    = new Set();          // причины временной тишины
  let unlocked   = false;              // был ли жест пользователя
  let errStreak  = 0;

  player.volume = Math.min(1, Math.max(0, num(Storage.get('music_volume'), 0.2)));
  player.loop = repeatOne;

  const fmt = s => {
    if (!Number.isFinite(s) || s < 0) return '0:00';
    s = Math.floor(s);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  const wantPlay = () => !userPaused && holds.size === 0;
  const isPlaying = () => !player.paused && !player.ended;

  /* ─── Загрузка / воспроизведение ─── */
  function load(i){
    idx = (i + PLAYLIST.length) % PLAYLIST.length;
    player.src = PLAYLIST[idx].src;
    Storage.set('music_track', idx);
    setMediaSession();
    render();
  }

  function sync(){
    if (wantPlay() && unlocked){
      if (!player.src) load(idx);
      const p = player.play();
      if (p && p.catch) p.catch(() => { unlocked = false; armUnlock(); });
    } else if (!player.paused){
      player.pause();
    }
    render();
  }

  /* ─── Разблокировка автоплея первым касанием ─── */
  const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'];
  function onGesture(){
    unlocked = true;
    UNLOCK_EVENTS.forEach(e => document.removeEventListener(e, onGesture, true));
    sync();
  }
  function armUnlock(){
    UNLOCK_EVENTS.forEach(e => document.addEventListener(e, onGesture, true));
  }

  /* ─── Управление ─── */
  function next(){ load(idx + 1); sync(); }
  function prev(){
    /* как в обычных плеерах: после 3 сек — в начало трека, иначе предыдущий */
    if (player.currentTime > 3){ player.currentTime = 0; render(); return; }
    load(idx - 1); sync();
  }
  function toggle(){
    userPaused = wantPlay() ? true : false;
    if (!userPaused && holds.size) { /* пользователь жмёт play, а висит временная пауза — играем */ holds.clear(); }
    Storage.set('music_paused', userPaused ? '1' : '0');
    unlocked = true;                     // это и есть жест
    sync();
  }
  function play(){ userPaused = false; Storage.set('music_paused', '0'); unlocked = true; sync(); }
  function pause(){ userPaused = true; Storage.set('music_paused', '1'); sync(); }

  function suspend(reason){ holds.add(reason || 'x'); sync(); }
  function resume(reason){ holds.delete(reason || 'x'); sync(); }

  function toggleRepeat(){
    repeatOne = !repeatOne;
    player.loop = repeatOne;
    Storage.set('music_repeat', repeatOne ? '1' : '0');
    render();
    return repeatOne;
  }

  function setVolume(v){                 // v: 0..100
    player.volume = Math.min(1, Math.max(0, v / 100));
    Storage.set('music_volume', player.volume);
    render();
  }

  function seek(frac){
    if (Number.isFinite(player.duration)) player.currentTime = player.duration * Math.min(1, Math.max(0, frac));
    render();
  }

  /* ─── События плеера ─── */
  player.addEventListener('ended', () => { if (!repeatOne) next(); });
  player.addEventListener('playing', () => { errStreak = 0; render(); });
  player.addEventListener('pause', render);
  player.addEventListener('loadedmetadata', render);
  player.addEventListener('timeupdate', renderProgress);
  player.addEventListener('error', () => {
    /* битый файл — пропускаем, но не крутимся вечно, если не грузится ничего */
    if (++errStreak <= PLAYLIST.length) { load(idx + 1); sync(); }
  });

  /* Свернули игру / вкладку — музыку глушим, вернулись — продолжаем */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend('hidden'); else resume('hidden');
  });

  /* ─── Системные кнопки (шторка уведомлений / наушники) ─── */
  function setMediaSession(){
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: PLAYLIST[idx].title, artist: 'Тир', album: 'Саундтрек' });
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.setActionHandler('nexttrack', next);
      navigator.mediaSession.setActionHandler('previoustrack', prev);
    } catch(e){}
  }

  /* ═══════════════════════════════════════════════════════════════
     ВИДЖЕТ
     ═══════════════════════════════════════════════════════════════ */
  const WIDGET_HTML = `
    <div class="mw-head">
      <span class="mw-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <div class="mw-info">
        <div class="mw-label">🎵 Сейчас играет</div>
        <div class="mw-title music-track-title">—</div>
      </div>
      <span class="mw-num">1/1</span>
    </div>
    <div class="mw-bar" data-mw="bar"><div class="mw-fill"></div></div>
    <div class="mw-time"><span data-mw="cur">0:00</span><span data-mw="dur">0:00</span></div>
    <div class="mw-ctrl">
      <button type="button" class="mw-btn" data-mw="prev"   aria-label="Предыдущий">⏮</button>
      <button type="button" class="mw-btn mw-main" data-mw="toggle" aria-label="Пауза/играть">▶</button>
      <button type="button" class="mw-btn" data-mw="next"   aria-label="Следующий">⏭</button>
      <button type="button" class="mw-btn music-repeat-btn" data-mw="repeat" aria-label="Повтор трека">🔂</button>
    </div>
    <div class="vol-row mw-vol">
      <span class="mw-vico" data-mw="vico">🔉</span>
      <input type="range" min="0" max="100" value="20" data-mw="vol">
      <span class="vol-val" data-mw="volval">20%</span>
    </div>`;

  const widgets = [];

  function mount(){
    document.querySelectorAll('.music-widget').forEach(el => {
      if (el.__mw) return;
      el.__mw = true;
      el.innerHTML = WIDGET_HTML;
      const q = k => el.querySelector('[data-mw="' + k + '"]');
      const w = {
        el, fill: el.querySelector('.mw-fill'), cur: q('cur'), dur: q('dur'),
        toggle: q('toggle'), repeat: q('repeat'), vol: q('vol'), volval: q('volval'),
        vico: q('vico'), num: el.querySelector('.mw-num'), title: el.querySelector('.mw-title')
      };
      q('prev').onclick = prev;
      q('next').onclick = next;
      w.toggle.onclick = toggle;
      w.repeat.onclick = toggleRepeat;
      w.vol.oninput = () => setVolume(parseInt(w.vol.value, 10));
      w.vico.onclick = () => setVolume(player.volume > 0 ? 0 : 20);

      /* перемотка по полоске (указатель + перетаскивание) */
      const bar = q('bar');
      const fromEvent = e => { const r = bar.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); };
      let drag = false;
      bar.addEventListener('pointerdown', e => { drag = true; bar.setPointerCapture(e.pointerId); fromEvent(e); });
      bar.addEventListener('pointermove', e => { if (drag) fromEvent(e); });
      bar.addEventListener('pointerup',   () => { drag = false; });
      bar.addEventListener('pointercancel', () => { drag = false; });

      widgets.push(w);
    });
  }

  function renderProgress(){
    const d = player.duration, c = player.currentTime;
    const pct = Number.isFinite(d) && d > 0 ? (c / d) * 100 : 0;
    widgets.forEach(w => {
      w.fill.style.width = pct + '%';
      w.cur.textContent = fmt(c);
      w.dur.textContent = fmt(d);
    });
  }

  function render(){
    const playing = isPlaying() && wantPlay();
    const v = Math.round(player.volume * 100);
    widgets.forEach(w => {
      w.title.textContent = PLAYLIST[idx].title;
      w.num.textContent = (idx + 1) + '/' + PLAYLIST.length;
      w.toggle.textContent = playing ? '⏸' : '▶';
      w.el.classList.toggle('is-playing', playing);
      w.el.classList.toggle('is-muted', userPaused);
      w.repeat.classList.toggle('active', repeatOne);
      w.repeat.setAttribute('aria-pressed', repeatOne ? 'true' : 'false');
      if (document.activeElement !== w.vol) w.vol.value = v;
      w.volval.textContent = v + '%';
      w.vico.textContent = v === 0 ? '🔇' : v < 40 ? '🔈' : '🔉';
    });
    /* старая разметка: просто название трека / кнопка повтора */
    document.querySelectorAll('.music-track-title').forEach(el => {
      if (!el.closest('.music-widget')) el.textContent = PLAYLIST[idx].title;
    });
    renderProgress();
  }

  /* ─── Старт ─── */
  function init(){
    mount();
    load(idx);
    armUnlock();
    /* вдруг автоплей разрешён (Telegram, уже был жест на странице) */
    unlocked = true;
    const p = wantPlay() ? player.play() : null;
    if (p && p.catch) p.catch(() => { unlocked = false; });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return {
    play, pause, toggle, next, prev, suspend, resume,
    toggleRepeat, setVolume, mount, render,
    getRepeat: () => repeatOne,
    getVolume: () => player.volume * 100,
    current: () => PLAYLIST[idx],
    isPlaying
  };
})();

window.MusicManager = MusicManager;
