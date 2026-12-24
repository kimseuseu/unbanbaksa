// 재고 일정표(구글시트)에서 오늘 잔여 수량을 읽어 품목별, 종류별로 합쳐 돌려준다.
// 창고와 모델 코드는 내보내지 않는다. 시트 주소는 이 파일(서버)에만 있고 방문자에게는 보이지 않는다.
const BASE = 'https://docs.google.com/spreadsheets/d/18AhJdQ2QKE83FcfjF1Cp-yTIJ6AkxHXo48AnzW2HG28/export?format=csv&gid=';

// 종류 한 줄: [키, 이름, 규격, 단위, 합계에서 빼는 부속품인지]
const ROLL_KINDS = [
  ['hookS', '고리형 소형', '900 x 600 x 1500mm, 하중 300kg', '대', false],
  ['hookL', '고리형 대형', '1100 x 800 x 1700mm, 하중 500kg. 중고 일부는 아연도금, 폭 940~1200mm', '대', false],
  ['twoS', '양문형 소형', '900 x 600 x 1500mm', '대', false],
  ['twoL', '양문형 대형', '1100 x 800 x 1700mm', '대', false],
  ['fourS', '사문형 소형', '900 x 600 x 1500mm', '대', false],
  ['fourL', '사문형 대형', '1100 x 800 x 1700mm', '대', false],
  ['etc', '기타 롤테이너', '규격은 문의해 주세요', '대', false],
  ['shelfS', '롤테이너 선반 소형', '830 x 540mm', '개', true],
  ['shelfL', '롤테이너 선반 대형', '1030 x 740mm', '개', true]
];

const DOCK_KINDS = [
  ['one10', '일체형 10톤', '폭 2.2m, 길이 10.3~11.3m, 높이 1.2~1.65m', '대', false],
  ['grating', '일체형 10톤 (그레이팅 발판)', '폭 2.2m, 길이 10.3m, 높이 1.2~1.65m', '대', false],
  ['one20', '일체형 20톤', '폭 2.2m, 길이 10.3m, 높이 1.2~1.65m', '대', false],
  ['one8', '일체형 8톤', '폭 2.2m, 길이 10.3m, 높이 1.2~1.65m', '대', false],
  ['low', '저상형 10톤', '폭 2.0~2.2m, 길이 10.3m, 높이 0.75~1.5m', '대', false],
  ['split2', '2단 분리형 10톤', '폭 2.2m, 길이 10.3m, 높이 1.2~1.65m', '대', false],
  ['split3', '3단 분리형 10톤', '폭 2.2m, 길이 10.3~11.3m, 높이 1.0~1.65m', '대', false],
  ['platform', '플랫폼 도크 10톤', '폭 2.2m, 길이 3.4m, 높이 0.85~1.65m', '대', false],
  ['platform20', '플랫폼 도크 20톤', '폭 2.2m, 길이 3.4m, 높이 1.2~1.65m', '대', false],
  ['ramp', '도크램프 10톤', '폭 2.1m, 길이 10.3m, 높이 1.1~1.55m, 수평부가 짧은 형태', '대', false],
  ['general', '제너럴도크', '규격은 문의해 주세요', '대', false]
];

const MESH_KINDS = [
  ['m12w', '1200형 (바퀴 있음)', '1200 x 1000 x 890mm', '대', false],
  ['m12n', '1200형 (바퀴 없음)', '1200 x 1000 x 890mm', '대', false],
  ['m12a', '1200형 (바퀴 달 수 있음)', '1200 x 1000 x 890mm', '대', false],
  ['m12h', '1200형 높이 1000 (바퀴 없음)', '1200 x 1000 x 1000mm', '대', false],
  ['m10w', '1000형 (바퀴 있음)', '1000 x 800 x 840mm', '대', false],
  ['m10n', '1000형 (바퀴 없음)', '1000 x 800 x 840mm', '대', false]
];

