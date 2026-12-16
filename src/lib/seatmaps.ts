// 3D 시야 모형이 있는 공연장. 키는 공연장 이름과 공연 데이터에 쓰이는 다른 이름(aliases) 모두.
import { normalizeSeatMap } from './seatGeom';
import kspoDome from '../data/seatmaps/kspo-dome.json';
import olympicHall from '../data/seatmaps/olympic-hall.json';
import hwajeongGym from '../data/seatmaps/hwajeong-gym.json';
import gocheok from '../data/seatmaps/gocheok-sky-dome.json';
import goyang from '../data/seatmaps/goyang-stadium.json';

type Map3D = ReturnType<typeof normalizeSeatMap>;
export const SEATMAPS: Record<string, Map3D> = {};
for (const raw of [kspoDome, olympicHall, hwajeongGym, gocheok, goyang] as { venue: string; aliases?: string[] }[]) {
  const m = normalizeSeatMap(raw);
  for (const name of [raw.venue, ...(raw.aliases ?? [])]) SEATMAPS[name] = m;
}
