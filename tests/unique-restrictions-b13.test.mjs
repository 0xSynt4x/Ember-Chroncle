// B13a differential tests: restriction lines, flavour reclassification
// (both-hand slots / counts-as-dual-wielding / Varunastra) and the
// estimated-value cleanup. Each test compares against a no-item or
// zero-state baseline so an estimated substitute cannot pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats, conditionalUniqueLineStats}
  from '../src/items/unique-effects.mjs';
import {canDualWield} from '../src/items/equipment-stats.mjs';
import {drainHit, paymentPool, paySkillCost, survivalStats, takeHit}
  from '../src/combat/survival.mjs';
import {createLeechState} from '../src/combat/leech.mjs';
import {newRage, rageEvent, tickRage} from '../src/combat/rage.mjs';
import {uniqueSystemsFinalStats, uniqueSystemsLateStats,
  uniqueSystemsOnHit, uniqueSystemsOnKill, uniqueSystemsOnEnemySpawn,
  applyCurseToPlayer} from '../src/combat/unique-systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {resolveEquipment}
  from '../src/items/equipment-requirements.mjs';
import {itemInfluence} from '../src/combat/elder-shaper.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);

function gameWith(english, slot) {
  const s = createGame('warrior', 1301);
  s.level = 100;
  equipGemAttributes(s);
  if (!english) return s;
  const def = find(english);
  assert.ok(def, english);
  const item = generateItem(s, 100, 'unique',
    def.slot === 'ring' ? 'ring1' : def.slot, def.weaponType, def.id);
  applyPobUnique(item, def.id, () => .5);
  s.equipment[slot ?? (def.slot === 'ring' ? 'ring1' : def.slot)] = item;
  return s;
}
const statsWith = (english, slot) => getStats(gameWith(english, slot));

test('限制词条文本通道返回真实标志键，不再是 {restriction:1}', () => {
  const cases = {
    'Cannot Leech Life': 'cannotLeechLife',
    'Cannot Leech Mana': 'cannotLeechMana',
    "Can't use Chest armour": 'cannotUseChestArmour',
    "Can't use other Rings": 'cannotUseOtherRings',
    'Uses both hand slots': 'usesBothHandSlots',
    'Counts as Dual Wielding': 'countsAsDualWielding',
    'Counts as all One Handed Melee Weapon Types':
      'countsAsAllOneHandedMelee',
    'Cannot be used with Chaos Inoculation':
      'cannotUseWithChaosInoculation',
    'Strength provides no bonus to Maximum Life': 'strengthNoLifeBonus',
    'Cannot gain Energy Shield': 'cannotGainEnergyShield',
    'Reserves 30% of Life': 'reservesLifePct',
  };
  for (const [text, key] of Object.entries(cases)) {
    const result = uniqueLineStats(text);
    assert.ok(result?.[key], `${text} -> ${key}: ${JSON.stringify(result)}`);
    assert.equal(result.restriction, undefined, text);
  }
  assert.equal(uniqueLineStats('Reserves 30% of Life').reservesLifePct, .3);
  // Crafting restrictions are classified flavour for the registry's
  // craft annotation (uniques cannot roll affixes at all here).
  assert.deepEqual(uniqueLineStats('Cannot roll Caster Modifiers'),
    {flavour: true});
  assert.deepEqual(
    uniqueLineStats('Cannot roll Modifiers of Non-Fire Damage Types'),
    {flavour: true});
});

test('Bringer of Rain 禁用胸甲、Thief\'s Torment 禁用另一戒指、双手占用禁用副手', () => {
  const bringer = gameWith('The Bringer of Rain', 'helmet');
  const chest = generateItem(bringer, 100, 'rare', 'body');
  bringer.equipment.body = chest;
  const bringerStats = getStats(bringer);
  assert.equal(bringerStats.activeEquipment.body, null);
  assert.match(bringerStats.inactiveEquipment.body.reason, /胸甲/);
  assert.ok(bringerStats.activeEquipment.helmet);

  const thief = gameWith("Thief's Torment", 'ring1');
  const thiefStats = getStats(thief);
  assert.ok(thiefStats.activeEquipment.ring1);
  assert.equal(thiefStats.activeEquipment.ring2, null);
  assert.match(thiefStats.inactiveEquipment.ring2.reason, /戒指/);

  const oni = gameWith('Oni-Goroshi', 'weapon');
  const shield = generateItem(oni, 100, 'normal', 'offhand');
  oni.equipment.offhand = shield;
  const oniStats = getStats(oni);
  assert.ok(oniStats.activeEquipment.weapon);
  assert.equal(oniStats.activeEquipment.offhand, null);
  assert.match(oniStats.inactiveEquipment.offhand.reason, /双手/);
  assert.equal(canDualWield(oni.equipment.weapon, oni.equipment.weapon),
    false);
});

