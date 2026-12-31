import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {CLASSES} from '../src/core/data.mjs';
import {applyPlayerWither} from '../src/skills/marks.mjs';
import {applyCurseGems} from '../src/skills/curse-gems.mjs';
import {applyAuras} from '../src/skills/auras.mjs';
import {resolvePobPersistentAuraGem} from '../src/skills/pob-persistent-effect-rules.mjs';
import {castAutomaticMinionAction, allyCapacity} from '../src/combat/allies.mjs';
import {enemyDefense} from '../src/combat/defense.mjs';
import {dotMultiplier} from '../src/combat/conversion.mjs';
import {inflictPlayerAilment, inflictPlayerBleeding, newPlayerAilments}
  from '../src/combat/player-ailments.mjs';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {ASCENDANCY_TREES} from '../src/data/ascendancy-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {readTree, mainPassives} from '../tools/import-pob-tree.mjs';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

function placeGem(s, slot, index, definitionId, level = 20) {
  const instance = createGemInstance(s, definitionId, {level});
  const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

function state(skillId = 'viper', supports = [], classId = 'witch') {
  const s = createGame(classId, 8841);
  s.level = 100;
  s.zoneId = s.highestZone = 11;
  const weaponType = skillId === 'viper' ? 'dagger' : skillId === 'cleave' ? 'axe' : 'wand';
  const weapon = generateItem(s, 1, 'normal', 'weapon', weaponType);
  const base = ITEM_BASES.filter(item => item.slot === 'weapon' && item.weaponType === weaponType)
    .sort((a, b) => Object.values(a.requirements || {}).reduce((sum, v) => sum + v, 0)
      - Object.values(b.requirements || {}).reduce((sum, v) => sum + v, 0))[0];
  applyBase(weapon, base, () => 0);
  s.equipment.weapon = weapon;
  equipGemAttributes(s);
  const slot = supports.length > 2 ? 'body' : 'weapon';
  if (slot === 'body' && !s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  const count = slot === 'body' ? 6 : Math.max(2, supports.length + 1);
  s.equipment[slot].sockets = createSocketLayout(
    Array(count).fill('白'), [Array.from({length: count}, (_, i) => i)]);
  placeGem(s, slot, 0, skillId);
  supports.forEach((id, i) => placeGem(s, slot, i + 1, id));
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  return s;
}

function allocate(s, nodeId) {
  if (!s.allocated.includes(nodeId)) s.allocated = [...s.allocated, nodeId];
}

function hitOnce(s, {seed = 1, enemy = {}} = {}) {
  s.running = true;
  s.seed = seed;
  const active = equippedGemGroups(s).flatMap(group => group.active)[0];
  gemRuntimeFor(s, active.instance.id).actionTimer = getStats(s).interval;
  s.enemy = {name: '测试靶', hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6,
    isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
    shock: 0, shockTime: 0, stun: 0, startedAt: s.elapsed, ...enemy};
  s.deployments.targetAt = s.enemy.startedAt;
  advanceGame(s, .25);
  return s.enemy;
}

test('witherDurationPct stretches player-inflicted Withered', () => {
  const plain = {};
  applyPlayerWither(plain, 2, {});
  assert.equal(plain.playerWither.remaining, 2);
  const slowed = {};
  // "expires 10% slower" parses to a 1/0.9 duration multiplier.
  applyPlayerWither(slowed, 2, {witherDurationPct: 1 / .9 - 1});
  near(slowed.playerWither.remaining, 2 / .9);
});

test('ailmentDotMultiplierFromCrit scales crit poison like the poison-specific line', () => {
  let found = false;
  for (let seed = 1; seed <= 120 && !found; seed++) {
    const plain = state('viper', ['poison-support']);
    const boosted = state('viper', ['poison-support']);
    allocate(boosted, 'pob-9015'); // +25% DoT multiplier for ailments from crits
    hitOnce(plain, {seed});
    hitOnce(boosted, {seed});
    if (!plain.lastHit?.crit || !boosted.lastHit?.crit) continue;
    const a = plain.enemy.ailments.find(x => x.kind === 'poison');
    const b = boosted.enemy.ailments.find(x => x.kind === 'poison');
    if (!a || !b) continue;
    const before = dotMultiplier(getStats(boosted), 'chaos', 'poison');
    near(b.rate / a.rate, (before + .25) / before, 1e-6);
    found = true;
  }
  assert.ok(found, 'a shared crit seed should appear');
});

test('daggerCritPoison poisons on every dagger crit', () => {
  let crits = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = state('viper');
    allocate(s, 'pob-32227'); // Critical Strikes with Daggers Poison the Enemy
    hitOnce(s, {seed});
    if (!s.lastHit?.crit) continue;
    crits++;
    assert.ok(s.enemy.ailments.some(a => a.kind === 'poison' && a.rate > 0),
      `seed ${seed}: dagger crit must poison`);
  }
  assert.ok(crits > 0);
});

test('crushOnFullLifeSeconds crushes a full-life enemy; Crushed cuts physical reduction', () => {
  const s = state('cleave', [], 'duelist');
  allocate(s, 'pob-26564'); // Crush Enemies for 4 seconds on full life
  const e = hitOnce(s, {seed: 3});
  assert.ok(e.crushedUntil > s.elapsed, 'full-life hit crushes');
  near(e.crushedUntil - s.elapsed, 4, .3);
  const game = createGame('warrior', 5);
  const modded = {hp: 1, maxHp: 1, ailments: [], monsterMods: ['steel-infused']};
  near(enemyDefense(game, modded, {}).physicalReduction, .25);
  near(enemyDefense(game, {...modded, crushedUntil: game.elapsed + 4}, {})
    .physicalReduction, .10);
});

test('igniteFromStunningHitMorePct has no 3.19 source (post-3.19 node)', () => {
  // Node 19794 does not exist in the 3.19 tree and no mastery/ascendancy
  // carries the line, so the wiring stays dormant until a source exists.
  const s = state('cleave', ['added-fire'], 'duelist');
  assert.equal(getStats(s).igniteFromStunningHitMorePct, undefined);
});
test.skip('igniteFromStunningHitMorePct raises ignite from a stunning melee hit', () => {
  const trial = state('cleave', ['added-fire'], 'duelist');
  hitOnce(trial, {seed: 1});
  const targetHp = trial.lastHit.mitigated * 2.5;
  let found = false;
  for (let seed = 1; seed <= 240 && !found; seed++) {
    const plain = state('cleave', ['added-fire'], 'duelist');
    const boosted = state('cleave', ['added-fire'], 'duelist');
    allocate(boosted, 'pob-19794'); // ignites from stunning melee hits +20% more
    const enemy = {hp: targetHp, maxHp: targetHp};
    hitOnce(plain, {seed, enemy});
    hitOnce(boosted, {seed, enemy});
    if (plain.recent.stunEnemy !== plain.elapsed
      || boosted.recent.stunEnemy !== boosted.elapsed) continue;
    const a = plain.enemy.ailments.find(x => x.kind === 'ignite');
    const b = boosted.enemy.ailments.find(x => x.kind === 'ignite');
    if (!a || !b) continue;
    near(b.rate / a.rate, 1.2, 1e-6);
    found = true;
  }
  assert.ok(found, 'a shared stunning ignite seed should appear');
});

test('chillOnUnfreezeActionLessPct chills the enemy as it unfreezes', () => {
  const s = state('cleave', [], 'duelist');
  // 3.19 source is Cold Mastery effect 4116 (group 581, notable 43385).
  allocate(s, 'pob-43385');
  s.masteries = {581: 4116};
  s.running = true;
  s.stunTimer = 60;
  s.enemy = {name: '测试靶', hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6,
    isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
    shock: 0, shockTime: 0, stun: 0, frozen: .1, startedAt: s.elapsed};
  s.deployments.targetAt = s.enemy.startedAt;
  advanceGame(s, .25);
  assert.equal(s.enemy.frozen, 0);
  near(s.enemy.chill, .3);
  assert.ok(s.enemy.chillTime > 1.5, `chillTime ${s.enemy.chillTime}`);
});

function curseSetup(supportIds = []) {
  const s = createGame('witch', 99);
  s.level = 100;
  equipGemAttributes(s);
  s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  s.socketSlot = 'body';
  let index = 0;
  for (const id of ['fireball', 'mechanic-curse-frailty', ...supportIds])
    placeGem(s, 'body', index++, id);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, interval: 1e6, monsterMods: []});
  delete s.enemy.curseGems;
  s.mana = getStats(s).manaCap;
  return s;
}

