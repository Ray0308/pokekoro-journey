// VM内で実行する属性ボールの回帰テスト。ブラウザや音声APIへの依存はない。
const check = (v, m) => {
  if (!v) throw Error(m);
};
let old = { tour: 2, mapId: 'viridian', balls: 20, super: 2, hyper: 1, master: 3 };
normalizeTypeBalls(old);
check(old.typeBalls.length === 18 && old.typeBalls.every((v) => v === 0), 'legacy migration');
let malformed = {
  tour: 2,
  typeBalls: [4, -1, 1.5, Infinity],
  kurtHouses: { '2:viridian': true, '2:safari-zone': true, 'wrong': true },
};
normalizeTypeBalls(malformed);
check(
  malformed.typeBalls[0] === 4 &&
    malformed.typeBalls.slice(1).every((v) => v === 0) &&
    Object.keys(malformed.kurtHouses).length === 1,
  'invalid save',
);
let calls = 0;
ensureKurtVisit(old, () => {
  calls++;
  return 0.09;
});
for (let i = 0; i < 10; i++)
  ensureKurtVisit(old, () => {
    calls++;
    return 0.9;
  });
check(calls === 1 && isKurtHouse(old), 'stable house');
const reloaded = JSON.parse(JSON.stringify(old));
normalizeTypeBalls(reloaded);
ensureKurtVisit(reloaded, () => {
  throw Error('rerolled');
});
check(isKurtHouse(reloaded), 'reload');
let houses = 0;
for (let i = 1; i <= 1000; i++) {
  const s = { tour: i, mapId: 'viridian' };
  normalizeTypeBalls(s);
  ensureKurtVisit(s, () => ((i - 1) % 100) / 100);
  if (isKurtHouse(s)) houses++;
}
check(houses === 100, '10 percent threshold');
for (const id of ['safari-zone', 'rainbow-cloud']) {
  old.mapId = id;
  ensureKurtVisit(old, () => {
    throw Error('special map RNG');
  });
  check(!isKurtHouse(old), 'special exclusion');
}
old.mapId = 'viridian';
old.balls = 20;
for (let type = 0; type < 18; type++) {
  const q = typeBallTradeQuote(old, type, 2);
  check(q.cost === 10 && q.balls === 10 && q.typeStock === 2, 'all types quote');
}
for (const n of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER])
  check(typeBallTradeQuote(old, 0, n) === null, 'invalid trade');
check(typeBallTradeQuote(old, 18, 1) === null && old.balls === 20, 'no mutation');
const z = TYPE_BALLS[4],
  charizard = POKEDEX[5];
check(typeBallMatches(z, charizard), 'secondary match');
check(ballCatchChance(z, 0.4, charizard) === 0.8, 'match bonus');
check(ballCatchChance(TYPE_BALLS[2], 0.4, charizard) === 0.4, 'nonmatch');
check(ballCatchChance(z, 0.8, charizard) === 0.99, 'cap');
check(ballCatchChance(z, 0.4, POKEDEX[149]) === 0.4, 'psychic does not match flying');
check(ballCatchChance(z, 0.4, { types: [] }) === 0.4, 'unknown metadata');
check(ballCatchChance(z, 0.4, { types: [4, 4] }) === 0.8, 'bonus once');

// 序盤補助は実効値だけ。最初のバッジ、旧セーブ、周回、上限の境界を検証。
const earlyStock = { mapId: 'viridian', tour: 1, clearedMaps: [], trainerWins: {} };
check(Math.abs(beginnerCaptureChance(0.4, earlyStock) - 0.65) < 1e-10, 'early plus25');
check(beginnerCaptureChance(0.8, earlyStock) === 0.95, 'early cap95');
check(beginnerCaptureChance(0.99, earlyStock) === 0.99, 'keep higher chance');
check(beginnerCaptureChance(1, earlyStock) === 1, 'master unchanged');
for (const mapId of ['viridian', 'pewter-city', 'pewter-gym', 'rainbow-cloud'])
  check(beginnerCaptureChance(0.4, { ...earlyStock, mapId }) > 0.4, 'before badge maps');
for (const save of [
  { ...earlyStock, clearedMaps: ['pewter-gym'] },
  { ...earlyStock, trainerWins: { 'pewter-gym': 1 } },
  { mapId: 'mt-moon' },
  { mapId: 'pewter-city', clearedMaps: ['cerulean-gym'] },
  { ...earlyStock, tour: 2 },
])
  check(beginnerCaptureChance(0.4, save) === 0.4, 'badge/legacy/tour disabled');
check(
  beginnerCaptureChance(0.4, JSON.parse(JSON.stringify(earlyStock))) > 0.4,
  'reload preserves aid',
);
check(earlyStock.clearedMaps.length === 0, 'no save mutation');
for (const id of ['viridian', 'pewter-city']) {
  const stops = MAPS[id].squares;
  check(stops.length === 15 && stops.filter((s) => s === 'wild').length === 9, 'nine wild stops');
  check(
    stops[0] === 'start' && stops[14] === 'goal' && stops[6] === 'exchange',
    'special stops retained',
  );
  check(
    stops.filter((s) => s === 'trainer').length === 1 &&
      stops.filter((s) => s === 'item').length === 2,
    'items and one trainer retained',
  );
}
check(!MAPS['pewter-gym'].squares, 'later maps unchanged');

// じっくりの基礎補助は戦闘開始時のモードへ限定し、表示・各ボール上限へ渡す。
for (const base of [0, 0.4, 0.445, 0.5, 0.6, 0.8, 1]) {
  const expected = Math.max(0.65, Math.min(0.8, base + 0.2));
  check(
    thoughtfulCaptureBase(base, { thoughtfulMode: true }) === expected,
    'thoughtful floor/bonus/cap',
  );
  for (const excluded of [
    {},
    { thoughtfulMode: false },
    { thoughtfulMode: true, trainer: true },
    { thoughtfulMode: true, safari: true },
    { thoughtfulMode: true, tutorial: true },
  ])
    check(thoughtfulCaptureBase(base, excluded) === base, 'excluded encounter unchanged');
  for (const ball of [
    { cap: 0.8, bonus: 0 },
    { cap: 0.95, bonus: 0.2 },
    { cap: 0.99, bonus: 0.35 },
    { cap: 1, bonus: 1 },
  ])
    check(
      ballCatchChance(ball, expected, POKEDEX[0]) === Math.min(ball.cap, expected + ball.bonus),
      'thoughtful respects ball caps',
    );
}
