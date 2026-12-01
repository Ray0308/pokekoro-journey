'use strict';
// 地域とレア度を保ち、捕獲済みを軽減。遭遇済み・未捕獲は再会しやすくする。
const OWNED_ENCOUNTER_WEIGHT = 0.6;
const SEEN_UNCAUGHT_ENCOUNTER_WEIGHT = 2;
function seenUncaughtWeights(entries, owned = [], seen = []) {
  const caught = new Set(Array.isArray(owned) ? owned : []);
  const met = new Set(Array.isArray(seen) ? seen : []);
  if (!entries.some(([id]) => met.has(id) && !caught.has(id))) return entries;
  return entries.map(([id, weight]) => [
    id,
    weight * (met.has(id) && !caught.has(id) ? SEEN_UNCAUGHT_ENCOUNTER_WEIGHT : 1),
  ]);
}
function mapEncounterWeights(mapId, owned = [], seen = []) {
  const pool = MAP_ENCOUNTERS[mapId];
  if (!pool?.length) throw new Error('地域の出現候補が未設定: ' + mapId);
  const caught = new Set(Array.isArray(owned) ? owned : []);
  const count = pool.filter(([id]) => caught.has(id)).length;
  const weighted =
    count > 0 && count < pool.length
      ? pool.map(([id, weight]) => [id, weight * (caught.has(id) ? OWNED_ENCOUNTER_WEIGHT : 1)])
      : pool;
  return seenUncaughtWeights(weighted, owned, seen);
}
function chooseWeightedEncounter(weighted, rng) {
  const total = weighted.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.max(0, Math.min(1 - Number.EPSILON, Number(rng()) || 0)) * total;
  for (const [id, weight] of weighted) {
    if (roll < weight) return id;
    roll -= weight;
  }
  return weighted.at(-1)[0];
}
function chooseMapEncounter(mapId, rng = Math.random, owned = [], seen = []) {
  return chooseWeightedEncounter(mapEncounterWeights(mapId, owned, seen), rng);
}
// 特別なランダム出会いは既存のカテゴリ比率・候補を保ち、その中だけで補正する。
function chooseSeenEncounter(ids, rng = Math.random, owned = [], seen = []) {
  return chooseWeightedEncounter(
    seenUncaughtWeights(
      ids.map((id) => [id, 1]),
      owned,
      seen,
    ),
    rng,
  );
}