test('curse riders settle at application: regen stamp, chill/shock refresh, cleanse', () => {
  const s = curseSetup();
  s.enemy.chill = .2; s.enemy.chillTime = .5;
  s.enemy.shock = .2; s.enemy.shockTime = .5;
  s.playerAilments = {...newPlayerAilments(), ignite: 3, rate: 10, chill: 2, shock: 2};
  const stats = {...getStats(s), cursedEnemyRegenLessPct: .5,
    curseRefreshChillShock: 1, curseCastCleanseAilments: 1};
  assert.deepEqual(applyCurseGems(s, stats, 'tick'), ['mechanic-curse-frailty']);
  assert.equal(s.enemy.curseRegenLessPct, .5);
  assert.ok(s.enemy.chillTime >= 2 && s.enemy.shockTime >= 2,
    'chill/shock refreshed to full duration');
  assert.equal(s.playerAilments.ignite, 0);
  assert.equal(s.playerAilments.chill, 0);
  assert.equal(s.playerAilments.shock, 0);
  // The stamped regen reduction bites while the curse is active:
  // rejuvenating is 2%/s, halved by the stamp.
  const regen = curseSetup();
  applyCurseGems(regen, {...getStats(regen), cursedEnemyRegenLessPct: .5}, 'tick');
  Object.assign(regen.enemy, {hp: 5e11, maxHp: 1e12, monsterMods: ['rejuvenating'],
    damage: 0, interval: 1e6});
  regen.stunTimer = 60;
  const before = regen.enemy.hp;
  advanceGame(regen, .25);
  near(regen.enemy.hp - before, 1e12 * .02 * .5 * .25, 1e12 * .02 * .25 * .05);
});

