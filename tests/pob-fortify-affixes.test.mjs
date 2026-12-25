import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod,pobMod,pobModStats} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const stunMods = [
  ['FortifyOnMeleeStunInfluence1','Melee Hits which Stun have (8-12)% chance to Fortify',.08,.12,'Heavy Belt','crusader'],
  ['FortifyOnMeleeStunUber1','Melee Hits which Stun have (8-12)% chance to Fortify',.08,.12,'Heavy Belt','elder'],
  ['GainFortifyOnStunChanceUber1','Melee Hits which Stun have (10-20)% chance to Fortify',.1,.2,'Driftwood Club','shaper'],
];

function addFortifyAffix(state, id) {
  const [, , , , baseName, influence] = stunMods.find(entry => entry[0] === id);
  const base = ITEM_BASES.find(entry => entry.english === baseName);
  assert.ok(base, baseName);
  const item = generateItem(state, 100, 'normal', base.slot, base.weaponType);
  applyBase(item, base, () => 0);
  item.rarity = 'rare';
  item.influences = [influence];
  const affix = makePobMod(item, id, () => .5);
  assert.ok(affix, id);
  item[pobMod(id).side].push(affix);
  state.inventory.push(item);
  const equipped = perform(state, 'equip', {id:item.id,slot:item.slot});
  assert.ok(equipped.ok, equipped.message);
  return item;
}

function activeGem(state) {
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  return active;
}

function setActionTimer(state,value) {
  gemRuntimeFor(state,activeGem(state).instance.id).actionTimer=value;
}

function ensureActiveGem(state, instance) {
  if (equippedGemGroups(state).some(group => group.active.length)) return;
  const definitionId = state.skillId ?? instance?.definitionId;
  const activeInstance = instance?.definitionId === definitionId
    ? instance
    : createGemInstance(state, definitionId);
  assert.ok(activeInstance, 'expected the selected active gem instance');
  const weapon = state.equipment.weapon;
  weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const result = perform(state, 'gem-socket', {slot:'weapon', index:0, id:activeInstance.id});
  assert.ok(result.ok, result.message);
}

function combatState({id, skillId='cleave', stacks=0, timer=0}) {
  const state = createGame(skillId === 'cleave' ? 'warrior' : 'witch', 419);
  state.level = 100;
  equipGemAttributes(state);
  const removed=perform(state,'gem-unsocket',{slot:'weapon',index:0});
  assert.ok(removed.ok,removed.message);
  const instance=createGemInstance(state,skillId);
  const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(socketed.ok,socketed.message);
  addFortifyAffix(state, id);
  ensureActiveGem(state, instance);
  state.running = true;
  setActionTimer(state,0);
  state.enemyTimer = 0;
  advanceGame(state, .25);
  // Stun needs one hit >= 10% of enemy max life. Panel damage no longer
  // tracks hit size (a club cleave hits far below it), so measure a trial
  // hit on a clone and size the dummy from that instead.
  if (skillId === 'cleave') {
    state.enemy.hp = state.enemy.maxHp = 1e9;
    state.enemy.damage = 0;
    state.enemy.interval = 10;
    state.enemyTimer = 0;
    setActionTimer(state, getStats(state).interval - .25);
    const trial = structuredClone(state);
    advanceGame(trial, .25);
    assert.ok(trial.lastHit?.mitigated > 0, 'trial cleave should land');
    state.enemy.hp = state.enemy.maxHp = trial.lastHit.mitigated * 2;
  } else {
    state.enemy.hp = state.enemy.maxHp = 1e9;
  }
  state.enemy.damage = 0;
  state.enemy.interval = 10;
  state.enemy.actions = 0;
  state.enemy.ailments = [];
  state.enemyTimer = 0;
  setActionTimer(state,getStats(state).interval-.25);
  state.fortifyStacks = stacks;
  state.fortifyTimer = timer;
  return state;
}

function tryAttack(state, seed) {
  const attempt = structuredClone(state);
  attempt.seed = seed;
  advanceGame(attempt, .25);
  return attempt;
}

function findTrigger(state, initialStacks) {
  for (let seed = 1; seed <= 2000; seed++) {
    const attempt = tryAttack(state, seed);
    if (attempt.fortifyStacks > initialStacks) return attempt;
  }
  assert.fail('No successful melee stun proc found in deterministic seed range');
}

