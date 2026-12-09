/* ═══════════════════════════════════════════════════════════════
   КАРТОЧНЫЙ ШУЛЕР — ШАГ 3: Интерфейс и связка движка
   ═══════════════════════════════════════════════════════════════ */
(function(root) {
'use strict';

const ShulerUI = (() => {
    let state = null;
    let container = null;
    let elements = {};
    let botTimeout = null;
    let unoCheckInterval = null; // Таймер проверки УНО

    function init(containerId, difficulty = 'easy') {
        container = document.getElementById(containerId);
        if (!container) return;
        
        const screenOverlay = document.getElementById('screenShuler');
        if (screenOverlay) screenOverlay.classList.remove('hidden');

        container.classList.remove('hidden'); 

        state = ShulerEngine.createGame({ players: 2, names: ['Игрок', 'Дилер'] });
        
        container.innerHTML = `
            <button class="sh-btn" style="position: absolute; top: max(12px, env(safe-area-inset-top)); left: 15px; z-index: 100; padding: 6px 12px;" onclick="ShulerUI.close()">← ВЫЙТИ</button>
            
            <div class="sh-opp" id="sh-opp"></div>
            <div class="sh-mid" id="sh-mid"></div>
            <div class="sh-me" id="sh-me"></div>
            <div class="sh-fx" id="sh-fx"></div>
        `;

        elements = {
            opp: document.getElementById('sh-opp'),
            mid: document.getElementById('sh-mid'),
            me: document.getElementById('sh-me'),
            fx: document.getElementById('sh-fx')
        };

        // Никаких интервалов и штрафов за УНО. Играем в кайф.

        render();
        checkTurn();
    }

    function render() {
        if (!state) return;

        // ─── РЕНДЕР СОПЕРНИКА ───
        const oppHandHTML = state.players[1].hand.map((c, i) => {
            const rotate = (i - state.players[1].hand.length / 2) * 5;
            return ShulerCards.backHTML({ cls: 'sh-opp-card', style: `transform: rotate(${rotate}deg) translateY(${Math.abs(rotate)}px)` });
        }).join('');
        
        elements.opp.innerHTML = `
            <div class="sh-opp-head">
                <span>ДИЛЕР</span>
                <span class="sh-badge">${state.players[1].hand.length}</span>
            </div>
            <div class="sh-opp-fan">${oppHandHTML}</div>
        `;

        // ─── РЕНДЕР ЦЕНТРА ───
        const topCard = ShulerEngine.topCard(state);
        elements.mid.innerHTML = `
            <div class="sh-deck" id="sh-draw-btn" onclick="ShulerUI.draw()">
                ${ShulerCards.backHTML({ cls: 'sh-deck-card' })}
                <div class="sh-count">${state.drawPile.length} в колоде</div>
            </div>
            <div class="sh-discard">
                <div class="sh-ring" style="--rc: var(--c-${state.color}); --rg: var(--cg-${state.color});"></div>
                ${ShulerCards.cardHTML(topCard, { cls: 'sh-pile-card' })}
            </div>
        `;

        // ─── РЕНДЕР ИГРОКА ───
        const myHand = state.players[0].hand;
        const isMyTurn = state.current === 0 && state.winner === null;
        
        const handHTML = myHand.map((c, i) => {
            const isPlayable = isMyTurn && ShulerEngine.canPlay(state, c);
            const cls = isPlayable ? 'ok' : 'no';
            
            const center = myHand.length / 2;
            const offset = i - center + 0.5;
            const r = offset * 4;
            const x = offset * 35;
            const y = Math.abs(offset) * 6;
            
            const style = `--x: ${x}px; --y: ${y}px; --r: ${r}deg; z-index: ${i};`;
            return ShulerCards.cardHTML(c, { cls, style });
        }).join('');

        // 👇 КНОПКА УНО ТЕПЕРЬ ТОЛЬКО НА 1 КАРТЕ
        let unoBtnHTML = '';
        if (myHand.length === 1 && !state.players[0].saidUno) {
            unoBtnHTML = `<button class="sh-uno urgent" id="sh-uno-btn" onclick="ShulerUI.sayUno()">УНО!</button>`;
        }

        elements.me.innerHTML = `
            <div class="sh-bar">
                <div class="sh-status ${isMyTurn ? 'me' : ''}">
                    ${isMyTurn ? 'ВАШ ХОД' : 'ХОД ДИЛЕРА...'}
                </div>
                <div class="sh-actions">
                    ${unoBtnHTML}
                </div>
            </div>
            <div class="sh-hand" id="sh-hand">
                ${handHTML}
            </div>
        `;

        if (isMyTurn) {
            elements.me.querySelectorAll('.sh-card.ok').forEach((el) => {
                const cardObj = myHand.find(c => c.id === el.dataset.id);
                if (cardObj) el.onclick = () => tryPlayCard(cardObj);
            });
        }
    }

    function sayUno() {
        if (!state) return;
        // Ставим флаг, чтобы кнопка исчезла
        state.players[0].saidUno = true; 
        
        // Вызываем движок
        ShulerEngine.callUno(state, 0);
        
        // Зеленый баннер
        showBanner('УНО!', '#4ade80'); 
        
        render();
    }

    function showBanner(text, color) {
        if (!elements.fx) return;
        const banner = document.createElement('div');
        
        // 👇 ВОТ ТУТ БЫЛА ОШИБКА: нужен класс "show" для анимации
        banner.className = 'sh-banner show'; 
        
        banner.style.setProperty('--bc', color || '#ff2d55');
        banner.textContent = text;
        elements.fx.appendChild(banner);
        
        // Удаляем через 1 секунду
        setTimeout(() => banner.remove(), 1000);
    }

    function tryPlayCard(card) {
        if (state.current !== 0) return;

        if (ShulerEngine.isWild(card)) {
            showColorPicker((chosenColor) => {
                if (chosenColor) executePlay(card, chosenColor);
            });
        } else {
            executePlay(card);
        }
    }

    function executePlay(card, chosenColor) {
        const res = ShulerEngine.playCard(state, 0, card.id, chosenColor);
        if (res.ok) {
            render();
            checkTurn();
        }
    }

    function showColorPicker(callback) {
        const picker = document.createElement('div');
        picker.className = 'sh-picker';
        picker.innerHTML = `
            <h3>ВЫБЕРИ ЦВЕТ</h3>
            <div class="sh-picker-row">
                <div class="sh-pick" style="--pc:#ff2d55; --pg:rgba(255,45,85,.6)" data-color="red"></div>
                <div class="sh-pick" style="--pc:#1fa2ff; --pg:rgba(31,162,255,.6)" data-color="blue"></div>
                <div class="sh-pick" style="--pc:#2dff7a; --pg:rgba(45,255,122,.6)" data-color="green"></div>
                <div class="sh-pick" style="--pc:#ffe14a; --pg:rgba(255,225,74,.6)" data-color="yellow"></div>
            </div>
        `;
        elements.fx.appendChild(picker);

        picker.querySelectorAll('.sh-pick').forEach(el => {
            el.onclick = () => {
                const color = el.dataset.color;
                picker.remove();
                callback(color);
            };
        });
    }

    function draw() {
        if (state.current !== 0) return;
        const res = ShulerEngine.drawCard(state, 0);
        if (res.ok) {
            render();
            if (res.turnEnded) checkTurn();
        }
    }

    function checkTurn() {
        if (state.winner !== null) {
            clearInterval(unoCheckInterval);
            setTimeout(() => {
                showEndScreen(state.winner === 0);
            }, 600); 
            return;
        }

        if (state.current === 1) {
            clearTimeout(botTimeout);
            botTimeout = setTimeout(botTurn, 1500); 
        }
    }

    function botTurn() {
        if (state.current !== 1 || state.winner !== null) return;

        // 👇 БОТ КРИЧИТ УНО ТОЛЬКО НА 1 КАРТЕ (и только один раз)
        if (state.players[1].hand.length === 1 && !state.players[1].saidUno) {
            ShulerEngine.callUno(state, 1);
            showBanner('ДИЛЕР КРИЧИТ УНО!', '#ff2d55');
        }

        const playable = ShulerEngine.getPlayableCards(state, 1);
        
        if (playable.length > 0) {
            // Сортируем карты так, чтобы бот сначала скидывал обычные цифры
            playable.sort((a, b) => {
                const getWeight = (c) => {
                    if (c.type === 'num') return 1;
                    if (c.type === 'skip' || c.type === 'reverse') return 2;
                    if (c.type === 'draw2') return 3;
                    if (c.type === 'wild') return 4;
                    if (c.type === 'wild4') return 5;
                    return 0;
                };
                return getWeight(a) - getWeight(b);
            });

            const card = playable[0]; 
            
            let chosenColor;
            if (ShulerEngine.isWild(card)) {
                const colorCounts = { red: 0, blue: 0, green: 0, yellow: 0 };
                state.players[1].hand.forEach(c => {
                    if (c.color !== 'wild') colorCounts[c.color]++;
                });
                
                let bestColor = 'red';
                let maxCount = -1;
                for (const [color, count] of Object.entries(colorCounts)) {
                    if (count > maxCount) {
                        maxCount = count;
                        bestColor = color;
                    }
                }
                chosenColor = bestColor;
            }
            
            const res = ShulerEngine.playCard(state, 1, card.id, chosenColor);
            if (res.ok) {
                render();
                checkTurn();
            }
        } else {
            const res = ShulerEngine.drawCard(state, 1);
            if (res.ok) {
                render();
                if (res.turnEnded) {
                    checkTurn(); 
                } else {
                    botTimeout = setTimeout(botTurn, 1000);
                }
            }
        }
    }

    function showEndScreen(isWin) {
        const screen = document.createElement('div');
        screen.className = 'sh-end';
        
        if (isWin) {
            screen.innerHTML = `
                <div style="color: #4ade80; text-shadow: 0 0 20px #4ade80;">ВЫ ПОБЕДИЛИ!</div>
                <button class="sh-btn" onclick="ShulerUI.init('${container.id}')" style="margin-top:20px; padding: 15px 30px;">ЗАНОВО</button>
            `;
        } else {
            screen.innerHTML = `
                <div style="color: #ff2d55; text-shadow: 0 0 20px #ff2d55;">ДИЛЕР ПОБЕДИЛ</div>
                <button class="sh-btn" onclick="ShulerUI.init('${container.id}')" style="margin-top:20px; padding: 15px 30px;">ЗАНОВО</button>
            `;
        }
        
        elements.fx.appendChild(screen);
    }

    function close() {
        clearTimeout(botTimeout);
        if (container) {
            container.classList.add('hidden');
            container.innerHTML = ''; 
        }
        const screenOverlay = document.getElementById('screenShuler');
        if (screenOverlay) screenOverlay.classList.add('hidden');

        if (typeof Menu !== 'undefined' && Menu.showMain) {
            Menu.showMain();
        } else {
            document.getElementById('screenMain').classList.remove('hidden');
        }
    }

    return { init, draw, sayUno, close };
})();

root.ShulerUI = ShulerUI;
})(typeof window !== 'undefined' ? window : globalThis);