// 모델 이름과 설명을 보고 사이트용 종류로 묶는다
function rollKind(name) {
  const big = /대형/.test(name);
  if (/사문/.test(name)) return big ? 'fourL' : 'fourS';
  if (/양문/.test(name)) return big ? 'twoL' : 'twoS';
  if (/고리/.test(name)) return big ? 'hookL' : 'hookS';
  if (/선반/.test(name)) return big ? 'shelfL' : 'shelfS';
  return 'etc';
}

function dockKind(name, info) {
  const s = name + ' ' + info;
  if (/제너럴/.test(name)) return 'general';
  if (/램프/.test(name)) return 'ramp';
  if (/플랫폼/.test(name)) return /20 *톤/.test(s) ? 'platform20' : 'platform';
  if (/3단|DK3/.test(name)) return 'split3';
  if (/2단|DK2-/.test(name)) return 'split2';
  if (/저상/.test(s)) return 'low';
  if (/20 *톤/.test(s)) return 'one20';
  if (/(^|[^0-9])8 *톤/.test(s)) return 'one8';
  if (/그레이팅|-G[0-9]/.test(s)) return 'grating';
  return 'one10';
}

function meshKind(name, info, type) {
  const wheel = /바퀴형/.test(type);
  if (!/1200/.test(name)) return wheel ? 'm10w' : 'm10n';
  const size = info.split('*');
  if (size.length > 2 && parseInt(size[2], 10) >= 1000) return 'm12h';
  if (wheel) return 'm12w';
  return /가능/.test(type) ? 'm12a' : 'm12n';
}

// 스태커는 모델이 자주 바뀌어, 이름의 네 자리 숫자(하중 두 자리, 높이 두 자리)로 종류를 만든다
function stackKind(name, info) {
  const kind = /반전동/.test(name) ? ['s', '반전동'] : /전동/.test(name) ? ['t', '전동'] : ['m', '수동'];
  const m = /([0-9]{2})([0-9]{2})/.exec(name);
  if (!m) return [kind[0] + '-zz', kind[1] + ' 스태커 (기타 규격)', '규격은 문의해 주세요', '대', false];
  const wide = /확장/.test(name + ' ' + info);
  const kg = Number(m[1]) * 100, mm = Number(m[2]) * 100;
  return [
    kind[0] + '-' + m[1] + m[2] + (wide ? 'x' : ''),
    kind[1] + ' ' + kg / 1000 + '톤' + (wide ? ' 확장형' : '') + ' (높이 ' + (mm / 1000).toFixed(1) + 'm)',
    '하중 ' + kg.toLocaleString('ko-KR') + 'kg, 포크 최고 높이 ' + mm.toLocaleString('ko-KR') + 'mm',
    '대', false
  ];
}

// 핸드자키는 수동 2.5톤과 전동 2톤만 사이트에 올린다. 그 밖의 규격은 세지 않는다
function jackKind(name) {
  const power = /전동/.test(name);
  const m = /([0-9.]+) *톤/.exec(name);
  if (!m || m[1] !== (power ? '2' : '2.5')) return null;
  return power ? ['b-e2', '전동 2톤', '하중 2톤', '대', false] : ['a-h2.5', '수동 2.5톤', '하중 2.5톤', '대', false];
}

// 파레트는 플라스틱과 아연도금 철파레트를 한 품목으로 묶는다.
// 플라스틱 파레트는 가로, 세로 치수로 종류를 만든다. 같은 탭의 메쉬파레트와 상자는 뺀다
function palletKind(name, info, type) {
  if (/메쉬/.test(name) || /상자/.test(type)) return null;
  const nums = (trim(info) || name).match(/[0-9]{3,4}/g) || [];
  if (nums.length < 2) return ['p-zz', '플라스틱 기타 규격', '규격은 문의해 주세요', '장', false];
  const once = /일회용/.test(type);
  return ['p-' + nums[0] + 'x' + nums[1] + (once ? 'o' : ''), '플라스틱 ' + nums[0] + ' x ' + nums[1] + (once ? ' (일회용)' : ''), nums.slice(0, 3).join(' x ') + 'mm', '장', false];
}

