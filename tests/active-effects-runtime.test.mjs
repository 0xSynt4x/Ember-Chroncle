import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {ACTIVE_EFFECT_DEFINITIONS, canCastActiveEffect, resolveActiveEffect, validateActiveEffects} from '../src/skills/active-effects.mjs';
import {isCurseGem} from '../src/skills/curse-gems.mjs';
import {vaalBaseSkillId} from '../src/skills/vaal-base.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function castEffect(id, level = 20, {vaalReady = true} = {}) {
  const state = createGame('scion', 4242);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const instance = createGemInstance(state, id, {level});
  assert.ok(perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id}).ok, id + ' sockets');
  const before = getStats(state);
  state.running = true;
  state.mana = before.manaCap;
  state.playerHp = before.maxHp;
  state.rage.value = 50;
  // The first tick only creates the encounter. Without this gate a
  // soulless Vaal guard auto-casts its normal version, whose shared
  // guard cooldown then blocks the intended Vaal cast below.
  gemRuntimeFor(state, instance.id).cooldownRemaining = 100;
  if (id.startsWith('pob-vaal-'))
    gemRuntimeFor(state, instance.id).vaalBaseCooldownRemaining = 100;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 100, interval: 1});
  const runtime = gemRuntimeFor(state, instance.id);
  runtime.actionTimer = 100;
  runtime.cooldownRemaining = 0;
  if (id.startsWith('pob-vaal-')) {
    runtime.vaalBaseCooldownRemaining = 0;
    runtime.storedUses = vaalReady ? 1 : 0;
  }
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1, id + ' casts once');
  assert.equal(state.activeEffects.length, 1, id + ' leaves a timed effect');
  const castId = vaalReady ? id : vaalBaseSkillId(id) ?? id;
  assert.equal(state.activeEffects[0].definitionId, castId, id + ' cast the requested version');
  return {state, instance, before, after: getStats(state)};
}

// Curse/mark gems are cast by the curse system (curse-gems.test.mjs), not active effects.
// Discarded gems (retaliation class incl. Vengeful Cry, post-3.19) keep a
// definition row but are not obtainable, so they cannot be cast.
// Berserk has a Rage-gated duration, covered by berserk-319.test.mjs.
for (const id of Object.keys(ACTIVE_EFFECT_DEFINITIONS).filter(id => !isCurseGem(id)
    && !ACTIVE_EFFECT_DEFINITIONS[id].berserk && isGemAvailable(id))) {
  test('Active effect ' + id + ' casts, applies source effects and saves', () => {
    const level = id === 'pob-brand-recall' ? 1 : 20;
    const resolved = resolveActiveEffect(id, level, 0, {power: 10});
    assert.ok(resolved && resolved.duration > 0, id + ' resolves a source duration');
    const {state, instance, before, after} = castEffect(id, level);
    const effect = state.activeEffects[0];
    assert.ok(Math.abs((effect.until - effect.at) - resolved.duration) < 1e-9, id + ' duration matches source');
    if (id === 'pob-molten-shell') {
      assert.equal(canCastActiveEffect(state,
        {...instance, definitionId: 'pob-vaal-molten-shell'}, level, 0), false,
      'normal guard shared cooldown blocks the Vaal version');
      assert.equal(state.guardCooldownUntil, effect.until + effect.cooldownDuration,
        'guard cooldown begins after its active buff');
    }
    for (const [field, value] of Object.entries(resolved.stats)) {
      assert.ok(Math.abs((after[field] ?? 0) - (before[field] ?? 0) - value) < 1e-9,
        id + ' applies ' + field);
    }
    const restored = deserializeGame(serializeGame(state));
    assert.deepEqual(restored.activeEffects, state.activeEffects, id + ' effect survives save and load');
    // Past the duration and the 4s recent-warcry window the effect
    // segment empties (warcry exert pools persist until consumed).
    state.elapsed += resolved.duration + 4.5;
    assert.equal(getStats(state).activeEffectSignature.split('|')[0], '', id + ' effect expires');
  });
}

test('Guard gems absorb incoming damage up to their pool', () => {
  const {state} = castEffect('pob-quick-guard');
  const pool = state.activeEffects[0].absorbLeft;
  assert.ok(pool > 0);
  advanceGame(state, 1);
  assert.ok(state.activeEffects[0].absorbLeft < pool, 'guard pool is consumed by hits');
});

test('A soulless Vaal Molten Shell saves its normal guard effect and resumes the same absorption', () => {
  const {state, instance} = castEffect('pob-vaal-molten-shell', 20, {vaalReady: false});
  assert.equal(state.activeEffects[0].instanceId, instance.id);
  assert.equal(instance.definitionId, 'pob-vaal-molten-shell');
  assert.doesNotThrow(() => validateActiveEffects(state));
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.activeEffects, state.activeEffects);
  const pool = state.activeEffects[0].absorbLeft;
  advanceGame(state, 1);
  advanceGame(restored, 1);
  assert.ok(state.activeEffects[0].absorbLeft < pool);
  assert.deepEqual(restored.activeEffects, state.activeEffects);
  assert.equal(restored.playerHp, state.playerHp);
});

test('Vaal guard source validation still rejects missing, unrelated or reversed sources and corrupt pools', () => {
  const {state} = castEffect('pob-vaal-molten-shell', 20, {vaalReady: false});
  for (const corrupt of [
    copy => {copy.activeEffects[0].instanceId = 'missing';},
    copy => {copy.activeEffects[0].definitionId = 'pob-quick-guard';},
    copy => {copy.activeEffects[0].absorbLeft = -1;},
    copy => {copy.activeEffects[0].absorbPct = NaN;},
    copy => {copy.activeEffects[0].level = 0;},
    copy => {
      const effect = copy.activeEffects[0];
      copy.gemInstances[effect.instanceId].definitionId = 'pob-molten-shell';
      effect.definitionId = 'pob-vaal-molten-shell';
    },
  ]) {
    const copy = structuredClone(state);
    corrupt(copy);
    assert.throws(() => validateActiveEffects(copy), /主动效果状态无效/);
  }
});

test('Decoy Totem deploys with a life pool and taunts the enemy', () => {
  const {state, after} = castEffect('pob-decoy-totem');
  assert.equal(after.decoyTotemActive, undefined);
  const totem = state.deployments.instances.find(entry => entry.kind === 'totem');
  assert.ok(totem && totem.hp > 0 && totem.hp === totem.maxHp);
  assert.deepEqual(state.enemy.threat.taunt.kind, 'totem');
  assert.equal(state.enemy.threat.taunt.id, totem.id);
});
