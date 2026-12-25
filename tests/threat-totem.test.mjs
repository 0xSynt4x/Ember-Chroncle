import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {
  BASE_WEIGHTS, addDamageThreat, applyTaunt, chooseEnemyTarget, decayThreat, liveTaunt,
} from '../src/combat/threat.mjs';
import {totemActorLevel, totemMaxLife} from '../src/skills/trigger-totem-rules.mjs';

const candidates = () => [
  {kind: 'minion', id: 1, baseWeight: BASE_WEIGHTS.minionMelee},
  {kind: 'totem', id: 2, baseWeight: BASE_WEIGHTS.totem},
  {kind: 'player', id: null, baseWeight: BASE_WEIGHTS.player},
];

test('没有嘲讽时敌人打仇恨最高者，伤害产生仇恨', () => {
  const enemy = {maxHp: 1000};
  assert.equal(chooseEnemyTarget(enemy, candidates(), 0).kind, 'player',
    'base weights make the player the default focus');
  addDamageThreat(enemy, {kind: 'totem', id: 2}, 400);
  assert.equal(chooseEnemyTarget(enemy, candidates(), 0).kind, 'totem',
    'a totem dealing 40% of the life bar out-threats the player base weight');
  addDamageThreat(enemy, {kind: 'player'}, 400);
  assert.equal(chooseEnemyTarget(enemy, candidates(), 0).kind, 'player');
  decayThreat(enemy, 100);
  assert.equal(chooseEnemyTarget(enemy, candidates(), 0).kind, 'player',
    'threat decays back to base weights');
});

test('嘲讽强制目标、先到先得、来源消失即失效', () => {
  const enemy = {maxHp: 1000};
  addDamageThreat(enemy, {kind: 'player'}, 900);
  assert.equal(applyTaunt(enemy, {kind: 'totem', id: 2}, 10), true);
  assert.equal(chooseEnemyTarget(enemy, candidates(), 10).kind, 'totem',
    'taunt overrides threat');
  assert.equal(applyTaunt(enemy, {kind: 'minion', id: 1}, 11), false,
    'a later taunt cannot overwrite the first');
  assert.equal(applyTaunt(enemy, {kind: 'totem', id: 2}, 12), true,
    'the holder refreshes its own taunt');
  assert.equal(liveTaunt(enemy, 14).until, 15);
  assert.equal(chooseEnemyTarget(enemy, candidates().filter(c => c.kind !== 'totem'), 14).kind,
    'player', 'taunt ends when its source is gone');
  assert.equal(enemy.threat.taunt, null);
  assert.equal(applyTaunt(enemy, {kind: 'minion', id: 1}, 20), true);
  assert.equal(liveTaunt(enemy, 23), null, 'taunt lasts 3 seconds');
});

test('图腾生命按宝石等级 actor 等级与 totem_life_+% 计算', () => {
  assert.equal(totemActorLevel({definitionId: 'pob-decoy-totem', level: 20}), 70);
  assert.equal(totemActorLevel({definitionId: 'pob-decoy-totem', level: 1}), 4);
  assert.equal(totemActorLevel({
    definitionId: 'pob-fireball', level: 20,
    supportId: 'pob-support-spell-totem', supportLevel: 20,
  }), 70);
  const fullLife = 10000;
  // Level 70 player, level 20 Decoy Totem: 0.3 * 1.76 of full life.
  assert.equal(totemMaxLife({
    definitionId: 'pob-decoy-totem', level: 20, fullLife, playerLevel: 70,
  }), Math.round(fullLife * 0.3 * 1.76));
  // Quality is more totem life for Decoy Totem.
  assert.equal(totemMaxLife({
    definitionId: 'pob-decoy-totem', level: 20, quality: 20, fullLife, playerLevel: 70,
  }), Math.round(fullLife * 0.3 * 1.76 * 1.2));
  // A level 1 gem on a level 70 character is fragile, as in the original.
  assert.ok(totemMaxLife({
    definitionId: 'pob-decoy-totem', level: 1, fullLife, playerLevel: 70,
  }) < fullLife * 0.01);
  // Increased totem life from gear/passives stacks with the gem row.
  assert.equal(totemMaxLife({
    definitionId: 'pob-decoy-totem', level: 20, fullLife, playerLevel: 70, increasedPct: 0.5,
  }), Math.round(fullLife * 0.3 * (1.76 + 0.5)));
});

function castDecoy() {
  const state = createGame('scion', 4243);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const instance = createGemInstance(state, 'pob-decoy-totem', {level: 20});
  assert.ok(perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id}).ok);
  const before = getStats(state);
  state.running = true;
  state.mana = before.manaCap;
  state.playerHp = before.maxHp;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 100, interval: 1});
  gemRuntimeFor(state, instance.id).actionTimer = 100;
  advanceGame(state, .25);
  const deployment = state.deployments.instances.find(entry => entry.kind === 'totem');
  assert.ok(deployment, 'decoy totem deploys');
  assert.ok(deployment.hp > 0 && deployment.hp === deployment.maxHp, 'totem has a life pool');
  return {state, instance, deployment};
}

function enemySwing(state) {
  state.enemyTimer = state.enemy.interval - .25;
  advanceGame(state, .25);
}

test('诱饵图腾强制敌人打它，玩家不承伤，图腾掉血', () => {
  const {state, deployment} = castDecoy();
  assert.equal(getStats(state).decoyTotemActive, undefined,
    'the old damage-scaling approximation is gone');
  assert.equal(state.enemy.threat.taunt.kind, 'totem');
  const playerHp = state.playerHp;
  const totemHp = deployment.hp;
  enemySwing(state);
  assert.equal(state.playerHp, playerHp, 'player takes no damage while the decoy lives');
  assert.ok(deployment.hp < totemHp, 'the swing lands on the totem life pool');
  assert.equal(state.lastWound.totemTarget, deployment.id);
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.deployments.instances.find(entry => entry.id === deployment.id).hp,
    deployment.hp, 'totem hp survives save and load');
  assert.equal(restored.enemy.threat.taunt.kind, 'totem', 'taunt survives save and load');
});

test('图腾被打死后移除，嘲讽结束，敌人回到玩家', () => {
  const {state, deployment} = castDecoy();
  deployment.hp = 1;
  state.enemy.damage = 100000;
  enemySwing(state);
  assert.ok(!state.deployments.instances.some(entry => entry.id === deployment.id),
    'dead totem is removed');
  assert.equal(state.enemy.threat.taunt, null, 'taunt ends with the totem');
  assert.ok(!state.activeEffects.some(effect => effect.definitionId === 'pob-decoy-totem'),
    'the decoy effect ends with the totem');
  const playerHp = state.playerHp;
  for (let swing = 0; swing < 20 && state.playerHp === playerHp; swing++) enemySwing(state);
  assert.ok(state.playerHp < playerHp, 'the enemy attacks the player again');
});
