/* DAILY QUESTS — screen controller; progress and rewards come from the Worker. */
const Daily = (() => {
  let state = null;
  let loading = false;
  let claimingQuest = '';
  let claimingEntry = false;

  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
  const fmt = n => DailyData.formatNumber(n);

  function toast(text, success = false) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);background:#171c25;color:#fff;padding:13px 20px;border-radius:12px;border:1px solid ' + (success ? '#6bd18a' : '#ffb84d') + ';font-weight:700;font-size:14px;z-index:9999;max-width:90vw;text-align:center;box-shadow:0 12px 35px #0008';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  function errorText(resp) {
    if (!resp) return 'Нет ответа от сервера';
    if (resp.error === 'cooldown') return 'Ежедневная награда ещё на перезарядке';
    if (resp.error === 'already claimed') return 'Награда уже получена';
    if (resp.error === 'not completed') return 'Задание ещё не выполнено';
    if (resp.error === 'quest not assigned') return 'Задание больше не назначено';
    return resp.error === 'network' || resp.error === 'timeout' ? 'Проблема соединения' : 'Сервер отклонил запрос';
  }

  async function render() {
    if (loading) return;
    loading = true;
    const list = $('dailyList');
    const bonus = $('dailyBonus');
    if (list) list.innerHTML = '<div class="daily-state">Загружаем задания…</div>';
    if (bonus) bonus.classList.add('hidden');

    try {
      const resp = await API.getDailyQuests();
      if (!resp || !resp.ok) {
        if (list) list.innerHTML = '<div class="daily-state daily-error">Не удалось загрузить задания. Попробуй обновить экран.</div>';
        loading = false;
        return;
      }
      state = resp;
      renderQuests();
      renderEntry();
    } catch (e) {
      console.error('[daily]', e);
      if (list) list.innerHTML = '<div class="daily-state daily-error">Ошибка соединения с сервером.</div>';
    }
    loading = false;
  }

  function renderQuests() {
    const list = $('dailyList');
    const bonus = $('dailyBonus');
    if (!list) return;
    const quests = Array.isArray(state?.quests) ? state.quests : [];
    if (!quests.length) {
      list.innerHTML = '<div class="daily-state">На сегодня заданий нет. Проверь активный каталог в D1.</div>';
      if (bonus) bonus.classList.add('hidden');
      return;
    }

    list.innerHTML = quests.map(q => {
      const target = Math.max(1, Number(q.target || 1));
      const progress = Math.max(0, Math.min(target, Number(q.progress || 0)));
      const pct = Math.round(progress / target * 100);
      const completed = !!q.completed || progress >= target;
      const claimed = !!q.claimed;
      const reward = [q.reward_coins ? '🪙 ' + fmt(q.reward_coins) : '', q.reward_gems ? '💎 ' + fmt(q.reward_gems) : ''].filter(Boolean).join(' · ');
      let action = '';
      if (claimed) action = '<span class="daily-status claimed">✓ Получено</span>';
      else if (completed) action = '<button class="daily-claim" data-quest="' + esc(q.id) + '" ' + (claimingQuest === q.id ? 'disabled' : '') + '>' + (claimingQuest === q.id ? 'Получаем…' : 'ЗАБРАТЬ') + '</button>';
      else action = '<span class="daily-status">В процессе</span>';
      return '<article class="daily-quest ' + (completed ? 'completed ' : '') + (claimed ? 'claimed ' : '') + '">' +
        '<div class="daily-quest-head"><h3>' + esc(q.name) + '</h3><span class="daily-reward">' + esc(reward || 'Награда') + '</span></div>' +
        '<p class="daily-description">' + esc(q.description || '') + '</p>' +
        '<div class="daily-progress-meta"><span>' + fmt(progress) + ' / ' + fmt(target) + '</span><span>' + pct + '%</span></div>' +
        '<div class="daily-progress"><span style="width:' + pct + '%"></span></div>' +
        '<div class="daily-quest-foot">' + action + '</div>' +
        '</article>';
    }).join('');

    list.querySelectorAll('[data-quest]').forEach(btn => btn.addEventListener('click', () => claimQuest(btn.dataset.quest)));
    const allDone = quests.every(q => q.completed || Number(q.progress || 0) >= Number(q.target || 1));
    if (bonus) {
      bonus.classList.toggle('hidden', !allDone);
      if (allDone) bonus.textContent = quests.every(q => q.claimed) ? '🎉 Все задания выполнены и награды получены!' : '🎉 Все задания выполнены! Забери награды в карточках выше.';
    }
  }

  function renderEntry() {
    const bonus = $('dailyBonus');
    if (!bonus || !state?.daily_entry) return;
    const entry = state.daily_entry;
    let el = $('dailyEntryCard');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dailyEntryCard';
      el.className = 'daily-entry';
      const list = $('dailyList');
      if (list?.parentNode) list.parentNode.insertBefore(el, list);
    }
    const streak = Math.max(0, Number(entry.streak || 0));
    if (entry.can_claim) {
      el.innerHTML = '<div><strong>Ежедневная награда</strong><small>Серия входов: ' + fmt(streak) + ' дн. · награда растёт до ×4</small></div><button id="dailyEntryClaim" class="daily-claim" ' + (claimingEntry ? 'disabled' : '') + '>' + (claimingEntry ? 'Получаем…' : 'ЗАБРАТЬ') + '</button>';
      $('dailyEntryClaim')?.addEventListener('click', claimEntry);
    } else {
      const seconds = Math.max(0, Number(entry.next_in || 0));
      const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60);
      el.innerHTML = '<div><strong>Ежедневная награда</strong><small>Серия входов: ' + fmt(streak) + ' дн.</small></div><span class="daily-status">Доступна через ' + h + ' ч ' + m + ' мин</span>';
    }
  }

  async function claimQuest(id) {
    if (!id || claimingQuest) return;
    claimingQuest = id;
    renderQuests();
    const resp = await API.claimDailyQuest(id);
    claimingQuest = '';
    if (resp?.ok) {
      if (typeof resp.total_coins === 'number') { Storage.setCoins(resp.total_coins); Sync.updateCoinsUI(); }
      toast('Награда получена: +' + fmt(resp.reward_coins) + ' монет, +' + fmt(resp.reward_gems) + ' кристаллов', true);
      await render();
    } else {
      toast(errorText(resp));
      await render();
    }
  }

  async function claimEntry() {
    if (claimingEntry) return;
    claimingEntry = true;
    renderEntry();
    const resp = await API.claimDailyEntry();
    claimingEntry = false;
    if (resp?.ok) {
      if (typeof resp.total_coins === 'number') { Storage.setCoins(resp.total_coins); Sync.updateCoinsUI(); }
      toast('Ежедневная награда: +' + fmt(resp.coins_earned) + ' монет, +' + fmt(resp.gems_earned) + ' кристаллов · серия ' + fmt(resp.streak), true);
    } else toast(errorText(resp));
    await render();
  }

  return { render };
})();
