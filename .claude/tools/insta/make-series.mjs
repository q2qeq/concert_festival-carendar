// 인스타 연재 게시물을 데이터(events.json)로 뽑는다. 이미지 + caption.md(글·해시태그·대체 텍스트).
//   node make-series.mjs week 2026-12-21           그 주(월~일) 이번 주 열리는 티켓 + 릴스·스토리
//        --from=2026-12-15  주 중간에 올릴 때 그날부터 남은 오픈만
//   node make-series.mjs tomorrow <공연id>          내일 열려요(오픈 전날)
//   node make-series.mjs setlist <공연id> [날짜]     어젯밤 셋리스트(setlists 맨 앞 또는 그 날짜)
//   node make-series.mjs song <공연id>              처음이면 이 한 곡(signatureSong)
// 옵션: --talk=대사.json  {"title":"대화 장 제목","lines":[["노을이","..."],["새벽이","..."]]}
//       --out=폴더 (기본 marketing/instagram/posts/<날짜>-<연재>-<id>)
// 고양이 대사 기본값은 데이터에 있는 사실로만 만든다. 매주 새로 쓰려면 --talk로 바꾼다.
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {
  tiny, josa, ROOT, events, ev, poster, cat, formSvg, md, hm, wd, dmd, won, todayKst, mmdd, esc, short, venueShort,
  vendorOf, stagesOf, priceText, GENRE_TAG, nameTags, foot, talk, chip, credit, hero, render, imgData,
} from './cards.mjs';

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
const [kind, key, extra] = args.filter((a) => !a.startsWith('--'));
const today = todayKst();
const check = `${mmdd(today)} 확인`;
const talkOverride = opt.talk ? JSON.parse(readFileSync(opt.talk, 'utf8')) : null;
const talksHtml = (lines) => `<div class="talks">${lines.map(([who, text], i) => talk(who, text, i % 2 === 1)).join('')}</div>`;
const outDir = (name) => opt.out ?? new URL(`marketing/instagram/posts/${name}`, ROOT).pathname;
const SHOTS = opt.shots ?? path.join(os.tmpdir(), 'insta-shots');
const writeCaption = (dir, text) => { writeFileSync(path.join(dir, 'caption.md'), text); console.log('saved', path.join(dir, 'caption.md')); };
const tagLine = (tags) => [...new Set(tags)].slice(0, 10).join(' ');
const alt = (list) => list.map((t, i) => `${i + 1}. ${t}`).join('\n');

if (kind === 'week') await week(key);
else if (kind === 'tomorrow') await tomorrow(ev(key));
else if (kind === 'setlist') await setlist(ev(key), extra);
else if (kind === 'song') await song(ev(key));
else { console.log(readFileSync(new URL(import.meta.url)).toString().split('\n').slice(0, 9).join('\n')); process.exit(1); }

