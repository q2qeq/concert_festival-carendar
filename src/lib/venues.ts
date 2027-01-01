import raw from '../data/venues.json';

export interface VenueFood {
  name: string;
  desc: string;
  // 실제로 찾은 사진(가게 자체 홍보 사진, 지도 서비스 등록 사진)만 채운다 -
  // 없으면 비워둔다. VenueInfoBox가 없을 때는 텍스트만으로 렌더링한다.
  photoUrl?: string;
}

// 교통·주차는 문장이 아니라 항목(수단·요금 종류)과 값으로 적는다(2026-12-01).
export interface InfoRow {
  label: string;
  value: string;
}

// 검색 설명·계산기처럼 한 줄이 필요한 곳에서 쓴다.
export const rowLine = (r: InfoRow) => `${r.label}: ${r.value}`;

export interface VenueInfo {
  address?: string;
  transit?: InfoRow[];
  parking?: InfoRow[];
  // 조건이 얽혀 항목으로 쪼개면 오해가 생기는 주의사항만. 방문자 후기에서 온 값은 항목 이름에 '(방문자 후기)'를 붙인다.
  parkingNotes?: string[];
  parkingCheckedAt?: string; // YYYY-MM-DD
  // 코인락커/화장실/흡연장 위치 - 셋 다 선택 필드. 다른 필드들과 같은 원칙으로,
  // 실제 확인된 정보만 채운다(추측·일반화 금지) - 확인 전까지는 비워둔다.
  coinLocker?: string;
  restroom?: string;
  smokingArea?: string;
  nearbyFood?: VenueFood[];
  tip?: string;
  // 숙소 검색에 넣을 지역 이름(2026-12-22). 귀가가 어려운 공연장에만 적는다. 있으면 공연장 칸에 숙소 링크가 나온다.
  stayArea?: string;
  // 수용 인원 - 공식 시설 안내 등 출처가 확인된 곳만 채운다(블로그·커뮤니티 수치는 쓰지 않는다).
  // 무대 구성에 따라 실제 판매 좌석은 달라지므로 capacityNote로 단서를 함께 적는다.
  // 주차 요금을 계산기에서 자동 계산할 수 있는 곳만 채운다(공식 안내의 단위 요금이 확인된 경우).
  // 10분 이내 출차 무료처럼 freeMin 이하면 0원, 아니면 ceil(분/unitMin)*unitWon, dayMax로 상한.
  parkingRate?: { label: string; unitMin: number; unitWon: number; freeMin: number; dayMax: number };
  capacity?: string;
  capacityNote?: string;
  capacitySource?: { label: string; url: string };
  // 공연장 공식/현장 사진 - 출처가 명확한(라이선스 확인된) 사진이 있을 때만 채운다.
  // 위키미디어 원격 링크가 불안정해(빈 박스) 2026-11-06부터 /public/venues/ 에 640px webp로
  // 저장해 쓴다(CC 라이선스는 출처 표기 조건으로 재사용 허용). 원본은 imageSourceUrl에 남기고
  // imageCredit은 반드시 화면에 표기한다.
  imageUrl?: string;
  imageCredit?: string;
  imageSourceUrl?: string;
  // 좌석 배치 - 공연장·학교 공식 자료로 확인한 층별 좌석 수와 구역 구성만 적는다.
  // '어디가 잘 보인다' 같은 평가는 여기 쓰지 않고 아래 views(관람 후기 요약)에 출처와 함께 쓴다.
  // 한 단지 안에 따로 페이지가 있는 공연장들(예: KINTEX → 제1·제2전시장). 이 페이지는 안내 페이지가 되어
  // 각 공연장 페이지로 연결하고, 그곳의 공연도 함께 보여 준다(2026-11-21).
  parts?: Array<{ name: string; note: string }>;
  seating?: {
    // 'hall'은 고정 객석이 없는 전시장: floors에 홀 이름·면적·규격을 적는다.
    // 'room'은 층 구분 없는 한 공간(클럽·소극장): floors에 공연장 하나와 등록 객석 수를 적는다.
    unit?: 'floor' | 'hall' | 'room';
    summary?: string;
    floors: Array<{ name: string; seats: string; note?: string }>;
    notes?: string[];
    source: { label: string; url: string };
    checkedAt: string; // YYYY-MM-DD
  };
  // 구역별 시야 후기 요약 (2026-11-29). 공식 자료가 아니라 공개된 관람 후기(직접 열어 본 글)에서 모은 것.
  // 출처가 한 곳뿐이어도 넣되, 화면에 '후기 N곳'으로 몇 곳에서 나온 말인지 보여 준다(사용자 결정).
  // src는 sources의 번호(1부터). 구역 이름은 출처에 적힌 그대로 쓰고, 공연마다 바뀌는 플로어 구역은 그렇다고 적는다.
  views?: {
    items: Array<{ zone: string; text: string; src: number[] }>;
    sources: Array<{ label: string; url: string; date?: string }>;
    checkedAt: string;
  };
}