test('三条 PoB 词缀映射各自准确的护体触发概率', () => {
  for (const [id, line, min, max] of stunMods) {
    const state = createGame('warrior', 418);
    state.level = 100;
    equipGemAttributes(state);
    const item = addFortifyAffix(state, id);
    const affix = item[pobMod(id).side].find(entry => entry.id === id);
    const definition = pobMod(id);
    const chance = pobModStats(affix).global.fortifyOnMeleeStunChance;
    assert.equal(definition.mapped, true, id);
    assert.deepEqual(definition.lines, [line], id);
    assert.ok(chance >= min && chance <= max, id + ' chance ' + chance);
    assert.equal(getStats(state).fortifyOnMeleeStunChance, chance);
  }
});

test('成功的近战击晕触发时加一层、刷新统一六秒计时并在20层封顶', () => {
  const state = combatState({id:'FortifyOnMeleeStunInfluence1',stacks:19,timer:2});
  const triggered = findTrigger(state, 19);
  assert.equal(triggered.fortifyStacks, 20);
  assert.equal(triggered.fortifyTimer, 6);
  assert.ok(triggered.enemy.hp > 0, 'the hit must stun a living enemy');
  assert.ok(triggered.recent.stunEnemy !== undefined);
});

test('法术命中不会触发近战击晕护体词缀', () => {
  const state = combatState({id:'FortifyOnMeleeStunInfluence1',skillId:'fireball'});
  state.seed = 77;
  advanceGame(state, .25);
  assert.equal(state.fortifyStacks, 0);
  assert.equal(state.fortifyTimer, 0);
});

test('护体层数按每层1%降低击中伤害，统一计时到期时全部清除', () => {
  const fortified = createGame('witch', 421);
  fortified.level = 100;
  stateReady(fortified);
  const control = structuredClone(fortified);
  fortified.fortifyStacks = 5;
  fortified.fortifyTimer = 6;
  for (const state of [fortified,control]) {
    state.enemy.hp = state.enemy.maxHp = 1e9;
    state.enemy.damage = 100;
    state.enemy.interval = .25;
    state.enemyTimer = .25;
    setActionTimer(state,100);
  }
  let withStacks,withoutStacks;
  for (let seed = 1; seed <= 2000; seed++) {
    withStacks = tryIncoming(fortified, seed);
    withoutStacks = tryIncoming(control, seed);
    if (withStacks.lastWound && withoutStacks.lastWound) break;
  }
  assert.ok(withStacks.lastWound && withoutStacks.lastWound);
  assert.ok(Math.abs(withStacks.lastWound.mitigated / withoutStacks.lastWound.mitigated - .95) < 1e-9);

  const expiring = structuredClone(fortified);
  expiring.fortifyStacks = 5;
  expiring.fortifyTimer = .25;
  expiring.enemy.damage = 0;
  expiring.enemy.interval = 10;
  expiring.enemyTimer = 10;
  setActionTimer(expiring,100);
  advanceGame(expiring, .25);
  assert.equal(expiring.fortifyTimer, 0);
  assert.equal(expiring.fortifyStacks, 0);
});

test('护体层数及剩余时间存档后在线与离线结算一致', () => {
  const triggered = findTrigger(combatState({id:'GainFortifyOnStunChanceUber1'}), 0);
  const restored = deserializeGame(serializeGame(triggered));
  assert.equal(restored.fortifyStacks, 1);
  assert.equal(restored.fortifyTimer, 6);
  const online = structuredClone(restored);
  const offline = structuredClone(restored);
  advanceGame(online, 2);
  claimOffline(offline, 2);
  for (const key of ['elapsed','seed','fortifyStacks','fortifyTimer','enemy']) assert.deepEqual(offline[key], online[key], key);
});

function stateReady(state) {
  state.running = true;
  setActionTimer(state,0);
  state.enemyTimer = 100;
  advanceGame(state, .25);
  state.enemyTimer = 0;
}

function tryIncoming(state, seed) {
  const attempt = structuredClone(state);
  attempt.seed = seed;
  advanceGame(attempt, .25);
  return attempt;
}
