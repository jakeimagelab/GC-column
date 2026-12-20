# 관리자 대시보드와 사이트 설정 비교

Chrome에서 시안과 구현을 모두 1440 × 900 CSS 픽셀로 열어 전체 페이지를 캡처했다. 비교 이미지의 왼쪽은 시안이고 오른쪽은 로컬 구현이다. `06-4` 시안은 칼럼 탭만 렌더링하고 최종 요청의 네 탭으로 표시했다.

| 화면 | 나란히 보기 | 확인한 차이 |
| --- | --- | --- |
| 대시보드 | [비교 이미지](../../output/playwright/admin-settings-final/dashboard-comparison.png) | 카드 비율, 차트, 도넛, 순위와 할 일 배치를 대조했다. 일별 마지막 값과 도넛 비율은 입력에서 계산한다. 학회·자격이 비어 있어 할 일에 ‘원장 정보 미완성’이 한 줄 추가된다. |
| 기본 정보 | [비교 이미지](../../output/playwright/admin-settings-final/basic-comparison.png) | 공유 이미지 자리와 파비콘 브라우저 탭 미리보기 크기를 맞췄다. 미리보기에는 현재 사이트 주소와 기본 G 아이콘이 표시된다. |
| 검색·분석 연결 | [비교 이미지](../../output/playwright/admin-settings-final/search-comparison.png) | 상태·인증 코드·편집 링크·스위치 순서 및 안내 박스의 높이를 대조했다. 기존 301 주소 관리는 하단에서 접어 이용한다. |
| AI 검색(GEO) | [비교 이미지](../../output/playwright/admin-settings-final/geo-comparison.png) | 시안의 2단 구조를 적용했다. 원장 이름과 직함 및 학력과 경력은 각각 편집할 수 있다. 시안 이후 요청에서 지정된 실제 봇 이름과 기존 병원 설명이 표시된다. |
| 칼럼별 SEO | [비교 이미지](../../output/playwright/admin-settings-final/column-comparison.png) | 기존 SEO 폼을 탭으로 이동했다. 키워드 칩, 이미지 선택, 저장 버튼과 구조화 데이터 누락 표시 때문에 시안보다 내용이 길다. |

로컬 화면에는 미리보기 띠가 추가된다. 전체 페이지 캡처에서 고정 사이드바는 뷰포트 높이만큼 표시된다. 390px에서는 대시보드와 네 설정 탭의 문서 너비가 390px임을 확인했다.

## 기능 검증

- 전체 노출을 끈 뒤 공개 홈의 `noindex, nofollow`, `robots.txt`의 전체 차단, 빈 사이트맵, 관리자 빨간 띠를 확인했다. 테스트 뒤 노출을 다시 켰다. 개발 모드 자체의 noindex는 기존 동작을 따른다.
- Perplexity 토글을 끄면 두 Perplexity 사용자 에이전트에만 개별 차단이 추가됐다. 다시 켜면 두 줄이 제거됐다.
- 512px 테스트 PNG 저장 후 공개 페이지에 32·180·192·512px 아이콘과 180px Apple 아이콘 태그가 출력됐다. [업로드 확인](../../output/playwright/admin-settings-final/favicon-upload.png)
- GEO 소개를 두 llms 파일 상단에서 확인했고, 입력값 중 `[원장 확인]` 줄이 제외됨을 확인했다.
- 공개 원장 페이지의 JSON-LD를 Schema.org 검사기에 넣어 MedicalClinic·Physician·sameAs를 확인했다. 오류 0개, 경고 0개였다. [검사 결과](../../output/playwright/admin-settings-final/schema-validator.png)
- `/admin/seo`가 `/admin/settings?tab=column`으로 HTTP 301을 반환했다. 테스트 후 `ADMIN_PREVIEW=0`으로 복원했고 비로그인 `/admin`이 로그인으로 이동했다.
- TypeScript 검사, ESLint(오류 0개, 기존 경고 7개), GA4 분류·기간 테스트 2개가 통과했다.
- 기본 빌드는 Google Fonts 연결 제한에서 중단됐다. 로컬 폰트 캐시를 쓴 Turbopack 재시도는 내부 포트 바인딩 제한, Webpack 재시도는 기존 공개 페이지 CSS 모듈의 전역 선택자 오류로 중단됐다.
- 운영 Supabase 이전 및 실제 GA4 통계·검색엔진 인증은 연결 후 확인이 필요하다.

## 관련 코드

- 대시보드와 차트는 `app/admin/(protected)/page.tsx`, `DashboardCharts.tsx`, `dashboard.module.css`, `lib/ga4.ts`, `lib/ga4Sources.ts`에서 처리한다.
- 설정 탭과 저장은 `app/admin/(protected)/settings/`, `app/admin/siteSettingsActions.ts`, `lib/siteSettings.ts`, `lib/siteSettingsModel.ts`에서 처리한다.
- 공개 연동은 `app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, 두 llms 라우트, `lib/seo.ts`, `lib/seoSettings.ts`, `components/SiteAnalytics.tsx`에 연결했다.
- 기존 값 이전은 [0005 마이그레이션](../../supabase/migrations/0005_admin_site_settings.sql)에 담았다.