const venues = raw as Record<string, VenueInfo>;

// Looks up shared transit/parking/food info by exact venue name. Multiple events
// at the same physical venue (e.g. two festivals both at 임진각 평화누리) reuse one
// entry here instead of repeating researched transit details per event.
export function getVenueInfo(venueName: string): VenueInfo | undefined {
  return venues[canonicalVenue(venueName)];
}

export function allVenueNames(): string[] {
  return Object.keys(venues);
}

// URL-safe slugs for standalone venue pages (/venues/[slug]) - same rationale as
// events.ts's genre slug map: a handful of real venues, hand-picked English slugs
// read better in a URL than an auto-romanized one. New venues fall back to an
// encoded lowercase slug so nothing 404s before this map is updated.
const VENUE_SLUG_MAP: Record<string, string> = {
  '파주 임진각 평화누리': 'imjingak-peace-nuri',
  '임진각 평화누리': 'imjingak-peace-nuri',
  '킨텍스 제2전시장': 'kintex-hall2',
  'KSPO DOME': 'kspo-dome',
  '올림픽공원': 'olympic-park',
  '올림픽홀': 'olympic-hall',
  '블루스퀘어 우리WON뱅킹홀': 'bluesquare-woori-won-banking-hall',
  'KINTEX': 'kintex',
  '킨텍스 제1전시장': 'kintex-hall1',
  '인스파이어 아레나': 'inspire-arena',
  'KBS스포츠월드(아레나)': 'kbs-sportsworld-arena',
  '고양종합운동장': 'goyang-stadium',
  '고려대학교 화정체육관': 'korea-univ-hwajeong-gym',
  'KBS홀': 'kbs-hall',
  '김천시문화예술회관': 'gimcheon-arts-center',
  '명화라이브홀': 'myunghwa-live-hall',
  '아트센터림 아트홀': 'artcenter-lim',
  '파라다이스시티': 'paradise-city',
  '강릉아트센터': 'gangneung-art-center',
  '한국소리문화의전당': 'sori-arts-center-jeonju',
  '소향씨어터': 'sohyang-theater-busan',
  '밀양아리랑아트센터': 'miryang-arirang-art-center',
  '공감센터': 'gonggam-center',
  '엑스코(EXCO)': 'exco-daegu',
  '고척스카이돔': 'gocheok-sky-dome',
  '예스24 라이브홀': 'yes24-live-hall',
  'KT&G 상상마당 홍대 라이브홀': 'ktg-sangsangmadang-hongdae',
  '예스24 원더로크홀': 'yes24-wonderlochhall',
  '홍대 롤링홀': 'rolling-hall',
  '홍대 BENDER': 'bender',
  '무신사 개러지': 'musinsa-garage',
  '경기아트센터 소극장': 'ggac-small-theater',
  '롯데콘서트홀': 'lotte-concert-hall',
  '예술의전당 콘서트홀': 'sac-concert-hall',
  '세종문화회관 대극장': 'sejong-center-grand-theater',
  '연세대학교 대강당': 'yonsei-grand-auditorium',
  '연세대학교 백주년기념관 콘서트홀': 'yonsei-centennial-hall',
  '경희대학교 평화의전당': 'khu-peace-palace',
  '얼라이브홀': 'alive-hall',
  'GS아트센터': 'gs-art-center',
  '익산예술의전당 대공연장': 'iksan-arts-center',
  '김해문화의전당 마루홀': 'gimhae-arts-center-maru',
  '영남대학교 천마아트센터 그랜드홀': 'yeungnam-cheonma-art-center',
  '아트센터인천 콘서트홀': 'art-center-incheon',
  '송도컨벤시아': 'songdo-convensia',
  '강릉 올림픽파크 (스피드스케이팅경기장)': 'gangneung-olympic-park-skating',
  '창원컨벤션센터(CECO) 2,3전시장': 'ceco-changwon',
};

