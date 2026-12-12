// 시안 게시물이 폰에서 보이는 모습: 피드 게시물 화면(좋아요·글)과 댓글 창.
//   node make-screens.mjs <시안폴더(concept-2026-12)>
// 좋아요 수·댓글은 새 계정 기준의 예시다. 화면 위에 '시안 · 예시'를 표시한다.
// 인스타와 비슷한 일반 화면 구성으로 그리고, 로고는 쓰지 않는다.
import { chromium } from '../shots/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { mascotSvg } from '../../../src/lib/mascot.mjs';

const dir = process.argv[2];
const img = (f) => `data:image/png;base64,${readFileSync(path.join(dir, f)).toString('base64')}`;
const face = (who, size) => mascotSvg('face', who, size, false);

const I = {
  heart: '<path d="M12 20.5s-7.5-4.6-9.5-9.3C1.2 8 3.2 4.5 6.7 4.5c2 0 3.6 1.1 5.3 3.2 1.7-2.1 3.3-3.2 5.3-3.2 3.5 0 5.5 3.5 4.2 6.7-2 4.7-9.5 9.3-9.5 9.3z"/>',
  comment: '<path d="M20.5 12a8.5 8.5 0 1 1-3.4-6.8A8.5 8.5 0 0 1 20.5 12zm0 0L22 20l-5-1.6"/>',
  share: '<path d="M21.5 3 10 13.5M21.5 3l-7 18-4.5-7.5L2.5 9z"/>',
  save: '<path d="M6 3.5h12v17l-6-4.5-6 4.5z"/>',
  back: '<path d="M15 4 7 12l8 8"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  home: '<path d="M3.5 10.5 12 3.5l8.5 7V20.5h-6v-6h-5v6h-6z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  plus: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
  reels: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M3.5 8.5h17M10 3.5l3 5M15.5 3.5l3 5M10.5 11.5v6l5-3z"/>',
};
const ic = (k, size = 26, fill = false) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${fill ? 0 : 1.7}" stroke-linejoin="round" stroke-linecap="round">${I[k]}</svg>`;

