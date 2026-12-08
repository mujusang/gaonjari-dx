/* 진단툴 앞문 자동검사 — 공통 도구
   · 서버 주소·공개 anon 키는 dx-app.js 에 적힌 값을 그대로 읽어 씁니다.
     공개 저장소에는 브라우저용 공개 키만 있습니다(서비스 키 없음).
   · 잠금 풀기 코드는 저장소에 두지 않고 GitHub Actions 시크릿(DX_EXT_CODE)에서 받습니다.
     없으면 서버 검사는 '건너뜀'으로 남고 정적 검사만 돕니다. */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CODE = process.env.DX_CODE || '';

export function readCfg() {
  const js = readFileSync(join(ROOT, 'dx-app.js'), 'utf8');
  const url = (js.match(/url:\s*window\.__DX_API\s*\|\|\s*'([^']+)'/) || [])[1]
    || (js.match(/'https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/dx'/) || [])[0] || '';
  const key = (js.match(/var DX_ANON\s*=\s*'([^']+)'/) || [])[1] || '';
  if (!url || !key) throw new Error('dx-app.js 에서 서버 주소·공개 키를 읽지 못했습니다');
  return { url: url.replace(/^'|'$/g, ''), key, js };
}

export async function dxPost(body, token = '') {
  const { url, key } = readCfg();
  const t0 = Date.now();
  const headers = { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key, Origin: 'https://dx.gaonnarae.com' };
  if (token) headers['x-dx-token'] = token;
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* 오류 페이지 */ }
  return { status: res.status, headers: res.headers, json, text, ms: Date.now() - t0 };
}

export async function unlock() {
  if (!CODE) return '';
  const r = await dxPost({ op: 'auth', pw: CODE });
  if (r.json && r.json.ok && r.json.token) return r.json.token;
  throw new Error('잠금 풀기 실패: ' + (r.json && r.json.error ? JSON.stringify(r.json.error) : r.status));
}

export function handlerAttrs(js) {
  return new Set([...js.matchAll(/data-[a-z0-9-]+/g)].map(m => m[0]));
}

export function interactiveAttrs(html) {
  const out = new Map();
  const re = /<(button|a|input|select|textarea|details|summary|label|form)\b([^>]*)>/gi;
  for (const m of html.matchAll(re)) {
    for (const a of m[2].matchAll(/data-([a-z0-9-]+)(?==)/g)) {
      const k = 'data-' + a[1];
      out.set(k, (out.get(k) || 0) + 1);
    }
  }
  return out;
}

export function log(ok, name, detail) {
  console.log(`${ok ? '✅' : '❌'} ${name}${detail === undefined ? '' : ' — ' + detail}`);
  if (!ok) process.exitCode = 1;
  return ok;
}
