# 검사 명령

> 2026-12-21에 `CLAUDE.md`에서 원문 그대로 옮겼다. `CLAUDE.md`에는 핵심만 남아 있고, 세부 규칙은 이 문서가 원문이다.

변경을 커밋하기 전에 바뀐 것에 맞춰 돌린다.

- `npm run build` — events.json·글·페이지를 바꿨으면 반드시 통과해야 한다.
- `npm test` — seatGeom·nextStep을 고쳤으면 통과해야 한다(`tests/`). 공연장 모형 JSON을 고쳐 거리 스냅숏이 바뀌었으면 값을 보고 `npx vitest run -u`로 갱신해 같이 커밋한다.
- `npm run audit:posts` — 글을 쓰거나 고쳤으면 ERROR 0이어야 한다.
- `npm run audit:events` — 공연을 추가·수정했으면 ERROR가 없어야 한다.
- `npm run events:gaps` — 공연을 추가·수정했으면 그 공연에 `!!` 빈틈이 남지 않았는지 본다(아래 "공연 정보 보강").
- `npm run seatviews -- <공연장 주소 이름>` — 공연장 3D 시야 모형(`src/data/seatmaps/*.json`)을 새로 넣었거나 고쳤으면 그 공연장의 시야 그림(`public/seatviews/`, 목록 `src/data/seatviews.json`)을 다시 만들어 같이 커밋한다. 블록마다 대표 자리 한 장씩(최대 6장)이고 공연장 페이지에 나온다(구역으로 찾는 이미지 검색용). `npm run build` 뒤 미리보기 서버(4321)가 떠 있어야 한다. 공연 페이지 그림은 '노을이 추천' 공연만 만든다(`npm run seatviews -- --promo`, 그 공연 무대·등급·포스터로 최대 4장, 월요일 인기 공연 작업이 추천을 바꾼 뒤 돌린다. 끝난 공연 그림은 이때 지워진다). 전석 스탠딩 공연장은 그림이 없다. 3D 장면의 색·조명을 바꿨으면 인자 없이 돌려 전부 다시 만든다.
- `npm run seatview:check` — 3D 시야 코드(`src/lib/seatView3d.ts`·`SeatView3D.astro`)나 모형 JSON(`src/data/seatmaps/`)을 고쳤으면 돌린다. 모든 공연장·공연 모형을 정해진 화면(자리 1~2곳 + 전체 보기)으로 그려 기준 그림(`.claude/tools/shots/baselines/seatview/`)과 견주고, 달라졌거나 빈 화면·WebGL 실패인 곳을 종료 코드 1로 알린다(차이 그림은 `.claude/tools/shots/out/seatview/`). `npm run build` 뒤 미리보기 서버(4321)가 떠 있어야 하고 약 9분 걸린다. 일부러 바꾼 거면 차이 그림을 열어 본 뒤 `-- --update`로 기준 그림을 바꿔 같이 커밋한다. 모형을 새로 넣었을 때도 `-- --update <공연장 주소 이름 또는 events/<공연 id>>`로 기준 그림을 만든다.
- `npm run og:cards -- <공연 id>` — 공연을 새로 넣었거나 공연명·날짜·공연장·티켓오픈·포스터를 바꿨으면 그 공연의 공유 카드(`public/og/`)를 다시 만들어 같이 커밋한다. 작업하는 컴퓨터의 한글 글꼴(맥 Apple SD Gothic Neo, 윈도 맑은 고딕)로 그리기 때문에 Vercel 빌드에서는 만들어지지 않는다.
  - `npm run og:cards -- --refresh` — 최근 14일 안에 공연이 끝났거나 티켓 오픈 단계가 지난 공연의 카드만 다시 만든다. 카드 문구(티켓오픈 시각·예매 중·공연 종료)는 날짜가 지나면 낡기 때문에 매일 도는 티켓오픈 워치가 돌린다.
