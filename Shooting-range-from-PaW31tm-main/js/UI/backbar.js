/* ═══════════════════════════════════════════════════════════════
   BACKBAR — липкая верхняя полоса с кнопкой «←» / «✕»
   Всегда на виду, не зависит от прокрутки. Не заменяет старую логику:
   просто «нажимает» существующую кнопку назад нужного экрана.
   Положить: js/UI/backbar.js  (подключить ПОСЛЕ about.js)
   ═══════════════════════════════════════════════════════════════ */

const BackBar = (() => {

  /* [id экрана, id его кнопки «назад», заголовок] — порядок = приоритет
     (модалки сверху, потом экраны) */
  const MAP = [
    ['promoModal',           'promoClose',              'Промокод'],
    ['feedbackModal',        'feedbackClose',           'Обратная связь'],
    ['avatarPicker',         'avatarPickerClose',       'Аватарка'],
    ['bgPicker',             'bgPickerClose',           'Фон профиля'],
    ['framePicker',          'framePickerClose',        'Рамка'],
    ['genderPicker',         'genderPickerClose',       'Пол'],
    ['pauseScreen',          'pauseResume',             'Пауза'],
    ['screenAchievements',   'backFromAch',             'Достижения'],
    ['screenProfileSettings','backFromProfileSettings', 'Настройки профиля'],
    ['screenProfile',        'backFromProfile',         'Профиль'],
    ['screenDaily',          'backFromDaily',           'Ежедневки'],
    ['screenShop',           'backFromShop',            'Магазин'],
    ['screenRating',         'backFromRating',          'Рейтинг'],
    ['screenHistory',        'backFromHistory',         'История'],
    ['screenAbout',          'backFromAbout',           'Об игре'],
    ['screenSettings',       'backFromSettings',        'Настройки'],
    ['screenMinigames', 'backFromMinigames', 'Мини-игры'],
    ['screenPreGame',        'backFromPreGame',         'Подготовка к забегу']
  ];

  /* у этих — крестик вместо стрелки */
  const MODAL = new Set(['promoModal', 'feedbackModal', 'avatarPicker', 'bgPicker', 'framePicker', 'genderPicker', 'pauseScreen']);

  const ARROW = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const CROSS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  let bar, btn, titleEl, current = null, queued = false;
  const tg = (window.Telegram && window.Telegram.WebApp) || null;

  function isShown(id){
    const el = document.getElementById(id);
    return !!el && !el.classList.contains('hidden');
  }

  function find(){
    for (const row of MAP) if (isShown(row[0])) return row;
    return null;
  }

  function update(){
    queued = false;
    const row = find();

    if (!row){
      bar.classList.remove('show');
      current = null;
      try { if (tg && tg.BackButton) tg.BackButton.hide(); } catch(e){}
      return;
    }

    if (!current || current[0] !== row[0]){
      btn.innerHTML = MODAL.has(row[0]) ? CROSS : ARROW;
      btn.setAttribute('aria-label', MODAL.has(row[0]) ? 'Закрыть' : 'Назад');
      titleEl.textContent = row[2];
    }
    current = row;
    bar.classList.add('show');
    try { if (tg && tg.BackButton) tg.BackButton.show(); } catch(e){}
  }

  function schedule(){
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  }

  function goBack(){
    if (!current) return;
    const target = document.getElementById(current[1]);
    if (target) target.click();   /* click() работает и на скрытых кнопках */
  }

  function init(){
    bar = document.createElement('div');
    bar.className = 'nav-bar';
    bar.innerHTML = '<button type="button" class="nav-back"></button><div class="nav-title"></div>';
    document.body.appendChild(bar);

    btn = bar.querySelector('.nav-back');
    titleEl = bar.querySelector('.nav-title');
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); goBack(); });

    /* следим только за классом hidden у нужных экранов */
    const mo = new MutationObserver(schedule);
    MAP.forEach(row => {
      const el = document.getElementById(row[0]);
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    });

    /* системная кнопка «назад» Telegram делает то же самое */
    try { if (tg && tg.BackButton) tg.BackButton.onClick(goBack); } catch(e){}

    update();
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  return { update, goBack };
})(); 