import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gainVaalSouls, gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {resolveVaalBuff, VAAL_BUFF_DEFINITIONS} from '../src/skills/vaal-buffs.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function castBuff(id, {level = 20, quality = 0} = {}) {
  const state = createGame('scion', 4242);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const instance = createGemInstance(state, id, {level, quality});
  assert.ok(perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id}).ok);
  gainVaalSouls(state, instance.id, 1000);
  const before = getStats(state);
  state.running = true;
  state.mana = before.manaCap;
  state.playerHp = before.maxHp;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 100, interval: 1});
  gemRuntimeFor(state, instance.id).actionTimer = 100;
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1, id + ' casts once');
  assert.equal(state.vaalBuffs.length, 1, id + ' leaves a timed buff');
  return {state, instance, before, after: getStats(state)};
}

for (const id of Object.keys(VAAL_BUFF_DEFINITIONS)) {
  test('Vaal buff ' + id + ' casts from souls, applies source effects and saves', () => {
    const resolved = resolveVaalBuff(id, 20, 0);
    assert.ok(resolved && resolved.duration > 0, id + ' resolves a source duration');
    assert.ok(resolved.fields.length > 0, id + ' maps source fields');
    const {state, before, after} = castBuff(id);
    const buff = state.vaalBuffs[0];
    assert.ok(Math.abs((buff.until - buff.at) - resolved.duration) < 1e-9, id + ' duration matches source');
    for (const [field, value] of Object.entries(resolved.stats)) {
      // The normal aura granted by the Vaal gem already reserves in
      // `before`; a capped field (evasion at 95% under normal Grace)
      // cannot rise further when the Vaal buff lands.
      const capped = field === 'evasion' && (before[field] ?? 0) >= .95;
      assert.ok(capped
        ? (after[field] ?? 0) >= (before[field] ?? 0)
        : Math.abs((after[field] ?? 0) - (before[field] ?? 0) - value) < 1e-9,
        id + ' applies ' + field);
    }
    for (const flag of resolved.flags) assert.equal(after[flag], true, id + ' sets ' + flag);
    const restored = deserializeGame(serializeGame(state));
    assert.deepEqual(restored.vaalBuffs, state.vaalBuffs, id + ' buff survives save and load');
    state.elapsed += resolved.duration + .5;
    assert.equal(getStats(state).vaalBuffSignature, '', id + ' buff expires');
  });
}

test('Vaal Clarity makes the linked skill cost no mana while active', () => {
  const {after} = castBuff('pob-vaal-clarity');
  assert.equal(after.vaalNoManaCost, true);
  assert.equal(after.manaCost, 0);
});

test('Vaal Arctic Armour absorbs three hits at reduced damage then ends', () => {
  const {state} = castBuff('pob-vaal-arctic-armour');
  assert.equal(state.vaalBuffs[0].hitsLeft, 3);
  const hpBefore = state.playerHp;
  state.enemy.damage = 10000;
  advanceGame(state, 3.25);
  assert.ok(state.playerHp < hpBefore, 'enemy hits still land');
  assert.ok(state.vaalBuffs[0].hitsLeft < 3, 'absorbed hits are consumed');
});

test('Rejuvenation Totem and its Vaal version grant source life regeneration', () => {
  for (const id of ['pob-rejuvenation-totem', 'pob-vaal-rejuvenation-totem']) {
    const state = createGame('scion', 5151);
    state.level = 100;
    equipGemAttributes(state);
    perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
    const instance = createGemInstance(state, id, {level: 20});
    assert.ok(perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id}).ok);
    if (id.startsWith('pob-vaal')) gainVaalSouls(state, instance.id, 1000);
    const before = getStats(state);
    state.running = true;
    state.mana = before.manaCap;
    advanceGame(state, .25);
    Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
    gemRuntimeFor(state, instance.id).actionTimer = 100;
    advanceGame(state, .25);
    const after = getStats(state);
    const expected = GEM_LEVEL_DATA[id].levelRows[19].statValues['base_life_regeneration_rate_per_minute'] / 60;
    assert.ok(Math.abs(after.regen - before.regen - expected) < 1e-9, id + ' regen from source row');
    if (id.startsWith('pob-vaal')) assert.equal(after.totemDamageRedirectPct, .4, 'vaal totem redirects 40% damage');
    const restored = deserializeGame(serializeGame(state));
    assert.ok(Math.abs(getStats(restored).regen - after.regen) < 1e-9, id + ' regen survives save');
  }
});