// 같은 공연장의 표기 변형 -> 대표 이름. 예매처·KOPIS마다 이름을 다르게 적어도
// 하나의 공연장 페이지·정보로 합친다(정보를 변형마다 복사하지 않는다).
const VENUE_ALIASES: Record<string, string> = {
  'YES24 LIVE HALL': '예스24 라이브홀',
  '예스24 라이브홀 (구. 악스코리아)': '예스24 라이브홀',
  'YES24 원더로크홀': '예스24 원더로크홀',
  '무신사 개러지 (musinsa garage)': '무신사 개러지',
  '무신사 개러지 (구. 왓챠홀)': '무신사 개러지',
  '킨텍스 제2전시장 10홀': '킨텍스 제2전시장',
  // 제1전시장 공연은 홀 크기·주차가 다른 제2전시장과 섞이지 않게 따로 묶는다(2026-11-21).
  '킨텍스 제1전시장 1홀': '킨텍스 제1전시장',
  '킨텍스 제1전시장 3,4홀': '킨텍스 제1전시장',
  '킨텍스 제1전시장 4,5홀': '킨텍스 제1전시장',
  '킨텍스 제1전시장 5홀 (KINTEX)': '킨텍스 제1전시장',
  '고양종합운동장 주경기장': '고양종합운동장',
  '엑스코 (EXCO) 동관': '엑스코(EXCO)',
  'KT&G 상상마당 라이브홀 [마포]': 'KT&G 상상마당 홍대 라이브홀',
  // 올림픽공원 안의 공연장들은 교통·주차 정보가 같아서 올림픽공원 페이지로 묶는다.
  // 올림픽홀은 객석·출입구·가까운 주차장이 달라서 따로 뺐다(2026-11-21).
  '올림픽공원 內 올림픽홀': '올림픽홀',
  '티켓링크 라이브 아레나 (올림픽공원)': '올림픽공원',
  '티켓링크 라이브 아레나 (구 올림픽공원 핸드볼경기장)': '올림픽공원',
  '킨텍스 제2전시장 9홀': '킨텍스 제2전시장',
  '킨텍스 제2전시장 9A홀': '킨텍스 제2전시장',
  '킨텍스 제2전시장 7홀, 8홀': '킨텍스 제2전시장',
  '인스파이어 엔터테인먼트 리조트': '인스파이어 아레나',
  // 2026년 12월 공식 명칭 변경(네이버 아레나 앳 인스파이어). 주소와 데이터 키는 예전 이름을 그대로 쓴다.
  '네이버 아레나': '인스파이어 아레나',
  '네이버 아레나 앳 인스파이어': '인스파이어 아레나',
};
const canonicalVenue = (name: string) => VENUE_ALIASES[name] ?? name;
const SLUG_TO_VENUE: Record<string, string> = Object.fromEntries(
  Object.entries(VENUE_SLUG_MAP).map(([venue, slug]) => [slug, venue])
);

export function venueSlug(venueName: string): string {
  const name = canonicalVenue(venueName);
  return VENUE_SLUG_MAP[name] ?? encodeURIComponent(name.toLowerCase());
}

export function venueFromSlug(slug: string): string | undefined {
  if (SLUG_TO_VENUE[slug]) return SLUG_TO_VENUE[slug];
  return allVenueNames().find((v) => venueSlug(v) === slug);
}

