import raw from '../data/events.json';

export interface EventSource {
  label: string;
  url: string;
}

// One day's worth of festival lineup. `date` is an ISO date when known; leave it
// unset (and use `label` instead) for a bucket of acts whose exact day hasn't been
// announced yet - never guess a date just to fill the field in.
export interface LineupDay {
  date?: string;
  label?: string;
  acts: string[];
}

// 한 상품 = label(이름) + price/variants(사이즈·색상 등 옵션) + note(추가 설명) +
// imageUrl(있으면 개별 사진) + url(개별 구매 링크, 없으면 이벤트의 mdUrl로 대체).
// 개별 사진은 벤더 페이지에서도 못 찾는 경우가 많다 - 그럴 땐 imageUrl을 비워두고
// 이벤트 레벨의 merchPhotoUrl(여러 상품이 한 번에 나온 사진)으로 대신한다.
export interface MerchItem {
  label: string;
  price?: string; // e.g. "66,000원" - 실제 공지된 가격만, 추측 금지
  variants?: string; // e.g. "오렌지/블루 2色", "S/M/L" - 실제 옵션만
  imageUrl?: string;
  url?: string;
  note?: string;
}

// A dated research/verification log entry, shown to readers as a timeline instead
// of buried inside `note`. This is also where "새 소식이 있었다" issue-tracking
// updates belong (lineup reveals, ticket opens, controversies, etc).
export interface UpdateLogEntry {
  date: string; // ISO date
  text: string;
  sourceUrl?: string;
}

// One vendor's purchase page for a show. Many shows sell through more than one
// vendor at once (e.g. 인터파크 + NOL티켓, or 예스24 + 멜론티켓) - list every real
// one found rather than picking a single "main" link. `vendor` is a short display
// name (e.g. "인터파크", "NOL티켓", "예스24", "멜론티켓", "티켓링크").
export interface TicketLink {
  vendor: string;
  url: string;
  note?: string; // e.g. "스탠딩 전용", "1차 선예매 종료, 일반예매만 가능"
}

// A promoter/fanclub-specific presale (선예매) window - membership presale, credit
// card presale, fanclub presale, etc. `howTo` should be concrete step-by-step
// guidance when the source gives it (which site, which login/membership is
// required, what day it opens) - never invented, only what's actually announced.
export interface PresaleInfo {
  title: string; // e.g. "위버스 팬클럽 선예매", "현대카드 선예매"
  detail: string; // what this presale is and who's eligible
  howTo?: string; // concrete steps to participate
  date?: string; // ISO date or a human label like "2026-09-01 오후 8시"
  url?: string;
}

// A setlist from a specific show - usually a previous stop on the same tour, or
// (when the Korea stop hasn't happened yet) the most recent tour leg elsewhere.
// Always tag which show it's from via `label`/`date`/`venue` so readers don't
// mistake it for a confirmed Korea setlist unless it explicitly is one.
export interface SetlistEntry {
  label: string; // e.g. "2026 도쿄돔 공연 셋리스트", "2025 월드투어 서울 공연"
  date?: string;
  venue?: string;
  songs: string[];
  sourceUrl?: string;
  note?: string; // e.g. "실제 세트리스트는 공연마다 조금씩 달라질 수 있어요"
}

// A notable YouTube video worth surfacing - a viral clip, an official live
// performance, a fancam of a previous tour stop. `videoId` is the raw 11-char
// YouTube id (extracted from the URL at data-entry time) so the page can embed it
// directly without parsing at render time.
export interface YoutubeVideo {
  title: string;
  videoId: string;
  note?: string;
  sourceUrl?: string; // the original watch URL, for the "출처" line
}

// 공연 상세의 '대표곡' 칸. 아티스트·음반사 공식 채널(또는 YouTube '- Topic' 채널) 영상만 넣는다.
// kind: signature는 타이업·차트·수상처럼 대표곡이라 할 근거를 실제 페이지에서 확인한 곡, pick은 '먼저 들어볼 곡'.
export interface SignatureSong {
  title: string;
  videoId: string;
  channel: string;
  kind: 'signature' | 'pick';
  reason?: string; // 해요체 한 문장, 확인한 사실만
  reasonSource?: { label: string; url: string };
  checkedAt: string; // YYYY-MM-DD
  // 3D 시야 공연 모드에서 응원봉·조명을 곡에 맞추는 값(화면에 글자로 나오지 않는다). bpm = 분당 박 수, beatAt = 영상에서 첫 박이 나오는 초(모르면 비운다)
  bpm?: number;
  beatAt?: number;
}

// 목록 카드의 매진·판매 종료 표시. 상태는 바뀔 수 있어서 확인한 날짜를 항상 같이 보여 준다.
export function saleBadge(e: { saleState?: string; saleCheckedAt?: string; status?: string }): string | null {
  const label = e.saleState === 'soldout' ? '매진' : e.saleState === 'closed' ? '판매 종료' : null;
  if (!label || !e.saleCheckedAt || (e.status ?? 'scheduled') !== 'scheduled') return null;
  const [, m, d] = e.saleCheckedAt.split('-').map(Number);
  return `${label} · ${m}/${d} 확인`;
}

// A shuttle bus service to/from a venue - usually a paid app-booking service run
// by a third-party operator (buses to festivals at remote venues like 자라섬,
// KINTEX, 인천 등) rather than the promoter itself. Only include real, currently
// bookable services found on the event's official site/notice - never a generic
// "보통 셔틀이 있어요" guess, and never invent an app/operator name.
export interface ShuttleBusInfo {
  operator: string; // e.g. "타고가campus", "waybus", "대성고속 전세버스"
  appName?: string; // booking app/platform name, if different from operator
  url?: string; // booking link
  routes?: string[]; // e.g. ["서울(잠실) ↔ 자라섬", "홍대 ↔ 인천 파라다이스시티"]
  state?: '예약 가능' | '일부 매진' | '매진' | '수요조사 중' | '미확정'; // 확인한 날의 예약 상태. 모르면 비운다
  rows?: { label: string; value: string }[]; // 요금·정류장·간격처럼 항목으로 보여 줄 것(문장 말고 짧게)
  checkedAt?: string; // YYYY-MM-DD, state·rows를 확인한 날
  note?: string; // 항목으로 나눌 수 없는 조건만. 화면에 나온다.
  scanNote?: string; // 셔틀 스캔의 확인 기록. 화면에 나오지 않는다.
}

