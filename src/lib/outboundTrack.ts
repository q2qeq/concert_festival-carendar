// 외부 링크 클릭을 우리 쪽 Redis에 센다(/api/click). Vercel Analytics 커스텀 이벤트는 Pro 요금제가 필요해서 직접 집계한다.
// 어떤 공연·예매처·링크 종류가 클릭을 만드는지 알아야 제휴/광고 판단이 가능하다.
// 개인정보는 보내지 않는다: 링크 종류, 목적지 호스트, 공연 id만(날짜별 카운터로만 저장됨).
import { vendorOfUrl } from './vendors';

function kindOf(a: HTMLAnchorElement, url: URL): string {
  const vendor = vendorOfUrl(url.href);
  if (vendor) return `ticket:${vendor}`;
  const ctx = a.closest('[data-track-kind]')?.getAttribute('data-track-kind');
  if (ctx) return ctx;
  if (/(^|\.)(x|twitter)\.com$/.test(url.hostname)) return 'sns';
  if (/(^|\.)(instagram|youtube|youtu)\.(com|be)$/.test(url.hostname)) return 'sns';
  if (a.closest('.ad-slot, ins.adsbygoogle')) return 'ad';
  return 'other';
}

function send(payload: Record<string, string>) {
  const body = JSON.stringify(payload);
  try {
    // 페이지를 떠나는 클릭이라 sendBeacon(이탈 중에도 전송됨)을 쓰고, 안 되면 keepalive fetch로 대신한다.
    if (navigator.sendBeacon?.('/api/click', new Blob([body], { type: 'text/plain' }))) return;
    void fetch('/api/click', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } });
  } catch {
    // 집계 실패는 조용히 무시
  }
}

function onClick(ev: MouseEvent) {
  const a = (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!a) return;
  let url: URL;
  try { url = new URL(a.href, location.href); } catch { return; }
  // '노을이 추천' 칸 클릭(사이트 안 링크): 종류 promo:top·promo:feed, 공연 칸에 누른 공연
  const promo = a.closest('[data-promo]')?.getAttribute('data-promo');
  if (promo) {
    const target = url.pathname.match(/^\/events\/([^/]+)\/?$/)?.[1] ?? '';
    send({ kind: `promo:${promo}`, event: target, host: location.hostname });
    return;
  }
  if (!/^https?:$/.test(url.protocol) || url.hostname === location.hostname) return;
  // 공연 페이지 밖(공연장 페이지의 숙소 링크 등)에서는 칸에 적힌 이름을 공연 칸에 넣는다
  const eventId = location.pathname.match(/^\/events\/([^/]+)\/?$/)?.[1] ?? a.closest('[data-track-kind][data-track-event]')?.getAttribute('data-track-event') ?? '';
  const kind = kindOf(a, url);
  send({ kind, event: eventId, host: url.hostname });
  // 3D 시야에서 자리를 골라 본 뒤의 예매 클릭은 따로 한 번 더 센다(3D가 예매로 이어지는지 보려는 것)
  if (kind.startsWith('ticket:') && document.documentElement.dataset.sv3Used === '1') send({ kind: 'seat3d:ticket', event: eventId, host: url.hostname });
  // 연습 게임 결과 화면의 공연 칸에서 누른 예매 클릭(2026-12-18부터). 공연 페이지 기준 집계와 섞이지 않게 따로 센다.
  const from = a.closest('[data-track-from]');
  if (kind.startsWith('ticket:') && from) send({ kind: `${from.getAttribute('data-track-from')}:ticket`, event: from.getAttribute('data-track-event') ?? '', host: url.hostname });
}

document.addEventListener('click', onClick, true);
document.addEventListener('auxclick', onClick, true); // 휠클릭(새 탭)
