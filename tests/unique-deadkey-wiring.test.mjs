import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {equipmentRequirements} from '../src/items/equipment-requirements.mjs';
import {incomingParts} from '../src/combat/defense.mjs';
import {inflictPlayerAilment, tickPlayerAilments} from '../src/combat/player-ailments.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// B1: dead keys that already had a downstream system are wired to it.
// Each test is differential: same character, before vs after equipping.

function equipUnique(name, seed = 7) {
  const definition = POB_UNIQUES.find(item => item.english === name);
  assert.ok(definition, name);
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  const item = generateItem(state, 100, 'unique', undefined, undefined, definition.id);
  applyPobUnique(item, definition.id, () => .5);
  const before = getStats(state);
  state.equipment[item.slot] = item;
  const after = getStats(state);
  return {state, item, definition, before, after};
}

// Replacing the weapon drops the starter gem group; reinstall the active
// skill in the body so kill-driven effects can trigger.
function ensureActiveSkill(state) {
  if (equippedGemGroups(state).some(group =>
    group.active.some(member => member.instance))) return;
  const body = generateItem(state, 100, 'normal', 'body');
  body.sockets = createSocketLayout(['白'], [[0]]);
  state.equipment.body = body;
  const instance = createGemInstance(state, state.skillId, {level: 20});
  const result = perform(state, 'gem-socket', {slot: 'body', index: 0, id: instance.id});
  assert.ok(result.ok, result.message);
}

function combatState(name) {
  const {state, after} = equipUnique(name);
  state.running = true;
  state.playerHp = after.maxHp;
  advanceGame(state, .25);
  assert.ok(state.enemy, 'enemy spawned');
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 10, interval: .25, ailments: []});
  state.enemyTimer = .25;
  return state;
}

function findAttempt(state, predicate) {
  for (let i = 0; i < 400; i++) {
    if (state.enemy) Object.assign(state.enemy,
      {hp: 1e9, maxHp: 1e9, damage: 10, interval: .25});
    state.playerHp = getStats(state).maxHp;
    advanceGame(state, .25);
    if (state.lastWound?.at === state.elapsed && predicate(state)) return state;
  }
  assert.fail('no matching combat attempt');
}

test('mapped 附加混沌/法术火焰/法术混沌进入伤害分量', () => {
  const impresence = equipUnique('Impresence');
  assert.ok(impresence.after.chaosMin > 0);
  assert.equal(impresence.before.damageParts.chaos, 0);
  assert.ok(impresence.after.damageParts.chaos > 0);

  const axiom = equipUnique('Axiom Perpetuum');
  assert.ok(axiom.after.spellFireMin > 0 && axiom.after.spellFireMax > axiom.after.spellFireMin);
  assert.ok(axiom.after.damageParts.fire > axiom.before.damageParts.fire);

  const apep = equipUnique("Apep's Rage");
  assert.ok(apep.after.spellChaosMin >= 90);
  assert.ok(apep.after.damageParts.chaos > 0);
});

test('反射：近战反射真数值打当前敌人，格挡反射只在格挡时触发', () => {
  const cloak = combatState('Cloak of Flame');
  assert.equal(getStats(cloak).meleeFireReflect, 100);
  const hit = findAttempt(cloak, attempt =>
    attempt.lastWound?.physicalBlock === false && attempt.lastWound?.reflected > 0);
  assert.ok(hit.enemy.hp < 1e9);

  const anvil = equipUnique('The Anvil');
  assert.ok(anvil.after.reflectOnBlockPhysicalDamage >= 240);
  const state = combatState('The Anvil');
  // A shield supplies attack block chance for the on-block reflect roll.
  const shield = generateItem(state, 100, 'normal', 'offhand');
  state.equipment.offhand = shield;
  assert.ok(getStats(state).block > 0);
  const blocked = findAttempt(state, attempt =>
    attempt.lastWound?.physicalBlock === true && attempt.lastWound?.reflected > 0);
  assert.ok(blocked.enemy.hp < 1e9);
});

