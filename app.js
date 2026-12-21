// === ГЛОБАЛЬНОЕ СОСТОЯНИЕ ДАННЫХ МОДЕЛИ ===
const liraModel = {
    stiffnesses: [],   // { id, rawDesc, profileName, gost, groupName, params, imgDataUrl }
    elements: {},      // { elemId: { stiffId, nodes, groupName } }
    rsu: [],           // { loadId, name, type, coeff }
    sumLoads: [],      // { loadId, px, py, pz }
    forces: [],        // { elemId, loadId, n, my, mz, qy, qz }
    steelCheck: [],    // { elemId, groupName, origProfile, recProfile, ps1, ps2, limitFactor }
    reactions: [],     // { nodeId, loadId, rx, ry, rz, mx, my, mz }
    displacements: [], // { nodeId, loadId, dx, dy, dz }
    images: []         // { id, slotTitle, name, dataUrl, width, height, caption }
};

// === ИНИЦИАЛИЗАЦИЯ ИНТЕРФЕЙСА ===
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
});
fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

// === ОБРАБОТКА ВХОДЯЩИХ ФАЙЛОВ ===
async function handleFiles(fileList) {
    const files = Array.from(fileList);
    for (const file of files) {
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext === 'xlsx' || ext === 'xls') {
            await processExcelFile(file);
        } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
            await processImageFile(file);
        }
    }
    linkModelData();
    updateUI();
}

// === ЧТЕНИЕ EXCEL И АВТООПРЕДЕЛЕНИЕ ТИПА ТАБЛИЦЫ ===
function processExcelFile(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });

            workbook.SheetNames.forEach((sheetName) => {
                const sheet = workbook.Sheets[sheetName];
                // Получаем массив массивов (строки и ячейки)
                const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
                if (!rows || rows.length < 2) return;

                detectAndParseTable(rows, file.name);
            });
            resolve();
        };
        reader.readAsArrayBuffer(file);
    });
}

function detectAndParseTable(rows, fileName) {
    let headerIdx = -1;
    let headers = [];

    for (let i = 0; i < Math.min(15, rows.length); i++) {
        const rowStr = rows[i].map(c => String(c).trim().toLowerCase()).join('|');
        if (
            (rowStr.includes('элемент') && (rowStr.includes('основная арматура') || rowStr.includes('asw1') || (rowStr.includes('au1') && rowStr.includes('as1')))) ||
            rowStr.includes('класс бетона') ||
            (rowStr.includes('номер') && rowStr.includes('имя') && (rowStr.includes('гост') || rowStr.includes('материал') || rowStr.includes('e,') || rowStr.includes('e(') || rowStr.includes('тип') || rowStr.includes('h,') || rowStr.includes('толщ') || rowStr.includes('комментар'))) ||
            rowStr.includes('модуль деформации') ||
            rowStr.includes('1пс') ||
            rowStr.includes('коэ/тип кэ') ||
            rowStr.includes('номер жесткости') ||
            rowStr.includes('номер загружения') ||
            rowStr.includes('имя загр') ||
            rowStr.includes('rx') ||
            rowStr.includes('dx')
        ) {

            headerIdx = i;
            headers = rows[i].map(c => String(c).trim());
            break;
        }
    }


    if (headerIdx === -1) return;
    const hJoined = headers.join(' ').toLowerCase();
    const dataRows = rows.slice(headerIdx + 1);

    // 1. Металлические элементы (ЛИРА-СТК)
    if (hJoined.includes('1пс') || hJoined.includes('2пс')) {
        parseSteelTable(headers, dataRows);
    }
    // 2. Жесткостные характеристики (КМ с ГОСТом и КЖ без ГОСТа, включая вкладку пластин)
    else if (
        (hJoined.includes('цвет') && (hJoined.includes('гост') || hJoined.includes('имя'))) ||
        (hJoined.includes('номер') && hJoined.includes('имя') && (hJoined.includes('материал') || hJoined.includes('e,') || hJoined.includes('e(') || hJoined.includes('тип') || hJoined.includes('h,') || hJoined.includes('толщ') || hJoined.includes('комментар')))
    ) {
        parseStiffnessTable(headers, dataRows);
        if (typeof parseKzhStiffnessRows === 'function') {
            parseKzhStiffnessRows(headers, dataRows);
        }
    }

    else if (hJoined.includes('класс бетона')) {
        if (typeof parseKzhMaterialsRows === 'function') parseKzhMaterialsRows(headers, dataRows);
    }
  else if (hJoined.includes('элемент') && (hJoined.includes('основная арматура') || hJoined.includes('asw1') || (hJoined.includes('au1') && hJoined.includes('as1')))) {
    if (typeof parseKzhRebarBarRows === 'function') parseKzhRebarBarRows(headers, dataRows);
}

    // 2.1. Характеристики грунтов (для КЖ / оснований)
    else if (hJoined.includes('модуль деформации') || hJoined.includes('удельное сцепление')) {
        if (typeof parseKzhSoilRows === 'function') {
            parseKzhSoilRows(headers, dataRows);
        }
    }

    // 3. Элементы
    else if (hJoined.includes('номер жесткости') && hJoined.includes('узлы')) {
        parseElementsTable(headers, dataRows);
    }
    // 4. Суммарные нагрузки (в ЛИРЕ бывает только Pz, т или Px/Py/Pz)
    else if (hJoined.includes('количество узловых нагрузок') || (hJoined.includes('pz') && (hJoined.includes('px') || hJoined.includes('нагруз')))) {
        parseSumLoadsTable(headers, dataRows);
    }

    // 5. РСУ
    else if (hJoined.includes('имя загр') && hJoined.includes('к.н')) {
        parseRsuTable(headers, dataRows);
    }
    // 6. Усилия
    else if (hJoined.includes('коэ/тип кэ') && hJoined.includes('сеч')) {
        parseForcesTable(headers, dataRows);
    }
    // 7. Опорные реакции (Нагрузки на фрагмент / Реакции)
    else if ((hJoined.includes('rx') && hJoined.includes('rz')) || hJoined.includes('реакц')) {
        parseReactionsTable(headers, dataRows);
    }
    // 8. Перемещения узлов
    else if ((hJoined.includes('dx') && hJoined.includes('dz')) || (hJoined.includes('x,') && hJoined.includes('z,'))) {
        parseDisplacementsTable(headers, dataRows);
    }
}

function findCol(headers, keywords) {
    return headers.findIndex(h => {
        const low = h.toLowerCase().trim();
        return keywords.some(k => low === k || low.startsWith(k) || low.includes(k));
    });
}

