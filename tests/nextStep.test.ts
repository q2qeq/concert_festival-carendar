// 공연 페이지 "지금 할 일"(nextStep)과 티켓오픈 단계(openPhase) 규칙 테스트.
// CLAUDE.md "연습 안내는 티켓 오픈을 기준으로 갈린다"(2026-11-18):
//   오픈 전 → 티켓팅 연습(/practice/), 오픈이 지났거나 예매처 상품 링크가 있으면 → 취켓팅 연습(/practice/#stage=cancel).
//   saleState closed(판매 종료)면 연습을 권하지 않는다.
import { describe, expect, it } from 'vitest';
import { nextStepKind, type NextStepInput } from '../src/lib/nextStep';
import { badgeText, hms, kstDayDiff, kstLabel, kstShort, openPhase, type StageLite } from '../src/lib/openPhase';

// 기준 시각: 2026-12-21 12:00 KST
const NOW = Date.parse('2026-12-21T12:00:00+09:00');
const H = 3600_000;
const iso = (ms: number) => new Date(ms).toISOString();

const ev = (over: Partial<NextStepInput> = {}): NextStepInput => ({
  start: '2027-02-10',
  end: '2027-02-11',
  stages: [],
  onSale: false,
  ...over,
});

describe('openPhase', () => {
  const stages: StageLite[] = [
    { label: '선예매', at: '2026-12-22T20:00:00+09:00', until: '2026-12-22T23:59:00+09:00' },
    { label: '일반예매', at: '2026-12-24T20:00:00+09:00' },
  ];

  it('첫 단계 전이면 before, 남은 시간이 맞다', () => {
    const p = openPhase(stages, NOW);
    expect(p.kind).toBe('before');
    if (p.kind === 'before') {
      expect(p.index).toBe(0);
      expect(p.msLeft).toBe(Date.parse(stages[0].at) - NOW);
    }
  });

  it('until이 있으면 그 시각까지 live', () => {
    const p = openPhase(stages, Date.parse('2026-12-22T23:00:00+09:00'));
    expect(p).toMatchObject({ kind: 'live', index: 0 });
  });

  it('선예매가 끝나면 다음 단계 before', () => {
    expect(openPhase(stages, Date.parse('2026-12-23T09:00:00+09:00'))).toMatchObject({ kind: 'before', index: 1 });
  });

  it('until이 없으면 오픈 뒤 2시간 동안 live, 그 뒤 after', () => {
    const at = Date.parse(stages[1].at);
    expect(openPhase(stages, at)).toMatchObject({ kind: 'live', index: 1 });
    expect(openPhase(stages, at + 2 * H - 1)).toMatchObject({ kind: 'live', index: 1 });
    expect(openPhase(stages, at + 2 * H)).toEqual({ kind: 'after' });
  });

  it('단계가 없으면 after', () => {
    expect(openPhase([], NOW)).toEqual({ kind: 'after' });
  });
});

describe('openPhase 표기(KST)', () => {
  it('kstLabel·kstShort', () => {
    expect(kstLabel('2026-11-12T03:00:00Z')).toBe('11월 12일(목) 12:00');
    expect(kstShort('2026-11-12T03:00:00Z')).toBe('11.12 12:00');
  });

  it('kstDayDiff는 KST 날짜로 센다(UTC 자정 경계와 무관)', () => {
    // 2026-12-21 23:30 KST 기준, 다음날 00:10 KST는 D-1
    const late = Date.parse('2026-12-21T23:30:00+09:00');
    expect(kstDayDiff('2026-12-22T00:10:00+09:00', late)).toBe(1);
    expect(kstDayDiff('2026-12-21T08:00:00+09:00', late)).toBe(0);
  });

  it('hms', () => {
    expect(hms(2 * H + 13 * 60_000 + 5_000)).toBe('02:13:05');
    expect(hms(-5)).toBe('00:00:00');
  });

  it('badgeText: 단계별 문구', () => {
    const one = (at: number): StageLite[] => [{ label: '일반예매', at: iso(at) }];
    expect(badgeText(one(NOW - 3 * H), NOW)).toBeNull();
    expect(badgeText(one(NOW - H), NOW)).toEqual({ text: '티켓오픈 진행 중', hot: true });
    expect(badgeText(one(NOW + 12 * 60_000), NOW)).toEqual({ text: '티켓오픈 12분 전', hot: true });
    expect(badgeText(one(Date.parse('2026-12-21T20:00:00+09:00')), NOW)).toEqual({ text: '티켓오픈 오늘 20:00', hot: true });
    expect(badgeText(one(Date.parse('2026-12-22T20:00:00+09:00')), NOW)).toEqual({ text: '티켓오픈 내일 20:00', hot: true });
    expect(badgeText(one(Date.parse('2026-12-24T20:00:00+09:00')), NOW)).toEqual({ text: '티켓오픈 D-3 · 12.24 20:00', hot: true });
    expect(badgeText(one(Date.parse('2027-01-10T20:00:00+09:00')), NOW)).toEqual({ text: '티켓오픈 D-20 · 1.10 20:00', hot: false });
    const multi: StageLite[] = [
      { label: '팬클럽 선예매', at: '2026-12-24T20:00:00+09:00' },
      { label: '일반예매', at: '2026-12-26T20:00:00+09:00' },
    ];
    expect(badgeText(multi, NOW)?.text).toBe('선예매 D-3 · 12.24 20:00');
  });
});

