import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {nativeSkillDamage} from '../src/core/systems.mjs';
import {enemyDefense, outgoing} from '../src/combat/defense.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {skillForId} from '../src/skills/skill-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function encounter(ids, level = 1, quality = 0) {
  const state = createGame('witch', 9304);
  state.level = 100;
  equipGemAttributes(state);
  assert.ok(perform(state, 'gem-unsocket', {slot:'weapon', index:0}).ok);
  state.equipment.weapon.sockets = createSocketLayout(ids.map(() => '白'), [ids.map((_, index) => index)]);
  state.running = true;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  const instances = ids.map((definitionId, index) => {
    const instance = createGemInstance(state, definitionId, {level, quality});
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
    assert.ok(result.ok, result.message);
    gemRuntimeFor(state, instance.id).actionTimer = 1;
    return instance;
  });
  state.mana = getStats(state).manaCap;
  return {state, instances};
}

const cases = [
  ['pob-icicle-mine', 'cold', 5, .1, 300],
  ['pob-icicle-mine-alt-x', 'cold', 3, .1, 300],
  ['pob-icicle-mine-alt-y', 'cold', 5, .4, 300],
  ['pob-pyroclast-mine', 'fire', 4, .15, 350],
  ['pob-pyroclast-mine-alt-x', 'fire', 4, .25, 350],
  ['pob-stormblast-mine', 'lightning', 1, .03, 250],
];
for (const [id, type, baseHits, aura, delay] of cases) {
  test(id + ' reserves per armed mine, applies its enemy aura and detonates each source segment', () => {
    for (const level of [1, 20]) {
      const quality = level === 1 ? 0 : 20;
      const {state, instances:[instance]} = encounter([id], level, quality);
      const source = GEM_LEVEL_DATA[id];
      const row = source.sourceLevelRows[level - 1];
      const stats = getStats(state);
      const before = state.enemy.hp;
      assert.equal(stats.manaCap, stats.maxMana);
      assert.equal(stats.manaCost, row.sourceFields.cost.Mana);
      const profile = pobGemRuntimeProfile(id, {level, quality});
      const hit = nativeSkillDamage(state, skillForId(id), stats);
      const range = profile.damage.hitRanges.find(range => range.damageType === type);
      assert.equal(hit.hitParts[type], (range.minimum + range.maximum) / 2);
      if (id === 'pob-pyroclast-mine-alt-x') {
        const blast = nativeSkillDamage(state, skillForId(id), stats, 'mine-initial');
        const values = row.values.map(value => Math.round(profile.damage.nativeEffectiveness.resolvedValue * value));
        assert.equal(blast.hitParts.fire, (values[0] + values[1]) / 2);
        assert.equal(hit.hitParts.fire, (values[2] + values[3]) / 2);
        assert.ok(blast.hitParts.fire > hit.hitParts.fire);
      }
      advanceGame(state, .25);
      const deployed = state.deployments.instances[0];
      assert.equal(deployed.detonation, 'armed');
      assert.equal(deployed.duration, 5);
      assert.ok(Math.abs(deployed.interval - delay / 1000) < 1e-9);
      assert.equal(deployed.sourceId, instance.id);
      assert.equal(state.enemy.hp, before);
      const active = getStats(state);
      const reserve = Math.ceil(row.sourceFields.manaReservationFlat / (1 + active.manaReservationEfficiency) - 1e-9);
      assert.equal(active.manaCap, stats.manaCap - reserve);
      assert.equal(state.mana, Math.min(active.manaCap, stats.manaCap - stats.manaCost));
      const runtime = gemRuntimeFor(state, instance.id);
      assert.equal(runtime.castCount, 1);
      runtime.cooldownRemaining = 3;
      if (type === 'cold') {
        const effect = id.endsWith('alt-y') ? aura * (1 + quality / 100) : aura;
        assert.ok(Math.abs(active.mineCritChancePct - effect) < 1e-9);
        assert.ok(active.critChance > stats.critChance);
      } else if (type === 'fire') {
        assert.equal(enemyDefense(state, state.enemy, active).resistance.fire, -aura);
      } else {
        const taken = aura + Math.trunc(quality * .05) / 100;
        assert.ok(Math.abs(outgoing(state, state.enemy, 100, {cold:100}, undefined, active) - 100 * (1 + taken)) < 1e-9);
      }
      const restored = deserializeGame(serializeGame(state));
      assert.deepEqual(restored.deployments, state.deployments);
      const offline = structuredClone(restored);
      const steps = Math.ceil(delay / 250);
      for (let step = 0; step < steps; step++) {
        assert.equal(restored.enemy.hp, before);
        advanceGame(restored, .25);
      }
      claimOffline(offline, steps * .25);
      assert.deepEqual(offline, restored);
      assert.equal(restored.deployments.instances[0].detonation, 'detonated');
      assert.ok(restored.enemy.hp < before);
      const extra = Math.trunc(quality * (source.qualityStats?.base_number_of_projectiles ?? 0));
      assert.equal(restored.enemy.mineHits, baseHits + extra);
      assert.equal(restored.lastHit.segment, baseHits + extra);
      assert.equal(restored.lastHit.mineSourceId, instance.id);
      assert.equal(restored.gemRuntime[instance.id].castCount, 1);
      assert.equal(restored.actionCount, 1);
      const released = getStats(restored);
      assert.equal(released.manaCap, stats.manaCap);
      assert.equal(released.mineDamageTakenPct + released.mineFireExposure + released.mineCritChancePct, 0);
      advanceGame(restored, .25);
      assert.deepEqual(restored.deployments.instances, []);
    }
  });
}

