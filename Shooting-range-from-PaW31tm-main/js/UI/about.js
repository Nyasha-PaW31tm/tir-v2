/* ═══════════════════════════════════════════════════════════════
   ABOUT — экран «Об игре»
   BETA 0.13.1
   ═══════════════════════════════════════════════════════════════ */

const About = (() => {

  const VERSION = 'v0.13.1';

  const CONTENT = `
    <h3>☢️ ОБНОВЛЕНИЕ 0.13.1</h3>

    <h4 class="changelog-sub">☢️ AZ-5</h4>
    <ul>
      <li>В комплексе стало немного… оживлённее.</li>
      <li>Время здесь течёт не совсем так, как кажется.</li>
      <li>Осматривайте всё внимательнее. Не все ответы лежат на поверхности.</li>
      <li>Технические правки и оптимизация.</li>
    </ul>

    <h4 class="changelog-sub">☢️ Новая мини-игра «AZ-5»</h4>
    <ul>
      <li><i>«Зачем ты туда полез?!»</i></li>
      <li>Закрытый подземный комплекс, чужие правила и один шанс выбраться.</li>
      <li>Читайте записки. Не всему верьте.</li>
    </ul>

    <h4 class="changelog-sub">🎮 Альтер-управление</h4>
    <ul>
      <li>Переключатель в <b>Настройках</b> и меню <b>Паузы</b>.</li>
      <li>Выбор ориентации (<b>Авто / Верт. / Гориз.</b>), размер кнопок (<b>S / M / L</b>) и режим под левшу.</li>
      <li>Компактная раскладка для игры в горизонтальном положении.</li>
    </ul>

    <h4 class="changelog-sub">❄️ Плейлист «Зимний»</h4>
    <ul>
      <li>Добавлен новый зимний плейлист с собственной обложкой.</li>
    </ul>

    <h4 class="changelog-sub">📖 Обучение</h4>
    <ul>
      <li>Добавлено обучение для <b>AZ-5</b>.</li>
      <li>В обучениях тира и «Ночной смены» теперь отображаются клавиши для ПК.</li>
    </ul>

    <div class="changelog-more">
      <h4 class="changelog-sub">⚙️ Прочее</h4>
      <button id="changelogToggle" class="changelog-toggle">Детальнее... ▼</button>

      <div id="changelogDetails" class="changelog-details hidden">
        <ul>
          <li>Исправлен баг в Комнате Отдыха — винтовка больше не перекрывает окно.</li>
          <li>Режим <b>«Боссы»</b> перенесён на <b>0.14.0–0.16.0</b>.</li>
        </ul>
      </div>
    </div>
  `;

  const CREDITS = `
    <h3>👤 СОЗДАТЕЛИ</h3>
    <ul>
      <li><b>Hen_Nyasha</b> - идея, баланс, дизайн, тесты -
        <a href="https://t.me/Hen_Nyasha" target="_blank">t.me/Hen_Nyasha</a></li>
      <li><b>calm down g</b> - тесты, отдельные идеи, поддержка</li>
      <li><b>Gemini</b> - музыкальное сопровождение, AZ-5, альтер-управление</li>
      <li><b>Claude</b> - скины, SVG-графика, тонкая работа</li>
      <li><b>DeepSeek</b> - архитектура, сервер, игровая логика</li>
      <li><b>ChatGPT</b> - первоначальная версия (BETA 0.3) и отдельные концепты</li>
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
      <p class="beta">Deadeye</p>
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