test('auraEffectOnEnemiesPct scales Pride only, not player aura buffs', () => {
  const selected = id => {
    const source = resolvePobPersistentAuraGem(id, 20, 0);
    return {id, instanceId: id + '-mana', pool: 'mana', level: 20,
      stats: source.stats, reservation: source.reservation};
  };
  const calculate = (auras, bonuses = {}) => {
    const stats = {intelligence: 0, maxMana: 1000, manaCap: 1000, maxHp: 1000,
      fullLife: 1000, armorPct: 0, regen: 0, resistance: 0, accuracy: 0,
      critChancePct: 0, spellDamagePct: 0, spellCritChancePct: 0, attackSpeed: 0,
      castSpeed: 0, movementSpeed: 0, manaRegen: 0, manaRecoveryMod: 1,
      manaRegenPct: 0, extraPhysFire: 0, damagePct: 0, ...bonuses};
    applyAuras({level: 10, elapsed: 0}, stats, null, auras);
    return stats;
  };
  const plain = calculate([selected('pob-pride'), selected('pob-determination')]);
  const boosted = calculate([selected('pob-pride'), selected('pob-determination')],
    {auraEffectOnEnemiesPct: .1});
  // Integer-percent truncation: 19% -> 20%, 39% -> 42% at +10% effect.
  near(boosted.enemyPhysicalDamageTakenPct, .20);
  near(boosted.enemyPhysicalDamageTakenMaxPct, .42);
  near(boosted.armorMorePct, plain.armorMorePct);
});

