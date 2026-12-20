# 관리자 12/12 최종 화면 비교

1440×900 CSS px, DPR 1로 캡처했습니다. 왼쪽은 최종 HTML, 오른쪽은 관리자 개발 미리보기입니다. 비교본은 절반 크기로 배치했으며 원본은 같은 폴더에 있습니다. 미리보기 띠와 실제 콘텐츠·폼 컨트롤에 따른 차이가 있습니다.

| 화면 | 대조 결과 | 캡처 |
| --- | --- | --- |
| 01-login | 520px 골드 패널과 400px 폼입니다. 시안에 지정한 비밀번호 보기와 오류 띠, 제출 상태를 적용했습니다. | [시안과 구현](../../output/playwright/admin-final/1440/01-login-compare.png) |
| 02-dashboard | 3열 지표, 2:1 카드와 골드 막대를 유지했습니다. 화면에는 미리보기 수치가 들어갑니다. | [시안과 구현](../../output/playwright/admin-final/1440/02-dashboard-compare.png) |
| 03-1-new-column | 기본 포맷, 비활성 AI 초안, 복제 진입과 STEP 01~05를 골드·테라코타로 표시합니다. 공통 관리자 탐색을 함께 표시합니다. | [시안과 구현](../../output/playwright/admin-final/1440/03-1-new-column-compare.png) |
| 03-columns | 표·상태 배지와 버튼을 공통 스타일로 적용했습니다. 실제 필터와 행 메뉴를 표시합니다. | [시안과 구현](../../output/playwright/admin-final/1440/03-columns-compare.png) |
| 04-editor | 공개 칼럼 서체와 원장 정보를 본문에 적용하고, 관리 상단 바와 점검 카드는 고딕으로 맞췄습니다. | [시안과 구현](../../output/playwright/admin-final/1440/04-editor-compare.png) |
| 05-popups | 실제 미리보기 캐러셀과 샘플 사진 두 장을 사용합니다. 안내 색과 토글은 텍스트 사양을 따릅니다. | [시안과 구현](../../output/playwright/admin-final/1440/05-popups-compare.png) |
| 06-seo | 공통 탭·입력과 우측 미리보기를 유지했습니다. 실제 키워드와 대표 이미지 설정을 함께 표시합니다. | [시안과 구현](../../output/playwright/admin-final/1440/06-seo-compare.png) |
| 07-geo-radar | 도구, 카드, 순위 표를 정적 시안으로 표시하고 준비 중 배지를 붙였습니다. | [시안과 구현](../../output/playwright/admin-final/1440/07-geo-radar-compare.png) |
| 08-write-step1 | 720px 기본 정보 폼, 글자 수와 자동 주소를 적용했습니다. 전체 시술 목록을 선택할 수 있어 시안보다 칩 행이 많습니다. | [시안과 구현](../../output/playwright/admin-final/1440/08-write-step1-compare.png) |
| 08-write-step2 | 입력 빈칸과 처음 한 번 뜨는 코치마크를 확인했습니다. 발행 조건이 비어 있어 버튼을 비활성 상태로 표시합니다. | [시안과 구현](../../output/playwright/admin-final/1440/08-write-step2-compare.png) |
| 08-write-step3 | 본문 선택 시 B 툴바와 왼쪽 이동·삭제 제어가 보입니다. 선택 위치에 맞춰 화면이 아래로 이동했습니다. | [시안과 구현](../../output/playwright/admin-final/1440/08-write-step3-compare.png) |
| 08-write-step4 | 실제 로컬 파일 미리보기, 비율, 대체텍스트·캡션, 안내와 비활성 버튼을 확인했습니다. | [시안과 구현](../../output/playwright/admin-final/1440/08-write-step4-compare.png) |
| 08-write-step5 | 실제 검수 규칙의 남은 개수, 광고 검토 이유·예시와 위치 이동을 적용했습니다. 누락 배지는 이미지 안에 표시됩니다. | [시안과 구현](../../output/playwright/admin-final/1440/08-write-step5-compare.png) |
| 08-write-step6 | 기존 필터·표 위에 발행 완료 토스트와 NEW 표시를 확인했습니다. 색인 요청 결과는 실제 처리 상태에 의존해 완료 문구에 포함하지 않았습니다. | [시안과 구현](../../output/playwright/admin-final/1440/08-write-step6-compare.png) |

## 재확인

- 편집기에서 기존 콘텐츠 라벨 세트보다 섹션이 많으면 오류가 발생했습니다. 번호 뒤 라벨의 대체값을 지정한 뒤 STEP 5를 다시 캡처했습니다.
- STEP 3 선택 툴바는 키보드 선택으로, STEP 4는 로컬 이미지로 재현했습니다.
- [광고 표현 위치 이동 확대](../../output/playwright/admin-final/1440/08-write-step5-focused.png)
- 개발 미리보기는 샘플 데이터로 확인했습니다. 운영 계정으로 실제 이미지 저장과 발행을 실행하려면 접속 권한과 승인된 콘텐츠가 필요합니다.
