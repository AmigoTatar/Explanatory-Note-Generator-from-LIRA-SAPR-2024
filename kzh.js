// === СОСТОЯНИЕ МОДУЛЯ КЖ (ЖЕЛЕЗОБЕТОН И ОСНОВАНИЯ) ===
const kzhModel = {
    stiffnesses: [], // { id, type: 'beam'|'t_top'|'t_bot'|'ibeam'|'plate'|'spring', rawDesc, bMm, hMm, bFlangeMm, hFlangeMm, eMod, concreteGuess, groupName, imgDataUrl }
    soils: [],       // характеристики грунтов (если есть)
    rebarGroups: [], // { grId, title, elemType, shapeDesc, concrete, mainRebar, stirrupRebar, maxAu, maxAs, maxPct, maxAsw, crackShort, crackLong }
    materials: { concrete: '', mainRebar: '', stirrupRebar: '', crackLimitLong: 0.3, crackLimitShort: 0.4 }
};

function isKmEnabled() {
    const el = document.getElementById('chkSectionKM');
    return el ? el.checked : true;
}
function isKzhEnabled() {
    const el = document.getElementById('chkSectionKZH');
    return el ? el.checked : true;
}

function guessConcreteClassByE(eMod) {
    if (kzhModel.materials.concrete) return `Бетон ${kzhModel.materials.concrete}`;
    if (!eMod || eMod < 1500000) return 'Бетон / связь по проекту';
    if (eMod <= 2450000) return 'В15 (Eb ≈ 2.4·10⁶ т/м²)';
    if (eMod <= 2850000) return 'В20 (Eb ≈ 2.75·10⁶ т/м²)';
    if (eMod <= 3150000) return 'В25 (Eb ≈ 3.0·10⁶ т/м²)';
    if (eMod <= 3400000) return 'В30 (Eb ≈ 3.25·10⁶ т/м²)';
    return 'В35 и выше';
}