const CSS = `
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
  * { box-sizing:border-box; margin:0; padding:0; }
  body { width:390px; height:844px; background:#000; color:#f5f5f5; font-family:Pretendard,'Apple SD Gothic Neo',sans-serif; overflow:hidden; font-size:14px; position:relative; }
  .sb { height:46px; display:flex; align-items:center; justify-content:space-between; padding:0 28px; font-weight:700; font-size:15px; }
  .sb small { font-size:10px; font-weight:600; color:#8c867c; border:1px solid #403b35; border-radius:4px; padding:1px 5px; }
  .nav { height:44px; display:flex; align-items:center; gap:14px; padding:0 12px; font-weight:800; font-size:17px; }
  .nav .t { flex:1; text-align:center; margin-right:38px; } .nav .t small { display:block; font-size:11px; font-weight:600; color:#a8a8a8; }
  .ph { display:flex; align-items:center; gap:10px; padding:8px 12px; }
  .av { width:34px; height:34px; border-radius:50%; background:#1a1816; border:1px solid #333; overflow:hidden; display:flex; align-items:center; justify-content:center; flex:none; }
  .av svg { width:33px; height:auto; margin-top:4px; }
  .ph b { font-size:14px; flex:1; } .ph .tag { font-weight:400; color:#a8a8a8; font-size:12px; display:block; }
  .pic { width:390px; height:487px; display:block; }
  .dots { display:flex; justify-content:center; gap:4px; margin-top:-26px; position:relative; }
  .dots i { width:6px; height:6px; border-radius:50%; background:#555; } .dots i.on { background:#3d95f0; }
  .act { display:flex; align-items:center; gap:16px; padding:10px 14px 6px; }
  .act .sp { flex:1; } .act .n { font-size:14px; font-weight:700; margin-left:-10px; }
  .likes { padding:2px 14px; font-weight:700; }
  .cap { padding:4px 14px 0; line-height:1.45; } .cap b { margin-right:4px; } .cap .m { color:#a8a8a8; }
  .meta { padding:6px 14px 0; color:#a8a8a8; font-size:13px; }
  .tab { position:absolute; left:0; right:0; bottom:0; height:78px; background:#000; border-top:1px solid #222; display:flex; justify-content:space-around; padding-top:12px; }
  .tab .me { width:26px; height:26px; border-radius:50%; overflow:hidden; border:1.5px solid #fff; background:#1a1816; display:flex; align-items:center; justify-content:center; }
  .tab .me svg { width:25px; height:auto; margin-top:3px; }
  /* 댓글 창 */
  .dim { position:absolute; inset:0; background:rgba(0,0,0,.55); }
  .sheet { position:absolute; left:0; right:0; bottom:0; top:150px; background:#262626; border-radius:16px 16px 0 0; }
  .grab { width:38px; height:4px; border-radius:2px; background:#5a5a5a; margin:8px auto 0; }
  .sheet h3 { text-align:center; font-size:15px; font-weight:800; padding:12px 0 10px; border-bottom:1px solid #363636; }
  .cm { display:flex; gap:10px; padding:12px 14px 4px; }
  .cm.rep { padding-left:56px; }
  .cav { width:32px; height:32px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:13px; color:#111; overflow:hidden; }
  .cav svg { width:31px; height:auto; margin-top:4px; }
  .cm .bd { flex:1; min-width:0; } .cm .u { font-size:13px; font-weight:700; } .cm .u span { font-weight:400; color:#a8a8a8; margin-left:6px; font-size:12px; }
  .cm .tx { font-size:14px; line-height:1.42; margin-top:2px; word-break:keep-all; } .cm .tx em { font-style:normal; color:#8fb6f7; }
  .cm .rp { font-size:12px; color:#a8a8a8; margin-top:5px; font-weight:600; }
  .cm .hv { color:#a8a8a8; text-align:center; font-size:11px; padding-top:6px; } .cm .hv.on { color:#ff3b5c; }
  .emo { position:absolute; left:0; right:0; bottom:64px; display:flex; justify-content:space-around; padding:8px 18px; border-top:1px solid #363636; font-size:13px; color:#cfcfcf; }
  .inp { position:absolute; left:0; right:0; bottom:0; height:64px; display:flex; align-items:center; gap:10px; padding:0 14px 12px; }
  .inp .av { width:32px; height:32px; }
  .inp div:last-child { flex:1; border:1px solid #444; border-radius:20px; padding:9px 14px; color:#8a8a8a; font-size:13px; }
`;
const bar = `<div class="sb"><span>9:41</span><small>시안 · 예시</small></div>`;
const tab = `<div class="tab">${ic('home', 27, true)}${ic('search', 27)}${ic('plus', 27)}${ic('reels', 27)}<div class="me">${face('cheese', 25)}</div></div>`;
const feed = (p) => `${bar}
  <div class="nav">${ic('back', 24)}<div class="t"><small>jikgwannyang</small>게시물</div></div>
  <div class="ph"><div class="av">${face('cheese', 33)}</div><b>jikgwannyang<span class="tag">${p.tag}</span></b>${ic('more', 20, true)}</div>
  <img class="pic" src="${img(p.file)}">
  <div class="act"><span style="${p.liked ? 'color:#ff3b5c' : ''}">${ic('heart', 26, p.liked)}</span><span class="n" style="${p.liked ? 'color:#ff3b5c' : ''}"></span>${ic('comment', 26)}<span class="n">${p.comments}</span>${ic('share', 25)}<span class="sp"></span>${ic('save', 25)}</div>
  <div class="dots" style="margin-top:-36px;margin-bottom:22px">${Array.from({ length: p.slides }, (_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>
  <div class="likes">좋아요 ${p.likes}개</div>
  <div class="cap"><b>jikgwannyang</b>${p.caption}<span class="m">... 더 보기</span></div>
  <div class="meta">댓글 ${p.comments}개 모두 보기</div>
  <div class="meta" style="font-size:12px">${p.date}</div>${tab}`;

const avColors = ['#e9c46a', '#8ecae6', '#f4a3a8', '#b5e48c', '#cdb4db', '#ffd6a5'];
const cav = (u, i) => u === 'jikgwannyang:노을이' ? `<div class="cav" style="background:#1a1816">${face('cheese', 31)}</div>`
  : u === 'jikgwannyang:새벽이' ? `<div class="cav" style="background:#1a1816">${face('godeung', 31)}</div>`
  : `<div class="cav" style="background:${avColors[i % avColors.length]}">${u[0].toUpperCase()}</div>`;
const cm = (c, i) => `<div class="cm${c.rep ? ' rep' : ''}">${cav(c.u, i)}<div class="bd">
  <div class="u">${c.u.startsWith('jikgwannyang') ? 'jikgwannyang' : c.u}<span>${c.t}</span></div><div class="tx">${c.x}</div><div class="rp">${c.likes ? `좋아요 ${c.likes}개 · ` : ''}답글 달기</div></div>
  <div class="hv${c.mine ? ' on' : ''}">${ic('heart', 14, !!c.mine)}<br>${c.likes || ''}</div></div>`;
