# 글로리의원 칼럼

## 로컬 개발

Node.js 22.15 이상과 npm을 사용합니다.

```sh
npm ci
npm run dev
```

Supabase 공개 환경변수가 없으면 공개 칼럼과 공개 질문을 기존 파일에서 읽습니다. 이 상태에서 질문 접수는 개발 모드에서만 로컬 파일에 저장됩니다. 관리자 로그인 화면은 `/admin/login`이며, Supabase 연결과 관리자 등록을 마친 계정으로 로그인할 수 있습니다.

로컬 디자인 미리보기는 `ADMIN_PREVIEW=1 npm run dev -- --hostname 127.0.0.1`로 실행하고 `/admin`에 접속합니다. Supabase와 GA4 키 없이 샘플 데이터를 볼 수 있습니다. 사이트 설정의 테스트 저장과 이미지 업로드는 OS 임시 폴더에만 기록됩니다. 실제 저장·발행은 관리자 인증을 거칩니다. `ADMIN_PREVIEW`는 개발 서버에서만 적용됩니다.

## 관리자 1단계 설정

1. Supabase SQL Editor에서 [0001_admin_base.sql](supabase/migrations/0001_admin_base.sql)을 직접 실행합니다. 이 SQL은 테이블, RLS, 칼럼 저장 이력 트리거, `column-images` 버킷을 만듭니다.
2. Supabase **Authentication → Users**에서 이메일·비밀번호 계정을 직접 생성하고, 해당 Auth 사용자 UUID를 확인합니다. 위 SQL 실행 후 SQL Editor에서 다음 예시의 값들을 실제 값으로 바꿔 관리자 명단에 등록합니다.

   ```sql
   insert into public.admin_users (user_id, email, name, role)
   values ('AUTH_USER_UUID', 'ADMIN_EMAIL', '관리자 이름', 'director');
   ```

   외부 공개 가입이 필요 없는 프로젝트에서는 Authentication 설정에서 신규 사용자 공개 가입을 비활성화합니다. 대행사 계정은 `agency`를 사용합니다. 1단계에서는 등록된 두 역할의 권한이 같습니다.
3. `.env.example`을 참고해 `.env.local` 또는 호스팅 환경변수를 설정합니다.

   | 변수 | 사용처 |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 공개 읽기·질문 접수·관리자 로그인에 사용하는 anon 키 |
   | `SUPABASE_SERVICE_ROLE_KEY` | 이전 스크립트와 서버 전용 관리자 클라이언트의 비밀 키 |

   배포 환경에서는 DB 생성과 초기 데이터 이전을 마친 뒤 공개 환경변수를 활성화합니다. 서비스 역할 키는 클라이언트나 Git에 저장하지 않습니다.
4. 먼저 이전 대상과 로컬 이미지 경로를 검증한 뒤, 원하는 Supabase 프로젝트가 설정됐는지 확인하고 실제 이전을 직접 실행합니다.

   ```sh
   node scripts/migrate-to-supabase.mjs --dry-run
   node scripts/migrate-to-supabase.mjs
   ```

   `--dry-run`은 원격 요청 없이 칼럼·질문·설정·이미지 개수를 출력합니다. 실제 이전은 칼럼에서 참조하는 로컬 이미지를 `column-images`의 동일 경로에 업로드한 뒤 데이터 내부 경로를 공개 URL로 바꿉니다. DB 이전은 slug·ID·설정 키를 기준으로 기존 행을 보존하며 누락된 행을 추가합니다. 같은 이름의 Storage 이미지는 로컬 원본으로 교체됩니다.
5. `/admin`에서 로그인합니다. 비로그인 요청은 `/admin/login`으로 이동합니다. 관리자 명단에 없는 로그인 계정은 접근이 거부됩니다.

공개 사이트는 발행된 칼럼의 `data` JSON을 읽으며 캐시 태그는 `columns`입니다. `site_settings.site_content`는 이후 단계에 사용할 초기 데이터입니다. 1단계의 관리자 메뉴는 준비 화면까지 제공하며, 실제 편집·발행 시 캐시 무효화는 2단계에서 연결합니다.

## 관리자 2단계 설정

