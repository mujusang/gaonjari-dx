/* data-* 단추 ↔ 손짓 1:1 대조
   ① 이 저장소 화면(index.html)
   ② 서울 서버(dx)가 그려 주는 화면(quick·doctor·dict·patient·case)
   에 붙은 data-* 가운데 '누를 수 있는 것'에 붙은 이름이 모두 dx-app.js 의 손짓과
   이어져 있는지 봅니다. 서버가 새 단추를 그렸는데 껍데기가 모르면 여기서 붉어집니다.
   (잠금 풀기 코드가 없으면 ②는 건너뜁니다 — 공개 저장소에 코드를 두지 않습니다.) */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, CODE, readCfg, dxPost, unlock, handlerAttrs, interactiveAttrs, log } from './lib.mjs';
import { readFileSync as rf } from 'node:fs';

const { js } = readCfg();
const handlers = handlerAttrs(js);
const page = readFileSync(join(ROOT, 'index.html'), 'utf8');

let failed = 0;
const check = (ok, name, detail) => { if (!log(ok, name, detail)) failed++; };

function compare(label, html) {
  const attrs = interactiveAttrs(html);
  const missing = [...attrs.keys()].filter(k => !handlers.has(k));
  check(missing.length === 0, `${label} — 누를 수 있는 data-* 손짓 있음`,
    missing.length ? '손짓 없음: ' + missing.join(', ') : attrs.size + '종 모두 연결');
}

compare('index.html', page);

if (!CODE) {
  console.log('ℹ️  DX_EXT_CODE 시크릿이 없어 서버 화면 대조는 건너뜁니다');
} else {
  const token = await unlock();
  for (const tab of ['quick', 'doctor', 'dict', 'patient', 'case']) {
    const r = await dxPost({
      op: 'render', tab, want: ['panel', 'results'],
      session: { S: { meta: { mode: tab } }, dict: { q: '', fam: '전체' } }
    }, token);
    const j = r.json || {};
    if (!j.ok) { check(false, `서버 ${tab} 화면`, JSON.stringify(j.error || r.status)); continue; }
    const html = ((j.panel || {}).html || '') + (j.results || '');
    compare(`서버 ${tab}`, html);
  }
}

if (failed) {
  console.error(`\n손짓 대조 실패 ${failed}건`);
  process.exit(1);
}
console.log('\n손짓 대조 통과');
