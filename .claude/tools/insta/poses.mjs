// 인스타용 고양이 새 폼: 사이트 캐릭터(src/lib/mascot.mjs) 위에 연재별 소품을 얹는다.
// 사이트 그림은 건드리지 않는다. 한 마리 그림은 230x282 상자(고양이는 x+15에 그려짐) 기준 좌표.
//   calendar(이번 주) · clock(내일 열려요) · setlist(셋리스트) · headphones(한 곡) · phone(알림) · lightstick(공연 날)
import { mascot } from '../../../src/lib/mascot.mjs';

const INK = '#1b1714';
const CREAM = '#f3eee4';
const CHEESE = '#ef8a3a';
const EYE = '#d3d65c';
const PINK = '#ff5fa2';
const LINE = '#403b35';

// 소품: [그림, 상자 넓힘(오른쪽 px), 고양이 표정]
const PROPS = {
  calendar: {
    face: { mouth: 'smile' },
    draw: () => `<g transform="translate(118 168) rotate(-6)">
      <rect x="0" y="0" width="96" height="92" rx="8" fill="${CREAM}" stroke="${INK}" stroke-width="3"/>
      <rect x="0" y="0" width="96" height="24" rx="8" fill="${CHEESE}"/><rect x="0" y="16" width="96" height="8" fill="${CHEESE}"/>
      <rect x="18" y="-8" width="7" height="16" rx="3" fill="${INK}"/><rect x="71" y="-8" width="7" height="16" rx="3" fill="${INK}"/>
      ${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${12 + c * 20}" y="${32 + r * 14}" width="12" height="9" rx="2" fill="${r === 1 && c === 2 ? EYE : '#d8d0c2'}"/>`).join('')).join('')}
    </g>`,
  },
  clock: {
    face: { eyes: 'wide', mouth: 'open' },
    draw: () => `<g transform="translate(166 196)">
      <path d="M-30 -34 l-12 -12 M30 -34 l12 -12" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="-30" cy="-36" r="12" fill="${CHEESE}" stroke="${INK}" stroke-width="3"/><circle cx="30" cy="-36" r="12" fill="${CHEESE}" stroke="${INK}" stroke-width="3"/>
      <circle cx="0" cy="0" r="44" fill="${CREAM}" stroke="${INK}" stroke-width="4"/>
      ${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<circle cx="${(Math.sin(a) * 34).toFixed(1)}" cy="${(-Math.cos(a) * 34).toFixed(1)}" r="${i % 3 ? 1.6 : 3}" fill="${INK}"/>`; }).join('')}
      <path d="M0 0 L0 -26 M0 0 L-17 -10" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/><circle r="4" fill="${CHEESE}"/>
      <path d="M-28 42 l-8 12 M28 42 l8 12" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    </g>`,
  },
  setlist: {
    face: { mouth: 'smile' },
    draw: () => `<g transform="translate(100 150) rotate(8)">
      <rect x="0" y="0" width="92" height="118" rx="4" fill="${CREAM}" stroke="${INK}" stroke-width="3"/>
      <rect x="12" y="12" width="52" height="8" rx="2" fill="${CHEESE}"/>
      ${Array.from({ length: 7 }, (_, i) => `<circle cx="16" cy="${34 + i * 11}" r="2.4" fill="${INK}"/><rect x="24" y="${31 + i * 11}" width="${[56, 44, 52, 38, 50, 46, 30][i]}" height="5" rx="2" fill="#b9b0a1"/>`).join('')}
    </g>`,
  },
  headphones: {
    face: { eyes: 'closed', mouth: 'smile' },
    draw: () => `<g fill="none" stroke="${INK}" stroke-width="3">
      <path d="M42 100 C38 38 76 22 115 22 C154 22 192 38 188 100" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
      <path d="M42 100 C38 38 76 22 115 22 C154 22 192 38 188 100" stroke="${CHEESE}" stroke-width="6" stroke-linecap="round"/>
      <rect x="22" y="86" width="30" height="50" rx="12" fill="${CHEESE}"/><rect x="178" y="86" width="30" height="50" rx="12" fill="${CHEESE}"/>
    </g>
    <path d="M212 70 q10 -6 6 -18 M224 92 q12 -4 10 -16" stroke="${EYE}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="214" cy="72" r="5" fill="${EYE}"/><circle cx="226" cy="94" r="5" fill="${EYE}"/>`,
  },
  phone: {
    face: { look: 2 },
    draw: () => `<g transform="translate(116 168) rotate(-8)">
      <rect x="0" y="0" width="62" height="108" rx="12" fill="${INK}"/>
      <rect x="5" y="9" width="52" height="90" rx="7" fill="#262220"/>
      <rect x="10" y="18" width="42" height="24" rx="5" fill="${LINE}"/>
      <rect x="15" y="23" width="9" height="9" rx="2" fill="${CHEESE}"/><rect x="28" y="24" width="20" height="4" rx="2" fill="${CREAM}"/><rect x="28" y="31" width="14" height="3" rx="1.5" fill="#a39b8e"/>
      <text x="31" y="68" text-anchor="middle" font-family="Pretendard,sans-serif" font-weight="800" font-size="15" fill="${EYE}">20:00</text>
      <rect x="22" y="2.5" width="18" height="4" rx="2" fill="#3a3531"/>
    </g>`,
  },
  lightstick: {
    face: { eyes: 'happy', mouth: 'smile' },
    draw: () => `<g transform="translate(150 230) rotate(28)">
      <rect x="-6" y="-120" width="12" height="96" rx="5" fill="#cfc8bb" stroke="${INK}" stroke-width="3"/>
      <rect x="-8" y="-40" width="16" height="30" rx="4" fill="${LINE}"/>
      <circle cx="0" cy="-138" r="28" fill="${PINK}" stroke="${INK}" stroke-width="3"/>
      <path d="M0 -152 l4.5 9 l10 1.5 l-7.2 7 l1.7 10 l-9 -4.7 l-9 4.7 l1.7 -10 l-7.2 -7 l10 -1.5z" fill="${CREAM}"/>
    </g>
    <path d="M196 64 l8 -8 M212 84 l11 -3 M186 44 l2 -11" stroke="${PINK}" stroke-width="4" stroke-linecap="round"/>`,
  },
};

export const FORMS = Object.keys(PROPS);

/** 한 마리 고양이 + 소품 SVG. who: 'cheese'(노을이) | 'godeung'(새벽이) */
export function formSvg(form, who, size) {
  const p = PROPS[form];
  // 표정만 바꾼 머리를 얻으려고 같은 함수에 표정 옵션이 있는 포즈를 쓴다
  const poseFor = { calendar: 'wave', clock: 'shock', setlist: 'wave', headphones: 'heart', phone: 'search', lightstick: 'cheer' }[form];
  const m = mascot(poseFor, who, false);
  const W = 280, H = 310;
  const h = Math.round((size * H) / W);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -20 ${W} ${H}" width="${size}" height="${h}">${m.body}${p.draw()}</svg>`;
}