test('爆炸：击杀爆炸按被杀敌人生命结算到当前敌人', () => {
  const {state, after} = equipUnique('Quecholli');
  assert.equal(after.explodeOnAnyKillFireLifePct, .1);
  ensureActiveSkill(state);
  state.running = true;
  state.playerHp = after.maxHp;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1, maxHp: 10000, damage: 0, interval: 10});
  for (let i = 0; i < 40 && state.kills === 0; i++) advanceGame(state, .25);
  assert.equal(state.kills, 1);
  // Either still pending (1000 fire = 10% of 10000) or already settled on
  // the next enemy as direct damage.
  const pending = state.pendingExplosion;
  if (pending) {
    assert.equal(pending.type, 'fire');
    assert.equal(pending.amount, 1000);
  } else {
    assert.ok(state.enemy.directDamage > 0);
  }

  const obliteration = equipUnique('Obliteration');
  assert.equal(obliteration.after.explodeOnKillChance, .2);
  assert.equal(obliteration.after.explodeOnKillLifePct, .25);
  assert.equal(equipUnique('Haemophilia').after.explodeOnBleedingKillPhysicalLifePct, .05);
  assert.equal(equipUnique("Inpulsa's Broken Heart").after.explodeOnShockedKillLightningLifePct, .05);
  const sporeguard = equipUnique('Sporeguard');
  assert.equal(sporeguard.after.fungalGroundStationary, 1);
  assert.equal(sporeguard.after.explodeOnFungalKillChaosLifePct, .1);
  assert.equal(equipUnique("Mon'tregul's Grasp").after.explodeOnZombieKillFireLifePct, .5);
  assert.equal(equipUnique('Torchoak Step').after.totemReflectFireLifePct, 1);
  // Split-line continuations and unimplemented conditions grant nothing.
  assert.deepEqual(uniqueLineStats('their Maximum Life as Physical Damage'), {cut: true});
  assert.deepEqual(uniqueLineStats(
    'Nearby corpses Explode when you Warcry, dealing 7% of their Life as Physical Damage'),
    {cut: true});
});

test('flat 物理减伤与承伤转化改变承伤分量', () => {
  const bramble = equipUnique('Bramblejack');
  assert.ok(bramble.after.flatPhysicalReduction > 0);
  const base = {...bramble.after, flatPhysicalReduction: 0};
  const without = incomingParts(bramble.state, base, 1000, false, false);
  const withFlat = incomingParts(bramble.state, bramble.after, 1000, false, false);
  assert.ok(Math.abs((without.attack - withFlat.attack) -
    bramble.after.flatPhysicalReduction) < 1e-6);
  assert.equal(without.spell, withFlat.spell);
  // Projectile qualifier settles by enemy source tag in unique-systems;
  // the text channel is cut to prevent double counting.
  assert.deepEqual(uniqueLineStats('-150 Physical Damage taken from Projectile Attacks'), {cut: true});
  assert.equal(uniqueLineStats('-45 Physical Damage taken from Hits by Animals'), null);

  const cloak = equipUnique('Cloak of Flame');
  assert.equal(cloak.after.physicalTakenAsFire, .4);
  const dawn = equipUnique('Dawnbreaker');
  assert.ok(dawn.after.coldTakenAsFire > 0);
  assert.ok(dawn.after.lightningTakenAsFire > 0);
  assert.ok(dawn.after.physicalTakenAsFire > 0);
  // Cold spell portion taken as fire is mitigated by fire resistance.
  const coldState = {...dawn.state, zoneId: 1};
  const stats = {...dawn.after, fireResistance: .75, coldResistance: 0,
    coldTakenAsFire: 0, physicalTakenAsFire: 0, lightningTakenAsFire: 0};
  const plain = incomingParts(coldState, stats, 1000, false, false);
  const shifted = incomingParts(coldState, {...stats, coldTakenAsFire: 1}, 1000, false, false);
  assert.ok(shifted.spell < plain.spell);
});

