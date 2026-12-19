# 가온자리 진단툴 — 공개 앞문

이 저장소는 진단툴의 **앞문(껍데기)** 만 담습니다. 판정·처방·합방·지식은
서울 Supabase Edge Function `dx` 가 만들어 내려줍니다.

- 주소: https://mujusang.github.io/gaonjari-dx/
- 파일: `index.html`(화면) · `dx-app.js`(조작 껍데기) · `sync-gas/`(구글 시트 동기화)
- 잠금: 두 갈래입니다.
  - **개인용(원장님)** — 원장님 비밀번호. 강의 근거·판본 이력·참조 목록까지 모두 보입니다.
  - **배포용(외부)** — 배포 코드. 고전 원서(상한론·금궤요략·동의보감 등)의 조문·출전·처방 구성과 결과만 보이고,
    개인 참조·이력·참조 목록은 서버가 내려보내지 않습니다. 🔀 단추와 ☯ 사주 탭도 나오지 않습니다.
- 피드백: 화면 위 `💬 피드백` · 바닥 `의견 보내기` → 구글 폼(가온자리 진단툴 피드백) → 30분마다 수신 확인.
- 저장: 환자 기록·상용방·사주 명단은 각 기기의 브라우저(localStorage)에만 남습니다. 서버는 저장하지 않습니다.

## 다시 배포할 때 (2026-12-18 기준)

판정·복진 화면은 **서울 서버가 그립니다.** 이 저장소의 `dx-app.js`는 조작 껍데기라,
복진 항목·판정 규칙을 바꾸면 서버만 다시 올리면 됩니다.

```bash
# ① 서버 — work/dx-split/orig/dxapp.txt 를 고친 뒤
cp work/dx-split/orig/dxapp.txt work/gaonjari-dx/_build/src/dx-app.js
python3 work/dx-split/build/make_core_gz.py work/supabase/functions/dx/core.mjs
python3 work/supabase/_build/deploy_function.py dx

# ② 이 저장소 — 화면·차수 표기를 고쳤을 때만
cd work/gaonjari-dx && git add -A && git commit -m "40차 복진 세분화" && git push
```

- 차수 표기는 `index.html`의 `<title>`과 `<span class="ver">`, 그리고 `dx-app.js?v=`(캐시 갱신)에 있습니다.
- 미니앱 2종(원장님용 `b3d704f1…` · 한의사용 `713d0396…`)은 `mini-apps/gaonjari-dx`와
  `work/dx-guest`를 거쳐 `mini-app update`로 올립니다(자세한 절차는 `work/dx-guest-build/README.md`).

## 📘 공부하기 — 『중경방연구 2』 255방 완결본 (51차 · 2026-12-19)

- header 의 **「📘 공부하기 (중경방연구 2 완결본)」** 단추 → `study.html`（`work/중경방연구2_완결본_20261219.html` 복사본 + 상단 「← 진단툴로」 링크).
- 미니앱 2종(원장님용 `b3d704f1…` · 연재원장 공유 `713d0396…`)에는 같은 완결본을 gzip+base64 로 페이지에 넣어 iframe 덮개로 엽니다(미니앱 폴더는 .html 을 받지 않음).
- 차수 v51 · `dx-app.js?v=113`.