// 아연도금 철파레트는 유형 줄에 적힌 가로, 세로 치수로 종류를 만든다
function steelKind(name, info) {
  const nums = trim(info).match(/[0-9]{3,4}/g) || [];
  if (nums.length < 2) return ['s-zz', '아연도금 기타 규격', '규격은 문의해 주세요', '장', false];
  return ['s-' + nums[0] + 'x' + nums[1], '아연도금 ' + nums[0] + ' x ' + nums[1], '철파레트 ' + nums[0] + ' x ' + nums[1] + 'mm', '장', false];
}

// 품목별로 읽을 탭. nameRow, infoRow, typeRow, qtyRow 는 그 탭에서 쓰는 줄 이름.
// gradeRow 는 전시품, 중고가 적힌 줄. 안 적으면 출고지 바로 윗줄을 쓴다. kindOf 가 null 을 주면 그 칸은 세지 않는다.
// qtyRow 가 없는 탭은 출고, 입고, 잔여 이름표 없이 세 칸씩 묶여 있다.
// latest 가 켜진 탭은 날짜 줄이 오늘까지 이어지지 않았을 때, 적혀 있는 마지막 날의 잔여 수량을 쓴다.
const GROUPS = {
  roll: { kinds: ROLL_KINDS, hideEmpty: ['etc'], tabs: [
    { gid: '829921394', nameRow: '제품', infoRow: '사이즈', qtyRow: '수량', kindOf: rollKind, min: 10 }
  ] },
  dock: { kinds: DOCK_KINDS, hideEmpty: [], tabs: [
    { gid: '1370650461', nameRow: '제품명', infoRow: '정보', qtyRow: '수량', kindOf: dockKind, min: 10 }
  ] },
  mesh: { kinds: MESH_KINDS, hideEmpty: [], tabs: [
    { gid: '903451008', nameRow: '제품', infoRow: '정보', typeRow: '유형', qtyRow: '입/출고 수량', only: /메쉬/, kindOf: meshKind, min: 4 }
  ] },
  stack: { kinds: [], hideEmpty: [], tabs: [
    { gid: '35537362', nameRow: '제품', infoRow: '정보', kindOf: stackKind, min: 4 },
    { gid: '851648910', nameRow: '제품', infoRow: '정보', qtyRow: '수량', kindOf: stackKind, min: 4 }
  ] },
  jack: { kinds: [], hideEmpty: [], tabs: [
    { gid: '0', nameRow: '품목', infoRow: '정보', gradeRow: '상태', qtyRow: '수량', only: /핸드자키/, kindOf: jackKind, min: 6 }
  ] },
  pallet: { kinds: [], hideEmpty: [], unit: '장', tabs: [
    { gid: '903451008', nameRow: '제품', infoRow: '정보', typeRow: '유형', qtyRow: '입/출고 수량', only: /파레트/, kindOf: palletKind, min: 6 },
    { gid: '1804687723', nameRow: '제품', infoRow: '유형', gradeRow: '상태', qtyRow: '입/출고 수량', kindOf: steelKind, min: 4, latest: true }
  ] }
};

const NL = String.fromCharCode(10);
const CR = String.fromCharCode(13);

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === NL) { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== CR) cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function trim(v) { return (v || '').trim(); }