// A real, sourced fan-chant/응원법("cheer guide") reference for this show - an
// officially published 콜 가이드/응원법 (agency/promoter PDF or image), or a
// well-known, credited fan-made guide. Only ever added when a real link exists
// (same sourcing bar as SetlistEntry/PresaleInfo) - the generic search links in
// FanChantGuide.astro cover every other case without needing curated data.
export interface FanChantGuideEntry {
  title: string; // e.g. "위버스 공식 응원법 가이드", "이번 투어 콜 가이드 (팬 제작)"
  url: string;
  note?: string;
}

// Editorial call on which lineup act is generating the most buzz right now for a
// festival - grounded in a real, citable signal (a promoter's own "메인
// 헤드라이너" billing, a genuine news/화제성 spike, a sold-out previous stop),
// never a guess dressed up as fact. `act` should match a string in
// `lineup`/`lineupByDay` exactly so the lineup list can visually flag it.
// Leave unset for most festivals - most should stay unset until a real signal
// is found (same convention as ticketingDifficulty/crowdOutlook).
export interface FestivalHighlightAct {
  act: string;
  reason: string; // short, sourced note on why this act is the pick
  sourceUrl?: string;
}

// A single earlier real-world edition of a recurring event (annual festival, tour
// series, etc.), used to build a "지난 회차와 비교" section. Only include editions
// with at least one verified real data point (attendance, lineup, or a notable
// change) - never guess or interpolate a past year's numbers just to fill the
// field in. `year` is a display label (usually the year, optionally with an
// edition number) rather than a strict ISO value since sources cite these
// inconsistently (e.g. "2025", "2025 (2회)").
export interface PreviousEdition {
  year: string;
  label?: string; // edition number/name if known, e.g. "1회", "22회"
  date?: string;
  venue?: string;
  // Verified attendance figure only - prefer an official/government count (e.g.
  // KOPIS) over a promoter's rounded press-release number when both exist, and
  // note the discrepancy in `attendanceNote` rather than picking one silently.
  attendance?: number;
  attendanceNote?: string;
  // Notable acts from that edition, real only - not the full lineup unless it's
  // short enough to be meaningful at a glance.
  lineupHighlights?: string[];
  scaleNote?: string; // e.g. "라인업 42팀, 이틀간 진행"
  sourceUrl?: string;
}

// A short, honest read on how this edition's lineup/scale compares to the most
// recent previous one, and what that might reasonably mean for turnout. This is
// commentary grounded in `previousEditions` + this year's own lineup/venue data -
// never a hard number prediction, and never invented beyond what the cited
// comparison actually supports. Frame it as "~일 가능성이 있다/높다" rather than a
// guaranteed outcome. Most useful for festivals whose lineup changes year to year
// (university festivals especially - a stronger/weaker lineup than last year is a
// genuine, citable reason to expect more or less crowd).
export interface CrowdOutlook {
  text: string;
  basis?: string; // e.g. "라인업 규모 유지 + 화제성 있는 신규 팀 추가"
}