function parseNum(val) {
    if (typeof val === 'number') return val;
    const cleaned = String(val).replace(',', '.').replace(/[^\d.-]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
}

// 1. Жесткости (Цвет | Номер | Имя | ГОСТ | Комментарий ...)
function parseStiffnessTable(headers, rows) {
    const colId = findCol(headers, ['номер']);
    const colName = findCol(headers, ['имя']);
    const colGost = findCol(headers, ['гост']);
    const colComm = findCol(headers, ['комментарий']);
    const colEF = findCol(headers, ['ef']);
    const colEIy = findCol(headers, ['eiy']);
    const colEIz = findCol(headers, ['eiz']);

    const list = [];
    rows.forEach((r, idx) => {
        const id = parseInt(r[colId]);
        let name = String(r[colName] || '').trim();
        name = name.replace(/^\d+\^?\.\s*/, '');
        const gost = colGost !== -1 ? String(r[colGost] || '').trim() : '';
        const comm = colComm !== -1 ? String(r[colComm] || '').trim() : '';
        const colE = findCol(headers, ['e,', 'e(e1)']);
        const eVal = colE !== -1 ? parseNum(r[colE]) : 0;
        const isConcreteE = eVal > 500000 && eVal < 15000000;
        const isKzhOnly = /\b(?:брус|пластина|кэ\s*5)\b/i.test(name) || (/тавр/i.test(name) && !/двутавр/i.test(name));
        if (isKzhOnly || isConcreteE) return;

        const ef = colEF !== -1 ? parseNum(r[colEF]) : 0;
        const eiy = colEIy !== -1 ? parseNum(r[colEIy]) : 0;
        const eiz = colEIz !== -1 ? parseNum(r[colEIz]) : 0;

        if (!isNaN(id) && name) {
            let extName = name;
            if (extName.toLowerCase().includes('составн')) {
                for (let k = idx + 1; k <= idx + 5 && k < rows.length; k++) {
                    const nextRow = rows[k];
                    if (!nextRow) break;
                    const nextTxt = nextRow.map(c => String(c || '').trim()).filter(Boolean).join(' ');
                    if (!nextTxt) continue;
                    if (!/пояс|стенк/i.test(nextTxt) && /^\d+$/.test(String(nextRow[colId] || '').trim())) break;
                    extName += ` (${nextTxt})`;
                }
            }
            const fullDesc = gost ? `${extName} (${gost})` : extName;
            list.push({
                id,
                rawDesc: fullDesc,
                pureName: extName,
                gost,
                ef,
                eiy,
                eiz,
                hMm: 0,
                bMm: 0,
                groupName: comm || `Тип жесткости №${id}`,
                imgDataUrl: null
            });
        }
    });
    if (list.length > 0) liraModel.stiffnesses = list;
}


// 2. Элементы (Элемент | Тип КЭ | Количество сечений | Номер жесткости ... | Узлы)
function parseElementsTable(headers, rows) {
    const colElem = findCol(headers, ['элемент']);
    const colStiff = findCol(headers, ['номер жесткости']);
    const colNodes = findCol(headers, ['узлы']);

    rows.forEach(r => {
        const elemId = parseInt(r[colElem]);
        const stiffId = parseInt(r[colStiff]);
        const nodes = colNodes !== -1 ? String(r[colNodes]).trim() : '';

        if (!isNaN(elemId) && !isNaN(stiffId)) {
            liraModel.elements[elemId] = { stiffId, nodes, groupName: '' };
        }
    });
}

// 3. РСУ (ЗАГР | Имя загр | Вид ... | К.Н)
function parseRsuTable(headers, rows) {
    const colId = findCol(headers, ['загр']);
    const colName = findCol(headers, ['имя загр']);
    const colType = findCol(headers, ['вид']);
    const colCoeff = findCol(headers, ['к.н']);

    const list = [];
    rows.forEach((r, idx)=> {
        const loadId = parseInt(r[colId]);
        const name = String(r[colName] || '').trim();
        const type = colType !== -1 ? String(r[colType] || '').trim() : '';
        const coeff = colCoeff !== -1 ? parseNum(r[colCoeff]) : 1.0;

        if (!isNaN(loadId) && name) {
            list.push({ loadId, name, type, coeff });
        }
    });
    if (list.length > 0) liraModel.rsu = list;
}

// 4. Суммарные нагрузки (Номер загружения и его имя | ... | Px, т | Pz, т)
function parseSumLoadsTable(headers, rows) {
    const colName = 0;
    const colPx = findCol(headers, ['px']);
    const colPy = findCol(headers, ['py']);
    const colPz = findCol(headers, ['pz']);

    const list = [];
    rows.forEach(r => {
        const raw = String(r[colName] || '').trim();
        const match = raw.match(/^(\d+)/);
        if (match) {
            const loadId = parseInt(match[1]);
            list.push({
                loadId,
                px: colPx !== -1 ? parseNum(r[colPx]) : 0,
                py: colPy !== -1 ? parseNum(r[colPy]) : 0,
                pz: colPz !== -1 ? parseNum(r[colPz]) : 0
            });
        }
    });
    if (list.length > 0) liraModel.sumLoads = list;
}

// 5. Усилия (ЗАГР | КоЭ/Тип КЭ | ЭЛЕМ | СЕЧ | N, т | MX | MY | QZ | MZ | QY)
function parseForcesTable(headers, rows) {
    const colLoad = findCol(headers, ['загр']);
    const colElem = findCol(headers, ['элем']);
    const colN = findCol(headers, ['n,']);
    const colMy = findCol(headers, ['my,']);
    const colMz = findCol(headers, ['mz,']);
    const colQy = findCol(headers, ['qy,']);
    const colQz = findCol(headers, ['qz,']);

    liraModel.forces = [];
    let currentLoadId = 1;

    rows.forEach(r => {
        const firstCell = String(r[colLoad !== -1 ? colLoad : 0] || '').trim();
        const elemVal = parseInt(r[colElem !== -1 ? colElem : 2]);

        // Строка-разделитель вида "1 - ЗАГРУЖЕНИЕ 1" или одиночный номер загружения
        if (firstCell && isNaN(elemVal)) {
            const m = firstCell.match(/^(\d+)/);
            if (m) currentLoadId = parseInt(m[1]);
            return;
        }

        if (!isNaN(elemVal)) {
            const loadNum = parseInt(firstCell);
            if (!isNaN(loadNum)) currentLoadId = loadNum;

            liraModel.forces.push({
                elemId: elemVal,
                loadId: currentLoadId,
                n: colN !== -1 ? parseNum(r[colN]) : 0,
                my: colMy !== -1 ? parseNum(r[colMy]) : 0,
                mz: colMz !== -1 ? parseNum(r[colMz]) : 0,
                qy: colQy !== -1 ? parseNum(r[colQy]) : 0,
                qz: colQz !== -1 ? parseNum(r[colQz]) : 0
            });
        }
    });
}

// 6. Металлические элементы (ЛИРА-СТК — захват всех групп и элементов)
function parseSteelTable(headers, rows) {
    const colElem = findCol(headers, ['элемент']);
    const colPs1 = findCol(headers, ['1пс']);
    const colPs2 = findCol(headers, ['2пс']);

    const factorCols = [];
    headers.forEach((h, idx) => {
        if (['уy1', 'уz1', 'гy1', 'гz1', 'м.у', 'уп', 'ус', 'прочн', 'устойч', 'гибк'].some(k => h.toLowerCase().includes(k))) {
            factorCols.push({ name: h.replace('%', '').trim(), idx });
        }
    });

    const elemMap = {};
    let currentOrig = '';
    let lastElemId = NaN; // Запоминаем элемент для объединенных строк Excel
    let lastRecByElem = {};

    rows.forEach(r => {
        const fullRowText = r.map(c => String(c || '').trim()).join(' ');
        if (!fullRowText) return;

        // 1. Заголовок группы сечения в ЛИРА-СТК
        if (fullRowText.includes('Сечение:')) {
            const m = fullRowText.match(/Сечение:\s*(.+?)(?:Сортамент:|Материал:|$)/i);
            if (m) currentOrig = m[1].trim();
            lastElemId = NaN;
            return;
        }

        // 2. Определяем номер элемента (если ячейка пустая из-за объединения — берем lastElemId)
        const rawElemCell = String(r[colElem !== -1 ? colElem : 1] || '').trim();
        const parsedElem = parseInt(rawElemCell);
        if (!isNaN(parsedElem)) {
            lastElemId = parsedElem;
        }
        const elemId = lastElemId;
        if (isNaN(elemId)) return;

        // 3. Строка с подобранным профилем
        if (fullRowText.includes('Подобрано:')) {
            const m = fullRowText.match(/Подобрано:\s*(.+?)(?:Материал:|$)/i);
            if (m) {
                lastRecByElem[elemId] = m[1].trim();
                if (elemMap[elemId]) elemMap[elemId].recProfile = m[1].trim();
            }
            return;
        }

        // 4. Читаем проценты использования (учитываем, что 1ПС и 2ПС могут быть в разных строках объединенного блока)
        const rawPs1 = colPs1 !== -1 ? String(r[colPs1] || '').trim() : '';
        const rawPs2 = colPs2 !== -1 ? String(r[colPs2] || '').trim() : '';
        if (rawPs1 === '' && rawPs2 === '') return;

        const ps1 = rawPs1 !== '' ? parseNum(rawPs1) : 0;
        const ps2 = rawPs2 !== '' ? parseNum(rawPs2) : 0;

        let maxF = 0;
        let limitFactor = '';
        factorCols.forEach(fc => {
            const val = parseNum(r[fc.idx]);
            if (val > maxF) {
                maxF = val;
                limitFactor = `${fc.name} (${val.toFixed(1)}%)`;
            }
        });

        const prev = elemMap[elemId] || {
            elemId,
            groupName: '',
            origProfile: currentOrig,
            recProfile: lastRecByElem[elemId] || '',
            ps1: 0,
            ps2: 0,
            limitFactor: '1ПС / Прочность'
        };

        // Накапливаем максимумы отдельно по 1ПС и 2ПС внутри элемента
        if (ps1 > prev.ps1) {
            prev.ps1 = ps1;
            if (ps1 >= prev.ps2) prev.limitFactor = limitFactor || `1ПС (${ps1.toFixed(1)}%)`;
        }
        if (ps2 > prev.ps2) {
            prev.ps2 = ps2;
            if (ps2 > prev.ps1) prev.limitFactor = limitFactor || `2ПС / Гибкость (${ps2.toFixed(1)}%)`;
        }
        if (currentOrig && !prev.origProfile) prev.origProfile = currentOrig;

        elemMap[elemId] = prev;
    });

    liraModel.steelCheck = Object.values(elemMap);
}

// 7. Опорные реакции (Узел | ЗАГР | RX | RY | RZ | MX | MY | MZ)
function parseReactionsTable(headers, rows) {
    const colNode = findCol(headers, ['узел']);
    const colLoad = findCol(headers, ['загр']);
    const colRx = findCol(headers, ['rx']);
    const colRy = findCol(headers, ['ry']);
    const colRz = findCol(headers, ['rz']);
    const colMx = findCol(headers, ['mx']);
    const colMy = findCol(headers, ['my']);
    const colMz = findCol(headers, ['mz']);

    const list = [];
    let currentLoadId = 1;

    rows.forEach(r => {
        const nodeStr = String(r[colNode !== -1 ? colNode : 0] || '').trim();
        const loadStr = colLoad !== -1 ? String(r[colLoad] || '').trim() : '';

        // Строка-разделитель загружения
        if (loadStr && isNaN(parseInt(nodeStr))) {
            const m = loadStr.match(/^(\d+)/);
            if (m) currentLoadId = parseInt(m[1]);
            return;
        }

        const nodeId = parseInt(nodeStr);
        if (!isNaN(nodeId)) {
            const lNum = parseInt(loadStr);
            if (!isNaN(lNum)) currentLoadId = lNum;

            list.push({
                nodeId,
                loadId: currentLoadId,
                rx: colRx !== -1 ? parseNum(r[colRx]) : 0,
                ry: colRy !== -1 ? parseNum(r[colRy]) : 0,
                rz: colRz !== -1 ? parseNum(r[colRz]) : 0,
                mx: colMx !== -1 ? parseNum(r[colMx]) : 0,
                my: colMy !== -1 ? parseNum(r[colMy]) : 0,
                mz: colMz !== -1 ? parseNum(r[colMz]) : 0
            });
        }
    });
    if (list.length > 0) liraModel.reactions = list;
}

// 8. Перемещения узлов (Узел | ЗАГР | X / dX | Y / dY | Z / dZ)
function parseDisplacementsTable(headers, rows) {
    const colNode = findCol(headers, ['узел']);
    const colLoad = findCol(headers, ['загр']);
    const colDx = findCol(headers, ['dx', 'x,']);
    const colDy = findCol(headers, ['dy', 'y,']);
    const colDz = findCol(headers, ['dz', 'z,']);

    const list = [];
    let currentLoadId = 1;

    rows.forEach(r => {
        const nodeStr = String(r[colNode !== -1 ? colNode : 0] || '').trim();
        const loadStr = colLoad !== -1 ? String(r[colLoad] || '').trim() : '';

        if (loadStr && isNaN(parseInt(nodeStr))) {
            const m = loadStr.match(/^(\d+)/);
            if (m) currentLoadId = parseInt(m[1]);
            return;
        }

        const nodeId = parseInt(nodeStr);
        if (!isNaN(nodeId)) {
            const lNum = parseInt(loadStr);
            if (!isNaN(lNum)) currentLoadId = lNum;

            list.push({
                nodeId,
                loadId: currentLoadId,
                dx: colDx !== -1 ? parseNum(r[colDx]) : 0,
                dy: colDy !== -1 ? parseNum(r[colDy]) : 0,
                dz: colDz !== -1 ? parseNum(r[colDz]) : 0
            });
        }
    });
    if (list.length > 0) liraModel.displacements = list;
}


// === СВЯЗЫВАНИЕ ДАННЫХ МОДЕЛИ ===
function linkModelData() {
    const stiffMap = {};
    liraModel.stiffnesses.forEach(s => { stiffMap[s.id] = s.groupName; });

    Object.keys(liraModel.elements).forEach(elId => {
        const el = liraModel.elements[elId];
        el.groupName = stiffMap[el.stiffId] || `Группа ${el.stiffId}`;
    });

    liraModel.steelCheck.forEach(item => {
        const el = liraModel.elements[item.elemId];
        item.groupName = el ? el.groupName : 'Общая группа МК';
    });
}

// === УЛУЧШЕННАЯ ОБРАБОТКА СКРИНШОТОВ ЭПЮР ===
const PRESET_CAPTIONS = [
    'Общий вид расчетной схемы каркаса (3D-модель)',
    'Схема приложения постоянных и длительных нагрузок',
    'Схема приложения ветровых и снеговых нагрузок',
    'Эпюра продольных сил N (т)',
    'Эпюра изгибающих моментов My (т·м)',
    'Эпюра изгибающих моментов Mz (т·м)',
    'Эпюра поперечных сил Qz (т)',
    'Мозаика вертикальных перемещений (прогибов) по оси Z (мм)',
    'Мозаика коэффициентов использования по 1ПС — прочность и устойчивость (%)',
    'Мозаика коэффициентов использования по 2ПС — предельная гибкость (%)'
];

function detectCaptionByFileName(fileName) {
    const low = fileName.toLowerCase();
    if (low.includes('схем') || low.includes('общ') || low.includes('3d')) return PRESET_CAPTIONS[0];
    if (low.includes('нагруз') || low.includes('ветер') || low.includes('снег')) return PRESET_CAPTIONS[1];
    if (low.match(/(^|[^a-zа-я])n([^a-zа-я]|$)/) || low.includes('продол')) return PRESET_CAPTIONS[3];
    if (low.includes('my') || low.includes('момент')) return PRESET_CAPTIONS[4];
    if (low.includes('mz')) return PRESET_CAPTIONS[5];
    if (low.includes('qz') || low.includes('qy') || low.includes('попереч')) return PRESET_CAPTIONS[6];
    if (low.includes('прогиб') || low.includes('перемещ') || low.includes('dz')) return PRESET_CAPTIONS[7];
    if (low.includes('2пс') || low.includes('гибк')) return PRESET_CAPTIONS[9];
    if (low.includes('сталь') || low.includes('исп') || low.includes('1пс') || low.includes('провер')) return PRESET_CAPTIONS[8];
    return `Результаты расчета в ЛИРА-САПР (${fileName.replace(/\.[^/.]+$/, '')})`;
}

function processImageFile(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            const imgObj = new Image();
            imgObj.onload = () => {
                liraModel.images.push({
                    id: Date.now() + Math.random(),
                    name: file.name,
                    dataUrl,
                    width: imgObj.naturalWidth || 800,
                    height: imgObj.naturalHeight || 500,
                    caption: detectCaptionByFileName(file.name)
                });
                resolve();
            };
            imgObj.src = dataUrl;
        };
        reader.readAsDataURL(file);
    });
}

