/* ═══════════════════════════════════════════════════════════════
   TUTORIAL — обучение для всех режимов (слайды перед стартом)
   ───────────────────────────────────────────────────────────────
   • Tutorial.show(id, {force}) → Promise. Первый раз показывает
     слайды и запоминает (Storage 'tut_<id>'); потом сразу resolve().
     force:true — показать снова (кнопки «❓ Как играть»).
   • Темы: normal, infinite, night, shuler, afk. Новая тема =
     одна запись в TOPICS ниже.
   • Кнопки «❓ Как играть» подключаются сами: на экране подготовки
     (#pregameHelp), на паузе (#pauseHelp), в списке мини-игр.
   Подключать ПОСЛЕ storage.js (можно рядом с minigames.js).
   Положить: js/UI/tutorial.js  + styles/tutorial.css
   ═══════════════════════════════════════════════════════════════ */

const Tutorial = (() => {

  const TOPICS = {
    normal: { title: 'Как играть', slides: [
      { ico: '🎯', h: 'Цель', t: 'Набери <b>10 000 очков</b>. Мишени появляются на трёх линиях — чем дальше забег, тем быстрее и хитрее они становятся.' },
      { ico: '👆', h: 'Управление', t: 'Води пальцем (или мышью) по полю — ствол следует за ним. Кнопка <b>ВЫСТРЕЛ</b> стреляет (на ПК — <b>Пробел</b>). Одной рукой целишься, другой жмёшь.' },
      { ico: '🔥', h: 'Комбо', t: 'Каждое попадание подряд поднимает <b>множитель очков</b>. Промах сбрасывает комбо — не пали наугад.' },
      { ico: '🎪', h: 'Мишени', t: '<b>Быстрые</b> бегают по линии. <b>Бронированные</b> держат 2 попадания. <b>Манёвренные</b> перед прыжком на другую линию дёргаются — успей выстрелить. <b>Золотые</b> дают много очков.' },
      { ico: '⚡', h: 'Ульта', t: 'Попадания заряжают <b>ULT</b> (у Classic — 5 попаданий). Кнопка <b>ULT</b> или клавиша <b>E</b>. Другие ульты выбираются на экране подготовки.' },
      { ico: '⏸', h: 'Пауза и бонусы', t: 'Кнопка ⏸ вверху поля ставит игру на паузу. На экране подготовки есть <b>лазерный указатель</b> и <b>реализм</b> — они меняют очки. Это окно можно открыть снова: «❓ Как играть».' }
    ]},
    infinite: { title: 'Бесконечный режим', slides: [
      { ico: '♾', h: 'Без финиша', t: 'Победы по очкам нет — играй, пока не кончатся промахи. Цель — побить свой рекорд.' },
      { ico: '❌', h: '8 промахов', t: 'Каждый выстрел мимо — это промах (счётчик вверху). На <b>8/8</b> забег заканчивается. Промах ещё и сбрасывает комбо.' },
      { ico: '🏆', h: 'Рекорд', t: 'Когда очки обгоняют твой личный рекорд, счёт загорается золотым. Целься аккуратно и держи комбо.' }
    ]},
    night: { title: 'Ночная смена', slides: [
      { ico: '🌙', h: 'Цель', t: 'Продержись <b>5 минут до рассвета</b>. У тебя 100 ХП, враги стреляют по тебе из темноты. Мишеней нет — только солдаты.' },
      { ico: '🔦', h: 'Темнота', t: 'Видно только вокруг прицела, пуль и вспышек. Стреляй — выстрел подсвечивает местность. С каждой минутой светлеет.' },
      { ico: '⚠️', h: 'Враги', t: 'Перед выстрелом враг <b>краснеет и вспыхивает стволом</b> — это предупреждение. Бронежилет даёт +1 ХП, «бронированный» держит 2 попадания.' },
      { ico: '🥽', h: 'ПНВ', t: 'У некоторых солдат на глазах <b>4 зелёных круга</b> — это ПНВ. Они не подсвечены в темноте и не вспыхивают при стрельбе: видны только трассеры. Ищи их по линиям огня и свети по ним.' },
      { ico: '🧎', h: 'Пригнуться', t: 'Держи кнопку <b>ПРИГНУТЬСЯ</b> (на ПК — <b>C</b> или <b>↓</b>): пули летят над головой. В приседе стрелять нельзя.' },
      { ico: '💣', h: 'Гранаты', t: 'Присед от гранаты <b>не спасает</b>. Убей бросающего во время замаха — бросок сорван. Если долго не отвечать огнём, начнётся <b>давление</b>: гранаты и автоматы бьют чаще.' },
      { ico: '🎨', h: 'Краска', t: 'Краскопульт врага заляпывает экран на 5 секунд. Доживёшь до рассвета — получишь фон «Ночь».' }
    ]},
    shuler: { title: 'Карточный Шулер', slides: [
      { ico: '🃏', h: 'Цель', t: 'Сбрось все карты раньше Дилера. Играем в стиле «УНО».' },
      { ico: '👆', h: 'Ход', t: 'Нажми на карту своего цвета или с тем же числом/знаком. Нет подходящей — нажми на <b>колоду</b> и возьми карту.' },
      { ico: '✨', h: 'Особые карты', t: '<b>Пропуск</b> — соперник пропускает ход. <b>Разворот</b> — меняет направление. <b>+2</b> — соперник берёт 2 (+2 можно перебить своим +2). <b>Дикая</b> — выбираешь цвет. <b>+4</b> — цвет и 4 карты сопернику.' },
      { ico: '📣', h: 'УНО!', t: 'Когда в руке осталась <b>1 карта</b>, появится кнопка <b>УНО!</b> — нажми её.' }
    ]},
    afk: { title: 'Комната Отдыха', slides: [
      { ico: '📻', h: 'Расслабься', t: 'Здесь нет очков и монет. Радио включается само. Кнопки на нём: <b>◀ ▶</b> — станции, <b>−/+</b> — громкость, средняя — вкл/выкл.' }
    ]}
  };

  let root = null, resolver = null, topic = null, idx = 0, force = false;

  const seenKey = id => 'tut_' + id;
  const has = id => !!TOPICS[id];
  const seen = id => Storage.get(seenKey(id), '0') === '1';

  function build(){
    if (root) return;
    root = document.createElement('div');
    root.id = 'tutorial';
    root.className = 'tut hidden';
    root.innerHTML =
      '<div class="tut-card" role="dialog" aria-modal="true">' +
        '<div class="tut-top"><span class="tut-title"></span><button type="button" class="tut-skip">Пропустить</button></div>' +
        '<div class="tut-ico"></div><h3 class="tut-h"></h3><p class="tut-t"></p>' +
        '<div class="tut-dots"></div>' +
        '<div class="tut-nav"><button type="button" class="tut-prev secondary">← Назад</button><button type="button" class="tut-next">Далее →</button></div>' +
      '</div>';
    document.body.appendChild(root);
    root.querySelector('.tut-next').onclick = next;
    root.querySelector('.tut-prev').onclick = () => { if (idx > 0){ idx--; render(); } };
    root.querySelector('.tut-skip').onclick = close;
  }

  function render(){
    const s = TOPICS[topic].slides[idx], n = TOPICS[topic].slides.length;
    root.querySelector('.tut-title').textContent = TOPICS[topic].title;
    root.querySelector('.tut-ico').textContent = s.ico;
    root.querySelector('.tut-h').textContent = s.h;
    root.querySelector('.tut-t').innerHTML = s.t;
    root.querySelector('.tut-dots').innerHTML = TOPICS[topic].slides.map((_, i) => '<i' + (i === idx ? ' class="on"' : '') + '></i>').join('');
    root.querySelector('.tut-prev').style.visibility = idx > 0 ? 'visible' : 'hidden';
    root.querySelector('.tut-skip').style.visibility = idx < n - 1 ? 'visible' : 'hidden';
    root.querySelector('.tut-next').textContent = idx < n - 1 ? 'Далее →' : (force ? 'Понятно' : 'Понятно, играем!');
  }

  function next(){
    if (idx < TOPICS[topic].slides.length - 1){ idx++; render(); } else close();
  }

  function close(){
    if (!root || !topic) return;
    Storage.set(seenKey(topic), '1');
    root.classList.add('hidden');
    topic = null;
    const r = resolver; resolver = null;
    if (r) r();
  }

  function show(id, opts){
    return new Promise(resolve => {
      if (!has(id) || ((!opts || !opts.force) && seen(id))){ resolve(); return; }
      build();
      if (resolver) resolver();            // уже открыт другой — закрываем его
      resolver = resolve; topic = id; idx = 0; force = !!(opts && opts.force);
      render();
      root.classList.remove('hidden');
    });
  }

  /* «Как играть» для текущего забега */
  async function showForRun(){
    const id = window._miniGame && window._miniGame.id;
    if (id && has(id)) return show(id, { force: true });
    await show('normal', { force: true });
    if (Storage.isInfiniteMode()) await show('infinite', { force: true });
  }

  function wire(){
    const pg = document.getElementById('pregameHelp');
    if (pg) pg.onclick = async () => {
      await show('normal', { force: true });
      if (Storage.isInfiniteMode()) await show('infinite', { force: true });
    };
    const pz = document.getElementById('pauseHelp');
    if (pz) pz.onclick = showForRun;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  return { show, has, seen, showForRun, TOPICS };
})();

window.Tutorial = Tutorial;