// 탭 하나를 읽어 종류별 합계와, 이름에서 만든 종류 목록을 돌려준다
async function load(tab, today) {
  const r = await fetch(BASE + tab.gid, { redirect: 'follow' });
  if (!r.ok) throw new Error('sheet ' + r.status);
  const rows = parseCsv(await r.text());
  const at = function (label) {
    return label ? rows.findIndex(function (x) { return trim(x[0]) === label; }) : -1;
  };
  const iName = at(tab.nameRow), iInfo = at(tab.infoRow), iType = at(tab.typeRow), iWh = at('출고지'), iQ = at(tab.qtyRow);
  const iGrade = tab.gradeRow ? at(tab.gradeRow) : iWh - 1;
  if (iName < 0 || iInfo < 0 || iWh < 1 || iGrade < 0 || (tab.typeRow && iType < 0) || (tab.qtyRow && iQ < 0)) throw new Error('layout');
  let iDay = at(today);
  if (iDay < 0 && tab.latest) {
    for (let i = rows.length - 1; i > iWh; i--) {
      const d = trim(rows[i][0]);
      if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d) && d <= today) { iDay = i; break; }
    }
  }
  if (iDay < 0) throw new Error('no row for ' + today);

  const names = rows[iName], infos = rows[iInfo], grades = rows[iGrade], places = rows[iWh], day = rows[iDay];
  const types = iType < 0 ? [] : rows[iType], labels = iQ < 0 ? [] : rows[iQ];
  const sum = {}, made = {};
  let name = '', info = '', type = '', grade = '', head = -9, cols = 0;
  for (let c = 1; c < day.length; c++) {
    if (trim(names[c])) { name = names[c]; info = ''; type = ''; }
    if (trim(infos[c])) info = infos[c];
    if (trim(types[c])) type = types[c];
    if (trim(grades[c])) grade = grades[c];
    if (trim(places[c])) head = c;
    // 잔여 칸 찾기. 이름표 줄이 있는 탭은 '잔여'로 시작하는 칸, 없는 탭은 묶음의 세 번째 칸
    const stock = iQ < 0 ? c === head + 2 && !trim(places[c - 1]) : trim(labels[c]).indexOf('잔여') === 0;
    if (!stock || (tab.only && !tab.only.test(name))) continue;
    cols++;
    const text = trim(day[c]).split(',').join('');
    if (!/^[0-9]+$/.test(text)) continue; // 빈칸, 음수, 글자, 오류 칸은 세지 않는다
    const n = Number(text);
    if (!(n > 0)) continue;
    const k = tab.kindOf(name, info, type);
    if (!k) continue;
    const key = typeof k === 'string' ? k : k[0];
    if (typeof k !== 'string') made[key] = k;
    if (!sum[key]) sum[key] = { show: 0, used: 0 };
    sum[key][/전시|신품/.test(grade) ? 'show' : 'used'] += n;
  }
  if (cols < tab.min) throw new Error('layout');
  return { sum: sum, made: made };
}

// 품목 하나. 탭이 여럿이면 합친다
async function group(g, today) {
  const parts = await Promise.all(g.tabs.map(function (t) { return load(t, today); }));
  const sum = {}, made = {};
  parts.forEach(function (p) {
    Object.keys(p.made).forEach(function (k) { made[k] = p.made[k]; });
    Object.keys(p.sum).forEach(function (k) {
      if (!sum[k]) sum[k] = { show: 0, used: 0 };
      sum[k].show += p.sum[k].show;
      sum[k].used += p.sum[k].used;
    });
  });
  const kinds = g.kinds.concat(Object.keys(made).sort().map(function (k) { return made[k]; }));
  let total = 0;
  const items = [];
  kinds.forEach(function (k) {
    const v = sum[k[0]] || { show: 0, used: 0 };
    if (v.show + v.used === 0 && g.hideEmpty.indexOf(k[0]) >= 0) return;
    if (!k[4]) total += v.show + v.used;
    items.push({ key: k[0], title: k[1], spec: k[2], unit: k[3], show: v.show, used: v.used });
  });
  return { total: total, unit: g.unit || '대', items: items };
}

module.exports = async function (req, res) {
  // 한국 시간 기준 오늘
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const keys = Object.keys(GROUPS);
  const failed = {};
  const done = await Promise.all(keys.map(function (k) {
    return group(GROUPS[k], today).catch(function (e) {
      failed[k] = String((e && e.message) || e);
      return null;
    });
  }));
  const groups = {};
  keys.forEach(function (k, i) { if (done[i]) groups[k] = done[i]; });

  if (!Object.keys(groups).length) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: failed });
    return;
  }
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  res.status(200).json({ date: today, groups: groups, failed: failed });
};
