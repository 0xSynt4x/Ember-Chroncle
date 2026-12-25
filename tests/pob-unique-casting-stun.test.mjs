import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {applyPobUnique, POB_UNIQUES, pobUniqueLines, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const reload = state => deserializeGame(serializeGame(state));

function act(state, type, payload) {
  const result = perform(state, type, payload);
  assert.ok(result.ok, `${type}: ${result.message}`);
}

function installSkillGroup(state, skillId, supports = []) {
  for (const group of equippedGemGroups(state)) {
    for (const active of group.active) {
      if (!active.instance) continue;
      act(state, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
    }
  }
  const body = generateItem(state, 100, 'normal', 'body');
  const count = supports.length + 1;
  body.sockets = createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length:count}, (_, index) => index)],
  );
  state.equipment.body = body;
  const instances = [
    createGemInstance(state, skillId, {level:20}),
    ...supports.map(id => createGemInstance(state, id, {level:20})),
  ];
  for (const [index, instance] of instances.entries()) {
    act(state, 'gem-socket', {slot:'body', index, id:instance.id});
  }
  return instances[0];
}

function setActiveActionTimer(state, value) {
  const active = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'an equipped active gem instance is required');
  gemRuntimeFor(state, active.instance.id).actionTimer = value;
}

function encounter(classId='witch', skillId='fireball') {
  const state = createGame(classId, 871);
  state.level = 100;
  equipGemAttributes(state);
  const definition = POB_UNIQUES.find(item => item.english === 'Sandstorm Visage');
  assert.ok(definition);
  const helmet = generateItem(state, 100, 'unique', definition.slot, definition.weaponType, definition.id);
  applyPobUnique(helmet, definition.id, () => 1);
  helmet.drop = false;
  state.inventory.push(helmet);
  act(state, 'equip', {id:helmet.id});
  installSkillGroup(state, skillId);
  assert.ok(equippedGemGroups(state).flatMap(group => group.active)
    .some(member => member.definition.id === skillId));
  const stats = getStats(state);
  assert.equal(stats.gemLayout.mainActive, true);
  assert.equal(stats.castingStunAvoidance, 1);
  assert.equal(stats.stunAvoidance, 0);
  state.playerHp = stats.maxHp;
  state.mana = stats.manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e8,maxHp:1e8,interval:10,damage:0});
  return state;
}

function prepareHit(state) {
  const stats = getStats(state);
  state.seed = 20000;
  state.playerHp = stats.maxHp;
  state.enemy.damage = stats.maxHp * .22;
  state.enemyTimer = state.enemy.interval - .25;
}

function takeStunningHit(state) {
  prepareHit(state);
  advanceGame(state, .25);
  assert.ok(state.lastWound?.mitigated > 0);
  assert.ok(state.stunTimer > .25);
}

test('Sandstorm Visage 保留全部 PoB 词条并提供 100% 施法中断防护', () => {
  const state = encounter();
  const helmet = state.equipment.helmet;
  const definition = POB_UNIQUES.find(item => item.id === helmet.uniqueId);
  assert.deepEqual(definition.lines.map(line => line.text), [
    '(8-10)% increased Cast Speed',
    '(200-250)% increased Energy Shield',
    'Ignore Stuns while Casting',
    'Base Spell Critical Strike Chance of Spells is equal to that of Main Hand Weapon',
    'Cannot deal Critical Strikes with Attacks',
  ]);
  const line = pobUniqueLines(helmet).find(entry => entry.original === 'Ignore Stuns while Casting');
  assert.equal(line.mapped, true);
  assert.equal(line.text, '施法时忽略晕眩');
  assert.deepEqual(pobUniqueStats(helmet, state), {
    local:{energyShieldPct:2.5},
    global:{castSpeed:.1,castingStunAvoidance:1,critChance:.02},
  });
  assert.equal(getStats(reload(state)).castingStunAvoidance, 1);
  act(state, 'unequip', {id:helmet.id});
  assert.equal(getStats(state).castingStunAvoidance || 0, 0);
});

