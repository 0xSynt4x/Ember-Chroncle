import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {tickAllies, woundAlly} from '../src/combat/allies.mjs';
import {enemyDefense} from '../src/combat/defense.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {MINION_ACTION_DATA} from '../src/data/minion-action-data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const STEP = 0.25;
const ENEMY_HP = 1e12;

function character(skillId, seed = 28431) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);

  const skill = SKILLS.find(candidate => candidate.id === skillId);
  assert.ok(skill, 'missing skill ' + skillId);
  if (!skill.weapons.includes(state.equipment.weapon?.weaponType)) {
    const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
    state.inventory.push(weapon);
    const equipped = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
    assert.ok(equipped.ok, equipped.message);
  }

  socketGem(state, skillId);
  assert.equal(getStats(state).gemLayout.mainActive, true);
  return state;
}

function ensureLinkedSockets(state, count) {
  const item = state.equipment.weapon;
  const indexes = Array.from({length:count}, (_, index) => index);
  const linkedGroup = item.sockets?.linkGroups?.find(group => indexes.every(index => group.includes(index)));
  if (linkedGroup) return;
  const existing = [...(item.sockets?.gemIds ?? [])];
  const socketCount = Math.max(count, existing.length);
  item.sockets = createSocketLayout(Array(socketCount).fill('白'), [
    Array.from({length:socketCount}, (_, index) => index),
  ]);
  for (let index = 0; index < existing.length; index++) {
    if (existing[index] === null) continue;
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:existing[index]});
    assert.ok(result.ok, result.message);
  }
}

function socketGem(state, id, {index = 0, level = 20, quality = 0} = {}) {
  ensureLinkedSockets(state, index + 1);
  const instance = createGemInstance(state, id, {level, quality});
  const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
  assert.ok(result.ok, id + ': ' + result.message);
  if (SKILLS.find(skill => skill.id === id)?.effects?.minion) {
    state.allies.mode = 'minion';
    state.allies.sourceSkillId = id;
    state.allies.targetAt = state.enemy?.startedAt ?? null;
    state.allies.ready = state.elapsed;
    state.allies.castReadyAt = state.elapsed;
  }
  return instance;
}

function addSupport(state, id, quality = 0) {
  const emptyIndex = state.equipment.weapon.sockets.gemIds.findIndex(instanceId => instanceId === null);
  const index = emptyIndex < 0 ? state.equipment.weapon.sockets.gemIds.length : emptyIndex;
  socketGem(state, id, {index, quality});
}

function startEncounter(state) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, STEP);
  assert.ok(state.enemy);
  setEnemy(state, ENEMY_HP);
}

function setEnemy(state, hp) {
  if (!state.enemy) advanceGame(state, STEP);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {
    hp, maxHp:hp, damage:0, interval:100,
    isBoss:false, rarity:'normal', foe:null,
  });
}

function advanceUntil(state, predicate, message, seconds = 40) {
  const deadline = state.elapsed + seconds;
  while (!predicate(state) && state.elapsed < deadline) advanceGame(state, STEP);
  assert.ok(predicate(state), message);
}

function nextUnitHit(state, unitId, seconds = 30) {
  const unit = state.allies.units.find(candidate => candidate.id === unitId);
  assert.ok(unit, 'the tracked minion must remain alive');
  const previousAt = unit.lastHitAt;
  advanceUntil(state, current => {
    const currentUnit = current.allies.units.find(candidate => candidate.id === unitId);
    return currentUnit?.lastHitAt !== null && currentUnit?.lastHitAt !== previousAt &&
      current.allies.lastAllyHit?.id === unitId && current.allies.lastAllyHit.event === 'hit';
  }, 'the tracked minion should land another hit', seconds);
  return state.allies.lastAllyHit;
}

function killNextEnemy(state, seconds = 15) {
  const kills = state.kills;
  const deadline = state.elapsed + seconds;
  while (state.kills === kills && state.elapsed < deadline) {
    if (!state.enemy) advanceGame(state, STEP);
    if (!state.enemy) continue;
    setEnemy(state, 1);
    advanceGame(state, STEP);
  }
  assert.ok(state.kills > kills, 'the automatic build should kill the target');
}