test('流血转混沌承伤、诅咒效果对你、异常持续对你', () => {
  const supremacy = equipUnique("Apep's Supremacy");
  assert.equal(supremacy.after.bleedDamageTakenAsChaos, 1);
  const bleedState = () => ({
    playerHp: 10000, barrier: 0, mana: 0, lastWound: {},
    playerAilments: {ignite: 0, rate: 0, freeze: 0, chill: 0, shock: 0,
      bleeds: [{rate: 100, remaining: 5}]},
  });
  const stats = {...supremacy.after, physicalReduction: 0, chaosResistance: .75,
    chaosImmune: 0, lessDamageTaken: 0, damageTakenFromDotPct: 0, bleedImmune: 0};
  const physical = bleedState();
  tickPlayerAilments(physical, {...stats, bleedDamageTakenAsChaos: 0}, 1);
  const chaos = bleedState();
  tickPlayerAilments(chaos, stats, 1);
  assert.ok(10000 - chaos.playerHp < (10000 - physical.playerHp) / 3);

  const kikazaru = equipUnique('Kikazaru');
  assert.equal(kikazaru.before.reducedCurseEffectOnPlayerPct, 0);
  assert.equal(kikazaru.after.reducedCurseEffectOnPlayerPct, .6);

  const warped = equipUnique('Warped Timepiece');
  assert.equal(warped.after.ailmentDurationTakenPct, -.5);
  const ailmentState = () => ({
    zoneId: 0, elapsed: 0, recent: {},
    activeMap: {item: {mods: [{id:'MapMonstersChanceToInflictStatusAilmentsMapWorlds',values:[13,8,5,15]}]}},
    playerAilments: {ignite: 0, rate: 0, freeze: 0, chill: 0, shock: 0, bleeds: []},
  });
  const ailmentStats = {...warped.after, enemyAilmentChance: 1,
    elementalAilmentAvoidance: 0, igniteAvoidance: 0, suppression: 0};
  const plain = ailmentState();
  inflictPlayerAilment(plain, {...ailmentStats, ailmentDurationTakenPct: 0},
    100, false, () => .5);
  const faster = ailmentState();
  inflictPlayerAilment(faster, ailmentStats, 100, false, () => .5);
  assert.equal(plain.playerAilments.ignite, 4);
  assert.equal(faster.playerAilments.ignite, 2);
  // No poison-on-player system exists; the line stays honestly ineffective.
  assert.deepEqual(uniqueLineStats('Poisons on you expire 50% slower'), {cut: true});
});

test('属性需求：Mjölner 真卡力量/智慧，百分比需求缩放基底', () => {
  const mjolner = equipUnique('Mjölner');
  const required = mjolner.after.inactiveEquipment.weapon.required;
  assert.equal(required.intelligence, 300);
  assert.ok(required.strength > 400);
  const stats = {strength: 999, dexterity: 999, intelligence: 999,
    globalAttributeRequirementsPct: 0};
  const bare = equipmentRequirements(
    {...mjolner.state, equipment: {}}, mjolner.item, stats);
  assert.equal(bare.required.intelligence, 300);

  const supreme = equipUnique('The Supreme Truth');
  const supremeReq = equipmentRequirements(
    {...supreme.state, equipment: {}}, supreme.item, stats);
  const queen = equipUnique("Queen's Decree");
  const queenReq = equipmentRequirements(
    {...queen.state, equipment: {}}, queen.item, stats);
  assert.ok(supremeReq.required.intelligence > 0);
  assert.ok(queenReq.required.strength > 0);
  // 60% / 25% increased: requirement is a multiple of the bare base.
  assert.ok(Math.abs(supremeReq.required.intelligence / 1.6 -
    Math.round(supremeReq.required.intelligence / 1.6)) < .01);
});

test('经验增减改变击杀经验', () => {
  const killXp = name => {
    const {state, after} = equipUnique(name);
    ensureActiveSkill(state);
    state.zoneId = 11; // level-100 kills in zone 0 grant no experience
    state.running = true;
    state.playerHp = after.maxHp;
    advanceGame(state, .25);
    const xpBefore = state.xp;
    for (let i = 0; i < 400 && state.kills < 3; i++) {
      if (state.enemy) Object.assign(state.enemy, {hp: 1, damage: 0, interval: 10});
      advanceGame(state, .25);
    }
    assert.equal(state.kills, 3, name);
    return state.xp - xpBefore;
  };
  const reduced = killXp('Voidhome');
  const increased = killXp('The Supreme Truth');
  assert.ok(reduced > 0 && increased > reduced);
  assert.equal(equipUnique('Voidhome').after.experiencePct, -.4);
});

test('隐式幅度放大本装备隐式', () => {
  const nebulis = equipUnique('Nebulis');
  // Implicit 40% elemental damage, rolled +90% magnitude => 76%.
  assert.ok(Math.abs(nebulis.after.elementalDamagePct -
    nebulis.before.elementalDamagePct - .76) < 1e-9);
  const grey = equipUnique('The Grey Spire');
  // Implicit +25% block doubled => +50 points over baseline.
  assert.ok(Math.abs(grey.after.block - grey.before.block - .5) < 1e-9);
  const string = equipUnique('String of Servitude');
  assert.ok(string.after.resistance > string.before.resistance + .5);
  const stasis = equipUnique('Stasis Prison');
  assert.ok(stasis.after.bonusMana > stasis.before.bonusMana);
});
