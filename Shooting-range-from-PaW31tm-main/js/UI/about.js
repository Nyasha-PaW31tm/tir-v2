/* ═══════════════════════════════════════════════════════════════
   ABOUT — экран «Об игре»
   BETA 0.12.0
   ═══════════════════════════════════════════════════════════════ */

const About = (() => {

  const VERSION = 'BETA 0.12.0';

  const CONTENT = `
    <h3>🎉 КРУПНОЕ ОБНОВЛЕНИЕ</h3>

    <h4 class="changelog-sub">🌙 Новый режим «Ночная смена»</h4>
    <ul>
      <li>Новый режим выживания: продержись <b>5 минут до рассвета</b>.</li>
      <li>У игрока есть <b>100 HP</b>, а противники атакуют из темноты.</li>
      <li>Враги используют разные типы вооружения, броню и ПНВ.</li>
      <li>Добавлена возможность пригибаться, чтобы пропускать пули над головой. В приседе стрелять нельзя.</li>
      <li>Гранаты и вражеское давление не позволят бесконечно отсиживаться в укрытии.</li>
    </ul>

    <h4 class="changelog-sub">🎵 Музыкальный плеер</h4>
    <ul>
      <li>Добавлен отдельный музыкальный плеер с плейлистом из <b>8 композиций</b>.</li>
      <li>Переключение треков, пауза и воспроизведение, перемотка и повтор композиции.</li>
      <li>Отдельная регулировка громкости музыки — настройки звуковых эффектов не затрагиваются.</li>
      <li>Управление плеером доступно в настройках и во время паузы.</li>
      <li>Поддерживаются системные кнопки управления музыкой на совместимых устройствах.</li>
    </ul>

    <h4 class="changelog-sub">🌄 Новый фон «Асиноко»</h4>
    <ul>
      <li>Добавлен новый фон игрового поля — <b>Асиноко</b>.</li>
    </ul>

    <h4 class="changelog-sub">🛋 АФК-комната</h4>
    <ul>
      <li>Добавлена отдельная комната отдыха.</li>
      <li>В комнате есть радио, которое запускается при входе.</li>
      <li>Переключение радиостанций и регулировка громкости.</li>
      <li>Добавлены музыкальные станции: Lo-fi «Вечерний чай», Jazz «Тихий клуб» и Ambient «Дождь за окном».</li>
    </ul>

    <h4 class="changelog-sub">👤 Профиль игрока</h4>
    <ul>
      <li>Добавлен выбор пола персонажа: <b>мужской</b> или <b>женский</b>.</li>
      <li>Добавлена настройка приватности, позволяющая скрыть выбранный пол в профиле.</li>
    </ul>

    <h4 class="changelog-sub">📖 Обучение</h4>
    <ul>
      <li>Добавлена система пошагового обучения для игровых режимов.</li>
      <li>Обучение объясняет основные правила, управление и особенности каждого режима.</li>
      <li>Предусмотрена возможность повторно открыть инструкции через кнопку «❓ Как играть» там, где она доступна.</li>
    </ul>

    <div class="changelog-more">
      <h4 class="changelog-sub">⚙️ Прочие изменения</h4>
      <button id="changelogToggle" class="changelog-toggle">Детальнее... ▼</button>

      <div id="changelogDetails" class="changelog-details hidden">

        <h5 class="changelog-mini">🎧 Музыка и радио</h5>
        <ul>
          <li>Музыка временно приостанавливается в ситуациях, когда она не должна мешать игровым сценам.</li>
          <li>При сворачивании вкладки воспроизведение приостанавливается, а после возвращения может продолжиться.</li>
          <li>Для интернет-радиостанций предусмотрен статус подключения и обработки ошибок сигнала.</li>
        </ul>

        <h5 class="changelog-mini">🌙 Ночная смена</h5>
        <ul>
          <li>Добавлены отдельные противники и логика их атак.</li>
          <li>Темнота постепенно отступает по мере приближения рассвета.</li>
          <li>Выстрелы, трассеры и вспышки помогают обнаруживать противников.</li>
        </ul>

        <h5 class="changelog-mini">📚 Обучение</h5>
        <ul>
          <li>Подготовлены отдельные инструкции для обычного и бесконечного режимов, «Ночной смены», карточного «Шулера» и комнаты отдыха.</li>
          <li>Обучение можно пропустить и пройти повторно.</li>
        </ul>

      </div>
    </div>
  `;

  const CREDITS = `
    <h3>👤 СОЗДАТЕЛИ</h3>
    <ul>
      <li><b>Hen_Nyasha</b> — идея, баланс, дизайн, тесты —
        <a href="https://t.me/Hen_Nyasha" target="_blank">t.me/Hen_Nyasha</a></li>
      <li><b>Claude</b> — скины, SVG-графика, тонкая CSS-работа</li>
      <li><b>DeepSeek</b> — архитектура, сервер, игровая логика</li>
      <li><b>ChatGPT</b> — первоначальная версия (BETA 0.3) и отдельные концепты</li>
    </ul>
  `;

  function bindToggle(){
    const btn = document.getElementById('changelogToggle');
    const details = document.getElementById('changelogDetails');
    if (!btn || !details) return;

    btn.onclick = () => {
      const isOpen = !details.classList.contains('hidden');
      if (isOpen){
        details.classList.add('hidden');
        btn.textContent = 'Детальнее... ▼';
      } else {
        details.classList.remove('hidden');
        btn.textContent = 'Свернуть ▲';
      }
    };
  }

  function render(){
    const card = document.querySelector('#screenAbout .menu-card');
    if (!card) return;

    card.innerHTML = `
      <div style="text-align:center">
        <span class="version-tag">${VERSION}</span>
      </div>
      <h1>О игре</h1>
      <p class="beta">Тир / Стрельбище</p>
      <p style="text-align:center">
        Браузерная игра для Telegram — на чистом HTML / CSS / JavaScript
      </p>
      ${CONTENT}
      ${CREDITS}
      <button id="backFromAbout" class="secondary" style="margin-top:20px;width:100%">← НАЗАД</button>
    `;

    bindToggle();

    const backBtn = document.getElementById('backFromAbout');
    if (backBtn && typeof Menu !== 'undefined' && Menu.showMain){
      backBtn.onclick = () => Menu.showMain();
    }
  }

  function init(){
    render();
  }

  return { init, render };
})();

if (document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', () => About.init());
} else {
  About.init();
}