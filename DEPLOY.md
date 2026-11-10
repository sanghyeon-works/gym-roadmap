# 배포 가이드 — Cloudflare Pages (비공개 레포 유지)

이 앱은 백엔드·서버 DB가 없는 **순수 정적 PWA**입니다. 운동 기록은 각 기기의
브라우저(IndexedDB)에만 저장되고, 배포물은 정적 파일(HTML·JS·이미지·JSON)뿐입니다.
그래서 "서버"를 따로 돌릴 필요 없이 **정적 호스팅 한 번**이면 됩니다.

GitHub 레포를 **private으로 유지한 채** 무료로 배포하고, 로그인 게이트로
**비공개**(아는 사람만 접속)로 만드는 방법입니다.

> 왜 Cloudflare Pages? GitHub Pages는 레포가 private이면 무료 플랜에서 배포가 막히고,
> 유료(Pro)로 올려도 사이트 URL은 공개됩니다. Cloudflare Pages는 **private 레포를 무료로
> 배포**할 수 있고, **Cloudflare Access**로 사이트에 로그인 게이트를 무료로 걸 수 있습니다.

---

## 1) Cloudflare Pages에 레포 연결

1. [Cloudflare 대시보드](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. GitHub 계정을 연결하고(최초 1회 Cloudflare GitHub 앱 설치), 이 **private 레포**를 선택.
3. 빌드 설정:
   | 항목 | 값 |
   | --- | --- |
   | Framework preset | `None` (또는 Vite) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | (비움 = 레포 루트) |

   - `base` 경로 설정은 **필요 없습니다.** Cloudflare는 도메인 루트(`프로젝트.pages.dev`)에
     서빙하므로 기본값 `/`가 맞습니다. (GitHub Pages용 `BASE=/gym-roadmap/` 환경변수는 쓰지 마세요.)
   - Node 버전은 레포의 `.node-version`(20)로 고정됩니다.
   - 빌드는 네트워크 없이 로컬 파일만으로 돕니다(`validate-catalog` → `tsc` → `vite build`).
     외부 API를 호출하는 `npm run catalog`는 빌드에 포함되지 않습니다(카탈로그 갱신 시 수동 실행).
4. **Save and Deploy** → 몇 분 뒤 `https://<프로젝트>.pages.dev` 생성.
   - 이후 **main에 push할 때마다 자동 재배포**됩니다.

## 2) 비공개로 만들기 — Cloudflare Access (Zero Trust)

> ⚠️ 이 단계를 안 하면 `*.pages.dev` URL은 **공개**입니다. 비공개의 핵심은 아래 Access입니다.

1. 대시보드 → **Zero Trust** (최초 진입 시 팀 이름 설정, 무료 플랜 선택 — 개인은 무료, 최대 50명).
2. **Access** → **Applications** → **Add an application** → **Self-hosted**.
3. Application 설정:
   - **Application domain**: 배포된 호스트명 입력 (예: `프로젝트.pages.dev`).
     - 미리보기(preview) 배포까지 막으려면 와일드카드도 추가: `*.프로젝트.pages.dev`.
4. **Policy** 추가:
   - Action: **Allow**
   - Include: **Emails** → 본인(그리고 팀원) 이메일만 지정.
   - 로그인 방식은 기본 **이메일 OTP**(일회용 코드)면 별도 계정 없이 충분합니다.
5. 저장. 이제 그 URL은 **지정한 이메일로 로그인한 사람만** 접속됩니다.

## 3) 폰에 "앱"으로 설치

1. 폰에서 `https://<프로젝트>.pages.dev` 접속(모바일 데이터 OK) → Access 로그인(이메일 OTP).
2. 브라우저 메뉴 → **홈 화면에 추가 / 앱 설치**.
   - https + 서비스워커가 갖춰져 **독립 실행형 앱으로 설치**되고, 설치 시 이미지·데이터가
     폰에 캐시됩니다.
3. 설치 후에는 **오프라인으로도** 동작합니다(서버·네트워크 없이 폰 캐시로 실행).
   - 단, Access 로그인 세션이 만료되면 **온라인 상태에서 다시 열 때** 재로그인이 필요합니다.
     이미 설치된 오프라인 실행에는 영향 없습니다.

---

## 참고

- **운동 기록은 기기 로컬(IndexedDB)에만** 저장됩니다. 공개 URL이라도 기록은 노출되지 않으며,
  기기 간 동기화/백업은 되지 않습니다(필요 시 별도 기능 추가 必).
- **업데이트**: 코드를 push → Cloudflare가 자동 빌드·배포 → 폰이 다음 온라인 접속 때
  서비스워커가 새 버전으로 갱신.
- **대안**: 공개 URL이어도 무방하면, 레포를 public으로 바꿔 **GitHub Pages**(무료)로도 배포 가능.
  그때는 `BASE=/<레포명>/ npm run build`로 빌드해야 합니다(`.github/workflows/ci.yml` 참고).
