import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

function encounter(withMeatShield, seed) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  prepareSupportSockets(state, withMeatShield ? 1 : 0);
  const summon=createGemInstance(state,'summon',{level:20});
  const socketed=perform(state,'gem-socket',{slot:state.socketSlot,index:0,id:summon.id});
  assert.ok(socketed.ok,socketed.message);
  assert.ok(perform(state, 'skill', {skillId:'summon'}).ok);
  if (withMeatShield) {
    const linked=perform(state,'support',{id:'meat-shield'});
    assert.ok(linked.ok,linked.message);
    const supportInstance=Object.values(state.gemInstances).find(instance=>instance.definitionId==='meat-shield');
    supportInstance.level=20;
  }
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10, isBoss:false});
  advanceGame(state, 6);
  assert.ok(state.allies.units.length > 0, 'the selected summon skill should create allied units');
  state.enemy.damage = 80;
  state.enemy.interval = 10;
  state.enemyTimer = state.enemy.interval - .25;
  return state;
}

function resolveSwing(state) {
  advanceGame(state, .25);
}

test('嘲讽期间敌人攻击召唤物，嘲讽到期后恢复攻击玩家', () => {
  const state = encounter(false, 38001);
  const target = state.allies.units[0];
  state.enemy.tauntUntil = state.elapsed + 3;
  const playerHp = state.playerHp;
  const minionHp = target.hp;

  resolveSwing(state);

  assert.equal(state.playerHp, playerHp);
  assert.ok(target.hp < minionHp);
  assert.equal(state.lastWound.minionTarget, target.id);
  assert.equal(state.allies.lastAllyHit?.event, 'damaged');

  state.enemy.tauntUntil = state.elapsed;
  state.enemyTimer = state.enemy.interval - .25;
  const playerHpBeforeExpiredSwing = state.playerHp;
  resolveSwing(state);
  assert.ok(state.playerHp < playerHpBeforeExpiredSwing);
  assert.equal(state.lastWound.minionTarget, undefined);
});

test('肉盾的防御姿态会让敌人优先攻击存活召唤物', () => {
  const state = encounter(true, 38002);
  const target = state.allies.units[0];
  const stats = getStats(state);
  assert.equal(stats.minionSupport.meatShield.defensive, true);
  assert.ok(state.enemy.tauntUntil > state.elapsed, 'minion hits should apply the PoB 20% taunt chance');
  state.enemy.hp = state.enemy.maxHp = 9e8;
  assert.equal(deserializeGame(serializeGame(state)).enemy.tauntUntil, state.enemy.tauntUntil,
    'the taunt expiry should survive save and reload');
  // The taunting minion is the forced target, whichever unit procced it.
  const tauntTarget = state.allies.units.find(unit => unit.id === state.enemy.threat.taunt.id);
  assert.ok(tauntTarget, 'meat shield taunt records its source unit');
  const playerHp = state.playerHp;
  const minionHp = tauntTarget.hp;

  resolveSwing(state);

  assert.equal(state.playerHp, playerHp);
  assert.ok(tauntTarget.hp < minionHp || !state.allies.units.includes(tauntTarget));
  assert.equal(state.lastWound.minionTarget, tauntTarget.id);
  assert.ok(state.allies.lastAllyHit?.event === 'damaged' || state.allies.lastAllyHit?.event === 'death');
});

test('嘲讽目标死亡后会从队伍移除，后续攻击回到玩家', () => {
  const state = encounter(false, 38004);
  const target = state.allies.units[0];
  state.allies.units = [target];
  target.hp = 1;
  state.enemy.damage = 10000;
  state.enemy.tauntUntil = state.elapsed + 3;
  state.stunTimer = 10;

  resolveSwing(state);

  assert.deepEqual(state.allies.units, []);
  assert.equal(state.allies.lastAllyHit?.event, 'death');
  assert.equal(state.lastWound.minionTarget, target.id);

  state.enemyTimer = state.enemy.interval - .25;
  const playerHp = state.playerHp;
  resolveSwing(state);
  assert.ok(state.playerHp < playerHp);
  assert.equal(state.lastWound.minionTarget, undefined);
});

test('没有嘲讽或肉盾防御姿态时，敌人按仇恨攻击玩家且不波及队伍', () => {
  const state = encounter(false, 38003);
  const target = state.allies.units[0];
  const playerHp = state.playerHp;
  const minionHp = target.hp;

  resolveSwing(state);

  assert.ok(state.playerHp < playerHp);
  assert.equal(target.hp, minionHp, 'damage lands only on the chosen target');
  assert.equal(state.lastWound.minionTarget, undefined);
});
