/**
 * 가온자리 진단툴 — ☁️ 내 구글 동기화 (원장님 개인 비공개 시트 전용)
 * ════════════════════════════════════════════════════════════════════════
 * 진단툴(https://mujusang.github.io/gaonjari-dx/)의 「☁️ 내 구글 동기화」가
 * 이 웹앱과 이야기합니다. PC·아이폰·한의원 어디서 열어도 환자 기록과
 * ⭐ 내 상용방이 같아지도록, 브라우저에서 이미 AES-GCM으로 잠근 암호문만
 * 주고받습니다. 이 스크립트는 암호문을 시트에 그대로 넣고 꺼내기만 하며,
 * 열쇠도 비밀번호도 평문 환자정보도 보지 못합니다.
 *
 *  · doGet  : action=ping(연결 확인) · action=get(최신 암호문 꺼내기)
 *  · doPost : action=put(환자·상용방·사주명단 암호문 올리기)
 *
 * 시트 탭 (없으면 처음 부를 때 만듭니다)
 *   patients_sync : rev · updated_at · device_label · part_index · part_count · encrypted_payload
 *   presets_sync  : 같은 구조 (⭐ 내 상용방도 AES-GCM 암호문으로만 저장)
 *   saju_sync     : 같은 구조 (☯ 사주명리 탭의 사주 명단 — 환자·상용방과 섞이지 않는 별도 탭)
 *   meta          : key · value
 *   · encrypted_payload 칸에는 base64 문자열만 들어갑니다(셀 5만 자 한도를 넘지 않게 45,000자씩 나눠 여러 줄).
 *
 * 인증 — 「동기화 암호」의 해시(auth_hash)를 받아 확인합니다.
 *   auth_hash = SHA-256("gaonjari-dx-sync-auth-v1|" + 동기화 암호)  (소문자 16진수 64자)
 *   · 처음 부른 기기의 해시를 스크립트 속성 SYNC_AUTH_HASH 에 적어 두고, 그 뒤에는
 *     같은 값만 통과시킵니다. 그래서 /exec 주소를 아는 제3자가 불러도 읽기·쓰기가 거절됩니다.
 *   · 동기화 암호를 바꾸셨다면 [프로젝트 설정] → [스크립트 속성]에서 SYNC_AUTH_HASH 를
 *     지우고 새 기기에서 한 번 연결하시면 새 암호로 다시 묶입니다.
 *
 * 준비
 *   · 시트에 붙인(bound) 스크립트로 만들면 그대로 됩니다.
 *   · 따로 만든 스크립트라면 [프로젝트 설정] → [스크립트 속성]에
 *     SYNC_SHEET_ID = 시트 주소의 /d/.../ 부분 을 넣어 주십시오.
 *
 * 배포 — [배포] → [새 배포] → 유형 '웹 앱'
 *   · 다음 사용자로 실행: 나(me)
 *   · 액세스 권한: 모든 사용자(Anyone)
 *   → 나온 웹 앱 URL(.../exec)을 진단툴 「☁️ 내 구글 동기화」에 붙여 넣습니다.
 * ════════════════════════════════════════════════════════════════════════
 */

var PROP_SHEET = 'SYNC_SHEET_ID';
var PROP_AUTH = 'SYNC_AUTH_HASH';
var SCHEMA = 'sync-2';
var CHUNK = 45000;            /* 셀 한도 50,000자 아래로 */
var MAX_PARTS = 400;
var T_PAT = 'patients_sync';
var T_PRE = 'presets_sync';
var T_SAJU = 'saju_sync';
var T_META = 'meta';
var HEAD = ['rev', 'updated_at', 'device_label', 'part_index', 'part_count', 'encrypted_payload'];