// Парсер жесткостей КЖ: Брус, Тавр_T (полка вверху), Тавр_L (полка внизу), ЖБ-Двутавр, Пластина
function parseKzhStiffnessRows(headers, rows) {
    const colId = findCol(headers, ['номер']);
    const colName = findCol(headers, ['имя']);
    const colComm = findCol(headers, ['комментарий']);
    const colE = findCol(headers, ['e,', 'e(e1)']);
    const colH = findCol(headers, ['h,']);

    rows.forEach(r => {
        const id = parseInt(r[colId]);
        let name = String(r[colName] || '').trim().replace(/^\d+\^?\.\s*/, '');
        if (isNaN(id) || !name) return;

               const colGost = findCol(headers, ['гост']);
        const gost = colGost !== -1 ? String(r[colGost] || '').trim() : '';
        const comm = colComm !== -1 ? String(r[colComm] || '').trim() : '';
        const eMod = colE !== -1 ? parseNum(r[colE]) : 0;

        // Отсекаем стальные профили (есть ГОСТ, стальной E >= 1.5e7 или маркировка Б/Ш/К/У/П)
        const isSteelProfile = Boolean(gost) || eMod >= 15000000 || /\d+\s*[бшкдупБШКДУП]\d*/.test(name);
        if (isSteelProfile) return;

        const isConcreteE = eMod > 500000 && eMod < 15000000;
        const isTavrOnly = /тавр/i.test(name) && !/двутавр/i.test(name);
        const low = name.toLowerCase();

        const m2 = name.match(/(\d+(?:[.,]\d+)?)\s*[xх*×]\s*(\d+(?:[.,]\d+)?)/i);
        const dim1Mm = m2 ? Math.round(parseFloat(m2[1].replace(',', '.')) * 10) : 300;
        const dim2Mm = m2 ? Math.round(parseFloat(m2[2].replace(',', '.')) * 10) : 600;

        // 3. Железобетонный двутавр (только если есть бетонный модуль E и размеры через X)
        if (low.includes('двутавр') && isConcreteE && m2) {
            upsertKzhStiff({
                id, type: 'ibeam',
                rawDesc: `${name} (ЖБ двутавр, b=${dim1Mm} мм, H=${dim2Mm} мм)`,
                bMm: dim1Mm, hMm: dim2Mm, bFlangeMm: dim2Mm, hFlangeMm: dim1Mm,
                eMod, concreteGuess: guessConcreteClassByE(eMod),
                groupName: comm || `ЖБ двутавр (тип №${id})`, imgDataUrl: null
            });
        }
        // 4. Тавр с полкой вверху (Тавр_T 30 X 120)
        else if (isTavrOnly && (low.includes('тавр_t') || low.includes('тавр_т') || low.includes('вверх'))) {
            const bFlange = dim2Mm;
            const hTotal = dim2Mm;
            upsertKzhStiff({
                id, type: 't_top',
                rawDesc: `${name} (полка вверху, b=${dim1Mm} мм, H=${hTotal} мм)`,
                bMm: dim1Mm, hMm: hTotal, bFlangeMm: bFlange, hFlangeMm: dim1Mm,
                eMod, concreteGuess: guessConcreteClassByE(eMod),
                groupName: comm || `Тавр с полкой вверху (тип №${id})`, imgDataUrl: null
            });
        }
        // 5. Тавр с полкой внизу (Тавр_L 30 X 120)
        else if (isTavrOnly) {
            const bFlange = dim2Mm;
            const hTotal = dim2Mm;
            upsertKzhStiff({
                id, type: 't_bot',
                rawDesc: `${name} (полка внизу, b=${dim1Mm} мм, H=${hTotal} мм)`,
                bMm: dim1Mm, hMm: hTotal, bFlangeMm: bFlange, hFlangeMm: dim1Mm,
                eMod, concreteGuess: guessConcreteClassByE(eMod),
                groupName: comm || `Тавр с полкой внизу (тип №${id})`, imgDataUrl: null
            });
        }


        // 6. Прямоугольный брус (Брус 50 X 50)
        else if (low.includes('брус')) {
            upsertKzhStiff({
                id, type: 'beam',
                rawDesc: `${name} (${dim1Mm}×${dim2Mm} мм)`,
                bMm: dim1Mm, hMm: dim2Mm, bFlangeMm: dim1Mm, hFlangeMm: 0,
                eMod, concreteGuess: guessConcreteClassByE(eMod),
                groupName: comm || `ЖБ прямоугольное сечение (тип №${id})`, imgDataUrl: null
            });
        }
        // 7. Пластина ЖБ
        else if (low.includes('пластина')) {
            const m = name.match(/[hн]\s*(\d+(?:[.,]\d+)?)/i) || name.match(/(\d+(?:[.,]\d+)?)/);
            const hCm = colH !== -1 && parseNum(r[colH]) > 0 ? parseNum(r[colH]) : (m ? parseFloat(m[1].replace(',', '.')) : 20);
            const hMm = Math.round(hCm * 10);
            upsertKzhStiff({
                id, type: 'plate',
                rawDesc: `${name} (толщина t = ${hMm} мм)`,
                bMm: 1000, hMm, bFlangeMm: 1000, hFlangeMm: 0,
                eMod, concreteGuess: guessConcreteClassByE(eMod),
                groupName: comm || `Плита / стена ЖБ (тип №${id})`, imgDataUrl: null
            });
        }

    });
}

function upsertKzhStiff(item) {
    const idx = kzhModel.stiffnesses.findIndex(x => x.id === item.id);
    if (idx >= 0) kzhModel.stiffnesses[idx] = item;
    else kzhModel.stiffnesses.push(item);
}
// === ОТРИСОВКА ЭСКИЗОВ ЖБ-СЕЧЕНИЙ НА CANVAS ===
function drawKzhSectionsToDataUrl() {
    kzhModel.stiffnesses.forEach(item => {
        if (item.type === 'spring') return;

        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 250;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const cx = 148, cy = 118;

        if (item.type === 't_top' || item.type === 't_bot') {
            drawConcreteTSection(ctx, cx, cy, item);
        } else if (item.type === 'ibeam') {
            drawConcreteIBeamSection(ctx, cx, cy, item);
        } else if (item.type === 'plate') {
            drawConcretePlateSection(ctx, cx, cy, item.hMm);
        } else {
            drawConcreteBeamSection(ctx, cx, cy, item.bMm, item.hMm);
        }

        item.imgDataUrl = canvas.toDataURL('image/png');
    });
}