1단계 SQL을 적용한 프로젝트의 SQL Editor에서 [0002_column_editor.sql](supabase/migrations/0002_column_editor.sql)을 직접 실행합니다. `SUPABASE_SERVICE_ROLE_KEY`는 이제 관리자 서버 액션의 저장·업로드에도 필요합니다. 서버 액션은 서비스 권한으로 쓰기 전에 매번 Supabase 사용자와 `admin_users` 등록을 확인합니다. 칼럼·수정 이력·이미지 변경은 브라우저 API 권한에서 제외됩니다.

- `/admin/columns`에서 제목·카테고리·상태로 찾고 새 칼럼을 시작합니다. 삭제는 보관 상태로 전환합니다.
- 편집 중 멈추고 2초가 지나면 자동 저장됩니다. 발행된 글의 편집본은 다시 발행하기 전까지 관리자에게만 보입니다.
- 감수일, 필수 칸, 의료광고 표현과 이미지 설명을 확인하고 발행합니다. 발행·발행 취소·보관은 공개 칼럼 캐시를 즉시 무효화합니다.
- 운영 DB에 마이그레이션을 적용하기 전에는 이 단계의 관리자 저장을 사용하지 마세요.


## 관리자 3단계 SEO 설정

1. 1·2단계 SQL을 적용한 프로젝트의 SQL Editor에서 [0003_seo.sql](supabase/migrations/0003_seo.sql)을 직접 실행합니다.
2. `NEXT_PUBLIC_SITE_URL`의 기본값은 `https://www.gloryclinic.kr`입니다. 운영 도메인과 미리보기에서 같은 주소를 canonical로 사용합니다. `www.gloryclinic.kr`과 `gloryclinic.kr` 이외의 호스트에서 공개 페이지 응답에 `X-Robots-Tag: noindex`를 붙입니다.
3. 색인 알림을 사용하려면 서버 환경변수 `INDEXNOW_KEY`를 설정합니다. 배포 후 운영 도메인의 `/<key>.txt`가 키를 반환하는지 확인합니다. 운영 도메인이 아니거나 키가 없는 환경의 발행은 전송 없이 건너뛴 사유를 기록합니다.
4. `/admin/settings`에서 칼럼별 설정, 사이트 인증 코드와 GA4, 이전 주소 연결을 관리합니다. 빈 항목은 자동값이나 기존 설정을 사용합니다.

발행 또는 발행된 글의 SEO 수정 시 공개 페이지와 피드 캐시를 갱신합니다. IndexNow는 URL 변경 알림을 접수하며 실제 검색 색인은 각 검색엔진이 처리합니다. 수동 요청 한도는 한국 시간으로 하루 3회입니다. 등록된 이전 주소는 이 프로젝트로 도달하는 요청에 적용되고, 이미 조회된 연결 변경은 최대 5분 뒤 반영될 수 있습니다. 이전 도메인이 별도 서버에 연결돼 있다면 그 도메인에도 이동 설정이 필요합니다.

## 관리자 4단계 홈 팝업

Supabase SQL Editor에서 [0004_home_popups.sql](supabase/migrations/0004_home_popups.sql)을 적용합니다. 기존 `popups` 테이블에 대체텍스트와 새 창 설정을 추가하고, 팝업 업로드에 사용하는 `popup-images` 버킷을 생성합니다.

`/admin/popups`에서 이미지와 노출 기간을 설정하고 켭니다. 켜진 항목은 예약을 포함해 최대 5개입니다. 날짜는 서울 시간 기준이며 종료일 당일까지 노출됩니다. 운영 환경에서도 업로드와 수정에는 기존 서버 전용 `SUPABASE_SERVICE_ROLE_KEY`가 필요합니다.

[0006_popup_layout.sql](supabase/migrations/0006_popup_layout.sql)을 적용하면 홈 미리보기에서 팝업 순서와 PC 위치를 저장할 수 있습니다. PC는 앞의 3개까지 같은 크기의 창으로 왼쪽부터 표시합니다. 이동 손잡이를 끌면 중앙, 가장자리, 다른 창의 높이에 맞춰 정렬됩니다. 모바일은 저장한 순서대로 한 장씩 넘겨봅니다.

### 프로모션

