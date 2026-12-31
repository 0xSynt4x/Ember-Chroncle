import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// One linked group on the weapon; every gem level 20 unless noted.
// Casts are forced through the gem runtime clock so each test controls
// exactly when the scheduler may act.
function setup(definitionIds, {seed = 11, classId = 'witch', quality = 0} = {}) {
  const state = createGame(classId, seed);
  state.level = 100;
  equipGemAttributes(state);
  const weapon = state.equipment.weapon;
  weapon.sockets = createSocketLayout(
    Array(definitionIds.length).fill('白'),
    [definitionIds.map((_, index) => index)],
  );
  const instances = definitionIds.map((id, index) => {
    const instance = createGemInstance(state, id);
    instance.level = id === 'pob-brand-recall' ? 1 : 20;
    instance.quality = quality;
    const result = perform(state, 'gem-socket', {slot: 'weapon', index, id: instance.id});
    assert.ok(result.ok, result.message);
    return instance;
  });
  for (const instance of instances) {
    const runtime = gemRuntimeFor(state, instance.id);
    runtime.actionTimer = 0;
    runtime.cooldownRemaining = 100;
  }
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10, monsterMods: []});
  for (const instance of instances) {
    const runtime = gemRuntimeFor(state, instance.id);
    runtime.actionTimer = 0;
    runtime.cooldownRemaining = 100;
  }
  state.mana = getStats(state).manaCap;
  return {state, instances};
}
function forceCast(state, instance, seconds = .25) {
  const runtime = gemRuntimeFor(state, instance.id);
  runtime.actionTimer = 100;
  runtime.cooldownRemaining = 0;
  state.mana = getStats(state).manaCap;
  advanceGame(state, seconds);
}
const brands = state => state.deployments.instances.filter(d => d.kind === 'brand');
const totems = state => state.deployments.instances.filter(d => d.kind === 'totem');
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} !== ${expected}`);

test('brand cast creates one attached brand and does not hit directly', () => {
  const {state, instances} = setup(['pob-storm-brand']);
  const hp = state.enemy.hp;
  forceCast(state, instances[0]);
  assert.equal(brands(state).length, 1);
  assert.equal(brands(state)[0].attached, true);
  assert.equal(brands(state)[0].interval, .5);
  assert.equal(state.enemy.hp, hp, 'casting a brand is not a hit');
  advanceGame(state, 1);
  assert.ok(state.enemy.hp < hp, 'attached brand activates on its interval');
});

test('brand total cap 3, attached cap 1, replacement removes detached first', () => {
  const {state, instances} = setup(['pob-storm-brand']);
  forceCast(state, instances[0]);
  forceCast(state, instances[0]);
  forceCast(state, instances[0]);
  assert.equal(brands(state).length, 3);
  assert.equal(brands(state).filter(d => d.attached).length, 1);
  assert.equal(brands(state).filter(d => !d.attached).length, 2);
  // Scheduler stops at the cap instead of replacing for no gain.
  const castCount = gemRuntimeFor(state, instances[0].id).castCount;
  forceCast(state, instances[0]);
  assert.equal(brands(state).length, 3);
  assert.equal(gemRuntimeFor(state, instances[0].id).castCount, castCount);
  // Near expiry a recast replaces the oldest detached brand.
  const detachedIds = brands(state).filter(d => !d.attached).map(d => d.id);
  for (const brand of brands(state)) {
    if (brand.attached) brand.attachedRemaining = .5;
    else {
      brand.detachedRemaining = .5;
      brand.detachedElapsed = brand.detachedDuration - .5;
    }
    brand.expiresAt = state.elapsed + .5;
  }
  forceCast(state, instances[0]);
  assert.equal(brands(state).length, 3);
  assert.ok(!brands(state).some(d => d.id === detachedIds[0]),
    'oldest detached brand replaced');
  assert.equal(brands(state).filter(d => d.attached).length, 1);
});

test('wintertide attaches two brands; detached clock runs independently', () => {
  const {state, instances} = setup(['pob-wintertide-brand']);
  forceCast(state, instances[0]);
  forceCast(state, instances[0]);
  forceCast(state, instances[0]);
  assert.equal(brands(state).filter(d => d.attached).length, 2);
  const detached = brands(state).find(d => !d.attached);
  assert.ok(detached);
  const attachedBefore = detached.attachedRemaining;
  const detachedBefore = detached.detachedRemaining;
  advanceGame(state, .5);
  const after = brands(state).find(d => d.id === detached.id);
  assert.ok(after, 'detached brand survives on its detached clock');
  near(after.attachedRemaining, attachedBefore, 'attached clock paused while detached');
  near(after.detachedRemaining, detachedBefore - .5, 'detached clock runs');
});

test('swiftbrand activation more, duration less and quality frequency', () => {
  const {state, instances} = setup(
    ['pob-storm-brand', 'pob-support-swiftbrand'], {quality: 20});
  forceCast(state, instances[0]);
  const [brand] = brands(state);
  near(brand.attachedDuration, 5 * .35, 'attached duration 65% less');
  near(brand.detachedDuration, 6 * .35, 'detached duration 65% less');
  // 500ms / (1.44 more x 1.05 quality increased frequency).
  near(brand.interval, .5 / (1.44 * 1.05), 'swiftbrand activation interval');
});

test('brand duration support channel applies to both clocks', () => {
  const {state, instances} = setup(['pob-storm-brand', 'more-duration']);
  forceCast(state, instances[0]);
  const [brand] = brands(state);
  assert.ok(brand.attachedDuration > 5, 'more duration extends attached clock');
  near(brand.detachedDuration / brand.attachedDuration, 6 / 5,
    'both clocks scale together');
});

test('arcanist brand triggers linked spell; spell does not self-cast', () => {
  const {state, instances} = setup(['pob-brand-support', 'fireball']);
  const hp = state.enemy.hp;
  forceCast(state, instances[0]);
  assert.equal(brands(state).length, 1);
  assert.equal(brands(state)[0].definitionId, 'pob-brand-support');
  assert.equal(state.enemy.hp, hp, 'brand cast itself deals no damage');
  advanceGame(state, 2);
  assert.ok(state.enemy.hp < hp, 'linked spell triggered by brand activation');
  assert.equal(gemRuntimeFor(state, instances[1].id).castCount, 0,
    'linked spell never casts by hand');
});

test('brand recall activates, re-attaches and does not refresh durations', () => {
  const {state, instances} = setup(['pob-storm-brand', 'pob-brand-recall']);
  forceCast(state, instances[0]);
  forceCast(state, instances[0]);
  assert.equal(brands(state).length, 2);
  const attached = brands(state).find(d => d.attached);
  const detached = brands(state).find(d => !d.attached);
  const attachedRemaining = attached.attachedRemaining;
  const detachedAttachedRemaining = detached.attachedRemaining;
  const hp = state.enemy.hp;
  forceCast(state, instances[1]);
  assert.ok(state.enemy.hp < hp, 'recall activates brands immediately');
  assert.equal(brands(state).filter(d => d.attached).length, 1,
    're-attached up to the attached cap');
  const afterAttached = brands(state).find(d => d.id === attached.id);
  assert.ok(afterAttached.attachedRemaining <= attachedRemaining,
    'attached duration not refreshed');
  const afterDetached = brands(state).find(d => d.id === detached.id);
  near(afterDetached.attachedRemaining, detachedAttachedRemaining,
    'detached brand attached clock untouched by recall');
});

test('tool totems deal no damage; rejuvenation regen and decoy taunt work', () => {
  const rejuv = setup(['pob-rejuvenation-totem']);
  const regenBefore = getStats(rejuv.state).regen;
  const hp = rejuv.state.enemy.hp;
  forceCast(rejuv.state, rejuv.instances[0]);
  advanceGame(rejuv.state, 2);
  assert.equal(rejuv.state.enemy.hp, hp, 'rejuvenation totem never hits');
  assert.ok(getStats(rejuv.state).regen > regenBefore, 'regen aura active');
  assert.equal(totems(rejuv.state)[0].interval, null);

  const decoy = setup(['pob-decoy-totem']);
  const decoyHp = decoy.state.enemy.hp;
  forceCast(decoy.state, decoy.instances[0]);
  advanceGame(decoy.state, 2);
  assert.equal(decoy.state.enemy.hp, decoyHp, 'decoy totem never hits');
  assert.equal(decoy.state.enemy.threat.taunt.kind, 'totem');
});

test('global totem limit: multiple places into remaining slots, then stops', () => {
  const {state, instances} = setup(
    ['fireball', 'pob-support-spell-totem', 'pob-support-multiple-totems']);
  forceCast(state, instances[0]);
  assert.equal(totems(state).length, 2, 'multiple totems places two');
  forceCast(state, instances[0]);
  assert.equal(totems(state).length, 3, 'only the remaining slot is filled');
  const castCount = gemRuntimeFor(state, instances[0].id).castCount;
  forceCast(state, instances[0]);
  assert.equal(totems(state).length, 3, 'global limit full: no replacement');
  assert.equal(gemRuntimeFor(state, instances[0].id).castCount, castCount,
    'global limit full: no recast, no mana spent');
});

test('searing bond native extra totem limit and panel count', () => {
  const {state, instances} = setup(['pob-searing-bond']);
  assert.equal(getStats(state).deploymentCount, 2,
    'panel counts base 1 + native additional 1');
  forceCast(state, instances[0]);
  forceCast(state, instances[0]);
  assert.equal(totems(state).length, 2);
});

test('earthbreaker slam becomes ancestor totem with owner area', () => {
  const {state, instances} = setup(
    ['pob-ground-slam', 'pob-support-earthbreaker'], {classId: 'warrior'});
  const areaBefore = getStats(state).areaOfEffectPct;
  const hp = state.enemy.hp;
  forceCast(state, instances[0]);
  assert.equal(totems(state).length, 1);
  assert.equal(totems(state)[0].duration, 12);
  near(totems(state)[0].ownerAreaPct, .19, 'owner melee area at level 20');
  assert.equal(state.enemy.hp, hp, 'player slam does not hit directly');
  assert.ok(getStats(state).areaOfEffectPct > areaBefore,
    'live earthbreaker totem grants owner area');
  advanceGame(state, 2);
  assert.ok(state.enemy.hp < hp, 'totem slams on its interval');
});

test('ancestor totem multiple panel count and less; placement places two', () => {
  const {state, instances} = setup(
    ['pob-ancestral-warchief', 'pob-support-multiple-totems'],
    {classId: 'warrior'});
  const stats = getStats(state);
  assert.equal(stats.deploymentCount, 3, 'base 1 + multiple 2');
  near(stats.deploymentDamageFactor, .79, 'multiple totems 21% less');
  forceCast(state, instances[0]);
  assert.equal(totems(state).length, 2, 'multiple places two ancestor totems');
  assert.equal(totems(state)[0].level, 20, 'effective level snapshot stored');
});

test('support totem duration channel includes support duration', () => {
  const {state, instances} = setup(
    ['fireball', 'pob-support-spell-totem', 'pob-support-efficacy']);
  forceCast(state, instances[0]);
  assert.ok(totems(state)[0].duration > 8,
    'support duration extends support totem past base 8s');
});