describe('nextStepKind: 연습 안내(티켓팅 / 취켓팅)', () => {
  it('오픈 일정 발표 전, 예매 링크 없음 → soon + 티켓팅 연습', () => {
    expect(nextStepKind(ev(), NOW)).toEqual({ kind: 'soon', days: 51, practice: 'ticketing' });
  });

  it('오픈 전 → 상단 카운트다운이 안내(none), 연습은 티켓팅', () => {
    const r = nextStepKind(ev({ stages: [{ label: '일반예매', at: iso(NOW + 48 * H) }] }), NOW);
    expect(r).toMatchObject({ kind: 'none', practice: 'ticketing' });
  });

  it('오픈 중(live) → none, 연습은 티켓팅', () => {
    const r = nextStepKind(ev({ stages: [{ label: '일반예매', at: iso(NOW - H) }] }), NOW);
    expect(r).toMatchObject({ kind: 'none', practice: 'ticketing' });
  });

  it('오픈 단계가 모두 지남 → sale + 취켓팅 연습', () => {
    const r = nextStepKind(ev({ stages: [{ label: '일반예매', at: iso(NOW - 5 * H) }] }), NOW);
    expect(r).toEqual({ kind: 'sale', days: 51, practice: 'cancel' });
  });

  it('오픈 시각이 없어도 예매처 상품 링크가 있으면 → 취켓팅 연습', () => {
    expect(nextStepKind(ev({ onSale: true }), NOW)).toEqual({ kind: 'sale', days: 51, practice: 'cancel' });
  });

  it('예매 링크가 있어도 다음 오픈 단계 전이면 카운트다운 우선(none), 연습은 취켓팅', () => {
    const r = nextStepKind(ev({ onSale: true, stages: [{ label: '일반예매', at: iso(NOW + 24 * H) }] }), NOW);
    expect(r).toMatchObject({ kind: 'none', practice: 'cancel' });
  });

  it('판매 종료(closed) → 연습 없음, 안내도 없음', () => {
    expect(nextStepKind(ev({ onSale: true, closed: true }), NOW)).toEqual({ kind: 'none', days: 51, practice: 'none' });
    expect(nextStepKind(ev({ closed: true }), NOW)).toMatchObject({ kind: 'none', practice: 'none' });
  });

  it('공연 7일 전부터 → week(판매 종료여도 가는 길 안내는 남는다)', () => {
    expect(nextStepKind(ev({ start: '2026-12-28', end: '2026-12-28', onSale: true }), NOW)).toEqual({ kind: 'week', days: 7, practice: 'cancel' });
    expect(nextStepKind(ev({ start: '2026-12-29', end: '2026-12-29', onSale: true }), NOW)).toMatchObject({ kind: 'sale', days: 8 });
    expect(nextStepKind(ev({ start: '2026-12-22', end: '2026-12-22', closed: true }), NOW)).toEqual({ kind: 'week', days: 1, practice: 'none' });
  });

  it('공연 중(시작일 지남, 종료일 전) → week, days 0', () => {
    expect(nextStepKind(ev({ start: '2026-12-20', end: '2026-12-22', onSale: true }), NOW)).toEqual({ kind: 'week', days: 0, practice: 'cancel' });
  });

  it('끝난 공연 → none', () => {
    expect(nextStepKind(ev({ start: '2026-12-19', end: '2026-12-20', onSale: true }), NOW)).toMatchObject({ kind: 'none', days: 0 });
  });

  it('날짜가 비면 none', () => {
    expect(nextStepKind(ev({ start: '', end: '' }), NOW).kind).toBe('none');
  });

  it('KST 날짜 기준: UTC로는 전날인 KST 새벽에도 오늘로 센다', () => {
    // 2026-12-21 01:00 KST = 2026-12-20 16:00 UTC. 12-20에 끝난 공연은 이미 끝, 12-21 공연은 오늘(days 0)
    const dawn = Date.parse('2026-12-21T01:00:00+09:00');
    expect(nextStepKind(ev({ start: '2026-12-20', end: '2026-12-20', onSale: true }), dawn).kind).toBe('none');
    expect(nextStepKind(ev({ start: '2026-12-21', end: '2026-12-21', onSale: true }), dawn)).toEqual({ kind: 'week', days: 0, practice: 'cancel' });
  });
});
