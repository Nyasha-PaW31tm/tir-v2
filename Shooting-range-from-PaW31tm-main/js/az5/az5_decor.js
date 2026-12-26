/* AZ-5: настенные аварийные лампы, декор мебели и скрепление связанных записок */
window.AZ5_DATA = window.AZ5_DATA || {};
window.AZ5_DATA.DECOR = (function(){
  const TAU = Math.PI * 2;

  function buildWallLamps(ROOMS, grid, doorMap, MW, MH, T, CORRIDOR_ROOMS, GLASS_TILES){
    const glassSet = new Set((GLASS_TILES || []).map(g => g.y * MW + g.x));
    const isSolidWall = (x, y) => {
      if (x < 0 || y < 0 || x >= MW || y >= MH) return false;
      const i = y * MW + x;
      return grid[i] === 1 && !doorMap[i] && !glassSet.has(i);
    };
    const lamps = [];

    ROOMS.forEach((r, rid) => {
      const candidates = [];
      // Северная и южная стены (самые наглядные в top-down)
      for (let x = r.x; x < r.x + r.w; x++){
        const yN = r.y;
        if (grid[yN * MW + x] === 0 && isSolidWall(x, yN - 1)){
          candidates.push({ x: (x + 0.5) * T, y: yN * T + 3, tx: x, ty: yN - 1, side: 'n', room: rid });
        }
        const yS = r.y + r.h - 1;
        if (grid[yS * MW + x] === 0 && isSolidWall(x, yS + 1)){
          candidates.push({ x: (x + 0.5) * T, y: (yS + 1) * T - 3, tx: x, ty: yS + 1, side: 's', room: rid });
        }
      }
      // Западная и восточная стены как запасной/дополнительный вариант
      for (let y = r.y; y < r.y + r.h; y++){
        const xW = r.x;
        if (grid[y * MW + xW] === 0 && isSolidWall(xW - 1, y)){
          candidates.push({ x: xW * T + 3, y: (y + 0.5) * T, tx: xW - 1, ty: y, side: 'w', room: rid });
        }
        const xE = r.x + r.w - 1;
        if (grid[y * MW + xE] === 0 && isSolidWall(xE + 1, y)){
          candidates.push({ x: (xE + 1) * T - 3, y: (y + 0.5) * T, tx: xE + 1, ty: y, side: 'e', room: rid });
        }
      }
      if (!candidates.length) return;

      const isCorr = CORRIDOR_ROOMS && CORRIDOR_ROOMS.has(rid);
      const maxDim = Math.max(r.w, r.h);
      let count = 1;
      if (isCorr){
        count = Math.max(2, Math.min(7, Math.floor(maxDim / 8)));
      } else if (maxDim >= 10 || (r.w * r.h) >= 60){
        count = 3;
      } else if (maxDim >= 7 || (r.w * r.h) >= 36){
        count = 2;
      }
      // Приоритет северной/южной грани стены для ровной расстановки
      const ns = candidates.filter(c => c.side === 'n');
      const pool = ns.length >= count ? ns : (candidates.filter(c => c.side === 'n' || c.side === 's').length >= count ? candidates.filter(c => c.side === 'n' || c.side === 's') : candidates);
      const chosen = [];
      for (let i = 0; i < count; i++){
        const idx = Math.floor((i + 0.5) * pool.length / count);
        const c = pool[Math.min(pool.length - 1, idx)];
        if (!chosen.some(o => Math.hypot(o.x - c.x, o.y - c.y) < T * 1.4)){
          chosen.push({ ...c, phase: (rid * 1.37 + i * 0.92) % TAU });
        }
      }
      if (!chosen.length) chosen.push({ ...pool[0], phase: (rid * 1.37) % TAU });
      chosen.forEach(c => lamps.push(c));
    });
    return lamps;
  }

  function drawWallLamps(ctx, lamps, opts){
    if (!lamps || !lamps.length) return;
    const { now, alarmActive, explored, seen, MW, T } = opts;
    lamps.forEach(l => {
      const gx = Math.floor(l.x / T), gy = Math.floor(l.y / T);
      const isExp = explored && (explored[l.ty * MW + l.tx] || explored[gy * MW + gx]);
      const visNow = seen && seen(l.x, l.y);
      if (!isExp && !visNow) return;

      const s = 0.5 + 0.5 * Math.sin(now * 7.2 + l.phase);
      const flash = alarmActive ? (s > 0.35 ? 1 : 0.18) : 0;
      ctx.save();
      ctx.globalAlpha = visNow ? 1 : 0.55;

      // Ореол аварийной сигнализации при Альфе или Мёртвой Руке
      if (alarmActive && visNow && flash > 0.2){
        const rad = 26 + 18 * s;
        const grd = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, rad);
        grd.addColorStop(0, 'rgba(255, 58, 42, ' + (0.62 * s).toFixed(2) + ')');
        grd.addColorStop(0.5, 'rgba(255, 32, 24, ' + (0.24 * s).toFixed(2) + ')');
        grd.addColorStop(1, 'rgba(255, 20, 10, 0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(l.x, l.y, rad, 0, TAU);
        ctx.fill();
      }

      // Корпус настенной лампы (ориентирован по грани стены)
      const hor = (l.side === 'n' || l.side === 's');
      const bw = hor ? 12 : 6, bh = hor ? 6 : 12;
      ctx.fillStyle = '#20242c';
      ctx.fillRect(l.x - bw / 2, l.y - bh / 2, bw, bh);
      ctx.strokeStyle = '#5d6673';
      ctx.lineWidth = 1;
      ctx.strokeRect(l.x - bw / 2, l.y - bh / 2, bw, bh);

      // Стекло индикатора
      if (alarmActive && flash > 0.5){
        ctx.fillStyle = '#ff3828';
        ctx.beginPath(); ctx.arc(l.x, l.y, 3.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe0d6';
        ctx.beginPath(); ctx.arc(l.x, l.y, 1.4, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = alarmActive ? '#7d1e18' : '#581f1f';
        ctx.beginPath(); ctx.arc(l.x, l.y, 2.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawCustomFurniture(ctx, f, powerOut, now){
    const hw = f.w / 2, hh = f.h / 2;
    if (f.type === 'sofa'){
      // Спинка и подлокотники дивана
      ctx.fillStyle = '#3b242a';
      ctx.fillRect(-hw, -hh, f.w, hh * 0.52);
      ctx.fillRect(-hw, -hh, 6, f.h);
      ctx.fillRect(hw - 6, -hh, 6, f.h);
      // Подушки сиденья
      ctx.fillStyle = f.searched ? '#2c2830' : '#6c3e48';
      const cw = (f.w - 14) / 2;
      ctx.fillRect(-hw + 6, -hh + hh * 0.52, cw - 1, f.h - hh * 0.52 - 2);
      ctx.fillRect(-hw + 7 + cw, -hh + hh * 0.52, cw - 1, f.h - hh * 0.52 - 2);
      return true;
    }
    if (f.type === 'washer'){
      // Корпус стиральной машины
      ctx.fillStyle = f.searched ? '#6e7680' : '#c6d0da';
      ctx.fillRect(-hw + 1, -hh + 1, f.w - 2, f.h - 2);
      // Панель управления
      ctx.fillStyle = '#323c48';
      ctx.fillRect(-hw + 2, -hh + 2, f.w - 4, 5);
      // Круглый люк
      ctx.fillStyle = '#1b2836';
      ctx.beginPath(); ctx.arc(0, 3, Math.min(hw, hh) - 5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#7b8c9e'; ctx.lineWidth = 1.5; ctx.stroke();
      // Индикатор работы
      if (!powerOut){
        ctx.fillStyle = Math.sin(now * 3.5 + f.x) > 0 ? '#43d986' : '#ffd24a';
        ctx.fillRect(hw - 6, -hh + 3.5, 3, 2);
      }
      return true;
    }
    if (f.type === 'nightstand'){
      ctx.fillStyle = f.searched ? '#2d2824' : '#584638';
      ctx.fillRect(-hw + 1, -hh + 1, f.w - 2, f.h - 2);
      ctx.strokeStyle = '#8b735c'; ctx.lineWidth = 1;
      ctx.strokeRect(-hw + 3, -hh + 4, f.w - 6, hh - 3);
      ctx.fillStyle = '#c8a66a';
      ctx.fillRect(-2, -hh + 7, 4, 2);
      return true;
    }
    if (f.type === 'sink'){
      ctx.fillStyle = '#cbd6df';
      ctx.fillRect(-hw + 1, -hh + 1, f.w - 2, f.h - 2);
      ctx.fillStyle = '#4c6578';
      ctx.fillRect(-hw + 4, -hh + 4, f.w - 8, f.h - 8);
      ctx.fillStyle = '#8da0b0';
      ctx.fillRect(-1.5, -hh + 1, 3, 6);
      return true;
    }
    if (f.type === 'toilet'){
      ctx.fillStyle = '#cfd8e0';
      ctx.fillRect(-hw + 2, -hh + 1, f.w - 4, 6);
      ctx.beginPath();
      ctx.ellipse(0, 3, Math.max(4, hw - 4), Math.max(5, hh - 4), 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3b5163';
      ctx.beginPath();
      ctx.ellipse(0, 3, Math.max(2, hw - 6), Math.max(3, hh - 6), 0, 0, TAU);
      ctx.fill();
      return true;
    }
    return false;
  }

  function groupHistory(history){
    const out = [];
    const bySeries = new Map();
    (history || []).forEach(h => {
      if (h && h.series){
        if (!bySeries.has(h.series)){
          const g = {
            isSeries: true,
            series: h.series,
            seriesTitle: h.seriesTitle || 'Скреплённый документ',
            total: h.total || 1,
            parts: []
          };
          bySeries.set(h.series, g);
          out.push(g);
        }
        const g = bySeries.get(h.series);
        if (!g.parts.some(p => p.title === h.title)){
          g.parts.push(h);
          g.parts.sort((a, b) => (a.part || 0) - (b.part || 0));
        }
        if ((h.total || 0) > g.total) g.total = h.total;
      } else if (h){
        out.push({ isSeries: false, item: h });
      }
    });
    return out;
  }


  function fmtDecontamTime(sec){
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    const cs = Math.min(99, Math.floor((s - Math.floor(s)) * 100 + 1e-6));
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0') + '.' + String(cs).padStart(2, '0');
  }

  function drawKppScreens(ctx, G, opts){
    if (!G || !G.p || !opts) return;
    const { now, T, ROOM } = opts;
    const kppARooms = new Set([ROOM.KPP_A_BOOTH, ROOM.KPP_A_L, ROOM.KPP_A_R, ROOM.KPP_A_PASS]);
    const kppBRooms = new Set([ROOM.KPP_B_BOOTH, ROOM.KPP_B_L, ROOM.KPP_B_R, ROOM.KPP_B_PASS]);
    const inA = kppARooms.has(G.p.room);
    const inB = kppBRooms.has(G.p.room);
    if (!inA && !inB) return;

    const screens = [];
    if (inA) screens.push({ cx: 14.5 * T, bottomY: 32.0 * T - 6, label: 'КПП ЗЛС A' });
    if (inB) screens.push({ cx: 39.5 * T, bottomY: 32.0 * T - 6, label: 'КПП ЗЛС B' });

    const steril = G.steril || { timeLeft: 900, gasOn: false };
    const tLeft = Math.max(0, steril.timeLeft || 0);
    const gasOn = !!steril.gasOn;
    const isIntro = !gasOn && now < 4.5;
    const isUrgent = !gasOn && tLeft <= 30;
    const blink = (Math.sin(now * 8.0) > 0);

    const w = 196, h = 76;
    screens.forEach(sc => {
      const x = sc.cx - w / 2, y = sc.bottomY - h;
      ctx.save();
      // Внешняя рамка монитора
      ctx.fillStyle = '#050608';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.strokeStyle = gasOn ? '#b82a2a' : isUrgent ? (blink ? '#ff5544' : '#7a2a24') : '#38404b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);

      // Лёгкая сетка / сканлайн
      ctx.fillStyle = '#030406';
      ctx.fillRect(x, y, w, h);

      ctx.textAlign = 'center';
      if (isIntro){
        // Экран 1: C.A.S.S.I.E. анализ угроз (по скриншоту 10394.jpg)
        ctx.fillStyle = '#cfd6de';
        ctx.font = '600 8px system-ui, sans-serif';
        ctx.fillText('АНАЛИЗ УГРОЗ В ПРОЦЕССЕ', sc.cx, y + 14);
        ctx.strokeStyle = '#e7edf5';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(sc.cx - 72, y + 20, 144, 34);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 20px system-ui, sans-serif';
        ctx.fillText('C. A. S. S. I. E.', sc.cx, y + 41);
        ctx.fillStyle = '#cfd6de';
        ctx.font = '600 6.5px system-ui, sans-serif';
        ctx.fillText('ЦЕНТРАЛЬНАЯ АВТОНОМНАЯ СИСТЕМА', sc.cx, y + 50);
        ctx.fillStyle = '#b9c3cf';
        ctx.font = '600 8px system-ui, sans-serif';
        ctx.fillText('ПОДГОТОВКА СИСТЕМ БЕЗОПАСНОСТИ', sc.cx, y + 67);
      } else if (gasOn){
        // Экран 4: Стерилизация активна
        ctx.fillStyle = '#ff4c3d';
        ctx.font = '700 8.5px system-ui, sans-serif';
        ctx.fillText('СТЕРИЛИЗАЦИЯ АКТИВНА', sc.cx, y + 16);
        ctx.fillStyle = '#ff5c4a';
        ctx.font = '700 28px ui-monospace, monospace';
        ctx.fillText('00:00.00', sc.cx, y + 48);
        ctx.fillStyle = '#ff8a7a';
        ctx.font = '700 8.5px system-ui, sans-serif';
        ctx.fillText('ЗЛС ЗАБЛОКИРОВАНА', sc.cx, y + 66);
      } else if (isUrgent){
        // Экран 3: Последние 30 секунд (по низу скриншота 10396.jpg)
        ctx.fillStyle = blink ? '#ff6a4a' : '#8a352a';
        ctx.font = '700 9px system-ui, sans-serif';
        ctx.fillText('! ПОКИНЬТЕ ЗОНУ !', sc.cx, y + 16);
        ctx.fillStyle = '#ff966e';
        ctx.font = '700 28px ui-monospace, monospace';
        ctx.fillText(fmtDecontamTime(tLeft), sc.cx, y + 48);
        ctx.fillStyle = blink ? '#ff6a4a' : '#8a352a';
        ctx.font = '700 9px system-ui, sans-serif';
        ctx.fillText('! ЭВАКУИРУЙТЕСЬ !', sc.cx, y + 66);
      } else {
        // Экран 2: Обычный отсчёт стерилизации (по скриншотам 10395.jpg / 10396.jpg)
        ctx.fillStyle = '#d5dbe3';
        ctx.font = '600 8px system-ui, sans-serif';
        ctx.fillText('СТЕРИЛИЗАЦИЯ НАЧНЁТСЯ ЧЕРЕЗ', sc.cx, y + 16);
        ctx.fillStyle = '#d98a64';
        ctx.font = '700 28px ui-monospace, monospace';
        ctx.fillText(fmtDecontamTime(tLeft), sc.cx, y + 48);
        ctx.fillStyle = '#c85a45';
        ctx.font = '600 8.5px system-ui, sans-serif';
        ctx.fillText('ПОЖАЛУЙСТА, ПОКИНЬТЕ ЗОНУ', sc.cx, y + 66);
      }

      // Небольшой кронштейн вниз к стене КПП
      ctx.fillStyle = '#252a32';
      ctx.fillRect(sc.cx - 10, sc.bottomY - 1, 20, 6);
      ctx.restore();
    });
  }

  return { buildWallLamps, drawWallLamps, drawCustomFurniture, groupHistory, drawKppScreens };
})();
