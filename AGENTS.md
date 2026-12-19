<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project skills

- For Scroll World planning or implementation, read `skills/scroll-world/SKILL.md` completely before acting and follow its referenced workflow files as required.
- For UX research, product-flow audits, design critique, accessibility review, prototype ideation, or design-to-implementation QA, read `skills/product-design/skills/index/SKILL.md` completely before acting. Follow its routing instructions and read the selected focused skill (especially `audit` or `design-qa`) plus every required reference before taking task actions.

## 공통 개발 원칙

- 사용자가 요청한 항목과 지정한 시안을 기준으로 수정한다. 요청 범위 밖의 디자인, 문구, 레이아웃, 기능은 임의로 변경하지 않는다.
- 기준을 새로 정하거나 기존 규칙을 변경해야 할 때는 변경 전에 사용자와 확정한다. 같은 기능과 콘텐츠 유형에는 확정된 규칙을 일관되게 적용한다.
- 칼럼 원문과 의료 문구는 작성자의 확인 없이 변경하거나 재구성하지 않는다.
- 공개 화면 수정 후 실제 브라우저에서 320px, 360px, 390px, 430px, 768px, 1440px 너비를 확인한다. 메뉴·팝업·접힌 콘텐츠는 펼친 상태도 확인한다.
- 제목과 버튼의 줄바꿈은 내용과 가용 폭에 맞춰 자연스럽게 처리한다. 단어 중간 끊김, 한 글자만 남는 줄, 텍스트 잘림·겹침을 확인하고 칼럼 목록에는 제목 전체가 표시되도록 한다.

## 칼럼 본문 편집 규칙

- 본문 편집 단위는 소제목(또는 본문 내부 이미지) 사이의 연속된 텍스트 전체다. 문장이나 개별 문단마다 별도의 입력칸과 삭제 버튼을 만들지 않는다.
- 하나의 편집 영역에서 Enter로 문단을 구분하고 Shift+Enter로 문단 내부 줄바꿈을 입력한다. 기존 문단 구분과 서식은 편집기에 유지한다.
- 핵심 답변 본문에도 같은 편집 단위와 줄바꿈 규칙을 적용한다. 입력 영역은 글의 길이에 맞춰 자동으로 늘어나도록 한다.
- 비어 있는 핵심 답변은 작성된 요약·핵심 요약에서 원문을 그대로 가져와 기본값으로 채운다. 직접 수정한 내용은 자동으로 덮어쓰지 않는다.
- 의료광고 표현 점검은 발견된 문구의 실제 위치로 이동해 표시한다. 검색 제목·설명은 해당 SEO 필드에서 찾을 수 있게 한다.
- 칼럼 본문과 핵심 답변 본문의 텍스트를 드래그하면 굵게와 형광펜을 적용·해제하는 편집 메뉴를 표시한다. 형광펜은 공개 칼럼의 기존 형광펜 모션과 연결한다.
- 편집기를 바꾸기 위해 기존 칼럼의 문장, 문단 순서, 이미지 위치, 공개 화면의 문구나 디자인을 임의로 바꾸지 않는다. 모든 칼럼 본문에 같은 편집 기준을 적용한다.
