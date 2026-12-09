# Новые скины (v0.11.1+)

Файлы: skins/frost.css, skins/toxic.css, skins/bg-ocean.css, skins/target-radar.css
Правки:  index.html (4 <link> + кнопка фона), js/UI/shop.js (превью, флаг покупки, sync), js/UI/setting.js (кнопка фона), preview.html (кнопки для теста)

## Записи для сервера (Cloudflare Worker) — каталог и цены живут там, не в клиенте
| id        | category   | name           | price | description                              |
|-----------|------------|----------------|-------|------------------------------------------|
| frost     | weapon     | Мороз          | 90    | Ледяной скин: светлый корпус, пули-кристаллы |
| toxic     | weapon     | Токсин         | 150   | Кислотный скин: хазард-полосы, пули-капли   |
| bg_ocean  | background | Глубокий океан | 220   | Лучи света, пузыри, дно с водорослями      |
| tg_radar  | target     | Радар          | 120   | Мишени-радары с вращающейся развёрткой     |

Тест без сервера: открой preview.html — там есть кнопки новых скинов.

## ФПВ-дроны (мишени)
Файлы: skins/target-drone.css
Правки: index.html (1 <link>), js/UI/shop.js (id в PREVIEW_KNOWN), preview.html (кнопка и <link> для теста)

| id        | category | name      | price | description                                            |
|-----------|----------|-----------|-------|--------------------------------------------------------|
| tg_drone  | target   | ФПВ-дрон  | 140   | Мишени-квадрокоптеры: роторы с лопастями, стробоскоп   |

Класс на body: target-skin-drone (из id tg_drone). Тест без сервера: preview.html → «🛸 ФПВ-дрон».