Supabase SQL Editor에서 [0007_promotions.sql](supabase/migrations/0007_promotions.sql)을 적용한 뒤 `/admin/promotions`에서 이벤트를 등록합니다. 관리자 이미지 업로드에는 기존 서버 전용 `SUPABASE_SERVICE_ROLE_KEY`를 사용합니다. 종료일은 서울 시간 기준 당일까지 노출됩니다. 팝업에서 프로모션을 선택하면 그 이벤트가 종료되거나 숨겨질 때 홈에서도 팝업이 내려갑니다.

로컬 개발 서버에서 `ADMIN_PREVIEW=1`이면 샘플 6개를 편집할 수 있습니다. 미리보기 변경사항과 업로드는 임시 폴더에 저장됩니다.

### 프로모션 페이지 (promo 주소)

홈페이지와 분리된 이벤트 금액 페이지입니다. 코드는 `/promo`에 있고 **관리자 → 프로모션 → 편집하기**에서 고칩니다. 환자 페이지와 편집 화면은 `components/promo/PromoPage` 하나로 그립니다.

탭마다 카드형과 목록형 중에 고르며, 숨긴 탭은 서버에서 빼고 보냅니다. 프로모션 상단 사진만 긴 쪽 2880px까지 저장합니다.

1. Supabase SQL Editor에서 [0007_promotions.sql](supabase/migrations/0007_promotions.sql)이 적용된 상태인지 확인하고(사진은 `promotion-images` 버킷을 함께 씁니다), [0016_promo_page.sql](supabase/migrations/0016_promo_page.sql) 전체를 한 번 실행합니다. 실행 전에도 사이트와 관리자는 열리며, 저장과 공개만 할 수 없습니다.
2. Vercel 프로젝트에 `promo.gloryclinic.kr` 도메인을 추가하고, Vercel이 보여 주는 CNAME 값을 도메인 DNS에 등록합니다.
3. 도메인이 연결되면 Vercel 환경변수 `NEXT_PUBLIC_PROMO_URL`에 `https://promo.gloryclinic.kr`를 넣고 다시 배포합니다. 값을 바꿀 때마다 다시 배포해야 반영됩니다. 비워 두면 `/promo`에서 그대로 열립니다.
4. **관리자 → 프로모션**에서 편집하기를 눌러 내용을 확인하고 저장한 뒤, 공개로 바꿉니다. 처음에는 비공개이고 "준비 중입니다"만 보입니다.

지난 저장본은 최근 20개가 `promo_page_revisions`에 남습니다. 검색에는 노출하지 않으며 sitemap과 llms.txt에도 넣지 않습니다.

```sh
npm run test:promo
ADMIN_PREVIEW=1 npm run dev -- -p 3100   # 다른 터미널에서
npm run test:promo-parity                # 환자 페이지와 편집 화면의 위치 비교
```

## 관리자 5단계 GA4 방문 현황

1. Google Cloud 프로젝트에서 Google Analytics Data API를 활성화합니다. GA4 속성의 **속성 액세스 관리**에서 서비스 계정 이메일을 조회자 권한으로 등록합니다. **속성 설정 → 보고 시간대**를 서울(`Asia/Seoul`)로 확인합니다. 속성 시간대가 달라지면 한국 날짜 기준 집계를 위해 설정을 맞춰야 합니다.
2. 서버 환경변수에 `GA4_PROPERTY_ID`로 숫자 속성 ID를, `GA4_SERVICE_ACCOUNT_JSON`으로 서비스 계정 키 JSON 전체의 Base64 값을 넣습니다. `base64 < service-account.json | tr -d '\n'`으로 인코딩할 수 있습니다. 출력값은 비공개 환경변수에 보관합니다.
3. 공개 사이트의 측정 ID(`G-`로 시작)는 **관리자 → 사이트 설정 → 검색·분석 연결**에서 같은 GA4 속성의 웹 스트림 값으로 설정합니다. 관리자 경로의 수집은 비활성화합니다.

## 관리자 AI (Claude)

칼럼 초안, 핵심 문장 추천, 문단·띄어쓰기 제안, 이미지 프롬프트, GEO 질문 다듬기, 병원 이름 추출, GEO 레이더의 Claude 측정이 같은 `ANTHROPIC_API_KEY`를 사용합니다.

