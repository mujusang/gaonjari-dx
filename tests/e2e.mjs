/* 브라우저 검사 — 실제 Chromium, 실제 서울 서버(dx)
   390×844 휴대폰 화면에서
     ① 콘솔 오류 0건
     ② 잠금을 풀고 처방 사전 탭이 그려진다
     ③ '소시호' 검색 → 머리 글자가 실제 건수로 바뀐다
     ④ 이어서 '시호탕' 검색 → 입력창이 지워지지 않는다
   잠금 풀기 코드는 시크릿(DX_EXT_CODE)에서만 받습니다. 없으면 건너뜁니다. */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { ROOT, CODE, log } from './lib.mjs';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp'
};

function serve() {
  const server = createServer(async (req, res) => {
    try {
      const url = decodeURIComponent((req.url || '/').split('?')[0]);
      const p = join(ROOT, url === '/' ? 'index.html' : url);
      if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      const st = await stat(p).catch(() => null);
      if (!st || st.isDirectory()) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' });
      res.end(await readFile(p));
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const pw = await import('playwright').catch(() => import('playwright-core'));
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const logs = [];
let failed = 0;
const check = (ok, name, detail) => { if (!log(ok, name, detail)) failed++; };

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') logs.push('console: ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => logs.push('pageerror: ' + String(e).slice(0, 300)));
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });

  /* 코드가 없으면 잠금 화면이 뜨는 것까지만 확인합니다 */
  if (!CODE) {
    await page.waitForSelector('#lockPw', { timeout: 30000 });
    check(await page.isVisible('#lockPw'), '잠금 화면 표시');
    check(logs.length === 0, '콘솔 오류 0건', logs.slice(0, 4).join(' | ') || '0건');
    console.log('ℹ️  DX_EXT_CODE 시크릿이 없어 잠금 뒤 화면 검사는 건너뜁니다');
    await browser.close();
    server.close();
    if (failed) { console.error(`\n브라우저 검사 실패 ${failed}건`); process.exit(1); }
    console.log('\n브라우저 검사 통과(잠금 화면)');
    process.exit(0);
  }

  /* ② 잠금 풀기 */
  await page.waitForSelector('#lockPw', { timeout: 30000 });
  await page.fill('#lockPw', CODE);
  await page.click('#lockOpen');
  await page.waitForSelector('#lockPw', { state: 'hidden', timeout: 40000 });
  await page.waitForTimeout(2500);
  check(true, '잠금 풀기');

  /* 처방 사전 탭 — 탭 줄이 화면 밖에 있어(하단 고정 바) 누름을 스크립트로 보냅니다 */
  await page.evaluate(() => document.getElementById('tab-dict').click());
  await page.waitForSelector('#dict-q', { timeout: 30000 });
  await page.waitForTimeout(1200);

  const snap = () => page.evaluate(() => {
    const q = document.getElementById('dict-q');
    const lg = document.querySelector('#panel-dict .card .legend');
    const box = document.getElementById('dict-list');
    return {
      q: q ? q.value : null,
      legend: lg ? lg.textContent.trim() : null,
      cards: box ? box.querySelectorAll('article.dict-card').length : -1
    };
  });

  const before = await snap();
  check(before.cards > 0, '첫 화면 목록 그려짐', before.cards + '방');

  /* ③ 첫 검색 — 머리 글자가 실제 건수 */
  await page.fill('#dict-q', '소시호');
  await page.waitForTimeout(3000);
  const s1 = await snap();
  check(s1.q === '소시호', "첫 검색어('소시호') 유지", String(s1.q));
  check(/^\d+방 찾음$|^\d+방 넘게 찾음|찾는 처방이 없습니다/.test(s1.legend || ''),
    '머리 글자가 실제 건수로 바뀜', String(s1.legend));
  const num = (s1.legend || '').match(/^(\d+)방/);
  if (num) check(Number(num[1]) === s1.cards || (Number(num[1]) >= 80 && s1.cards === 80),
    '건수 = 목록 카드 수', `${num[1]} vs ${s1.cards}`);

  /* ④ 두 번째 검색 — 입력창이 지워지지 않아야 */
  await page.fill('#dict-q', '시호탕');
  await page.waitForTimeout(3000);
  const s2 = await snap();
  check(s2.q === '시호탕', "두 번째 검색어('시호탕') 유지", String(s2.q));

  /* 한 글자씩 느리게 — 중간 응답이 덮어쓰지 않는지 */
  await page.fill('#dict-q', '');
  await page.waitForTimeout(700);
  await page.evaluate(() => document.getElementById('dict-q').focus());
  await page.keyboard.type('소시호탕', { delay: 350 });
  await page.waitForTimeout(2500);
  const s3 = await snap();
  check(s3.q === '소시호탕', "한 글자씩 쳐도 유지('소시호탕')", String(s3.q));

  /* ① 콘솔 오류 */
  check(logs.length === 0, '콘솔 오류 0건', logs.slice(0, 4).join(' | ') || '0건');
} finally {
  await browser.close();
  server.close();
}

if (failed) {
  console.error(`\n브라우저 검사 실패 ${failed}건`);
  process.exit(1);
}
console.log('\n브라우저 검사 통과');
