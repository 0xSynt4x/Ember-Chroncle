import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP_MOD_DEFS, MAP_MOD_SOURCE} from '../src/data/map-mod-data.mjs';
import {aggregateMapMods, mapAffixCaps, mapModDef, mapModLines,
  mapModOptions, mapRiskText, mapTierBand, rollMapMod,
  validMapModInstance} from '../src/game/map-risk.mjs';
import {generateMap, mapBonuses} from '../src/core/systems.mjs';
import {createGame, deserializeGame, getStats, perform,
  serializeGame} from '../src/core/engine.mjs';
import {createTestGame} from './helpers.mjs';

const instance = (en, band = 2) => {
  const def = MAP_MOD_DEFS.find(d => d.en === en && d.weights[band] > 0);
  assert.ok(def, en);
  return {id: def.id, values: def.stats.map(([, lo]) => lo)};
};
const sides = mods => mods.reduce((out, mod) => {
  out[mapModDef(mod.id).type]++; return out;
}, {prefix: 0, suffix: 0});

test('3.19 pool is complete: 157 mods, 81 prefixes, 76 suffixes', () => {
  assert.equal(MAP_MOD_DEFS.length, 157);
  assert.equal(MAP_MOD_DEFS.filter(d => d.type === 'prefix').length, 81);
  assert.equal(MAP_MOD_DEFS.filter(d => d.type === 'suffix').length, 76);
  assert.equal(new Set(MAP_MOD_DEFS.map(d => d.id)).size, 157);
  assert.equal(MAP_MOD_SOURCE.commit,
    '8023a1d696dbddc836c05ac3fcedd072da1767d2');
  for (const def of MAP_MOD_DEFS) {
    assert.ok(def.name && !/[A-Za-z]/.test(def.name), def.id);
    assert.ok(def.group && def.level === 1, def.id);
    assert.equal(def.weights.length, 3, def.id);
    assert.ok(def.weights.some(w => w > 0), def.id);
    assert.ok(def.lines.length >= 1, def.id);
    for (const line of def.lines)
      assert.ok(!/[A-Za-z]{3,}/.test(line.replace('{0}', '')), line);
  }
  const rollable = band => MAP_MOD_DEFS.filter(d => d.weights[band] > 0).length;
  assert.deepEqual([rollable(0), rollable(1), rollable(2)], [70, 77, 79]);
  assert.deepEqual([1, 5, 6, 10, 11, 16].map(mapTierBand), [0, 0, 1, 1, 2, 2]);
});

test('generation counts, affix caps and group exclusion hold', () => {
  const magicCounts = {1: 0, 2: 0};
  const rareCounts = {4: 0, 5: 0, 6: 0};
  const roller = createGame('ranger', 1);
  for (let seed = 1; seed <= 400; seed++) {
    roller.seed = (seed * 2654435761) >>> 0 || 1;
    const magic = generateMap(roller, 16, 'magic', 0);
    magicCounts[magic.mods.length]++;
    const ms = sides(magic.mods);
    assert.ok(ms.prefix <= 1 && ms.suffix <= 1);
    roller.seed = ((seed + 100000) * 2654435761) >>> 0 || 1;
    const rare = generateMap(roller, 16, 'rare', 0);
    rareCounts[rare.mods.length]++;
    const rs = sides(rare.mods);
    assert.ok(rs.prefix <= 3 && rs.suffix <= 3);
    const groups = rare.mods.map(m => mapModDef(m.id).group);
    assert.equal(new Set(groups).size, groups.length);
    for (const mod of [...magic.mods, ...rare.mods]) {
      assert.ok(validMapModInstance(mod), mod.id);
      assert.ok(mapModDef(mod.id).weights[2] > 0, mod.id);
    }
  }
  assert.ok(magicCounts[1] > 150 && magicCounts[2] > 150, magicCounts);
  assert.ok(rareCounts[4] > rareCounts[5] * 1.8, rareCounts);
  assert.ok(rareCounts[5] > rareCounts[6] * 1.8, rareCounts);
  assert.ok(rareCounts[6] > 10, rareCounts);
});

test('weighted rolling respects band weights and caps', () => {
  const map = {tier: 3, rarity: 'rare', corrupted: false, mods: []};
  const options = mapModOptions(map);
  assert.equal(options.length, 70);
  assert.ok(options.every(d => d.weights[0] > 0));
  for (const en of ['Armoured', 'Fleet', 'Savage']) {
    const def = MAP_MOD_DEFS.find(d => d.en === en && d.weights[0] > 0);
    if (def && !map.mods.some(m => mapModDef(m.id).group === def.group))
      map.mods.push({id: def.id, values: def.stats.map(([, lo]) => lo)});
  }
  const rest = mapModOptions(map);
  if (sides(map.mods).prefix >= 3)
    assert.ok(rest.every(d => d.type === 'suffix'));
  const rolled = rollMapMod(map, () => 0);
  assert.ok(rolled && validMapModInstance(rolled));
  assert.deepEqual(mapAffixCaps({rarity: 'magic', mods: []}),
    {prefix: 1, suffix: 1});
  assert.deepEqual(mapAffixCaps({rarity: 'rare', corrupted: true, mods: []}),
    {prefix: 4, suffix: 4});
});

