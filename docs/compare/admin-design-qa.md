# 관리자 디자인 비교

2026-12-12 확정 HTML 8개와 개발 미리보기 화면을 Chrome에서 대조했습니다. 캡처 뷰포트는 1440×900, 390×900 CSS px이고 원본 스크린샷의 DPR은 1입니다. 비교 이미지의 왼쪽은 시안, 오른쪽은 구현입니다. 1440px 비교는 표시용으로 절반 크기로 나란히 배치했습니다. 캔버스의 반복·조건부 데이터는 시안에 포함된 기본값으로 펼쳤습니다.

## 화면별 비교와 수정

| 화면 | 확인한 차이와 반영 내용 | 1440px | 390px |
| --- | --- | --- | --- |
| 로그인 | 골드 패널과 폼의 폭·폰트를 맞췄습니다. 1차 캡처에서 폭이 줄었던 로그인 버튼을 전체 폼 너비로 수정했습니다. 재설정 문구는 계정 관리자 문의 안내를 엽니다. | [비교](../../output/playwright/admin-design/1440/01-login-compare.png) | [비교](../../output/playwright/admin-design/390/01-login-compare.png) |
| 대시보드 | 지표 카드 3열, 칼럼과 출처의 2:1 배치, 테라코타 순위와 골드 막대를 맞췄습니다. 시안의 빈 값에 샘플 지표와 기존 6개 출처 분류를 표시했습니다. 390px에서도 지표 3열을 읽을 수 있도록 글자와 여백을 조정했습니다. | [비교](../../output/playwright/admin-design/1440/02-dashboard-compare.png) | [비교](../../output/playwright/admin-design/390/02-dashboard-compare.png) |
| 칼럼 목록 | 상태 탭과 검색·카테고리 필터를 한 줄에 묶었습니다. 기존 더보기와 조회 수를 표에 배치했습니다. 390px에서 접근성용 표 머리글이 만든 문서 가로 넘침을 표 스크롤 영역 안으로 제한했습니다. | [비교](../../output/playwright/admin-design/1440/03-columns-compare.png) | [비교](../../output/playwright/admin-design/390/03-columns-compare.png) |
| 새 칼럼 | 기본 포맷 미리보기, 다음 단계로 표시한 AI 초안, 기존 칼럼 복제, STEP 01~05를 배치했습니다. 이 화면은 공통 관리자 메뉴 안에 두었고, 모바일에서는 두 카드가 한 열로 이어집니다. | [비교](../../output/playwright/admin-design/1440/03-1-new-column-compare.png) | [비교](../../output/playwright/admin-design/390/03-1-new-column-compare.png) |
| 편집 | 1차 화면의 공개용 메뉴·하단 바와 큰 제목 배너가 작업 영역을 차지했습니다. 편집에서만 시안 색의 제목 패널, 핵심 답변 카드, 오른쪽 발행 점검 카드를 적용했습니다. 관리자 문서의 작성자·실제 본문·검수 상태는 기존 데이터로 표시합니다. | [비교](../../output/playwright/admin-design/1440/04-editor-compare.png) | [비교](../../output/playwright/admin-design/390/04-editor-compare.png) |
| 팝업 | 카드, 순서 버튼, 골드 토글과 노란 안내를 적용했습니다. 시안 이미지 자리에는 샘플 2개와 기존 공개 팝업 캐러셀을 넣었습니다. PC·모바일 전환과 수정·삭제는 실제 조작을 위해 표시합니다. | [비교](../../output/playwright/admin-design/1440/05-popups-compare.png) | [비교](../../output/playwright/admin-design/390/05-popups-compare.png) |
| SEO | 칼럼 선택과 입력을 한 카드에 묶고 글자 수를 오른쪽에 표시했습니다. 기존 키워드 칩, 대표 이미지 업로드, 구조화 데이터 점검을 표시합니다. 검색 주소에는 프로젝트 설정값을 사용합니다. | [비교](../../output/playwright/admin-design/1440/06-seo-compare.png) | [비교](../../output/playwright/admin-design/390/06-seo-compare.png) |
| GEO 레이더 | 시안의 도구 메뉴·지표 4개·순위·답변 근거 배치를 적용했습니다. 예시 집계임을 본문에 명시하고 준비 중 배지와 비활성 조작을 표시합니다. | [비교](../../output/playwright/admin-design/1440/07-geo-radar-compare.png) | [비교](../../output/playwright/admin-design/390/07-geo-radar-compare.png) |

골드 메뉴와 크림 배경, Noto Sans KR과 나눔명조, 카드·입력의 모서리와 높이를 공통 값으로 적용했습니다. 390px에서는 요청한 가로 메뉴를 적용하고 선택 항목을 화면 안에 표시합니다. 데스크톱과 모바일 구현에는 개발 미리보기 띠가 표시되므로 시안과 세로 시작점이 26px 차이 납니다.

## 검증

- Chrome에서 개발 미리보기의 8개 화면을 두 폭에서 열었습니다. 최종 측정에서 1440px·390px 모두 문서 폭이 뷰포트와 같았습니다.
- 방문 기간 전환, 임시저장 필터·제목 검색, 기본 포맷 입력과 복제 대상 선택, 팝업 미리보기 전환·넘김·추가 창, SEO 사이트 전체 탭을 샘플 환경에서 확인했습니다.
- 개발 미리보기 플래그를 끈 상태의 `/admin` 요청도 로그인 화면으로 307 이동했습니다.
- 운영 빌드에 `ADMIN_PREVIEW=1`을 넣고 빌드된 Proxy에 비로그인 요청을 전달했습니다. 보호 페이지에서 307 응답과 `/admin/login` 이동을 확인했습니다.
- `npm run build`, `npx tsc --noEmit --incremental false`, `npm run lint`, `npm run test:ga4`를 실행했습니다. 린트에는 기존 공개 사이트 코드 경고 8건이 있습니다.
- 샘플 화면에서 저장·발행·Supabase 인증·GA4 실데이터 조회는 운영 권한과 연결이 필요한 항목입니다.

## 변경 위치

- `app/admin/admin.module.css`, `app/admin/ui/`, 관리자 레이아웃과 화면별 컴포넌트
- `lib/adminPreview.ts`, `lib/adminPreviewData.ts`, `lib/adminColumnStore.ts`, `proxy.ts`
- `app/column/[slug]/ColumnArticle.tsx`의 편집 모드 렌더 순서, `.env.example`, `README.md`
