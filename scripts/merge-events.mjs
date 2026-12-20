#!/usr/bin/env node
// events.json 전용 git 병합 드라이버 (2026-12-21).
// 여러 스케줄 작업이 같은 날 events.json을 고쳐 rebase 충돌이 잦았다. 줄 단위가 아니라 공연(id) 단위·칸 단위로 3-way 병합한다.
//   - 한쪽만 바꾼 칸은 그쪽 값을 쓴다. 양쪽이 같은 값으로 바꿨으면 그 값.
//   - 양쪽이 같은 객체의 다른 칸을 바꿨으면 칸마다 합친다(재귀).
//   - 배열(sources·updates·setlists 등)은 양쪽이 더한 항목을 모두 살리고, 한쪽이 지운 항목은 지운다.
//   - 같은 칸을 양쪽이 다른 값으로 바꾼 경우만 진짜 충돌: git 기본 병합(충돌 표시)으로 넘기고 1로 끝낸다.
// 등록: .gitattributes의 `merge=eventsjson` + git config merge.eventsjson.driver (scripts/task.sh start가 맞춰 둔다).
//   git config merge.eventsjson.driver "node scripts/merge-events.mjs %O %A %B"
// 사용: node scripts/merge-events.mjs <base> <ours(결과를 여기 쓴다)> <theirs>
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const [basePath, oursPath, theirsPath] = process.argv.slice(2);
if (!basePath || !oursPath || !theirsPath) {
  console.error('사용: node scripts/merge-events.mjs <base> <ours> <theirs>');
  process.exit(2);
}

class Conflict extends Error {}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const key = (v) => JSON.stringify(v);

// 배열 3-way: ours 순서를 바탕으로, theirs가 지운 항목은 빼고, theirs가 새로 넣은 항목은 theirs에서 바로 뒤에 오는 항목 앞에 넣는다.
function mergeArray(b, o, t, idKey) {
  const k = idKey ? (v) => (isObj(v) && v[idKey] != null ? `#${v[idKey]}` : key(v)) : key;
  const bMap = new Map(b.map((v) => [k(v), v]));
  const oMap = new Map(o.map((v) => [k(v), v]));
  const tMap = new Map(t.map((v) => [k(v), v]));
  const out = [];
  for (const v of o) {
    const id = k(v);
    if (bMap.has(id) && !tMap.has(id)) {
      // theirs가 지웠다. ours가 그 항목을 고쳤으면 충돌
      if (!eq(bMap.get(id), v)) throw new Conflict(`지움/고침 충돌: ${id.slice(0, 80)}`);
      continue;
    }
    if (tMap.has(id) && idKey) out.push(mergeValue(bMap.get(id), v, tMap.get(id), `${id}`));
    else out.push(v);
  }
  // theirs에만 새로 생긴 항목
  for (let i = 0; i < t.length; i++) {
    const id = k(t[i]);
    if (oMap.has(id) || bMap.has(id)) {
      if (!oMap.has(id) && bMap.has(id) && !eq(bMap.get(id), t[i])) throw new Conflict(`고침/지움 충돌: ${id.slice(0, 80)}`);
      continue;
    }
    // theirs에서 이 항목 뒤에 오는 첫 항목이 결과에 있으면 그 앞에, 없으면 끝에
    let at = out.length;
    for (let j = i + 1; j < t.length; j++) {
      const idx = out.findIndex((x) => k(x) === k(t[j]));
      if (idx >= 0) { at = idx; break; }
    }
    out.splice(at, 0, t[i]);
  }
  return out;
}

function mergeValue(b, o, t, path) {
  if (eq(o, t)) return o;
  if (eq(b, o)) return t;
  if (eq(b, t)) return o;
  if (isObj(o) && isObj(t)) {
    const base = isObj(b) ? b : {};
    const out = {};
    const keys = [...Object.keys(o), ...Object.keys(t).filter((x) => !(x in o))];
    for (const x of keys) {
      const v = mergeValue(base[x], o[x], t[x], `${path}.${x}`);
      if (v !== undefined) out[x] = v;
    }
    return out;
  }
  if (Array.isArray(o) && Array.isArray(t)) {
    const objsWithId = [...o, ...t].every((v) => isObj(v) && v.id != null);
    return mergeArray(Array.isArray(b) ? b : [], o, t, objsWithId ? 'id' : null);
  }
  throw new Conflict(`${path}: 양쪽이 다른 값으로 바꿈`);
}

try {
  const [b, o, t] = [basePath, oursPath, theirsPath].map((p) => JSON.parse(readFileSync(p, 'utf8')));
  if (!Array.isArray(o) || !Array.isArray(t)) throw new Conflict('배열이 아님');
  const merged = mergeArray(Array.isArray(b) ? b : [], o, t, 'id');
  writeFileSync(oursPath, JSON.stringify(merged, null, 2) + '\n');
  process.exit(0);
} catch (err) {
  // 자동으로 못 합치면 git 기본 줄 단위 병합으로 충돌 표시를 남긴다(CLAUDE.md: 양쪽 변경을 모두 살려 손으로 고친다)
  console.error(`events.json 자동 병합 실패 → 줄 단위 병합으로 넘김: ${err.message}`);
  const r = spawnSync('git', ['merge-file', '-L', 'ours', '-L', 'base', '-L', 'theirs', oursPath, basePath, theirsPath], { stdio: 'inherit' });
  process.exit(r.status === 0 ? 0 : 1);
}
