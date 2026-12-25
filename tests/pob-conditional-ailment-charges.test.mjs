import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {createCharges, fillCharges, rollChargeEvent} from '../src/combat/charges.mjs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {tickUtility, utilityHit} from '../src/combat/combat-utility.mjs';

const reload = state => deserializeGame(serializeGame(state));

function act(state, type, payload) {
  const result = perform(state, type, payload);
  assert.ok(result.ok, `${type}: ${result.message}`);
}

function activeGem(state) {
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  return active.instance;
}

function encounter(uniqueName, skillId, seed = 871) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  const def = POB_UNIQUES.find(row => row.english === uniqueName);
  assert.ok(def, uniqueName);
  const item = generateItem(state, 100, 'unique', def.slot, def.weaponType, def.id);
  state.inventory.push(item);
  act(state, 'equip', {id:item.id});
  const activeSkillId=skillId ?? (uniqueName === "Death's Hand" ? 'heavy' : 'cleave');
  const body=generateItem(state,1,'normal','body');
  body.sockets=socketLayoutWithMainLink(['白']);
  state.inventory.push(body);
  act(state,'equip',{id:body.id,slot:'body'});
  const main=createGemInstance(state,activeSkillId,{level:20});
  act(state,'gem-socket',{slot:'body',index:0,id:main.id});
  gemRuntimeFor(state,main.id).actionTimer=0;
  act(state, 'orb', {id:'retain'});
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e8,maxHp:1e8,interval:10,damage:0});
  state.enemyTimer = 10;
  return state;
}

function hit(state, seed) {
  state.seed = seed;
  gemRuntimeFor(state,activeGem(state).id).actionTimer = getStats(state).interval;
  advanceGame(state, .25);
  assert.equal(state.lastHit?.at, state.elapsed, `seed ${seed} did not produce a hit`);
}

test('only the three requested PoB unique lines map to their conditional charge sources', () => {
  const expected = [
    ["Death's Hand", '30% chance to gain a Power Charge when you Stun', 'powerChargeOnStun', .01, '眩晕敌人时有 30% 几率获得暴击球'],
    ["Oro's Sacrifice", 'Gain a Frenzy Charge if an Attack Ignites an Enemy', 'frenzyChargeOnAttackIgnite', 1, '攻击造成点燃时获得狂怒球'],
    ["Replica Oro's Sacrifice", 'Gain an Endurance Charge if an Attack Freezes an Enemy', 'enduranceChargeOnAttackFreeze', 1, '攻击造成冻结时获得耐力球'],
  ];
  for (const [name,text,key,scale,label] of expected) {
    const def = POB_UNIQUES.find(row => row.english === name);
    const line = def?.lines.find(row => row.text === text);
    assert.ok(line, `${name}: ${text}`);
    assert.equal(line.mapped, true, name);
    assert.deepEqual(line.keys, [key], name);
    assert.equal(line.scale, scale, name);
    assert.equal(line.label, label, name);
    const item = generateItem(createGame('scion',42),100,'unique',def.slot,def.weaponType,def.id);
    const shown = pobUniqueLines(item).find(row => row.original === text);
    assert.equal(shown?.mapped,true,name);
    assert.doesNotMatch(shown?.text ?? '',/未生效/,name);
  }
});

test('conditional charge rolls honor the 30% boundary, guaranteed grants, source and cap', () => {
  const powerStats = {powerChargeOnStun:.3};
  const below = createCharges({enabled:true,sources:powerStats});
  rollChargeEvent(below, 'stun', powerStats, () => .299999);
  assert.deepEqual(below.stacks.power, [4]);
  const boundary = createCharges({enabled:true,sources:powerStats});
  rollChargeEvent(boundary, 'stun', powerStats, () => .3);
  assert.deepEqual(boundary.stacks.power, []);

  const guaranteedStats = {frenzyChargeOnAttackIgnite:1,enduranceChargeOnAttackFreeze:1};
  const guaranteed = createCharges({enabled:true,sources:guaranteedStats});
  const noDraw = () => assert.fail('guaranteed, disabled or capped charge must not draw RNG');
  rollChargeEvent(guaranteed, 'attackIgnite', guaranteedStats, noDraw);
  rollChargeEvent(guaranteed, 'attackFreeze', guaranteedStats, noDraw);
  assert.deepEqual(guaranteed.stacks, {frenzy:[4],power:[],endurance:[4]});

  const capped = createCharges({enabled:true,sources:powerStats});
  fillCharges(capped);
  rollChargeEvent(capped, 'stun', powerStats, noDraw);
  assert.equal(capped.stats.generated, 3);
  assert.deepEqual(capped.stacks.power, [4,4,4]);

  const disabled = createCharges();
  rollChargeEvent(disabled, 'stun', powerStats, noDraw);
  assert.equal(disabled.stats.generated, 0);
});

