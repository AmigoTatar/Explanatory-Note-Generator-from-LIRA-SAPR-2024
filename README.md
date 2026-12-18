# Генератор Пояснительной записки из ЛИРА-САПР 2024 (`.xlsx` → `.docx`)

[![Offline Ready](https://shields.io "Offline Ready")](#основные-возможности)
[![Stack: Vanilla JS](https://shields.io "Stack: Vanilla JS")](#архитектура-проекта)

[English version](#lira-sapr-2024-report-generator-xlsx--docx)

[![Offline Ready](https://shields.io "Offline Ready")](#основные-возможности)
[![Stack: Vanilla JS](https://shields.io "Stack: Vanilla JS")](#архитектура-проекта)


Локальный веб-парсер для инженеров-конструкторов (**разделы КМ и КЖ**), который преобразует выгруженные из **ЛИРА-САПР 2024** таблицы результатов (`.xlsx`) в структурированную **Пояснительную записку к расчету** (`.docx`) с учетом требований **СП 16.13330.2017**, **СП 63.13330.2018**, **СП 20.13330.2016**, **СП 22.13330.2016** и **ГОСТ Р 21.101-2020**.

Работает полностью автономно на стороне клиента без бэкенда, серверов и отправки данных в сеть.

---

## Основные возможности

* **Независимая генерация разделов КМ и КЖ:** Чекбоксы управления разделами позволяют формировать пояснительную записку отдельно по металлическим конструкциям (КМ), отдельно по железобетонным конструкциям (КЖ) или для смешанного каркаса (КМ + КЖ) с автоматическим скрытием пустых разделов.
* **Умная мультизагрузка `.xlsx`:** Перетащите пачку файлов из ЛИРЫ в одно окно — парсер сам определит тип каждой таблицы по сигнатурам столбцов (Жесткости, Элементы, РСУ, Суммарные нагрузки, Усилия, Проверка стали ЛИРА-СТК, Железобетон и армирование ЛИРА-АРМ, Характеристики грунтов, Опорные реакции, Перемещения узлов) и очистит названия от служебных префиксов вида `1^.`.
* **Векторные эскизы стальных и ЖБ-сечений на Canvas:**
  * **КМ:** прокатные и сварные двутавры, швеллеры, замкнутые коробки из двух швеллеров, одиночные и спаренные уголки, профильные и круглые трубы с точными габаритами по ГОСТ.
  * **КЖ:** прямоугольные брусья, тавры с верхней и нижней полкой (`Тавр_T`, `Тавр_L`), железобетонные двутавры и плиты/пластины со штриховкой бетона по ГОСТ и отображением продольной арматуры.
* **Парсинг подбора арматуры (ЛИРА-АРМ):** Автоматически извлекает из таблицы `Арматура_в_стержнях` конструктивные группы (`УБ`, `УК` и др.), классы бетона и арматуры, максимальные площади продольной ($A_u$, $A_s$) и поперечной ($A_{sw}$) арматуры, процент армирования и ширину раскрытия трещин ($a_{crc}$).
* **Сквозная динамическая нумерация и единое заключение:** Автоматически пересчитывает номера разделов и сквозную нумерацию таблиц (`Таблица 1`, `Таблица 2`...) при пропуске необязательных разделов и формирует итоговый вывод с контролем полноты исходных данных.

---

## Быстрый старт

1. Клонируйте репозиторий или скачайте архив:
   ```bash
   git clone https://github.com<ваш-логин>/<ваш-репозиторий>.git
   ```
2. Откройте файл `index.html` в любом современном браузере.
3. Отметьте нужные разделы отчета (**Раздел КМ** / **Раздел КЖ**) и перетащите `.xlsx` таблицы из **ЛИРА-САПР 2024** в область загрузки.
4. Выберите нужный слот эпюры и вставьте скриншот из буфера обмена сочетанием клавиш **`Ctrl + V`**.
5. Нажмите кнопку формирования отчета и скачайте готовый файл **`.docx`**.

---

## Архитектура проекта

* `index.html` — интерфейс загрузки таблиц, переключатели разделов КМ / КЖ, панель статуса распознанных файлов и сетка слотов для эпюр.
* `app.js` — парсинг таблиц через **SheetJS**, распознавание стального сортамента (`25Б1`, `18Б1`, `8У`, коробка из швеллеров), рендер стальных сечений на **HTML5 Canvas**, автообрезка скриншотов и сборка документа через **docx.js**.
* `kzh.js` — модуль железобетонных конструкций: определение класса бетона по модулю упругости $E$, отрисовка бетонных сечений со штриховкой по ГОСТ, парсинг `Арматура_в_стержнях`, `Железобетон` и `Характеристики_грунтов`, генерация раздела КЖ в `.docx`.

---

## Планы по доработке

* [x] Добавить динамическую сквозную нумерацию таблиц и разделов по ГОСТ при пропуске необязательных разделов.
* [x] Добавить поддержку железобетонных конструкций (модуль КЖ, бетонные сечения и подбор арматуры из ЛИРА-АРМ).
* [ ] Добавить парсинг и визуализацию армирования пластин/плит перекрытий и фундаментов (`As1..As4`).
* [ ] Добавить перевод требуемой площади арматуры ($\text{см}^2$) в готовые спецификации диаметров и шага по сортаменту ГОСТ.
* [ ] Добавить форму реквизитов для формирования титульного листа и основной надписи по ГОС<br />
***

# LIRA-SAPR 2024 Report Generator (`.xlsx` → `.docx`)

[![License: MIT](https://shields.io "License: MIT")](LICENSE)
[![Stack: Vanilla JS](https://shields.io "Stack: Vanilla JS")](#architecture--tech-stack)
[![Offline Ready](https://shields.io "Offline Ready")](#key-features)

[Русская версия документации](#генератор-пояснительной-записки-из-лира-сапр-2024-xlsx--docx)

A zero-backend, 100% client-side web utility for structural engineers (**Steel KM & Reinforced Concrete KZH sections**) that parses calculation result tables exported from **LIRA-SAPR 2024** (`.xlsx`) and automatically compiles a formatted **Explanatory Note / Calculation Report** (`.docx`) compliant with Russian structural design standards (**SP 16.13330.2017**, **SP 63.13330.2018**, **SP 20.13330.2016**, **SP 22.13330.2016**, **GOST R 21.101-2020**)[![License: MIT](https://shields.io "License: MIT")](LICENSE)
[![Stack: Vanilla JS](https://shields.io "Stack: Vanilla JS")](#architecture--tech-stack)
[![Offline Ready](https://shields.io "Offline Ready")![Offline Ready](https://shields.io "Offline Ready")](#key-features)
***

## Key Features

* **Modular KM (Steel) & KZH (RC) Reporting:** Toggle Steel and Reinforced Concrete sections independently to generate standalone KM, standalone KZH, or combined structural calculation reports with automatic section filtering.
* **Multi-File `.xlsx` Auto-Detection:** Drag and drop any combination of LIRA-SAPR export tables (Stiffnesses, Elements, RSU Combinations, Sum of Loads, Internal Forces, Steel Checks, RC Rebar Design, Soil Properties, Support Reactions, Nodal Displacements).
* **Parametric Vector Cross-Section Sketches (Steel & Concrete):**
  * **Steel (KM):** rolled and welded I-beams, channels, double-channel boxes, single/double angles, rectangular and circular tubes with GOST centerlines and dimensions.
  * **Concrete (KZH):** rectangular beams/columns, T-beams (`Тавр_T`, `Тавр_L`), RC I-beams, and shell/slab elements with GOST concrete hatching and longitudinal rebar markers.
* **LIRA-ARM Rebar Design Parser:** Extracts beam and column reinforcement groups, concrete/rebar grades, peak longitudinal ($A_u$, $A_s$) and transverse ($A_{sw}$) reinforcement areas, reinforcement ratios (%), and crack widths ($a_{crc}$).
* **Dynamic GOST Numbering & Automated Conclusion:** Automatically adjusts section and sequential table numbering (`Table 1`, `Table 2`, etc.) when optional sections are omitted, generating a consolidated engineering summary with missing-data alerts.

***

## Architecture & Tech Stack

* `index.html` — Drag-and-drop upload UI, KM/KZH section toggles, file status panel, and diagram slots (`Ctrl + V`).
* `app.js` — Excel parser (`SheetJS`), steel section Canvas renderer, screenshot whitespace auto-trimmer, and `.docx` builder (`docx.js`).
* `kzh.js` — Reinforced concrete module: concrete grade detection by elastic modulus $E$, GOST-hatched concrete cross-section renderer, LIRA-ARM rebar & soil table parsers, and KZH `.docx` section builder.


Т Р 21.101-2020.