export interface ConcertEvent {
  id: string;
  artist: string;
  // 검색에서 쓰이는 다른 표기(띄어쓰기·철자 변형). 한글 이름의 붙여 쓴 표기는
  // artistAliases()가 자동으로 만들고, 여기에는 자동으로 못 만드는 것만 직접 적는다.
  aliases?: string[];
  titleName?: string; // 페이지 제목에만 쓰는 짧은 이름(artist에 투어명까지 길게 들어간 경우)
  // 사람이 공연마다 따로 쓴 검색 제목·설명(2026-12-03). 틀로 찍지 않고, 그 공연의 화제(뉴스·블로그에서 많이 나온 말)를 앞세운다.
  // 쓰는 규칙과 겹침 검사는 npm run audit:events. 페이지에 있는 사실만 쓴다. 공연 단계가 바뀌면 다시 쓴다.
  seoTitle?: string;
  // 공연 목록의 '노을이 추천' 칸(2026-12-04). 월요일 인기 공연 작업이 매주 고르고 다시 쓴다.
  // text: 눈길을 끄는 짧은 한 줄, why: 추천 이유 한 줄, name: 이름 줄에 쓸 짧은 이름(공연명이 길 때),
  // rank: 1·2는 목록 사이 큰 카드, 3~6은 맨 위 추천 칸. 사실은 공연 페이지에 이미 있는 것만 쓴다.
  promo?: { text: string; why?: string; name?: string; rank: number; writtenAt: string };
  seoDescription?: string;
  seoWrittenAt?: string; // YYYY-MM-DD
  // 공연장 3D 시야용 무대 배치(2026-12-16). 예매처 좌석 배치도를 열어 확인한 것만 적는다.
  // stage: 본무대가 있는 쪽 블록(A·B·C·D, 배치도 기준) 또는 center(플로어 한가운데 360도 무대).
  // tierNames: 예매처가 부르는 층 이름(공식 배치도의 2층·3층을 '1층·2층'으로 부르는 공연이 많다).
  stageLayout?: {
    stage: string;
    thrust: boolean;
    floor: 'standing' | 'seated';
    tierNames?: [string, string];
    // 가격 등급(2026-12-17): 구역(·열 범위)별 등급. price는 prices의 label. floor면 플로어 전체가 그 등급.
    // 배치도에 없는 구역은 미판매로 본다. from·to는 구역 깊이 비율(0 = 앞 가장자리, 1 = 뒤, 그림에서 어림).
    grades?: { name: string; price: string; floor?: boolean; floorRange?: [number, number]; floorRects?: [number, number, number, number][]; bands: { sections: (number | string)[]; from?: number; to?: number }[] }[]; // 구역 번호 또는 이름(A1 등)
    gradesNote?: string;
    source: { label: string; url: string };
    checkedAt: string;
  };
  tieUpCheckedAt?: string; // YYYY-MM-DD. J-POP 애니·드라마 타이업을 확인한 날(화면엔 안 나옴, events:gaps가 씀)
  genre: string;
  venue: string;
  city: string;
  startDate: string; // ISO yyyy-mm-dd
  endDate: string;
  ticketUrl?: string; // legacy single-vendor field - kept for back-compat, prefer ticketLinks
  // All real vendor pages selling this show. Prefer this over `ticketUrl` for any
  // show sold through more than one vendor. events/[id].astro merges both fields
  // (ticketLinks first, then ticketUrl if its URL isn't already listed) so old
  // entries keep working without edits.
  ticketLinks?: TicketLink[];
  officialUrl?: string; // artist/tour official site or promoter's official event page
  mdUrl?: string; // official merch/goods store, only when a real one was found
  // Known official promoter/artist SNS account(s) for this show - only set
  // when a specific account was actually found and verified (e.g. while
  // researching a ticket-open or operating-hours notice). Used to scope the
  // bounded, on-demand MD/운영공지 SNS check to "the one known account for this
  // event", never a general sweep - see the "Standing policy: on-demand
  // social-media checks" note in project memory. Do not add an unverified
  // guess just to populate this field.
  officialSns?: { label: string; url: string }[];
  fanclubUrl?: string; // official fan club page, mostly relevant for K-pop/J-pop acts
  // Official poster image URL. For KOPIS-sourced domestic events this can be filled
  // automatically (scripts/fetch-kopis.mjs calls KOPIS's detail API, a legit gov
  // open-data source). For hand-entered international tours, only set this from a
  // real official source and prefer linking over rehosting — never generated,
  // scraped from an unofficial site, or fabricated.
  posterUrl?: string;
  // Original remote URL the poster was downloaded from (ticket vendor /
  // news CDN), kept for provenance after scripts/cache-posters.mjs
  // rewrites posterUrl to a self-hosted /posters/<id>.webp path.
  posterSourceUrl?: string;
  // Headliner/confirmed-artist list, flat (no per-day breakdown known/needed).
  // Prefer `lineupByDay` when the festival spans multiple days with different
  // acts each day - events/[id].astro falls back to this field wrapped as a
  // single group when `lineupByDay` isn't set.
  lineup?: string[];
  // Per-day lineup breakdown. Use this whenever official sources confirm which
  // acts play which day. A bucket with no confirmed date yet (rest of the lineup,
  // TBA) should omit `date` and use `label` instead - never invent a date.
  lineupByDay?: LineupDay[];
  // A specific start time / running time detail worth surfacing on its own
  // (e.g. "16:30 시작, 관람 시간 약 270분"), separate from the date range.
  schedule?: string;
  // Short, essential caveats only (e.g. "공식 홈페이지 없음 — 아래는 공식 인스타그램").
  // Long research reasoning belongs in `updates` instead, and citations in `sources`.
  note?: string;
  description?: string;
  // Researched trivia/context that makes the event worth reading about, not just
  // attending - history, scale, why a lineup choice is notable, practical tips.
  // Always sourced from real reporting; never invented. Write these with personality
  // (직관냥's voice) - a punchy hook or a "왜 화제인지" angle reads better than a flat
  // fact statement, as long as the underlying claim stays accurate and sourced.
  funFacts?: string[];
  // Official merch/goods info, only when a real product photo/listing was found.
  // Leave unset (not a placeholder) when nothing official has been announced yet.
  merch?: MerchItem[];
  // 여러 굿즈가 한 번에 나온 사진(부스컷/전체 상품컷) - 개별 상품 사진 하나하나
  // 찾기 어려울 때 이걸 우선 노출한다. 실제로 찾은 공식/보도 사진에만 채운다.
  merchPhotoUrl?: string;
  // Promoter/fanclub/card-company presale windows, only when a real announced
  // presale process exists - never invented on the assumption "there's probably one".
  presale?: PresaleInfo[];
  // Past-tour setlists worth showing readers (see SetlistEntry for sourcing rules).
  setlists?: SetlistEntry[];
  // Notable YouTube videos (official live clips, viral fancams) - see YoutubeVideo.
  youtubeVideos?: YoutubeVideo[];
  signatureSong?: SignatureSong | null; // null = 여러 팀 공연이라 넣지 않음(events:gaps가 다시 묻지 않음)
  // Dated timeline of what's changed or been confirmed since the event was first
  // published - lineup reveals, ticket opens, notable news. Renders as a visible
  // "최근 업데이트" log so readers have a reason to check back on this page.
  updates?: UpdateLogEntry[];
  // 정기 작업의 확인 기록(못 찾음·변화 없음 등). 화면에 나오지 않는다.
  watchLog?: UpdateLogEntry[];
  // Citations for the research above. Rendered in small print at the very bottom
  // of the page, separate from the reader-facing content.
  sources?: EventSource[];
  // Absent/undefined is treated as 'scheduled'. Set when a show's status changes
  // after it was first published (e.g. a postponement announced in the news, not
  // something the KOPIS auto-fetch pipeline can detect on its own).
  status?: 'scheduled' | 'postponed' | 'cancelled';
  // True when tickets aren't on sale yet but the show/tour has been officially
  // announced (a "티켓오픈 예정" listing). Lets the homepage/card surface these
  // separately from shows that are already on sale. Leave unset once ticketing
  // opens (or set it to false and add the real ticketLinks instead).
  ticketingAnnounced?: boolean;
  // Human-readable ticket-open date/time when known ahead of the actual open
  // (e.g. "2026-09-01 오후 8시 (예정)"). Only for shows with ticketingAnnounced.
  ticketOpenDate?: string;
  // Machine-readable ISO 8601 version of the same ticket-open moment (e.g.
  // "2026-10-07T12:00:00+09:00"), only set when the source notice states an exact
  // time. Powers the "티켓팅 시계로 준비하기" link on the event page (links to
  // /ticketing-clock/#open=...&artist=... for a synced countdown) - purely
  // additive, ticketOpenDate above still carries the human-readable label.
  ticketOpenAt?: string;
  // 선예매·일반예매처럼 오픈이 여러 단계일 때 단계별 시각 (공식 공지에 시각이 나온 것만).
  // 있으면 빌드 시 ticketOpenAt을 "다음 단계" 시각으로 맞춘다 - 아래 events 로딩부 참고.
  ticketOpens?: TicketOpenStage[];
  // 등급별 티켓 정가(원). 예매처 상품 페이지에서 확인한 것만 넣고, 확인 날짜와 출처를 같이 적는다.
  // 공연 페이지의 '티켓 가격' 표(PriceBox)와 구조화 데이터의 가격 범위에 쓰인다.
  prices?: { label: string; price: number }[];
  pricesCheckedAt?: string; // YYYY-MM-DD
  // 예매처 상품 페이지를 실제로 열어 확인한 판매 상태(2026-11-18). 추측으로 넣지 않는다.
  //   upcoming: 오픈 예정 · open: 예매 가능 · soldout: 전 회차·전 등급 잔여 0 · closed: 판매 종료
  // 글을 취켓팅으로 바꾸기 전에 확인하고 saleCheckedAt(확인한 날)과 같이 적는다(npm run posts:cancel 이 읽는다).
  saleState?: 'upcoming' | 'open' | 'soldout' | 'closed';
  saleCheckedAt?: string; // YYYY-MM-DD
  pricesSource?: { label: string; url: string };
  // 관람 조건(2026-11-19). 예매처 상품 페이지·공식 공지를 실제로 열어 확인한 것만 넣고 확인 날짜와 출처를 같이 적는다.
  // startTime·runningTime·age는 첫 화면 날짜 아래에, items는 가격표 위 '예매 전 확인' 표(EventFacts)에 나온다.
  // startTime은 "오후 7시 30분"처럼 적는다(화면에서 "시작"을 붙인다). 날짜마다 시각이 다르면 비워 두고 items에 적는다.
  facts?: {
    startTime?: string;
    runningTime?: string;
    age?: string;
    // 값이 하나면 value, 조건이 여럿이면 rows(시점·대상별 값)로 나눠 적는다. note는 쪼개면 오해가 생기는 조건만.
    // until(YYYY-MM-DD, 포함)이 있으면 그날이 지나면 숨긴다(할인 기한·배송 마감처럼 지나면 쓸모없는 항목).
    items?: { label: string; value?: string; rows?: { label: string; value: string }[]; note?: string; until?: string }[];
    checkedAt: string; // YYYY-MM-DD
    source: { label: string; url: string };
  };
  // Editorial judgment on how hard tickets are to get, grounded in a real,
  // citable signal (e.g. a past/this-year sale selling out immediately, a
  // small venue vs a huge-demand artist). This is commentary, like
  // crowdOutlook - never a guess dressed up as fact. Leave unset (the badge
  // just doesn't render) unless there's a real basis; most shows should stay
  // unset. 'hard' = 피켓팅 (brutal), 'normal' = 무난, 'easy' = 현장에서도
  // 구할 수 있을 정도로 여유 있음.
  ticketingDifficulty?: 'hard' | 'normal' | 'easy';
  // 실제 수요가 확인된 공연만 'high' - 근거는 Vercel Analytics 주간 방문자 상위, 매진/선예매 경쟁 보도 등
  // 실측 신호가 있을 때만 (추측 금지). 홈 "화제 공연" 노출과 상세 페이지 관련 공연 추천 가중치에 쓰인다.
  demand?: 'high';
  // 사이트에 처음 올린 날(KST, yyyy-mm-dd). 신규 배지·홈 '이번 주 새로 추가'·신규 공연 배너가 이 값으로 7일간 동작한다.
  // 값이 없는 기존 공연은 신규로 취급하지 않는다. 새 공연을 추가할 때만 채운다.
  addedAt?: string;
  // 값이 있으면 addedAt 7일 안에 사이트 상단 배너로 알린다(한 줄 문구). 화제성 큰 신규 공연에만 쓴다.
  promoBanner?: string;
  // 랜딩 스포트라이트 편집 고정. 이 날짜(YYYY-MM-DD, 포함)까지만 상위에 노출되고 지나면 자동 해제된다.
  featuredUntil?: string;
  // Official/known shuttle bus services to the venue. Mostly relevant for festivals
  // at remote or hard-to-reach venues (자라섬, KINTEX, 파라다이스시티 등) - see
  // ShuttleBusInfo for sourcing rules. Rendered next to VenueInfoBox.
  shuttleBus?: ShuttleBusInfo[];
  // Real prior editions of this same event/series, oldest-first or any order -
  // events/[id].astro sorts by `year` for display. Leave unset for a first-time
  // event; see PreviousEdition for sourcing rules.
  previousEditions?: PreviousEdition[];
  // Optional editorial read on expected turnout vs the most recent previous
  // edition - see CrowdOutlook. Only set when previousEditions has real data to
  // ground it in.
  crowdOutlook?: CrowdOutlook;
  // Real, sourced fan-chant/응원법 guide(s) for this show - see FanChantGuideEntry.
  // Leave unset for the vast majority of events; FanChantGuide.astro always
  // renders its own generic search links regardless of whether this is set.
  fanChantGuide?: FanChantGuideEntry[];
  // ISO date (yyyy-mm-dd) of the last time a real fan-chant/응원법 guide was
  // actively searched for this event - set by the fanchant-watch routine (see
  // scripts/fanchant-watch-list.mjs). Only meaningful while `fanChantGuide` is
  // still empty; stop updating once it has real data. Mirrors merchCheckedAt/
  // enrichmentCheckedAt.
  fanChantGuideCheckedAt?: string;
  // Real, sourced picks for "지금 가장 화제인" acts in this festival's lineup -
  // see FestivalHighlightAct for sourcing rules. Leave unset for the vast
  // majority of festivals.
  festivalHighlight?: FestivalHighlightAct[];
  // ISO date (yyyy-mm-dd) of the last time MD/굿즈 info was actively checked
  // for this event (notice page + web search, and the known SNS account if
  // within the D-30 window) - set by the merch-watch routine. Lets it skip
  // re-checking the same event same-day and shows how stale the last check
  // is. Only meaningful while `merch` is still empty; stop updating once
  // `merch` has real data.
  merchCheckedAt?: string;
  // ISO date (yyyy-mm-dd) of the last time the enrichment routine actively
  // researched this event for the baseline narrative fields (description/
  // funFacts/sources, and posterUrl when findable) - set by the enrichment
  // routine (see scripts/enrichment-watch-list.mjs) whether or not it found
  // anything, so a genuinely-empty result isn't re-researched every single
  // pass. Only meaningful while `description` is still empty; stop updating
  // once the baseline fields have real data.
  enrichmentCheckedAt?: string;
  // ISO date (yyyy-mm-dd) of the last time this show was actively checked for
  // additional real ticket vendors beyond what's already listed (ticketLinks/
  // ticketUrl) - set by the ticket-vendor-watch routine (see
  // scripts/ticket-vendor-watch-list.mjs). This is a periodic re-check, not a
  // one-time gap fill: a show can go from one vendor to several as ticketing
  // rolls out over time, so keep updating this even after ticketLinks has
  // data - never invent a vendor that wasn't actually found selling the show.
  ticketLinksCheckedAt?: string;
}

