# Gym Roadmap

> 짐박스 장승배기점 보유 기구 기반 **"오늘의 운동 추천 + 로드맵"** PWA

선택한 운동 요일과 지난 기록을 바탕으로 **오늘 할 세션**을 자동으로 짜고, 주간 분할과
6개월 주기화(매크로사이클)까지 한 화면에서 보여줍니다. 백엔드 없이 동작하며, 설치하면
오프라인으로도 쓸 수 있습니다.

---

## ✨ 주요 기능

- **오늘의 세션 추천** — 분할일(부위 묶음) + 보유 기구 + 지난 탑세트 기록으로 운동을
  고르고(복합 → 고립 순), 세트 스킴(피라미드/역피라미드/스트레이트)에 맞춰 세트별
  중량·횟수를 자동 생성합니다.
- **주간 로드맵** — 운동 요일을 선택하면 주 3·4일 분할을 자동 배정하고, 오늘 할 세션과
  완료/놓침/예정 상태, 부위별 회복 현황을 보여줍니다.
- **6개월 로드맵(매크로사이클)** — 26주를 적응기 → 근비대기 → 근력기 → 피크기 → 디로드로
  주기화하고, 현재 단계의 목표 반복수·강도를 세션에 반영합니다.
- **세션 기록** — 세트별 중량·횟수·완료 체크를 저장하고, 마지막 완료 탑세트를 다음 추천의
  기준 중량으로 사용합니다.
- **오프라인 / 설치형(PWA)** — 서비스워커가 앱 셸·데이터·기구 이미지를 선캐시해 네트워크
  없이도 동작합니다. 기구 이미지는 같은 출처로 셀프 호스팅합니다.

## 🧱 기술 스택

- **Vite 5** + **React 18** + **TypeScript**(strict)
- **IndexedDB** — 운동 기록 로컬 저장 (서버 전송 없음)
- **PWA** — `manifest.webmanifest` + 서비스워커(`public/sw.js`)
- 런타임 의존성은 `react` / `react-dom` 뿐 (상태관리·라우터 라이브러리 없음)

## 🚀 빠른 시작

**요구사항:** Node 20 (`.node-version` 기준, CI와 동일 / 18·22도 동작)

```bash
npm install
npm run dev        # http://localhost:5173
```

## 📜 npm 스크립트

| 스크립트 | 설명 |
| --- | --- |
| `npm run dev` | Vite 개발 서버 |
| `npm run build` | 카탈로그 검증 → `tsc --noEmit` → `vite build` (네트워크 불필요) |
| `npm run preview` | 빌드 결과(`dist/`) 로컬 미리보기 |
| `npm run catalog` | 외부 API에서 기구 카탈로그 **재생성** + 이미지 다운로드 |
| `npm run images` | 카탈로그의 원격 이미지만 **재다운로드**(셀프 호스팅, 멱등) |

## 📁 프로젝트 구조

```
src/
  App.tsx              # 메인 UI (로드맵 · 세션 편집 · 저장)
  engine/
    roadmap.ts         # 주간 분할 + 6개월 매크로사이클 엔진
    session.ts         # 분할일 + 기구 + 기록 → 세션 생성
    progression.ts     # 세트 스킴별 중량·횟수 생성
  data/
    catalog.ts         # equipment.json / exercises.json 로드
    db.ts              # IndexedDB(기록 저장·조회·마이그레이션)
  types.ts             # 공용 타입
scripts/
  build-catalog.mjs    # 외부 API → equipment.json / exercises.json 생성
  catalog-images.mjs   # 기구 이미지 셀프 호스팅(공용 유틸)
  fetch-images.mjs     # 원격 이미지만 재다운로드
  validate-catalog.mjs # 배포 전 오프라인 무결성 검증(빌드 시 자동 실행)
public/
  manifest.webmanifest, sw.js, icon.svg
  _headers             # Cloudflare Pages 응답 헤더(PWA 캐시)
  data/
    equipment.json, exercises.json
    equipment-images/  # 셀프 호스팅된 기구 사진
```

## 🗂 데이터 파이프라인

기구·운동 카탈로그는 짐박스 장승배기점(gym 90) 공개 API에서 생성합니다.

1. `npm run catalog` → 머신 데이터를 받아 `public/data/equipment.json`(보유 장비)와
   `public/data/exercises.json`(근육군·세트 스킴이 매핑된 운동)을 만들고, 원격 이미지를
   `public/data/equipment-images/`로 내려받아 **같은 출처로 셀프 호스팅**합니다.
2. 다운로드 실패 등으로 원격 URL이 남으면 `npm run images`로 재시도합니다.
3. 빌드 시 `validate-catalog`가 **모든 이미지가 로컬 경로이고 실제 파일이 존재하는지**
   검사해, 오프라인에서 깨질 이미지가 섞인 채 배포되는 것을 막습니다.

> 카탈로그 생성(`catalog`/`images`)만 외부 네트워크가 필요하고, 일반 빌드(`build`)는
> 로컬 파일만으로 동작합니다.

## 💾 데이터 저장 · 프라이버시

- 운동 기록은 각 기기의 **브라우저(IndexedDB)에만** 저장됩니다. 서버로 전송되지 않으며,
  기기 간 자동 동기화·백업은 없습니다.
- 서버 측 백엔드·DB가 없는 **순수 정적 앱**입니다.

## 🌐 배포

`npm run build`로 `dist/`를 만들어 정적 호스팅에 올리면 됩니다. 비공개 레포를 유지한 채
배포하고 로그인 게이트로 비공개 운영하는 방법은 **[DEPLOY.md](DEPLOY.md)** 참고
(Cloudflare Pages + Access). GitHub Pages로 올릴 경우 `BASE=/<레포명>/ npm run build`로
빌드합니다.

## 🤝 기여 워크플로

**Issue → Branch → 작업 → PR** 순서로 진행합니다. 이슈/PR은 `.github/`의 템플릿을
사용하며, PR에는 관련 이슈·변경 사항·확인한 내용을 적어주세요.