test("Death's Hand grants a power charge only after an actual player stun, with deterministic RNG and save restore", () => {
  const base = encounter("Death's Hand");
  const stats = getStats(base);
  assert.equal(stats.powerChargeOnStun, .3);
  // Size the dummy from a measured trial hit (panel typedDamage no longer
  // tracks hit size): alive after the hit, but the hit clears the stun
  // threshold often enough for both charge outcomes to appear.
  const trial = structuredClone(base);
  hit(trial, 1);
  assert.ok(trial.lastHit?.mitigated > 0, 'trial hit should land');
  const targetHp = trial.lastHit.mitigated * 2.5;
  Object.assign(base.enemy, {hp:targetHp,maxHp:targetHp});
  const outcomes = new Set();
  let procSeed;
  for (let seed = 1; seed <= 240 && outcomes.size < 2; seed++) {
    const state = structuredClone(base);
    hit(state, seed);
    const stunned = state.recent.stunEnemy === state.elapsed;
    const gained = state.charges.stats.generated;
    if (stunned) {
      assert.ok(gained === 0 || gained === 1);
      outcomes.add(gained);
      if (gained === 1 && procSeed === undefined) procSeed = seed;
    } else assert.equal(gained, 0);
  }
  assert.deepEqual(outcomes, new Set([0,1]));

  const first = structuredClone(base), second = structuredClone(base);
  hit(first, procSeed); hit(second, procSeed);
  assert.deepEqual(first.charges, second.charges);
  assert.equal(first.seed, second.seed);
  assert.ok(first.charges.stacks.power.length);
  const restored = reload(first), continued = structuredClone(first);
  advanceGame(restored, .5); advanceGame(continued, .5);
  assert.deepEqual(restored.charges, continued.charges);
  assert.deepEqual(restored.enemy, continued.enemy);
  assert.equal(restored.seed, continued.seed);

  const alreadyStunned = structuredClone(base);
  alreadyStunned.enemy.hp = alreadyStunned.enemy.maxHp = 1e12;
  hit(alreadyStunned, 1);
  assert.notEqual(alreadyStunned.recent.stunEnemy, alreadyStunned.elapsed, 'a low damage hit did not stun');
  assert.equal(alreadyStunned.charges.stats.generated, 0);
});

test('Oro only grants on a new attack ignite; an existing ignite and its DoT ticks do not retrigger it', () => {
  const base = encounter("Oro's Sacrifice");
  assert.ok(getStats(base).ailmentRates.ignite > 0);
  assert.ok(getStats(base).igniteChance >= .2);
  let applied;
  for (let seed = 1; seed <= 160 && !applied; seed++) {
    const state = structuredClone(base);
    hit(state, seed);
    const ignited = state.enemy.ailments.some(ailment => ailment.kind === 'ignite' && ailment.remaining > 0 && ailment.rate > 0);
    assert.equal(state.charges.stats.generated, Number(ignited));
    if (ignited) applied = state;
  }
  assert.ok(applied, 'seeded attacks should produce an ignite');
  const generated = applied.charges.stats.generated;
  const hp = applied.enemy.hp;
  gemRuntimeFor(applied,activeGem(applied).id).actionTimer = 60;
  advanceGame(applied, .75);
  assert.ok(applied.enemy.hp < hp, 'the existing ignite should tick');
  assert.equal(applied.charges.stats.generated, generated, 'DoT ticks are not attack ignite events');

  const existing = encounter("Oro's Sacrifice");
  const body=existing.equipment.body;
  const main=activeGem(existing);
  const support=createGemInstance(existing,'elemental-focus');
  body.sockets=socketLayoutWithMainLink(['白','白']);
  act(existing,'gem-socket',{slot:'body',index:0,id:main.id});
  act(existing,'gem-socket',{slot:'body',index:1,id:support.id});
  existing.enemy.ailments = [{kind:'ignite',rate:10,remaining:5}];
  hit(existing, 23);
  assert.equal(existing.enemy.ailments.filter(ailment => ailment.kind === 'ignite').length, 1);
  assert.equal(existing.charges.stats.generated, 0, 'hitting an already ignited enemy without applying ignite grants nothing');
});