test('offeringEffectPct channel scales offering buffs', () => {
  const run = offeringEffectPct => {
    const s = createGame('scion', 7301);
    s.level = 100;
    equipGemAttributes(s);
    s.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
    placeGem(s, 'weapon', 0, 'summon');
    s.allies.mode = 'minion';
    s.allies.sourceSkillId = 'summon';
    s.running = true;
    advanceGame(s, 1);
    assert.ok(s.allies.units.some(u => u.hp > 0), 'minions alive for the offering');
    gemRuntimeFor(s, s.equipment.weapon.sockets.gemIds[0]).cooldownRemaining = 10000;
    placeGem(s, 'weapon', 1, 'flesh-offering');
    assert.ok(perform(s, 'skill', {skillId: 'flesh-offering'}).ok);
    Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6});
    s.allies.corpses = 3;
    s.mana = getStats(s).manaCap;
    const stats = {...getStats(s), offeringEffectPct};
    assert.ok(castAutomaticMinionAction(s, stats, () => {}), 'offering casts');
    return s.allies.offering.attackSpeedPct;
  };
  near(run(.5) / run(0), 1.5, 1e-6);
});

test('player ailment riders: bleed duration, bleeding/ignited enemy gates', () => {
  const mk = enemyAilments => ({elapsed: 0, zoneId: 0, recent: {},
    enemy: {ailments: enemyAilments, blindUntil: 0},
    playerAilments: newPlayerAilments()});
  const bleedStats = {bleedOnAttackHitChance: 1, bleedAvoidance: 0, bleedImmune: 0,
    bleedDurationOnYouLessPct: .3};
  const s1 = mk([]);
  inflictPlayerBleeding(s1, bleedStats, 100, () => 0);
  near(s1.playerAilments.bleeds[0].remaining, 3.5);
  const s2 = mk([{kind: 'bleed', rate: 1, remaining: 5}]);
  inflictPlayerBleeding(s2, {...bleedStats, bleedingEnemiesCannotBleedYou: 1}, 100, () => 0);
  assert.equal(s2.playerAilments.bleeds.length, 0);
  const igniteStats = {enemyAilmentChance: 0, chanceToBeIgnited: 1,
    elementalAilmentAvoidance: 0, igniteAvoidance: 0, igniteImmune: 0};
  const s3 = mk([{kind: 'ignite', rate: 1, remaining: 5}]);
  inflictPlayerAilment(s3, {...igniteStats, ignitedEnemiesCannotIgniteYou: 1},
    1000, false, () => 0);
  assert.equal(s3.playerAilments.ignite, 0);
  const s4 = mk([]);
  inflictPlayerAilment(s4, igniteStats, 1000, false, () => 0);
  assert.ok(s4.playerAilments.ignite > 0);
});

test('guardRemovesBleeding clears bleeds when a guard skill is used', () => {
  const s = state('pob-quick-guard', [], 'duelist');
  allocate(s, 'pob-49416');
  s.running = true;
  s.enemy = {name: '测试靶', hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6,
    isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
    shock: 0, shockTime: 0, stun: 0, startedAt: s.elapsed};
  s.deployments.targetAt = s.enemy.startedAt;
  s.playerAilments.bleeds = [{rate: 1, remaining: 100}];
  advanceGame(s, 3);
  assert.equal(s.playerAilments.bleeds.length, 0);
});

test('enemiesCannotLeechYou stops enemy life leech', () => {
  const run = withNode => {
    const s = state('cleave', [], 'duelist');
    if (withNode) allocate(s, 'pob-6289');
    s.running = true;
    s.stunTimer = 60;
    s.enemy = {name: '测试靶', hp: 5e11, maxHp: 1e12, damage: 100, interval: 1,
      isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
      shock: 0, shockTime: 0, stun: 0, startedAt: s.elapsed,
      monsterMods: ['vampiric']};
    s.deployments.targetAt = s.enemy.startedAt;
    s.enemyTimer = 1;
    const before = s.enemy.hp;
    advanceGame(s, 3);
    return s.enemy.hp - before;
  };
  assert.ok(run(false) > run(true), 'leech heals less with the passive');
});

