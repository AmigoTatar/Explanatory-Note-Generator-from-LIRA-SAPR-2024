# Генератор Пояснительной записки из ЛИРА-САПР 2024 (`.xlsx` → `.docx`)

[![Offline Ready](https://img.shields.io/badge/Offline-Ready-brightgreen "Offline Ready")](#основные-возможности)
[![Stack: Vanilla JS](https://img.shields.io/badge/Stack-Vanilla_JS-F7DF1E "Stack: Vanilla JS")](#архитектура-проекта)

[English version](#lira-sapr-2024-report-generator-xlsx--docx)

Локальный веб-парсер для инженеров-конструкторов (**разделы КМ и КЖ**), который преобразует выгруженные из **ЛИРА-САПР 2024** таблицы результатов (`.xlsx`) в структурированную **Пояснительную записку к расчету** (`.docx`) с учетом требований **СП 16.13330.2017**, **СП 63.13330.2018**, **СП 20.13330.2016**, **СП 22.13330.2016** и **ГОСТ Р 21.101-2020**.

## Быстрый старт (Quick Start)

1. **Клонируйте репозиторий** или скачайте архив с файлами проекта (`index.html`, `app.js`, `kzh.js`):
   ```bash
   git clone https://github.com<your-username>/<repo-name>.git
   cd <repo-name>
   ```
2. **Запустите приложение:** откройте `index.html` двойным кликом в любом современном браузере (Chrome, Edge, Firefox, Яндекс Браузер) — установка зависимостей, Node.js или локального сервера не требуется.
3. **Экспортируйте таблицы из ПК ЛИРА-САПР 2024** в формат `.xlsx` (через меню *Документирование -> Стандартные таблицы*):
   - *Жесткости* (включая вкладки «Стержни» и «Пластины»)
   - *Элементы* и *РСУ*
   - *Суммарные нагрузки* и *Усилия*
   - *Опорные реакции* и *Перемещения узлов*
   - *Результаты проверки стальных сечений* (ЛИРА-СТК — для раздела КМ)
   - *Арматура в стержнях / пластинах* и *Характеристики грунтов* (ЛИРА-АРМ — для раздела КЖ)
4. **Загрузите файлы и скачайте отчёт:** перетащите все выгруженные `.xlsx` файлы в окно программы, укажите наименование объекта, выберите нужные разделы (**КМ** и/или **КЖ**) и нажмите **«Сформировать пояснительную записку (.docx)»**.

## Основные возможности

- **100% локальная работа (без бэкенда):** все расчёты, парсинг таблиц и генерация документа выполняются прямо в браузере без отправки расчётных схем на сторонние серверы.
- **Умная мультизагрузка `.xlsx`:** одновременный импорт произвольного набора выгруженных из ЛИРА-САПР файлов с автоматическим распознаванием всех вкладок книги (Стержни, Пластины, РСУ, Суммарные нагрузки по \(P_z\), Усилия, Проверка стали ЛИРА-СТК, Опорные реакции, Перемещения узлов, Характеристики грунтов и Арматура).
- **Разделение разделов КМ и КЖ:** независимые чекбоксы для включения разделов КМ и КЖ, автоматическое скрытие пустых подразделов и сквозная динамическая нумерация разделов и таблиц.
- **Векторные эскизы сечений по ГОСТ (HTML5 Canvas):**
  - **Раздел КМ:** стальные прокатные и сварные профили (двутавры Б/Ш/К, швеллеры, уголки, трубы) с точным разделением стальных двутавров и бетонных тавров.
  - **Раздел КЖ:** бетонные и железобетонные сечения со штриховкой по ГОСТ 2.306-68 и схематичным расположением арматуры (`Брус`, `Тавр_T`, `Тавр_L`, бетонный `Двутавр`, `Пластина H`).
- **Автоподбор арматуры по ГОСТ 34028-2016 и СП 63.13330.2018:** перевод требуемых площадей из ЛИРА-АРМ (\(A_u, A_s, A_{sw}\)) в готовые конструктивные решения (диаметры, количество стержней, диаметр и шаг хомутов) с расчётом процента запаса.
- **Развёрнутая инженерная аналитика для заказчика и экспертизы:**
  - Памятка-расшифровка расчётных обозначений и единиц измерения ЛИРА-САПР.
  - Анализ вклада каждого загружения в суммарную вертикальную нагрузку (\(\sum P_z\), в тоннах и %).
  - Расчёт коэффициентов использования (\(K_{\text{исп}}\)), запасов несущей способности по 1ПС/2ПС и допустимого резерва дополнительного догруза (в %).
  - Оценка процента армирования (μ) и ширины раскрытия трещин (\(a_{crc}\)) по СП 63.13330.2018, а также итоговое заключение о надёжности объекта.

## Стек технологий

- **HTML5 / CSS3 / Vanilla JavaScript (ES6+)**
- **SheetJS (`XLSX`)** — чтение и многостраничный парсинг `.xlsx` файлов.
- **HTML5 Canvas API** — генерация векторных чертежей сечений в высоком разрешении.
- **`docx.js`** — сборка готового документа `.docx` со стилями, таблицами и встроенными изображениями.

## Структура проекта

```text
├── index.html      # Интерфейс загрузки файлов, настройки реквизитов объекта и выбора разделов КМ/КЖ
├── app.js          # Ядро парсинга Excel-вкладок, таблицы КМ, аналитика нагрузок/КМ и сборка .docx
├── kzh.js          # Модуль КЖ: парсинг ЖБ-сечений, подбор арматуры по ГОСТ 34028-2016 и эскизы по ГОСТ
└── README.md       # Документация проекта (RU / EN)
```

## Дорожная карта (Roadmap)

- [x] Мультизагрузка и автоматическое распознавание вкладок `.xlsx` из ЛИРА-САПР 2024.
- [x] Генерация эскизов стальных (КМ) и железобетонных (КЖ: брус, тавр, двутавр, пластина) сечений.
- [x] Парсинг вкладок пластин из таблицы жёсткостей и суммарных нагрузок по вертикальной оси \(P_z\).
- [x] Автоматический подбор диаметров и шага арматуры по сортаменту **ГОСТ 34028-2016** с учётом **СП 63.13330.2018**.
- [x] Развёрнутые инженерные выводы по 1ПС/2ПС, вклад нагрузок в %, запас догруза и итоговое заключение.
- [ ] Детальный разбор результатов армирования пластинчатых элементов (верхняя и нижняя арматура по осям X и Y).

---

## LIRA-SAPR 2024 Report Generator (`.xlsx` → `.docx`)

[![Offline Ready](https://img.shields.io/badge/Offline-Ready-brightgreen "Offline Ready")](/badge/Offline-Ready-brightgreen)
[![Stack: Vanilla JS](https://img.shields.io/badge/Stack-Vanilla_JS-F7DF1E "Stack: Vanilla JS")](/badge/Stack-Vanilla_JS-F7DF1E)

[Русская версия документации](#генератор-пояснительной-записки-из-лира-сапр-2024-xlsx--docx)

A zero-backend, 100% client-side web utility for structural engineers (**Steel KM & Reinforced Concrete KZH sections**) that parses calculation result tables exported from **LIRA-SAPR 2024** (`.xlsx`) and automatically compiles a formatted **Explanatory Note / Calculation Report** (`.docx`) compliant with Russian structural design standards (**SP 16.13330.2017**, **SP 63.13330.2018**, **SP 20.13330.2016**, **SP 22.13330.2016**, **GOST R 21.101-2020**)\*\*\*

## Quick Start

1. **Clone the repository** or download the project archive (`index.html`, `app.js`, `kzh.js`):
   ```bash
   git clone https://github.com<your-username>/<repo-name>.git
   cd <repo-name>
   ```
2. **Launch the app:** double-click `index.html` to open it in any modern web browser (Chrome, Edge, Firefox) — no dependencies, Node.js, or backend server required.
3. **Export standard tables from LIRA-SAPR 2024** to `.xlsx` (*Documentation -> Standard Tables*):
   - *Stiffnesses* (including both Bars and Plates tabs)
   - *Elements* and *Design Combinations (DCU)*
   - *Summary Loads* and *Internal Forces*
   - *Support Reactions* and *Nodal Displacements*
   - *Steel Code Check Results* (LIRA-STEEL — for KM section)
   - *Bar/Plate Reinforcement* and *Soil Properties* (LIRA-ARM — for KZh section)
4. **Upload and generate:** drag and drop all exported `.xlsx` files into the dropzone, enter project details, toggle **KM** and/or **KZh** sections, and click **"Generate Explanatory Note (.docx)"**.

## Key Features

- **100% Client-Side Processing:** All parsing, engineering data aggregation, and `.docx` generation run locally in the browser—no structural models or files are uploaded to external servers.
- **Multi-File & Multi-Sheet `.xlsx` Parser:** Batch upload multiple exported Excel workbooks at once with automatic sheet detection across Bars, Plates/Shells, Design Combinations (DCU), Summary Loads (including \(P_z\)-only sheets), Internal Forces, Steel Code Checks, Support Reactions, Nodal Displacements, Soil Properties, and Reinforcement tables.
- **Dynamic KM & KZh Sections:** Independent checkboxes for Steel (KM) and Reinforced Concrete (KZh) sections with automatic hiding of empty subsections and continuous dynamic numbering for sections and tables.
- **GOST-Compliant Vector Cross-Section Sketches (HTML5 Canvas):**
  - **KM Section:** Rolled and welded steel profiles (I-beams, H-columns, channels, angles, pipes) with strict disambiguation between steel I-beams and concrete T-beams.
  - **KZh Section:** Concrete cross-sections with GOST 2.306-68 hatching and reinforcement layout (`Rectangular`, `T-beam`, `Inverted T-beam`, `Concrete I-beam`, and `Plate/Slab H`).
- **Automated Rebar Selection (GOST 34028-2016 & SP 63.13330.2018):** Converts required reinforcement areas (\(A_u, A_s, A_{sw}\)) from LIRA-ARM into practical rebar layouts (bar diameters, counts, stirrup diameter and spacing) with safety margin calculation.
- **Detailed Engineering Analytics & Conclusions:**
  - Glossary of LIRA-SAPR symbols and units for non-specialists.
  - Load contribution breakdown (in tonnes and %) for total vertical load (\(\sum P_z\)).
  - Utilization ratios (\(K_{\text{util}}\)), Ultimate/Serviceability Limit State (ULS/SLS) safety margins, and allowable additional load reserve (%).
  - Reinforcement ratio (μ) and crack width (\(a_{crc}\)) checks per SP 63.13330.2018, plus a comprehensive final structural reliability conclusion.

## Tech Stack

- **HTML5 / CSS3 / Vanilla JavaScript (ES6+)**
- **SheetJS (`XLSX`)** — multi-sheet `.xlsx` workbook parsing.
- **HTML5 Canvas API** — high-resolution vector cross-section rendering.
- **`docx.js`** — client-side `.docx` document generation with formatted tables and embedded PNG sketches.

## Project Structure

```text
├── index.html      # UI for batch file upload, project metadata, and KM/KZh section toggles
├── app.js          # Core multi-sheet Excel parser, KM section tables, load/KM analytics, and .docx builder
├── kzh.js          # KZh module: RC cross-section parser, GOST 34028-2016 rebar selection, and GOST sketches
└── README.md       # Project documentation (RU / EN)
```

## Roadmap

- [x] Batch `.xlsx` upload and automatic sheet detection for LIRA-SAPR 2024 exports.
- [x] Vector cross-section sketches for steel (KM) and reinforced concrete (KZh: rectangular, T-beam, I-beam, plate).
- [x] Multi-sheet plate stiffness parsing and vertical-only ($P_z$) summary load parsing.
- [x] Automated rebar diameter and stirrup spacing selection per **GOST 34028-2016** and **SP 63.13330.2018**.
- [x] Detailed ULS/SLS engineering conclusions, load share breakdown, overload reserve %, and executive summary.
- [ ] Detailed plate/shell reinforcement parsing (top/bottom reinforcement along $X$ and $Y$ axes).