test('Sandstorm Visage 让真正进行中的自动法术在晕眩结束前完成', () => {
  const state = encounter();
  const control = structuredClone(state);
  act(control, 'unequip', {id:control.equipment.helmet.id});
  for (const candidate of [state, control]) {
    // The hit arrives one fixed combat step before the funded cast completes.
    setActiveActionTimer(candidate, getStats(candidate).interval - .49);
    const before = candidate.actionCount;
    takeStunningHit(candidate);
    assert.equal(candidate.actionCount, before);
  }
  assert.equal(state.recent.uninterruptedCast, state.elapsed);
  assert.equal(control.recent.uninterruptedCast, undefined);
  const before = state.actionCount;
  const controlBefore = control.actionCount;
  advanceGame(state, .25);
  advanceGame(control, .25);
  assert.ok(state.stunTimer > 0);
  assert.ok(control.stunTimer > 0);
  assert.equal(state.actionCount, before + 1);
  assert.equal(control.actionCount, controlBefore);
  assert.equal(state.lastHit.at, state.elapsed);
  assert.equal(state.recent.uninterruptedCast, undefined);
});

test('Sandstorm Visage 的施法防护仍让自动攻击按现有晕眩规则暂停', () => {
  const state = encounter('duelist', 'cleave');
  setActiveActionTimer(state, getStats(state).interval - .49);
  const before = state.actionCount;
  takeStunningHit(state);
  assert.equal(state.recent.uninterruptedCast, undefined);
  advanceGame(state, .25);
  assert.ok(state.stunTimer > 0);
  assert.equal(state.actionCount, before);
  advanceGame(state, .25);
  assert.equal(state.stunTimer, 0);
  assert.equal(state.actionCount, before + 1);
});

test('Sandstorm Visage 在缺蓝而无法施法时保留原有晕眩停顿', () => {
  const state = encounter();
  installSkillGroup(state, 'fireball', ['echo','faster-casting','crit-damage']);
  const stats = getStats(state);
  assert.equal(stats.castingStunAvoidance, 1);
  assert.ok(stats.manaRegen / 4 < stats.manaCost);
  state.mana = 0;
  setActiveActionTimer(state, stats.interval);
  const before = state.actionCount;
  takeStunningHit(state);
  assert.equal(state.recent.uninterruptedCast, undefined);
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.stunTimer > 0);
  assert.equal(state.actionCount, before);
});

test('Sandstorm Visage 的施法受击与完成在存读档及在线离线推进中一致', () => {
  const state = encounter();
  setActiveActionTimer(state, getStats(state).interval - .49);
  prepareHit(state);
  const away = reload(state);
  advanceGame(state, .25);
  claimOffline(away, .25);
  assert.equal(state.recent.uninterruptedCast, state.elapsed);
  assert.equal(away.recent.uninterruptedCast, state.recent.uninterruptedCast);
  assert.equal(away.stunTimer, state.stunTimer);
  assert.equal(away.playerHp, state.playerHp);
  assert.equal(away.barrier, state.barrier);
  assert.equal(away.seed, state.seed);
  assert.deepEqual(away.enemy, state.enemy);
  const resumed = reload(state);
  assert.equal(resumed.recent.uninterruptedCast, state.recent.uninterruptedCast);
  assert.equal(resumed.equipment.helmet.uniqueId, state.equipment.helmet.uniqueId);
  assert.equal(getStats(resumed).castingStunAvoidance, 1);
  const before = state.actionCount;
  advanceGame(state, .25);
  advanceGame(resumed, .25);
  claimOffline(away, .25);
  for (const candidate of [state, resumed, away]) {
    assert.equal(candidate.actionCount, before + 1);
    assert.ok(candidate.stunTimer > 0);
    assert.equal(candidate.recent.uninterruptedCast, undefined);
    assert.equal(candidate.playerHp, state.playerHp);
    assert.equal(candidate.mana, state.mana);
    assert.equal(candidate.seed, state.seed);
    assert.deepEqual(candidate.enemy, state.enemy);
    assert.deepEqual(candidate.lastHit, state.lastHit);
  }
});