export interface TicketOpenStage {
  label: string; // "위버스 선예매", "일반예매"
  at: string; // ISO (+09:00)
  until?: string; // 선예매처럼 끝나는 시각이 공지된 경우
}

// 공연의 티켓오픈 단계 목록 (시각 순). ticketOpens가 없으면 ticketOpenAt 하나를 단계로 본다.
export function ticketOpenStages(e: ConcertEvent): TicketOpenStage[] {
  if (e.ticketOpens && e.ticketOpens.length > 0) {
    return e.ticketOpens.slice().sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }
  return e.ticketOpenAt ? [{ label: '티켓 오픈', at: e.ticketOpenAt }] : [];
}

// 아직 안 지난 단계(오픈 후 1시간까지는 "막 열림"으로 포함)가 하나라도 있는지.
export function hasUpcomingOpen(e: ConcertEvent, nowMs = Date.now()): boolean {
  return ticketOpenStages(e).some((s) => new Date(s.at).getTime() >= nowMs - 3600_000);
}

// 단계가 여러 개면 ticketOpenAt을 빌드 시점의 "다음 단계"로 맞춘다. 그래야 홈·티켓오픈
// 일정·캘린더처럼 ticketOpenAt 하나만 보는 기존 화면도 지난 선예매 대신 다음 오픈을 보여준다.
function withNextStage(e: ConcertEvent, nowMs: number): ConcertEvent {
  if (!e.ticketOpens || e.ticketOpens.length === 0) return e;
  const stages = ticketOpenStages(e);
  const next = stages.find((s) => new Date(s.at).getTime() >= nowMs - 3600_000) ?? stages[stages.length - 1];
  return { ...e, ticketOpenAt: next.at };
}

