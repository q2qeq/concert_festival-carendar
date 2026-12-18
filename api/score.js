// 포도알 챌린지 순위 API (Vercel Serverless Function).
// 저장소: Redis. 연결 방식 두 가지를 모두 지원한다.
//   1) REDIS_URL (redis://...) - Vercel Marketplace의 Redis 연동이 넣어주는 값 (node-redis로 접속)
//   2) UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (또는 KV_REST_API_URL / KV_REST_API_TOKEN) - REST 방식
// 환경변수가 하나도 없으면 503을 돌려주고, 게임 화면은 순위 부분만 조용히 숨긴다.
//
// 저장하는 것: 점수 구간별 인원수(히스토그램)와 전체 참가자 수뿐. 닉네임/IP/기기 정보는 저장하지 않는다.
// (IP는 남용 방지용 카운터 키로만 쓰고 1시간 뒤 자동 삭제된다.)
import { createClient } from 'redis';

const REST_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const REDIS_URL = process.env.REDIS_URL;

const BUCKET = 200; // 점수 200점 단위로 묶어서 센다
// 2026-12-18 개편: 한 번의 예매를 처음부터 끝까지(날짜·회차 → 대기열 → 보안문자 → 구역·좌석 → 결제) 하는 방식으로 바뀌어
// 점수 체계가 달라졌다. 예전 기록과 섞이지 않게 키를 practice3:·chal3:로 새로 쓴다.
//   전체 도전 점수 = 잡은 등급 점수(VIP 6000, R 4800, S 3600) + 오픈부터 좌석까지 걸린 시간 보너스(최대 4000). 못 잡으면 최대 1000.
const MAX_SCORE = 10000;
const GRADE_PTS = { VIP: 6000, R: 4800, S: 3600 };
const KP = 'practice3';
const HOURLY_LIMIT = 60; // 단계 연습은 한 판이 짧아 더 자주 제출된다