function fillConcretePolygon(ctx, points) {
    ctx.save();
    ctx.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 320, 250);

    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.9;

    let seed = 23;
    const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

    for (let gx = 20; gx < 300; gx += 18) {
        for (let gy = 15; gy < 235; gy += 18) {
            const ox = gx + (rand() - 0.5) * 6;
            const oy = gy + (rand() - 0.5) * 6;
            ctx.beginPath();
            ctx.arc(ox, oy, 1, 0, Math.PI * 2);
            ctx.fill();
            if (rand() > 0.45) {
                ctx.beginPath();
                ctx.moveTo(ox + 6, oy + 1);
                ctx.lineTo(ox + 9, oy + 6);
                ctx.lineTo(ox + 3, oy + 6);
                ctx.closePath();
                ctx.stroke();
            }
        }
    }
    ctx.restore();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.stroke();
}

function drawRebarDots(ctx, pts) {
    ctx.fillStyle = '#1d4ed8';
    pts.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
    });
}

// Тавр_T (полка вверху) и Тавр_L (полка внизу)
function drawConcreteTSection(ctx, cx, cy, item) {
    const H = 148, Bf = 148, Bw = 42, Hf = 38;
    const x0 = cx - Bf / 2, y0 = cy - H / 2;
    const xw1 = cx - Bw / 2, xw2 = cx + Bw / 2;

    const pts = item.type === 't_top'
        ? [[x0, y0], [x0 + Bf, y0], [x0 + Bf, y0 + Hf], [xw2, y0 + Hf], [xw2, y0 + H], [xw1, y0 + H], [xw1, y0 + Hf], [x0, y0 + Hf]]
        : [[xw1, y0], [xw2, y0], [xw2, y0 + H - Hf], [x0 + Bf, y0 + H - Hf], [x0 + Bf, y0 + H], [x0, y0 + H], [x0, y0 + H - Hf], [xw1, y0 + H - Hf]];

    fillConcretePolygon(ctx, pts);

    const p = 8;
    const bars = item.type === 't_top'
        ? [[x0 + p, y0 + p], [x0 + Bf - p, y0 + p], [x0 + p, y0 + Hf - p], [x0 + Bf - p, y0 + Hf - p], [xw1 + p, y0 + H - p], [xw2 - p, y0 + H - p]]
        : [[xw1 + p, y0 + p], [xw2 - p, y0 + p], [x0 + p, y0 + H - Hf + p], [x0 + Bf - p, y0 + H - Hf + p], [x0 + p, y0 + H - p], [x0 + Bf - p, y0 + H - p]];
    drawRebarDots(ctx, bars);

    drawDimLine(ctx, x0, y0 + H + 18, x0 + Bf, y0 + H + 18, `${item.bFlangeMm}`, false);
    drawDimLine(ctx, x0 + Bf + 18, y0, x0 + Bf + 18, y0 + H, `${item.hMm}`, true);
}

// Железобетонный двутавр
function drawConcreteIBeamSection(ctx, cx, cy, item) {
    const H = 148, Bf = 136, Bw = 42, Hf = 34;
    const x0 = cx - Bf / 2, y0 = cy - H / 2;
    const xw1 = cx - Bw / 2, xw2 = cx + Bw / 2;

    const pts = [
        [x0, y0], [x0 + Bf, y0], [x0 + Bf, y0 + Hf], [xw2, y0 + Hf],
        [xw2, y0 + H - Hf], [x0 + Bf, y0 + H - Hf], [x0 + Bf, y0 + H],
        [x0, y0 + H], [x0, y0 + H - Hf], [xw1, y0 + H - Hf],
        [xw1, y0 + Hf], [x0, y0 + Hf]
    ];
    fillConcretePolygon(ctx, pts);

    const p = 8;
    drawRebarDots(ctx, [
        [x0 + p, y0 + p], [x0 + Bf - p, y0 + p],
        [x0 + p, y0 + H - p], [x0 + Bf - p, y0 + H - p]
    ]);

    drawDimLine(ctx, x0, y0 + H + 18, x0 + Bf, y0 + H + 18, `${item.bFlangeMm}`, false);
    drawDimLine(ctx, x0 + Bf + 18, y0, x0 + Bf + 18, y0 + H, `${item.hMm}`, true);
}