test('Midnight Bargain 保留 30% 生命且与空壳并用时停用', () => {
  const base = statsWith(null);
  const bargain = statsWith('Midnight Bargain', 'weapon');
  assert.ok(Math.abs(bargain.lifeReservedPct -
    (base.lifeReservedPct + .3)) < 1e-9,
    `${base.lifeReservedPct} -> ${bargain.lifeReservedPct}`);
  assert.ok(bargain.maxHp < bargain.fullLife);

  // With Chaos Inoculation allocated the wand never activates.
  const s = gameWith('Midnight Bargain', 'weapon');
  const stats = resolveEquipment(s, (state, inactive) => ({
    chaosInoculation: 1, strength: 500, dexterity: 500,
    intelligence: 500, inactiveEquipment: inactive ?? {},
    activeEquipment: state.equipment}));
  assert.equal(stats.activeEquipment.weapon, null);
  assert.match(stats.inactiveEquipment.weapon.reason, /空壳/);
});

test('属性不提供加成与不能获得能量护盾真实扣减面板', () => {
  const base = statsWith(null);
  const brass = statsWith('The Brass Dome', 'body');
  assert.ok(brass.strengthNoLifeBonus);
  // Exact cancellation at the fold point: floor(strength/2) removed
  // before the engine adds it back.
  const fold = {maxHp: 1000, strength: 201, intelligence: 201,
    bonusMana: 0, strengthNoLifeBonus: 1, intelligenceNoManaBonus: 1};
  uniqueSystemsLateStats({elapsed: 0, equipment: {}, enemy: null},
    {tags: []}, fold, 'early');
  // The engine calls the same fold again after auras; the additive
  // cancellations must not be applied a second time.
  uniqueSystemsLateStats({elapsed: 0, equipment: {}, enemy: null},
    {tags: []}, fold, 'late');
  assert.equal(fold.maxHp, 900);
  assert.equal(fold.bonusMana, -100);
  const mask = statsWith('Mask of the Stitched Demon', 'helmet');
  assert.equal(mask.barrierMax, 0);
  assert.equal(mask.energyShield, 0);
  const spirit = statsWith('Mask of the Spirit Drinker', 'helmet');
  assert.equal(spirit.barrierMax, 0);
  assert.ok(base.barrierMax >= 0);
});

test('Wings of Entropy 计为双持、Varunastra 计为全单手近战类型', () => {
  const wings = statsWith('Wings of Entropy', 'weapon');
  assert.equal(wings.dualWielding, true);
  assert.ok(wings.block >= .15, `block ${wings.block}`);
  const varunastra = gameWith('Varunastra', 'weapon');
  assert.ok(getStats(varunastra).countsAsAllOneHandedMelee);
  // Venarius' Astrolabe influence line is a real mechanism, not flavour.
  const venarius = gameWith("Venarius' Astrolabe", 'amulet');
  assert.deepEqual(itemInfluence(venarius.equipment.amulet),
    {elder: true, shaper: true});
});

test('不能吸血在 drainHit 真实归零，低血禁吸血只在低血时生效', () => {
  const state = () => ({playerHp: 500, mana: 100, barrier: 0,
    leech: createLeechState(), elapsed: 0});
  const stats = {lifeLeech: .1, manaLeech: .1, physicalLifeLeech: 0,
    physicalManaLeech: 0, maxHp: 1000, manaCap: 500, barrierMax: 0,
    energyShield: 0, lifeLeechCap: 100, manaLeechCap: 100,
    energyShieldLeechCap: 0, lifeLeechSpeedPct: 0, manaLeechSpeedPct: 0,
    energyShieldLeechSpeedPct: 0, fullLife: 1000};
  const normal = state();
  drainHit(normal, stats, 1000);
  assert.ok(normal.leech.life.length && normal.leech.mana.length);
  const noLife = state();
  drainHit(noLife, {...stats, cannotLeechLife: 1}, 1000);
  assert.equal(noLife.leech.life.length, 0);
  assert.ok(noLife.leech.mana.length);
  const noMana = state();
  drainHit(noMana, {...stats, cannotLeechMana: 1}, 1000);
  assert.equal(noMana.leech.mana.length, 0);
  const lowLife = state();
  lowLife.playerHp = 400;
  drainHit(lowLife, {...stats, cannotLeechOnLowLife: 1}, 1000);
  assert.equal(lowLife.leech.life.length, 0);
  assert.equal(lowLife.leech.mana.length, 0);
});