1. Supabase SQL Editor에서 아직 적용하지 않은 파일을 번호 순서대로 실행합니다.
   - [0009_ai_usage.sql](supabase/migrations/0009_ai_usage.sql), [0015_ai_text_provider.sql](supabase/migrations/0015_ai_text_provider.sql): 사용 기록과 호출 제한입니다. 텍스트 AI는 관리자별로 1분에 3회, 서울 시간으로 하루에 30회입니다. 요청 시각, 관리자 ID, 모델과 토큰 수를 저장합니다.
   - [0011_geo_keywords.sql](supabase/migrations/0011_geo_keywords.sql), [0012_geo_radar_measure.sql](supabase/migrations/0012_geo_radar_measure.sql), [0017_geo_claude_estimate.sql](supabase/migrations/0017_geo_claude_estimate.sql): GEO 측정과 예산입니다. 0017은 Claude 질문 1건의 예상 비용을 약 $0.19로 맞춥니다(입력 30,000토큰, 출력 8,000토큰, 검색 5회 기준). 0012를 다시 실행했다면 0017도 다시 실행합니다.
2. Vercel 서버 환경변수 또는 로컬 `.env.local`을 설정합니다. 환경변수를 바꾼 뒤에는 다시 배포해야 적용됩니다.

   | 이름 | 필요 여부 | 내용 |
   | --- | --- | --- |
   | `ANTHROPIC_API_KEY` | 필수 | Claude Console에서 만든 키 |
   | `AI_TEXT_PROVIDER` | 선택 | 기본값 `anthropic` |
   | `AI_TEXT_MODEL` | 선택 | 초안·이미지 프롬프트 모델. 기본값 `claude-sonnet-5-6` |
   | `AI_TEXT_MODEL_FAST` | 선택 | 추천·제안·추출 모델. 기본값 `claude-haiku-5-5` |
   | `GEO_ANTHROPIC_MODEL` | GEO Claude 측정에 필수 | 예: `claude-sonnet-5-6`. 비어 있으면 측정하지 않습니다. |

   모델 환경변수에 값이 있으면 코드의 기본값보다 우선합니다. 이전 모델 이름이 남아 있으면 바꾸거나 지워 주세요. 이미지 생성은 별도의 `OPENAI_API_KEY`를 사용합니다.
3. **관리자 → 칼럼 → 새 칼럼 쓰기 → AI 초안**에서 질문과 메모를 입력합니다. 결과는 임시저장 상태로 편집 화면에 열리며 `[원장 확인]` 항목이 남아 있으면 발행할 수 없습니다. `ADMIN_PREVIEW=1`인 개발 서버나 키가 없는 환경에서는 사용할 수 없습니다.

키 오류, 크레딧 부족, 한도 초과, 모델 오류, 시간 초과는 관리자 화면에 이유를 표시합니다. 이때 초안은 저장하지 않습니다. GEO 측정 오류는 GEO 레이더의 운영 현황에 표시합니다. 키와 원문은 로그에 남기지 않습니다.

```sh
npm run test:ai
npm run test:geo
```

## 사이트 설정 데이터 이전

기존 SEO 설정이 있는 프로젝트에서 [0005_admin_site_settings.sql](supabase/migrations/0005_admin_site_settings.sql)을 적용하면 기존 값을 `site`와 `search`로 복사합니다. `seo` 행은 fallback으로 보존하며 이미 저장한 새 설정을 덮어쓰지 않습니다. 파비콘과 공유 이미지는 기존 공개 버킷 `column-images`의 `site/` 경로에 저장됩니다.

대시보드 기간은 서울 날짜로 오늘을 포함하고, 바로 앞의 같은 일수와 비교합니다. 대시보드와 칼럼 목록은 10분 캐시를 공유합니다. 새로고침은 관리자 전체에서 1분에 한 번 실행할 수 있습니다. API 오류가 발생하면 같은 기간의 마지막 성공 집계를 표시합니다. 마지막 집계와 새로고침 제한은 기존 `site_settings`에 저장되며 추가 마이그레이션은 필요하지 않습니다.

```sh
npm run test:ga4
```