test('aggregate settles quantity, rarity, pack size and combat channels', () => {
  const b = aggregateMapMods([instance('Empowered'), instance('of Deadliness')]);
  assert.equal(b.ailmentChance, .2);
  assert.ok(b.quantity > 0 && b.rarity > 0 && b.packSize > 0);
  assert.ok(b.critIncrease > 0 && b.critMultiAdd > 0);
  assert.ok(Math.abs(b.enemyCritChance - .05 * (1 + b.critIncrease)) < 1e-9);
  assert.ok(Math.abs(b.enemyCritExtra - (.3 + b.critMultiAdd)) < 1e-9);
  const curse = aggregateMapMods([instance('of Vulnerability')]);
  assert.equal(curse.curses['pob-vulnerability'], 15);
  const ground = aggregateMapMods([instance('of Flames')]);
  assert.ok(ground.ground.burningRate > 0);
  const lines = mapModLines(instance('Empowered'));
  assert.ok(lines.some(line => line.includes('20%')), lines);
  assert.ok(!mapRiskText({}, instance('Empowered')).includes('{0}'));
});

test('map currency entries and save round-trip use the new pool', () => {
  const state = createTestGame('ranger', 7);
  state.level = 100;
  state.zoneId = state.highestZone = state.bosses.length - 1;
  state.bosses[state.bosses.length - 1] = 1;
  const map = generateMap(state, 11, 'normal', 0);
  state.maps.push(map);
  Object.assign(state.currency, {transmute: 2, alteration: 2, augment: 2,
    regal: 1, alchemy: 1, chaos: 1, exalt: 1, divine: 1, scour: 1,
    chisel: 1, vaal: 4});
  const craft = currency => perform(state, 'map-craft', {id: map.id, currency});
  assert.ok(craft('chisel').ok);
  assert.ok(craft('transmute').ok);
  assert.equal(map.rarity, 'magic');
  assert.ok(map.mods.length >= 1 && map.mods.length <= 2);
  assert.ok(craft('alteration').ok);
  if (map.mods.length < 2) assert.ok(craft('augment').ok);
  assert.ok(craft('regal').ok);
  assert.equal(map.rarity, 'rare');
  assert.ok(craft('chaos').ok);
  assert.ok(map.mods.length >= 4 && map.mods.length <= 6);
  if (map.mods.length < 6) assert.ok(craft('exalt').ok);
  const ids = map.mods.map(m => m.id);
  assert.ok(craft('divine').ok);
  assert.deepEqual(map.mods.map(m => m.id), ids);
  for (const mod of map.mods) assert.ok(validMapModInstance(mod));
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.maps.at(-1).mods, map.mods);
  assert.ok(craft('scour').ok);
  assert.equal(map.rarity, 'normal');
  assert.equal(map.mods.length, 0);
  assert.ok(craft('alchemy').ok);
  assert.equal(map.rarity, 'rare');
});

test('vaal eight-mod and unidentified outcomes stay valid', () => {
  let sawEight = false, sawUnidentified = false;
  for (let seed = 1; seed <= 80 && !(sawEight && sawUnidentified); seed++) {
    const state = createTestGame('ranger', seed);
    state.level = 100;
    state.zoneId = state.highestZone = state.bosses.length - 1;
    state.bosses[state.bosses.length - 1] = 1;
    const map = generateMap(state, 16, 'rare', 0);
    state.maps.push(map);
    state.currency.vaal = 1;
    assert.ok(perform(state, 'map-craft', {id: map.id, currency: 'vaal'}).ok);
    assert.ok(map.corrupted);
    assert.ok(map.mods.length <= 8);
    const s = sides(map.mods);
    assert.ok(s.prefix <= 4 && s.suffix <= 4);
    if (map.mods.length === 8) sawEight = true;
    if (map.unidentified) {
      sawUnidentified = true;
      assert.ok(mapBonuses(state, map).quantity >= .3);
    }
    assert.doesNotThrow(() => deserializeGame(serializeGame(state)));
  }
  assert.ok(sawEight && sawUnidentified);
});

test('validation rejects forged, out-of-range and duplicated-group mods', () => {
  const state = createTestGame('ranger', 11);
  state.level = 100;
  state.zoneId = state.highestZone = state.bosses.length - 1;
  state.bosses[state.bosses.length - 1] = 1;
  const map = generateMap(state, 16, 'rare', 0);
  state.maps.push(map);
  const forged = structuredClone(state);
  forged.maps.at(-1).mods = [{id: 'fake', values: [1]}];
  assert.throws(() => deserializeGame(serializeGame(forged)));
  const outOfRange = structuredClone(state);
  const mod = structuredClone(map.mods[0]);
  mod.values = mod.values.map(v => v + 1000);
  outOfRange.maps.at(-1).mods = [mod];
  assert.throws(() => deserializeGame(serializeGame(outOfRange)));
  const dupGroup = structuredClone(state);
  dupGroup.maps.at(-1).mods = [instance('of Flames'), instance('of Desecration')];
  assert.throws(() => deserializeGame(serializeGame(dupGroup)));
});

test('active map mods reach player stats', () => {
  const state = createTestGame('ranger', 13);
  state.level = 100;
  state.zoneId = state.highestZone = state.bosses.length - 1;
  state.bosses[state.bosses.length - 1] = 1;
  const map = generateMap(state, 16, 'magic', 0);
  map.mods = [instance('Empowered')];
  state.maps.push(map);
  assert.ok(perform(state, 'map-start', {id: map.id}).ok);
  const stats = getStats(state);
  assert.equal(stats.enemyAilmentChance, .2);
  assert.ok(stats.mapMods.quantity > 0);
  assert.ok(stats.mapMods.rarity > 0);
  assert.ok(stats.mapMods.packSize > 0);
});