export const events: ConcertEvent[] = (raw as ConcertEvent[]).map((e) => withNextStage(e, Date.now()));

// 오늘 날짜는 한국 시간으로 센다. Vercel 빌드는 UTC라 toISOString()을 쓰면 오전 9시 전 빌드에서
// 어제 끝난 공연이 '다가오는 공연'에 남았다(2026-12-06 발견).
export function kstToday(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function sortedEvents(): ConcertEvent[] {
  return events.slice().sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function upcomingEvents(fromISO?: string): ConcertEvent[] {
  const from = fromISO ?? kstToday();
  return sortedEvents().filter((e) => e.endDate >= from);
}

export function pastEvents(fromISO?: string): ConcertEvent[] {
  const from = fromISO ?? kstToday();
  return sortedEvents().filter((e) => e.endDate < from);
}

export function allGenres(): string[] {
  return Array.from(new Set(events.map((e) => e.genre))).sort();
}

// URL-safe slugs for genre tag pages (/tag/[slug]). Explicit map (rather than a
// generic transliterator) since there are only a handful of real genres and a
// hand-picked English slug reads better in a URL than an auto-romanized one.
// Falls back to a lowercased/encoded version of the raw genre for anything new
// that shows up before this map is updated, so a new KOPIS genre never 404s.
const GENRE_SLUG_MAP: Record<string, string> = {
  'J-POP': 'jpop',
  '페스티벌': 'festival',
  '가요': 'kayo',
  '팝': 'pop',
  '팝/락': 'pop-rock',
  '팝/힙합': 'pop-hiphop',
  '재즈/내한': 'jazz',
  '클래식': 'classical',
  '버라이어티': 'variety',
  '애니메이션': 'anime',
};
const SLUG_TO_GENRE: Record<string, string> = Object.fromEntries(
  Object.entries(GENRE_SLUG_MAP).map(([genre, slug]) => [slug, genre])
);

export function genreSlug(genre: string): string {
  return GENRE_SLUG_MAP[genre] ?? encodeURIComponent(genre.toLowerCase());
}

export function genreFromSlug(slug: string): string | undefined {
  return SLUG_TO_GENRE[slug] ?? events.find((e) => genreSlug(e.genre) === slug)?.genre;
}

export function allCities(): string[] {
  const counts = new Map<string, number>();
  for (const e of events) counts.set(e.city, (counts.get(e.city) ?? 0) + 1);
  // Most events first (bigger cities/venues surface first), alphabetical as tiebreak.
  return Array.from(counts.keys()).sort(
    (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b, 'ko')
  );
}

export function monthLabel(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
}

// Normalizes an event's lineup into day-grouped form for rendering, whether the
// data came in as `lineupByDay` (preferred) or a flat `lineup` array (fallback,
// wrapped as a single unlabeled group).
export function festivalLineupDays(event: ConcertEvent): LineupDay[] {
  if (event.lineupByDay && event.lineupByDay.length > 0) return event.lineupByDay;
  if (event.lineup && event.lineup.length > 0) return [{ acts: event.lineup }];
  return [];
}

// Most recent update date for an event, or null. Used to surface a "최근 업데이트"
// signal on list cards so returning readers can spot pages with fresh news.
export function latestUpdateISO(event: ConcertEvent): string | null {
  if (!event.updates || event.updates.length === 0) return null;
  return event.updates.reduce((max, u) => (u.date > max ? u.date : max), event.updates[0].date);
}

// True when an event's most recent update happened within `days` days of `fromISO`
// (defaults to today). Drives the "업데이트" badge on EventCard.
export function hasRecentUpdate(event: ConcertEvent, days = 7, fromISO?: string): boolean {
  const latest = latestUpdateISO(event);
  if (!latest) return false;
  const from = fromISO ? new Date(fromISO + 'T00:00:00') : new Date();
  const latestDate = new Date(latest + 'T00:00:00');
  const diffDays = Math.floor((from.getTime() - latestDate.getTime()) / 86400000);
  return diffDays >= 0 && diffDays <= days;
}

// Merges `ticketLinks` and the legacy `ticketUrl` into one de-duplicated list, so
// every page can just call this instead of re-implementing the merge/fallback.
export function allTicketLinks(event: ConcertEvent): TicketLink[] {
  const links: TicketLink[] = event.ticketLinks ? event.ticketLinks.slice() : [];
  if (event.ticketUrl && !links.some((l) => l.url === event.ticketUrl)) {
    links.push({ vendor: '티켓 예매', url: event.ticketUrl });
  }
  return links;
}

// Whether an event has at least one working way to buy tickets right now (used by
// EventCard's "예매 가능" tag and anywhere else that used to just check ticketUrl).
export const TICKETING_DIFFICULTY_LABEL: Record<'hard' | 'normal' | 'easy', string> = {
  hard: '피켓팅',
  normal: '무난',
  easy: '현장발권 가능',
};

export function hasTicketsOnSale(event: ConcertEvent): boolean {
  return allTicketLinks(event).length > 0;
}

// Which lineup acts (if any) are flagged as this festival's real, sourced
// "지금 화제인" pick(s) - see FestivalHighlightAct. Returns a Set for O(1)
// lookup while rendering the lineup list.
export function festivalHighlightSet(event: ConcertEvent): Set<string> {
  return new Set((event.festivalHighlight ?? []).map((h) => h.act));
}

// Whether this show is "화제" (buzzing) enough to earn extra visual emphasis on
// cards/rails. Deliberately reuses signals that are already editorially
// grounded elsewhere on the page (a real 피케팅-difficulty call, or a sourced
// festivalHighlight pick) instead of introducing a brand-new unsourced flag -
// see ticketingDifficulty/FestivalHighlightAct for the sourcing bar each one
// has to clear before it's ever set.
export function isBuzzing(event: ConcertEvent): boolean {
  return (
    event.ticketingDifficulty === 'hard' ||
    event.demand === 'high' ||
    (event.festivalHighlight?.length ?? 0) > 0
  );
}

// True when we have at least one verified prior edition to compare against.
export function hasPreviousEditions(event: ConcertEvent): boolean {
  return !!(event.previousEditions && event.previousEditions.length > 0);
}

// Previous editions sorted oldest-first by `year` (lexicographic - fine since
// these are always "YYYY" or "YYYY..." style labels).
export function sortedPreviousEditions(event: ConcertEvent): PreviousEdition[] {
  return (event.previousEditions ?? []).slice().sort((a, b) => a.year.localeCompare(b.year));
}

// Simple attendance-trend read across editions with a verified attendance
// figure (needs at least 2 such editions). +-10% counts as flat so small
// year-to-year noise doesn't get overstated as growth/decline.
export function attendanceTrend(event: ConcertEvent): 'growing' | 'shrinking' | 'flat' | null {
  const withAttendance = sortedPreviousEditions(event).filter((e) => typeof e.attendance === 'number');
  if (withAttendance.length < 2) return null;
  const first = withAttendance[0].attendance as number;
  const last = withAttendance[withAttendance.length - 1].attendance as number;
  if (last > first * 1.1) return 'growing';
  if (last < first * 0.9) return 'shrinking';
  return 'flat';
}

// Curated "hot picks" for the homepage hero/gallery - not just the soonest
// shows, but the ones worth spotlighting right now. Scores in favour of
// brutal-demand shows (ticketingDifficulty 'hard'), shows with fresh news,
// and shows already on sale, then breaks ties by how soon the show is.
// Requires a poster (nothing to show in a poster gallery without one), so a
// well-researched-but-unposterred event never takes a slot it can't render.
// 오늘(from) 기준 ticketOpenAt까지 남은 일수. 이미 열렸거나 시각 정보가 없으면 null.
function daysUntilTicketOpen(e: ConcertEvent, from: string): number | null {
  if (!e.ticketOpenAt) return null;
  const diff = (new Date(e.ticketOpenAt).getTime() - new Date(from + 'T00:00:00+09:00').getTime()) / 86400000;
  return diff >= 0 ? Math.floor(diff) : null;
}

export function ticketOpenInDays(e: ConcertEvent, fromISO?: string): number | null {
  return daysUntilTicketOpen(e, fromISO ?? kstToday());
}

// 트래픽이 몰리는 건 "검증된 수요 + 티켓오픈 임박" 공연이다 (2026-11 Vercel Analytics:
// 후지이 카제 상세가 주간 1위). 그래서 포스터가 아직 없어도 오픈 임박 공연은 노출한다.
export function spotlightEvents(limit = 4, fromISO?: string, posterOnly = false): ConcertEvent[] {
  const from = fromISO ?? kstToday();
  const daysTo = (e: ConcertEvent) =>
    Math.floor((new Date(e.startDate + 'T00:00:00').getTime() - new Date(from + 'T00:00:00').getTime()) / 86400000);
  // 편집 고정은 동시에 1개만 인정한다(가장 먼저 만료되는 것) - 하나가 계속 독점하지 않게.
  const activePins = upcomingEvents(from)
    .filter((e) => e.featuredUntil && e.featuredUntil >= from)
    .sort((a, b) => (a.featuredUntil as string).localeCompare(b.featuredUntil as string));
  const pinnedId = activePins[0]?.id;
  const pool = upcomingEvents(from).filter((e) => {
    if ((e.status ?? 'scheduled') !== 'scheduled') return false;
    if (posterOnly && !e.posterUrl) return false;
    // 신호(수요·고정·티켓오픈 임박) 없이 공연이 150일 넘게 남았으면 랜딩 후보에서 제외
    const open = daysUntilTicketOpen(e, from);
    const signal = e.demand === 'high' || e.id === pinnedId || (open !== null && open <= 14);
    return signal || daysTo(e) <= 150;
  });
  function score(e: ConcertEvent): number {
    let s = 0;
    if (e.ticketingDifficulty === 'hard') s -= 100;
    if (e.demand === 'high') s -= 120;
    if (e.id === pinnedId) s -= 100;
    const open = daysUntilTicketOpen(e, from);
    if (open !== null && open <= 14) s -= 80 - open * 3; // 오픈이 가까울수록 앞으로
    if (hasRecentUpdate(e, 7, from)) s -= 20;
    if (hasTicketsOnSale(e)) s -= 10;
    if (!e.posterUrl) s += 15; // 포스터 있는 카드가 더 잘 눌리므로 동점일 때만 뒤로
    const days = Math.max(
      0,
      Math.floor(
        (new Date(e.startDate + 'T00:00:00').getTime() - new Date(from + 'T00:00:00').getTime()) /
          86400000
      )
    );
    s += days * 0.1;
    return s;
  }
  // 포스터 없는 카드가 화제 영역을 채우면 휑해 보여서 최대 2개까지만 허용한다.
  const MAX_NO_POSTER = 2;
  const out: ConcertEvent[] = [];
  let noPoster = 0;
  for (const e of pool.slice().sort((a, b) => score(a) - score(b))) {
    if (!e.posterUrl) {
      if (noPoster >= MAX_NO_POSTER) continue;
      noPoster++;
    }
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

export function relatedEvents(event: ConcertEvent, limit = 4, fromISO?: string): ConcertEvent[] {
  const from = fromISO ?? kstToday();
  const pool = events.filter((e) => e.id !== event.id && (e.status ?? 'scheduled') !== 'cancelled');
  function score(e: ConcertEvent): number {
    let s = 0;
    if (e.venue === event.venue) s -= 100;
    if (e.genre === event.genre) s -= 40;
    if (e.city === event.city) s -= 10;
    if (e.demand === 'high' || e.ticketingDifficulty === 'hard') s -= 60; // 검색 유입 방문자를 화제 공연으로 연결
    const open = daysUntilTicketOpen(e, from);
    if (open !== null && open <= 14) s -= 30;
    if (e.startDate < from) s += 1000; // heavily deprioritize (but don't exclude) past shows
    const daysDiff =
      Math.abs(
        new Date(e.startDate + 'T00:00:00').getTime() - new Date(event.startDate + 'T00:00:00').getTime()
      ) / 86400000;
    s += daysDiff * 0.01;
    return s;
  }
  return pool
    .slice()
    .sort((a, b) => score(a) - score(b))
    .slice(0, limit);
}

// ── 이탈률 개선용 헬퍼 (2026-11-02) ─────────────────────────────────────────
// 티켓팅 시계 / 공연 상세 "다음 행동" / 내 찜(/my) 에서 같이 쓴다.

// 아직 오픈 전(또는 오픈 직후 1시간 이내)인 티켓오픈 일정, 가까운 순.
// ticketOpenAt이 실제로 확인된 공연만 대상 - 없는 시각을 지어내지 않는다.
export function upcomingTicketOpens(limit = 8, nowMs = Date.now()): ConcertEvent[] {
  return events
    .filter((e) => e.ticketOpenAt && (e.status ?? 'scheduled') === 'scheduled' && e.endDate >= new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10))
    .filter((e) => new Date(e.ticketOpenAt as string).getTime() >= nowMs - 3600_000)
    .sort((a, b) => new Date(a.ticketOpenAt as string).getTime() - new Date(b.ticketOpenAt as string).getTime())
    .slice(0, limit);
}

// 오픈 단계 단위 목록 (선예매·일반예매를 각각 한 줄로), 가까운 순.
// firstOnly: 선예매·일반예매처럼 나눠 여는 공연은 가장 가까운 단계 한 줄만 둔다(첫 화면 시간표, 2026-12-03 사용자 결정)
export function upcomingOpenStages(limit = 60, nowMs = Date.now(), firstOnly = false): { event: ConcertEvent; stage: TicketOpenStage; multi: boolean }[] {
  const today = new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10);
  const seen = new Set<string>();
  return events
    .filter((e) => (e.status ?? 'scheduled') === 'scheduled' && e.endDate >= today)
    .flatMap((e) => {
      const stages = ticketOpenStages(e);
      return stages.map((stage) => ({ event: e, stage, multi: stages.length > 1 }));
    })
    .filter(({ stage }) => new Date(stage.at).getTime() >= nowMs - 3600_000)
    .sort((a, b) => new Date(a.stage.at).getTime() - new Date(b.stage.at).getTime())
    .filter(({ event }) => !firstOnly || (!seen.has(event.id) && !!seen.add(event.id)))
    .slice(0, limit);
}

// 지금 예매 링크가 있는 공연 중 공연일이 가까운 순 (아직 안 끝난 것만).
export function onSaleEvents(limit = 6, fromISO?: string): ConcertEvent[] {
  const from = fromISO ?? kstToday();
  return events
    .filter((e) => e.endDate >= from && (e.status ?? 'scheduled') === 'scheduled' && hasTicketsOnSale(e))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, limit);
}

// 공연 상세 하단 "다음 행동": 같은 날 열리는 다른 공연 / 같은 공연장의 다음 공연.
export function sameDayEvents(event: ConcertEvent, limit = 3): ConcertEvent[] {
  const from = kstToday();
  return events
    .filter((e) => e.id !== event.id && (e.status ?? 'scheduled') !== 'cancelled' && e.endDate >= from)
    .filter((e) => e.startDate <= event.endDate && e.endDate >= event.startDate)
    .slice(0, limit);
}

export function sameVenueUpcoming(event: ConcertEvent, limit = 3): ConcertEvent[] {
  const from = kstToday();
  return events
    .filter((e) => e.id !== event.id && e.venue === event.venue && (e.status ?? 'scheduled') !== 'cancelled' && e.endDate >= from)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, limit);
}