// Прямоугольный брус
function drawConcreteBeamSection(ctx, cx, cy, bMm, hMm) {
    const scale = Math.min(140 / Math.max(bMm, 100), 148 / Math.max(hMm, 100));
    const w = Math.max(55, bMm * scale);
    const h = Math.max(55, hMm * scale);
    const x = cx - w / 2, y = cy - h / 2;

    fillConcretePolygon(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

    const p = 10;
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + p, y + p, w - p * 2, h - p * 2);

    drawRebarDots(ctx, [
        [x + p + 2, y + p + 2], [x + w - p - 2, y + p + 2],
        [x + p + 2, y + h - p - 2], [x + w - p - 2, y + h - p - 2]
    ]);

    drawDimLine(ctx, x, y + h + 18, x + w, y + h + 18, `${bMm}`, false);
    drawDimLine(ctx, x + w + 18, y, x + w + 18, y + h, `${hMm}`, true);
}

// Пластина
function drawConcretePlateSection(ctx, cx, cy, hMm) {
    const w = 165, h = Math.min(130, Math.max(48, hMm * 0.3));
    const x = cx - w / 2, y = cy - h / 2;
    fillConcretePolygon(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    drawDimLine(ctx, x + w + 18, y, x + w + 18, y + h, `t=${hMm}`, true);
}
// === ЧАСТЬ 3.1: ПАРСЕР ГРУНТОВ И МАТЕРИАЛОВ ЖБ ===
function parseKzhSoilRows(headers, rows) {
    const colId = findCol(headers, ['номер игэ', 'игэ', 'номер']);
    const colName = findCol(headers, ['наименование']);
    const colE = findCol(headers, ['модуль деформации', 'e,']);
    const colNu = findCol(headers, ['пуассона']);
    const colRo1 = findCol(headers, ['удельный вес', 'ро_i']);
    const colC1 = findCol(headers, ['удельное сцепление', 'c_i']);
    const colFi1 = findCol(headers, ['угол внутреннего трения', 'фи_i']);
    if (colName === -1 || colE === -1) return;

    rows.forEach(r => {
        const id = colId !== -1 ? parseInt(r[colId]) : (kzhModel.soils.length + 1);
        const name = String(r[colName] || '').trim();
        if (!name || isNaN(id)) return;
        const soil = {
            id, name, eMod: parseNum(r[colE]),
            nu: colNu !== -1 ? parseNum(r[colNu]) : 0.3,
            ro1: colRo1 !== -1 ? parseNum(r[colRo1]) : 0,
            c1: colC1 !== -1 ? parseNum(r[colC1]) : 0,
            fi1: colFi1 !== -1 ? parseNum(r[colFi1]) : 0
        };
        const idx = kzhModel.soils.findIndex(x => x.id === id);
        if (idx >= 0) kzhModel.soils[idx] = soil;
        else kzhModel.soils.push(soil);
    });
}

function parseKzhMaterialsRows(headers, rows) {
    const colConc = findCol(headers, ['класс бетона']);
    const colMain = findCol(headers, ['класс продольной']);
    const colStir = findCol(headers, ['класс поперечной']);
    const colCrackL = findCol(headers, ['продолжительн']);
    const colCrackS = findCol(headers, ['непродолжительн']);

    rows.forEach(r => {
        if (colConc !== -1 && r[colConc]) kzhModel.materials.concrete = String(r[colConc]).trim();
        if (colMain !== -1 && r[colMain]) kzhModel.materials.mainRebar = String(r[colMain]).trim();
        if (colStir !== -1 && r[colStir]) kzhModel.materials.stirrupRebar = String(r[colStir]).trim();
        if (colCrackL !== -1 && parseNum(r[colCrackL]) > 0) kzhModel.materials.crackLimitLong = parseNum(r[colCrackL]);
        if (colCrackS !== -1 && parseNum(r[colCrackS]) > 0) kzhModel.materials.crackLimitShort = parseNum(r[colCrackS]);
    });
}
// === ЧАСТЬ 3.2: ПАРСЕР АРМАТУРЫ В СТЕРЖНЯХ И РЕНДЕР ПРЕВЬЮ ===
function parseKzhRebarBarRows(headers, rows) {
    const colGr = findCol(headers, ['гр', 'группа']);
    const colEl = findCol(headers, ['элемент']);
    const auCols = ['au1', 'au2', 'au3', 'au4', 'au'].map(k => findCol(headers, [k])).filter(i => i !== -1);
    const asCols = ['as1', 'as2', 'as3', 'as4'].map(k => findCol(headers, [k])).filter(i => i !== -1);
    const colPct = findCol(headers, ['%', 'процент']);
    const colAsw1 = findCol(headers, ['asw1']);
    const colAsw2 = findCol(headers, ['asw2']);
    const colCrS = findCol(headers, ['кратк', 'непродолж']);
    const colCrL = findCol(headers, ['длит', 'продолж']);
   



    const groupsMap = {};
    let currentHeaderMeta = {};

    rows.forEach(r => {
        const firstCell = String(r[colGr !== -1 ? colGr : 0] || '').trim();
        const elId = colEl !== -1 ? parseInt(r[colEl]) : NaN;

        // Строка-заголовок группы: "1 - УБ101 Балка/ Балка / Прямоугольник/... Бетон B25/ Арматура: продольная A-III/ поперечная A-I"
        if (firstCell && isNaN(elId) && firstCell.includes('-')) {
            const mGr = firstCell.match(/^(\d+)\s*-\s*([^\s/]+)\s+([^/]+)/);
            const grId = mGr ? mGr[1] : '1';
            const grCode = mGr ? mGr[2].trim() : `Гр.${grId}`;
            const rawElemType = mGr ? mGr[3].trim() : 'Стержень';
            const elemType = rawElemType.replace(/^K/i, 'К');
            const mConc = firstCell.match(/Бетон\s+([^\s/]+)/i);
            const mMain = firstCell.match(/продольная\s+(?:Ax:\s*)?([^\s/,]+)/i);
            const mStir = firstCell.match(/поперечная\s+([^\s/,]+)/i);

            currentHeaderMeta[grId] = {
                title: `${grCode} (${elemType})`,
                elemType,
                concrete: mConc ? mConc[1] : (kzhModel.materials.concrete || 'B25'),
                mainRebar: mMain ? mMain[1] : (kzhModel.materials.mainRebar || 'A500'),
                stirrupRebar: mStir ? mStir[1] : (kzhModel.materials.stirrupRebar || 'A240')
            };
            return;
        }


        if (isNaN(elId)) return;
        const grId = firstCell || '1';
        const meta = currentHeaderMeta[grId] || {
            title: `Группа №${grId}`,
            elemType: 'Стержень',
            concrete: kzhModel.materials.concrete || 'B25',
            mainRebar: kzhModel.materials.mainRebar || 'A500',
            stirrupRebar: kzhModel.materials.stirrupRebar || 'A240'
        };

        if (!groupsMap[grId]) {
            groupsMap[grId] = {
                grId,
                title: meta.title,
                elemType: meta.elemType,
                concrete: meta.concrete,
                mainRebar: meta.mainRebar,
                stirrupRebar: meta.stirrupRebar,
                maxAu: 0, maxAs: 0, maxPct: 0, maxAsw: 0, crackShort: 0, crackLong: 0, critElemId: elId
            };
        }

        const g = groupsMap[grId];
        const au = auCols.length ? Math.max(...auCols.map(c => parseNum(r[c]))) : 0;
        const asMax = asCols.length ? Math.max(...asCols.map(c => parseNum(r[c]))) : 0;
        const curTotalAs = Math.max(au * 4, asMax);
        const pct = colPct !== -1 ? parseNum(r[colPct]) : 0;
        const asw = Math.max(colAsw1 !== -1 ? parseNum(r[colAsw1]) : 0, colAsw2 !== -1 ? parseNum(r[colAsw2]) : 0);
        const crS = colCrS !== -1 ? parseNum(r[colCrS]) : 0;
        const crL = colCrL !== -1 ? parseNum(r[colCrL]) : 0;

        if (au > g.maxAu) g.maxAu = au;
        if (curTotalAs > g.maxAs) { g.maxAs = curTotalAs; g.critElemId = elId; }
        if (pct > g.maxPct) g.maxPct = pct;
        if (asw > g.maxAsw) g.maxAsw = asw;
        if (crS > g.crackShort) g.crackShort = crS;
        if (crL > g.crackLong) g.crackLong = crL;
    });

    const parsedList = Object.values(groupsMap);
    if (parsedList.length > 0) kzhModel.rebarGroups = parsedList;
}


function renderKzhPreviewCards() {
    const box = document.getElementById('kzhSectionsPreview');
    if (!box) return;

    const visibleItems = kzhModel.stiffnesses.filter(x => x.imgDataUrl);
    if (!isKzhEnabled() || visibleItems.length === 0) {
        box.innerHTML = '';
        box.style.display = 'none';
        return;
    }

    box.style.display = 'grid';
    box.innerHTML = visibleItems.map(item => `
        <div class="img-card" style="padding:10px; text-align:center;">
            <img src="${item.imgDataUrl}" alt="${item.rawDesc}" style="max-width:100%; height:auto; border-radius:6px;">
            <div style="font-weight:600; font-size:13px; margin-top:6px; color:#0f172a;">${item.groupName}</div>
            <div style="font-size:12px; color:#475569;">${item.rawDesc}</div>
        </div>
    `).join('');
}
// === ЧАСТЬ 3.3: СБОРКА РАЗДЕЛА КЖ ДЛЯ WORD (ЖЕСТКОСТИ И ЭСКИЗЫ СЕЧЕНИЙ) ===
async function buildKzhDocxChildren(docxLib, tableCounterStart = 10, secNum = 5) {
    if (!isKzhEnabled()) return [];

    const { Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, ImageRun } = docxLib;
    const out = [];
    let tblNum = tableCounterStart;

    const makeHeader = (text) => new Paragraph({
        spacing: { before: 260, after: 120 },
        children: [new TextRun({ text, bold: true, size: 28, font: 'Times New Roman' })]
    });

    const makeBody = (text, boldPrefix = '') => new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 100, line: 276 },
        indent: { firstLine: 708 },
        children: [
            ...(boldPrefix ? [new TextRun({ text: boldPrefix, bold: true, size: 24, font: 'Times New Roman' })] : []),
            new TextRun({ text, size: 24, font: 'Times New Roman' })
        ]
    });

    const makeCell = (text, bold = false, align = AlignmentType.CENTER) => new TableCell({
        children: [new Paragraph({
            alignment: align,
            spacing: { before: 40, after: 40 },
            children: [new TextRun({ text: String(text ?? '—'), bold, size: 20, font: 'Times New Roman' })]
        })]
    });

        out.push(makeHeader(`${secNum}. Расчет железобетонных конструкций и оснований (Раздел КЖ)`));

    const concStr = kzhModel.materials.concrete || (kzhModel.rebarGroups[0]?.concrete) || 'B25';
    const mainRebStr = kzhModel.materials.mainRebar || (kzhModel.rebarGroups[0]?.mainRebar) || 'A500';
    const stirRebStr = kzhModel.materials.stirrupRebar || (kzhModel.rebarGroups[0]?.stirrupRebar) || 'A240';

    out.push(makeBody(
        `Конструктивный расчёт и подбор арматуры железобетонных элементов выполнены в программном комплексе ЛИРА-САПР (модуль ЛИРА-АРМ) согласно требованиям СП 63.13330.2018 «Бетонные и железобетонные конструкции. Основные положения». Принятые материалы: тяжёлый бетон класса ${concStr}, продольная рабочая арматура класса ${mainRebStr}, поперечная арматура (хомуты) класса ${stirRebStr}.`
    ));

    if (kzhModel.stiffnesses.length > 0) {
        out.push(new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 120, after: 60 },
            children: [new TextRun({ text: `Таблица ${tblNum++} — Жесткостные характеристики железобетонных элементов`, italics: true, size: 22, font: 'Times New Roman' })]
        }));

        const stiffRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('№ типа', true), makeCell('Группа / наименование', true),
                    makeCell('Тип и размеры сечения', true), makeCell('Модуль E, т/м²', true),
                    makeCell('Класс бетона', true)
                ]
            }),
            ...kzhModel.stiffnesses.map(s => new TableRow({
                children: [
                    makeCell(s.id), makeCell(s.groupName, false, AlignmentType.LEFT),
                    makeCell(s.rawDesc, false, AlignmentType.LEFT),
                    makeCell(s.eMod ? Math.round(s.eMod).toLocaleString('ru-RU') : '—'),
                    makeCell(s.concreteGuess)
                ]
            }))
        ];
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: stiffRows }));

        const imgItems = kzhModel.stiffnesses.filter(s => s.imgDataUrl);
        for (const item of imgItems) {
            const base64 = item.imgDataUrl.split(',')[1];
            const bin = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
            out.push(new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 40 },
                children: [new ImageRun({ data: bin, transformation: { width: 260, height: 205 } })]
            }));
            out.push(new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 100 },
                children: [new TextRun({ text: `Рисунок КЖ-${item.id} — Поперечное сечение: ${item.rawDesc}`, italics: true, size: 20, font: 'Times New Roman' })]
            }));
        }
    }
    // === ЧАСТЬ 3.4: ТАБЛИЦА АРМИРОВАНИЯ, ГРУНТЫ И ВЫВОДЫ ПО СП 63 ===
    if (kzhModel.rebarGroups.length > 0) {
        out.push(new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 140, after: 60 },
            children: [new TextRun({ text: `Таблица ${tblNum++} — Результаты подбора арматуры и проверки трещиностойкости стержневых ЖБ-элементов`, italics: true, size: 22, font: 'Times New Roman' })]
        }));

        const rebRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('Группа', true),
                    makeCell('Тип / критич. эл.', true),
                    makeCell('Материалы', true),
                    makeCell('Угл. Au / max As, см²', true),
                    makeCell('Поперечн. Asw, см²/м', true),
                    makeCell('Процент μ, %', true),
                    makeCell('Трещины acrc (непр./прод.), мм', true)
                ]
            }),
            ...kzhModel.rebarGroups.map(g => new TableRow({
                children: [
                    makeCell(g.title, true, AlignmentType.LEFT),
                    makeCell(`${g.elemType} (эл. №${g.critElemId})`),
                    makeCell(`${g.concrete} / ${g.mainRebar}`),
                    makeCell(`${g.maxAu.toFixed(2)} / ${g.maxAs.toFixed(2)}`),
                    makeCell(g.maxAsw.toFixed(2)),
                    makeCell(`${g.maxPct.toFixed(2)}%`),
                    makeCell(`${g.crackShort.toFixed(3)} / ${g.crackLong.toFixed(3)}`)
                ]
            }))
        ];
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: rebRows }));

        const maxCrackL = Math.max(...kzhModel.rebarGroups.map(x => x.crackLong));
        const maxPctAll = Math.max(...kzhModel.rebarGroups.map(x => x.maxPct));
        const limL = kzhModel.materials.crackLimitLong || 0.3;
        const crackOk = maxCrackL <= limL + 0.005;

        out.push(makeBody(
            `По результатам расчёта в модуле ЛИРА-АРМ максимальный коэффициент (процент) продольного армирования составляет μ = ${maxPctAll.toFixed(2)}%, максимальная ширина продолжительного раскрытия трещин acrc = ${maxCrackL.toFixed(3)} мм при предельном значении ${limL.toFixed(2)} мм по СП 63.13330.2018 (${crackOk ? 'требования по второй группе предельных состояний выполняются' : 'требуется конструктивная проверка шага/диаметра стержней'}).`,
            'Заключение по армированию и трещиностойкости: '
        ));
    } else {
        out.push(makeBody(
            'Конструирование и армирование железобетонных конструкций выполнять по рабочим чертежам марки КЖ с обеспечением минимального процента армирования и толщины защитного слоя бетона согласно требованиям СП 63.13330.2018.',
            'Выводы по разделу КЖ: '
        ));
    }

    if (kzhModel.soils.length > 0) {
        out.push(new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 120, after: 60 },
            children: [new TextRun({ text: `Таблица ${tblNum++} — Физико-механические характеристики грунтов основания (СП 22.13330.2016)`, italics: true, size: 22, font: 'Times New Roman' })]
        }));
        const soilRows = [
            new TableRow({
                tableHeader: true,
                children: [
                    makeCell('ИГЭ', true), makeCell('Наименование грунта', true),
                    makeCell('E, т/м²', true), makeCell('ν', true), makeCell('γ, т/м³', true),
                    makeCell('c, т/м²', true), makeCell('φ, град', true)
                ]
            }),
            ...kzhModel.soils.map(g => new TableRow({
                children: [
                    makeCell(g.id), makeCell(g.name, false, AlignmentType.LEFT),
                    makeCell(g.eMod ? Math.round(g.eMod).toLocaleString('ru-RU') : '—'),
                    makeCell(g.nu || '—'), makeCell(g.ro1 || '—'), makeCell(g.c1 || '—'), makeCell(g.fi1 || '—')
                ]
            }))
        ];
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: soilRows }));
    }

    return out;
}