test('Soul Taker 近战无视魔力不足、Ivory Tower 混沌先扣魔力', () => {
  const s = {playerHp: 1000, mana: 10, barrier: 0, charges: null};
  const r = {manaCost: 100, meleeAttacksIgnoreMana: 1,
    skillTags: ['攻击', '近战'], manaCap: 500};
  assert.equal(paymentPool(s, r, true), 'meleeManaBypass');
  assert.equal(paySkillCost(s, r, 'meleeManaBypass'), true);
  assert.equal(s.mana, 0);
  assert.equal(paymentPool({playerHp: 1000, mana: 10, barrier: 0},
    {...r, skillTags: ['攻击', '弓']}, true), null);

  const hit = {playerHp: 1000, mana: 300, barrier: 0, elapsed: 0,
    lastDamageAt: -10, delayedLifeLoss: []};
  const defence = {manaCap: 500, chaosDamageFromMana: 1, ward: 0,
    manaBeforeLife: 0, barrierMax: 0, fullLife: 1000};
  takeHit(hit, defence, 0, 200);
  assert.equal(hit.mana, 100);
  assert.equal(hit.playerHp, 1000);
});

test('Kaom\'s Spirit 再生不应用且怒火衰减不被受击延迟；Hateforge 预防期禁获怒', () => {
  const kaom = statsWith("Kaom's Spirit", 'gloves');
  assert.equal(kaom.regen, 0);
  const rageState = {elapsed: 100, rage: {value: 10, lastGain: 90,
    lossProgress: 0}, recent: {hitTaken: 99.5}, gemRuntime: {}};
  // 衰减每 tick(0.25s) 进度 +200、满 400 扣 1：两次 tick 才扣点。
  tickRage(rageState, {rageEnabled: true, rageCap: 30,
    rageLossNotDelayed: 1});
  tickRage(rageState, {rageEnabled: true, rageCap: 30,
    rageLossNotDelayed: 1});
  assert.ok(rageState.rage.value < 10, 'loss not delayed by hit taken');
  const heldState = {elapsed: 100, rage: {value: 10, lastGain: 90,
    lossProgress: 0}, recent: {hitTaken: 99.5}, gemRuntime: {}};
  tickRage(heldState, {rageEnabled: true, rageCap: 30});
  assert.equal(heldState.rage.value, 10);

  const hate = {elapsed: 0, rage: newRage(),
    gemRuntime: {a: {soulPreventionRemaining: 2}}};
  rageEvent(hate, {rageEnabled: true, rageCap: 30, rageOnHit: 3,
    cannotGainRageDuringSoulPrevention: 1}, 'hit');
  assert.equal(hate.rage.value, 0);
});

test('估数值改真通道：标签门控、真键与撤估', () => {
  // Tag-scoped lines are true zero without the tag.
  assert.deepEqual(conditionalUniqueLineStats(
    'Chaos Skills have 60% increased Skill Effect Duration',
    {skillTags: ['法术', '火焰']}), {});
  assert.deepEqual(conditionalUniqueLineStats(
    'Chaos Skills have 60% increased Skill Effect Duration',
    {skillTags: ['法术', '混沌']}), {skillDurationPct: .6});
  assert.deepEqual(conditionalUniqueLineStats(
    '100% increased Damage with Vaal Skills', {skillTags: ['攻击']}), {});
  assert.deepEqual(conditionalUniqueLineStats(
    'Deal Triple Damage with Elemental Skills',
    {skillTags: ['法术', '闪电']}), {moreDamagePct: 2});
  assert.deepEqual(conditionalUniqueLineStats(
    '+0.2 metres to Weapon Range', {skillTags: ['攻击', '近战']}),
    {areaOfEffectPct: .02});
  // True scoped keys instead of generic substitutes.
  assert.deepEqual(uniqueLineStats(
    'Brand Skills have 75% increased Duration'), {brandDurationPct: .75});
  assert.deepEqual(uniqueLineStats(
    'Curse Skills have 40% increased Skill Effect Duration'),
    {curseDurationPct: .4});
  assert.deepEqual(uniqueLineStats('Voracious Flame'),
    {voraciousFlame: 1});
  // No-channel estimates are withdrawn, not substituted.
  for (const text of ['Damage to Surrounding Targets',
    'Nova Spells Cast at the targeted location instead of around you',
    '20% increased Damage with Movement Skills',
    'Physical Damage of Enemies Hitting you is Unlucky'])
    assert.deepEqual(uniqueLineStats(text), {cut: true}, text);
});