const comments = (p, list) => `${feed(p)}<div class="dim"></div><div class="sheet"><div class="grab"></div><h3>댓글</h3>
  ${list.map(cm).join('')}
  <div class="emo"><span>❤️</span><span>🙌</span><span>🔥</span><span>👏</span><span>😢</span><span>😍</span><span>😮</span><span>😂</span></div>
  <div class="inp"><div class="av">${face('cheese', 31)}</div><div>jikgwannyang(으)로 댓글 달기...</div></div></div>`;

const posts = [
  { name: 'feed-tomorrow', file: 'tomorrow-01.png', tag: '내일 열려요', slides: 4, likes: 46, comments: 7, liked: true, date: '12월 15일',
    caption: '내일 18시, 미나미 서울 공연이 열려요. 예스24 티켓 단독, 3/27·3/28 예스24 라이브홀' },
  { name: 'feed-week', file: 'week-01.png', tag: '이번 주 열리는 티켓', slides: 4, likes: 31, comments: 4, date: '12월 14일',
    caption: '이번 주는 8번 열려요. 월 12:00 Bleech 9:3 · BABO, 월 20:00 인디고 라 엔드' },
  { name: 'feed-setlist', file: 'setlist-01.png', tag: '어젯밤 셋리스트', slides: 3, likes: 58, comments: 9, date: '12월 7일',
    caption: '자젠보이즈 서울, 21곡. 12/6(일) 무신사 개러지. 앵콜은 「Honnoji」 「Asobi」' },
  { name: 'feed-song', file: 'song-01.png', tag: '처음이면 이 한 곡', slides: 3, likes: 72, comments: 11, date: '12월 10일',
    caption: "요네즈 켄시가 처음이면 'Lemon'부터. 드라마 '언내추럴'의 주제가예요" },
];
// 댓글은 예시. 계정 답글은 고양이 말투로, 확인 안 된 건 확인 안 됐다고 답한다.
const threads = {
  'feed-tomorrow': [
    { u: 'snowday.rina', t: '2시간', x: '「カワキヲアメク」 라이브로 듣는 날이 오다니', likes: 5 },
    { u: 'jikgwannyang:노을이', t: '1시간', x: '그치! 내일 18시야. 공연 페이지에서 알림 켜 둬', rep: true, likes: 2 },
    { u: 'jun_on_tour', t: '1시간', x: '토요일 일요일 둘 다 가고 싶은데 회차별 2매면 날마다 따로 잡아야 하나요?', likes: 3 },
    { u: 'jikgwannyang:새벽이', t: '48분', x: '공지엔 "회차별 1인 2매"까지만 있어. 상품 페이지 열리면 확인해서 공연 페이지에 적을게.', rep: true, likes: 4, mine: true },
    { u: 'meow.ticketing', t: '30분', x: '스탠딩이랑 지정석 가격이 똑같네요 고민되네', likes: 1 },
    { u: 'haru.listens', t: '12분', x: '<em>@jun_on_tour</em> 나도 일요일 노린다 같이 연습하자', likes: 1 },
  ],
  'feed-setlist': [
    { u: 'garage.kid', t: '5시간', x: '앵콜 「Honnoji」 나올 때 소리 질렀어요', likes: 8 },
    { u: 'jikgwannyang:노을이', t: '4시간', x: '다녀온 사람 부럽다… 제일 좋았던 한 곡만 더 알려 줘', rep: true, likes: 3 },
    { u: 'tokyo_bound_', t: '3시간', x: '못 갔는데 셋리스트대로 플레이리스트 만들었어요', likes: 6 },
    { u: 'jikgwannyang:새벽이', t: '3시간', x: '21곡 순서 그대로야. 출처는 setlist.fm', rep: true, likes: 2 },
    { u: 'bass.and.tea', t: '1시간', x: '「Potato Salad」 들어간 거 보고 울었다', likes: 4 },
  ],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const render = async (html, file) => {
  await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(dir, file) });
  console.log('saved', file);
};
for (const p of posts) {
  await render(feed(p), `${p.name}.png`);
  if (threads[p.name]) await render(comments(p, threads[p.name]), `${p.name.replace('feed', 'comments')}.png`);
}
await browser.close();