test('召唤生物伤害辅助提高自动召唤单位的真实命中', () => {
  const control = character('summon-zombie', 28432);
  const supported = character('summon-zombie', 28432);
  addSupport(supported, 'minion-damage');
  startEncounter(control);
  startEncounter(supported);
  // Armour mitigation is nonlinear in hit size; zero it so the ratio
  // isolates the support multiplier.
  control.enemy.armour = 0;
  supported.enemy.armour = 0;

  advanceGame(control, 8);
  advanceGame(supported, 8);
  assert.ok(control.allies.hits > 0);
  assert.ok(supported.allies.hits > 0);
  assert.ok(Math.abs(supported.allies.damage / control.allies.damage - 1.39) < 0.02,
    'level-20 Minion Damage should apply its 39% More multiplier to minion hits');
});

test('元素军团召唤物命中后实际降低对应敌人抗性', () => {
  const state = character('summon-flame-golem', 28433);
  addSupport(state, 'elemental-army');
  startEncounter(state);
  state.enemy.rarity = 'rare';
  const before = enemyDefense(state, state.enemy, getStats(state)).resistance.fire;

  advanceUntil(state, current => current.allies.units.some(unit => unit.kind === 'golem') &&
    current.allies.units.some(unit => unit.lastHitAt !== null),
  'the supported fire golem should land an elemental hit');

  assert.equal(state.enemy.minionExposureType, 'fire');
  assert.ok(state.enemy.minionExposedUntil > state.elapsed);
  const after = enemyDefense(state, state.enemy, getStats(state)).resistance.fire;
  assert.ok(Math.abs((before - after) - 0.1) < 1e-9,
    '100% PoB exposure should lower fire resistance by 10 percentage points');
});

test('召唤幻灵辅助对稀有敌人的命中可以触发幻灵', () => {
  const state = character('fireball', 28434);
  addSupport(state, 'summon-phantasm');
  startEncounter(state);
  state.enemy.rarity = 'rare';

  advanceUntil(state, current => current.allies.units.some(unit => unit.family === 'support-phantasm'),
    'a supported hit should roll the imported 20% rare-enemy phantasm chance', 40);
  assert.ok(state.allies.units.some(unit => unit.family === 'support-phantasm'));
});

test('每只活动幻灵都给召唤法术增加 PoB 物理附加伤害', () => {
  const state = character('summon-flame-golem', 28435);
  addSupport(state, 'summon-phantasm');
  startEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.kind === 'golem'),
    'the supported golem should be summoned');
  const golem = state.allies.units.find(unit => unit.kind === 'golem');
  const firstHit = nextUnitHit(state, golem.id);

  for (let attempt = 0; attempt < 25 &&
      state.allies.units.filter(unit => unit.family === 'support-phantasm').length < 2; attempt++) {
    killNextEnemy(state);
    for (const phantom of state.allies.units.filter(unit => unit.family === 'support-phantasm')) {
      phantom.attackMode = 'none';
      phantom.damageScale = 0;
    }
  }
  const phantasmCount = state.allies.units.filter(unit => unit.family === 'support-phantasm').length;
  assert.ok(phantasmCount >= 2, 'the imported kill chance should create two phantasms within the fixture window');

  setEnemy(state, ENEMY_HP);
  const laterHit = nextUnitHit(state, golem.id);
  const bonuses = getStats(state).minionSupport.phantasm;
  const action = MINION_ACTION_DATA[laterHit.actionId];
  const damageEffectiveness = action.levelRows[0].damageEffectiveness || 1;
  const expectedAddedDamage = (bonuses.physicalDamageMinPerActive + bonuses.physicalDamageMaxPerActive) *
    0.5 * phantasmCount * damageEffectiveness;
  assert.ok(Math.abs((laterHit.damage - firstHit.damage) - expectedAddedDamage) < expectedAddedDamage * 0.1,
    'physical added damage should use PoB values and the action damage effectiveness for every active phantasm');
});

test('鲜肉的狂怒在有效期间降低近战召唤物承受的物理伤害', () => {
  const control = character('summon-zombie', 28436);
  const supported = character('summon-zombie', 28436);
  addSupport(supported, 'fresh-meat');
  startEncounter(control);
  startEncounter(supported);
  advanceUntil(control, current => current.allies.units.length > 0, 'control zombies should be present');
  advanceUntil(supported, current => current.allies.units.length > 0, 'Fresh Meat zombies should be present');
  const controlUnit = control.allies.units[0];
  const supportedUnit = supported.allies.units[0];
  assert.ok(supportedUnit.frenzyUntil > supported.elapsed, 'Fresh Meat should still be active on the new zombie');

  const controlHp = controlUnit.hp;
  const supportedHp = supportedUnit.hp;
  woundAlly(control, getStats(control), 100, controlUnit);
  woundAlly(supported, getStats(supported), 100, supportedUnit);
  const controlLoss = controlHp - controlUnit.hp;
  const supportedLoss = supportedHp - supportedUnit.hp;
  assert.ok(supportedLoss < controlLoss,
    'Fresh Meat adrenaline should reduce physical damage taken while active');
});

