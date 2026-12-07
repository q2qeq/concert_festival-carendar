# 화제 공연(demand) 주간 갱신 로그

`krconcerts-demand-weekly` 스케줄 작업이 매주 Vercel Analytics(Production, Last 7 Days) 실측 방문자를 기준으로 추가하는 기록.
형식: `YYYY-MM-DD | 7일 방문자 {전체} | 상위: id1(n), id2(n), id3(n) | 부여: [...] | 해제: [...] | 현재 demand: [...] | 활성 고정: [...]`

2026-11-10 | 7일 방문자 637 | 상위: fujii-kaze-2027-01(151), 5-seconds-of-summer-2026-11(28), jujutsu-kaisen-in-concert-seoul-2026-11(19) | 부여: 없음(5SOS 28명으로 30명 기준 미달) | 해제: 없음 | 현재 demand: fujii-kaze-2027-01 | 활성 고정: kenshi-yonezu-ghost-incheon-2027-01(~11/20), yoasobi-korea-2027-04(~11/23) — 2개 동시 유효(코드는 featuredUntil이 가장 이른 kenshi만 인정, 교체 불필요)
2026-11-16 | 7일 방문자 638 | 상위: yuki-kuramoto-daegu-2026-12(24), 5-seconds-of-summer-2026-11(21), fujii-kaze-2027-01(20) | 부여: 없음(상위 3개 모두 30명 미달) | 해제: fujii-kaze-2027-01(20명, 기준 미달) | 현재 demand: 없음 | 활성 고정: kenshi-yonezu-ghost-incheon-2027-01(~11/20), yoasobi-korea-2027-04(~11/23) — 2개 동시 유효(코드는 이른 kenshi만 인정)
2026-11-23 | 7일 방문자 약 760(경로별 합계, 직전 7일 약 650) | 상위: yoasobi-korea-2027-04(50), wonderlivet-2026-11(42, 11/22 종료라 제외), 5-seconds-of-summer-2026-11(26) | 부여: yoasobi-korea-2027-04 | 해제: 없음 | 현재 demand: yoasobi-korea-2027-04 | 활성 고정: yoasobi-korea-2027-04(~11/30) (kenshi featuredUntil 11/20 만료로 삭제)
2026-11-30 | 7일 방문자 768(일별 방문자 합, 직전 7일 851) | 상위: shuttle-yuuri-live-seoul-2026-12(51), yoasobi-korea-2027-04(31), shuttle-maroon5-seoul-2027-01(28) | 부여: shuttle-yuuri-live-seoul-2026-12 (yoasobi는 유지) | 해제: 없음(Maroon 5는 28명으로 기준 미달, 원래 demand 없음) | 현재 demand: yoasobi-korea-2027-04, shuttle-yuuri-live-seoul-2026-12 | 활성 고정: yoasobi-korea-2027-04(~11/30, 오늘까지라 유지)
2026-12-07 | 7일 방문자 1195(Vercel 집계, 직전 7일 735) | 상위: shuttle-yuuri-live-seoul-2026-12(139, 12/6 종료라 제외), yoasobi-korea-2027-04(39), idolish7-seoul-2027-02(36) | 부여: idolish7-seoul-2027-02 (yoasobi는 유지) | 해제: shuttle-yuuri-live-seoul-2026-12(공연 종료) | 현재 demand: yoasobi-korea-2027-04, idolish7-seoul-2027-02 | 활성 고정: 없음(yoasobi featuredUntil 11/30 만료로 삭제) | yoasobi 3주 연속 demand - 교체 검토 필요
