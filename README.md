# Генератор Пояснительной записки из ЛИРА-САПР 2024 (`.xlsx` → `.docx`)

[![Offline Ready](https://shields.io)](#основные-возможности)
[![Stack: Vanilla JS](https://shields.io)](#архитектура-проекта)

[English version (README.md)](README.md)

Локальный веб-парсер для инженеров-конструкторов (разделы КМ / КЖ), который преобразует выгруженные из **ЛИРА-САПР 2024** таблицы результатов (`.xlsx`) в структурированную **Пояснительную записку к расчету** (`.docx`) с учетом требований **СП 16.13330.2017**, **СП 20.13330.2016** и **ГОСТ Р 21.101-2020**.

Работает полностью автономно на стороне клиента без бэкенда, серверов и отправки данных в сеть.

---

## Основные возможности

* **Умная мультизагрузка `.xlsx`:** Перетащите пачку файлов из ЛИРЫ в одно окно — парсер сам определит тип каждой таблицы по сигнатурам столбцов (Жесткости, Элементы, РСУ, Суммарные нагрузки, Усилия, Проверка стали ЛИРА-СТК, Опорные реакции, Перемещения узлов) и очистит названия от служебных префиксов вида `1^.`.
* **Векторные эскизы сечений на Canvas:** Автоматически строит чертежи поперечных сечений (прокатные и сварные двутавры, швеллеры, замкнутые коробки из двух швеллеров, одиночные и спаренные уголки, профильные и круглые трубы) с точными габаритами из марки профиля, осевыми и размерными линиями по ГОСТ.
* **Слоты для эпюр с вставкой по `Ctrl + V`:** Отдельные карточки под общий вид схемы, эпюры $M_y$, $N$, мозаику стали и пользовательские слоты с автоматической обрезкой белых полей вокруг схемы.
* **Единое инженерное заключение и контроль полноты данных:** Определяет наиболее нагруженный элемент, процент использования по 1ПС и 2ПС, минимальный запас прочности ($K_{\text{исп}} \le 1.0$), максимальные нагрузки на фундаменты ($R_z$) и прогибы ($\Delta Z$), формируя единый Раздел 6 с уведомлениями, если часть таблиц результатов не была загружена.

---

## Быстрый старт

1. Клонируйте репозиторий или скачайте архив:
   ```bash
   git clone https://github.com
   ```
2. Откройте файл `index.html` в любом современном браузере.
3. Экспортируйте нужные таблицы из **ЛИРА-САПР 2024** в формат `.xlsx` и перетащите их в область загрузки.
4. Выберите нужный слот эпюры и вставьте скриншот из буфера обмена сочетанием клавиш **`Ctrl + V`**.
5. Нажмите кнопку формирования отчета и скачайте готовый файл **`.docx`**.

---

## Архитектура проекта

* `index.html` — интерфейс загрузки таблиц, панель статуса распознанных файлов и сетка слотов для эпюр.
* `app.js` — парсинг таблиц через **SheetJS**, распознавание сортамента (`25Б1`, `18Б1`, `8У`, коробка из швеллеров), генератор векторных эскизов на **HTML5 Canvas**, алгоритм автообрезки скриншотов и сборка документа через **docx.js**.

---

## Планы по доработке

* [ ] Добавить динамическую сквозную нумерацию таблиц по ГОСТ (`Таблица 1`, `Таблица 2`...) при пропуске необязательных таблиц.
* [ ] Добавить ввод пролета $L$ и высоты $H$ для автоматической проверки предельных прогибов по СП 20.13330.2016.
* [ ] Добавить форму реквизитов для формирования титульного листа и основной надписи по ГОСТ Р 21.101-2020.


# LIRA-SAPR 2024 Report Generator (`.xlsx` → `.docx`)

[![License: MIT](https://shields.io)](LICENSE)
[![Stack: Vanilla JS](https://shields.io)](#architecture--tech-stack)
[![Offline Ready](https://shields.io)](#key-features)

[Русская версия документации (README.ru.md)](README.ru.md)

A zero-backend, 100% client-side web utility for structural engineers that parses calculation result tables exported from **LIRA-SAPR 2024** (`.xlsx`) and automatically compiles a formatted **Explanatory Note / Calculation Report** (`.docx`) compliant with Russian structural design standards (**SP 16.13330.2017**, **SP 20.13330.2016**, **GOST R 21.101-2020**).

---

## Key Features

* **Multi-File `.xlsx` Auto-Detection:** Drag and drop any combination of LIRA-SAPR export tables (Stiffnesses, Elements, Design Combinations / RSU, Sum of Loads, Internal Forces, Steel Design Checks, Support Reactions, Nodal Displacements). The parser automatically identifies table types by header signatures and strips LIRA prefixes (such as `1^.`).
* **Parametric Vector Cross-Section Sketches:** Generates GOST-styled cross-section drawings (rolled and welded I-beams, channels, closed double-channel boxes, single and double angles, rectangular/circular tubes) with accurate profile dimensions and centerlines on HTML5 `<canvas>`, embedding them directly into the Word table.
* **Clipboard Screenshot Slots (`Ctrl + V`) & Auto-Trim:** Dedicated slots for 3D model views, $M_y$ / $N$ diagrams, and steel utilization mosaics with automatic whitespace cropping around the structural scheme.
* **Automated Engineering Summary & Missing-Data Alerts:** Calculates maximum utilization ratios, safety margins ($K_{\text{util}} \le 1.0$), extreme foundation loads ($R_z$), and nodal deflections ($\Delta Z$), generating a consolidated Section 6 conclusion with explicit notices if any result tables were omitted.
* **Privacy & Offline Execution:** Runs entirely in the browser using [SheetJS](https://sheetjs.com) and [docx.js](https://js.org). No server uploads, external APIs, or internet connection required after loading.

---

## Quick Start

1. Clone or download the repository:
   ```bash
   git clone https://github.com
   ```
2. Open `index.html` in any modern browser (Chrome, Edge, Firefox, Yandex Browser).
3. Export your result tables from **LIRA-SAPR 2024** to `.xlsx` and drop them into the upload zone.
4. Click screenshot slots and press `Ctrl + V` to paste diagrams directly from LIRA-SAPR.
5. Click **Generate `.docx`** to download the complete calculation report.

---

## Architecture & Tech Stack

* **Core:** Pure Vanilla JavaScript (ES6+), HTML5, CSS3.
* **Excel Parsing:** `xlsx.full.min.js` (SheetJS) — handles merged cells, multi-row headers, and Russian/English profile notations (`25Б1`, `18Б1`, `8У`, etc.).
* **Vector Rendering:** HTML5 Canvas 2D API — draws scaled cross-sections (including welded double-channel boxes) with GOST centerlines and dimension ticks.
* **Document Assembly:** `docx` (docx.js) — builds native `.docx` tables, headings, embedded PNG figures, and formatted paragraphs.

---

## Roadmap

* [ ] Add dynamic GOST table numbering (`Table 1`, `Table 2`, etc.) adapting automatically when optional tables are skipped.
* [ ] Add automated deflection limit checks ($L/200$, $H/300$) per SP 20.13330.2016.
* [ ] Add title page & GOST R 21.101-2020 stamp metadata inputs (Project Code, Designer, Lead Engineer).
