import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,serializeGame} from '../src/core/engine.mjs';
import {
  DEPLOYMENT_KINDS, advanceDeployments, deploy, deserializeDeployments, detonateDeployment,
  newDeployments, removeDeployment, serializeDeployments, setDeploymentTarget, validateDeployments,
} from '../src/combat/deployment-runtime.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const encounter = () => newDeployments({targetAt: 12, elapsed: 12});

test('deployments record source, count, lifetime, cooldown and single-enemy ownership', () => {
  const state = encounter();
  const trap = deploy(state, {kind: 'trap', sourceId: 'skill:fire-trap', count: 3, duration: 8, cooldown: 2});
  const mine = deploy(state, {kind: 'mine', sourceId: 'gem:detonate', count: 2, duration: 10, cooldown: 4});
  const totem = deploy(state, {kind: 'totem', sourceId: 'gem:spell-totem', duration: null, hp: 500, maxHp: 500});
  const brand = deploy(state, {kind: 'brand', sourceId: 'gem:storm-brand', duration: 6});
  const summon = deploy(state, {kind: 'summon', sourceId: 'skill:summon', count: 4, duration: 20});

  assert.deepEqual(DEPLOYMENT_KINDS, ['trap', 'mine', 'totem', 'brand', 'summon', 'mirage']);
  assert.equal(trap.count, 3);
  assert.equal(trap.expiresAt, 20);
  assert.equal(trap.detonation, 'armed');
  assert.equal(mine.cooldown, 4);
  assert.equal(totem.expiresAt, null);
  assert.equal(brand.targetAt, 12);
  assert.equal(summon.count, 4);
  assert.equal(validateDeployments(state), true);
});

test('finite deployments last through their duration and expire at the exact deadline', () => {
  const state = encounter();
  const trap = deploy(state, {kind: 'trap', sourceId: 'skill:fire-trap', duration: 1.5});
  assert.deepEqual(advanceDeployments(state, 1), []);
  assert.equal(state.instances[0].id, trap.id);
  const events = advanceDeployments(state, .5);
  assert.deepEqual(events, [{type: 'expired', id: trap.id, kind: 'trap', sourceId: 'skill:fire-trap', count: 1, at: 13.5}]);
  assert.deepEqual(state.instances, []);
  assert.equal(validateDeployments(state), true);
});

test('armed traps and mines transition to cooldown after detonation', () => {
  const state = encounter();
  const mine = deploy(state, {kind: 'mine', sourceId: 'gem:detonate', count: 2, duration: 30, cooldown: 2});
  const detonated = detonateDeployment(state, mine.id);
  assert.equal(detonated.status, 'cooldown');
  assert.equal(detonated.detonation, 'detonated');
  assert.equal(detonated.detonatedAt, 12);
  assert.equal(detonated.cooldownUntil, 14);
  assert.equal(detonateDeployment(state, mine.id), null);
  assert.deepEqual(advanceDeployments(state, 1), []);
  const events = advanceDeployments(state, 1);
  assert.deepEqual(events, [{type: 'cooldown-ready', id: mine.id, kind: 'mine', sourceId: 'gem:detonate', at: 14}]);
  assert.deepEqual(state.instances, []);
});

test('zero-length cooldowns emit their ready event on the next clock advance', () => {
  const state = encounter();
  const trap = deploy(state, {kind: 'trap', sourceId: 'skill:fire-trap', cooldown: 0});
  detonateDeployment(state, trap.id);
  deploy(state, {kind: 'brand', sourceId: 'gem:storm-brand'});
  const events = advanceDeployments(state, 0);
  assert.deepEqual(events, [{type: 'cooldown-ready', id: trap.id, kind: 'trap', sourceId: 'skill:fire-trap', at: 12}]);
});

test('online quarter-second ticks and offline advancement produce identical lifecycle results', () => {
  const live = encounter();
  const away = encounter();
  for (const state of [live, away]) {
    const mine = deploy(state, {kind: 'mine', sourceId: 'gem:detonate', count: 2, duration: 20, cooldown: 3});
    detonateDeployment(state, mine.id);
    deploy(state, {kind: 'brand', sourceId: 'gem:storm-brand', duration: 2.5});
    deploy(state, {kind: 'summon', sourceId: 'skill:summon', duration: null});
  }

  const onlineEvents = [];
  for (let tick = 0; tick < 40; tick++) onlineEvents.push(...advanceDeployments(live, .25));
  const offlineEvents = advanceDeployments(away, 10);

  assert.deepEqual(away, live);
  assert.deepEqual(offlineEvents, onlineEvents);
});

