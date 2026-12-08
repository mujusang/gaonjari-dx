/* 서울 서버(dx) 실호출 검사 — 문지기·CORS 는 늘, 처방 사전은 코드가 있을 때
   잠금 풀기 코드는 시크릿(DX_EXT_CODE)에서만 받습니다. 없으면 그 부분만 건너뜁니다. */

import { CODE, dxPost, log } from './lib.mjs';

let failed = 0;
const check = (ok, name, detail) => { if (!log(ok, name, detail)) failed++; };

/* 1) 문지기 — 코드 없이 부르면 잠금으로 되돌아와야 합니다(공개 앞문이 열려 있지 않은지) */
const locked = await dxPost({
  op: 'render', tab: 'quick', want: ['panel'],
  session: { S: { meta: { mode: 'quick' } } }
});
const lj = locked.json || {};
check(locked.status === 401 || (lj.ok === false && lj.error && lj.error.code === 'locked'),
  '코드 없이 부르면 잠금(401)', locked.status + ' · ' + (lj.error ? lj.error.code : ''));

/* 2) CORS — 앞문 주소에서 부를 수 있어야 합니다 */
const acao = locked.headers.get('access-control-allow-origin') || '';
check(acao.includes('dx.gaonnarae.com') || acao === '*', 'CORS 허용', acao || '(없음)');
const pre = await fetch(new URL((await import('./lib.mjs')).readCfg().url), {
  method: 'OPTIONS',
  headers: {
    Origin: 'https://dx.gaonnarae.com',
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'content-type,apikey,authorization,x-dx-token'
  }
});
const pacao = pre.headers.get('access-control-allow-origin') || '';
check(pre.status < 400 && (pacao.includes('dx.gaonnarae.com') || pacao === '*'), 'CORS 사전요청',
  pre.status + ' · ' + pacao);

if (!CODE) {
  console.log('\nℹ️  DX_EXT_CODE 시크릿이 없어 처방 사전 검사는 건너뜁니다');
  console.log('   (저장소 Settings → Secrets and variables → Actions 에 DX_EXT_CODE 를 넣으면 켜집니다)');
  if (failed) { console.error(`\n서버 검사 실패 ${failed}건`); process.exit(1); }
  console.log('\n서버 검사 통과(문지기·CORS)');
  process.exit(0);
}

/* 3) 처방 사전 — 잠금을 풀고 두 번 이어 검색 */
const auth = await dxPost({ op: 'auth', pw: CODE });
check(auth.status === 200 && auth.json && auth.json.ok && !!auth.json.token, '잠금 풀기(auth)',
  (auth.json && auth.json.role ? 'role=' + auth.json.role : '') + ' · ' + auth.ms + 'ms');
const token = (auth.json && auth.json.token) || '';

async function dict(q, fam = '전체') {
  const r = await dxPost({
    op: 'act', tab: 'dict', a: { t: 'dict', q, fam },
    session: { S: { meta: { mode: 'dict' } }, dict: { q, fam } }
  }, token);
  const j = r.json || {};
  const names = [...(j.list || '').matchAll(/<b>([^<]+)<\/b><span class="dc-han">/g)].map(m => m[1]);
  return { ok: !!j.ok, dictq: j.dictq, names, ms: r.ms };
}

const s1 = await dict('소시호');
check(s1.ok, "'소시호' 검색 응답", s1.names.length + '방 · ' + s1.ms + 'ms');
check(s1.dictq === '소시호', '서버가 보낸 검색어를 그대로 돌려줌(첫 검색)', String(s1.dictq));
check(s1.names.includes('소시호탕'), "'소시호' 결과에 小柴胡湯 포함", s1.names.slice(0, 6).join(', '));

const s2 = await dict('시호탕');
check(s2.ok, "이어서 '시호탕' 검색 응답", s2.names.length + '방 · ' + s2.ms + 'ms');
check(s2.dictq === '시호탕', '서버가 보낸 검색어를 그대로 돌려줌(두 번째 검색)', String(s2.dictq));
check(s2.names.includes('소시호탕'), "'시호탕' 결과에 小柴胡湯 포함", s2.names.slice(0, 6).join(', '));

/* 4) 참고 — 이름에 검색어가 없는 처방이 섞인 수(서버 코어의 매칭 규칙 몫이라 기록만) */
const off = s1.names.filter(n => !n.includes('소시호') && !n.includes('시호'));
console.log(`ℹ️  '소시호' 결과 ${s1.names.length}방 가운데 이름에 검색어가 없는 처방 ${off.length}방: ${off.slice(0, 8).join(', ') || '없음'}`);

check(Math.max(s1.ms, s2.ms) < 15000, '응답 15초 이내', s1.ms + ' / ' + s2.ms + 'ms');

if (failed) {
  console.error(`\n서버 검사 실패 ${failed}건`);
  process.exit(1);
}
console.log('\n서버 검사 통과');
