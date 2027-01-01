import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports} from './support-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const STEP = .25;
const ENEMY_HP = 1e12;

function character(skillId, supports = [], seed = 61541) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  createGemInstance(state, skillId, {level:20});
  const skill = SKILLS.find(candidate => candidate.id === skillId);
  assert.ok(skill, 'missing skill ' + skillId);
  if (!skill.weapons.includes(state.equipment.weapon?.weaponType)) {
    const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
    state.inventory.push(weapon);
    const equipped = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
    assert.ok(equipped.ok, equipped.message);
  }
  assert.ok(perform(state, 'skill', {skillId}).ok);
  if (supports.length) {
    for (const id of supports) createGemInstance(state, id, {level:20});
    linkSupports(state, supports);
  }
  assert.equal(getStats(state).gemLayout.mainActive, true);
  const helmet=generateItem(state,1,'normal','helmet');
  helmet.sockets=createSocketLayout(['白'],[[0]]);
  state.equipment.helmet=helmet;
  const desecrate=createGemInstance(state,'pob-desecrate');
  assert.ok(perform(state,'gem-socket',{slot:'helmet',index:0,id:desecrate.id}).ok);
  return state;
}

function startEncounter(state) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.autoFlask = false;
  state.running = true;
  advanceGame(state, STEP);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:ENEMY_HP, maxHp:ENEMY_HP, damage:0, interval:100});
}

function run(skillId, supports, seconds = 12, seed = 61541) {
  const state = character(skillId, supports, seed);
  startEncounter(state);
  advanceGame(state, seconds);
  assert.ok(state.allies.hits>0,'the summoned army must actually attack');
  return state;
}

test('PoB Minion Damage support increases automatic zombie action damage', () => {
  const baseline = run('summon-zombie', []);
  const supported = run('summon-zombie', ['pob-support-minion-damage']);
  assert.ok(supported.allies.damage > baseline.allies.damage * 1.15,
    'Minion Damage should modify each zombie action through the linked support instance');
});

test('Added Fire and Added Cold modify the linked zombie hit and cold contact chills', () => {
  const base = run('summon-zombie', [], 6);
  const fire = run('summon-zombie', ['pob-support-added-fire-damage'], 6);
  const cold = run('summon-zombie', ['pob-support-added-cold-damage'], 6);
  assert.ok(fire.allies.damage > base.allies.damage);
  assert.ok(cold.allies.damage > base.allies.damage);
  assert.ok(cold.enemy.chillTime > 0);
});

test('Melee Physical and Brutality scale zombie hits while Controlled Destruction scales mage spells', () => {
  for (const [skill, support] of [
    ['summon-zombie','pob-support-melee-physical-damage'],
    ['summon-zombie','pob-support-brutality'],
    ['summon-skeletons-mages','pob-support-controlled-destruction'],
  ]) {
    const base = run(skill, [], 6).allies;
    const linked = run(skill, [support], 6).allies;
    assert.ok(linked.damage / linked.hits > base.damage / base.hits, support);
  }
});

test('Skeletons of Mages gains damage on its projectile spells from Minion Damage', () => {
  const base = run('summon-skeletons-mages', [], 6);
  const supported = run('summon-skeletons-mages', ['pob-support-minion-damage'], 6);
  assert.ok(base.allies.hits > 0);
  assert.equal(base.allies.hits, supported.allies.hits);
  assert.ok(supported.allies.damage > base.allies.damage);
});

test('Raging Spirit of Enormity ignites on guaranteed critical hits and keeps its critical multiplier', () => {
  const state = run('summon-raging-spirit-enormity', [], 4);
  const unit = state.allies.units[0];
  assert.equal(unit.actorRules.guaranteedCrit, true);
  assert.equal(unit.actorRules.criticalStrikeMultiplierBonusPct, 78);
  assert.ok(state.enemy.ailments.some(effect => effect.kind === 'ignite' && effect.sourceUnitId === unit.id && effect.rate > 0));
});
