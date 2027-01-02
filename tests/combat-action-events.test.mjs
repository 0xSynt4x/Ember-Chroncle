import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform,
  serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {tickAllies, woundAlly} from '../src/combat/allies.mjs';

function fixture(ids = ['fireball']) {
  const s = createGame('witch', 10021);
  s.level = 100;
  equipGemAttributes(s);
  s.equipment.weapon.sockets = createSocketLayout(ids.map(() => '白'),
    [ids.map((_, index) => index)]);
  const gems = ids.map((definitionId, index) => {
    const gem = createGemInstance(s, definitionId, {level:20});
    const result = perform(s, 'gem-socket', {slot:'weapon', index, id:gem.id});
    assert.ok(result.ok, result.message);
    return gem;
  });
  s.running = true;
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10,
    monsterMods:[]});
  s.enemy.pack.lastHp = 1e9;
  return {s, gems, runtime:gemRuntimeFor(s, gems[0].id)};
}

function cast({s, runtime}) {
  runtime.actionTimer = getStats(s).interval;
  runtime.cooldownRemaining = 0;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  assert.ok(s.lastPlayerAction, 'a paid player use publishes an action');
}

test('one paid cast publishes one action even when it settles repeated hits', () => {
  const f = fixture(['fireball', 'pob-support-spell-echo']);
  const previousSeq = f.s.lastPlayerAction?.seq || 0;
  const previousDamageSeq = f.s.damageFloatSeq || 0;
  cast(f);
  const {s, gems} = f;
  const action = s.lastPlayerAction;
  assert.equal(action.seq, previousSeq + 1);
  assert.equal(action.at, s.elapsed);
  assert.equal(action.skillId, 'fireball');
  assert.equal(action.instanceId, gems[0].id);
  assert.ok(action.tags.includes('法术'));
  assert.ok(action.interval > 0);
  assert.ok(s.damageFloatEvents.filter(event =>
    event.seq > previousDamageSeq && event.kind === 'direct').length > 1,
  'the cast really settles multiple hit events');
});

test('enemy DoT damage keeps its numbers without inventing a player action', () => {
  const {s, runtime} = fixture();
  runtime.cooldownRemaining = 100;
  s.enemy.ailments = [{kind:'poison', rate:10, remaining:3}];
  const previous = s.lastPlayerAction;
  const previousDamageSeq = s.damageFloatSeq || 0;
  advanceGame(s, .5);
  assert.ok(s.damageFloatEvents.some(event =>
    event.seq > previousDamageSeq && event.kind === 'dot'));
  assert.equal(s.lastPlayerAction, previous);
});

test('brand activation, orb timers and delayed blade hits do not repeat the player cast action', () => {
  for (const id of ['pob-storm-brand', 'pob-orb-of-storms', 'pob-blade-vortex']) {
    const f = fixture([id]);
    cast(f);
    const {s, runtime} = f;
    const previous = s.lastPlayerAction;
    const hp = s.enemy.hp;
    runtime.cooldownRemaining = 100;
    runtime.actionTimer = 0;
    advanceGame(s, 2);
    assert.ok(s.enemy.hp < hp, id + ' continues dealing damage');
    assert.equal(s.lastPlayerAction, previous, id + ' does not recast');
  }
});

test('damage-triggered spells do not impersonate a player cast action', () => {
  const {s, gems} = fixture(['fireball', 'pob-support-cast-when-damage-taken']);
  s.enemy.damage = 2000;
  s.enemy.interval = 1;
  const hp = s.enemy.hp;
  const previous = s.lastPlayerAction;
  for (let i = 0; i < 15; i++) {
    s.playerHp = getStats(s).maxHp;
    s.mana = getStats(s).manaCap;
    advanceGame(s, 1);
  }
  assert.ok(s.triggerReadyAt?.[gems[0].id] > 0);
  assert.ok(s.enemy.hp < hp, 'the triggered spell really deals damage');
  assert.equal(s.lastPlayerAction, previous);
});

test('summoned units attack on their own clock without another player action', () => {
  const f = fixture(['summon']);
  cast(f);
  const {s, runtime} = f;
  assert.ok(s.allies.units.length > 0);
  const previous = s.lastPlayerAction;
  const hits = s.allies.hits;
  runtime.cooldownRemaining = 100;
  s.stunTimer = 60;
  advanceGame(s, 3);
  assert.ok(s.allies.hits > hits, 'the summoned units really attack');
  assert.equal(s.lastPlayerAction, previous);
});

