# 서치콘솔 실적 자동 기록

매일 GitHub Action `gsc-daily.yml`이 `scripts/record-gsc-daily.mjs`로 구글 서치콘솔 실적을 쌓는다(2026-12-16).
주간 성과 판정이 서치콘솔 화면 내보내기를 기다리느라 미뤄지던 것을 없애려는 것이다. 네이버 서치어드바이저는 API가 없어 지금처럼 PDF로 받는다.

| 파일 | 내용 |
| --- | --- |
| `src/data/gsc-daily.csv` | 날짜별 사이트 전체 클릭·노출·CTR(%)·평균 순위 |
| `src/data/gsc-pages.csv` | 날짜·페이지별(노출이 있는 페이지 전부) |
| `src/data/gsc-queries.csv` | 날짜·검색어·페이지별, 하루 노출 상위 500줄 |

- 서치콘솔은 2~3일 늦게 확정돼서 3일 전 날까지만 적는다.
- 구글은 개인정보 보호로 드문 검색어를 빼고 주기 때문에 검색어 합계는 사이트 합계보다 작다.
- 빠진 날은 다음 실행이 채운다. 첫 실행은 2026-10-15부터 채운다.

## 준비 (사용자가 한 번만)

서비스 계정 키는 비밀번호와 같아서 Claude가 만들거나 옮겨 넣지 않는다.

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트를 하나 만든다(이름 자유, 예: jikgwannyang).
2. 'API 및 서비스 → 라이브러리'에서 **Google Search Console API**를 사용 설정한다.
3. 'IAM 및 관리자 → 서비스 계정'에서 서비스 계정을 만든다. 역할은 주지 않아도 된다.
4. 만든 서비스 계정 → '키' 탭 → '키 추가 → 새 키 만들기 → JSON'. JSON 파일이 내려받아진다.
5. 서치콘솔 속성 `https://jikgwannyang.com/` → '설정 → 사용자 및 권한 → 사용자 추가'에 서비스 계정 이메일(`...@...iam.gserviceaccount.com`)을 **제한된 권한**으로 넣는다.
6. GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret. 이름 `GSC_SERVICE_ACCOUNT`, 값은 JSON 파일 내용 전체.
7. Actions 탭에서 'Record daily Search Console'을 'Run workflow'로 한 번 돌린다. 첫 실행이 10/15부터 채운다.
8. 내려받은 JSON 파일은 지운다.

## 쓰는 곳

- 주간 성과 판정(월요일)과 traffic-feedback 스킬은 서치콘솔 화면 대신 이 CSV를 먼저 본다.
- 화면에서만 보이는 것(색인 보고서, URL 검사)은 지금처럼 Claude in Chrome으로 본다.