// commands: [['INCR','k'], ['HGETALL','h'], ...] -> 각 명령의 결과 배열
async function redis(commands) {
  if (REDIS_URL) {
    const client = createClient({ url: REDIS_URL, socket: { connectTimeout: 4000, reconnectStrategy: false } });
    client.on('error', () => {});
    await client.connect();
    try {
      const out = [];
      for (const c of commands) out.push(await client.sendCommand(c.map(String)));
      return out;
    } finally {
      client.disconnect().catch(() => {});
    }
  }
  const res = await fetch(`${REST_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  return (await res.json()).map((r) => r.result);
}


// ── 초기 추정용 기준 분포 ─────────────────────────────────────────────────
// 참가자가 아직 적을 때 "상위 몇 %"가 한두 명 때문에 널뛰지 않도록, 일반적인 반응속도 기준의
// 정규분포(평균 6200점, 표준편차 3000점)를 가상의 150명 분량으로 함께 반영해서 추정한다.
// 이건 실제 참가자가 아니라 "샘플 분포"이고, 실제 참가자가 PRIOR_UNTIL명 이상이 되면 쓰지 않는다.
// 응답의 estimated=true일 때 화면은 반드시 "추정치"라고 표시한다 (참가자 수로 보여주지 않음).
const PRIOR_MEAN = 6000, PRIOR_SD = 2200, PRIOR_WEIGHT = 150, PRIOR_UNTIL = 300;
function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
function priorHist(mean = PRIOR_MEAN, sd = PRIOR_SD, bucket = BUCKET, max = MAX_SCORE) {
  const cdf = (x) => 0.5 * (1 + erf((x - mean) / (sd * Math.SQRT2)));
  const out = {};
  const lo0 = cdf(0), hi0 = cdf(max);
  for (let b = 0; b * bucket < max; b++) {
    out[b] = (PRIOR_WEIGHT * (cdf((b + 1) * bucket) - cdf(b * bucket))) / (hi0 - lo0);
  }
  return out;
}

// lowerIsBetter: 반응시간(ms)처럼 작을수록 잘한 기록이면 true
function topPercent(hist, bucket, lowerIsBetter = false) {
  let total = 0, better = 0, same = 0;
  for (const [k, v] of Object.entries(hist)) {
    const n = Number(v), b = Number(k);
    total += n;
    if (lowerIsBetter ? b < bucket : b > bucket) better += n;
    else if (b === bucket) same += n;
  }
  if (total === 0) return { total: 0, top: 50 };
  const top = Math.min(99, Math.max(1, Math.round(((better + same / 2) / total) * 100)));
  return { total, top };
}

// ── 단계별 연습 순위 (2026-11-14, 2026-12-18 개편) ─────────────────────────
// 전체 도전과 섞이지 않도록 단계마다 따로 센다. 기록 하나(value)만 받는다.
//   btn : 오픈부터 날짜·회차를 고르고 예매하기를 누를 때까지 3번 평균(ms). 놓침 8000ms, 일찍 누름마다 +300ms. 작을수록 좋다.
//   captcha: 보안문자 3번 평균(ms) + 틀림마다 3000ms. 작을수록 좋다.
//   seat: 좌석 잡기 3라운드 점수(라운드당 최대 1000). 클수록 좋다.
//   cancel: 취켓팅 점수. 취소표 5장(장당 최대 1000). 클수록 좋다.
const STAGES = {
  btn: { bucket: 50, max: 20000, min: 100, lower: true, mean: 1700, sd: 700 },
  captcha: { bucket: 100, max: 60000, min: 800, lower: true, mean: 5500, sd: 2000 },
  seat: { bucket: 100, max: 3000, min: 0, lower: false, mean: 1500, sd: 700 },
  cancel: { bucket: 100, max: 5000, min: 0, lower: false, mean: 1800, sd: 1100 },
};
const STAGE_SEATS = { seat: 3, cancel: 5 };

async function stageRank(res, stage, b) {
  const cfg = STAGES[stage];
  const value = Number(b.value);
  let valid = Number.isInteger(value) && value >= cfg.min && value <= cfg.max;
  if (stage === 'seat' || stage === 'cancel') {
    const got = Number(b.got), avg = Number(b.avg);
    valid = valid && Number.isInteger(got) && got >= 0 && got <= STAGE_SEATS[stage] && value <= got * 1000 &&
      (got === 0 || (Number.isFinite(avg) && avg >= 150 && avg <= 60000));
  }
  if (!valid) return res.status(400).json({ error: 'invalid_score' });
  const bucket = Math.floor(value / cfg.bucket);
  const [, flat] = await redis([
    ['HINCRBY', `${KP}:stage:${stage}:hist`, String(bucket), 1],
    ['HGETALL', `${KP}:stage:${stage}:hist`],
  ]);
  const real = toHist(flat);
  const realTotal = Object.values(real).reduce((a, v) => a + Number(v), 0);
  const estimated = realTotal < PRIOR_UNTIL;
  let hist = real;
  if (estimated) {
    hist = { ...priorHist(cfg.mean, cfg.sd, cfg.bucket, cfg.max) };
    for (const [k, v] of Object.entries(real)) hist[k] = (hist[k] || 0) + Number(v);
  }
  const { top } = topPercent(hist, bucket, cfg.lower);
  return res.status(200).json({ total: realTotal, top, estimated });
}

function toHist(flat) {
  if (flat && !Array.isArray(flat)) return flat; // 객체로 오는 클라이언트도 지원
  const out = {};
  for (let i = 0; i < (flat || []).length; i += 2) out[flat[i]] = flat[i + 1];
  return out;
}

// 남용 방지: IP별 시간당 제출 횟수(전체·단계 합산). IP는 1시간 뒤 사라지는 카운터 키로만 쓴다.
async function overLimit(req) {
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const hour = Math.floor(Date.now() / 3600000);
  const rlKey = `${KP}:rl:${ip}:${hour}`;
  const [count] = await redis([['INCR', rlKey], ['EXPIRE', rlKey, 3600]]);
  return count > HOURLY_LIMIT;
}

// ── 오픈 대비 챌린지 (2026-11-28) ─────────────────────────────────────────
// 곧 티켓이 열리는 공연마다 전체 도전 점수로 순위를 매긴다. 연습 화면이 공연(challenge)을 고른다.
// 저장: 정렬 집합 chal3:<공연id>(2026-12-18 전 기록은 chal:) 에 기기별 최고 점수. 기기 id는 연습 화면이 만든 무작위 문자열이고
// 사람·IP와 연결되지 않는다. 공연 수는 chal3:index로 묶고, 오픈이 지나면 볼 일이 없어 45일 뒤 지운다.
const CH_EVENT = /^[a-z0-9][a-z0-9_-]{0,99}$/i;
const CH_DEVICE = /^[a-z0-9]{16,32}$/;
const CH_MAX = 500;
const CH_KEEP = 45 * 24 * 3600;

// ── 공연장별 순위 (2026-12-19) ───────────────────────────────────────────
// 전체 도전 점수를 고른 공연장(연습용 배치도)별로도 센다. 기준 분포를 섞지 않고 실제 참가 기록만 쓰고,
// VENUE_MIN판이 쌓이기 전에는 순위를 돌려주지 않는다(화면에 나오지 않는다). 공연장 수는 practice3:venues로 묶는다.
const VENUE_KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;
const VENUE_MAX = 120, VENUE_MIN = 30;
async function venueRank(slug, bucket) {
  const key = `${KP}:venue:${slug}:hist`;
  const [known, count] = await redis([['SISMEMBER', `${KP}:venues`, slug], ['SCARD', `${KP}:venues`]]);
  if (!Number(known)) {
    if (Number(count) >= VENUE_MAX) return undefined;
    await redis([['SADD', `${KP}:venues`, slug]]);
  }
  const [, flat] = await redis([['HINCRBY', key, String(bucket), 1], ['HGETALL', key]]);
  const { total, top } = topPercent(toHist(flat), bucket);
  return total >= VENUE_MIN ? { n: total, top } : { n: total };
}

async function challengeState(id, device) {
  const key = `chal3:${id}`;
  const [n, topRow, rank, mine] = await redis([
    ['ZCARD', key],
    ['ZREVRANGE', key, 0, 0, 'WITHSCORES'],
    device ? ['ZREVRANK', key, device] : ['ZCARD', key],
    device ? ['ZSCORE', key, device] : ['ZCARD', key],
  ]);
  const out = { n: Number(n) || 0, top: topRow && topRow[1] != null ? Number(topRow[1]) : null };
  if (device && rank != null) { out.rank = Number(rank) + 1; out.best = Number(mine); }
  return out;
}

async function challengeSubmit(id, device, score) {
  const key = `chal3:${id}`;
  const [known, count] = await redis([['SISMEMBER', 'chal3:index', key], ['SCARD', 'chal3:index']]);
  if (!Number(known)) {
    if (Number(count) >= CH_MAX) return null;
    await redis([['SADD', 'chal3:index', key]]);
  }
  // GT: 이 기기의 예전 기록보다 높을 때만 바꾼다(처음이면 넣는다)
  await redis([['ZADD', key, 'GT', score, device], ['EXPIRE', key, CH_KEEP]]);
  return challengeState(id, device);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!REDIS_URL && !(REST_URL && REST_TOKEN)) return res.status(503).json({ error: 'ranking_unavailable' });
  if (req.method === 'GET') {
    const id = String(req.query?.challenge ?? '');
    const device = String(req.query?.device ?? '');
    if (!CH_EVENT.test(id) || (device && !CH_DEVICE.test(device))) return res.status(400).json({ error: 'invalid' });
    try { return res.status(200).json(await challengeState(id, device || '')); } catch { return res.status(502).json({ error: 'ranking_error' }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const stage = typeof b.stage === 'string' && b.stage !== 'full' ? b.stage : null;
  if (stage) {
    if (!STAGES[stage]) return res.status(400).json({ error: 'invalid_stage' });
    try {
      if (await overLimit(req)) return res.status(429).json({ error: 'rate_limited' });
      return await stageRank(res, stage, b);
    } catch {
      return res.status(502).json({ error: 'ranking_error' });
    }
  }
  const score = Number(b.score), secure = Number(b.secure), btn = Number(b.btn);
  const grade = typeof b.grade === 'string' ? b.grade : '';
  const gp = GRADE_PTS[grade];
  const valid =
    Number.isInteger(score) && score >= 0 && score <= MAX_SCORE &&
    // 잡은 등급 점수 + 시간 보너스(최대 4000). 못 잡았으면 예매하기 점수(최대 1000)뿐이다.
    (grade === '' ? score <= 1000 : gp !== undefined && score >= gp && score <= gp + 4000 &&
      // 오픈부터 좌석까지: 날짜·회차·대기열·좌석을 사람이 거치는 데 1.5초는 걸린다
      Number.isFinite(secure) && secure >= 1500 && secure <= 180000) &&
    // 예매하기 반응(ms): 놓침은 -1
    (b.btn === undefined || btn === -1 || (Number.isFinite(btn) && btn >= 100 && btn <= 60000));
  if (!valid) return res.status(400).json({ error: 'invalid_score' });

  try {
    if (await overLimit(req)) return res.status(429).json({ error: 'rate_limited' });

    const bucket = Math.floor(score / BUCKET);
    const [, , flat] = await redis([
      ['HINCRBY', `${KP}:hist`, String(bucket), 1],
      ['INCR', `${KP}:total`],
      ['HGETALL', `${KP}:hist`],
    ]);
    const real = toHist(flat);
    const realTotal = Object.values(real).reduce((a, v) => a + Number(v), 0);
    const estimated = realTotal < PRIOR_UNTIL;
    let hist = real;
    if (estimated) {
      hist = { ...priorHist() };
      for (const [k, v] of Object.entries(real)) hist[k] = (hist[k] || 0) + Number(v);
    }
    const { top } = topPercent(hist, bucket);
    let challenge;
    if (typeof b.challenge === 'string' && CH_EVENT.test(b.challenge) && typeof b.device === 'string' && CH_DEVICE.test(b.device)) {
      try { challenge = (await challengeSubmit(b.challenge, b.device, score)) ?? undefined; } catch { /* 챌린지 없이도 순위는 돌려준다 */ }
    }
    let venue;
    if (typeof b.venue === 'string' && VENUE_KEY.test(b.venue)) {
      try { venue = await venueRank(b.venue, bucket); } catch { /* 공연장 순위 없이도 순위는 돌려준다 */ }
    }
    return res.status(200).json({ total: realTotal, top, estimated, challenge, venue });
  } catch {
    return res.status(502).json({ error: 'ranking_error' });
  }
}
