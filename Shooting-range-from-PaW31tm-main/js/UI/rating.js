/* ═══════════════════════════════════════════════════════════════
   RATING — экран рейтинга
   BETA 0.11.0
   ═══════════════════════════════════════════════════════════════ */

const Rating = (() => {

  function renderLoading(){
    const list = document.getElementById('ratingList');
    if (list) list.innerHTML =
      '<p style="text-align:center;color:#8893a3;padding:20px">Загрузка...</p>';
  }

  function renderEmpty(){
    const list = document.getElementById('ratingList');
    if (list) list.innerHTML =
      '<p style="text-align:center;color:#8893a3;padding:20px">Пока никто не играл.</p>';
  }

  function renderError(){
    const list = document.getElementById('ratingList');
    if (list) list.innerHTML =
      '<p style="text-align:center;color:#a43e3e;padding:20px">Не удалось загрузить.</p>';
  }

  function render(){
    renderLoading();

    API.getLeaderboard().then(data => {
      if (!data || !data.ok || !data.leaders || data.leaders.length === 0){
        renderEmpty();
        return;
      }

      const list = document.getElementById('ratingList');
      if (!list) return;

      list.innerHTML = data.leaders.map(l => {
        let medal, rowClass;
        if (l.rank === 1){ medal = '🥇'; rowClass = 'top1'; }
        else if (l.rank === 2){ medal = '🥈'; rowClass = 'top2'; }
        else if (l.rank === 3){ medal = '🥉'; rowClass = 'top3'; }
        else { medal = '#' + l.rank; rowClass = ''; }

        /* ★ display_name из нового воркера */
        const name = l.display_name
          || l.custom_name
          || l.username
          || l.first_name
          || 'Игрок';

        /* пол: показываем, только если сервер прислал и игрок не скрыл */
        const hiddenG = l.gender_hidden === true || l.gender_hidden === 1 || l.gender_hidden === '1';
        const gIco = (!hiddenG && l.gender === 'male') ? '♂'
                   : (!hiddenG && l.gender === 'female') ? '♀' : '';
        const genderBadge = gIco ? `<span class="rating-gender ${l.gender}">${gIco}</span> ` : '';

        const modeBadge = l.mode === 'infinite'
          ? '<span class="mini-badge infinite">♾</span> '
          : '';
        const laserBadge = l.laser
          ? '<span class="mini-badge laser">🎯</span> '
          : '';

        return `
          <div class="rating-row ${rowClass}">
            <span class="rating-rank">${medal}</span>
            <div class="rating-name">
              ${genderBadge}${name}
              <span class="rating-sub">${modeBadge}${laserBadge}Забегов: ${l.total_runs} · Комбо ×${l.best_combo}</span>
            </div>
            <span class="rating-score">${l.best_score}</span>
          </div>`;
      }).join('');
    }).catch(() => renderError());
  }

  return { render };
})();