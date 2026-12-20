/* ═══════════════════════════════════════════════════════════════
   DEADEYE MUSIC — альбомная библиотека
   Радио AFK-комнаты не затрагивается.
   ═══════════════════════════════════════════════════════════════ */

const MusicManager = (() => {
  'use strict';

  const ALBUMS = [
    { id: 'calm', title: 'Спокойная', subtitle: 'Для отдыха и передышки', art: 'calm', tracks: [
      {title: 'Twiligiht in the pale garden',
        src: 'sounds/music/twilight_in_the_pale_garden.mp3'
      },
      {title: 'Beneath two moons',
        src: 'sounds/music/beneath_two_moons.mp3'
      },
      {title: 'Tracing the waterline',
        src: 'sounds/music/tracing_the_waterline.mp3'
      }
    ] },
    
    { id: 'dubstep', title: 'Энергичная', subtitle: 'Энергия, скорость и драйв', art: 'dubstep', tracks: [
      { title: 'Before the sun breaks', src: 'sounds/music/before_the_sun_breaks.mp3' },
      { title: 'Clockwork target practice', src: 'sounds/music/clockwork_target_practice.mp3' },
      { title: 'Last second override', src: 'sounds/music/last_second_override.mp3' },
      { title: 'Locked in the core', src: 'sounds/music/locked_in_the_core.mp3' },
      { title: 'Midwinter ballistics', src: 'sounds/music/midwinter_ballistics.mp3' },
      { title: 'Point of impact', src: 'sounds/music/point_of_impact.mp3' },
      { title: 'Target practice blitz', src: 'sounds/music/target_practice_blitz.mp3' },
      { title: 'Tactical Overdrive', src: 'sounds/music/tactical_overdrive.mp3' },
      {title: 'Velocity threshold',
        src: 'sounds/music/velocity_threshold.mp3'
      }
    ] },

    { id: 'winter', title: 'Зимний', subtitle: 'Снег, мороз и тихий вечер', art: 'winter', mark: 'WINTER', tracks: [
      {title: 'Midnight at the hearth',
      src: 'sounds/music/midnight_at_the_hearth.mp3'
      },
      {title: 'Zero Kelvin geometry',
        src: 'sounds/music/zero_kelvin_geometry.mp3'
      },
      {title:'Where the winter sleeps',
        src: 'sounds/music/where_the_winter_sleeps.mp3'
      },
      {title: 'Snowfall on the hearth',
        src: 'sounds/music/snowfall_on_the_hearth.mp3'
      }
    ] }
  ];
  const ALL_ID = 'all';
  const player = new Audio();
  player.preload = 'metadata';

  const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
  const savedAlbum = Storage.get('music_album', ALL_ID);
  let albumId = [ALL_ID, ...ALBUMS.map(a => a.id)].includes(savedAlbum) ? savedAlbum : ALL_ID;
  const allTracks = () => ALBUMS.flatMap(a => a.tracks.map((t, i) => ({ ...t, albumId: a.id, albumTitle: a.title, albumTrackIndex: i })));
  const tracksFor = id => id === ALL_ID ? allTracks() : allTracks().filter(t => t.albumId === id);
  let playlist = tracksFor(albumId);
  let idx = Math.max(0, parseInt(Storage.get('music_track', '0'), 10) || 0);
  idx = playlist.length ? Math.min(idx, playlist.length - 1) : 0;
  let repeatOne = Storage.get('music_repeat', '0') === '1';
  let userPaused = Storage.get('music_paused', '0') === '1';
  const holds = new Set();
  let unlocked = false;
  let errStreak = 0;
  player.volume = Math.min(1, Math.max(0, num(Storage.get('music_volume'), 0.2)));
  player.loop = repeatOne;

  const fmt = s => {
    if (!Number.isFinite(s) || s < 0) return '0:00';
    s = Math.floor(s);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const wantPlay = () => !userPaused && holds.size === 0;
  const isPlaying = () => !player.paused && !player.ended;
  const currentTrack = () => playlist[idx] || null;
  const currentAlbum = () => albumId === ALL_ID ? null : ALBUMS.find(a => a.id === albumId);
  const albumName = () => currentAlbum()?.title || 'Вся музыка';

  function setMediaSession() {
    const t = currentTrack();
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined' || !t) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: 'Deadeye', album: t.albumTitle });
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.setActionHandler('nexttrack', next);
      navigator.mediaSession.setActionHandler('previoustrack', prev);
    } catch (e) {}
  }
  function load(i, autoplay = false) {
    if (!playlist.length) {
      player.pause(); player.removeAttribute('src'); player.load(); idx = 0; render(); return;
    }
    idx = (i + playlist.length) % playlist.length;
    player.src = playlist[idx].src;
    Storage.set('music_track', idx);
    setMediaSession(); render();
    if (autoplay) sync();
  }
  function sync() {
    if (wantPlay() && unlocked && playlist.length) {
      if (!player.src) load(idx);
      const p = player.play();
      if (p && p.catch) p.catch(() => { unlocked = false; armUnlock(); });
    } else if (!player.paused) player.pause();
    render();
  }
  const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'];
  function onGesture() {
    unlocked = true;
    UNLOCK_EVENTS.forEach(e => document.removeEventListener(e, onGesture, true));
    sync();
  }
  function armUnlock() { UNLOCK_EVENTS.forEach(e => document.addEventListener(e, onGesture, true)); }
  function next() { if (playlist.length) load(idx + 1, true); }
  function prev() {
    if (!playlist.length) return;
    if (player.currentTime > 3) { player.currentTime = 0; render(); return; }
    load(idx - 1, true);
  }
  function toggle() {
    userPaused = wantPlay();
    if (!userPaused && holds.size) holds.clear();
    Storage.set('music_paused', userPaused ? '1' : '0');
    unlocked = true; sync();
  }
  function play() { if (!playlist.length) return; userPaused = false; Storage.set('music_paused', '0'); unlocked = true; sync(); }
  function pause() { userPaused = true; Storage.set('music_paused', '1'); sync(); }
  function suspend(reason) { holds.add(reason || 'x'); sync(); }
  function resume(reason) { holds.delete(reason || 'x'); sync(); }
  function toggleRepeat() { repeatOne = !repeatOne; player.loop = repeatOne; Storage.set('music_repeat', repeatOne ? '1' : '0'); render(); return repeatOne; }
  function setVolume(v) { player.volume = Math.min(1, Math.max(0, v / 100)); Storage.set('music_volume', player.volume); render(); }
  function seek(frac) { if (Number.isFinite(player.duration)) player.currentTime = player.duration * Math.min(1, Math.max(0, frac)); render(); }

  function selectAlbum(id) {
    if (id !== ALL_ID && !ALBUMS.some(a => a.id === id)) return;
    const wasPlaying = isPlaying() && wantPlay();
    albumId = id; playlist = tracksFor(id); idx = 0; errStreak = 0;
    Storage.set('music_album', albumId); Storage.set('music_track', '0');
    if (!playlist.length) {
      player.pause(); player.removeAttribute('src'); player.load();
    } else {
      load(0);
      if (wasPlaying || !userPaused) { unlocked = true; sync(); }
    }
    render();
  }
  function selectTrack(n) {
    n = Number.parseInt(n, 10);
    if (!Number.isInteger(n) || n < 0 || n >= playlist.length) return;
    load(n, true);
  }

  player.addEventListener('ended', () => { if (!repeatOne) next(); });
  player.addEventListener('playing', () => { errStreak = 0; render(); });
  player.addEventListener('pause', render);
  player.addEventListener('loadedmetadata', render);
  player.addEventListener('timeupdate', renderProgress);
  player.addEventListener('error', () => { if (playlist.length && ++errStreak <= playlist.length) load(idx + 1, true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend('hidden'); else resume('hidden'); });

  const WIDGET_HTML = `
    <div class="mw-head">
      <span class="mw-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <div class="mw-info">
        <div class="mw-label">🎵 Сейчас играет</div>
        <div class="mw-title music-track-title" data-mw="title">—</div>
      </div>
      <span class="mw-num" data-mw="num">1/8</span>
      <button type="button" class="mw-library" data-mw="openLibrary" aria-label="Музыкальная библиотека" title="Музыкальная библиотека">▤</button>
    </div>
    <div class="mw-bar" data-mw="bar"><div class="mw-fill"></div></div>
    <div class="mw-time"><span data-mw="cur">0:00</span><span data-mw="dur">0:00</span></div>
    <div class="mw-ctrl">
      <button type="button" class="mw-btn" data-mw="prev" aria-label="Предыдущий">⏮</button>
      <button type="button" class="mw-btn mw-main" data-mw="toggle" aria-label="Пауза/играть">▶</button>
      <button type="button" class="mw-btn" data-mw="next" aria-label="Следующий">⏭</button>
      <button type="button" class="mw-btn music-repeat-btn" data-mw="repeat" aria-label="Повтор трека">🔂</button>
    </div>
    <div class="vol-row mw-vol">
      <span class="mw-vico" data-mw="vico">🔉</span>
      <input type="range" min="0" max="100" value="20" data-mw="vol">
      <span class="vol-val" data-mw="volval">20%</span>
    </div>`;

  const PICKER_HTML = `
    <div class="dm-picker-backdrop" data-mw="backdrop">
      <section class="dm-picker-dialog" role="dialog" aria-modal="true" aria-label="Музыкальная библиотека">
        <header class="dm-picker-header"><div><div class="dm-kicker">DEADEYE AUDIO</div><b>Музыкальная библиотека</b></div><button type="button" class="dm-picker-close" data-mw="closePicker" aria-label="Закрыть">×</button></header>
        <section class="dm-library-view" data-mw="libraryView">
          <div class="dm-section-head"><span>Ваша библиотека</span><span class="dm-section-note">АЛЬБОМЫ</span></div>
          <div class="dm-album-grid" data-mw="albumGrid"></div>
          <button class="dm-all-card" type="button" data-mw="allAlbum"><span class="dm-all-icon">▤</span><span class="dm-all-copy"><b>Вся музыка</b><small>Все композиции из библиотеки</small></span><span class="dm-chevron">›</span></button>
        </section>
        <section class="dm-album-view" data-mw="albumView" hidden>
          <button class="dm-back" type="button" data-mw="back">‹ <span>Библиотека</span></button>
          <div class="dm-album-hero"><div class="dm-cover dm-cover-large" data-mw="heroCover"><span class="dm-cover-mark">DE</span><span class="dm-cover-orbit"></span></div><div class="dm-hero-copy"><span class="dm-eyebrow">АЛЬБОМ</span><h4 data-mw="heroTitle">—</h4><p data-mw="heroSub">—</p><span class="dm-track-count" data-mw="heroCount">0 композиций</span></div></div>
          <div class="dm-album-actions"><button class="dm-play-album" type="button" data-mw="playAlbum">▶ <span>Слушать</span></button><span class="dm-album-hint" data-mw="albumHint"></span></div>
          <div class="dm-track-list" data-mw="trackList"></div>
        </section>
      </section>
    </div>`;

  const widgets = [];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  function albumCard(album) {
    const count = album.tracks.length;
    return `<button type="button" class="dm-album-card" data-album="${album.id}">
      <span class="dm-cover dm-cover-${album.art}"><span class="dm-cover-mark">${esc(album.mark || (album.id === 'calm' ? 'CALM' : 'BASS'))}</span><span class="dm-cover-orbit"></span><span class="dm-cover-caption">DEADEYE<br>COLLECTION</span></span>
      <span class="dm-card-title">${esc(album.title)}</span><span class="dm-card-meta">${count ? count + ' композиций' : 'Скоро появится'}</span>
    </button>`;
  }
  function mount() {
    document.querySelectorAll('.music-widget').forEach(el => {
      if (el.__mw) return;
      el.__mw = true; el.innerHTML = WIDGET_HTML;
      const q = k => el.querySelector(`[data-mw="${k}"]`);
      const modal = document.createElement('div');
      modal.className = 'dm-picker-root'; modal.innerHTML = PICKER_HTML;
      document.body.appendChild(modal);
      const mq = k => modal.querySelector(`[data-mw="${k}"]`);
      const w = {
        el, modal, libraryView:mq('libraryView'), albumView:mq('albumView'), albumGrid:mq('albumGrid'),
        heroCover:mq('heroCover'), heroTitle:mq('heroTitle'), heroSub:mq('heroSub'), heroCount:mq('heroCount'),
        albumHint:mq('albumHint'), trackList:mq('trackList'),
        fill:el.querySelector('.mw-fill'), bar:q('bar'), cur:q('cur'), dur:q('dur'),
        title:q('title'), num:q('num'), toggle:q('toggle'), repeat:q('repeat'), vol:q('vol'), volval:q('volval'), vico:q('vico')
      };
      w.albumGrid.innerHTML = ALBUMS.map(albumCard).join('');
      w.albumGrid.addEventListener('click', e => { const card=e.target.closest('[data-album]'); if(card) openAlbum(card.dataset.album, w); });
      q('openLibrary').onclick = () => openLibrary(w);
      mq('closePicker').onclick = () => closePicker(w);
      mq('backdrop').addEventListener('click', e => { if(e.target === mq('backdrop')) closePicker(w); });
      mq('allAlbum').onclick = () => openAlbum(ALL_ID, w);
      mq('back').onclick = () => { w.libraryView.hidden=false; w.albumView.hidden=true; };
      mq('playAlbum').onclick = () => {
        if (albumId !== (w.albumView.dataset.album || ALL_ID)) selectAlbum(w.albumView.dataset.album || ALL_ID);
        if (playlist.length) play();
        closePicker(w);
      };
      w.trackList.addEventListener('click', e => { const row=e.target.closest('[data-track]'); if(row){ selectTrack(row.dataset.track); closePicker(w); } });
      q('prev').onclick = prev; q('next').onclick = next; w.toggle.onclick = toggle; w.repeat.onclick = toggleRepeat;
      w.vol.oninput = () => setVolume(parseInt(w.vol.value,10));
      w.vico.onclick = () => setVolume(player.volume > 0 ? 0 : 20);
      const seekFrom = e => { const r=w.bar.getBoundingClientRect(); if(r.width) seek((e.clientX-r.left)/r.width); };
      let drag=false;
      w.bar.addEventListener('pointerdown', e => { if(!playlist.length || !Number.isFinite(player.duration)) return; drag=true; w.bar.setPointerCapture(e.pointerId); seekFrom(e); });
      w.bar.addEventListener('pointermove', e => { if(drag) seekFrom(e); });
      w.bar.addEventListener('pointerup', () => { drag=false; });
      w.bar.addEventListener('pointercancel', () => { drag=false; });
      widgets.push(w); renderWidget(w);
    });
    document.addEventListener('keydown', e => { if(e.key === 'Escape') widgets.forEach(closePicker); });
  }
  function openLibrary(w) {
    w.libraryView.hidden=false; w.albumView.hidden=true;
    w.modal.classList.add('is-open'); document.body.classList.add('dm-picker-open');
  }
  function closePicker(w) {
    if(!w) return;
    w.modal.classList.remove('is-open');
    if(!widgets.some(item => item.modal.classList.contains('is-open'))) document.body.classList.remove('dm-picker-open');
  }
  function openAlbum(id, sourceWidget) {
    const album = id === ALL_ID ? { id:ALL_ID, title:'Вся музыка', subtitle:'Все композиции из библиотеки', art:'all', tracks:allTracks() } : ALBUMS.find(a => a.id === id);
    if (!album) return;
    (sourceWidget ? [sourceWidget] : widgets).forEach(w => {
      w.modal.classList.add('is-open'); w.libraryView.hidden=true; w.albumView.hidden=false; w.albumView.dataset.album=id;
      w.heroTitle.textContent=album.title; w.heroSub.textContent=album.subtitle;
      w.heroCount.textContent=`${album.tracks.length} ${album.tracks.length === 1 ? 'композиция' : 'композиций'}`;
      w.heroCover.className=`dm-cover dm-cover-large dm-cover-${album.art}`;
      const hm = w.heroCover.querySelector('.dm-cover-mark');
      if (hm) hm.textContent = album.mark || (album.id === 'calm' ? 'CALM' : 'BASS');
      w.albumHint.textContent=album.tracks.length ? 'Выберите трек или запустите альбом целиком' : 'В этом альбоме пока нет музыки';
      w.trackList.innerHTML=album.tracks.length ? album.tracks.map((t,i)=>{
        const active=currentTrack() && currentTrack().title===t.title;
        return `<button type="button" class="dm-track-row${active?' is-current':''}" data-track="${i}"><span class="dm-track-index">${String(i+1).padStart(2,'0')}</span><span class="dm-track-symbol">♫</span><span class="dm-track-name">${esc(t.title)}</span><span class="dm-track-state">${active && isPlaying()?'♫':'···'}</span></button>`;
      }).join('') : '<div class="dm-empty-state"><span>♫</span><b>Альбом пока пуст</b><small>Композиции появятся здесь позже</small></div>';
    });
    document.body.classList.add('dm-picker-open');
    if(albumId !== id) selectAlbum(id);
  }
  function renderWidget(w) {
    const t = currentTrack();
    const playing = isPlaying() && wantPlay();
    const volume = Math.round(player.volume * 100);
    w.title.textContent = t ? t.title : 'Нет композиции';
    w.num.textContent = playlist.length ? `${idx + 1}/${playlist.length}` : '0/0';
    w.toggle.textContent = playing ? 'Ⅱ' : '▶';
    w.el.classList.toggle('is-playing', playing);
    w.el.classList.toggle('is-muted', userPaused);
    w.repeat.classList.toggle('active', repeatOne);
    w.repeat.setAttribute('aria-pressed', repeatOne ? 'true' : 'false');
    if (document.activeElement !== w.vol) w.vol.value = volume;
    w.volval.textContent = `${volume}%`;
    w.vico.textContent = volume === 0 ? '🔇' : volume < 40 ? '🔈' : '🔉';
    const d = player.duration, c = player.currentTime;
    const pct = Number.isFinite(d) && d > 0 ? c / d * 100 : 0;
    w.fill.style.width = pct + '%';
    w.cur.textContent = fmt(c);
    w.dur.textContent = fmt(d);
    const opened = w.albumView.dataset.album;
    if (w.modal.classList.contains('is-open') && !w.albumView.hidden && opened) {
      const rows = w.trackList.querySelectorAll('.dm-track-row');
      const list = opened === ALL_ID ? allTracks() : tracksFor(opened);
      rows.forEach((row, i) => {
        const selected = list[i] && t && list[i].title === t.title;
        row.classList.toggle('is-current', !!selected);
        const state = row.querySelector('.dm-track-state');
        if (state) state.textContent = selected && playing ? '♫' : '···';
      });
    }
  }
  function renderProgress() { widgets.forEach(w => renderWidget(w)); }
  function render() { widgets.forEach(w => renderWidget(w)); }
  function init() { mount(); if (playlist.length) load(idx); else render(); armUnlock(); unlocked = true; const p = wantPlay() && playlist.length ? player.play() : null; if (p && p.catch) p.catch(() => { unlocked = false; }); render(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  return { play, pause, toggle, next, prev, suspend, resume, toggleRepeat, setVolume, mount, render, selectAlbum, selectTrack,
    getRepeat:() => repeatOne, getVolume:() => player.volume*100, current:currentTrack, currentAlbum:() => albumId, isPlaying };
})();
window.MusicManager = MusicManager;