test('饲育狂暴命中会赋予全队限时增伤和攻击速度', () => {
  const state = character('summon-zombie', 28437);
  addSupport(state, 'feeding-frenzy');
  startEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.feedingFrenzyUntil > current.elapsed),
    'a minion hit should trigger the PoB Feeding Frenzy buff', 40);

  const unit = state.allies.units.find(candidate => candidate.feedingFrenzyUntil > state.elapsed);
  assert.ok(unit);
  const timer = unit.timer;
  advanceGame(state, STEP);
  assert.ok(unit.timer > timer,
    'the active frenzy should advance the minion attack clock');
  assert.ok(unit.feedingFrenzyUntil >= state.elapsed,
    'the timed buff should remain active for the imported duration');
});

test('炼狱军团真实燃烧召唤物并对敌人造成火焰持续伤害', () => {
  const state = character('summon-zombie', 28438);
  addSupport(state, 'infernal-legion');
  startEncounter(state);
  advanceUntil(state, current => current.allies.units.length > 0, 'Infernal Legion zombies should be present');
  const unit = state.allies.units[0];
  const hp = unit.hp;
  advanceGame(state, 1.5);

  assert.ok(unit.hp < hp, 'Infernal Legion should burn its supported minion');
  assert.ok(state.enemy.dotDamage > 0, 'Infernal Legion should deal its area fire damage over time');
});

test('元素军团增伤会作用于炼狱军团的火焰持续伤害', () => {
  const infernalOnly = character('summon-zombie', 28444);
  const combined = character('summon-zombie', 28444);
  addSupport(infernalOnly, 'infernal-legion');
  addSupport(combined, 'infernal-legion');
  addSupport(combined, 'elemental-army');
  startEncounter(infernalOnly);
  startEncounter(combined);
  advanceUntil(infernalOnly, current => current.allies.units.length > 0, 'Infernal Legion zombies should be present');
  advanceUntil(combined, current => current.allies.units.length > 0, 'Elemental Army zombies should be present');
  const fireDamage = [];
  const damagePcts = [];
  for (const state of [infernalOnly, combined]) {
    damagePcts.push(getStats(state).minionSupport.damagePct);
    const unit = state.allies.units[0];
    state.allies.units = [unit];
    unit.travel = 0;
    unit.retarget = false;
    unit.timer = 0;
    unit.interval = 100;
    let damage = 0;
    tickAllies(state, getStats(state), (enemy, kind, amount) => {
      if (kind === 'dot') damage += amount;
    });
    fireDamage.push(damage);
  }
  assert.ok(fireDamage[0] > 0);
  // The infernal-only fixture keeps a matching socket colour (+10 quality,
  // +5% minion damage); adding the third socket rebuilds the layout white.
  const expectedRatio = 1.19 * (1 + damagePcts[1]) / (1 + damagePcts[0]);
  assert.ok(Math.abs(fireDamage[1] / fireDamage[0] - expectedRatio) < 1e-9,
    'the level 20 Elemental Army more multiplier should scale Infernal Legion fire damage');
});

test('肉盾辅助降低自动召唤单位实际承受的伤害', () => {
  const control = character('summon-zombie', 28439);
  const supported = character('summon-zombie', 28439);
  addSupport(supported, 'meat-shield');
  startEncounter(control);
  startEncounter(supported);
  advanceUntil(control, current => current.allies.units.length > 0, 'control zombies should be present');
  advanceUntil(supported, current => current.allies.units.length > 0, 'Meat Shield zombies should be present');
  const controlUnit = control.allies.units[0];
  const supportedUnit = supported.allies.units[0];
  const controlHp = controlUnit.hp;
  const supportedHp = supportedUnit.hp;

  woundAlly(control, getStats(control), 100, controlUnit);
  woundAlly(supported, getStats(supported), 100, supportedUnit);
  const controlLoss = controlHp - controlUnit.hp;
  const supportedLoss = supportedHp - supportedUnit.hp;
  assert.ok(Math.abs(supportedLoss / controlLoss - 0.76) < 0.02,
    'level-20 Meat Shield should reduce minion damage taken by 24% at zero quality');
});
