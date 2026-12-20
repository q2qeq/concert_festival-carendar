// 티켓팅 연습(src/pages/practice.astro)의 예매처별 순서. 예매처 화면이 바뀌면 여기만 고친다.

// ── 예매처별 순서 ──
// 화면을 복제하지 않고 단계 이름·순서·보안문자 유무·알림 문구만 따른다.
// 근거(2026-12-18 조사, 예매처 이용안내·FAQ와 이용 후기): 확인 못 한 것(대기열 문구, 보안문자 글자 수 등)은 공통값으로 둔다.
export type Ck = 'price' | 'get' | 'buyer' | 'getbuyer' | 'pay';
export type Flow = {
  steps: string[];          // 예매 창 위 단계 표시(0: 날짜/회차, 1: 좌석, 2~: ck)
  ck: Ck[];                 // 좌석 다음 단계들
  agreeIn: 'get' | 'pay';   // 취소 수수료 동의 칸이 있는 단계
  preselect: boolean;       // 오픈 전에 상품 페이지에서 날짜·회차를 미리 고를 수 있는지
  dateInWindow: boolean;    // 날짜·회차를 예매 창 안(대기열 뒤)에서 고르는지
  captcha: boolean;         // 예매 창에 들어가면 보안문자
  captchaLater: string;     // 보안문자를 미루는 버튼 이름(없으면 '')
  laterBlocks: 'seat' | 'done'; // 미뤘을 때 막히는 곳: 좌석 누르기 / 완료 누르기
  holdOnClick: boolean;     // 좌석을 누르는 순간 선점(그때 이미 팔렸으면 바로 알림)
  live: boolean;            // 좌석도가 저절로 갱신되는지(아니면 새로고침·구역 다시 열기)
  doneLabel: string;        // 좌석 고른 뒤 누르는 버튼
  takenMsg: string;         // 다른 사람이 먼저 잡은 좌석일 때(NOL FAQ 문구, 나머지는 문구 확인 못 해 같은 문구)
  securedMsg: string;       // 좌석을 확보했을 때 뜨는 알림(확인한 곳만)
  holdMin: number;          // 좌석을 잡은 뒤 결제까지 시간(분)
  sheet: boolean;           // 예매하기를 누르면 날짜·회차 시트가 올라오고, 시트의 예매하기로 들어간다
  loadMsg: string;          // 대기열 앞에 잠깐 뜨는 확인 화면 문구
  capFull: boolean;         // 보안문자가 화면 전체
  capGate: boolean;         // 입력 전에는 입력완료가 눌리지 않음
  pickedEmpty: string;      // 고른 좌석이 없을 때 '선택한 좌석' 칸
  showLeft: boolean;        // 등급별 잔여석 수를 보여 주는지(아니면 등급과 가격만)
  needRefresh: boolean;     // 오픈 시각이 돼도 버튼이 저절로 바뀌지 않아 새로고침해야 예매하기가 나온다
  waitLabel: string;        // 오픈 전 버튼 글자
  autoPick: boolean;        // 첫 날짜·회차가 골라져 있다
  waitTimer: boolean;       // 오픈 전 예매하기 버튼에 남은 시간이 나온다
  capTitle: string;         // 보안문자 제목
  capSub: string;           // 보안문자 제목 아래 한 줄
  capHint: string;          // 보안문자 입력 칸 안내
  seatHead: boolean;        // 좌석 화면 위에 남은 시간과 날짜·회차 바꾸기
  seatMin: number;          // 좌석 화면 남은 시간(분)
  seatToast: string;        // 좌석 화면에 들어오면 잠깐 뜨는 안내
  winStep: string;          // 예매 창 첫 단계(골라 둔 날짜·회차가 들어와 있음)에서 좌석 화면으로 넘어가는 버튼. 없으면 ''
  seatDate: '' | 'one' | 'two'; // 좌석 화면 위 날짜 바꾸기: 공연명 옆 한 칸 / '관람일 변경'·'회차 변경' 두 칸(남은 시간 없이)
  gradeLabel: string;       // 좌석 화면 등급 칸 제목(없으면 공통 제목)
  backLabel: string;        // 구역에서 전체 배치도로 돌아가는 버튼
  zoneWhere: string;        // 구역을 열었을 때 배치도 위 글자({z} = 층·구역). 없으면 공통
  bandZone: string;         // 배치도 아래 띠: 구역 고르기 전
  bandSeat: string;         // 배치도 아래 띠: 구역을 연 뒤
  bandPicked: string;       // 배치도 아래 띠: 좌석을 고른 뒤
  zoneList: boolean;        // 등급을 누르면 그 등급의 구역 목록이 펼쳐지고, 구역 이름을 눌러 들어갈 수 있다
  doneGate: boolean;        // 좌석을 고르기 전에는 완료 버튼이 꺼져 있다
  prevLabel: string;        // 좌석 화면에서 날짜·회차 단계로 돌아가는 버튼(없으면 '')
  freeMap: boolean;         // 좌석도가 한 장: 구역을 누르거나 확대하면 모든 구역의 좌석이 보이고 끌어서 옮긴다
  pick: PickBox;               // PC 상품 페이지의 날짜·회차 칸 모양(좁은 화면은 mobile.pick, 없으면 공통 모양)
  mobile?: Partial<Flow>;   // 좁은 화면(앱·모바일 웹)에서 달라지는 것
};
// list: 날짜가 달력이 아니라 줄 목록, time: 회차 시각 표기, auto: 저절로 골라지는 것
// ('round' 날짜를 누르면 회차까지, 'oneDay' 공연일이 하루면 날짜가, 'oneDayRound' 하루면 날짜·회차가 골라져 있음),
// side: 회차를 고르면 옆에 나오는 등급 칸 제목, sideShow: 그 칸에 가격을 보여 주는지 좌석 수를 보여 주는지
export type PickBox = { list: boolean; day: string; round: string; time: 'hm' | 'kr24' | 'kr12'; auto: '' | 'round' | 'oneDay' | 'oneDayRound'; side: string; sideShow: 'price' | 'left'; go?: boolean; listFmt?: 'short' };
// go: 회차를 고르면 버튼 없이 바로 넘어간다, listFmt 'short': 날짜 줄이 '2027.1.29(금) 19시 30분' 모양
export const PICK: PickBox = { list: false, day: '', round: '회차', time: 'kr12', auto: '', side: '', sideShow: 'price' };
export const GENERIC: Flow = {
  steps: ['관람일/회차', '좌석 선택', '가격/할인', '수령 방법', '결제'], ck: ['price', 'get', 'pay'], agreeIn: 'pay',
  preselect: false, dateInWindow: false, captcha: true, captchaLater: '', laterBlocks: 'seat', holdOnClick: false, live: false,
  doneLabel: '좌석선택완료', takenMsg: '이미 선택된 좌석입니다.', securedMsg: '', holdMin: 7,
  sheet: false, loadMsg: '', capFull: false, capGate: false, pickedEmpty: '-', showLeft: true, needRefresh: false, waitLabel: '오픈 대기중', autoPick: false, waitTimer: false, capTitle: '보안문자', capSub: '', capHint: '', seatHead: false, seatMin: 10, seatToast: '', pick: PICK,
  winStep: '', seatDate: '', gradeLabel: '', backLabel: '전체 보기', zoneWhere: '', bandZone: '', bandSeat: '', bandPicked: '', freeMap: false, prevLabel: '', zoneList: false, doneGate: false,
};
export const FLOWS: Record<string, Flow> = {
  // NOL: 좌석 누르면 선점·7분, 좌석도 자동 갱신(2025 개편)
  // 2026-12-18 앱 화면 캡처로 확인: 예매하기 → 날짜·회차 시트 → 예매하기 → 확인 화면 → 보안문자(화면 전체) → 좌석 선택
  // (위에 남은 시간 10분과 날짜·회차 바꾸기, 전체 배치도에서 구역을 누르면 확대되어 좌석이 보임, 아래 새로고침·전체 보기).
  // 2026-12-19 PC 화면 캡처로 확인: 상품 페이지 오른쪽 달력에서 날짜·시간을 고르고 예매하기(시트는 앱만) → 같은 확인 화면
  // → 좌석 화면 위에 보안문자 창(배치도가 뒤에 흐리게 보임) → 좌석 선택(위에 '좌석 선택 시간', 일정변경, 오른쪽 '선택 좌석'과 '선택 완료').
  // 오픈 전 예매하기 버튼에는 남은 시간이 나오고 새로고침 없이 바뀐다(2026-03 이용 후기, 2026-10 안내 글).
  // 붐비는 오픈에서는 예매하기 → 확인 화면 → 대기열이 먼저고, 앱은 대기열 뒤에 날짜·회차 시트가 나온다(2026-12-19 사용자 확인, 앱 리뷰).
  // PC는 상품 페이지 달력에 첫 날짜가 골라져 있어 예매하기만 누르고, 날짜는 좌석 화면의 일정변경으로 바꾼다.
  // 앱·PC 어느 보안문자 화면에도 '잠깐 접어두기'가 없어 뺐다. 좌석 화면에 잔여석 수가 없어("잔여석이 안내되지 않는 상품이에요") 등급과 가격만 보인다.
  nol: { ...GENERIC, steps: ['관람일/회차', '좌석 선택', '가격/할인선택', '배송선택/주문자확인', '결제하기'], ck: ['price', 'getbuyer', 'pay'],
    holdOnClick: true, live: true, holdMin: 7, autoPick: true, waitTimer: true, doneLabel: '선택 완료', pickedEmpty: '선택한 좌석이 없습니다.', showLeft: false,
    loadMsg: '예매에 필요한 정보를 확인하고 있어요', capGate: true, capTitle: '화면의 문자를 입력해주세요',
    capSub: '문자 입력 인증 후 좌석을 선택할 수 있습니다', capHint: '화면의 문자를 입력해주세요 (대소문자 구분없음)', seatHead: true, seatMin: 10,
    pick: { ...PICK, round: '', time: 'hm' }, // 2026-12-19 PC 상품 페이지: 달력 아래 시각 단추(19:00)
    mobile: { sheet: true, dateInWindow: true, capFull: true, capHint: '대소문자 구분없음', seatToast: '원하는 좌석을 직접 선택해주세요.' } },
  // 예스24: 상품 페이지에서 회차를 미리 고를 수 있음, 결제를 먼저 끝낸 사람이 좌석을 가짐, 5분.
  // 2026-12-19 공식 예매 안내(PC·모바일)와 후기로 다시 확인: 보안문자는 부정 예매가 감지될 때만 떠서 넣지 않는다(2024-12-13 공지),
  // 좌석은 눌러도 선점되지 않고 '좌석선택완료'를 눌러야 넘어간다, 먼저 잡힌 좌석 알림은 2024-07 뉴스레터에 인용된 문장,
  // 오픈 시각에 버튼이 저절로 켜지지 않아 새로고침해야 한다(2026-04 후기).
  // 2026-12-19 PC 상품 페이지 캡처: '날짜/시간 선택' 칸에 달력과 회차('1회 오후 8시 00분'), 옆에 '예매 가능 좌석'(등급·가격),
  // 공연일이 하루면 날짜가 골라져 있고 회차는 눌러야 한다.
  // 2026-12-20 로그인한 PC 예매창을 직접 열어 확인(한산한 공연이라 대기열·보안문자는 안 나옴): 위 단계 띠는
  // 'step1 관람일/회차 · step2 좌석선택 · step3 할인/쿠폰 · step4 수령방법 · step5 결제방법'. 상품 페이지에서 고른 날짜·회차가
  // 첫 단계에 들어와 있고 '좌석선택'을 눌러야 좌석 화면으로 간다. 좌석 화면은 위에 '관람일 변경'·'회차 변경',
  // 오른쪽에 '좌석등급/가격'(잔여석 수 없음)·'선택한 좌석'(빈 칸)·'좌석선택 완료'. 좁은 화면은 못 봐서 단계를 더하지 않는다.
  yes24: { ...GENERIC, pick: { ...PICK, day: '날짜/시간 선택', round: '', auto: 'oneDay', side: '예매 가능 좌석' }, steps: ['관람일/회차', '좌석선택', '할인/쿠폰', '수령방법', '결제방법'], ck: ['price', 'get', 'pay'],
    preselect: true, captcha: false, needRefresh: true, doneLabel: '좌석선택 완료', takenMsg: '이미 다른 고객님께 선택된 좌석입니다.', holdMin: 5,
    winStep: '좌석선택', seatDate: 'two', gradeLabel: '좌석등급/가격', showLeft: false, pickedEmpty: '', prevLabel: '이전화면',
    // 2026-12-20 사용자가 보낸 모바일 웹 캡처: 상품 페이지에는 예매하기만 있고(옆에 새로고침 단추), 누르면 '날짜/시간 선택'
    // (달력 → '관람시간 선택', 넘어가는 버튼 없음) → '좌석 구역 선택'("원하는 좌석구역을 선택하세요.") → '좌석선택'("좌석을 선택하세요.", '다음단계').
    mobile: { winStep: '', dateInWindow: true, steps: ['날짜/시간 선택', '좌석선택'], doneLabel: '다음단계', seatDate: '', prevLabel: '', gradeLabel: '티켓등급',
      bandZone: '원하는 좌석구역을 선택하세요.', bandSeat: '좌석을 선택하세요.', pick: { ...PICK, round: '관람시간 선택', go: true } } },
  // 멜론티켓: 날짜·회차 먼저, 보안문자 '나중에 입력하고 좌석 먼저 확인하기'(완료 누를 때 다시 입력), 5분 선점
  // 2026-12-19 공식 이용안내와 후기로 다시 확인: PC는 날짜·시간을 먼저 고르고 예매하기, 모바일은 예매하기를 먼저 누르고 날짜·시간.
  // 대기열·보안문자 화면의 문구와 먼저 잡힌 좌석 알림 문장은 자료마다 달라 공통값 그대로 둔다.
  // 2026-12-19 PC 상품 페이지 캡처: '날짜 선택'은 줄 목록('2027년 01월 23일 토요일', 달력으로 바꿔 볼 수 있음), 골라진 날짜가 없고,
  // 날짜를 누르면 '시간 선택'의 시각('18시 00분')이 골라지며 옆에 '선택한 회차별 좌석 현황'(등급·가격)이 나온다.
  melon: { ...GENERIC, pick: { list: true, day: '날짜 선택', round: '시간 선택', time: 'kr24', auto: 'round', side: '선택한 회차별 좌석 현황', sideShow: 'price' }, steps: ['날짜/회차 선택', '좌석 선택', '가격/할인 선택', '배송 방법 선택', '결제수단 선택'], ck: ['price', 'get', 'pay'],
    // 2026-12-20 로그인한 PC 예매창을 직접 열어 확인(인증예매 표시가 붙은 공연, 한산해서 대기열은 안 나옴): 좌석 화면 위에
    // 보안문자 창이 뜨고 제목 '인증예매', 영문 대문자 6자, 아래 '좌석 먼저 확인하고 나중에 입력하기'. 좌석 화면은 위에
    // '좌석 선택 + 공연명'과 날짜·시각 한 칸, 오른쪽에 '좌석등급/잔여석'(등급·가격, 펼치면 구역 목록)·'좌석도 전체보기'·'좌석 선택 완료',
    // 배치도 아래 띠 '구역을 먼저 선택해주세요' → 구역을 열면 '현재 보고 계신 구역은 1 층 5 구역입니다.'와 '좌석을 선택해 주세요.'
    preselect: true, captchaLater: '좌석 먼저 확인하고 나중에 입력하기', laterBlocks: 'done', doneLabel: '좌석 선택 완료', holdMin: 5,
    capTitle: '인증예매', capSub: '부정예매 방지를 위해 보안문자를 정확히 입력해주세요.', capHint: '대소문자 구분없이 문자입력',
    seatDate: 'one', gradeLabel: '좌석등급/잔여석', showLeft: false, backLabel: '좌석도 전체보기', zoneList: true,
    zoneWhere: '현재 보고 계신 구역은 {z}입니다.', bandZone: '구역을 먼저 선택해주세요', bandSeat: '좌석을 선택해 주세요.',
    // 2026-12-20 사용자가 보낸 앱 캡처: 예매하기를 누르면 아래에서 '회차를 선택해주세요' 목록('2027.1.29(금) 19시 30분')이 올라오고
    // 한 줄을 누르면 바로 들어간다. 보안문자 창은 PC와 같다. 좌석 화면은 위에 날짜와 '날짜변경', 아래 '등급'·'구역', 구역을 열면
    // 'FLOOR 층 E2 구역'과 '구역변경', 단추는 '새로고침'과 '다음 (0석)'.
    mobile: { sheet: true, preselect: false, doneLabel: '다음 (1석)', backLabel: '구역변경', zoneWhere: '{z}', gradeLabel: '등급', bandZone: '', bandSeat: '',
      pick: { ...PICK, list: true, listFmt: 'short', day: '회차를 선택해주세요', round: '', time: 'kr24', auto: 'round', go: true } } },
  // 티켓링크: 좌석 뒤 '다음단계', 확보 알림(공식 문구), 8분, 동의는 배송 단계
  // 2026-12-19 고객센터 예매 안내(PC·모바일 화면 그림)로 확인: PC는 상품 페이지에서 날짜·회차를 고르고 예매하기,
  // 모바일은 예매하기를 먼저 누르고 예매 화면 첫 단계에서 날짜·회차. 단계 이름은 PC 표시, 좌석 화면 아래 띠 문구.
  // 2026-12-19 PC 상품 페이지 캡처: 'STEP1 날짜 선택' 달력, 'STEP2 회차 선택'(16:00), '예매가능좌석'(등급·좌석 수),
  // 공연일이 하루면 날짜와 회차가 골라져 있다.
  ticketlink: { ...GENERIC, pick: { ...PICK, day: '날짜 선택', round: '회차 선택', time: 'hm', auto: 'oneDayRound', side: '예매가능좌석', sideShow: 'left' }, steps: ['날짜/회차선택', '등급/좌석선택', '권종/할인/매수선택', '배송선택/예매확인', '결제'], ck: ['price', 'get', 'pay'], agreeIn: 'get',
    // 2026-12-20 사용자가 보낸 PC 예매창 캡처(벡스코 오디토리움 공연): 좌석도가 한 장이라 구역을 누르거나 확대하면 모든 구역의
    // 좌석이 보이고 끌어서 옮긴다(오른쪽 위 전체 맞춤·확대·축소 단추와 미니맵). 오른쪽은 '등급 선택'(등급·가격)과 새로고침,
    // 아래 띠는 '직접선택으로 예매 진행이 가능합니다. 좌석을 선택해 주세요.' → 좌석을 고르면 '선택된 좌석 (1석)', 단추는 이전단계·다음단계.
    dateInWindow: false, needRefresh: true, waitLabel: '오픈예정', doneLabel: '다음단계', freeMap: true, gradeLabel: '등급 선택', showLeft: false, prevLabel: '이전단계', doneGate: true,
    bandZone: '직접선택으로 예매 진행이 가능합니다. 좌석을 선택해 주세요.', bandSeat: '직접선택으로 예매 진행이 가능합니다. 좌석을 선택해 주세요.', bandPicked: '선택된 좌석 (1석)',
    // 오픈 전 버튼은 '오픈예정'(모바일 '예매 오픈예정')이고 정각에 새로고침해야 '예매하기'로 바뀐다(공식 예매 안내).
    // 2026-12-20 사용자가 보낸 앱 캡처: 예매하기 → '날짜/회차 선택'('날짜선택' 달력, 날짜를 누르면 '회차선택'에 '2027.01.16(토) 18:30'이
    // 골라짐, '다음단계') → '등급/좌석 선택'(PC와 같은 한 장짜리 좌석도, 왼쪽 위 미니맵, 아래 '등급 선택', 이전단계·다음단계).
    mobile: { dateInWindow: true, waitLabel: '예매 오픈예정', steps: ['날짜/회차 선택', '등급/좌석 선택', '권종/할인/매수 선택', '배송/예매정보 확인', '결제'],
      pick: { ...PICK, day: '날짜선택', round: '회차선택', time: 'hm', auto: 'round' } }, securedMsg: '선택한 좌석은 성공적으로 확보되었습니다. 8분 이내 결제하면 예매가 완료됩니다.', holdMin: 8 },
};

// 예매처 이름(시작 화면 칩·예매 창 로고)
export const PLATFORM_NAMES: Record<string, string> = { nol: 'NOL 티켓', yes24: '예스24', melon: '멜론티켓', ticketlink: '티켓링크' };

// 좁은 화면(앱·모바일 웹)이면 mobile 덮어쓰기를 얹는다
export function resolveFlow(platform: string | null, narrow: boolean): Flow {
  const f = (platform && FLOWS[platform]) || GENERIC;
  return narrow ? { ...f, ...f.mobile, pick: f.mobile?.pick ?? PICK } : f;
}
// 시작 화면의 한 줄: 이 예매처에서 연습하는 순서
export function flowLine(f: Flow) {
  const pick = '날짜·회차';
  const a = f.dateInWindow ? ['예매하기', '대기열', pick] : f.sheet ? ['예매하기', pick, '대기열'] : f.autoPick ? ['예매하기', '대기열'] : [pick, f.needRefresh ? '새로고침' : '', '예매하기', '대기열'].filter(Boolean);
  if (f.captcha) a.push('보안문자');
  a.push('좌석 선택');
  return a.join(' → ');
}