test('Replica Oro grants endurance only when a player attack actually freezes its target', () => {
  const base = encounter("Replica Oro's Sacrifice");
  const stats = getStats(base);
  assert.ok(stats.damageParts.cold > 0);
  assert.ok(stats.freezeChance >= .2);
  let frozen;
  const outcomes = new Set();
  for (let seed = 1; seed <= 160 && (outcomes.size < 2 || !frozen); seed++) {
    const state = structuredClone(base);
    hit(state, seed);
    const applied = state.recent.freezeEnemy === state.elapsed && state.enemy.frozen > 0;
    assert.equal(state.charges.stats.generated, Number(applied));
    outcomes.add(Number(applied));
    if (applied) frozen = state;
  }
  assert.ok(frozen);
  assert.deepEqual(outcomes, new Set([0,1]));

  const spell = encounter("Replica Oro's Sacrifice", 'fireball');
  spell.enemy.frozen = 2;
  hit(spell, 23);
  assert.equal(spell.charges.stats.generated, 0, 'an existing freeze and non-attack hit do not satisfy the attack-freeze condition');
});

test("Death's Hand also sees a real stun from the player retaliation attack", () => {
  const state = encounter("Death's Hand", 'heavy');
  act(state, 'retaliation', {id:'crushingFist'});
  const stats = {...getStats(state),noCrit:true};
  let stunned = false;
  for (const hp of [500,1000,2000,5000,10000,20000,50000,100000,200000]) {
    const copy = structuredClone(state);
    copy.enemy.hp = copy.enemy.maxHp = hp;
    utilityHit(copy, stats, true);
    const rolls = [0,0,0,0,0,0,0,0];
    let index = 0;
    for (let tick = 0; tick < 8 && !copy.utility.casts; tick++) {
      tickUtility(copy, stats, .25, () => rolls[index++] ?? 0, () => {});
    }
    if (copy.enemy.stun > 0) {
      assert.equal(copy.charges.stats.generated, 1);
      stunned = true;
      break;
    }
  }
  assert.ok(stunned, "a successful player retaliation stun should roll Death's Hand");
});

test('replacing the unique weapon replaces only its own conditional charge source', () => {
  const state = encounter("Death's Hand");
  const death = state.equipment.weapon;
  rollChargeEvent(state.charges, 'stun', getStats(state), () => 0);
  assert.deepEqual(state.charges.stacks.power, [4]);
  const oroDef = POB_UNIQUES.find(row => row.english === "Oro's Sacrifice");
  const oro = generateItem(state, 100, 'unique', 'weapon', 'sword', oroDef.id);
  state.inventory.push(oro);
  act(state, 'equip', {id:oro.id,slot:'weapon'});
  const stats = getStats(state);
  assert.equal(stats.powerChargeOnStun || 0, 0);
  assert.equal(stats.frenzyChargeOnAttackIgnite, 1);
  assert.equal(state.charges.sources.powerChargeOnStun, 0);
  assert.equal(state.charges.sources.frenzyChargeOnAttackIgnite, 1);
  assert.equal(state.charges.stacks.power.length, 0);
  assert.ok(state.inventory.some(item => item.id === death.id));
});

test('each unique charge source follows equipment and respects its per-colour cap', () => {
  const cases = [
    ["Death's Hand",'stun','power'],
    ["Oro's Sacrifice",'attackIgnite','frenzy'],
    ["Replica Oro's Sacrifice",'attackFreeze','endurance'],
  ];
  const noDraw = () => assert.fail('the source is disabled or already at cap');
  for (const [name,event,type] of cases) {
    const state = encounter(name);
    const stats = getStats(state);
    const weapon=state.equipment.weapon;
    act(state,'unequip',{id:weapon.id});
    assert.equal(state.charges.enabled, false, name);
    rollChargeEvent(state.charges,event,stats,noDraw);
    assert.equal(state.charges.stats.generated,0,name);

    act(state,'equip',{id:weapon.id,slot:'weapon'});
    fillCharges(state.charges);
    assert.equal(state.charges.stacks[type].length,state.charges.cap[type],name);
    const before = state.charges.stats.generated;
    rollChargeEvent(state.charges,event,getStats(state),noDraw);
    assert.equal(state.charges.stats.generated,before,name);
    assert.equal(state.charges.stacks[type].length,state.charges.cap[type],name);

    const restored = reload(state);
    assert.deepEqual(restored.charges,state.charges,name);
    assert.equal(getStats(restored)[{power:'powerChargeOnStun',frenzy:'frenzyChargeOnAttackIgnite',endurance:'enduranceChargeOnAttackFreeze'}[type]],
      type === 'power' ? .3 : 1,name);
  }
});
