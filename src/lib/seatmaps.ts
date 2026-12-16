// 3D 시야 모형이 있는 공연장. 키는 venues.json의 공연장 이름. 불러올 때 공통 형식(seatGeom)으로 바꾼다.
import { normalizeSeatMap } from './seatGeom';
import kspoDome from '../data/seatmaps/kspo-dome.json';

export const SEATMAPS: Record<string, ReturnType<typeof normalizeSeatMap>> = {
  'KSPO DOME': normalizeSeatMap(kspoDome),
};