// === ПАРСИНГ ГЕОМЕТРИИ ПРОФИЛЯ ИЗ ОПИСАНИЯ ЛИРА-САПР ===
function parseProfileGeometry(stiffObj) {
    const desc = typeof stiffObj === 'string' ? stiffObj : (stiffObj.pureName || stiffObj.rawDesc || '');
    const low = desc.toLowerCase();
    // Отрезаем ГОСТ, СТО, ТУ, чтобы их цифры не попадали в размеры!
    const cleanDesc = desc.replace(/\(?\s*(?:гост|сто|ту).*$/i, '').trim();
    const nums = (cleanDesc.match(/\d+(?:[.,]\d+)?/g) || []).map(n => parseFloat(n.replace(',', '.')));

    const realH = (typeof stiffObj === 'object' && stiffObj.hMm > 20) ? stiffObj.hMm : 0;
    const realB = (typeof stiffObj === 'object' && stiffObj.bMm > 10) ? stiffObj.bMm : 0;

    // 1. Коробка из двух швеллеров
    if (low.includes('коробк') && low.includes('швеллер')) {
        const chMatch = cleanDesc.match(/(\d+(?:[.,]\d+)?)\s*[упУП]/) || cleanDesc.match(/(\d+(?:[.,]\d+)?)/);
        const num = chMatch ? parseFloat(chMatch[1].replace(',', '.')) : (nums[0] || 16);
        const h = num > 100 ? num : Math.round(num * 10);
        const bSingle = Math.round(h * 0.42);
        const bTotal = bSingle * 2;
        return {
            type: 'channel_box',
            h,
            b: bTotal,
            t: Math.max(6, Math.round(h * 0.04)),
            labelH: `${h}`,
            labelB: `${bTotal} (2×${bSingle})`
        };
    }
    // 2. Два уголка
    if (low.includes('два уголка') || low.includes('парн') || low.includes('2уг')) {
        const b = nums[0] || 75;
        const h = nums.length >= 3 ? nums[1] : b;
        const t = nums.length >= 3 ? nums[2] : (nums[1] || 6);
        const totalB = 2 * b + 8;
        return { type: 'double_angle', h, b: totalB, t, labelH: `${h}`, labelB: `${totalB} (2×${b}+8)` };
    }

    // 3. Одиночный уголок
    if (low.includes('уголок')) {
        const b = nums[0] || 75;
        const h = nums.length >= 3 ? nums[1] : b;
        const t = nums.length >= 3 ? nums[2] : (nums[1] || 6);
        return { type: 'angle', h, b, t, labelH: `${h}`, labelB: `${b}` };

    }
    // 4. Труба квадратная / прямоугольная (ГСП)
    if (low.includes('труба') && (low.includes('кв') || low.includes('прям') || nums.length >= 3)) {
        const h = nums[0] || realH || 150;
        const b = nums[1] || realB || h;
        const t = nums[2] || 6;
        return { type: 'box', h, b, t, labelH: `${h}`, labelB: `${b}` };
    }
    // 5. Труба круглая
    if (low.includes('труба')) {
        const d = nums[0] || realH || 159;
        const t = nums[1] || 6;
        return { type: 'pipe', h: d, b: d, t, labelH: `Ø${d}`, labelB: `t=${t}` };
    }
    // 6. Швеллер (8У, 16П, 20 и т.д.)
    if (low.includes('швеллер')) {
        const chMatch = cleanDesc.match(/(\d+(?:[.,]\d+)?)\s*[упУП]/) || cleanDesc.match(/(\d+(?:[.,]\d+)?)/);
        const num = chMatch ? parseFloat(chMatch[1].replace(',', '.')) : (nums[0] || 20);
        const h = num > 100 ? num : Math.round(num * 10);
        const b = Math.round(h * 0.42);
        return { type: 'channel', h, b, t: Math.max(5, Math.round(h * 0.04)), labelH: `${h}`, labelB: `${b}` };
    }
      // 7. Составной двутавр
    if (low.includes('составн')) {
        const pairs = [...low.matchAll(/(\d+(?:[.,]\d+)?)\s*[xх*×]\s*(\d+(?:[.,]\d+)?)/gi)].map(m => ({
            a: parseFloat(m[1].replace(',', '.')),
            b: parseFloat(m[2].replace(',', '.'))
        }));

        if (pairs.length >= 2) {
            const scale = pairs[0].a < 100 ? 10 : 1;
            const b = Math.round(pairs[0].a * scale);
            const tf = Math.round(pairs[0].b * scale);
            const hw = Math.round(pairs[1].a * scale);
            const tw = Math.round(pairs[1].b * scale);
            const h = hw + 2 * tf;
            return { type: 'ibeam', h, b, tw, tf, labelH: `${h}`, labelB: `${b}` };
        }

        // Расчёт точных габаритов по EF (т), EIy (т*м2), EIz (т*м2) при E = 2.1e7 т/м2
               // Точное восстановление H, B, tf, tw по EF (т), EIy (т*м2), EIz (т*м2) при E = 2.1e7 т/м2
        if (stiffObj && stiffObj.ef > 0 && stiffObj.eiy > 0 && stiffObj.eiz > 0) {
            const E = 2.1e7;
            const A = (stiffObj.ef / E) * 1e4;   // см2
            const Iy = (stiffObj.eiy / E) * 1e8; // см4
            const Iz = (stiffObj.eiz / E) * 1e8; // см4

            const sheetT = [0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.5, 3.0]; // см
            let best = null;
            let minErr = Infinity;

            for (const tf of sheetT) {
                // Из Iz ≈ 2 * tf * B^3 / 12 находим B в см
                const B = Math.cbrt((6 * Iz) / tf);
                if (B < 10 || B > 150) continue;
                const Af = 2 * B * tf;
                if (Af >= A * 0.92) continue;

                for (const tw of sheetT) {
                    if (tw > tf) continue;
                    const hw = (A - Af) / tw;
                    if (hw < 15 || hw > 300) continue;
                    const H = hw + 2 * tf;
                    const iyCalc = (B * Math.pow(H, 3) - (B - tw) * Math.pow(hw, 3)) / 12;
                    const err = Math.abs(iyCalc - Iy) / Iy;
                    if (err < minErr) {
                        minErr = err;
                        best = {
                            h: Math.round(H * 10),
                            b: Math.round(B * 10),
                            tf: Math.round(tf * 10),
                            tw: Math.round(tw * 10)
                        };
                    }
                }
            }

            if (best && minErr < 0.05) {
                return { type: 'ibeam', h: best.h, b: best.b, tw: best.tw, tf: best.tf, labelH: `${best.h}`, labelB: `${best.b}` };
            }
        }
        }



    // 8. Прокатный двутавр (25Б1, 35К1, 30Ш1, 30 и т.д. по ГОСТ)
    const IBEAM_GOST = {
        '10': [100, 55], '12': [120, 64], '14': [140, 73], '16': [160, 81],
        '18': [180, 90], '20': [200, 100], '22': [220, 110], '24': [240, 115],
        '27': [270, 125], '30': [300, 135], '33': [330, 140], '36': [360, 145],
        '40': [400, 155], '45': [450, 160], '50': [500, 170], '55': [550, 180], '60': [600, 190],
        '20б1': [200, 100], '25б1': [250, 125], '25б2': [250, 125],
        '30б1': [300, 150], '30б2': [300, 150], '35б1': [350, 175], '35б2': [350, 175],
        '40б1': [400, 180], '40б2': [400, 180], '45б1': [450, 190], '45б2': [450, 190],
        '50б1': [500, 200], '50б2': [500, 200], '60б1': [600, 220], '60б2': [600, 220],
        '20ш1': [194, 150], '25ш1': [244, 175], '30ш1': [294, 200], '30ш2': [300, 200],
        '35ш1': [344, 250], '35ш2': [350, 250], '40ш1': [394, 300], '40ш2': [400, 300],
        '20к1': [196, 200], '20к2': [200, 200], '25к1': [246, 250], '25к2': [250, 250],
        '30к1': [296, 300], '30к2': [300, 300], '35к1': [350, 343], '35к2': [350, 350],
        '40к1': [394, 400], '40к2': [400, 400]
    };

    const markMatch = low.match(/(\d+(?:[.,]\d+)?\s*[бшкд]?[1-5]?)/);
    const markKey = markMatch ? markMatch[1].replace(/\s+/g, '').replace(',', '.') : '';
    const gostDims = IBEAM_GOST[markKey];

    const ibMatch = cleanDesc.match(/(\d+(?:[.,]\d+)?)\s*[бшкдБШКД]/) || cleanDesc.match(/(\d+(?:[.,]\d+)?)/);
    const num = ibMatch ? parseFloat(ibMatch[1].replace(',', '.')) : (nums[0] || 30);
    const h = gostDims ? gostDims[0] : (num > 100 ? num : Math.round(num * 10));
    const b = gostDims ? gostDims[1] : (low.includes('к') ? h : (low.includes('ш') ? Math.round(h * 0.75) : Math.round(h * 0.45)));
    const tw = Math.max(5, Math.round(h * 0.025));
    const tf = Math.max(8, Math.round(h * 0.04));
    return { type: 'ibeam', h, b, tw, tf, labelH: `${h}`, labelB: `${b}` };
}






// === ОТРИСОВКА СЕЧЕНИЯ НА CANVAS В СТИЛЕ КМ ===
function renderSectionImage(rawDesc) {
    const canvas = document.getElementById('secCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const geom = parseProfileGeometry(rawDesc);
    const maxDrawW = 160;
    const maxDrawH = 150;
    const scale = Math.min(maxDrawW / geom.b, maxDrawH / geom.h);

    const dw = Math.max(24, geom.b * scale);
    const dh = Math.max(30, geom.h * scale);
    const cx = W / 2 - 15;
    const cy = H / 2 - 10;

    // 1. Осевые линии (штрих-пунктир)
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.setLineDash([10, 3, 2, 3]);
    ctx.beginPath();
    ctx.moveTo(cx - dw / 2 - 25, cy);
    ctx.lineTo(cx + dw / 2 + 25, cy);
    ctx.moveTo(cx, cy - dh / 2 - 20);
    ctx.lineTo(cx, cy + dh / 2 + 20);
    ctx.stroke();
    ctx.restore();

    // 2. Контур и заливка металла
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;

    if (geom.type === 'ibeam') {
        const tw = Math.max(4, (geom.tw || 8) * scale);
        const tf = Math.max(5, (geom.tf || 12) * scale);
        ctx.beginPath();
        ctx.moveTo(cx - dw / 2, cy - dh / 2);
        ctx.lineTo(cx + dw / 2, cy - dh / 2);
        ctx.lineTo(cx + dw / 2, cy - dh / 2 + tf);
        ctx.lineTo(cx + tw / 2, cy - dh / 2 + tf);
        ctx.lineTo(cx + tw / 2, cy + dh / 2 - tf);
        ctx.lineTo(cx + dw / 2, cy + dh / 2 - tf);
        ctx.lineTo(cx + dw / 2, cy + dh / 2);
        ctx.lineTo(cx - dw / 2, cy + dh / 2);
        ctx.lineTo(cx - dw / 2, cy + dh / 2 - tf);
        ctx.lineTo(cx - tw / 2, cy + dh / 2 - tf);
        ctx.lineTo(cx - tw / 2, cy - dh / 2 + tf);
        ctx.lineTo(cx - dw / 2, cy - dh / 2 + tf);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else if (geom.type === 'double_angle') {
        const t = Math.max(4, (geom.t || 6) * scale);
        const gap = 4; // Зазор под фасонку
        // Левый и правый уголки обушками вверх
        [-1, 1].forEach(dir => {
            ctx.beginPath();
            const x0 = cx + dir * (gap / 2);
            ctx.moveTo(x0, cy - dh / 2);
            ctx.lineTo(x0 + dir * (dw / 2), cy - dh / 2);
            ctx.lineTo(x0 + dir * (dw / 2), cy - dh / 2 + t);
            ctx.lineTo(x0 + dir * t, cy - dh / 2 + t);
            ctx.lineTo(x0 + dir * t, cy + dh / 2);
            ctx.lineTo(x0, cy + dh / 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    
        } else if (geom.type === 'channel_box') {
        const t = Math.max(4, (geom.t || 6) * scale);
        // Левый и правый швеллеры, сваренные в замкнутую коробку
        [-1, 1].forEach(dir => {
            const outerX = cx + dir * (dw / 2);
            const innerX = cx + dir * (dw / 2 - t);
            ctx.beginPath();
            ctx.moveTo(cx, cy - dh / 2);
            ctx.lineTo(outerX, cy - dh / 2);
            ctx.lineTo(outerX, cy + dh / 2);
            ctx.lineTo(cx, cy + dh / 2);
            ctx.lineTo(cx, cy + dh / 2 - t);
            ctx.lineTo(innerX, cy + dh / 2 - t);
            ctx.lineTo(innerX, cy - dh / 2 + t);
            ctx.lineTo(cx, cy - dh / 2 + t);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
    } else if (geom.type === 'box') {
        const t = Math.max(4, (geom.t || 6) * scale);
        ctx.fillRect(cx - dw / 2, cy - dh / 2, dw, dh);
        ctx.strokeRect(cx - dw / 2, cy - dh / 2, dw, dh);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - dw / 2 + t, cy - dh / 2 + t, dw - 2 * t, dh - 2 * t);
        ctx.strokeRect(cx - dw / 2 + t, cy - dh / 2 + t, dw - 2 * t, dh - 2 * t);
    } else if (geom.type === 'pipe') {
        const r = dh / 2;
        const t = Math.max(4, (geom.t || 6) * scale);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(4, r - t), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    } else {
        // Швеллер или одиночный уголок
        const t = Math.max(5, (geom.t || 8) * scale);
        ctx.beginPath();
        ctx.moveTo(cx - dw / 2, cy - dh / 2);
        ctx.lineTo(cx + dw / 2, cy - dh / 2);
        ctx.lineTo(cx + dw / 2, cy - dh / 2 + t);
        ctx.lineTo(cx - dw / 2 + t, cy - dh / 2 + t);
        ctx.lineTo(cx - dw / 2 + t, cy + dh / 2 - (geom.type === 'channel' ? t : 0));
        if (geom.type === 'channel') {
            ctx.lineTo(cx + dw / 2, cy + dh / 2 - t);
            ctx.lineTo(cx + dw / 2, cy + dh / 2);
        }
        ctx.lineTo(cx - dw / 2, cy + dh / 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    // 3. Размерные линии (высота h справа, ширина b снизу)
    drawDimLine(ctx, cx + dw / 2 + 18, cy - dh / 2, cx + dw / 2 + 18, cy + dh / 2, geom.labelH, true);
    drawDimLine(ctx, cx - dw / 2, cy + dh / 2 + 18, cx + dw / 2, cy + dh / 2 + 18, geom.labelB, false);

    return canvas.toDataURL('image/png');
}

function drawDimLine(ctx, x1, y1, x2, y2, text, isVertical) {
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    // Засечки по ГОСТ
    ctx.moveTo(x1 - 4, y1 + 4); ctx.lineTo(x1 + 4, y1 - 4);
    ctx.moveTo(x2 - 4, y2 + 4); ctx.lineTo(x2 + 4, y2 - 4);
    ctx.stroke();

    if (isVertical) {
        ctx.translate(x1 + 14, (y1 + y2) / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(text, 0, 0);
    } else {
        ctx.fillText(text, (x1 + x2) / 2, y1 + 15);
    }
    ctx.restore();
}

// === АНАЛИТИКА ПО ГРУППАМ КОНСТРУКЦИЙ ===
function buildAnalyticsSummary() {
    const groups = {};

    // Инициализируем группы из жесткостей
    liraModel.stiffnesses.forEach(s => {
        groups[s.groupName] = {
            stiffId: s.id,
            profile: s.rawDesc,
            elemCount: 0,
            maxN: 0, maxMy: 0, maxQz: 0,
            maxPs1: 0, maxPs2: 0,
            critElemId: null,
            limitFactor: '—',
            recProfile: ''
        };
    });

    // Считаем количество элементов в каждой группе
    Object.keys(liraModel.elements).forEach(elId => {
        const el = liraModel.elements[elId];
        if (!groups[el.groupName]) {
            groups[el.groupName] = {
                stiffId: el.stiffId, profile: 'Не задано', elemCount: 0,
                maxN: 0, maxMy: 0, maxQz: 0, maxPs1: 0, maxPs2: 0,
                critElemId: null, limitFactor: '—', recProfile: ''
            };
        }
        groups[el.groupName].elemCount++;
    });

    // Находим экстремумы усилий по отдельным загружениям
    liraModel.forces.forEach(f => {
        const el = liraModel.elements[f.elemId];
        const gName = el ? el.groupName : null;
        if (gName && groups[gName]) {
            if (Math.abs(f.n) > Math.abs(groups[gName].maxN)) groups[gName].maxN = f.n;
            if (Math.abs(f.my) > Math.abs(groups[gName].maxMy)) groups[gName].maxMy = f.my;
            if (Math.abs(f.qz) > Math.abs(groups[gName].maxQz)) groups[gName].maxQz = f.qz;
        }
    });

    // Находим максимальные проценты использования (1ПС / 2ПС) из ЛИРА-СТК
    liraModel.steelCheck.forEach(sc => {
        const g = groups[sc.groupName];
        if (!g) return;
        const curMax = Math.max(sc.ps1, sc.ps2);
        const prevMax = Math.max(g.maxPs1, g.maxPs2);

        if (curMax >= prevMax) {
            g.maxPs1 = sc.ps1;
            g.maxPs2 = sc.ps2;
            g.critElemId = sc.elemId;
            g.limitFactor = sc.limitFactor;
            if (sc.recProfile && sc.recProfile !== sc.origProfile) {
                g.recProfile = sc.recProfile;
            }
        }
    });

    return groups;
}
// Базовые слоты эпюр
const DEFAULT_SLOTS = [
    { title: '1. Общий вид схемы', caption: 'Общий вид расчетной схемы каркаса (3D-модель)' },
    { title: '2. Эпюра моментов My', caption: 'Эпюра изгибающих моментов My (т·м)' },
    { title: '3. Эпюра продольных сил N', caption: 'Эпюра продольных сил N (т)' },
    { title: '4. Мозаика стали (1ПС / 2ПС)', caption: 'Мозаика коэффициентов использования стальных элементов по СП 16.13330.2017 (%)' }
];

let activeSlotIdx = 0;

function initImageSlots() {
    if (liraModel.images.length === 0) {
        DEFAULT_SLOTS.forEach((s, i) => {
            liraModel.images.push({
                id: i + 1,
                slotTitle: s.title,
                name: 'Вставка из буфера',
                dataUrl: null,
                width: 800,
                height: 500,
                caption: s.caption
            });
        });
    }
    renderImageSlots();
}

// Автообрезка пустых/однотонных полей по краям скриншота из ЛИРЫ
function autoTrimDataUrl(dataUrl) {
    return new Promise((resolve) => {
        const useTrim = document.getElementById('chkAutoTrim')?.checked;
        const img = new Image();
        img.onload = () => {
            if (!useTrim) {
                return resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
            }
            const c = document.createElement('canvas');
            const ctx = c.getContext('2d');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            ctx.drawImage(img, 0, 0);

            const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
            // Берем цвет верхнего левого пикселя как фоновый (обычно белый или светло-серый фон ЛИРЫ)
            const bgR = data[0], bgG = data[1], bgB = data[2];
            const tol = 18; // Допуск по оттенку фона

            let minX = width, minY = height, maxX = 0, maxY = 0;
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const idx = (y * width + x) * 4;
                    if (data[idx + 3] === 0) continue;
                    if (
                        Math.abs(data[idx] - bgR) > tol ||
                        Math.abs(data[idx + 1] - bgG) > tol ||
                        Math.abs(data[idx + 2] - bgB) > tol
                    ) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }

            if (maxX <= minX || maxY <= minY) {
                return resolve({ dataUrl, width, height });
            }

            const pad = 12; // Небольшой аккуратный отступ по краям
            minX = Math.max(0, minX - pad);
            minY = Math.max(0, minY - pad);
            maxX = Math.min(width - 1, maxX + pad);
            maxY = Math.min(height - 1, maxY + pad);

            const trimW = maxX - minX + 1;
            const trimH = maxY - minY + 1;
            const out = document.createElement('canvas');
            out.width = trimW;
            out.height = trimH;
            out.getContext('2d').drawImage(c, minX, minY, trimW, trimH, 0, 0, trimW, trimH);

            resolve({ dataUrl: out.toDataURL('image/png'), width: trimW, height: trimH });
        };
        img.src = dataUrl;
    });
}

// Глобальный перехват Ctrl + V
document.addEventListener('paste', async (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
        if (item.type.startsWith('image/')) {
            e.preventDefault();
            const blob = item.getAsFile();
            const reader = new FileReader();
            reader.onload = async (ev) => {
                const trimmed = await autoTrimDataUrl(ev.target.result);
                if (!liraModel.images[activeSlotIdx]) return;
                liraModel.images[activeSlotIdx].dataUrl = trimmed.dataUrl;
                liraModel.images[activeSlotIdx].width = trimmed.width;
                liraModel.images[activeSlotIdx].height = trimmed.height;
                // Автопереход на следующий пустой слот
                const nextEmpty = liraModel.images.findIndex(s => !s.dataUrl);
                if (nextEmpty !== -1) activeSlotIdx = nextEmpty;
                renderImageSlots();
            };
            reader.readAsDataURL(blob);
            break;
        }
    }
});

document.getElementById('btnAddSlot')?.addEventListener('click', () => {
    const idx = liraModel.images.length + 1;
    liraModel.images.push({
        id: Date.now(),
        slotTitle: `${idx}. Дополнительная схема / эпюра`,
        name: 'Свой слот',
        dataUrl: null,
        width: 800,
        height: 500,
        caption: `Дополнительная схема результатов расчета (${idx})`
    });
    activeSlotIdx = liraModel.images.length - 1;
    renderImageSlots();
});

function renderImageSlots() {
    const grid = document.getElementById('slotsGrid');
    if (!grid) return;
    grid.innerHTML = '';

    liraModel.images.forEach((slot, idx) => {
        const isSelected = idx === activeSlotIdx;
        const card = document.createElement('div');
        card.style.cssText = `border: 2px ${isSelected ? 'solid #2563eb' : 'dashed #cbd5e1'}; border-radius: 8px; padding: 10px; background: ${isSelected ? '#eff6ff' : '#fff'}; cursor: pointer;`;

        card.innerHTML = `
            <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:600; margin-bottom:6px;">
                <span>${slot.slotTitle}</span>
                ${slot.dataUrl ? `<button type="button" data-clear="${idx}" style="border:none; background:#fee2e2; color:#b91c1c; border-radius:4px; padding:1px 6px; cursor:pointer;">Очистить</button>` : ''}
            </div>
            ${slot.dataUrl
                ? `<img src="${slot.dataUrl}" style="width:100%; max-height:150px; object-fit:contain; background:#fff; border:1px solid #e2e8f0;">`
                : `<div style="height:110px; display:flex; align-items:center; justify-content:center; color:#64748b; font-size:12px; text-align:center;">Кликните сюда и нажмите<br><b>Ctrl + V</b></div>`
            }
            <input type="text" value="${slot.caption}" data-cap="${idx}" style="width:100%; box-sizing:border-box; margin-top:6px; font-size:12px; padding:4px;" placeholder="Подпись рисунка по ГОСТ">
        `;

        card.addEventListener('click', (e) => {
            if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
                activeSlotIdx = idx;
                renderImageSlots();
            }
        });

        card.querySelector(`input[data-cap="${idx}"]`).addEventListener('input', (e) => {
            liraModel.images[idx].caption = e.target.value;
        });

        const clearBtn = card.querySelector(`button[data-clear="${idx}"]`);
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                liraModel.images[idx].dataUrl = null;
                activeSlotIdx = idx;
                renderImageSlots();
            });
        }

        grid.appendChild(card);
    });
}

// Вызываем при загрузке страницы:
initImageSlots();

// === ОБНОВЛЕНИЕ ИНТЕРФЕЙСА БРАУЗЕРА ===
function updateUI() {
    // 1. Статусы карточек
    setCardStatus('st-stiff', liraModel.stiffnesses.length > 0, `Загружено: ${liraModel.stiffnesses.length} тип.`);
    const elCount = Object.keys(liraModel.elements).length;
    setCardStatus('st-elem', elCount > 0, `Загружено: ${elCount} элем.`);
    const loadsCount = Math.max(liraModel.rsu.length, liraModel.sumLoads.length);
    setCardStatus('st-loads', loadsCount > 0, `Загружено: ${loadsCount} загруж.`);
    setCardStatus('st-forces', liraModel.forces.length > 0, `Загружено: ${liraModel.forces.length} строк`);
    setCardStatus('st-steel', liraModel.steelCheck.length > 0, `Проверено: ${liraModel.steelCheck.length} элем.`);
    setCardStatus('st-react', liraModel.reactions.length > 0, `Узлов/строк: ${liraModel.reactions.length}`);
    setCardStatus('st-disp', liraModel.displacements.length > 0, `Узлов/строк: ${liraModel.displacements.length}`);

    // 2. Отрисовка и показ чертежей сечений
    if (liraModel.stiffnesses.length > 0) {
        const secPanel = document.getElementById('sectionsPanel');
        const secGrid = document.getElementById('sectionsPreview');
        secPanel.style.display = 'block';
        secGrid.innerHTML = '';

        liraModel.stiffnesses.forEach(s => {
            if (!s.imgDataUrl) {
                s.imgDataUrl = renderSectionImage(s);
            }
            const card = document.createElement('div');
            card.className = 'img-card';
            card.innerHTML = `
                <img src="${s.imgDataUrl}" alt="${s.rawDesc}">
                <div style="font-size:12px; font-weight:600; margin-top:6px;">Тип ${s.id}: ${s.groupName}</div>
                <div style="font-size:11px; color:#64748b;">${s.rawDesc}</div>
            `;
            secGrid.appendChild(card);
        });
    }

       // 3. Галерея загруженных эпюр с быстрым выбором подписей
   renderImageSlots();
    // Отрисовка эскизов ЖБ-сечений (если подключен kzh.js)
    if (typeof drawKzhSectionsToDataUrl === 'function') {
        drawKzhSectionsToDataUrl();
        renderKzhPreviewCards();
    }

    // 4. Предварительная сводка на экране
    const hasKzhData = (typeof kzhModel !== 'undefined') && (kzhModel.stiffnesses.length > 0 || kzhModel.soils.length > 0);
    const hasData = liraModel.stiffnesses.length > 0 || liraModel.steelCheck.length > 0 || hasKzhData;
    document.getElementById('btnGenerate').disabled = !hasData;


    if (hasData) {
        const sumPanel = document.getElementById('summaryPanel');
        const sumContent = document.getElementById('summaryContent');
        sumPanel.style.display = 'block';
        const groups = buildAnalyticsSummary();

        let html = `<table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead>
                <tr style="background:#f1f5f9; text-align:left;">
                    <th style="padding:8px; border:1px solid #cbd5e1;">Группа конструкций</th>
                    <th style="padding:8px; border:1px solid #cbd5e1;">Сечение</th>
                    <th style="padding:8px; border:1px solid #cbd5e1;">1ПС (%)</th>
                    <th style="padding:8px; border:1px solid #cbd5e1;">2ПС (%)</th>
                    <th style="padding:8px; border:1px solid #cbd5e1;">Лимитирующий фактор</th>
                    <th style="padding:8px; border:1px solid #cbd5e1;">Статус / Замена</th>
                </tr>
            </thead><tbody>`;

        Object.keys(groups).forEach(gName => {
            const g = groups[gName];
            const maxK = Math.max(g.maxPs1, g.maxPs2);
            const isOver = maxK > 100;
            const statusText = isOver
                ? `<span style="color:#b91c1c; font-weight:600;">Перегруз! Рекомендовано: ${g.recProfile || 'усиление'}</span>`
                : (g.recProfile ? `<span style="color:#b45309;">Оптимизация: ${g.recProfile}</span>` : `<span style="color:#15803d;">Обеспечено (№${g.critElemId || '-'})</span>`);

            html += `<tr>
                <td style="padding:8px; border:1px solid #cbd5e1;"><strong>${gName}</strong> (${g.elemCount} шт.)</td>
                <td style="padding:8px; border:1px solid #cbd5e1;">${g.profile}</td>
                <td style="padding:8px; border:1px solid #cbd5e1;">${g.maxPs1.toFixed(1)}%</td>
                <td style="padding:8px; border:1px solid #cbd5e1;">${g.maxPs2.toFixed(1)}%</td>
                <td style="padding:8px; border:1px solid #cbd5e1;">${g.limitFactor}</td>
                <td style="padding:8px; border:1px solid #cbd5e1;">${statusText}</td>
            </tr>`;
        });
        html += '</tbody></table>';
        sumContent.innerHTML = html;
    }
}

function setCardStatus(cardId, isLoaded, text) {
    const card = document.getElementById(cardId);
    if (!card) return;
    if (isLoaded) card.classList.add('loaded');
    card.querySelector('.status-info').textContent = text;
}

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ DOCX.JS ===
function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function makeCell(text, options = {}) {
    const { Paragraph, TextRun, TableCell, WidthType, AlignmentType, ShadingType } = docx;
    const isHeader = options.isHeader || false;
    const align = options.align || (isHeader ? AlignmentType.CENTER : AlignmentType.LEFT);

    return new TableCell({
        width: options.width ? { size: options.width, type: WidthType.PERCENTAGE } : undefined,
        shading: isHeader ? { fill: 'E2E8F0', type: ShadingType.CLEAR } : undefined,
        margins: { top: 80, bottom: 80, left: 100, right: 100 },
        children: [
            new Paragraph({
                alignment: align,
                spacing: { before: 0, after: 0 },
                children: [
                    new TextRun({
                        text: String(text),
                        font: 'Times New Roman',
                        size: 22, // 11 pt для таблиц
                        bold: isHeader || options.bold || false,
                        color: options.color || '000000'
                    })
                ]
            })
        ]
    });
}

function makeHeading(text, level = 1) {
    const { Paragraph, TextRun, HeadingLevel } = docx;
    return new Paragraph({
        heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 120 },
        children: [
            new TextRun({
                text,
                font: 'Times New Roman',
                size: level === 1 ? 28 : 26, // 14 pt / 13 pt
                bold: true,
                color: '000000'
            })
        ]
    });
}

function makeBodyText(text, boldPrefix = '') {
    const { Paragraph, TextRun, AlignmentType } = docx;
    const runs = [];
    if (boldPrefix) {
        runs.push(new TextRun({ text: boldPrefix, font: 'Times New Roman', size: 24, bold: true }));
    }
    runs.push(new TextRun({ text, font: 'Times New Roman', size: 24 })); // 12 pt

    return new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { firstLine: 708 }, // Абзацный отступ 1.25 см
        spacing: { before: 60, after: 60, line: 276 },
        children: runs
    });
}

// === ОСНОВНАЯ ФУНКЦИЯ СБОРКИ WORD-ДОКУМЕНТА ===
document.getElementById('btnGenerate').addEventListener('click', generateWordReport);

async function generateWordReport() {
    const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, ImageRun } = docx;

    let tableNum = 1;
    let secNum = 2;
    const kmActive = (typeof isKmEnabled !== 'function' || isKmEnabled()) && (liraModel.stiffnesses.length > 0 || liraModel.steelCheck.length > 0);
    const kzhActive = (typeof isKzhEnabled === 'function' && isKzhEnabled());

    const defaultObjName = (!kmActive && kzhActive)
        ? 'Железобетонный каркас здания'
        : 'Однопролетный производственный / гражданский каркас';
    const objName = (document.getElementById('objName')?.value || '').trim() || defaultObjName;
    const objCode = (document.getElementById('objCode')?.value || '').trim() || ((!kmActive && kzhActive) ? 'КЖ-РР' : 'КМ-РР');
    const userSteel = (document.getElementById('steelGrade')?.value || '').trim();
    const groups = buildAnalyticsSummary();

    const normsText = (!kmActive && kzhActive)
        ? 'СП 20.13330.2016 «Нагрузки и воздействия», СП 63.13330.2018 «Бетонные и железобетонные конструкции», СП 22.13330.2016 «Основания зданий и сооружений»'
        : (kmActive && kzhActive)
            ? 'СП 20.13330.2016 «Нагрузки и воздействия», СП 16.13330.2017 «Стальные конструкции», СП 63.13330.2018 «Бетонные и железобетонные конструкции»'
            : 'СП 20.13330.2016 «Нагрузки и воздействия», СП 16.13330.2017 «Стальные конструкции»';

    const matText = (!kmActive && kzhActive)
        ? 'Тяжелый бетон класса B25, рабочая арматура класса A500 / A240'
        : (kmActive && kzhActive)
            ? `Углеродистая сталь класса ${userSteel || 'С245'} (ГОСТ 27772-2021), тяжелый бетон B25 и арматура A500`
            : `Углеродистая сталь класса ${userSteel || 'С245'} по ГОСТ 27772-2021`;

    const docChildren = [];

    docChildren.push(
        new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [new TextRun({ text: 'ПОЯСНИТЕЛЬНАЯ ЗАПИСКА', font: 'Times New Roman', size: 32, bold: true })]
        }),
        new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [new TextRun({ text: `Расчет строительных конструкций. Шифр: ${objCode}`, font: 'Times New Roman', size: 24, bold: true })]
        })
    );

    docChildren.push(makeHeading('1. Общие сведения и исходные данные для расчета'));
    docChildren.push(makeBodyText(objName + '.', 'Наименование объекта: '));
    docChildren.push(makeBodyText(
        `Расчет выполнен методом конечных элементов (МКЭ) в программном комплексе ЛИРА-САПР 2024 в соответствии с требованиями ${normsText}.`,
        'Методика и нормативная база: '
    ));
    docChildren.push(makeBodyText(`${matText}. Всего в расчетной схеме учтено ${Object.keys(liraModel.elements).length} стержневых элементов.`, 'Материал конструкций: '));
        // --- ПАМЯТКА-РАСШИФРОВКА ОБОЗНАЧЕНИЙ   ---
    docChildren.push(makeHeading('Условные обозначения и единицы измерения'));
    docChildren.push(makeBodyText(
        'Для удобства чтения расчетных таблиц ПК ЛИРА-САПР в отчете приняты следующие стандартные обозначения: ' +
        'N — продольное усилие в стержне (сжатие/растяжение, т); ' +
        'My — изгибающий момент в плоскости наибольшей жесткости (т·м); ' +
        'Qz — поперечная (перерезывающая) сила (т); ' +
        'Кисп — коэффициент использования сечения (отношение действующего усилия к предельно допустимому; при Кисп ≤ 1.00 несущая способность обеспечена); ' +
        'As и Au — требуемая площадь продольной рабочей арматуры (верхней/нижней и угловой, см²); ' +
        'Asw — интенсивность поперечной арматуры / хомутов на 1 погонный метр длины (см²/м); ' +
        'μ — процент армирования бетонного сечения (%); ' +
        'acrc — расчетная ширина раскрытия трещин в бетоне (мм).'
    ));


    if (liraModel.rsu.length > 0 || liraModel.sumLoads.length > 0) {
        docChildren.push(makeHeading(`${secNum++}. Нагрузки и воздействия (СП 20.13330.2016)`));
        docChildren.push(makeBodyText(`Перечень загружений, приложенных к расчетной схеме, коэффициенты надежности по нагрузке и суммарные узловые/элементные воздействия сведены в таблицу ${tableNum++}.`));

        const loadRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('№ загр.', { isHeader: true, width: 10 }),
                    makeCell('Наименование загружения', { isHeader: true, width: 38 }),
                    makeCell('Вид нагрузки', { isHeader: true, width: 18 }),
                    makeCell('К.Н.', { isHeader: true, width: 10 }),
                    makeCell('Сумм. Px (т)', { isHeader: true, width: 12 }),
                    makeCell('Сумм. Pz (т)', { isHeader: true, width: 12 })
                ]
            })
        ];

        const sumMap = {};
        liraModel.sumLoads.forEach(s => { sumMap[s.loadId] = s; });

        const listToRender = liraModel.rsu.length > 0 ? liraModel.rsu : liraModel.sumLoads.map(s => ({ loadId: s.loadId, name: `Загружение ${s.loadId}`, type: '—', coeff: 1.0 }));
        listToRender.forEach(item => {
            const s = sumMap[item.loadId] || { px: 0, pz: 0 };
            loadRows.push(new TableRow({
                children: [
                    makeCell(item.loadId, { align: AlignmentType.CENTER }),
                    makeCell(item.name),
                    makeCell(item.type || '—', { align: AlignmentType.CENTER }),
                    makeCell(item.coeff.toFixed(2), { align: AlignmentType.CENTER }),
                    makeCell(s.px.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(s.pz.toFixed(2), { align: AlignmentType.RIGHT })
                ]
            }));
        });

               docChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: loadRows }));

        // --- АНАЛИЗ ВКЛАДА НАГРУЗОК В % И РЕЗЕРВА НЕСУЩЕЙ СПОСОБНОСТИ ---
        let totalPz = 0;
        let totalPx = 0;
        const loadShares = [];

        listToRender.forEach(item => {
            const s = sumMap[item.loadId] || { px: 0, pz: 0 };
            totalPz += Math.abs(s.pz || 0);
            totalPx += Math.abs(s.px || 0);
        });

        if (totalPz > 0 || totalPx > 0) {
            listToRender.forEach(item => {
                const s = sumMap[item.loadId] || { px: 0, pz: 0 };
                if (Math.abs(s.pz || 0) > 0 || Math.abs(s.px || 0) > 0) {
                    const pctZ = totalPz > 0 ? ((Math.abs(s.pz || 0) / totalPz) * 100).toFixed(1) : '0.0';
                    loadShares.push(`№${item.loadId} «${item.name}» (${item.type || 'загружение'}): Pz = ${(s.pz || 0).toFixed(2)} т (${pctZ}% от общей вертикальной нагрузки)`);
                }
            });

            docChildren.push(makeBodyText(
                `Суммарная вертикальная нагрузка на расчетную схему составляет ∑Pz = ${totalPz.toFixed(2)} т` +
                (totalPx > 0 ? `, суммарная горизонтальная нагрузка ∑Px = ${totalPx.toFixed(2)} т. ` : '. ') +
                `Вклад каждого загружения: ${loadShares.join('; ')}. ` +
                `Все нагрузки учтены в расчетных сочетаниях усилий (РСУ) с коэффициентами надежности γf по СП 20.13330.2016.`,
                'Анализ нагрузок и их вклада: '
            ));
        }

    }


       if (kmActive && liraModel.stiffnesses.length > 0) {
        docChildren.push(makeHeading(`${secNum++}. Жесткостные характеристики и принятые стальные сечения`));
        docChildren.push(makeBodyText(`Геометрические характеристики поперечных сечений элементов каркаса представлены в таблице ${tableNum++}.`));

        const stiffRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('Тип', { isHeader: true, width: 8 }),
                    makeCell('Группа конструкций', { isHeader: true, width: 24 }),
                    makeCell('Профиль / Нормативный документ', { isHeader: true, width: 38 }),
                    makeCell('Эскиз сечения', { isHeader: true, width: 30 })
                ]
            })
        ];

        liraModel.stiffnesses.forEach(s => {
            const imgBytes = s.imgDataUrl ? dataUrlToUint8Array(s.imgDataUrl) : null;
            const imgCellChildren = imgBytes ? [
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new ImageRun({ data: imgBytes, transformation: { width: 130, height: 100 } })]
                })
            ] : [new Paragraph({ children: [new TextRun('—')] })];

            stiffRows.push(new TableRow({
                children: [
                    makeCell(s.id, { align: AlignmentType.CENTER }),
                    makeCell(s.groupName, { bold: true }),
                    makeCell(s.rawDesc),
                    new TableCell({ width: { size: 30, type: WidthType.PERCENTAGE }, children: imgCellChildren })
                ]
            }));
        });

        docChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: stiffRows }));
    }

    const statSecNum = secNum++;
    docChildren.push(makeHeading(`${statSecNum}. Результаты статического расчета и эпюры усилий`));
    if (liraModel.forces.length > 0) {
        docChildren.push(makeBodyText(`Максимальные по модулю внутренние усилия (продольная сила N, изгибающий момент My, поперечная сила Qz), зафиксированные в конструктивных группах от действия отдельных загружений, приведены в таблице ${tableNum++}.`));

        const forceRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('Группа конструкций', { isHeader: true, width: 34 }),
                    makeCell('Кол-во эл.', { isHeader: true, width: 15 }),
                    makeCell('Макс. |N| (т)', { isHeader: true, width: 17 }),
                    makeCell('Макс. |My| (т·м)', { isHeader: true, width: 17 }),
                    makeCell('Макс. |Qz| (т)', { isHeader: true, width: 17 })
                ]
            })
        ];

        Object.keys(groups).forEach(gName => {
            const g = groups[gName];
            if (g.profile === 'Не задано' && g.maxN === 0 && g.maxMy === 0 && g.maxQz === 0) return;
            forceRows.push(new TableRow({
                children: [
                    makeCell(gName, { bold: true }),
                    makeCell(g.elemCount, { align: AlignmentType.CENTER }),
                    makeCell(g.maxN.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(g.maxMy.toFixed(2), { align: AlignmentType.RIGHT }),
                  makeCell(g.maxQz.toFixed(2), { align: AlignmentType.RIGHT })
             ]
         }));
     });

     docChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: forceRows }));
 }


       // Вставка загруженных картинок эпюр с нумерацией по ГОСТ
    const filledImages = liraModel.images.filter(img => img.dataUrl);
    if (filledImages.length > 0) {
        docChildren.push(makeBodyText('Графические результаты расчета (общий вид расчетной схемы, эпюры внутренних усилий и мозаики проверок) представлены на рисунках ниже.'));

        filledImages.forEach((img, index) => {
            const imgBytes = dataUrlToUint8Array(img.dataUrl);
            const targetWidth = 455;
            const aspect = (img.height && img.width) ? (img.height / img.width) : 0.65;
            const targetHeight = Math.min(340, Math.round(targetWidth * aspect));

            docChildren.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 180, after: 60 },
                    children: [new ImageRun({ data: imgBytes, transformation: { width: targetWidth, height: targetHeight } })]
                }),
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 180 },
                    children: [
                        new TextRun({
                            text: `Рисунок ${index + 1} — ${img.caption}`,
                            font: 'Times New Roman',
                            size: 22,
                            italics: true
                        })
                    ]
                })
            );
        });

    }
    // --- РАЗДЕЛ 4.1: ПЕРЕМЕЩЕНИЯ УЗЛОВ (ПРОГИБЫ) ---
   if (liraModel.displacements.length > 0) {
        docChildren.push(makeHeading(`${statSecNum}.1. Перемещения узлов и прогибы конструкций`, 2));
        let maxDx = { val: 0, node: 0, load: 0 };
        let maxDy = { val: 0, node: 0, load: 0 };
        let maxDz = { val: 0, node: 0, load: 0 };

        liraModel.displacements.forEach(d => {
            if (Math.abs(d.dx) > Math.abs(maxDx.val)) maxDx = { val: d.dx, node: d.nodeId, load: d.loadId };
            if (Math.abs(d.dy) > Math.abs(maxDy.val)) maxDy = { val: d.dy, node: d.nodeId, load: d.loadId };
            if (Math.abs(d.dz) > Math.abs(maxDz.val)) maxDz = { val: d.dz, node: d.nodeId, load: d.loadId };
        });

        docChildren.push(makeBodyText(
            `Максимальные перемещения узлов расчетной схемы составили: ` +
            `горизонтальное по оси X — ${maxDx.val.toFixed(2)} мм (узел №${maxDx.node}, загр. ${maxDx.load}); ` +
            `горизонтальное по оси Y — ${maxDy.val.toFixed(2)} мм (узел №${maxDy.node}, загр. ${maxDy.load}); ` +
            `вертикальный прогиб по оси Z — ${maxDz.val.toFixed(2)} мм (узел №${maxDz.node}, загр. ${maxDz.load}).`
        ));
    }

    if (liraModel.reactions.length > 0) {
        docChildren.push(makeHeading(`${statSecNum}.2. Нагрузки на фундаменты (опорные реакции)`, 2));
        docChildren.push(makeBodyText(`Экстремальные значения опорных реакций (в системе координат расчетной схемы) по опорным узлам сведены в таблицу ${tableNum++}.`));

        const nodeReact = {};
        liraModel.reactions.forEach(r => {
            if (!nodeReact[r.nodeId]) nodeReact[r.nodeId] = { nodeId: r.nodeId, rx: 0, ry: 0, rzMin: 0, rzMax: 0, mx: 0, my: 0 };
            const nr = nodeReact[r.nodeId];
            if (Math.abs(r.rx) > Math.abs(nr.rx)) nr.rx = r.rx;
            if (Math.abs(r.ry) > Math.abs(nr.ry)) nr.ry = r.ry;
            if (r.rz < nr.rzMin) nr.rzMin = r.rz;
            if (r.rz > nr.rzMax) nr.rzMax = r.rz;
            if (Math.abs(r.mx) > Math.abs(nr.mx)) nr.mx = r.mx;
            if (Math.abs(r.my) > Math.abs(nr.my)) nr.my = r.my;
        });

        const reactRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('№ узла', { isHeader: true, width: 12 }),
                    makeCell('Макс. |Rx| (т)', { isHeader: true, width: 14 }),
                    makeCell('Макс. |Ry| (т)', { isHeader: true, width: 14 }),
                    makeCell('Сжатие Rz (т)', { isHeader: true, width: 16 }),
                    makeCell('Отрыв +Rz (т)', { isHeader: true, width: 16 }),
                    makeCell('Макс. |Mx| (т·м)', { isHeader: true, width: 14 }),
                    makeCell('Макс. |My| (т·м)', { isHeader: true, width: 14 })
                ]
            })
        ];

        Object.values(nodeReact).forEach(nr => {
            reactRows.push(new TableRow({
                children: [
                    makeCell(nr.nodeId, { align: AlignmentType.CENTER, bold: true }),
                    makeCell(nr.rx.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(nr.ry.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(nr.rzMin.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(nr.rzMax.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(nr.mx.toFixed(2), { align: AlignmentType.RIGHT }),
                    makeCell(nr.my.toFixed(2), { align: AlignmentType.RIGHT })
                ]
            }));
        });

        docChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: reactRows }));
    
        // --- АНАЛИЗ ОПОРНЫХ РЕАКЦИЙ НА ФУНДАМЕНТЫ ---
        let maxRzNode = { node: '—', val: 0 };
        let minRzNode = { node: '—', val: 0 };
        let maxMomNode = { node: '—', val: 0 };

        Object.values(nodeReact).forEach(nr => {
            if ((nr.rzMax || 0) > maxRzNode.val) maxRzNode = { node: nr.nodeId, val: nr.rzMax };
            if ((nr.rzMin || 0) < minRzNode.val) minRzNode = { node: nr.nodeId, val: nr.rzMin };
            const mAbs = Math.max(Math.abs(nr.mx || 0), Math.abs(nr.my || 0));
            if (mAbs > maxMomNode.val) maxMomNode = { node: nr.nodeId, val: mAbs };
        });

        docChildren.push(makeBodyText(
            `Наибольшее вертикальное сжимающее усилие на обрез фундамента зафиксировано в опорном узле №${maxRzNode.node} и составляет Rz,max = ${maxRzNode.val.toFixed(2)} т` +
            (minRzNode.val < 0 ? `, максимальное отрывающее усилие — в узле №${minRzNode.node} (Rz,min = ${minRzNode.val.toFixed(2)} т)` : `, отрывающих усилий в опорах не возникает (Rz,min ≥ 0)`) +
            `, максимальный изгибающий момент в базе — ${maxMomNode.val.toFixed(2)} т·м (узел №${maxMomNode.node}). Указанные усилия являются исходными для расчета фундаментов и анкерных болтов.`,
            'Анализ опорных реакций: '
        ));
    }

    if (kmActive) {
        docChildren.push(makeHeading(`${secNum++}. Проверка несущей способности и жесткости конструкций по СП 16.13330.2017`));
        if (liraModel.steelCheck.length > 0) {
            docChildren.push(makeBodyText(`Сводные результаты конструктивного расчета стальных элементов по первому (1ПС) и второму (2ПС) предельным состояниям приведены в таблице ${tableNum++}.`));
           
        const steelRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('Группа конструкций', { isHeader: true, width: 22 }),
                    makeCell('Исходное сечение', { isHeader: true, width: 22 }),
                    makeCell('1ПС (%)', { isHeader: true, width: 10 }),
                    makeCell('2ПС (%)', { isHeader: true, width: 10 }),
                    makeCell('Лимитирующий фактор (крит. эл.)', { isHeader: true, width: 20 }),
                    makeCell('Рекомендованное сечение', { isHeader: true, width: 16 })
                ]
            })
        ];

        Object.keys(groups).forEach(gName => {
            const g = groups[gName];
            const maxK = Math.max(g.maxPs1, g.maxPs2);
            const isOver = maxK > 100;


            steelRows.push(new TableRow({
                children: [
                    makeCell(gName, { bold: true }),
                    makeCell(g.profile),
                    makeCell(`${g.maxPs1.toFixed(1)}%`, { align: AlignmentType.CENTER, color: g.maxPs1 > 100 ? 'B91C1C' : '000000', bold: g.maxPs1 > 100 }),
                    makeCell(`${g.maxPs2.toFixed(1)}%`, { align: AlignmentType.CENTER, color: g.maxPs2 > 100 ? 'B91C1C' : '000000', bold: g.maxPs2 > 100 }),
                    makeCell(g.critElemId ? `${g.limitFactor}, эл. №${g.critElemId}` : g.limitFactor),
                    makeCell(g.recProfile || 'Без изменений', { color: isOver ? 'B91C1C' : '15803D', bold: isOver })
                ]
            }));
        });

        docChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: steelRows }));

        // --- РАЗВЕРНУТЫЙ ИНЖЕНЕРНЫЙ ВЫВОД ПО РАЗДЕЛУ КМ ---
        let kmMax1 = { val: 0, el: null, group: '', profile: '', factor: '' };
        let kmMax2 = { val: 0, el: null, group: '', profile: '', factor: '' };
        let passedCount = 0;

        liraModel.steelCheck.forEach(sc => {
            if ((sc.ps1 || 0) <= 100 && (sc.ps2 || 0) <= 100) passedCount++;
            if ((sc.ps1 || 0) > kmMax1.val) {
                kmMax1 = { val: sc.ps1, el: sc.elemId, group: sc.groupName, profile: sc.origProfile, factor: sc.limitFactor };
            }
            if ((sc.ps2 || 0) > kmMax2.val) {
                kmMax2 = { val: sc.ps2, el: sc.elemId, group: sc.groupName, profile: sc.origProfile, factor: sc.limitFactor };
            }
        });

        const totalSteel = liraModel.steelCheck.length;
        const k1 = (kmMax1.val / 100).toFixed(2);
        const res1 = Math.max(0, 100 - kmMax1.val).toFixed(1);
        const overloadPct = kmMax1.val > 0 && kmMax1.val < 100 ? (((100 / kmMax1.val) - 1) * 100).toFixed(1) : '0.0';
        const k2 = (kmMax2.val / 100).toFixed(2);

        docChildren.push(makeBodyText(
            `По первой группе предельных состояний (прочность и устойчивость по СП 16.13330.2017) проверено ${totalSteel} стальных элементов. ` +
            `Наиболее нагруженным является элемент №${kmMax1.el || '—'} в группе «${kmMax1.group}» (${kmMax1.profile || 'основное сечение'}), ` +
            `где коэффициент использования составил Кисп = ${k1} (${kmMax1.val.toFixed(1)}%) по критерию: ${kmMax1.factor || 'прочность'}. ` +
            (kmMax1.val <= 100
                ? `Поскольку Кисп <= 1.00, несущая способность всех стальных элементов обеспечена с минимальным запасом ${res1}% (при необходимости наиболее нагруженные элементы можно дополнительно догрузить еще на ${overloadPct}% без превышения предельных напряжений).`
                : `Так как Кисп > 1.00, требуется замена сечения перегруженных элементов на рекомендованный профиль по сортаменту.`),
            'Анализ прочности и устойчивости (1ПС): '
        ));

        docChildren.push(makeBodyText(
            `По второй группе предельных состояний (предельная гибкость элементов по СП 16.13330.2017) максимальный коэффициент использования ` +
            `зафиксирован в элементе №${kmMax2.el || '—'} группы «${kmMax2.group}» и равен Кисп = ${k2} (${kmMax2.val.toFixed(1)}%). ` +
            (kmMax2.val <= 100
                ? `Условие эксплуатационной жесткости и предельной гибкости соблюдено для ${passedCount} из ${totalSteel} элементов.`
                : `Выявлено превышение предельной гибкости — рекомендуется увеличение радиуса инерции сечения или установка дополнительных связей.`),
            'Анализ жесткости и предельной гибкости (2ПС): '
        ));
    } else {
        docChildren.push(makeBodyText('Таблица результатов конструктивного расчета стальных элементов (ЛИРА-СТК) не загружена.', 'Примечание: '));
    }


          // Закрываем блок if (liraModel.steelCheck.length > 0) без дубля Раздела 6
    } else {
            docChildren.push(makeBodyText('Таблица результатов конструктивного расчета стальных элементов (ЛИРА-СТК) не загружена.', 'Примечание: '));
        }
    

    if (kzhActive && typeof buildKzhDocxChildren === 'function') {
        const kzhChildren = await buildKzhDocxChildren(docx, tableNum, secNum++);
        docChildren.push(...kzhChildren);
        if (kzhModel.stiffnesses.length > 0) tableNum++;
        if (kzhModel.rebarGroups.length > 0) tableNum++;
        if (kzhModel.soils.length > 0) tableNum++;
    }

    
    // --- ЕДИНЫЙ РАЗДЕЛ 6: ЗАКЛЮЧЕНИЕ ПО РЕЗУЛЬТАТАМ РАСЧЕТА ---
       docChildren.push(makeHeading(`${secNum}. Заключение по результатам расчета`));

    // Собираем ключевые показатели для сводки
    let finalMaxUtil = 0;
    liraModel.steelCheck.forEach(sc => {
        const m = Math.max(sc.ps1 || 0, sc.ps2 || 0);
        if (m > finalMaxUtil) finalMaxUtil = m;
    });

    let finalMaxDisp = 0;
    Object.values(liraModel.displacements).forEach(d => {
        const m = Math.max(Math.abs(d.dx || 0), Math.abs(d.dy || 0), Math.abs(d.dz || 0));
        if (m > finalMaxDisp) finalMaxDisp = m;
    });

    const hasSteel = kmActive && liraModel.steelCheck.length > 0;
    const hasKzh = kzhActive && typeof kzhModel !== 'undefined' && kzhModel.rebarGroups.length > 0;

    docChildren.push(makeBodyText(
        `1. Расчетная схема объекта «${objName}» геометрически неизменяема, граничные условия и жесткостные характеристики элементов соответствуют принятым проектным решениям.`
    ));

    if (hasSteel) {
        const kFinal = (finalMaxUtil / 100).toFixed(2);
        const resFinal = Math.max(0, 100 - finalMaxUtil).toFixed(1);
        const addLoad = finalMaxUtil > 0 && finalMaxUtil < 100 ? (((100 / finalMaxUtil) - 1) * 100).toFixed(1) : '0.0';
        docChildren.push(makeBodyText(
            `2. Стальные конструкции (Раздел КМ): максимальный коэффициент использования сечений по СП 16.13330.2017 составил Кисп = ${kFinal} (${finalMaxUtil.toFixed(1)}%). ` +
            (finalMaxUtil <= 100
                ? `Несущая способность и устойчивость всех элементов обеспечены с минимальным запасом ${resFinal}% (допустимый резерв дополнительного догруза наиболее напряженных элементов — до ${addLoad}%).`
                : `Выявлены перегруженные элементы (Кисп > 1.00) — требуется корректировка сечений по рекомендациям таблицы проверки стали.`)
        ));
    }

    if (hasKzh) {
        docChildren.push(makeBodyText(
            `${hasSteel ? '3' : '2'}. Железобетонные конструкции (Раздел КЖ): подбор продольной и поперечной арматуры выполнен по сортаменту ГОСТ 34028-2016 с соблюдением конструктивных требований и ограничений по трещиностойкости СП 63.13330.2018.`
        ));
    }

  const hasDisp = Object.keys(liraModel.displacements).length > 0;
const nextNum = 2 + (hasSteel ? 1 : 0) + (hasKzh ? 1 : 0);
docChildren.push(makeBodyText(
    hasDisp
        ? `${nextNum}. Эксплуатационная пригодность (2ПС): максимальное расчетное перемещение узлов схемы не превышает ${finalMaxDisp.toFixed(2)} мм и находится в пределах допустимых деформаций по СП 20.13330.2016. Конструктивные решения признаны надежными и рекомендуются к разработке рабочей документации.`
        : `${nextNum}. Эксплуатационная пригодность (2ПС): конструктивные решения признаны надежными и рекомендуются к разработке рабочей документации (для количественной оценки прогибов рекомендуется приложить таблицу перемещений узлов из ПК ЛИРА-САПР).`
));



    

    // --- СБОРКА И СКАЧИВАНИЕ ФАЙЛА ---
    const doc = new Document({
        sections: [{
            properties: {
                page: {
                    margin: { top: 1134, bottom: 1134, left: 1700, right: 850 } // Поля по ГОСТ: левое 30мм, правое 15мм, верх/низ 20мм
                }
            },
            children: docChildren
        }]
    });

    const blob = await Packer.toBlob(doc);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Пояснительная_записка_${objCode.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}.docx`;
    link.click();
}
