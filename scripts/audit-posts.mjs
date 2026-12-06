// 블로그 글 규칙 점검 (docs/blog-post-rules.md).
// 1) 사진: 본문에 사이트 안 이미지(![..](/..))가 하나 이상 있고, 그 파일이 public/에 실제로 있어야 한다.
// 2) 도구 링크: 티켓팅·공연장 도구 페이지 링크가 하나 이상 있어야 한다.
// 규칙이 생긴 날(RULE_SINCE) 이후 글은 어기면 ERROR(종료 코드 1), 그 전 글은 INFO로만 알려준다.
// 3) TMI·AI 말투(docs/blog-post-rules.md 6절): TONE_SINCE 이후 글에서 WARN(통과는 막지 않음).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('.', import.meta.url).pathname, '..');
const POSTS = path.join(ROOT, 'src/content/posts');
const RULE_SINCE = '2026-11-12';
// 파일 이름 규칙: 2026-11-13부터 새 글은 postN 대신 'YYYY-MM-DD-영문-슬러그.mdx' (자동 작업끼리 번호가 겹쳐 덮어써지는 사고 방지).
const NAME_RULE_SINCE = '2026-11-13';
const NAME_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.mdx?$/;
const TOOL_LINKS = ['/ticketing-clock/', '/ticketing-check/', '/practice/', '/ticket-open/', '/return-trip/', '/trip-cost/', '/internet-speed/', '/tools/', '/venues/'];

// 6절 금지 표현. [정규식, 이유]
const TONE_SINCE = '2026-12-06';
const TONE_RULES = [
  [/(현장에|직접)\s*(있지|가지)\s*않았|저는\s*(현장에\s*)?가지\s*않았/, '글쓴이 작업 이야기'],
  [/(모아|모아서)\s*정리했어요|정리해\s*봤어요|정리해\s*볼게요/, '글쓴이 작업 이야기'],
  [/(확인|찾|읽)지\s*못(해|했어요|했고)|(넣|적|쓰)지\s*않았어요/, '못 찾은 것·안 넣은 것 알림'],
  [/알아볼게요|알아보겠|살펴볼게요|살펴보겠|결론부터|정리하자면|요약하면/, '예고·정리 말투'],
  [/참고하세요|참고해\s*주세요|도움이\s*되(길|셨)|놓치지\s*마세요|서두르세요/, '의례적인 마무리'],
  [/뜨거운\s*열기|잊지\s*못할|특별한\s*경험|역대급|완벽한|꿀팁|총정리|한눈에/, '감정 부풀리기·상투어'],
  [/셈이에요/, '"~셈이에요" 습관'],
];
const out = { ERROR: [], WARN: [], INFO: [] };
const files = fs.readdirSync(POSTS).filter((f) => /\.mdx?$/.test(f));

for (const f of files) {
  const src = fs.readFileSync(path.join(POSTS, f), 'utf8');
  const fm = src.match(/^---\n([\s\S]*?)\n---/);
  if (fm && /^draft:\s*true/m.test(fm[1])) continue;
  const pubDate = (fm?.[1].match(/^pubDate:\s*"?(\d{4}-\d{2}-\d{2})/m) || [])[1] ?? '';
  const level = pubDate >= RULE_SINCE ? 'ERROR' : 'INFO';
  const problems = [];
  if (pubDate >= NAME_RULE_SINCE && !NAME_RE.test(f)) problems.push(`파일 이름 규칙 위반(YYYY-MM-DD-영문-슬러그.mdx 이어야 함)`);

  const images = [...src.matchAll(/!\[[^\]]*\]\((\/[^)\s]+)\)/g)].map((m) => m[1]);
  if (images.length === 0) problems.push('사진 없음');
  for (const img of images) {
    if (!fs.existsSync(path.join(ROOT, 'public', decodeURI(img)))) problems.push(`이미지 파일 없음: ${img}`);
  }
  if (!TOOL_LINKS.some((l) => src.includes(`](${l}`))) problems.push('티켓팅·공연장 도구 링크 없음');

  if (problems.length) out[level].push(`${f} (${pubDate}): ${problems.join(', ')}`);

  if (pubDate >= TONE_SINCE) {
    // frontmatter·출처 링크 줄은 빼고 본문만 본다.
    const body = src.replace(/^---\n[\s\S]*?\n---/, '').split('\n').filter((l) => !/^\s*-\s*\[.*\]\(https?:/.test(l));
    const hits = [];
    body.forEach((line, i) => {
      for (const [re, why] of TONE_RULES) {
        const m = line.match(re);
        if (m) hits.push(`"${m[0]}"(${why})`);
      }
    });
    if (/^##\s+[^\n]*:\s*[^\n]*,[^\n]*,/m.test(src) || /^title:\s*"[^"]*:\s*[^"]*,[^"]*,/m.test(src)) hits.push('제목이 "A: B, C, D" 나열');
    const captions = src.match(/^\*[^*\n]*사진[^*\n]*\*$/gm) || [];
    if (captions.length >= 3) hits.push(`같은 사진 출처 캡션 ${captions.length}번 반복`);
    if (hits.length) out.WARN.push(`${f}: ${hits.join(', ')}`);
  }
}

for (const level of ['ERROR', 'WARN', 'INFO']) {
  if (out[level].length === 0) continue;
  console.log(`\n[${level}] ${out[level].length}건${level === 'INFO' ? ` (${RULE_SINCE} 이전 글, 참고용)` : ''}`);
  out[level].forEach((m) => console.log(' - ' + m));
}
console.log(`\n글 ${files.length}편 검사 · ERROR ${out.ERROR.length} · WARN ${out.WARN.length} · INFO ${out.INFO.length}`);
if (out.WARN.length) console.log('WARN은 TMI·AI 말투예요(docs/blog-post-rules.md 6절). 고치거나, 꼭 필요하면 커밋 메시지에 이유를 적어요.');
process.exit(out.ERROR.length > 0 ? 1 : 0);