test('deployment records round-trip and reject invalid counts, clocks, targets and spatial fields', () => {
  const state = encounter();
  deploy(state, {kind: 'totem', sourceId: 'gem:spell-totem', duration: 9, hp: 900, maxHp: 1000});
  deploy(state, {kind: 'totem', sourceId: 'gem:spell-totem', duration: 9, hp: 900, maxHp: 1000});
  const text = serializeDeployments(state);
  assert.deepEqual(deserializeDeployments(text), state);
  assert.deepEqual(deserializeDeployments(JSON.parse(text)), state);

  const invalidStates = [
    {...state, nextId: 1},
    {...state, elapsed: -1},
    {...state, targetAt: null},
    {...state, position: {x: 4, y: 8}},
    {...state, instances: [{...state.instances[0], count: 0}]},
    {...state, instances: [{...state.instances[0], duration: -1}]},
    {...state, instances: [{...state.instances[0], targetAt: null}]},
    {...state, instances: [{...state.instances[0], remaining: 9}]},
    {...state, instances: [{...state.instances[0], expiresAt: 30}]},
    {...state, instances: [{...state.instances[0], startedAt: 11}]},
    {...state, instances: [{...state.instances[0], status: 'cooldown'}]},
    {...state, instances: [{...state.instances[0], sourceId: ''}]},
  ];
  for (const invalidState of invalidStates) {
    assert.equal(validateDeployments(invalidState), false);
    assert.throws(() => deserializeDeployments(invalidState), /部署存档记录/);
  }
  assert.throws(() => serializeDeployments(invalidStates[0]), /部署存档状态/);
});

test('deploy rejects malformed specifications and targets outside the active encounter', () => {
  const state = encounter();
  for (const spec of [
    {kind: 'totem', sourceId: 'gem:totem', count: 0},
    // Brands/totems are individual actors, never aggregate counts.
    {kind: 'totem', sourceId: 'gem:totem', count: 2, hp: 1, maxHp: 1},
    {kind: 'brand', sourceId: 'gem:brand', count: 2},
    {kind: 'mine', sourceId: 'gem:mine', duration: 0},
    {kind: 'brand', sourceId: 'gem:brand', targetAt: 11},
    {kind: 'summon', sourceId: 'gem:summon', detonation: 'armed'},
    {kind: 'mystery', sourceId: 'gem:unknown'},
    {kind: 'totem', sourceId: 'gem:totem'},
    {kind: 'totem', sourceId: 'gem:totem', hp: 600, maxHp: 500},
    {kind: 'trap', sourceId: 'gem:trap', hp: 1, maxHp: 1},
  ]) assert.throws(() => deploy(state, spec));
  assert.deepEqual(state.instances, []);
  const removed = setDeploymentTarget(state, null);
  assert.deepEqual(removed, []);
  assert.throws(() => deploy(state, {kind: 'trap', sourceId: 'skill:trap'}), /部署目标/);
});

test('target changes and explicit removal clear encounter-bound deployments', () => {
  const state = encounter();
  const totem = deploy(state, {kind: 'totem', sourceId: 'gem:spell-totem', hp: 500, maxHp: 500});
  assert.equal(removeDeployment(state, totem.id).id, totem.id);
  assert.equal(removeDeployment(state, totem.id), null);
  deploy(state, {kind: 'brand', sourceId: 'gem:storm-brand'});
  advanceDeployments(state, 2);
  const removed = setDeploymentTarget(state, 14);
  assert.equal(removed.length, 1);
  assert.equal(state.targetAt, 14);
  assert.deepEqual(state.instances, []);
  assert.equal(validateDeployments(state), true);
  assert.throws(() => setDeploymentTarget(state, 13), /不能倒退/);
});

test('game deployment state follows the encounter clock and round-trips online/offline', () => {
  const online = createGame('witch', 842);
  online.running = true;
  advanceGame(online, 0.25);
  assert.ok(online.enemy);
  Object.assign(online.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
  deploy(online.deployments, {kind:'brand', sourceId:'gem:pob-storm-brand', duration:1.5});
  const offline = structuredClone(online);

  for (let tick = 0; tick < 8; tick++) advanceGame(online, 0.25);
  claimOffline(offline, 2);

  assert.deepEqual(offline.deployments, online.deployments);
  assert.equal(offline.deployments.elapsed, offline.elapsed);
  const restored = deserializeGame(serializeGame(offline));
  assert.deepEqual(restored.deployments, offline.deployments);

  const invalid = structuredClone(offline);
  invalid.deployments.elapsed += 0.25;
  assert.throws(() => deserializeGame(serializeGame(invalid)), /部署状态/);
});

test('game combat clears deployment state when the bound enemy dies', () => {
  const state = createGame('witch', 843);
  state.running = true;
  advanceGame(state, 0.25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1, maxHp:1, damage:0, interval:10});
  deploy(state.deployments, {kind:'trap', sourceId:'gem:pob-fire-trap', duration:10});
  const instanceId = state.equipment.weapon.sockets.gemIds[0];
  gemRuntimeFor(state, instanceId).actionTimer = 100;
  state.mana = getStats(state).manaCap;
  advanceGame(state, 0.25);

  assert.equal(state.kills, 1);
  assert.equal(state.enemy, null);
  assert.deepEqual(state.deployments.instances, []);
  assert.equal(state.deployments.targetAt, null);
});