/* ════════════════ 웹앱 입구 ════════════════ */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var bad = authCheck_(p.auth_hash);
    if (bad) return json_({ ok: false, code: 'auth', error: bad });
    var action = String(p.action || 'ping');
    if (action === 'ping') return json_(ping_());
    if (action === 'get') return json_(get_());
    return json_({ ok: false, code: 'action', error: '알 수 없는 action: ' + action });
  } catch (err) {
    return json_({ ok: false, code: 'error', error: String((err && err.message) || err) });
  }
}

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch (x) { body = {}; }
    }
    if (!body.action && e && e.parameter) body = e.parameter;

    var bad = authCheck_(body.auth_hash);
    if (bad) return json_({ ok: false, code: 'auth', error: bad });

    var action = String(body.action || '');
    if (action === 'put') return json_(put_(body));
    if (action === 'ping') return json_(ping_());
    return json_({ ok: false, code: 'action', error: '알 수 없는 action: ' + action });
  } catch (err) {
    return json_({ ok: false, code: 'error', error: String((err && err.message) || err) });
  }
}

/* ════════════════ 인증 ════════════════ */

function authCheck_(hash) {
  var h = String(hash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return '인증 값이 없습니다 — 진단툴에서 「동기화 암호」를 넣고 다시 시도해 주십시오';
  var props = PropertiesService.getScriptProperties();
  var cur = String(props.getProperty(PROP_AUTH) || '');
  if (!cur) {
    /* 첫 연결 — 이 기기의 해시로 묶습니다 */
    props.setProperty(PROP_AUTH, h);
    props.setProperty('SYNC_BOUND_AT', nowText_());
    return '';
  }
  if (cur !== h) return '동기화 암호가 맞지 않습니다 — 처음 연결한 기기와 같은 암호를 넣어 주십시오';
  return '';
}

/* ════════════════ 동작 ════════════════ */

function ping_() {
  return {
    ok: true, pong: true, schema: SCHEMA, at: nowText_(),
    patients: summary_(T_PAT), presets: summary_(T_PRE), saju: summary_(T_SAJU)
  };
}

function get_() {
  return {
    ok: true, schema: SCHEMA, at: nowText_(),
    patients: readLatest_(T_PAT), presets: readLatest_(T_PRE), saju: readLatest_(T_SAJU)
  };
}

function put_(body) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, code: 'busy', error: '다른 기기가 올리는 중입니다 — 잠시 뒤 다시 시도해 주십시오' };
  }
  try {
    var at = nowText_();
    var device = String(body.device || '').slice(0, 40);
    var out = { ok: true, at: at, patients: null, presets: null, saju: null };
    if (body.patients && body.patients.payload) out.patients = writeLatest_(T_PAT, body.patients.payload, device, at);
    if (body.presets && body.presets.payload) out.presets = writeLatest_(T_PRE, body.presets.payload, device, at);
    if (body.saju && body.saju.payload) out.saju = writeLatest_(T_SAJU, body.saju.payload, device, at);
    if (!out.patients && !out.presets && !out.saju) {
      return { ok: false, code: 'empty', error: '올릴 내용이 없습니다' };
    }
    metaSet_('last_put_at', at);
    metaSet_('last_put_device', device);
    return out;
  } finally {
    lock.releaseLock();
  }
}

/* ════════════════ 시트 ════════════════ */

function ss_() {
  var id = String(PropertiesService.getScriptProperties().getProperty(PROP_SHEET) || '');
  if (id) return SpreadsheetApp.openById(id);
  var a = SpreadsheetApp.getActiveSpreadsheet();
  if (a) return a;
  throw new Error('시트를 찾지 못했습니다 — 스크립트 속성 SYNC_SHEET_ID 를 넣어 주십시오');
}

function sheet_(name) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0 || String(sh.getRange(1, 1).getValue() || '') !== HEAD[0]) {
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setNumberFormat('@');
    sh.setFrozenRows(1);
  }
  return sh;
}

function metaSheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(T_META);
  if (!sh) {
    sh = ss.insertSheet(T_META);
    sh.getRange(1, 1, 1, 2).setValues([['key', 'value']]).setNumberFormat('@');
    sh.setFrozenRows(1);
  }
  return sh;
}

