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

## 다시 배포할 때

```bash
python3 work/dx-split/build/make_client.py web work/dx-split/pub/dx-app.js
python3 work/dx-split/build/build_page.py web work/dx-split/pub/index.html
cd work/dx-split/publish && git add -A && git commit -m "39차 투트랙·피드백" && git push
```