// 주소 앞부분(시/도)으로 지역을 묶어서 /venues 페이지를 지역별로 볼 수 있게 하는
// 헬퍼. 좌표 데이터 없이도 이미 모든 공연장에 있는 address 필드만으로 동작한다 -
// 새 공연장이 추가돼도 주소만 있으면 자동으로 올바른 지역에 들어간다. 목록에 없는
// 접두어(주소 누락 등)는 '기타'로 묶는다.
const REGION_PREFIXES: Array<[string, string]> = [
  ['서울', '서울'],
  ['경기', '경기'],
  ['인천', '인천'],
  ['강원', '강원'],
  ['충북', '충북'],
  ['충남', '충남'],
  ['대전', '대전'],
  ['세종', '세종'],
  ['전북', '전북'],
  ['전남', '전남'],
  ['광주', '광주'],
  ['대구', '대구'],
  ['경북', '경북'],
  ['경남', '경남'],
  ['부산', '부산'],
  ['울산', '울산'],
  ['제주', '제주'],
];

export function regionOf(address?: string): string {
  if (!address) return '기타';
  const hit = REGION_PREFIXES.find(([prefix]) => address.startsWith(prefix));
  return hit ? hit[1] : '기타';
}

// 수도권부터 남쪽으로 대략 훑는 순서 - 지역 섹션을 나열할 때 이 순서를 쓴다.
export const REGION_ORDER = [
  '서울', '경기', '인천', '강원',
  '대전', '세종', '충북', '충남',
  '광주', '전북', '전남',
  '대구', '경북', '부산', '울산', '경남', '제주',
  '기타',
];

// Venues where a shuttle bus (official free venue shuttle, or a promoter/third-
// party charter) is plausible enough that a reader should always be pointed at
// how to check - even on events where we haven't sourced a confirmed
// ShuttleBusInfo entry yet. This covers two real patterns: (1) remote/outdoor
// venues with no direct subway access (임진각, 파라다이스시티, regional halls in
// 강릉/전주/부산/밀양/대구), and (2) venues like KINTEX that *do* have direct
// rail access but where readers keep expecting (and sometimes finding, on a
// per-exhibition basis) a shuttle - see README's "셔틀버스 정보 찾는 법" section.
// Matched via venueSlug() so venue-name aliases (e.g. "임진각 평화누리" vs "파주
// 임진각 평화누리") don't need to be listed twice.
const SHUTTLE_LIKELY_SLUGS = new Set(
  [
    '파주 임진각 평화누리',
    '임진각 평화누리',
    '킨텍스 제2전시장',
    '킨텍스 제1전시장',
    'KINTEX',
    '인스파이어 아레나',
    '파라다이스시티',
    '강릉아트센터',
    '한국소리문화의전당',
    '소향씨어터',
    '밀양아리랑아트센터',
    '엑스코(EXCO)',
  ].map(venueSlug)
);

// 공연장 표기가 "킨텍스 제2전시장 10홀", "인스파이어 엔터테인먼트 리조트"처럼 세부 홀/별칭이
// 붙어 제각각이라 정확 일치만으로는 놓친다. 그래서 아래 키워드가 이름에 들어 있으면도 셔틀
// 가능성이 높은 공연장으로 본다 (2026-11-02). 서울 지하철 접근이 쉬운 공연장(홍대 라이브홀,
// 예술의전당 등)은 일부러 넣지 않았다.
const SHUTTLE_LIKELY_KEYWORDS = [
  '킨텍스', 'KINTEX', '인스파이어', '네이버 아레나', '파라다이스시티', '임진각', '평화누리',
  '고양종합운동장', '창원컨벤션', 'CECO', '익산예술의전당', '김해문화의전당',
  '영남대학교 천마아트센터', '밀양', '소향씨어터', '한국소리문화의전당', '강릉아트센터',
  '엑스코', 'EXCO', '벡스코', 'BEXCO',
];

export function isShuttleLikely(venueName: string): boolean {
  if (SHUTTLE_LIKELY_SLUGS.has(venueSlug(venueName))) return true;
  const n = venueName.toLowerCase();
  return SHUTTLE_LIKELY_KEYWORDS.some((k) => n.includes(k.toLowerCase()));
}

// Naver Map / Google Maps search links for a place, built from a plain-text
// query (e.g. "반구정나루터집 파주 임진각 평화누리") rather than stored
// coordinates - no per-restaurant data entry required, and never wrong the way
// a stale/guessed coordinate could be. Used by VenueInfoBox and the venue pages
// so a nearby-food entry is always one tap from directions, not just a name.
export function mapLinks(query: string): { naver: string; google: string } {
  const q = encodeURIComponent(query);
  return {
    naver: `https://map.naver.com/p/search/${q}`,
    google: `https://www.google.com/maps/search/?api=1&query=${q}`,
  };
}

