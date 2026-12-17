// 3D 시야 모형. src/data/seatmaps/*.json은 공연장 모형(키: 공연장 이름과 aliases),
// src/data/seatmaps/events/<공연 id>.json은 공연마다 배치가 바뀌는 공연장(인스파이어 아레나·킨텍스 등)의 그 공연 모형.
// 파일만 넣으면 붙는다(등록 목록 없음).
import { normalizeSeatMap } from './seatGeom';

type Map3D = ReturnType<typeof normalizeSeatMap>;
type Raw = { venue: string; aliases?: string[]; event?: string };
const venueFiles = import.meta.glob<Raw>('../data/seatmaps/*.json', { eager: true, import: 'default' });
const eventFiles = import.meta.glob<Raw>('../data/seatmaps/events/*.json', { eager: true, import: 'default' });

export const SEATMAPS: Record<string, Map3D> = {};
for (const raw of Object.values(venueFiles)) {
  const m = normalizeSeatMap(raw);
  for (const name of [raw.venue, ...(raw.aliases ?? [])]) SEATMAPS[name] = m;
}
export const EVENT_SEATMAPS: Record<string, Map3D> = {};
for (const [path, raw] of Object.entries(eventFiles)) {
  EVENT_SEATMAPS[raw.event ?? path.split('/').pop()!.replace(/\.json$/, '')] = normalizeSeatMap(raw);
}
export const seatMapFor = (e: { id: string; venue: string }) => EVENT_SEATMAPS[e.id] ?? SEATMAPS[e.venue];
