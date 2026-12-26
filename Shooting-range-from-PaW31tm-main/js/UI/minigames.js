/* ═══════════════════════════════════════════════════════════════
   MINIGAMES — экран «Мини-игры» + реестр
   Новая мини-игра = один вызов Minigames.register({...}) в любом файле.
   Поля:
     id      — уникальный id
     name    — название
     icon    — эмодзи
     desc    — короткое описание
     reward  — (необязательно) строка награды, показывается золотом
     lock    — (необязательно) строка причины блокировки; если есть — карточка серая
     start() — запуск (вызывается по тапу на незаблокированную карточку)
   Положить: js/UI/minigames.js  (подключить ПОСЛЕ menu.js)
   ═══════════════════════════════════════════════════════════════ */

/* обучение (один раз) → потом запуск мини-игры. Coach.run: 'play' — запускаем, 'menu' — выходим */
const withTutorial = (id, fn) => (typeof Coach !== 'undefined' ? Coach.run(id) : Promise.resolve('play')).then(r => { if (r === 'play') fn(); });

const Minigames = (() => {

  const list = [];


  function esc(v){
    return String(v == null ? '' : v).replace(/[&<>"']/g,
      c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }

  function register(game){
    if (!game || !game.id) return;
    const i = list.findIndex(g => g.id === game.id);
    if (i >= 0) list[i] = game; else list.push(game);
  }

  function render(){
    const box = document.getElementById('mgList');
    if (!box) return;

    if (!list.length){
      box.innerHTML = '<div class="shop-empty">Скоро здесь появятся мини-игры</div>';
      return;
    }

    box.innerHTML = list.map(g => `
      <button type="button" class="mg-card${g.lock ? ' locked' : ''}" data-id="${esc(g.id)}"${g.lock ? ' disabled' : ''}>
        <span class="mg-ico">${g.icon || '🎮'}</span>
        <span class="mg-txt">
          <b>${esc(g.name)}</b>
          <small>${esc(g.lock || g.desc || '')}</small>
          ${(!g.lock && g.reward) ? '<em>🎁 ' + esc(g.reward) + '</em>' : ''}
          ${(!g.lock && typeof Coach !== 'undefined' && Coach.has(g.id)) ? '<span class="mg-help" data-help="' + esc(g.id) + '">❓ Как играть</span>' : ''}
        </span>
      </button>`).join('');

    box.querySelectorAll('.mg-help').forEach(h => {
      h.onclick = e => {
        e.stopPropagation();
        const g = list.find(x => x.id === h.dataset.help);
        if (g && typeof g.start === 'function'){ Coach.replay(g.id); g.start(); }
      };
    });

    box.querySelectorAll('.mg-card:not(.locked)').forEach(btn => {
      btn.onclick = () => {
        const g = list.find(x => x.id === btn.dataset.id);
        if (g && typeof g.start === 'function') g.start();
      };
    });
  }

  return { register, render, list: () => list.slice() };
})();

/* ─── Список мини-игр (добавляй сюда или в отдельные файлы) ─── */

if (typeof AfkRoom !== 'undefined') Minigames.register({
  id: 'afk',
  name: 'Комната Отдыха',
  icon: '📻',
  desc: 'Уютная комната и радио',
  start: () => {
      if (typeof AfkRoom !== 'undefined') {
          AfkRoom.open();
          // Скрываем меню, чтобы оно не мешало
          document.getElementById('screenMinigames').classList.add('hidden');
          document.getElementById('screenMain').classList.add('hidden');
      } else {
          alert('Ошибка: AfkRoom не загружен!');
      }
      /* подсказки поверх комнаты (один раз) */
      if (typeof Coach !== 'undefined') Coach.run('afk');
  }
});

Minigames.register({
  id: 'night',
  name: 'Ночная смена',
  icon: '🌑',
  desc: 'Бой в окопе. Стреляй, пригибайся, не дай гранате до себя добраться. Дожить до рассвета.',
  reward: 'фон «Ночь»',
  start(){ withTutorial('night', () => NightShift.start()); }
});

if (typeof ShulerUI !== 'undefined') Minigames.register({
  id: 'shuler',
  name: 'Карточный Шулер',
  icon: '🃏',
  desc: 'Сыграй с Дьяволом на свою душу. Или монеты.',
  start: () => {
      // Скрываем меню
      document.getElementById('screenMinigames').classList.add('hidden');
      // Запускаем игру
      ShulerUI.init('shuler-container', 'easy');
      // Подсказки поверх стола (один раз)
      if (typeof Coach !== 'undefined') Coach.run('shuler');
  }
});

if (typeof AZ5 !== 'undefined') Minigames.register({
  id: 'az5',
  name: 'AZ-5',
  icon: '☢️',
  desc: 'Зачем ты туда полез?!',
  start: () => {
    const sm = document.getElementById('screenMinigames');
    const main = document.getElementById('screenMain');
    const ov = document.getElementById('az5-overlay');
    const modal = document.getElementById('alpha-modal');
    if (sm) sm.classList.add('hidden');
    if (main) main.classList.add('hidden');
    if (ov) ov.classList.remove('hidden');
    if (modal) modal.classList.remove('active');
    if (window._az5AlphaTerminal && window._az5AlphaTerminal.destroy){
      try { window._az5AlphaTerminal.destroy(); } catch(e){}
    }
    window._az5AlphaTerminal = null;
    window._az5AlphaResultSent = false;
    AZ5.play(ov).then(() => {
      if (window._az5AlphaTerminal && window._az5AlphaTerminal.stopAudio){
        try { window._az5AlphaTerminal.stopAudio(); } catch(e){}
      }
      if (modal) modal.classList.remove('active');
      if (ov) ov.classList.add('hidden');
      if (sm) sm.classList.remove('hidden');
      if (main) main.classList.remove('hidden');
    });
    /* обучение поверх игры (один раз; можно повторить через «❓ Как играть») */
    if (typeof Coach !== 'undefined') Coach.run('az5');
  }
});

Minigames.register({
  id: 'boss',
  name: 'Боссы',
  icon: '👹',
  lock: '🔒 Версия 0.14.0–0.16.0'
});
