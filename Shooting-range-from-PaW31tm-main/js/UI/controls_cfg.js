/* ═══════════════════════════════════════════════════════════════
   CONTROLS CFG — глобальное альтер-управление для всей Deadeye
   Работает в Настройках и в Паузе, хранится локально в Storage.
   ═══════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  const KEY = 'controls_cfg';
  const DEFAULTS = { enabled: false, scale: 1.0, layout: 'auto', mirror: false };

  function readRaw(){
    try {
      if (typeof Storage !== 'undefined' && typeof Storage.get === 'function'){
        return Storage.get(KEY, '');
      }
      return localStorage.getItem('tir_' + KEY) || '';
    } catch(e){ return ''; }
  }
  function writeRaw(v){
    try {
      if (typeof Storage !== 'undefined' && typeof Storage.set === 'function'){
        Storage.set(KEY, v);
      } else {
        localStorage.setItem('tir_' + KEY, v);
      }
    } catch(e){}
  }

  let cfg = Object.assign({}, DEFAULTS);
  try {
    const raw = readRaw();
    if (raw){
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object'){
        cfg = {
          enabled: !!parsed.enabled,
          scale: Math.min(1.35, Math.max(0.8, Number(parsed.scale) || 1.0)),
          layout: ['auto', 'portrait', 'landscape'].includes(parsed.layout) ? parsed.layout : 'auto',
          mirror: !!parsed.mirror
        };
      }
    }
  } catch(e){}

  function apply(){
    if (!document || !document.body) return;
    const b = document.body;
    b.classList.toggle('alt-controls', !!cfg.enabled);
    b.classList.toggle('ctrl-landscape', !!cfg.enabled && cfg.layout === 'landscape');
    b.classList.toggle('ctrl-portrait', !!cfg.enabled && cfg.layout === 'portrait');
    b.classList.toggle('ctrl-mirror', !!cfg.enabled && !!cfg.mirror);
    document.documentElement.style.setProperty('--ctrl-scale', String(cfg.enabled ? cfg.scale : 1));
    renderAll();
  }

  function save(){
    writeRaw(JSON.stringify(cfg));
    apply();
  }

  function set(patch){
    if (!patch || typeof patch !== 'object') return;
    if ('enabled' in patch) cfg.enabled = !!patch.enabled;
    if ('scale' in patch) cfg.scale = Math.min(1.35, Math.max(0.8, Number(patch.scale) || 1.0));
    if ('layout' in patch && ['auto', 'portrait', 'landscape'].includes(patch.layout)) cfg.layout = patch.layout;
    if ('mirror' in patch) cfg.mirror = !!patch.mirror;
    save();
  }

  function get(){
    return { enabled: cfg.enabled, scale: cfg.scale, layout: cfg.layout, mirror: cfg.mirror };
  }

  function buildSlotHtml(){
    const dis = cfg.enabled ? '' : ' disabled';
    return (
      '<h3>🎮 Альтер-управление</h3>' +
      '<div class="setting">' +
        '<span>Адаптивная раскладка</span>' +
        '<button type="button" class="toggle ' + (cfg.enabled ? 'on' : 'off') + '" data-ac="enabled">' + (cfg.enabled ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
      '</div>' +
      '<div class="ac-opts' + (cfg.enabled ? '' : ' ac-dim') + '">' +
        '<div class="ac-row"><span>Ориентация</span>' +
          '<div class="ac-seg">' +
            '<button type="button" data-ac="layout" data-val="auto" class="' + (cfg.layout === 'auto' ? 'active' : '') + '"' + dis + '>Авто</button>' +
            '<button type="button" data-ac="layout" data-val="portrait" class="' + (cfg.layout === 'portrait' ? 'active' : '') + '"' + dis + '>Верт.</button>' +
            '<button type="button" data-ac="layout" data-val="landscape" class="' + (cfg.layout === 'landscape' ? 'active' : '') + '"' + dis + '>Гориз.</button>' +
          '</div>' +
        '</div>' +
        '<div class="ac-row"><span>Размер кнопок</span>' +
          '<div class="ac-seg">' +
            '<button type="button" data-ac="scale" data-val="0.85" class="' + (Math.abs(cfg.scale - 0.85) < 0.05 ? 'active' : '') + '"' + dis + '>S</button>' +
            '<button type="button" data-ac="scale" data-val="1" class="' + (Math.abs(cfg.scale - 1) < 0.05 ? 'active' : '') + '"' + dis + '>M</button>' +
            '<button type="button" data-ac="scale" data-val="1.25" class="' + (Math.abs(cfg.scale - 1.25) < 0.05 ? 'active' : '') + '"' + dis + '>L</button>' +
          '</div>' +
        '</div>' +
        '<div class="setting" style="margin-top:6px;">' +
          '<span>Зеркалить (под левшу)</span>' +
          '<button type="button" class="toggle ' + (cfg.mirror ? 'on' : 'off') + '" data-ac="mirror"' + dis + '>' + (cfg.mirror ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderAll(){
    if (!document || !document.querySelectorAll) return;
    document.querySelectorAll('[data-alt-controls-slot]').forEach(slot => {
      slot.innerHTML = buildSlotHtml();
      slot.querySelectorAll('[data-ac]').forEach(btn => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.ac;
          if (k === 'enabled') set({ enabled: !cfg.enabled });
          else if (k === 'mirror') set({ mirror: !cfg.mirror });
          else if (k === 'layout') set({ layout: btn.dataset.val });
          else if (k === 'scale') set({ scale: parseFloat(btn.dataset.val) });
        });
      });
    });
  }

  window.ControlsCfg = { get, set, apply, renderAll };
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
