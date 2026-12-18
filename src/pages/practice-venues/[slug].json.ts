// 티켓팅 연습 게임이 고른 공연장의 배치도(구역 모양·열 수)를 불러오는 주소. 근거는 src/lib/practiceVenue.ts
// 공연장 모형은 <공연장 파일 이름>, 공연별 모형은 ev-<공연 id>
import type { APIRoute } from 'astro';
import { PRACTICE_VENUES, practiceEventVenue } from '../../lib/practiceVenue';
import { events, kstToday } from '../../lib/events';

export const getStaticPaths = () => {
  const today = kstToday();
  const evs = events
    .filter((e) => e.endDate >= today)
    .map((e) => practiceEventVenue(e.id, e.stageLayout?.stage, e.stageLayout?.floor === 'seated'))
    .filter((v) => !!v);
  return [...PRACTICE_VENUES, ...evs].map((v) => ({ params: { slug: v!.slug }, props: { v } }));
};
export const GET: APIRoute = ({ props }) => new Response(JSON.stringify(props.v), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