// ── 월별·연도별 일정 페이지용 (2026-11-06) ─────────────────────────────────
// 예정된(종료 전) 공연만, 취소는 제외. 시작일 기준으로 월/연에 배정한다.
export function scheduleEvents(): ConcertEvent[] {
  return upcomingEvents().filter((e) => (e.status ?? 'scheduled') !== 'cancelled');
}

export function schedulePeriods(): { months: string[]; years: string[] } {
  const months = Array.from(new Set(scheduleEvents().map((e) => e.startDate.slice(0, 7)))).sort();
  const years = Array.from(new Set(months.map((m) => m.slice(0, 4))));
  return { months, years };
}

export function periodLabel(period: string): string {
  return /^\d{4}$/.test(period) ? `${period}년` : `${period.slice(0, 4)}년 ${Number(period.slice(5, 7))}월`;
}

// 목록 한 줄에 보여줄 예매 상태 문구 - 확인된 정보만 (없으면 '예매 일정 미정').
export function ticketStatusText(e: ConcertEvent, nowMs = Date.now()): { text: string; tone: 'on' | 'soon' | 'none' } {
  // 예매 링크가 미리 걸려 있어도 오픈 전이면 "오픈 예정"이 먼저다 (선예매만 열린 경우 포함).
  if (e.ticketOpenAt && new Date(e.ticketOpenAt).getTime() > nowMs) {
    const k = new Date(new Date(e.ticketOpenAt).getTime() + 9 * 3600_000);
    return { text: `티켓오픈 ${k.getUTCMonth() + 1}.${String(k.getUTCDate()).padStart(2, '0')} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`, tone: 'soon' };
  }
  if (hasTicketsOnSale(e)) return { text: '예매 오픈중', tone: 'on' };
  return { text: '예매 일정 미정', tone: 'none' };
}

