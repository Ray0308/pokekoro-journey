'use strict';
// 全国図鑑番号はセーブのキー。公式の種族値と、本作のなかよし計算用の火力を分離する。
const POKEDEX_SIZE = 1025;
const POKEMON_OVERRIDES = Object.freeze({
  1: { power: 11 },
  2: { power: 14 },
  3: { power: 17 },
  4: { power: 11 },
  5: { power: 14 },
  6: { power: 17 },
  7: { power: 11 },
  8: { power: 14 },
  9: { power: 17 },
});
function validPokemonId(id) {
  return Number.isInteger(id) && id >= 1 && id <= POKEDEX_SIZE;
}
function pokemonNumber(id) {
  return String(id).padStart(4, '0');
}
const POKEDEX = Object.freeze(
  Array.from({ length: POKEDEX_SIZE }, (_, i) => {
    const id = i + 1,
      known = POKEMON_OVERRIDES[id],
      metadata = POKEMON_METADATA[i];
    return Object.freeze({
      id,
      description: metadata.description,
      name: metadata.name,
      label: metadata.name,
      type: metadata.types[0],
      types: Object.freeze([...metadata.types]),
      stats: POKEMON_BASE_STATS[i],
      // サファリのなかよし量・編成表示で使う旧値。戦闘火力はPokemonBattleStatsで計算する。
      power: known?.power ?? 11,
      image: known?.image ?? `assets/pokemon/official-artwork/${id}.svg`,
      portrait: known?.portrait ?? `assets/pokemon/official-artwork/${id}.svg`,
      placeholder: false,
    });
  }),
);
const numberArtCache = new Map();
function numberedPokemonArt(id) {
  if (!validPokemonId(id)) return '';
  if (!numberArtCache.has(id))
    numberArtCache.set(
      id,
      'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="77" fill="none" stroke="#a8bdc5" stroke-width="5" stroke-dasharray="5 7"/><path d="M28 100h144" stroke="#d4e0e3" stroke-width="2"/><rect x="25" y="77" width="150" height="46" rx="15" fill="#edf4f5"/><text x="100" y="108" text-anchor="middle" fill="#3e6572" font-family="sans-serif" font-size="29" font-weight="bold">No.${pokemonNumber(id)}</text></svg>`,
        ),
    );
  return numberArtCache.get(id);
}
function pokemonImage(id) {
  return validPokemonId(id) ? POKEDEX[id - 1].image || numberedPokemonArt(id) : '';
}
function pokemonPortrait(id) {
  return validPokemonId(id) ? POKEDEX[id - 1].portrait || numberedPokemonArt(id) : '';
}
// 一過性の通信/デコード失敗で番号表示に固定しない。最大2回だけキャッシュを避けて取得する。
if (typeof document !== 'undefined') {
  document.addEventListener(
    'error',
    (event) => {
      const image = event.target;
      if (image?.tagName !== 'IMG') return;
      const match = image
        .getAttribute('src')
        ?.match(
          /(?:^|\/)assets\/pokemon\/official-artwork\/(\d+)\.svg(?:\?pokemon-retry=([12]))?$/,
        );
      if (!match || !validPokemonId(Number(match[1]))) return;
      const attempt = Number(match[2] || 0);
      image.src =
        attempt < 2
          ? `assets/pokemon/official-artwork/${Number(match[1])}.svg?pokemon-retry=${attempt + 1}`
          : numberedPokemonArt(Number(match[1]));
    },
    true,
  );
}
