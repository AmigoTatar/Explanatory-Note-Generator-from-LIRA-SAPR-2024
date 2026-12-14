# Генератор Пояснительной записки из ЛИРА-САПР 2024 (`.xlsx` → `.docx`)

[![Offline Ready](https://shields.io "Offline Ready")](#особенности)
[![Stack: Vanilla JS](https://shields.io "Stack: Vanilla JS")](#архитектура)

[English version (README.md)](README.md)

Локальный веб-парсер для инженеров-конструкторов (разделы КМ / КЖ), который преобразует выгруженные из **ЛИРА-САПР 2024** таблицы результатов (`.xlsx`) в структурированную **Пояснительную записку к расчету** (`.docx`) с учетом требований **СП 16.13330.2017**, **СП 20.13330.2016** и **ГОСТ Р 21.101-2020**.

Работает полностью автономно на стороне клиента без бэкенда, серверов и отправки данных в сеть.

***

## Основные возможности

* **Умная мультизагрузка `.xlsx`:** Перетащите пачку файлов из ЛИРЫ в одно окно — парсер сам определит тип каждой таблицы по сигнатурам столбцов (Жесткости, Элементы, РСУ, Суммарные нагрузки, Усилия, Проверка стали ЛИРА-СТК, Опорные реакции, Перемещения узлов).
* **Векторные эскизы сечений на Canvas:** Автоматически строит чертежи поперечных сечений (прокатные и сварные двутавры, швеллеры, спаренные уголки, профильные и круглые трубы) с осевыми и размерными линиями по ГОСТ и вставляет их в таблицу жесткостей Word.
* **Слоты для эпюр с вставкой по `Ctrl + V`:** Отдельные карточки под общий вид схемы, эпюры (M\_y), (N), мозаику стали и пользовательские слоты с автоматической обрезкой белых полей вокруг схемы.
* **Автоматическое инженерное заключение:** Определяет наиболее нагруженный элемент, процент использования по 1ПС и 2ПС, минимальный запас прочности ((K\_{\text{исп}} \le 1.0)), максимальные нагрузки на фундаменты ((R\_z)) и прогибы ((\Delta Z)), формируя готовый вывод по СП.

***

## Быстрый старт

1. Клонируйте репозиторий или скачайте архив:
   ```bash
   git clone https://github.com/AmigoTatar/Explanatory-Note-Generator-from-LIRA-SAPR-2024.git
   ```
2. Откройте файл `index.html` в любом современном браузере.
3. Экспортируйте нужные таблицы из **ЛИРА-САПР 2024** в формат `.xlsx` и перетащите их в область загрузки.
4. Выберите нужный слот эпюры и вставьте скриншот из буфера обмена сочетанием клавиш **`Ctrl + V`**.
5. Нажмите кнопку формирования отчета и скачайте готовый файл **`.docx`**.

***

## Архитектура проекта

* `index.html` — интерфейс загрузки таблиц, панель статуса распознанных файлов и сетка слотов для эпюр.
* `app.js` — парсинг таблиц через **SheetJS**, генератор векторных эскизов на **HTML5 Canvas**, алгоритм автообрезки скриншотов и сборка документа через **docx.js**.

***

## Планы по доработке

* [ ] Добавить ввод пролета $L$ и высоты $H$ для автоматической проверки предельных прогибов по СП 20.13330.2016.
* [ ] Добавить форму реквизитов для формирования титульного листа и основной надписи по ГОСТ Р 21.101-2020.
* [ ] Убрать дублирование блока выводов в конце `.docx` и донастроить распознавание групп балок# LIRA-SAPR 2024 Report Generator (`.xlsx` → `.docx`)

[![License: MIT](https://shields.io "License: MIT")](LICENSE)
[![Stack: Vanilla JS](https://shields.io "Stack: Vanilla JS")](#architecture)
[![Offline Ready](https://shields.io "Offline Ready")](#features)

[Русская версия документации (README.ru.md)](README.ru.md)

A zero-backend, 100% client-side web utility for structural engineers that parses calculation result tables exported from **LIRA-SAPR 2024** (`.xlsx`) and automatically compiles a formatted **Explanatory Note / Calculation Report** (`.docx`) compliant with Russian structural design standards (**SP 16.13330.2017**, **SP 20.13330.2016**, **GOST R 21.101-2020**).

***

## Key Features

* **Multi-File `.xlsx` Auto-Detection:** Drag and drop any combination of LIRA-SAPR export tables (Stiffnesses, Elements, Design Combinations / RSU, Sum of Loads, Internal Forces, Steel Design Checks, Support Reactions, Nodal Displacements). The parser automatically identifies table types by header signatures.
* **Parametric Vector Cross-Section Sketches:** Generates GOST-styled cross-section drawings (I-beams, welded I-beams, channels, double angles, rectangular/circular tubes) with dimension lines directly on HTML5 `<canvas>` and embeds them into the Word table.
* **Clipboard Screenshot Slots (`Ctrl + V`) & Auto-Trim:** Dedicated slots for 3D model views, (M\_y) / (N) diagrams, and steel utilization mosaics with automatic whitespace cropping around the structural scheme.
* **Automated Engineering Summary:** Calculates maximum utilization ratios, safety margins ((K\_{util} \le 1.0)), extreme foundation loads ((R\_z)), and nodal deflections ((\Delta Z)), generating a ready-to-use engineering conclusion.
* **Privacy & Offline Execution:** Runs entirely in the browser using [SheetJS](https://sheetjs.com) and [docx.js](https://js.org). No server uploads, external APIs, or internet connection required after loading.

***

## Quick Start

1. Clone or download the repository:
   ```bash
   git clone https://github.co/AmigoTatar/Explanatory-Note-Generator-from-LIRA-SAPR-2024>.git   ```
2. Open `index.html` in any modern browser (Chrome, Edge, Firefox, Yandex Browser).
3. Export your result tables from **LIRA-SAPR 2024** to `.xlsx` and drop them into the upload zone.
4. Click screenshot slots and press `Ctrl + V` to paste diagrams directly from LIRA-SAPR.
5. Click **Generate `.docx`** to download the complete calculation report.

***

## Architecture & Tech Stack

* **Core:** Pure Vanilla JavaScript (ES6+), HTML5, CSS3.
* **Excel Parsing:** `xlsx.full.min.js` (SheetJS) — handles merged cells, multi-row headers, and Russian/English profile notations.
* **Vector Rendering:** HTML5 Canvas 2D API — draws scaled cross-sections with GOST centerlines and dimension ticks.
* **Document Assembly:** `docx` (docx.js) — builds native `.docx` tables, headings, embedded PNG figures, and formatted paragraphs.

***

## Roadmap

* [ ] Add automated deflection limit checks ($L/200$, $H/300$) per SP 20.13330.2016.
* [ ] Add title page & GOST R 21.101-2020 stamp metadata inputs (Project Code, Designer, Lead Engineer).
* [ ] Refine LIRA-STK multi-group merged-cell parsing for beams and bracing elements.

/связей при объединенных ячейках в ЛИРА-СТК.