// 근처 숙소 검색 링크(2026-12-22, 숙소 수요를 재려고 넣음. 제휴 링크가 아니다. 클릭 집계 종류 `stay`).
// 여기어때 검색 주소: 지역 이름과 날짜만으로 열린다(2026-12-22 확인). 공연 날짜를 주면 그날 체크인, 마지막 날 다음날 체크아웃.
export function stayLink(venueName: string, from?: string, to?: string): { area: string; url: string; label: string; track: string } | undefined {
  const area = getVenueInfo(venueName)?.stayArea;
  if (!area) return undefined;
  const q = new URLSearchParams({ keyword: area });
  let label = `${area} 숙소`;
  const day = 86400000;
  const start = from ? Date.parse(`${from}T00:00:00Z`) : NaN;
  const out = Date.parse(`${to ?? from}T00:00:00Z`) + day;
  // 여러 날에 걸친 회차(3박 초과)는 어느 날 가는지 모르니 날짜를 비운다
  if (from && out - start <= 3 * day) {
    q.set('checkIn', from);
    q.set('checkOut', new Date(out).toISOString().slice(0, 10));
    const d = new Date(start);
    label += ` · ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${Math.round((out - start) / day)}박`;
  }
  q.set('personal', '2');
  const slug = venueSlug(venueName);
  return { area, url: `https://www.yeogi.com/domestic-accommodations?${q}`, label, track: /^[a-z0-9_-]+$/.test(slug) ? slug : '' };
}

// Kakao T 셔틀(카카오모빌리티의 행사/콘서트 전용 셔틀버스 예약 서비스) 검색 링크.
// 공식 홈페이지에 안 나오는 콘서트 셔틀도 실제로는 이 서비스로 많이 운영돼서
// (세븐틴/TWICE/오피셜히게단디즘 콘서트 등 확인됨), 확정된 셔틀 정보가 없는
// 공연이라도 항상 여기서 먼저 검색해보도록 안내한다. shuttle.kakaomobility.com의
// 태그 검색 페이지 - 좌표/장소 ID 없이 텍스트만으로 동작한다.
export function kakaoShuttleSearchUrl(query: string): string {
  return `https://shuttle.kakaomobility.com/shuttles/tags?tag=${encodeURIComponent(query)}`;
}

// Google Maps 길찾기 링크. destination만 지정하면 origin은 Google이 기기 위치를
// 기본값으로 쓰거나(가능한 경우) 빈 입력창을 띄워 직접 입력하게 한다 - 별도 API
// 키나 지오코딩 없이도 "출발지 입력 → 경로 검색"이 그대로 동작하는 이유.
// origin을 텍스트로 넘기면 Google이 알아서 지오코딩한다.
export function transitDirectionsUrl(destination: string, origin?: string): string {
  const params = new URLSearchParams({ api: '1', destination, travelmode: 'transit' });
  if (origin && origin.trim()) params.set('origin', origin.trim());
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

// Kakao/네이버 지도에서 이 장소를 검색해 보여주는 링크(길찾기는 지도 자체 UI에서
// 이어서 하도록 안내). 좌표 데이터가 없어도 동작해서 모든 공연장에 바로 쓸 수 있다.
export function kakaoMapSearchUrl(query: string): string {
  return `https://map.kakao.com/?q=${encodeURIComponent(query)}`;
}

// 콘서트 셔틀버스 시장 대부분을 차지하는 3대 업체 - 예매/노선 확인은 전부 각 사
// 앱(또는 앱과 연동된 자체 플랫폼)에서 이뤄지고, 범용 지도·포털 검색으로는 잘 안
// 걸린다. 그래서 셔틀 섹션에는 항상 이 3사를 먼저 눈에 띄게 링크해둔다 - 공식
// 홈페이지가 곧 앱 다운로드/예약 안내로 이어지는 실제 존재하는 링크만 사용
// (앱스토어 ID는 버전이 바뀔 수 있어 안정적인 공식 사이트를 링크).
export const GGOGGAMA_URL = 'https://www.ggoggama.com/';
export const QUEENS_SMILE_URL = 'https://queenssmile.co.kr/';