// 국내 아티스트(가요)는 "내한"이 아니라 "콘서트"라고 부른다. 제목·설명 문구 분기에 쓴다.
export function isDomestic(e: ConcertEvent): boolean {
  return e.genre === '가요';
}

// 검색 표기 변형. 사람들은 같은 이름을 띄어쓰기만 다르게 검색한다
// ("후지이 카제" / "후지이카제" 둘 다 클릭이 나옴 - 네이버 서치어드바이저 2026-11).
// 아티스트 문자열에서 띄어쓰기가 있는 한글 이름을 찾아 붙여 쓴 표기를 만든다. 찾는 위치는 두 곳이다:
//  1) 맨 앞의 한글 이름: "요네즈 켄시 (米津玄師 / Kenshi Yonezu)", "유키 구라모토 (Yuki Kuramoto) - Peacefully",
//     "스티브 갯 BHG Project", "욘 스토르고르스 & BBC 필하모닉"
//  2) 괄호 안의 한글 이름: "Fujii Kaze (후지이 카제)", "Sophie Powers (소피 파워스) Asia Tour ..."
// 콘서트·투어·협연 같은 일반 단어가 들어 있거나, 단어가 4개를 넘거나, 붙인 길이가 12자를 넘으면
// 이름이 아니라 제목일 가능성이 커서 만들지 않는다. 페스티벌 라인업 나열 같은 긴 괄호
// ("(넬·극동아시아타이거즈·...)")와 [대괄호] 투어명도 건드리지 않는다.
const ALIAS_STOP = /(협연|콘서트|투어|페스티벌|축제|내한|공연|월드|단독|앙코르|팬미팅|라이브|어워즈|시리즈|스페셜|프로젝트)/;
export function artistAliases(e: ConcertEvent): string[] {
  const out: string[] = [];
  const names: string[] = [];
  const lead = e.artist.match(/^([가-힣]+(?: [가-힣]+){1,2})(?=\s*(?:[(&/\-–]|[A-Za-z]|$))/);
  if (lead) names.push(lead[1]);
  for (const m of e.artist.matchAll(/\(([가-힣]+(?: [가-힣]+){1,3})\)/g)) names.push(m[1]);
  for (const name of names) {
    const joined = name.replace(/ /g, '');
    if (ALIAS_STOP.test(name) || joined.length > 12) continue;
    out.push(joined);
  }
  for (const a of e.aliases ?? []) out.push(a);
  return Array.from(new Set(out)).filter((a) => !e.artist.includes(a));
}

// ---- 신규 공연 홍보 (배지·홈 섹션·배너) ----

// addedAt이 오늘 기준 `days`일 안이면 신규. 미래 날짜는 오타로 보고 제외한다.
export function isNewlyAdded(event: ConcertEvent, days = 7, fromISO?: string): boolean {
  if (!event.addedAt) return false;
  const from = new Date((fromISO ?? kstToday()) + 'T00:00:00Z').getTime();
  const added = new Date(event.addedAt + 'T00:00:00Z').getTime();
  const diff = Math.floor((from - added) / 86400000);
  return diff >= 0 && diff <= days;
}

// 홈 '이번 주 새로 추가' 용: 아직 끝나지 않은 신규 공연을 최근 등록 순으로.
export function newlyAddedEvents(limit = 4, fromISO?: string): ConcertEvent[] {
  return upcomingEvents(fromISO)
    .filter((e) => e.status !== 'cancelled' && isNewlyAdded(e, 7, fromISO))
    .sort((a, b) => (b.addedAt as string).localeCompare(a.addedAt as string) || a.startDate.localeCompare(b.startDate))
    .slice(0, limit);
}

// 사이트 상단 배너로 알릴 공연 하나. promoBanner 문구가 있고 신규 기간 안인 것 중 가장 최근 등록.
export function bannerEvent(fromISO?: string): ConcertEvent | null {
  return newlyAddedEvents(20, fromISO).find((e) => e.promoBanner) ?? null;
}
