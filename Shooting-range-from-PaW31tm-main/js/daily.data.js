/* DAILY QUESTS — client display metadata. Server catalog remains authoritative. */
const DailyData = Object.freeze({
  progressLabels: Object.freeze({
    kill_total: 'Убийства мишеней',
    combo_max: 'Максимальное комбо',
    win_normal: 'Победы в обычном режиме',
    score_max: 'Лучший счёт за забег',
    ult_used: 'Использованные ульты',
    runs_total: 'Забеги',
    gold_kills: 'Золотые мишени',
    spin: 'Прокрутки рулетки',
    infinite_win: 'Победы в бесконечном режиме',
    daily_claim: 'Ежедневные награды'
  }),
  formatNumber(value) {
    return Number(value || 0).toLocaleString('ru-RU');
  }
});
