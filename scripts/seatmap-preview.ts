// 3D 시야 모형 평면도 미리보기: npm run seatmap:preview -- <모형 JSON...> > 미리보기.html (브라우저로 연다)
// 노란 선 = 구역 앞 가장자리(무대 쪽), 글자 = 구역 이름, 위 줄 = 구역 수·어림 좌석 수·첫 블록 거리
import { readFileSync } from 'node:fs';
import { normalizeSeatMap, sectionPolygon, stageFrame, STAGE_W, STAGE_D, blockDistances } from '../src/lib/seatGeom.ts';
const cols = ['#b794f6', '#7c8cf8', '#4fb3d9', '#45c4a0', '#8fa3a0'];
let html = '<meta charset="utf-8"><body style="background:#222;color:#eee;font:12px sans-serif;display:flex;flex-wrap:wrap;gap:12px">';
for (const f of process.argv.slice(2)) {
  const m = normalizeSeatMap(JSON.parse(readFileSync(f, 'utf8')));
  const R = m.outer + 2, [cx, cz] = m.center;
  const floors = [...new Set(m.sections.map((s) => s.floor))].sort();
  let svg = `<svg width="460" height="460" viewBox="${cx - R} ${cz - R} ${2 * R} ${2 * R}">`;
  const fp = m.floor.shape === 'circle' ? null : m.floor.pts;
  if (fp) svg += `<polygon points="${fp.map((p) => p.join(',')).join(' ')}" fill="#444"/>`;
  else svg += `<circle cx="0" cy="0" r="${(m.floor as any).r}" fill="#444"/>`;
  for (const k of m.stageOrder) {
    const fr = stageFrame(m, k);
    const ang = (-fr.rotY * 180) / Math.PI;
    svg += `<g transform="translate(${fr.pos[0]},${fr.pos[1]}) rotate(${ang})"><rect x="${-STAGE_W / 2}" y="${-STAGE_D / 2}" width="${STAGE_W}" height="${STAGE_D}" fill="#ddd" opacity=".8"/><line x1="0" y1="0" x2="0" y2="${-STAGE_D}" stroke="red" stroke-width=".6"/></g>`;
  }
  for (const s of m.sections) {
    const poly = sectionPolygon(s);
    svg += `<polygon points="${poly.map((p) => p.join(',')).join(' ')}" fill="${cols[floors.indexOf(s.floor) * 2 % 5]}" stroke="#000" stroke-width=".2"/>`;
    svg += `<polyline points="${s.front.map((p) => p.join(',')).join(' ')}" stroke="#ff0" stroke-width=".5" fill="none"/>`;
    svg += `<text x="${s.mid[0]}" y="${s.mid[1]}" font-size="${R / 40}" text-anchor="middle" fill="#000">${s.name ?? s.no}</text>`;
  }
  svg += '</svg>';
  const tot = m.sections.reduce((a, s) => a + s.seats, 0);
  const bd = blockDistances(m, m.stageOrder[0]).slice(0, 3).map((b) => `${b.tier}층 ${b.block} ${b.front.toFixed(0)}~${b.back.toFixed(0)}m`).join(' / ');
  html += `<div><b>${f.split('/').pop()}</b> ${m.sections.length}구역 ${tot}석(어림) 폭 ${(2 * m.outer).toFixed(0)}m<br>${bd}<br>${svg}</div>`;
}
console.log(html + '</body>');