test('Crown 转化、Coward 自诅咒、Legacy 焦灼、Ichimonji 光环隔离', () => {
  const s = {elapsed: 0, equipment: {}, enemy: null};
  const crown = {energyShieldPct: 1, hpPct: .5, manaPct: .2,
    spellDamagePct: 0, attackPct: 0, transfigurationSoul: 1,
    transfigurationBody: 1, transfigurationMind: 1};
  uniqueSystemsLateStats(s, {tags: []}, crown, 'early');
  uniqueSystemsLateStats(s, {tags: []}, crown, 'late');
  assert.ok(Math.abs(crown.spellDamagePct - .36) < 1e-9);
  assert.ok(Math.abs(crown.attackPct - .15) < 1e-9);

  const coward = statsWith("Coward's Chains", 'belt');
  const base = statsWith(null);
  assert.ok((coward.physicalDamageTakenPct || 0) >
    (base.physicalDamageTakenPct || 0));
  assert.equal(coward.selfCursedVulnerability, 1);

  const legacy = {nearbyEnemiesScorched: 1, scorchEffectPct: .4,
    enemyResistDown: 0};
  uniqueSystemsLateStats(s, {tags: []}, legacy, 'early');
  uniqueSystemsLateStats(s, {tags: []}, legacy, 'late');
  assert.ok(Math.abs(legacy.enemyResistDown - .14) < 1e-9);

  const ichi = {yourAuraBuffsDoNotAffectAllies: 1,
    allyAura: {damagePct: .5}, lifeReservedPct: 0};
  uniqueSystemsLateStats(s, {tags: []}, ichi, 'late');
  assert.equal(ichi.allyAura.damagePct, 0);
});

test('Bound Fate 六相位轮换且子词条不再无条件生效', () => {
  const phases = [];
  for (let i = 0; i < 6; i++) {
    const result = {boundFateRotation: 5, critChance: .1, evasion: .3};
    uniqueSystemsFinalStats({elapsed: i * 5, enemy: null},
      {tags: ['攻击']}, result);
    phases.push(result.boundFatePhase);
    if (i === 0) assert.equal(result.critChance, 1);
    if (i === 1) assert.equal(result.enemyAlwaysCrit, 1);
    if (i === 2) assert.equal(result.avoidAllHitChance, 1);
    if (i === 3) assert.equal(result.evasion, 0);
    if (i === 4) assert.equal(result.hitLuckyFlask, 1);
    if (i === 5) assert.equal(result.enemyHitLucky, 1);
  }
  assert.deepEqual(phases, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(uniqueLineStats('Attacks cannot Hit you'), {cut: true});
});

test('驱逐与印记转移事件真实落状态；沉默免疫拦截', () => {
  const s = {elapsed: 10, equipment: {},
    enemy: {hp: 100, maxHp: 100, curseGems: {}}};
  uniqueSystemsOnHit(s, {excommunicateOnMeleeHitSeconds: 3,
    skillTags: ['攻击', '近战']}, {critical: false}, {});
  assert.equal(s.enemy.excommunicatedUntil, 13);
  const crit = {excommunicatedCritChance: .012, critChance: .1};
  uniqueSystemsFinalStats(s, {tags: ['攻击', '近战']}, crit);
  assert.ok(Math.abs(crit.critChance - .112) < 1e-9);

  const dead = {curseGems: {'pob-warlords-mark': {until: 18,
    appliedAt: 5, duration: 20, level: 1, scale: 1}}};
  const carrier = {elapsed: 10, equipment: {}, enemy: dead};
  uniqueSystemsOnKill(carrier, {markTransfersOnDeath: 1}, dead, {});
  carrier.enemy = {hp: 100, maxHp: 100, curseGems: {}};
  carrier.elapsed = 11;
  uniqueSystemsOnEnemySpawn(carrier, {});
  assert.equal(carrier.enemy.curseGems['pob-warlords-mark'].until, 19);

  assert.equal(applyCurseToPlayer(
    {elapsed: 0, equipment: {}}, {silenceImmune: 1}, 'Silence'), null);
});

test('防御归零与法术禁用在最终折叠生效', () => {
  const veil = {defencesZero: 1, armor: 500, evasion: .4,
    barrierMax: 300, critChance: .1};
  uniqueSystemsFinalStats({elapsed: 0, enemy: null}, {tags: []}, veil);
  assert.equal(veil.armor, 0);
  assert.equal(veil.evasion, 0);
  assert.equal(veil.barrierMax, 0);
  const gruth = {spellsDisabled: 1, skillMultiplier: 2,
    nativeDotRate: 100, critChance: .1};
  uniqueSystemsFinalStats({elapsed: 0, enemy: null},
    {tags: ['法术']}, gruth);
  assert.equal(gruth.skillMultiplier, 0);
  assert.equal(gruth.nativeDotRate, 0);
  const survival = {fullLife: 1000, maxHp: 1000, barrierMax: 500,
    energyShield: 500, cannotGainEnergyShield: 1,
    energyShieldStartsAtZero: 1, manaCap: 100, lifeLeechCapPct: 0,
    manaLeechCapPct: 0, energyShieldLeechCapPct: 0};
  survivalStats(survival);
  assert.equal(survival.barrierMax, 0);
});