function metaSet_(key, value) {
  try {
    var sh = metaSheet_();
    var last = sh.getLastRow();
    var row = 0;
    if (last >= 2) {
      var vals = sh.getRange(2, 1, last - 1, 1).getValues();
      for (var i = 0; i < vals.length; i++) {
        if (String(vals[i][0]) === String(key)) { row = i + 2; break; }
      }
    }
    if (row) sh.getRange(row, 2).setValue(String(value));
    else sh.appendRow([String(key), String(value)]);
  } catch (e) { /* meta 는 없어도 동작에 지장이 없습니다 */ }
}

function readLatest_(name) {
  var sh = sheet_(name);
  var last = sh.getLastRow();
  if (last < 2) return null;
  var vals = sh.getRange(2, 1, last - 1, HEAD.length).getValues();
  var best = null;
  vals.forEach(function (r) {
    var rev = String(r[0] || '');
    if (!rev) return;
    if (!best || rev > best.rev) best = { rev: rev };
  });
  if (!best) return null;
  var parts = [];
  var updated = '', device = '';
  vals.forEach(function (r) {
    if (String(r[0] || '') !== best.rev) return;
    parts.push({ i: Number(r[3] || 0), t: String(r[5] || '') });
    if (!updated) updated = String(r[1] || '');
    if (!device) device = String(r[2] || '');
  });
  parts.sort(function (a, b) { return a.i - b.i; });
  var payload = parts.map(function (x) { return x.t; }).join('');
  return {
    rev: best.rev, updated_at: updated, device: device,
    parts: parts.length, chars: payload.length, payload: payload
  };
}

function summary_(name) {
  try {
    var r = readLatest_(name);
    if (!r) return null;
    return { rev: r.rev, updated_at: r.updated_at, device: r.device, parts: r.parts, chars: r.chars };
  } catch (e) { return null; }
}

function writeLatest_(name, b64, device, atText) {
  var sh = sheet_(name);
  var payload = String(b64 || '');
  if (!payload) throw new Error('빈 내용은 올릴 수 없습니다');
  var n = Math.max(1, Math.ceil(payload.length / CHUNK));
  if (n > MAX_PARTS) throw new Error('내용이 너무 큽니다 (' + payload.length + '자)');

  var rev = 'r' + pad_(Date.now(), 13) + '-' + Math.random().toString(36).slice(2, 6);
  var rows = [];
  for (var i = 0; i < n; i++) {
    rows.push([rev, atText || nowText_(), device, i + 1, n, payload.substr(i * CHUNK, CHUNK)]);
  }

  /* 먼저 새 내용을 아래에 붙이고, 그다음 옛 줄을 지웁니다 — 중간에 멈춰도 새 내용이 남습니다 */
  var last = sh.getLastRow();
  var old = [];
  if (last >= 2) {
    var col = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var k = 0; k < col.length; k++) if (String(col[k][0] || '')) old.push(k + 2);
  }
  var start = Math.max(last + 1, 2);
  sh.getRange(start, 1, n, HEAD.length).setValues(rows).setNumberFormat('@');
  for (var j = old.length - 1; j >= 0; j--) {
    try { sh.deleteRows(old[j], 1); } catch (e) { /* 지우지 못해도 새 내용이 최신입니다 */ }
  }
  return { rev: rev, updated_at: atText || nowText_(), device: device, parts: n, chars: payload.length };
}

/* ════════════════ 작은 도우미 ════════════════ */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function nowText_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
}

function pad_(n, w) {
  var s = String(n);
  while (s.length < w) s = '0' + s;
  return s;
}

/* 시트에서 직접 실행해 탭과 머리글을 만들어 두는 용도 (선택) */
function 준비_시트만들기() {
  sheet_(T_PAT); sheet_(T_PRE); sheet_(T_SAJU); metaSheet_();
  return 'patients_sync · presets_sync · saju_sync · meta 준비 완료';
}