// ── 이번 주 열리는 티켓
async function week(monday) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(monday ?? '')) throw new Error('week 다음에 월요일 날짜(YYYY-MM-DD)를 넣어 주세요');
  const wk0 = Date.parse(`${monday}T00:00:00+09:00`), t1 = wk0 + 7 * 86400_000;
  const from = opt.from ? Date.parse(`${opt.from}T00:00:00+09:00`) : wk0;
  const t0 = Math.max(wk0, from);
  const rest = t0 > wk0; // 주 중간부터 남은 오픈만
  const sunday = new Date(t1 - 86400_000 + 9 * 3600_000).toISOString().slice(0, 10);
  const range = `${mmdd(monday).replace('/', '.')} – ${mmdd(sunday).replace('/', '.')}`;
  const opens = [];
  for (const e of events) {
    if ((e.status ?? 'scheduled') === 'cancelled') continue;
    for (const s of stagesOf(e)) { const t = Date.parse(s.at); if (t >= t0 && t < t1) opens.push({ e, s }); }
  }
  opens.sort((a, b) => Date.parse(a.s.at) - Date.parse(b.s.at));
  if (!opens.length) { console.log(`${monday} 주에는 데이터에 있는 티켓 오픈이 없어요.`); return; }
  const uniq = [...new Map(opens.map((o) => [o.e.id, o.e])).values()];
  const n = opens.length;
  const genres = Object.entries(uniq.reduce((m, e) => ((m[e.genre] = (m[e.genre] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  const genreLine = genres.map(([g, c]) => `${g === '재즈/내한' ? '재즈' : g} ${c}`).join(' · ');
  const label = (s) => (s.label === '티켓 오픈' ? '티켓 오픈' : s.label);
  const title = n <= 2 ? `이번 주는 ${opens.map((o) => short(o.e.artist)).join(', ')}` : rest ? `이번 주, 아직 <em>${n}번</em> 남았어요` : `이번 주, 티켓이 <em>${n}번</em> 열려요`;
  const cols = uniq.length >= 3 ? 3 : uniq.length;
  const cover = `<div class="s"><div class="mosaic" style="grid-template-columns:repeat(${cols},1fr);${uniq.length < 3 ? 'width:' + (cols * 300) + 'px' : ''}">${uniq.slice(0, 6).map((e) => `<div class="poster"><img src="${poster(e)}"></div>`).join('')}</div>
    <div class="ht" style="margin-top:36px">${title}</div>
    <div class="hs">${md(opens[0].s.at).split('(')[0]} – ${md(opens[n - 1].s.at).split('(')[0]} · ${genreLine}</div>${credit}`;
  const row = ({ e, s }) => `<div class="row"><div class="poster"><img src="${poster(e)}"></div><div>
    <div class="t">${md(s.at)} ${hm(s.at)}</div><div class="a">${esc(short(e.artist))}</div><div class="m">${esc(label(s))} · ${esc(venueShort(e.venue))}${vendorOf(e) ? ` · ${vendorOf(e)}` : ''}</div></div></div>`;
  const total = 1 + Math.ceil(n / 4) + 1;
  const first = opens[0];
  const pages = [];
  for (let i = 0; i < n; i += 4) pages.push(opens.slice(i, i + 4));
  // 대화 장: 기본은 가장 바쁜 요일과 첫 오픈
  const byDay = opens.reduce((m, o) => ((m[wd(o.s.at)] = (m[wd(o.s.at)] ?? 0) + 1), m), {});
  const [busyDay, busyN] = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
  const dflt = {
    title: n === 1 ? `${wd(first.s.at)}요일 <em>${hm(first.s.at)}</em>,<br>하나뿐이에요` : busyN >= 2 ? `${busyDay}요일에만<br><em>${busyN}번</em> 열려요` : `${wd(first.s.at)}요일 <em>${hm(first.s.at)}</em>부터`,
    lines: [['노을이', n === 1 ? `${wd(first.s.at)}요일 ${hm(first.s.at)} ${esc(short(first.e.artist))} 하나야. 놓치지 말자!` : `첫 오픈은 ${wd(first.s.at)}요일 ${hm(first.s.at)} ${esc(tiny(first.e.artist))}!`], ['새벽이', '알림은 공연마다 켜야 와. 프로필 링크 → 티켓오픈 일정.']],
  };
  const t = talkOverride ?? dflt;
  const span = (a, b) => { const x = md(a).split('(')[0], y = md(b).split('(')[0]; return x === y ? md(a) : `${x} – ${y}`; };
  const coverHtml = n <= 2
    ? hero(first.e, { series: '이번 주 열리는 티켓', facts: opens.flatMap((o) => [[md(o.s.at), hm(o.s.at), 'eye']]), title: `이번 주는 ${opens.map((o) => esc(short(o.e.artist))).join(', ')}`,
      sub: `${opens.map((o) => `${md(o.s.at)} ${hm(o.s.at)} ${esc(o.s.label)}`).join(' · ')}`, n: 1, total, check, who: 'godeung' })
    : cover + foot(1, total, check) + '</div>';
  const items = [{ file: 'week-01.png', html: coverHtml }];
  pages.forEach((p, i) => items.push({ file: `week-0${i + 2}.png`, html: `<div class="s">${chip('이번 주 열리는 티켓', span(p[0].s.at, p[p.length - 1].s.at))}<div class="rows">${p.map(row).join('')}</div>${credit}${foot(i + 2, total, check)}</div>` }));
  items.push({ file: `week-0${total}.png`, html: `<div class="s">${chip('이번 주 열리는 티켓')}<h2>${t.title}</h2>${talksHtml(t.lines)}${foot(total, total, check)}</div>` });
  // 스토리·릴스 표지·릴스 배경
  items.push({ file: 'story.png', w: 1080, h: 1920, html: `<div class="v">${chip('이번 주 열리는 티켓', range)}<h1 style="font-size:104px">${n <= 2 ? '이번 주 오픈' : rest ? `아직<br><em>${n}번</em> 남았어요` : `티켓이<br><em>${n}번</em> 열려요`}</h1>
    <div style="margin-top:44px;font-size:40px;line-height:1.7;font-weight:700">${opens.slice(0, 8).map((o) => `<div><span class="eye">${wd(o.s.at)} ${hm(o.s.at)}</span> ${esc(tiny(o.e.artist))}</div>`).join('')}${n > 8 ? `<div style="color:#8c867c">외 ${n - 8}번</div>` : ''}</div>
    <div style="position:absolute;left:90px;right:90px;bottom:300px;border:3px dashed #403b35;border-radius:20px;padding:30px;text-align:center;font-size:32px;color:#8c867c">링크 스티커 자리 → jikgwannyang.com/ticket-open/</div></div>` });
  items.push({ file: 'reel-cover.png', w: 1080, h: 1920, html: `<div style="width:1080px;height:1920px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
    ${chip('이번 주 열리는 티켓', range).replace('class="chip"', 'class="chip" style="align-self:center;font-size:36px"')}
    <h1 style="font-size:120px;margin-top:40px">${n <= 2 ? '이번 주 오픈' : rest ? `이번 주,<br>아직 <em>${n}번</em>` : `이번 주,<br>티켓이 <em>${n}번</em>`}</h1><div style="margin-top:50px">${formSvg('calendar', 'godeung', 460)}</div></div>` });
  items.push({ file: 'reel-frame.png', w: 1080, h: 1920, html: `<div style="width:1080px;height:1920px;position:relative"><div style="position:absolute;bottom:230px;left:0;right:0;text-align:center;font-size:40px;color:#cfc8bb;font-weight:700">알림은 프로필 링크 → 티켓오픈 일정</div></div>` });
  const dir = outDir(`${opt.from ?? monday}-week`);
  await render(items, dir);
  // 릴스: 표지 1.2초 + 카드마다 2.6초
  const cards = items.filter((x) => /^week-\d+\.png$/.test(x.file)).map((x) => path.join(dir, x.file));
  const inputs = ['-loop', '1', '-t', '1.2', '-i', path.join(dir, 'reel-cover.png')];
  for (const c of cards) inputs.push('-loop', '1', '-t', '2.6', '-i', path.join(dir, 'reel-frame.png'), '-loop', '1', '-t', '2.6', '-i', c);
  let fc = '[0:v]scale=1080:1920,format=yuv420p,fps=30[s0];';
  cards.forEach((_, i) => { fc += `[${1 + i * 2}:v][${2 + i * 2}:v]overlay=0:285,format=yuv420p,fps=30[s${i + 1}];`; });
  fc += `${Array.from({ length: cards.length + 1 }, (_, i) => `[s${i}]`).join('')}concat=n=${cards.length + 1}:v=1[out]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', fc, '-map', '[out]', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', path.join(dir, 'reel.mp4')], { stdio: 'inherit' });
  console.log('saved', path.join(dir, 'reel.mp4'));
  const lines = opens.map((o) => `${wd(o.s.at)} ${hm(o.s.at)} ${tiny(o.e.artist)}${o.s.label !== '티켓 오픈' ? ` ${o.s.label}` : ''}`);
  const tags = ['#직관냥', '#내한공연', '#티켓오픈', '#티켓팅', ...uniq.flatMap((e) => GENRE_TAG[e.genre] ?? [])];
  writeCaption(dir, `# 이번 주 열리는 티켓 ${range}

게시물(week-01~0${total}) · 릴스(reel.mp4, 표지 reel-cover.png) · 스토리(story.png + 링크 스티커 jikgwannyang.com/ticket-open/)

\`\`\`
${n <= 2 ? `이번 주는 ${opens.map((o) => tiny(o.e.artist)).join(', ')}.` : rest ? `이번 주는 아직 ${n}번 남았어요.` : `이번 주는 ${n}번 열려요.`}

${lines.join('\n')}

알림은 공연마다 켜야 와요. 프로필 링크 → 티켓오픈 일정.

${tagLine(tags)}
\`\`\`

대체 텍스트
${alt([`이번 주 티켓이 열리는 공연 포스터 ${uniq.length}장`, ...pages.map((p) => `오픈 목록: ${p.map((o) => `${md(o.s.at)} ${hm(o.s.at)} ${short(o.e.artist)}`).join(', ')}`), '노을이와 새벽이가 이번 주 오픈 이야기를 해요'])}

확인: ${today} events.json 기준. 올리기 직전에 공연 페이지와 오픈 시각을 한 번 더 맞춘다.
`);
}

// ── 내일 열려요
// 예매 전에 판단이 걸리는 조건부터
function PRIO(l) { const i = ['매수 제한', '결제', '예매 마감', '티켓 수령', '관람 연령'].indexOf(l); return i < 0 ? 9 : i; }
async function tomorrow(e) {
  const st = stagesOf(e).filter((s) => Date.parse(s.at) > Date.now());
  const s = st[0] ?? stagesOf(e)[0];
  if (!s) throw new Error('이 공연에는 오픈 시각이 없어요');
  const vendor = vendorOf(e);
  const name = short(e.artist);
  const f = e.facts ?? {};
  const showWhen = f.items?.find((x) => x.label === '시작 시각')?.rows?.map((r) => `${r.label} ${r.value}`).join('<br>') ?? `${dmd(e.startDate)}${e.endDate !== e.startDate ? `·${dmd(e.endDate)}` : ''}${f.startTime ? ` ${f.startTime}` : ''}`;
  const factsRows = [
    ['오픈', `<span class="eye">${md(s.at)} ${hm(s.at)}</span>${vendor ? ` · ${vendor}` : ''}${s.label !== '티켓 오픈' ? ` · ${s.label}` : ''}`],
    ['공연', `${showWhen} · ${esc(venueShort(e.venue))}`],
    e.prices?.length ? ['가격', e.prices.map((p) => `${esc(p.label)} ${won(p.price)}`).join('<br>')] : null,
    ...(f.items ?? []).filter((x) => x.label !== '시작 시각' && x.value)
      .sort((a, b) => PRIO(a.label) - PRIO(b.label)).slice(0, 3).map((x) => [x.label, esc(x.value)]),
    f.age || f.runningTime ? ['관람', [f.runningTime, f.age].filter(Boolean).join(' · ')] : null,
  ].filter(Boolean);
  const sig = e.signatureSong;
  const dflt = {
    title: sig?.kind === 'signature' ? `「${esc(sig.title)}」<br>부른 그 ${esc(name)}` : `내일 <em>${hm(s.at)}</em>,<br>${esc(name)}`,
    lines: [
      ['노을이', sig?.reason ? `${sig.kind === 'signature' ? '대표곡' : '먼저 들어볼 곡은'} 「${esc(sig.title)}」! ${esc(sig.reason)}` : `${esc(name)} 내일 ${hm(s.at)}에 열려!`],
      ['새벽이', `${vendor ? `${vendor} ` : ''}로그인은 ${hm(s.at)} 10분 전에 끝내 둬.`],
    ],
  };
  const t = talkOverride ?? dflt;
  const practice = existsSync(path.join(SHOTS, 'practice-seats.png')) ? imgData(path.join(SHOTS, 'practice-seats.png')) : null;
  const total = practice ? 4 : 3;
  const items = [
    { file: 'tomorrow-01.png', html: hero(e, { series: '내일 열려요', facts: [['오픈', md(s.at), ''], ['', hm(s.at), 'eye'], ...(priceText(e) ? [['가격', priceText(e).replace(' – ', '<br>– '), '']] : vendor ? [['예매', vendor.replace(' · ', '<br>'), '']] : [])],
      title: `내일 ${hm(s.at).replace(':00', '시')}, ${esc(name)}`, sub: `${dmd(e.startDate)}${e.endDate !== e.startDate ? `·${dmd(e.endDate)}` : ''} ${esc(venueShort(e.venue))}${vendor ? ` · ${vendor}` : ''}`, n: 1, total, check }) },
    { file: 'tomorrow-02.png', html: `<div class="s">${chip('내일 열려요', esc(name))}<h2>열기 전에<br>이것만 보고 가요</h2>
      <table>${factsRows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</table>
      ${f.source ? `<p class="src">출처: ${esc(f.source.label)} · ${mmdd(f.checkedAt)} 확인</p>` : e.pricesSource ? `<p class="src">가격 출처: ${esc(e.pricesSource.label ?? e.pricesSource)} · ${mmdd(e.pricesCheckedAt)} 확인</p>` : ''}${foot(2, total, check)}</div>` },
    { file: 'tomorrow-03.png', html: `<div class="s">${chip('내일 열려요', esc(name))}<h2>${t.title}</h2>${talksHtml(t.lines)}${foot(3, total, check)}</div>` },
  ];
  if (practice) items.push({ file: 'tomorrow-04.png', html: `<div class="s">${chip('내일 열려요', esc(name))}<h2>오늘 밤에<br><em>한 판</em>만</h2><p class="sub">빈 좌석 잡기 30초 · 프로필 링크 → 도구</p><div class="shotbox" style="width:860px"><img src="${practice}" style="width:860px"></div>${foot(4, 4, '')}</div>` });
  const postDay = new Date(Date.parse(s.at) - 86400_000 + 9 * 3600_000).toISOString().slice(0, 10); // 올리는 날 = 오픈 전날
  const dir = outDir(`${postDay}-tomorrow-${e.id}`);
  await render(items, dir);
  writeCaption(dir, `# 내일 열려요 · ${name}

게시물(tomorrow-01~0${total}) · 오픈 전날 저녁에 올리고 스토리 카운트다운 스티커(${md(s.at)} ${hm(s.at)})

\`\`\`
내일 ${hm(s.at)}, ${name}${s.label !== '티켓 오픈' ? ` ${s.label}` : ''} 열려요.

${[vendor && `${vendor}`, `${dmd(e.startDate)}${e.endDate !== e.startDate ? `·${dmd(e.endDate)}` : ''} ${venueShort(e.venue)}`, e.prices?.length && e.prices.map((p) => `${p.label} ${won(p.price)}`).join(' · '), ...(f.items ?? []).filter((x) => x.label !== '시작 시각' && x.value).sort((a, b) => PRIO(a.label) - PRIO(b.label)).slice(0, 3).map((x) => `${x.label} ${x.value}`)].filter(Boolean).join('\n')}
${sig ? `\n${sig.kind === 'signature' ? '대표곡' : '먼저 들어볼 곡'} 「${sig.title}」.` : ''}
${f.source ? `${f.source.label} 기준, ${mmdd(f.checkedAt)} 확인.` : ''}

${tagLine(['#직관냥', ...nameTags(e), '#티켓팅', '#티켓오픈', ...(GENRE_TAG[e.genre] ?? [])])}
\`\`\`

대체 텍스트
${alt([`${name} 공연 포스터와 오픈 ${md(s.at)} ${hm(s.at)}`, '오픈·공연·가격·관람 조건 표', '노을이와 새벽이의 대화', ...(practice ? ['티켓팅 연습 빈 좌석 잡기 화면'] : [])])}
`);
}

// ── 어젯밤 셋리스트
async function setlist(e, date) {
  const sl = date ? e.setlists?.find((x) => x.date === date) : e.setlists?.[0];
  if (!sl?.songs?.length) throw new Error('셋리스트가 아직 없어요. setlists가 채워진 뒤에 다시 뽑아 주세요');
  const name = short(e.artist);
  const songs = sl.songs;
  const enc = songs.filter((x) => /^\(앵콜\)/.test(x)).length;
  const last = songs[songs.length - 1].replace(/^\(앵콜\)\s*/, '');
  const host = (() => { try { return new URL(sl.sourceUrl).hostname.replace(/^www\./, ''); } catch { return '공식 SNS·기사'; } })();
  const dflt = {
    title: enc ? `앵콜은<br><em>${enc}곡</em>이었어요` : `<em>${songs.length}곡</em>,<br>마지막은 「${esc(last)}」`,
    lines: [['노을이', `마지막 곡은 「${esc(last)}」였대. 다녀온 사람 손!`], ['새벽이', '못 간 사람은 이 순서대로 플레이리스트 만들면 돼.']],
  };
  const t = talkOverride ?? dflt;
  const small = songs.length > 24;
  const items = [
    { file: 'setlist-01.png', html: hero(e, { series: '어젯밤 셋리스트', facts: [['공연', dmd(sl.date), ''], ['곡 수', `${songs.length}곡`, ''], ...(enc ? [['앵콜', `${enc}곡`, '']] : [])],
      title: `${esc(name)} 서울, <em>${songs.length}곡</em>`, sub: `${dmd(sl.date)} ${esc(sl.venue ?? venueShort(e.venue))}`, n: 1, total: 3, check: host, who: 'godeung' }) },
    { file: 'setlist-02.png', html: `<div class="s">${chip('어젯밤 셋리스트', esc(name))}<ol class="set" style="${small ? 'font-size:24px' : ''}">${songs.map((x, i) => `<li class="${/^\(앵콜\)/.test(x) ? 'enc' : ''}"><span>${i + 1}</span>${esc(x.replace(/^\(앵콜\)\s*/, '앵콜 · '))}</li>`).join('')}</ol>${foot(2, 3, host)}</div>` },
    { file: 'setlist-03.png', html: `<div class="s">${chip('어젯밤 셋리스트', esc(name))}<h2>${t.title}</h2>${talksHtml(t.lines)}<p class="src">출처: ${esc(host)} ${esc(name)} ${sl.date} ${esc(sl.venue ?? '')}</p>${foot(3, 3, host)}</div>` },
  ];
  const dir = outDir(`${sl.date}-setlist-${e.id}`);
  await render(items, dir);
  writeCaption(dir, `# 어젯밤 셋리스트 · ${name} ${sl.date}

게시물(setlist-01~03) · 공연 다음 날

\`\`\`
${name} 서울, ${songs.length}곡.
${dmd(sl.date)} ${sl.venue ?? venueShort(e.venue)}.${enc ? ` 앵콜은 ${songs.filter((x) => /^\(앵콜\)/.test(x)).map((x) => `「${x.replace(/^\(앵콜\)\s*/, '')}」`).join(' ')}.` : ''}

전체 곡은 슬라이드에, 다녀온 분은 댓글로 제일 좋았던 곡 하나만.
출처 ${host}

${tagLine(['#직관냥', ...nameTags(e), '#셋리스트', '#내한공연'])}
\`\`\`

대체 텍스트
${alt([`${name} 공연 포스터와 ${songs.length}곡`, `셋리스트 ${songs.length}곡 전체`, '노을이와 새벽이의 대화'])}
`);
}

// ── 처음이면 이 한 곡
async function song(e) {
  const sig = e.signatureSong;
  if (!sig) throw new Error('이 공연에는 signatureSong이 없어요');
  const name = short(e.artist);
  const tshort = sig.title.replace(/\s*\(.*\)$/, '');
  const when = `${dmd(e.startDate)}${e.endDate !== e.startDate ? `–${dmd(e.endDate)}` : ''}`;
  const dflt = {
    title: sig.reason ? esc(sig.reason) : `${esc(name)}의 「${esc(tshort)}」`,
    lines: [['노을이', '공식 채널 영상이 공연 페이지에 바로 붙어 있어.'], ['새벽이', `공연은 ${when} ${esc(venueShort(e.venue))}.`]],
  };
  const t = talkOverride ?? dflt;
  const items = [
    { file: 'song-01.png', html: hero(e, { series: '처음이면 이 한 곡', facts: [['한 곡', esc(tshort), ''], ['공연', when, ''], ['', esc(venueShort(e.venue)), '']],
      title: `처음이면 <em>'${esc(tshort)}'</em>${/[a-zA-Z0-9]$/.test(tshort) ? '부터' : ''}`, sub: `${esc(name)}${sig.kind === 'signature' ? ' · 대표곡' : ' · 먼저 들어볼 곡'}`, n: 1, total: 3, check: mmdd(sig.checkedAt) + ' 확인' }) },
    { file: 'song-02.png', html: `<div class="s">${chip('처음이면 이 한 곡', esc(tshort))}<h2 style="font-size:64px">${t.title}</h2>${talksHtml(t.lines)}
      <p class="src">출처: ${esc(sig.reasonSource?.label ?? '')} · 영상: ${esc(sig.channel)}</p>${foot(2, 3, mmdd(sig.checkedAt) + ' 확인')}</div>` },
    { file: 'song-03.png', html: `<div class="s">${chip('처음이면 이 한 곡', esc(tshort))}<h2>한 곡 듣고 나면<br>공연이 궁금해져요</h2>
      <p class="sub">${when} ${esc(venueShort(e.venue))}</p><div class="cta">프로필 링크 → ${esc(name)}</div>
      <div style="position:absolute;right:60px;bottom:120px">${formSvg('headphones', 'cheese', 420)}</div>${foot(3, 3, '')}</div>` },
  ];
  const dir = outDir(`${today}-song-${e.id}`);
  await render(items, dir);
  writeCaption(dir, `# 처음이면 이 한 곡 · ${name} 「${sig.title}」

게시물(song-01~03) · 주 1회, 공연 2~4주 전

\`\`\`
${josa(name, '이', '가')} 처음이면 '${tshort}'부터.
${sig.reason ?? ''}

공연은 ${when} ${venueShort(e.venue)}.
공식 채널 영상은 공연 페이지에 있어요.

출처 ${sig.reasonSource?.label ?? ''}

${tagLine(['#직관냥', ...nameTags(e), `#${tshort.replace(/\s+/g, '')}`, ...(GENRE_TAG[e.genre] ?? []), '#내한공연'])}
\`\`\`

대체 텍스트
${alt([`${name} 공연 포스터와 한 곡 '${tshort}'`, sig.reason ?? '곡 소개', `${when} ${venueShort(e.venue)} 안내`])}
`);
}
