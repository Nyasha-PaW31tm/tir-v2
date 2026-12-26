/* ═══════════════════════════════════════════════════════════════
   ОРУЖИЕ: СТАНДАРТНОЕ РУЖЬЁ (default)
   1 выстрел = 1 пуля по прямой к прицелу.
   ═══════════════════════════════════════════════════════════════ */

(function(){

  Weapons.register('default', {

    /* Название для UI */
    name: 'Ружьё',

    /* Обработчик выстрела */
    fire(){
      const G = Game._internals;
      if (!G || !G.getGame()) return;

      /* Проверка: лазер сейчас активен — блок */
      if (window._laserActive) return;

      const rifleWrap = document.getElementById('rifleWrap');
      const flash = document.getElementById('muzzleFlash');

      /* Стата */
      G.addShot();
      G.addRecentShot();

      /* Звук */
      G.playSfx('shot');

      /* Анимация отдачи + вспышка */
      if (rifleWrap){
        rifleWrap.classList.remove('recoil');
        void rifleWrap.offsetWidth;
        rifleWrap.classList.add('recoil');
      }
      if (flash){
        flash.classList.remove('fire');
        void flash.offsetWidth;
        flash.classList.add('fire');
      }

      /* Пуля */
      G.spawnBullet(0, 0, false);

      /* Проверка попадания */
      const aim = G.getAim();
      const hit = G.findHit(aim.x, aim.y);
      if (hit){
        G.hitTarget(hit);
      } else {
        G.miss();
      }
    },

    /* КД нет */
    canFire(){
      return !window._laserActive;
    },

    /* Сброс — нечего сбрасывать */
    reset(){}
  });


  /* ★ Скин «Протокол АЗ-5» на стандартное ружьё: 35% шанс зелёного радиоактивного выстрела */
  let radTimer = 0;
  Weapons.register('az5_proto', {
    name: 'Протокол АЗ-5',
    fire(){
      const G = Game._internals;
      if (!G || !G.getGame()) return;
      if (window._laserActive) return;

      const isRad = Math.random() < 0.35;
      if (isRad){
        document.body.classList.add('az5-rad-pulse');
        if (radTimer) clearTimeout(radTimer);
        radTimer = setTimeout(() => { document.body.classList.remove('az5-rad-pulse'); }, 240);
      } else {
        document.body.classList.remove('az5-rad-pulse');
      }

      const rifleWrap = document.getElementById('rifleWrap');
      const flash = document.getElementById('muzzleFlash');
      G.addShot();
      G.addRecentShot();
      G.playSfx('shot');
      if (rifleWrap){ rifleWrap.classList.remove('recoil'); void rifleWrap.offsetWidth; rifleWrap.classList.add('recoil'); }
      if (flash){ flash.classList.remove('fire'); void flash.offsetWidth; flash.classList.add('fire'); }
      G.spawnBullet(0, 0, false);
      const aim = G.getAim();
      const hit = G.findHit(aim.x, aim.y);
      if (hit) G.hitTarget(hit); else G.miss();
    },
    canFire(){ return !window._laserActive; },
    reset(){
      if (radTimer) clearTimeout(radTimer);
      document.body.classList.remove('az5-rad-pulse');
    }
  });

})();