test('a summoned unit being hit does not publish its own attack', () => {
  const f = fixture(['summon']);
  cast(f);
  const {s} = f, unit = s.allies.units[0];
  const previous = unit.lastAttackAt;
  s.elapsed += .25;
  woundAlly(s, getStats(s), 10, unit);
  assert.equal(unit.lastHitAt, s.elapsed, 'the unit really takes a hit');
  assert.equal(unit.lastAttackAt, previous, 'incoming damage is not an attack use');
});

test('a real minion use with zero damage still advances its attack timestamp', () => {
  const f = fixture(['summon']);
  cast(f);
  const {s} = f, unit = s.allies.units[0];
  s.elapsed += .25;
  unit.travel = 0;
  unit.targetAt = s.enemy.startedAt;
  unit.timer = unit.interval;
  const hp = s.enemy.hp;
  // Skeletons deal physical damage here. The real Sidhebreath rule
  // suppresses it without suppressing their action clock.
  tickAllies(s, {...getStats(s), minionDealNoNonCold:true}, () => {});
  assert.equal(s.enemy.hp, hp);
  assert.equal(unit.lastAttackAt, s.elapsed);
});

test('summon attack timestamps retain valid current values and reject future values on load', () => {
  const f = fixture(['summon']);
  cast(f);
  advanceGame(f.s, 2);
  const unit = f.s.allies.units[0];
  assert.ok(Number.isFinite(unit.lastAttackAt));
  const raw = JSON.parse(serializeGame(f.s));
  const restored = deserializeGame(JSON.stringify(raw));
  assert.equal(restored.allies.units[0].lastAttackAt, unit.lastAttackAt);
  raw.allies.units[0].lastAttackAt = raw.elapsed + 1;
  assert.throws(() => deserializeGame(JSON.stringify(raw)), /随从|图腾/);
});

test('a missed player attack still publishes its real use', () => {
  const s = createGame('warrior', 10022);
  s.zoneId = s.highestZone = 50;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10,
    monsterMods:[]});
  s.enemy.pack.lastHp = 1e9;
  let missed = false;
  for (let i = 0; i < 100 && !missed; i++) {
    const previousSeq = s.lastPlayerAction?.seq || 0;
    advanceGame(s, .25);
    if ((s.lastPlayerAction?.seq || 0) > previousSeq
        && s.lastHit?.at !== s.elapsed) missed = true;
  }
  assert.ok(missed, 'a real missed attack is visible without HP loss');
});

test('enemy action comes from its attack clock even with zero damage and hidden numbers', () => {
  const {s, runtime} = fixture();
  runtime.cooldownRemaining = 100;
  s.damageFloatMode = 'hidden';
  s.enemyTimer = s.enemy.interval;
  const enemy = s.enemy;
  advanceGame(s, .25);
  assert.equal(s.lastEnemyAction.enemy, enemy);
  assert.equal(s.lastEnemyAction.at, s.elapsed);
  const previous = s.lastEnemyAction;
  s.enemy.ailments = [{kind:'poison', rate:10, remaining:3}];
  advanceGame(s, .5);
  assert.equal(s.lastEnemyAction, previous, 'DoT does not advance the attack event');
});

test('visual action events are omitted from saves and discarded on load', () => {
  const s = createGame('ranger', 10023);
  s.running = true;
  advanceGame(s, 2);
  assert.ok(s.lastPlayerAction);
  const saved = serializeGame(s);
  const raw = JSON.parse(saved);
  assert.equal(Object.hasOwn(raw, 'lastPlayerAction'), false);
  assert.equal(Object.hasOwn(raw, 'lastEnemyAction'), false);
  raw.lastPlayerAction = {seq:99, at:raw.elapsed};
  raw.lastEnemyAction = {seq:99, at:raw.elapsed, enemy:{}};
  const restored = deserializeGame(JSON.stringify(raw));
  assert.equal(Object.hasOwn(restored, 'lastPlayerAction'), false);
  assert.equal(Object.hasOwn(restored, 'lastEnemyAction'), false);
});
