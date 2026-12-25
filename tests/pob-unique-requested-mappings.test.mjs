import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {paySkillCost} from '../src/combat/survival.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {SKILLS} from '../src/core/data.mjs';

function definition(english) {
  const result = POB_UNIQUES.find(item => item.english === english);
  assert.ok(result, english);
  return result;
}

function equipUnique(english, roll = 0, classId = 'scion') {
  const state = createGame(classId, 931);
  state.level = 100;
  equipGemAttributes(state);
  state.equipment.ring1.suffixes.push(makePobMod(state.equipment.ring1, 'Strength9', () => .99999));
  const def = definition(english);
  const slot = def.slot === 'ring' ? 'ring1' : def.slot;
  const item = generateItem(state, 100, 'unique', slot, def.weaponType, def.id);
  state.inventory.push(item);
  const result = perform(state, 'equip', {id:item.id, slot});
  assert.ok(result.ok, result.message);
  // Unique rolls are applied by generateItem with the game RNG. Reapply the
  // requested deterministic roll so range assertions stay independent of it.
  item.uniqueValues = def.lines.map(line => line.ranges.map(range =>
    range.min + (range.max - range.min) * roll));
  return {state, item, def};
}

function installActiveSkill(state, definitionId) {
  for (const group of equippedGemGroups(state)) {
    for (const active of group.active) {
      if (!active.instance) continue;
      const removed = perform(state, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
      assert.ok(removed.ok, removed.message);
    }
  }
  const body = generateItem(state, 100, 'normal', 'body');
  body.sockets = createSocketLayout(['白'], [[0]]);
  state.equipment.body = body;
  const instance = createGemInstance(state, definitionId);
  const placed = perform(state, 'gem-socket', {slot:'body', index:0, id:instance.id});
  assert.ok(placed.ok, placed.message);
}

function combatState(english, roll = 0) {
  const {state, item, def} = equipUnique(english, roll);
  const weaponType = state.equipment.weapon?.weaponType;
  // The scion starter (Cyclone) is a discarded movement gem; pick any
  // available attack that supports the equipped weapon instead.
  const skill = SKILLS.find(candidate => candidate.id === state.skillId && candidate.weapons.includes(weaponType) && isGemAvailable(candidate.id))
    ?? SKILLS.find(candidate => candidate.tags.includes('攻击') && candidate.weapons.includes(weaponType) && isGemAvailable(candidate.id));
  assert.ok(skill, `no active attack supports ${weaponType}`);
  installActiveSkill(state, skill.id);
  state.skillId = skill.id;
  state.running = true;
  state.autoFlask = false;
  state.enemy = {name:'传奇词缀测试目标',hp:1e8,maxHp:1e8,damage:0,interval:10,isBoss:false,actions:0,
    ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  state.enemyTimer = 9.75;
  setActiveActionTimer(state, 100);
  return {state, item, def};
}

function setActiveActionTimer(state, value) {
  const active = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  gemRuntimeFor(state, active.instance.id).actionTimer = value;
}

function readyActiveGem(state) {
  setActiveActionTimer(state, getStats(state).interval);
}

test('requested PoB unique lines preserve source text, mappings, ranges and Stormwall availability', () => {
  const cases = [
    ["Kongor's Undying Rage", '25% chance to double Stun Duration', 'doubleStunDurationChance', [], .25],
    ["Replica Kongor's Undying Rage", '25% chance to double Stun Duration', 'doubleStunDurationChance', [], .25],
    ['The Bringer of Rain', '20% chance to gain an Endurance Charge when you Block', 'enduranceChargeOnBlock', [], .20],
    ['Lochtonial Caress', '(10-15)% chance to gain a Power, Frenzy or Endurance Charge on Kill', 'randomChargeOnKillChance', [{min:10,max:15,step:1}], .10],
    ['Cane of Unravelling', 'Gain a Power Charge after Spending a total of 200 Mana', 'powerChargeOnManaSpent', [], 1],
    ["Replica Ungil's Gauche", 'Chill Attackers for 4 seconds on Block', 'chillAttackersOnBlockChance', [], 1],
    ['The Stormwall', '(30-40)% chance to Chill Attackers for 4 seconds on Block', 'chillAttackersOnBlockChance', [{min:30,max:40,step:1}], .30],
  ];

  for (const [english, text, key, ranges, expected] of cases) {
    const def = definition(english);
    const line = def.lines.find(candidate => candidate.text === text);
    assert.ok(line, `${english}: ${text}`);
    assert.equal(line.mapped, true, `${english}: ${text}`);
    assert.deepEqual(line.keys, [key], english);
    assert.deepEqual(line.ranges, ranges, english);
    const {state, item} = equipUnique(english, 0);
    const stats = getStats(state);
    assert.equal(stats[key], expected, english);
    assert.ok(pobUniqueLines(item).some(candidate => candidate.original === text && candidate.mapped), english);
  }

  const lochtonial = definition('Lochtonial Caress');
  const lochtonialLine = lochtonial.lines.find(line => line.text.includes('Power, Frenzy or Endurance'));
  assert.equal(lochtonialLine.scale, .01);
  assert.equal(getStats(equipUnique('Lochtonial Caress', 0).state).randomChargeOnKillChance, .10);
  assert.equal(getStats(equipUnique('Lochtonial Caress', 1).state).randomChargeOnKillChance, .15);

  const stormwall = definition('The Stormwall');
  assert.equal(stormwall.restricted, true);
  assert.ok(stormwall.restrictions.includes('No longer obtainable'));
  assert.equal(stormwall.lines.find(line => line.text.includes('Shock Attackers')).mapped, false);
  assert.equal(getStats(equipUnique('The Stormwall', 1).state).chillAttackersOnBlockChance, .40);
});

test('requested unique mappings reach their existing block and stun consumers', () => {
  const kongor = combatState("Kongor's Undying Rage", 0);
  assert.equal(getStats(kongor.state).doubleStunDurationChance, .25);

  const rain = combatState('The Bringer of Rain', 0);
  const enabled = perform(rain.state, 'orb', {id:'retain'});
  assert.ok(enabled.ok, enabled.message);
  let blocked;
  for (let seed = 10000; seed <= 10500 && !blocked; seed++) {
    const attempt = structuredClone(rain.state);
    attempt.seed = seed;
    advanceGame(attempt, .25);
    if ((attempt.lastWound?.physicalBlock || attempt.lastWound?.spellBlock) &&
        attempt.charges.stacks.endurance.length) blocked = attempt;
  }
  assert.ok(blocked, 'Bringer of Rain should reach the existing block event');
  assert.equal(getStats(rain.state).enduranceChargeOnBlock, .20);
  assert.equal(blocked.charges.stacks.endurance.length, 1);
});

test('requested unique mappings reach the existing stun, kill, mana and chill consumers', () => {
  const kongor = combatState("Kongor's Undying Rage", 0);
  const kongorStats = getStats(kongor.state);
  kongor.state.enemy.maxHp = kongorStats.typedDamage * 8;
  kongor.state.enemy.hp = kongor.state.enemy.maxHp * .8;
  readyActiveGem(kongor.state);
  const baseStun = .35 * (1 + kongorStats.stunDuration);
  let doubled;
  for (let seed = 1; seed <= 500 && !doubled; seed++) {
    const attempt = structuredClone(kongor.state);
    attempt.seed = seed;
    advanceGame(attempt, .25);
    if (attempt.enemy?.stun > 0 && Math.abs(attempt.enemy.stun - baseStun * 2) < 1e-8) doubled = attempt;
  }
  assert.ok(doubled, 'Kongor should reach the existing double stun duration roll');

  const lochtonial = combatState('Lochtonial Caress', 0);
  const enabled = perform(lochtonial.state, 'orb', {id:'retain'});
  assert.ok(enabled.ok, enabled.message);
  lochtonial.state.enemy.hp = 1;
  lochtonial.state.enemy.maxHp = 1;
  readyActiveGem(lochtonial.state);
  let kill;
  for (let seed = 1; seed <= 1000 && !kill; seed++) {
    const attempt = structuredClone(lochtonial.state);
    attempt.seed = seed;
    advanceGame(attempt, .25);
    if (attempt.kills === 1 && attempt.charges.stats.generated > 0) kill = attempt;
  }
  assert.ok(kill, 'Lochtonial Caress should reach the existing random charge on kill roll');
  assert.equal(kill.charges.stacks.frenzy.length + kill.charges.stacks.power.length + kill.charges.stacks.endurance.length, 1);

  const cane = equipUnique('Cane of Unravelling', 0);
  const caneEnabled = perform(cane.state, 'orb', {id:'retain'});
  assert.ok(caneEnabled.ok, caneEnabled.message);
  cane.state.mana = 1000;
  assert.equal(paySkillCost(cane.state, {manaCost:199}, 'mana'), true);
  assert.equal(cane.state.charges.manaSpent, 199);
  assert.equal(paySkillCost(cane.state, {manaCost:2}, 'mana'), true);
  assert.equal(cane.state.charges.manaSpent, 1);
  assert.equal(cane.state.charges.stacks.power.length, 1);

  const replica = combatState("Replica Ungil's Gauche", 0);
  const offhand = generateItem(replica.state, 100, 'normal', 'weapon', 'dagger');
  replica.state.inventory.push(offhand);
  const offhandResult = perform(replica.state, 'equip', {id:offhand.id, slot:'offhand'});
  assert.ok(offhandResult.ok, offhandResult.message);
  readyActiveGem(replica.state);
  let chilled;
  for (let seed = 10000; seed <= 10500 && !chilled; seed++) {
    const attempt = structuredClone(replica.state);
    attempt.seed = seed;
    advanceGame(attempt, .25);
    if (attempt.lastWound?.physicalBlock && attempt.enemy?.chillTime === 4) chilled = attempt;
  }
  assert.ok(chilled, 'Replica Ungil\'s Gauche should reach the existing chill on block consumer');
});
