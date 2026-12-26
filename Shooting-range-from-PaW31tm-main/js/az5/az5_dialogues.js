/* AZ-5: именные мирные NPC (Инженер Ханджи и Профессор Кью), глубокие диалоги и секретные письма */
window.AZ5_DATA = window.AZ5_DATA || {};
window.AZ5_DATA.DIALOGUES = (function(){
  const TAU = Math.PI * 2;
  let modalEl = null;

  const FLOWERY_SECRET_LETTER = {
    title: 'Записка с золотым лепестком (от Флаури)',
    type: 'document',
    text: '«Если ты всё-таки дотащил эту бумажку до выхода — значит, у тебя есть и мозги, и наглость. Редкая смесь для этого бетонного ящика. Запомни одну вещь: когда стены начнут давить, а сирена — выть, не превращайся в такого же напуганного манекена, как остальные. Даже если всё разлетится на осколки, я больше, чем просто стекло. Передавай привет небу, если оно там ещё есть. — Ф.»'
  };

  const HANJI_SECRET_LETTER = {
    title: 'Запечатанный конверт (лично тебе)',
    type: 'document',
    text: '«Раз ты всё-таки дочитал — значит, не просто мимо проходил. Я заметила тебя на камерах ещё в самую первую минуту, когда сработал «Контакт». Половина смены тогда побежала за автоматами, а ты просто осмотрелся и пошёл дальше — редкость. Если вдруг оба выберемся наверх, с меня нормальный кофе, без этого отвратительного концентрата из столовой. Только не застрянь между створками КПП, герой. — Х.»'
  };

  function drawSpecialDetails(ctx, e, distPx){
    if (!e || !e.special) return;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.save();
    ctx.rotate(e.ang);

    if (e.special === 'hanji'){
      // Компактная накидка поверх инженерной робы (в пропорциях персонажа, не колобок!)
      ctx.strokeStyle = '#566b46';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 9.8, Math.PI * 0.55, Math.PI * 1.45);
      ctx.stroke();
      // Тонкий жёлто-оранжевый инженерный кант на плечах
      ctx.strokeStyle = '#e0a542';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, -Math.PI * 0.52, Math.PI * 0.52);
      ctx.stroke();
      // Светлое лицо спереди
      ctx.fillStyle = '#e8c4a6';
      ctx.beginPath();
      ctx.arc(2.6, 0, 3.6, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.fill();
      // Аккуратные каштановые волосы + маленький хвостик сзади
      ctx.fillStyle = '#4e301d';
      ctx.beginPath();
      ctx.arc(-1.2, 0, 4.9, Math.PI * 0.38, Math.PI * 1.62);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-7.8, 0, 2.8, 1.7, 0, 0, TAU);
      ctx.fill();
      // Тонкие очки в тёмной оправе
      ctx.strokeStyle = '#181c24';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(3.2, -3.9, 2.3, 3.0);
      ctx.strokeRect(3.2, 0.9, 2.3, 3.0);
      ctx.fillStyle = 'rgba(155, 228, 255, 0.72)';
      ctx.fillRect(3.7, -3.4, 1.3, 2.0);
      ctx.fillRect(3.7, 1.4, 1.3, 2.0);
    } else if (e.special === 'flowery'){
      // Тёмный плащ с золотисто-оливковой каймой за спиной
      ctx.fillStyle = '#14171d';
      ctx.strokeStyle = '#8b7b3e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-2.5, -7.8);
      ctx.lineTo(-12.5, -10.2);
      ctx.lineTo(-11.2, 0);
      ctx.lineTo(-12.5, 10.2);
      ctx.lineTo(-2.5, 7.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Белая рубашка и зелёно-оранжевый жилет
      ctx.fillStyle = '#eceef2';
      ctx.beginPath();
      ctx.arc(0, 0, 7.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3c9d3e'; // зелёная сторона жилета
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, -Math.PI, -0.05);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#df6b24'; // оранжевая сторона жилета
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0.05, Math.PI);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      // Светло-жёлтое лицо с улыбкой
      ctx.fillStyle = '#f5de72';
      ctx.beginPath();
      ctx.arc(2.8, 0, 3.8, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.fill();
      // Яркие золотисто-жёлтые торчащие волосы
      ctx.fillStyle = '#ffe629';
      ctx.beginPath();
      ctx.moveTo(-1.0, -5.0);
      ctx.lineTo(-5.8, -6.5);
      ctx.lineTo(-3.2, -2.2);
      ctx.lineTo(-6.6, 0.4);
      ctx.lineTo(-3.0, 2.8);
      ctx.lineTo(-5.2, 6.2);
      ctx.lineTo(-0.6, 4.8);
      ctx.closePath();
      ctx.fill();
    } else if (e.special === 'professor_q'){
      // Тёмно-синий ворот/акцент на белом халате
      ctx.strokeStyle = '#294c7a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 9.8, -Math.PI * 0.52, Math.PI * 0.52);
      ctx.stroke();
      // Трость в руке (в духе Доктора Хауса)
      ctx.strokeStyle = '#2b2019';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(2, 8.8);
      ctx.lineTo(13.5, 10.6);
      ctx.stroke();
      ctx.fillStyle = '#c49d56';
      ctx.beginPath();
      ctx.arc(13.5, 10.6, 1.6, 0, TAU);
      ctx.fill();
      // Растрёпанные тёмные волосы
      ctx.fillStyle = '#2c2e33';
      ctx.beginPath();
      ctx.arc(-0.8, 0, 5.2, 0, TAU);
      ctx.fill();
      // Лёгкая щетина
      ctx.fillStyle = 'rgba(70, 74, 82, 0.68)';
      ctx.beginPath();
      ctx.arc(3.8, 0, 2.7, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.fill();
    }
    ctx.restore();

    // Имя над головой ТОЛЬКО при приближении
    if (distPx < 95){
      const name = e.displayName || (e.special === 'hanji' ? 'Инженер Ханджи' : (e.special === 'flowery' ? 'Флаури' : 'Профессор Кью'));
      const col = e.refused ? '#ff8a7a' : (e.special === 'hanji' ? '#ffd36a' : (e.special === 'flowery' ? '#ffe04d' : '#9fd8ff'));
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      const w = Math.max(82, name.length * 6.2 + 12);
      ctx.fillRect(-w / 2, -31, w, 13);
      ctx.fillStyle = col;
      ctx.fillText(name, 0, -21);
      if (distPx < 60 && !e.refused){
        ctx.fillStyle = '#e7edf5';
        ctx.font = 'bold 8px system-ui';
        ctx.fillText('E · ГОВОРИТЬ', 0, -35);
      }
    }
    ctx.restore();
  }

  function closeModal(){
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }

  function openModal(host, npc, ctx){
    closeModal();
    if (!host) return;
    const isHanji = npc.special === 'hanji';
    const isFlowery = npc.special === 'flowery';
    const peacefulIntact = !(ctx.peacefulKilled && ctx.peacefulKilled > 0);
    const openedAt = Date.now();

    // Если NPC уже разорвал диалог ранее — не пускаем обратно
    if (npc.refused){
      if (ctx.notify){
        ctx.notify(isHanji
          ? 'Ханджи отворачивается: «Я всё сказала. Иди своей дорогой.»'
          : (isFlowery
            ? 'Флаури эффектно взмахивает плащом: «Публика сегодня скучная. Занавес!»'
            : 'Профессор Кью стучит тростью: «Проваливай. Разговор окончен.»'), '#ff8a7a', 3.5);
      }
      if (ctx.onClose) ctx.onClose();
      return;
    }

    let step = 'intro';
    npc.trust = npc.trust || 0;
    npc.strikes = npc.strikes || 0;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0;z-index:30;background:rgba(4,7,11,.76);display:flex;align-items:flex-start;justify-content:center;padding:56px 14px 190px;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';
    const card = document.createElement('div');
    card.style.cssText = 'width:100%;max-width:520px;max-height:calc(100% - 20px);overflow-y:auto;background:#101722;border:1px solid ' + (isHanji ? '#c9933b' : (isFlowery ? '#e5b82e' : '#4f86b5')) + ';border-radius:10px;padding:14px 16px;color:#e7edf5;box-shadow:0 12px 36px rgba(0,0,0,.65);';
    wrap.appendChild(card);

    function refuseAndLeave(line){
      npc.refused = true;
      close();
      if (ctx.notify) ctx.notify(line, '#ff7a6a', 4.5);
    }

    function renderStep(){
      const title = isHanji ? 'Инженер Ханджи' : (isFlowery ? 'Флаури' : 'Профессор Кью');
      const badge = isHanji ? 'ВЕДУЩИЙ ИНЖЕНЕР' : (isFlowery ? 'SCP-??? · «ЧЕЛОВЕК-ЦВЕТОК»' : 'НАУЧНЫЙ РУКОВОДИТЕЛЬ');
      let text = '';
      let options = [];

      if (isFlowery){
        const crisis = !!(ctx.isCrisis && ctx.isCrisis());
        if (step === 'intro'){
          if (crisis){
            text = '«О, слышишь этот вой? Музыка для моих ушей! Стерилизация, боеголовка — комплекс наконец-то устроил нормальный финал. А ты всё ещё бегаешь по кругу, герой?»';
          } else if (npc.trust >= 2){
            text = '«А, мой любимый наглый зритель вернулся! *поправляет плащ с нарочитым пафосом* Ну, рассказывай: какой хитрый ход ты придумал на этот раз?»';
          } else {
            text = '«Стоп-стоп-стоп. Ты что, реально зашёл ко мне, вместо того чтобы паниковать в коридоре? *ухмыляется и эффектно откидывает плащ* Ну здравствуй. Я — Флаури. И если ты не скучный, у нас может получиться отличный разговор.»';
          }
          options.push({ label: 'Что ты вообще делаешь в этом комплексе?', act: () => { step = 'f_who'; renderStep(); } });
          options.push({ label: 'Не боишься оказаться запертым за этим стеклом?', act: () => { step = 'f_glass'; renderStep(); } });
          options.push({ label: 'Мне нужна реальная помощь, а не спектакль.', act: () => { step = 'f_help_gate'; renderStep(); } });
          options.push({ label: 'Ты знаешь Ханджи и Профессора Кью?', act: () => { step = 'f_others'; renderStep(); } });
          if (crisis) options.push({ label: 'Ты правда останешься тут, когда всё рванёт?', act: () => { step = 'f_crisis'; renderStep(); } });
          options.push({ label: 'Симпатичная жилетка, но плащ — перебор.', act: () => { npc.trust += 1; step = 'f_tease'; renderStep(); } });
          options.push({ label: 'Уйти', act: close });
        } else if (step === 'f_who'){
          text = '«Зови меня просто Флаури — или “Человек-цветок”, если любишь громкие заголовки. По бумагам я вроде как “нестандартный объект содержания”. На деле — единственный тут, кто сохранил чувство стиля и чувство юмора.»';
          options.push({ label: 'И за что тебя сюда посадили?', act: () => { step = 'f_glass'; renderStep(); } });
          options.push({ label: 'Скромностью ты явно не страдаешь.', act: () => { npc.trust += 1; step = 'f_wit_1'; renderStep(); } });
          options.push({ label: 'Клоун какой-то. Отойди.', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Флаури прищуривается и исчезает в тени: «Скучный грубиян. Занавес.»');
            else { step = 'f_rude'; renderStep(); }
          }});
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_glass'){
          text = '«Моя маленькая стеклянная камера… Десять футов туда, двадцать сюда. Стою, поправляю лепестки без всякого плана и смотрю, как этот мир сходит с ума. Но знаешь что? Даже если стекло треснет — я всё равно больше, чем просто стекло.»';
          options.push({ label: 'Звучит так, будто тебе хочется наружу.', act: () => { npc.trust += 1; step = 'f_outside'; renderStep(); } });
          if ((ctx.totalKills || 0) === 0 && !npc.gaveFlowers){
            options.push({ label: '🌸 [Тихо] Кстати, я здесь никого не убил…', act: () => { step = 'f_seven_1'; renderStep(); } });
          }
          options.push({ label: 'Поэтично. А выход отсюда ты знаешь?', act: () => { step = 'f_help_gate'; renderStep(); } });
          options.push({ label: 'Разберись сначала с собой, философ.', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Флаури холодно улыбается: «Ну-ну. Удачи под пулями, умник.»');
            else { step = 'f_rude'; renderStep(); }
          }});
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_outside'){
          text = '«*улыбка на секунду становится тише и искреннее* ...Может быть. Хочется увидеть настоящее небо, а не мигающую красную лампочку над дверью. Но пока здесь есть те, кого надо прикрыть — я стою на своём.»';
          options.push({ label: 'Вот это уже не похоже на игру на публику.', act: () => { npc.trust += 1; step = 'f_help_gate'; renderStep(); } });
          if ((ctx.totalKills || 0) === 0 && !npc.gaveFlowers){
            options.push({ label: '🌸 [Тихо] Кстати, я здесь никого не убил…', act: () => { step = 'f_seven_1'; renderStep(); } });
          }
          options.push({ label: 'Понимаю. Если выберусь — расскажу небу.', act: () => { npc.trust += 2; step = 'f_bond'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_bond'){
          text = '«Хех… дерзко. Мне нравится. Ладно, зритель, раз уж ты не из пугливых — держи бонус от меня лично. Может, он тебе ещё спасёт шкуру.»';
          if (!npc.gaveSecret) options.push({ label: 'Взять записку с золотым лепестком', act: () => {
            npc.gaveSecret = true;
            if (ctx.addSecretDoc) ctx.addSecretDoc(FLOWERY_SECRET_LETTER);
            if (ctx.notify) ctx.notify('Получена записка от Флаури: «Записка с золотым лепестком»!', '#ffe04d', 5);
            renderStep();
          }});
          options.push({ label: 'Перейти к твоей “хитрой помощи”', act: () => { step = 'f_rewards'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_tease'){
          text = '«Перебор?! Да этот плащ — половина моей харизмы! Хотя… ладно, за то, что не стал льстить, как перепуганный лаборант, зачёт.»';
          options.push({ label: 'Ну раз зачёт — давай проверим, насколько ты хитрый.', act: () => { step = 'f_wit_1'; renderStep(); } });
          options.push({ label: 'А без плаща ты вообще кто?', act: () => { step = 'f_who'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_others'){
          text = '«Про кого хочешь услышать? У меня на весь этот бетонный курятник досье в голове.»';
          options.push({ label: 'Про Инженера Ханджи', act: () => { step = 'f_hanji'; renderStep(); } });
          options.push({ label: 'Про Профессора Кью', act: () => { step = 'f_q'; renderStep(); } });
          options.push({ label: 'Про Охрану и Epsilon-11', act: () => { step = 'f_guards'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_hanji'){
          text = '«Ханджи? Девчонка с головой и с очками наперекос. Вечно возится с проводкой и строит из себя железную леди, но внутри слишком добрая. Кстати, я видел, как она поглядывает на камеры в твою сторону. Не проворонь кофе, герой.»';
          options.push({ label: 'Учту! А что насчёт Кью?', act: () => { step = 'f_q'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'f_others'; renderStep(); } });
        } else if (step === 'f_q'){
          text = '«Старый ворчун с тростью! Все вокруг от него шарахаются, а по-моему — единственный нормальный мужик в белом халате. Главное — не трогай мирных, и он тебе такое отсыплет, что двери к поверхности сами откроются.»';
          options.push({ label: 'Хороший совет. А охрана?', act: () => { step = 'f_guards'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'f_others'; renderStep(); } });
        } else if (step === 'f_guards'){
          text = '«Обычные ребята с рациями. Раньше толпились стадом, теперь умнее стали — лезут с флангов и берут в котёл. А МОГ так вообще не церемонятся. Если прижмёт, я могу один раз кинуть им ложный сигнал в дальний угол — пусть побегают!»';
          if (npc.trust >= 2 && !npc.didDistract){
            options.push({ label: 'Кинь ложный сигнал прямо сейчас!', act: () => {
              npc.didDistract = true;
              if (ctx.triggerDistraction) ctx.triggerDistraction();
              step = 'f_after_distract';
              renderStep();
            }});
          } else {
            options.push({ label: 'Как мне заработать твою помощь?', act: () => { step = 'f_help_gate'; renderStep(); } });
          }
          options.push({ label: 'Назад', act: () => { step = 'f_others'; renderStep(); } });
        } else if (step === 'f_crisis'){
          text = '«Кто-то ведь должен остаться в этом саду, даже когда закроются гермоворота. *поправляет воротник* Но ТЫ — иди. И если доберёшься до кнопки «Альфы», решай с умом.»';
          options.push({ label: 'Помоги мне выбраться — не подведу.', act: () => { npc.trust = Math.max(npc.trust, 2); step = 'f_rewards'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_help_gate'){
          if (npc.trust >= 2){
            step = 'f_rewards';
            renderStep();
            return;
          }
          text = '«О-о, сразу к делу! Люблю наглых, но не люблю халявщиков. Пройдёшь мой крошечный тест на сообразительность — и я выложу всё, что знаю.»';
          options.push({ label: 'Валяй, проверяй.', act: () => { step = 'f_wit_1'; renderStep(); } });
          options.push({ label: 'Обойдусь без загадок.', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_wit_1'){
          text = '«Вопрос первый: перед тобой двойная дверь КПП, за стеклом — трое охранников с автоматами. Твой ход?»';
          options.push({ label: 'Стрелять прямо в стекло, пока не треснет!', act: () => {
            npc.strikes += 1;
            step = npc.strikes >= 2 ? 'f_wit_fail' : 'f_wit_wrong';
            if (npc.strikes >= 2){ refuseAndLeave('Флаури закатывает глаза: «Бронестекло не сдаётся, и я тоже. Иди гуляй.»'); return; }
            renderStep();
          }});
          options.push({ label: 'Уйти в обход и вытянуть их из позиции.', act: () => { npc.trust += 1; step = 'f_wit_2'; renderStep(); } });
          options.push({ label: 'Сказать им, что я просто сантехник.', act: () => { npc.trust += 1; step = 'f_wit_2'; renderStep(); } });
        } else if (step === 'f_wit_wrong'){
          text = '«М-да, блестяще… Пули отскакивают от стекла прямо тебе в самолюбие. Ладно, даю ещё один шанс не опозориться.»';
          options.push({ label: 'Понял, иду в обход и меняю позицию.', act: () => { npc.trust += 1; step = 'f_wit_2'; renderStep(); } });
          options.push({ label: 'Да пофиг, всё равно прорвусь.', act: () => refuseAndLeave('Флаури разводит руками: «Ну и прорывайся сам, герой без плана.»') });
        } else if (step === 'f_wit_2'){
          text = '«Неплохо! Вопрос второй: что самое ценное в комплексе, который вот-вот взлетит на воздух?»';
          options.push({ label: 'Золотая монетка и шанс свалить живым.', act: () => { npc.trust = Math.max(npc.trust, 2); step = 'f_rewards'; renderStep(); } });
          options.push({ label: 'Вырубить сирену и сделать вид, что всё нормально.', act: () => {
            npc.trust = Math.max(npc.trust, 2);
            step = 'f_rewards';
            renderStep();
          }});
          options.push({ label: 'Ничего, всё бессмысленно.', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Флаури фыркает: «С такой тоской тебе точно не ко мне.»');
            else { step = 'f_rude'; renderStep(); }
          }});
        } else if (step === 'f_rewards'){
          text = '«Браво! Ты не скучный и голова на плечах есть. Выбирай — чем тебе подсобить?»';
          if (!npc.gaveL3Hint){
            options.push({ label: 'Подскажи, где сейчас лежит карта Level 3', act: () => {
              npc.gaveL3Hint = true;
              const hint = ctx.getL3Hint ? ctx.getL3Hint() : 'Архив или Погрузочная зона.';
              step = 'f_hint_done';
              npc._lastHint = hint;
              renderStep();
            }});
          }
          if (!npc.didDistract){
            options.push({ label: 'Устрой ложный вызов по рации (отвлечь охрану)', act: () => {
              npc.didDistract = true;
              if (ctx.triggerDistraction) ctx.triggerDistraction();
              step = 'f_after_distract';
              renderStep();
            }});
          }
          if (!npc.gaveCoin){
            options.push({ label: 'Подбрось что-нибудь “на удачу”', act: () => {
              npc.gaveCoin = true;
              if (ctx.grantGoldCoin) ctx.grantGoldCoin();
              step = 'f_coin_done';
              renderStep();
            }});
          }
          if (!npc.gaveSecret){
            options.push({ label: 'Оставь что-нибудь на память', act: () => {
              npc.gaveSecret = true;
              if (ctx.addSecretDoc) ctx.addSecretDoc(FLOWERY_SECRET_LETTER);
              if (ctx.notify) ctx.notify('Получена записка от Флаури: «Записка с золотым лепестком»!', '#ffe04d', 5);
              renderStep();
            }});
          }
          options.push({ label: 'Пока хватит, спасибо', act: close });
        } else if (step === 'f_hint_done'){
          text = '«Слушай внимательно, повторять не буду: ' + (npc._lastHint || 'ищи в закрытых секторах основного корпуса.') + ' Только не говори охране, кто тебе слил!»';
          options.push({ label: 'Что ещё можешь предложить?', act: () => { step = 'f_rewards'; renderStep(); } });
          options.push({ label: 'Принято, погнали!', act: close });
        } else if (step === 'f_after_distract'){
          text = '«Готово! В эфире только что завыло про нарушителя на другом конце карты. Ближайшая охрана побежала туда — у тебя есть окно, не проспи его!»';
          options.push({ label: 'Ты лучший. Ещё что-то?', act: () => { step = 'f_rewards'; renderStep(); } });
          options.push({ label: 'Ухожу!', act: close });
        } else if (step === 'f_coin_done'){
          text = '«Лови золотую монетку! В комплексе с неё толку ноль, зато на выходе +5000 очков к счёту и красивый сувенир от самого Флаури.»';
          options.push({ label: 'Ещё помощь?', act: () => { step = 'f_rewards'; renderStep(); } });
          options.push({ label: 'Спaсибо!', act: close });
        } else if (step === 'f_seven_1'){
          text = '«…Стоп. Ты сейчас серьёзно? *пафосная ухмылка исчезает, плащ медленно опускается* Вокруг сирена, стволы на каждом углу, а у тебя на руках — ни капли чужой крови. Даже охраны?»';
          options.push({ label: 'Ни одного выстрела на поражение. Не хочу стать таким же.', act: () => { step = 'f_seven_2'; renderStep(); } });
          options.push({ label: 'Просто повезло проскочить мимо.', act: () => { step = 'f_seven_2'; renderStep(); } });
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_seven_2'){
          text = '«Знаешь… я долго сидел в этой стеклянной камере и смотрел, как люди ломаются. Мне пророчили тоску и одиночество — и только семеро цветов не дали мне угаснуть. “Как цветы, мы слабы, но надежды полны”… Смешно, да?»';
          options.push({ label: 'Не смешно. В этом есть сила.', act: () => { step = 'f_seven_3'; renderStep(); } });
          options.push({ label: 'Я понимаю. Никто не заслуживает остаться в тени.', act: () => { step = 'f_seven_3'; renderStep(); } });
        } else if (step === 'f_seven_3'){
          text = '«…Хех. *прикладывает руку к груди, вокруг на секунду мелькает золотистое сияние* Ваши бумажники зовут их SCP-???-1…7. Но для меня они просто семья. Я отдаю тебе защиту семёрки: первые семеро, кто откроют по тебе огонь, не причинят тебе вреда — они просто расцветут. Но учти: если сам прольёшь кровь, оставшиеся лепестки завянут.»';
          options.push({ label: '🌸 Принять защиту семи цветов', act: () => {
            npc.gaveFlowers = true;
            npc.trust = Math.max(npc.trust, 3);
            if (ctx.grantSevenFlowers) ctx.grantSevenFlowers();
            step = 'f_seven_done';
            renderStep();
          }});
          options.push({ label: 'Пока оставить', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'f_seven_done'){
          text = '«“Всемером навсегда защитим…” Иди, герой. Покажи этому бетонному ящику, что даже сквозь стекло может прорасти цветок.»';
          options.push({ label: 'Спасибо, Флаури.', act: close });
        } else if (step === 'f_rude'){
          text = '«Эй, потише! Я тут, конечно, за стеклом, но характер у меня не стеклянный. Ещё одно такое выступление — и разговор окончен.»';
          options.push({ label: 'Ладно, перегнул. Давай нормально.', act: () => { step = 'intro'; renderStep(); } });
          options.push({ label: 'Да пошёл ты.', act: () => refuseAndLeave('Флаури резко отворачивается: «Вот и всё представление. Проваливай.»') });
        }
      } else if (isHanji){
        if (step === 'intro'){
          text = npc.gaveCard
            ? '«О, опять ты! Моя карта у тебя уже есть. Чего ещё хочется — поболтать или правда дело есть?»'
            : '«Ого, живой парень! Поправляя очки: вокруг полный дурдом, а ты выглядишь так, будто просто зашёл на чай. Что тебя сюда занесло?»';
          if (!npc.gaveCard){
            options.push({ label: 'Мне нужно пройти через КПП. Нужна карта L2.', act: () => { step = 'work_check'; renderStep(); } });
          }
          options.push({ label: 'Тебе, кстати, идут эти очки.', act: () => { npc.trust += 1; step = 'flirt_soft'; renderStep(); } });
          options.push({ label: 'Может, бросим этот комплекс и уединимся?', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Ханджи резко обрывает разговор и уходит: «Хватит. Перебор.»');
            else { step = 'flirt_rude'; renderStep(); }
          }});
          if (npc.trust >= 1 && !npc.gaveSecret){
            options.push({ label: 'Ты за мной наблюдала с камер?', act: () => { step = 'secret_offer'; renderStep(); } });
          }
          options.push({ label: 'Уйти', act: close });
        } else if (step === 'work_check'){
          text = '«Ага, а я всем встречным раздаю свой пропуск, да? Скажи честно — куда ты идёшь и зачем тебе именно L2?»';
          options.push({ label: 'В электрощитовую / к «Альфе», чтобы успеть выбраться.', act: () => {
            npc.trust += 1;
            npc.gaveCard = true;
            ctx.grantSpecialCard(2, 'Карта Ведущего Инженера');
            step = 'got_card';
            renderStep();
          }});
          options.push({ label: 'Меньше знаешь — крепче спишь. Просто дай карту.', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Ханджи закрывает разговор: «С таким тоном иди ищи карту сам.»');
            else { step = 'work_warn'; renderStep(); }
          }});
          options.push({ label: 'Ладно, неважно', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'work_warn'){
          text = '«Эй, сбавь обороты. Я тут не банкомат с картами. Поговорим нормально — помогу, будешь хамить — уйду.»';
          options.push({ label: 'Ладно, извини. Надо пройти через КПП и выбраться.', act: () => {
            npc.gaveCard = true;
            ctx.grantSpecialCard(2, 'Карта Ведущего Инженера');
            step = 'got_card';
            renderStep();
          }});
          options.push({ label: 'Да пошла ты со своей картой.', act: () => refuseAndLeave('Ханджи хмыкает и резко уходит: «Вот и отлично, сам справляйся.»') });
        } else if (step === 'flirt_soft'){
          text = '«Хех… неожиданно! В этом комплексе обычно замечают только мигающие лампочки и стволы. Спасибо, правда приятно.»';
          if (!npc.gaveSecret){
            options.push({ label: 'Кстати, ты ведь видела меня на мониторах ещё раньше?', act: () => { step = 'secret_offer'; renderStep(); } });
          }
          if (!npc.gaveCard){
            options.push({ label: 'Ну раз мы подружились — одолжишь карту L2?', act: () => {
              npc.gaveCard = true;
              ctx.grantSpecialCard(2, 'Карта Ведущего Инженера');
              step = 'got_card';
              renderStep();
            }});
          }
          options.push({ label: 'А может, отметим знакомство прямо в той комнате отдыха?', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Ханджи поправляет очки и отходит: «Я думала, ты нормальный. Пока.»');
            else { step = 'flirt_rude'; renderStep(); }
          }});
          options.push({ label: 'Ладно, мне пора', act: close });
        } else if (step === 'flirt_rude'){
          text = '«Ого, какой самоуверенный! Там за дверью сирена орёт и охрана с автоматами ходит, а ты прямо сейчас подкатываешь? Ещё один такой заход — и я просто уйду.»';
          options.push({ label: 'Виноват, переборщил. Давай по делу.', act: () => { step = 'intro'; renderStep(); } });
          options.push({ label: 'Да ладно тебе, не ломайся.', act: () => refuseAndLeave('Ханджи раздражённо машет рукой и уходит: «Всё, разговор закончен.»') });
        } else if (step === 'got_card'){
          text = '«Держи карту Ведущего Инженера (равна L2). На КПП створки сами закроются через 7 секунд после трёх красных вспышек — не застрянь!»';
          if (!npc.gaveSecret){
            options.push({ label: 'Ты случайно ничего не забыла мне сказать?', act: () => { step = 'secret_offer'; renderStep(); } });
          }
          options.push({ label: 'Спасибо, запомню!', act: close });
        } else if (step === 'secret_offer'){
          text = '«Ага… заметил. Я вообще-то видела тебя на экране ещё в момент «Контакта». Вот, возьми этот конверт — только не читай на бегу под пулями.»';
          options.push({ label: 'Взять запечатанный конверт от Ханджи', act: () => {
            npc.gaveSecret = true;
            if (ctx.addSecretDoc) ctx.addSecretDoc(HANJI_SECRET_LETTER);
            if (ctx.notify) ctx.notify('Получен секретный документ от Ханджи: «Запечатанный конверт (лично тебе)»!', '#ffd36a', 5.5);
            step = 'intro';
            renderStep();
          }});
        }
      } else {
        // Профессор Кью (суровый стиль Доктора Хауса)
        if (step === 'intro'){
          text = npc.gaveCard
            ? '«Опять ты. С моей картой в кармане. Если не сдох до сих пор — уже прогресс.»'
            : '«Чудесно. Ещё один экземпляр, который каким-то чудом не словил пулю. У меня болит нога, поэтому давай быстро: зачем тебе я?»';
          if (!npc.gaveCard){
            options.push({ label: 'Нужна карта Научного руководителя (L2), чтобы выбраться.', act: () => { step = 'q_check'; renderStep(); } });
          }
          options.push({ label: 'Тяжёлый день? Или ты всегда такой невыносимый?', act: () => { step = 'q_banter'; renderStep(); } });
          options.push({ label: 'Слышь, хромой, гони карту сюда быстро.', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Профессор Кью усмехается и уходит: «Сдохнешь здесь — я даже отчёт писать не буду.»');
            else { step = 'q_rude'; renderStep(); }
          }});
          if (peacefulIntact && !npc.gaveExitPass){
            options.push({ label: 'Я не трогал мирных. Есть способ выйти сразу?', act: () => { step = 'exit_offer'; renderStep(); } });
          }
          options.push({ label: 'Уйти', act: close });
        } else if (step === 'q_check'){
          text = '«Все хотят карту. Все обещают быть умнее охраны. Чем ты отличаешься от десятка идиотов, которые уже лежат в коридоре?»';
          options.push({ label: 'Я не стреляю в бронестекло и не лезу на рожон.', act: () => {
            npc.gaveCard = true;
            ctx.grantSpecialCard(2, 'Карта Научного руководителя');
            step = 'after_card';
            renderStep();
          }});
          options.push({ label: 'У меня в руках оружие, а у тебя трость.', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Профессор Кью холодно: «Ну и стреляй, гений. Карты ты от меня не получишь.»');
            else { step = 'q_rude'; renderStep(); }
          }});
          options.push({ label: 'Назад', act: () => { step = 'intro'; renderStep(); } });
        } else if (step === 'q_banter'){
          text = '«Я всегда такой. Это экономит время на вежливую чушь. О, и да — твоя физиономия тоже не вызывает у меня приступов оптимизма.»';
          options.push({ label: 'Справедливо. Тогда по делу — мне нужна L2.', act: () => { step = 'q_check'; renderStep(); } });
          options.push({ label: 'Сам-то давно в зеркало смотрел, старик?', act: () => {
            npc.strikes += 1;
            if (npc.strikes >= 2) refuseAndLeave('Профессор Кью отрезает: «Закончили. Проваливай, пока я сам охрану не позвал.»');
            else { step = 'q_rude'; renderStep(); }
          }});
          options.push({ label: 'Уйти', act: close });
        } else if (step === 'q_rude'){
          text = '«Очаровательно. Словарный запас как у дверного косяка. Ещё одна такая реплика — и ты пойдёшь искать карты по карманам трупов.»';
          options.push({ label: 'Хорошо, без грубостей. Давай вернёмся к делу.', act: () => { step = 'intro'; renderStep(); } });
          options.push({ label: 'Иди к чёрту, умник.', act: () => refuseAndLeave('Профессор Кью стучит тростью и уходит: «Свободен.»') });
        } else if (step === 'after_card'){
          text = peacefulIntact
            ? '«Держи карту Научного руководителя (L2). И знаешь что странно? Ты до сих пор не пристрелил ни одного мирного. Для этого дурдома — почти чудо.»'
            : '«Держи карту L2. Только постарайся больше не оставлять за собой тела персонала.»';
          if (peacefulIntact && !npc.gaveExitPass){
            options.push({ label: 'Это значит, ты поможешь мне выйти?', act: () => { step = 'exit_offer'; renderStep(); } });
          }
          options.push({ label: 'Закрыть', act: close });
        } else if (step === 'exit_offer'){
          text = '«Вот одноразовый Пропуск на Выход. Он открывает ТОЛЬКО Gate A или Gate B — ни L1, ни L2, ни другие двери им не открыть. И после использования он сгорит. Не облажайся.»';
          options.push({ label: 'Забрать Пропуск на Выход', act: () => {
            npc.gaveExitPass = true;
            ctx.grantExitPass();
            close();
          }});
          options.push({ label: 'Пока оставить', act: close });
        }
      }

      card.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
          '<div>' +
            '<div style="font-size:15px;font-weight:800;color:' + (isHanji ? '#ffd36a' : (isFlowery ? '#ffe04d' : '#9fd8ff')) + ';">' + title + '</div>' +
            '<div style="font-size:10px;letter-spacing:.06em;color:#93a6bc;">' + badge + '</div>' +
          '</div>' +
          '<button type="button" data-close="1" style="background:#1c2635;border:1px solid #3c4d60;color:#cbd5e1;border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer;">✕</button>' +
        '</div>' +
        '<div style="font-size:13px;line-height:1.45;color:#dde5ef;margin-bottom:12px;padding:8px 10px;background:#0a0f16;border-radius:6px;border:1px solid #223042;">' + text + '</div>' +
        '<div data-opts="1" style="display:flex;flex-direction:column;gap:7px;"></div>';

      const btnX = card.querySelector('[data-close="1"]');
      if (btnX) btnX.addEventListener('click', close);
      const optsBox = card.querySelector('[data-opts="1"]');
      options.forEach(opt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = opt.label;
        b.style.cssText = 'text-align:left;padding:9px 12px;border-radius:6px;border:1px solid #3e5874;background:#192536;color:#e7edf5;font-size:13px;font-weight:600;cursor:pointer;';
        b.addEventListener('click', () => { if (Date.now() - openedAt < 250) return; opt.act(); });
        optsBox.appendChild(b);
      });
    }

    function close(){
      closeModal();
      if (ctx.onClose) ctx.onClose();
    }

    renderStep();
    host.appendChild(wrap);
    modalEl = wrap;
  }

  return { drawSpecialDetails, openModal, closeModal, HANJI_SECRET_LETTER, FLOWERY_SECRET_LETTER };
})();