test('Runebinder deducts one totem exactly once across ally/support/native paths', () => {
  const plain = createGame('templar', 7);
  const rb = createGame('templar', 7);
  allocate(rb, 'templar-2-10'); // Runebinder
  assert.equal(getStats(rb).runebinder, 1);
  assert.equal(getStats(rb).totemLimit, (getStats(plain).totemLimit || 0) - 1);
  assert.equal(allyCapacity('totem', getStats(rb)), 0);
  assert.equal(allyCapacity('totem', {...getStats(rb), totemLimit: 0}), 1);
  // Support totem: blocked by Runebinder alone, restored by a +1 source.
  const support = withBonus => {
    const s = state('fireball', ['pob-support-spell-totem'], 'templar');
    allocate(s, 'templar-2-10');
    if (withBonus) allocate(s, 'pob-15290'); // Watchtowers: +1 maximum totems
    s.running = true;
    advanceGame(s, .25);
    Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6});
    advanceGame(s, 5);
    return s.deployments.instances
      .filter(d => d.kind === 'totem').reduce((sum, d) => sum + d.count, 0);
  };
  assert.equal(support(false), 0);
  assert.ok(support(true) >= 1);
  // Native totem: same single deduction.
  const native = withBonus => {
    const s = state('pob-holy-flame-totem', [], 'templar');
    allocate(s, 'templar-2-10');
    if (withBonus) allocate(s, 'pob-15290');
    s.running = true;
    advanceGame(s, .25);
    if (s.enemy) Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6});
    advanceGame(s, 5);
    return s.deployments.instances
      .filter(d => d.kind === 'totem').reduce((sum, d) => sum + d.count, 0);
  };
  assert.equal(native(false), 0);
  assert.ok(native(true) >= 1);
});

test('no-system lines are annotated 暂无实际效果; spatial lines use pack wording', () => {
  const lines = [
    'Curse Skills have 10% increased Cast Speed',
    'Mark Skills have 10% increased Cast Speed',
    'Enemies you Curse cannot Recharge Energy Shield',
    'Curses are inflicted on you instead of Linked targets',
    'Remove Corrupted Blood when you use a Guard Skill',
    'Remove Maim and Hinder when you use a Flask',
    "Moving while Bleeding doesn't cause Minions to take extra Damage",
    '10% chance to Steal Power, Frenzy, and Endurance Charges on Hit with Claws',
  ];
  for (const line of lines)
    assert.match(passiveLineEffect(line).text, /暂无实际效果/, line);
  assert.doesNotMatch(
    passiveLineEffect('Remove Bleeding when you use a Guard Skill').text, /暂无实际效果/);
  // Scoped-range lines settled 2026-12-28: fold into the pack
  // multiplier, so no 未拍板/暂无实际效果 annotation remains.
  for (const line of ['10% increased Area of Effect of Hex Skills',
    'Herald Skills have 10% increased Area of Effect',
    'Warcry Skills have 10% increased Area of Effect',
    '10% increased Area of Effect of Curse Aura Skills']) {
    const text = passiveLineEffect(line).text;
    assert.doesNotMatch(text, /未拍板|暂无实际效果|单目标模型/, line);
  }
});

test('Pathfinder description includes the life bonus it grants', () => {
  const pathfinder = CLASSES.find(c => c.id === 'ranger')
    .ascendancies.find(a => a.id === 'pathfinder');
  assert.equal(pathfinder.bonus.hpPct, .12);
  assert.match(pathfinder.description, /生命 \+12%/);
});

test('tools: ascendancy whitelist is the shipped 19; tree import reads the vendor tree', () => {
  const src = readFileSync(new URL('../tools/gen-ascendancy.mjs', import.meta.url), 'utf8');
  const block = src.match(/ASCENDANCIES=new Set\(\[([^\]]+)\]\)/)[1];
  const names = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.equal(names.length, 19);
  assert.deepEqual(new Set(names), new Set(Object.keys(ASCENDANCY_TREES)));
  assert.ok(mainPassives(readTree()).length > 1000);
});
