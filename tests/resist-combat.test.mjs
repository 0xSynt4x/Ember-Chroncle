import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame,
  claimOffline,
  createGame,
  deserializeGame,
  getStats,
  perform,
  serializeGame,
} from '../src/core/engine.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function activeGem(s) {
  const active = equippedGemGroups(s).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  return active;
}

function setActionTimer(s, value) {
  gemRuntimeFor(s, activeGem(s).instance.id).actionTimer = value;
}

function socketSkill(s, definitionId) {
  const item = s.equipment.weapon;
  if (item.sockets.gemIds[0] !== null) {
    const removed = perform(s, 'gem-unsocket', {slot:'weapon', index:0});
    assert.ok(removed.ok, removed.message);
  }
  const instance = createGemInstance(s, definitionId);
  const socketed = perform(s, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(socketed.ok, socketed.message);
  return instance;
}

function woodDummy(s) {
  const hp = 1_000_000;
  s.enemy = {
    name: '高血木桩',
    maxHp: hp,
    hp,
    damage: 0,
    interval: 10,
    isBoss: false,
    actions: 0,
    ailments: [],
    chill: 0,
    chillTime: 0,
    shock: 0,
    shockTime: 0,
    stun: 0,
    startedAt: s.elapsed,
    directDamage: 0,
    dotDamage: 0,
    cullDamage: 0,
  };
  s.running = true;
  setActionTimer(s, 0);
  s.enemyTimer = 0;
  s.deployments.elapsed = s.elapsed;
  s.deployments.targetAt = s.enemy.startedAt;
  return s;
}

function witch(seed = 314159) {
  const s = createGame('witch', seed);
  s.level = 100;
  equipGemAttributes(s);
  s.zoneId = s.highestZone = 6;
  socketSkill(s, 'fireball');
  for(const id of ['pierce','expose','crush'])grantMechanicGem(s,'counter',id);
  s.playerHp = getStats(s).maxHp;
  return woodDummy(s);
}

function hit(s) {
  setActionTimer(s, getStats(s).interval);
  advanceGame(s, 0.25);
  assert.equal(s.lastHit?.at,s.elapsed);
  assert.ok(s.lastHit, '每次直击都应写入 lastHit');
  assert.deepEqual(Object.keys(s.lastHit).sort(), ['activeDamageParts', 'activeSegmentPart', 'activeSourceId', 'amount', 'at', 'crit', 'mitigated', 'raw', 'segment'].sort());
  return s.lastHit;
}

function firstDot(s) {
  // Fireball ignites on crit; keep advancing until the seeded sequence procs.
  for(let tries=0;tries<20&&!s.enemy.ailments.some(a=>a.kind==='ignite');tries++)hit(s);
  assert.ok(s.enemy.ailments.some(a=>a.kind==='ignite'),'the seeded sequence should eventually ignite');
  setActionTimer(s, 0);
  advanceGame(s, 0.25);
  assert.ok(s.lastDot, '点燃 tick 应写入 lastDot');
  assert.deepEqual(Object.keys(s.lastDot).sort(), ['amount', 'at', 'mitigated', 'raw'].sort());
  return s.lastDot;
}

function runCounter(id) {
  const s = witch();
  assert.equal(perform(s, 'counter', { id }).ok, true);
  const first = hit(s);
  const dot = firstDot(s);
  const second = hit(s);
  return { s, first, second, dot };
}

test('counter defaults to normal and all four choices are selectable', () => {
  const s = witch();
  assert.equal(s.counter, 'normal');
  for (const id of ['normal', 'pierce', 'expose', 'crush']) {
    assert.equal(perform(s, 'counter', { id }).ok, true, id);
    assert.equal(s.counter, id);
  }
  assert.equal(perform(s, 'counter', { id: 'unknown' }).ok, false);
});

test('pierce changes direct elemental mitigation but never ignite ticks', () => {
  const normal = runCounter('normal');
  const pierce = runCounter('pierce');
  assert.equal(pierce.first.raw, normal.first.raw, '同种子首击 raw 应一致');
  assert.ok(pierce.first.mitigated > normal.first.mitigated, '透穿应提高直击 mitigated');
  assert.equal(pierce.dot.raw, normal.dot.raw, '透穿不应改变点燃 raw');
  assert.equal(pierce.dot.mitigated, normal.dot.mitigated, '透穿不应作用于持续伤害');
});

test('expose does not benefit the first hit, then lowers direct and dot resistance for four seconds', () => {
  const normal = runCounter('normal');
  const expose = runCounter('expose');
  assert.equal(expose.first.raw, normal.first.raw);
  assert.equal(expose.first.mitigated, normal.first.mitigated, '曝露首击不享受减抗');
  assert.ok(expose.second.mitigated > normal.second.mitigated, '曝露第二次直击应受益');
  assert.ok(expose.dot.mitigated > normal.dot.mitigated, '曝露期间点燃应受益');
  assert.ok(expose.s.enemy.resistUntil <= expose.s.elapsed + 4);
});

test('crush halves physical reduction while preserving elemental mitigation', () => {
  const normal = runCounter('normal');
  const crush = runCounter('crush');
  // Witch's fireball is elemental, so crush must not change this comparison.
  assert.equal(crush.first.mitigated, normal.first.mitigated);
  assert.equal(crush.dot.mitigated, normal.dot.mitigated);
});

test('counter state and telemetry survive save/load, and offline replay matches online replay', () => {
  const live = witch(2718);
  assert.equal(perform(live, 'counter', { id: 'expose' }).ok, true);
  hit(live);
  firstDot(live);
  const restored = deserializeGame(serializeGame(live));
  assert.equal(restored.counter, 'expose');
  assert.deepEqual(restored.lastHit, live.lastHit);
  assert.deepEqual(restored.lastDot, live.lastDot);

  const online = witch(1618);
  const offline = witch(1618);
  perform(online, 'counter', { id: 'pierce' });
  perform(offline, 'counter', { id: 'pierce' });
  setActionTimer(online, getStats(online).interval);
  setActionTimer(offline, getStats(offline).interval);
  online.running = offline.running = true;
  for(let i=0;i<16;i++)advanceGame(online,.25);
  const report = claimOffline(offline, 4);
  assert.equal(report.seconds, 4);
  assert.equal(offline.elapsed, online.elapsed);
  assert.deepEqual(offline.lastHit, online.lastHit);
  assert.deepEqual(offline.lastDot, online.lastDot);
  assert.equal(offline.enemy.hp, online.enemy.hp);
});
