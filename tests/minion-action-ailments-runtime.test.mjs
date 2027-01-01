import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports, prepareSupportSockets} from './support-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const STEP = .25;
const ENEMY_HP = 1e9;

function character(skillId, supports = [], seed = 61561) {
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
  const selected = perform(state, 'skill', {skillId});
  assert.ok(selected.ok, selected.message);
  if (supports.length) {
    prepareSupportSockets(state, supports.length);
    for (const id of supports) {
      createGemInstance(state, id, {level:20});
      const result = perform(state, 'support', {id});
      assert.ok(result.ok, id + ': ' + result.message);
    }
  }
  assert.equal(getStats(state).gemLayout.mainActive, true);
  return state;
}

function startEncounter(state) {
  if(state.skillId==='summon-zombie'){
    // Raised zombies consume corpses. The current boundary provides them
    // only while Desecrate is actually socketed on this character.
    const helmet=generateItem(state,1,'normal','helmet');
    helmet.sockets=socketLayoutWithMainLink(['白']);state.inventory.push(helmet);
    assert.ok(perform(state,'equip',{id:helmet.id,slot:'helmet'}).ok);
    const desecrate=createGemInstance(state,'pob-desecrate',{level:1});
    assert.ok(perform(state,'gem-socket',{slot:'helmet',index:0,id:desecrate.id}).ok);
  }
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.autoFlask = false;
  state.running = true;
  advanceGame(state, STEP);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:ENEMY_HP, maxHp:ENEMY_HP, damage:0, interval:10});
}

function advanceUntil(state, predicate, label, seconds = 60) {
  const deadline = state.elapsed + seconds;
  while (!predicate(state) && state.elapsed < deadline) advanceGame(state, STEP);
  assert.ok(predicate(state), label + ' should happen during automatic combat');
}

function findAilment(state, kind) {
  return state.enemy?.ailments?.find(ailment => ailment.kind === kind);
}

test('基础僵尸新建后可存取档，并在阵亡后自动补召', () => {
  const state = character('summon-zombie', [], 61560);
  startEncounter(state);
  advanceUntil(state, current => current.allies.units.length > 0, 'the base zombie should be summoned');
  const initialCount = state.allies.units.length;
  assert.doesNotThrow(() => deserializeGame(serializeGame(state)));

  state.allies.units[0].hp = 0;
  advanceGame(state, 8);
  assert.ok(state.allies.units.length >= initialCount,
    'automatic summoning should refill the army after a zombie dies');
  const loaded = deserializeGame(serializeGame(state));
  assert.ok(loaded.allies.units.length >= initialCount,
    'the replenished zombies should remain valid after save and reload');
});

test('PoE Chance to Poison applies poison from a linked zombie attack', () => {
  const state = character('summon-zombie');
  const supportId = 'pob-support-chance-to-poison';
  createGemInstance(state, supportId, {level:20});
  linkSupports(state, [supportId]);
  assert.ok(supportBonuses(state, getStats(state)).poisonChance > 0);
  startEncounter(state);
  advanceUntil(state, current => findAilment(current, 'poison'), 'zombie poison');
  const poison = findAilment(state, 'poison');
  assert.ok(poison.rate > 0);
  assert.ok(state.allies.units.some(unit => unit.id === poison.sourceUnitId));
});

test('夺魂镰的 PoB 攻击流血几率和伤害在自动战斗中生效', () => {
  const state = character('summon-reaper', [], 61562);
  startEncounter(state);
  advanceUntil(state, current => findAilment(current, 'bleed'), 'PoB Reaper bleed chance should create a bleed');
  const bleed = findAilment(state, 'bleed');
  assert.ok(bleed.rate > 0);
  assert.equal(bleed.sourceUnitId, state.allies.units.find(unit => unit.family === 'summon-reaper').id);
  const loaded = deserializeGame(serializeGame(state));
  const before = loaded.enemy.hp;
  advanceGame(loaded, 1);
  assert.ok(loaded.enemy.hp < before, 'the loaded Reaper bleed should keep damaging its target');
});

test('Skeletons of Mages chills the encounter with its cold projectile and retains the chill on reload', () => {
  const state = character('summon-skeletons-mages');
  startEncounter(state);
  advanceUntil(state, current => current.enemy.chillTime > 0, 'cold projectile chill');
  assert.equal(state.allies.lastAllyHit.actionId, 'SkeletonMinionProjectileCold');
  assert.ok(state.enemy.chill > 0);
  assert.equal(deserializeGame(serializeGame(state)).enemy.chillTime, state.enemy.chillTime);
});