test('linked Icicle Mines stack reservation and add a projectile per two prior detonations', () => {
  const {state, instances} = encounter(Array(3).fill('pob-icicle-mine'));
  const stats = getStats(state);
  advanceGame(state, .25);
  for (const gem of instances) state.gemRuntime[gem.id].cooldownRemaining = 2;
  const active = getStats(state);
  assert.equal(active.manaCap, stats.maxMana - 9);
  assert.ok(Math.abs(active.mineCritChancePct - .3) < 1e-9);
  assert.equal(state.deployments.instances.length, 3);
  advanceGame(state, .5);
  assert.equal(state.enemy.mineHits, 5 + 5 + 6);
  assert.equal(state.lastHit.mineSourceId, instances[2].id);
});

test('mine removal cancels detonation and malformed source timings fail save validation', () => {
  const {state} = encounter(['pob-pyroclast-mine']);
  advanceGame(state, .25);
  const forged = structuredClone(state);
  forged.deployments.instances[0].interval = .01;
  assert.throws(() => deserializeGame(serializeGame(forged)), /部署/);
  assert.ok(perform(state, 'gem-unsocket', {slot:'weapon', index:0}).ok);
  assert.deepEqual(state.deployments.instances, []);
  assert.equal(getStats(state).mineFireExposure, 0);
  advanceGame(state, .5);
  assert.equal(state.enemy.hp, state.enemy.maxHp);
});

test('Smoke Mine and Flame Dash share the Blink cooldown in stable socket order online and offline', () => {
  for (const ids of [['pob-smoke-mine','pob-flame-dash'], ['pob-flame-dash','pob-smoke-mine']]) {
    const {state, instances:[first, second]} = encounter(ids);
    advanceGame(state, .25);
    assert.equal(state.gemRuntime[first.id].castCount, 1);
    assert.equal(state.gemRuntime[second.id].castCount, 0);
    assert.ok(state.blinkReadyAt > state.elapsed);
    state.gemRuntime[first.id].cooldownRemaining = 10;
    const online = deserializeGame(serializeGame(state));
    const offline = structuredClone(online);
    const seconds = state.blinkReadyAt - state.elapsed;
    for (let tick = 0; tick < Math.ceil(seconds * 4); tick++) {
      assert.equal(online.gemRuntime[second.id].castCount, 0);
      advanceGame(online, .25);
    }
    claimOffline(offline, Math.ceil(seconds * 4) / 4);
    assert.deepEqual(online, offline);
    assert.equal(online.gemRuntime[second.id].castCount, 1);
  }
});

test('unfunded Smoke Mine cannot deploy, blind, buff or lock Blink', () => {
  const {state, instances:[gem]} = encounter(['pob-smoke-mine'], 20);
  state.mana = 0;
  state.manaFlask.charges = 0;
  advanceGame(state, .25);
  assert.equal(state.gemRuntime[gem.id].castCount, 0);
  assert.equal(state.blinkReadyAt, 0);
  assert.equal(state.smokeMineBuff, null);
  assert.equal(state.enemy.blindUntil, 0);
  assert.deepEqual(state.deployments.instances, []);
});
