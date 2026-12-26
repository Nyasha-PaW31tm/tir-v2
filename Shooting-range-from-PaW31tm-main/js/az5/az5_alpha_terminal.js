(function(){
'use strict';
window.AZ5AlphaTerminal = function(root, onResult){

  'use strict';
  
  // ═══════════════ КОНСТАНТЫ И ПЕРЕМЕННЫЕ ═══════════════
  const START_TIME = 120.0;
  const LOCK_TIME = 30.0;
  const REBOOT_DURATION = 8000; 

  let timeLeft = START_TIME;
  let timerRunning = false;
  let lastTimestamp = performance.now();
  let rebootInProgress = false;
  let isPanelLocked = false;
  let isGameOver = false;
  
  let switchStates = [false, false, false, false];
  let targetSwitches = []; 
  
  let secretCode = [];
  let inputBuffer = [];
  let isRebootingDone = false;
  let isAbortUnlocked = false;
  
  let played50s = false;
  let played30s = false;

  // ЭЛЕМЕНТЫ УПРАВЛЕНИЯ И АУДИО
  let screenTimer, screenMessage, mainKeys, relayTarget, terminalBody, alarmLight;
  let audioBg, audio120, audio30, audioRebootSys, audioReboot50, audioBoom, audioKeycard, audioDefused;
  let allAudio = [];
  let buttons = [];

  // ═══════════════ ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ АУДИО ═══════════════
  function playSound(audioEl, volume = 1.0) {
  if (!audioEl) return;
  try {
    audioEl.pause();
    audioEl.currentTime = 0;
    audioEl.volume = volume;
    let p = audioEl.play();
    if (p !== undefined) {
      p.catch(e => {
        // Игнорируем AbortError, так как это штатное прерывание фокуса браузером
        if (e.name !== 'AbortError') {
          console.warn('Ошибка воспроизведения:', e);
        }
      });
    }
  } catch (e) {
    // Подавляем системные ошибки рассинхронизации
  }
}

  function pauseAllAudio() {
    allAudio.forEach(a => { 
      if (a) {
        a.pause();
        a.currentTime = 0;
      }
    });
  }

  // Разблокировка аудиотреков при первом же клике пользователя
  function unlockAudioTracks() {
    allAudio.forEach(a => {
      if (a) {
        a.currentTime = 0;
        let p = a.play();
        if (p !== undefined) {
          p.then(() => {
            a.pause();
            a.currentTime = 0;
          }).catch(e => {
            // Тихо гасим AbortError при разблокировке
          });
        }
      }
    });
  }

  // ═══════════════ ИНИЦИАЛИЗАЦИЯ СТРАНИЦЫ ═══════════════
  function initTerminal() {
    screenTimer = root.querySelector('#screenTimer');
    screenMessage = root.querySelector('#screenMessage');
    mainKeys = root.querySelector('#mainKeys');
    relayTarget = root.querySelector('#relayTarget');
    terminalBody = root.querySelector('#terminalBody');
    alarmLight = root.querySelector('#alarmLight');
    
    audioBg = root.querySelector('#sndBackground');
    audio120 = root.querySelector('#snd120');
    audio30 = root.querySelector('#snd30');
    audioRebootSys = root.querySelector('#sndRebootSys');
    audioReboot50 = root.querySelector('#sndReboot50');
    audioBoom = root.querySelector('#sndBoom');
    audioKeycard = root.querySelector('#sndKeycard');
    audioDefused = root.querySelector('#sndDefused');
    
    allAudio = [audioBg, audio120, audio30, audioRebootSys, audioReboot50, audioBoom, audioKeycard, audioDefused];

    // При повторной инициализации очищаем контейнер: клавиатура всегда ровно 12 клавиш.
    mainKeys.replaceChildren();
    buttons = [];
    // Генерация клавиатуры
    const keysData = ['PWR', 'N2', 'O2', 'SYS', 'CMD', 'RUN', 'HALT', 'FAN', 'GRD', 'AUX', 'RST', 'SEC'];
    const shuffledKeys = [...keysData].sort(() => Math.random() - 0.5);

    shuffledKeys.forEach(label => {
      const btn = document.createElement('button');
      btn.className = 'btn-key';
      btn.textContent = label;
      btn.addEventListener('pointerdown', (e) => onKeyPress(e, btn));
      mainKeys.appendChild(btn);
      buttons.push(btn);
    });
  }

  // ═══════════════ СТАРТ ИГРЫ ═══════════════
  window.startGame = function() {
    unlockAudioTracks(); // Разблокируем все MP3 треки для браузера

    root.querySelector('#introScreen').classList.add('hidden');
    root.querySelector('#gameScreen').classList.add('active');
    
      // 👇 ГЛУШИМ ГЛОБАЛЬНУЮ МУЗЫКУ ПРИ СТАРТЕ
    if (typeof MusicManager !== 'undefined') MusicManager.pause();
    
    targetSwitches = [Math.random() > 0.5, Math.random() > 0.5, Math.random() > 0.5, Math.random() > 0.5];
    relayTarget.innerText = `REQUIRED: A:${targetSwitches[0]?'ON':'OFF'} B:${targetSwitches[1]?'ON':'OFF'} C:${targetSwitches[2]?'ON':'OFF'} D:${targetSwitches[3]?'ON':'OFF'}`;
    
    updateUI();
    screenMessage.textContent = 'INITIATING DETONATION SEQUENCE...';
    screenMessage.className = '';

    // Если «Альфа» уже запущена (например, случайная детонация) — не запускаем второй запуск и вторую сирену!
    const sync = (window.AZ5 && typeof window.AZ5.getAlphaTerminalSyncState === 'function')
      ? window.AZ5.getAlphaTerminalSyncState()
      : null;
    if (sync && sync.active && sync.isRandom) {
      timeLeft = Math.max(0.1, Number(sync.timeLeft) || 90.0);
      played50s = (timeLeft <= 55.0);
      played30s = (timeLeft <= 35.0);
      if (timeLeft <= 35.0 && alarmLight) alarmLight.classList.add('active');
      updateUI();
      screenMessage.textContent = 'DETONATION IN PROGRESS — OVERRIDE ACTIVE';
      screenMessage.className = 'error';
      startActualTimer(true);
      return;
    }

    // Воспроизводим заглавный звук 120secSiren.mp3; при ошибке автовоспроизведения сразу запускаем таймер
    if (audio120) {
      audio120.onended = () => startActualTimer();
      audio120.onerror = () => startActualTimer();
      try {
        audio120.pause();
        audio120.currentTime = 0;
        audio120.volume = 0.8;
        const p = audio120.play();
        if (p && typeof p.catch === 'function') p.catch(() => startActualTimer());
      } catch (e) { startActualTimer(); }
      setTimeout(() => { if (!timerRunning && !isGameOver) startActualTimer(); }, 12000);
    } else {
      startActualTimer();
    }
  };

  function ensureSirenPlaying() {
    if (isGameOver || !audioBg) return;
    try {
      audioBg.loop = true;
      if (audioBg.paused) playSound(audioBg, 0.45);
    } catch (e) {}
  }

  function startActualTimer(skipBgSiren) {
    if (timerRunning || isGameOver) return;
    
    if (!skipBgSiren) screenMessage.textContent = '';
    timerRunning = true;
    lastTimestamp = performance.now();
    
    // Запускаем фоновую сирену (siren.mp3), если не идёт внешняя дорожка случайной Альфы
    if (audioBg && !skipBgSiren) {
      playSound(audioBg, 0.4);
    }
    
    requestAnimationFrame(tick);
  }

  // ═══════════════ ВЗАИМОДЕЙСТВИЕ С ПАНЕЛЬЮ ═══════════════
  window.toggleSwitch = function(index) {
    if (isPanelLocked || isGameOver || rebootInProgress || isRebootingDone) return;
    switchStates[index] = !switchStates[index];
    root.querySelector('#sw'+index).classList.toggle('on', switchStates[index]);
  };

  window.onCardSlot = function() {
    if (isGameOver || isPanelLocked || rebootInProgress) return;
    playSound(audioKeycard, 0.8);
    flashMessage('ACCESS DENIED. CAPTAIN CLEARANCE REQUIRED.', 'error');
  };

  window.onRedBtn = function() {
    if (isGameOver || isPanelLocked || rebootInProgress) return;
    if (isAbortUnlocked) {
      winGame();
    } else {
      flashMessage('MANUAL OVERRIDE DENIED.', 'error');
    }
  };

  function onKeyPress(e, btn) {
    e.preventDefault();
    if (rebootInProgress || !timerRunning || isPanelLocked || isGameOver) return;

    btn.classList.add('active');
    setTimeout(() => btn.classList.remove('active'), 150);

    const char = btn.textContent;

    if (isRebootingDone && !isAbortUnlocked) {
      if (char === secretCode[inputBuffer.length]) {
        inputBuffer.push(char);
        if (inputBuffer.length === secretCode.length) {
          isAbortUnlocked = true;
          flashMessage('OVERRIDE ACCEPTED. PRESS RED BTN.', 'success');
          root.querySelector('#redBtn').classList.add('active-abort');
        } else {
          screenMessage.className = '';
          screenMessage.textContent = `INPUT: ${inputBuffer.join(' > ')}`;
        }
      } else {
        inputBuffer = [];
        timeLeft = Math.max(0, timeLeft - 5);
        flashMessage('WRONG SEQUENCE -5s', 'error');
        checkLock();
      }
      return;
    }

    if (char === 'RST' && !isRebootingDone) {
      const isCorrect = switchStates.every((val, i) => val === targetSwitches[i]);
      if (isCorrect) {
        const isReal = Math.random() > 0.5;
        triggerReboot(isReal);
      } else {
        timeLeft = Math.max(0, timeLeft - 5);
        flashMessage('INTERLOCK FAIL -5s', 'error');
        checkLock();
      }
      return;
    }
  }

  // ═══════════════ ЛОГИКА ПЕРЕЗАГРУЗКИ ═══════════════
  function triggerReboot(isReal) {
    rebootInProgress = true;
    timerRunning = false;
    
    if (audioBg) audioBg.pause();
    
    root.classList.add('rebooting');
    relayTarget.innerText = `BYPASSING INTERLOCKS...`;
    
    playSound(audioRebootSys, 0.8);
    
    screenMessage.className = '';
    screenMessage.textContent = 'REBOOTING...';

    if (isReal) {
        const codeSource = ['N2', 'SYS', 'CMD', 'FAN', 'GRD', 'SEC'];
        const shuffled = [...codeSource].sort(() => Math.random() - 0.5);
        secretCode = [shuffled[0], shuffled[1], shuffled[2]];

        setTimeout(() => { if(rebootInProgress) screenMessage.textContent = 'MEM CHECK OK'; }, 2000);
        setTimeout(() => {
            if(rebootInProgress) {
                screenMessage.className = 'locked';
                screenMessage.innerHTML = `OVERRIDE CODE:<br>${secretCode.join(' > ')}`;
            }
        }, 4000);
    } else {
        setTimeout(() => {
            if(rebootInProgress) screenMessage.textContent = 'MEM CHECK FAILED';
        }, 4000);
    }

    setTimeout(() => {
      rebootInProgress = false;
      timerRunning = true;
      lastTimestamp = performance.now();
      root.classList.remove('rebooting');
      
      if (isReal) {
          timeLeft = 55.0; 
          isRebootingDone = true;
          relayTarget.innerText = `SYSTEM OVERRIDE READY`;
          screenMessage.className = '';
          screenMessage.textContent = `INPUT: WAITING...`;
      } else {
          flashMessage('SYS ERROR: REBOOT FAILED', 'error');
      }

      if (audioBg && !isPanelLocked) playSound(audioBg, 0.4);

      switchStates = [false, false, false, false];
      [0,1,2,3].forEach(i => root.querySelector('#sw'+i).classList.remove('on'));
      
      checkLock();
    }, REBOOT_DURATION);
  }

  function flashMessage(text, type) {
    screenMessage.className = type;
    screenMessage.textContent = text;
    terminalBody.classList.add('error-flash');
    
    setTimeout(() => {
      terminalBody.classList.remove('error-flash');
      if (isRebootingDone && !isAbortUnlocked && !rebootInProgress) {
          screenMessage.className = '';
          screenMessage.textContent = `INPUT: ${inputBuffer.length > 0 ? inputBuffer.join(' > ') : 'WAITING...'}`;
      } else if (!isPanelLocked && !isGameOver && !rebootInProgress) {
          screenMessage.textContent = '';
          screenMessage.className = '';
      }
    }, 1500);
  }

  function checkLock() { if (timeLeft <= LOCK_TIME && !isPanelLocked && !isRebootingDone) lockPanel(); }

  function lockPanel() {
    isPanelLocked = true;
    root.classList.add('panic', 'locked');
    if (audioBg) audioBg.pause();

    screenMessage.className = 'locked';
    screenMessage.innerHTML = `DETONATION IN PROGRESS<br><br>THE PANEL IS LOCKED`;
    
    buttons.forEach(b => b.style.pointerEvents = 'none');
  }

  function winGame() {
    isGameOver = true;
    timerRunning = false;
    root.classList.remove('panic', 'locked');
    terminalBody.style.borderColor = '#4ade80';
    setTimeout(() => { if (onResult) onResult(true); }, 1400);
    
    pauseAllAudio();
    alarmLight.classList.remove('active');

    playSound(audioDefused, 0.8);

    screenTimer.className = 'safe';
    screenMessage.className = 'success';
    screenMessage.textContent = 'READY';
    
    root.querySelector('#redBtn').classList.remove('active-abort');
    relayTarget.innerText = `BOMB DEFUSED`;
    buttons.forEach(b => b.style.pointerEvents = 'none');
  }

  function gameOver() {
    isGameOver = true;
    timerRunning = false;
    root.classList.remove('panic');
    
    pauseAllAudio();
    alarmLight.classList.remove('active');
    playSound(audioBoom, 1.0);

    screenTimer.className = 'red';
    screenMessage.className = 'error';
    screenMessage.textContent = 'BOOM';
    relayTarget.innerText = `DETONATION COMPLETE`;
    setTimeout(() => { if (onResult) onResult(false); }, 1800);
    buttons.forEach(b => b.style.pointerEvents = 'none');
  }

  function tick(now) {
    if (timerRunning && !rebootInProgress && !isGameOver) {
      const dt = (now - lastTimestamp) / 1000;
      timeLeft -= dt;
      
      // Воспроизведение ReloadDetonation50sec.mp3
      if (isRebootingDone && timeLeft <= 55.0 && !played50s) {
          played50s = true;
          if (audioReboot50) {
            audioReboot50.onended = ensureSirenPlaying;
            audioReboot50.onerror = ensureSirenPlaying;
            playSound(audioReboot50, 0.8);
          } else {
            ensureSirenPlaying();
          }
      }

      // Воспроизведение Detonation30sec.mp3
      if (timeLeft <= 35.0 && !played30s) {
          played30s = true;
          if (audio30) {
            audio30.onended = ensureSirenPlaying;
            audio30.onerror = ensureSirenPlaying;
            playSound(audio30, 0.9);
          } else {
            ensureSirenPlaying();
          }
          alarmLight.classList.add('active');
      }

      if (timeLeft <= LOCK_TIME && !isPanelLocked && !isRebootingDone) lockPanel();
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); return; }
    }
    lastTimestamp = now;
    updateUI();
    requestAnimationFrame(tick);
  }

  function updateUI() {
    if (isGameOver && timeLeft <= 0) return;

    const m = Math.floor(timeLeft / 60);
    const s = Math.floor(timeLeft % 60);
    const ms = Math.floor((timeLeft % 1) * 100);
    
    screenTimer.className = '';
    if (timeLeft > 60) screenTimer.classList.add('safe');
    else if (timeLeft > 30) screenTimer.classList.add('orange');
    else screenTimer.classList.add('red');

    screenTimer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(ms).padStart(2, '0')}`;
  }

initTerminal();
(function(){
  const sync = (window.AZ5 && typeof window.AZ5.getAlphaTerminalSyncState === 'function')
    ? window.AZ5.getAlphaTerminalSyncState()
    : null;
  if (sync && sync.active && sync.isRandom){
    window.startGame();
  }
})();
return {
  start: window.startGame,
  getState: function(){ return { timeLeft: timeLeft, timerRunning: timerRunning, isGameOver: isGameOver, isRebootingDone: isRebootingDone, isPanelLocked: isPanelLocked }; },
  stopAudio: function(){ pauseAllAudio(); },
  destroy: function(){ pauseAllAudio(); root.innerHTML=''; root.classList.remove('panic','locked','rebooting'); }
};
};
})();