# 써마지FLX 상세 화면 전후 비교

Chrome에서 CSS 뷰포트 1440×900과 390×844로 캡처했습니다. 정지 이미지에서는 모든 섹션을 비교할 수 있도록 모션 감소 설정을 적용했습니다. 비교 파일은 왼쪽이 수정 전, 오른쪽이 수정 후입니다.

| 화면 | 비교 | 원본 |
| --- | --- | --- |
| 1440px | [나란히 비교](../../output/playwright/thermage-flx/compare-1440.webp) | [수정 전](../../output/playwright/thermage-flx/before-1440.png) · [수정 후](../../output/playwright/thermage-flx/after-1440.png) |
| 390px | [나란히 비교](../../output/playwright/thermage-flx/compare-390.webp) | [수정 전](../../output/playwright/thermage-flx/before-390.png) · [수정 후](../../output/playwright/thermage-flx/after-390.png) |
| 스크롤 | [데스크톱 GIF](../../output/playwright/thermage-flx/scroll.gif) | [녹화 원본](../../output/playwright/thermage-flx/scroll.webm) |

## 화면 변경

- 히어로 아래에 원장 시술 사진을 배치했습니다. 데스크톱은 높이 560px, 모바일은 4:5입니다. 기존 진료 사진은 새 써마지 사진 수급 시 `directorPhoto`에서 교체할 수 있습니다.
- 비교 섹션은 도해, 개념도 설명, 캡션을 포함한 기존 HTML 표 순서입니다. 써마지 열 머리글은 #4A2C6A 바탕과 흰 글자입니다.
- 핸드피스와 팁을 약 1.3배 확대하고 연보라 패널을 넣었습니다. 시술 사진, 비교 도해, 장비 사진, 약속 배경으로 텍스트 구간을 나눴습니다.
- 약속 섹션은 홈과 같은 배경 사진, GLORY 외곽선, 가운데 인용문과 원칙 세 장으로 구성했습니다. 기존 홈 디졸브 계산을 공유하며 치료 페이지에서는 보라색을 적용합니다.
- 스크롤 등장은 24px 이동과 0.7초 페이드, 이미지 등장은 1.04배에서 원래 크기로 돌아오는 효과입니다. 원장 사진의 40px 패럴랙스와 약속 디졸브는 데스크톱에서 확인했습니다. 온다는 #8C7B6B와 기존 약속 구조를 유지합니다.

## 제목 변경

| 기존 | 수정 |
| --- | --- |
| 써마지FLX, 한눈에 보기 | 써마지FLX, 어떤 시술인가요? |
| 하나의 핸드피스, 부위에 맞춘 정품 팁 | 어떤 핸드피스와 정품 팁을 쓰나요? |
| 가장 많이 묻는 두 가지 | 통증과 효과는 어떤가요? |
| 써마지FLX, 자주 묻는 질문 | 써마지FLX, 무엇을 자주 묻나요? |

원장 인용문은 요청대로 그대로 뒀습니다. 어떤 시술인지, 작용 원리와 팁은 기존 문장으로 시작합니다. 장비 차이와 진행 순서는 기존 표와 단계 목록으로 답합니다.

**[원장 확인]** 핵심 답변과 실제 감수일, 적합 대상과 상담 우선 대상, 소요 시간·통증·일상 복귀, 효과 시점과 권장 횟수, 전후 주의사항, 미승인 비교표 행·정품 팁 운영 안내·FAQ는 확인 전 상태입니다. 비교와 시술 과정에 문장형 결론을 추가하는 경우도 원장 문장이 필요합니다. 기존 의료 본문을 이 작업에서 변경하지 않았습니다.

## GEO와 동작 검증

- 빌드된 HTML에서 비교표와 캡션, FAQ 1건의 질문과 답변 일치, 이미지의 대체텍스트와 ImageObject 3개, MedicalWebPage와 MedicalProcedure 연결을 확인했습니다. 공개 HTML과 JSON-LD에 원장 확인 표식은 0건입니다. 승인값을 입력하면 핵심 답변은 본문과 abstract에, 감수일은 상단과 lastReviewed에 표시됩니다.
- 관련 발행 칼럼 3편을 확인했습니다. 각 상세가 200으로 열리고 써마지 안내로 되돌아가는 링크가 있습니다. 두 llms 파일에 써마지 주소가 있고 sitemap의 lastmod는 2026-12-12입니다.
- 모바일 폭 390에서 문서 가로 넘침 0, 사진 높이 488px, 비교 섹션이 실제로 opacity 0에서 1로 바뀌는 것을 확인했습니다. 모션 감소 설정에서는 숨겨진 섹션 0개였으며 의미 있는 이미지 로딩을 확인했습니다.
- [Schema Markup Validator 결과](../../output/playwright/thermage-flx/schema-validator.png)는 오류 0개, 경고 6개입니다. [Google 리치 검색결과 테스트](../../output/playwright/thermage-flx/google-rich-results-sign-in.png)는 코드 제출 후 로그인을 요구했습니다. Google 검색의 FAQ 리치 결과는 2026년 5월 종료됐으며 FAQPage 데이터는 본문과 맞춰 두었습니다. [Google Search Central 공지](https://developers.google.com/search/updates#may-2026)
- Lighthouse는 브라우저 시작 및 디버깅 포트 연결 권한 오류로 전후 점수를 얻지 못했습니다. 비교 도해는 3600×2200 WebP, 293,490바이트입니다. 추가한 사진과 도해는 Next Image의 반응형 `sizes`와 지연 로딩을 사용합니다.
- `npm run build`, `npm run lint`, `npx tsc --noEmit --incremental false` 통과. 린트는 기존 경고 8개입니다.

## 주요 변경 파일

- `components/treatments/TreatmentDetailTemplate.tsx`, `TreatmentDetailTemplate.module.css`, `TreatmentDirectorPhoto.tsx`, `TreatmentHero.tsx`, `TreatmentHero.module.css`, `TreatmentReveal.tsx`
- `components/motion/HomeVisionDissolve.tsx`
- `content/treatments.ts`, `content/treatments/{thermage-flx,types,public,index}.ts`
- `app/treatments/[category]/[slug]/page.tsx`, `app/sitemap.ts`, `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`
- [에너지 전달 깊이 도해 원본](../../public/uploads/treatments/thermage-flx/compare-depth.webp)

도해는 기본 GPT 이미지 도구로 생성하고 WebP로 내보냈습니다. 프롬프트는 같은 피부 단면에 세 장비의 영역을 나란히 배치하고, 기존 비교표의 진피·피하지방·근막층 구분과 지정한 색을 적용하는 교육용 일러스트였습니다. 레포에서 TreatDevice 보드를 찾지 못해 현재 비교표를 기준으로 삼았습니다.
