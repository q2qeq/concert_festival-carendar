// 티켓팅 연습 게임이 고른 공연장의 배치도(구역 모양·열 수)를 불러오는 주소. 근거는 src/lib/practiceVenue.ts
import type { APIRoute } from 'astro';
import { PRACTICE_VENUES } from '../../lib/practiceVenue';

export const getStaticPaths = () => PRACTICE_VENUES.map((v) => ({ params: { slug: v.slug }, props: { v } }));
export const GET: APIRoute = ({ props }) => new Response(JSON.stringify(props.v), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
