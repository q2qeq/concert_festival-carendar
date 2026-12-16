// 3D 시야 모형이 있는 공연장. 키는 venues.json의 공연장 이름.
import kspoDome from '../data/seatmaps/kspo-dome.json';

export const SEATMAPS: Record<string, typeof kspoDome> = {
  'KSPO DOME': kspoDome,
};
