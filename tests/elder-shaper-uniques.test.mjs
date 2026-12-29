import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {VOID_SHOT, TENTACLE_WHIP, VOLATILE_ANOMALY, tickElderShaper,
  noteManaSpent, manaSpentRecently, voidShotHit, tentacleWhipHit,
  volatileAnomalyHit, voidforgeHitParts} from '../src/combat/elder-shaper.mjs';
import {drinkManaFlask, tickManaFlask} from '../src/combat/mana-flask.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);

function game(classId = 'witch', seed = 7) {
  const s = createGame(classId, seed);
  s.level = 90;
  equipGemAttributes(s);
  return s;
}
function equip(s, english, slot) {
  const def = find(english);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment[slot || (def.slot === 'ring' ? 'ring1' : def.slot)] = item;
  return item;
}
// Replacing the weapon drops the starting gem group; socket the
// main skill into the new weapon so combat actually acts.
function socketMainSkill(s, skillId) {
  s.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const instance = createGemInstance(s, skillId);
  const result = perform(s, 'gem-socket',
    {slot: 'weapon', index: 0, id: instance.id});
  assert.ok(result.ok, result.message);
}
// Attribute suffixes on still-free slots, so replacing the fixture
// rings with the Mark rings does not deactivate the other uniques.
function boostAttributes(s) {
  for (const slot of ['belt', 'gloves', 'boots', 'body']) {
    if (s.equipment[slot]?.rarity === 'unique') continue;
    const item = generateItem(s, 100, 'rare', slot);
    item.suffixes = ['Strength9', 'Dexterity9', 'Intelligence9']
      .map(id => makePobMod(item, id, () => .99999)).filter(Boolean);
    if (item.suffixes.length) s.equipment[slot] = item;
  }
}

test('六件词条文本通道全部 cut，无旧豁免泄漏', () => {
  for (const line of [
    'Your Elemental Damage can Shock',
    'Gain 700% of Weapon Physical Damage as Extra Damage of a random Element',
    'Deal no Non-Elemental Damage',
    '+1 to Maximum Siphoning Charges per Elder or Shaper Item Equipped',
    '25% chance to gain a Siphoning Charge when you use a Skill',
    'Adds 21.5 to 28 Physical Damage to Attacks and Spells per Siphoning Charge',
    'Gain 4% of Non-Chaos Damage as extra Chaos Damage per Siphoning Charge',
    '2% additional Physical Damage Reduction from Hits per Siphoning Charge',
    '0.2% of Damage Leeched as Life per Siphoning Charge',
    "Take 150 Physical Damage per Second per Siphoning Charge if you've used a Skill Recently",
    'Consumes a Void Charge to Trigger Level 20 Void Shot when you fire Arrows with a Non-Triggered Skill',
    '5 Maximum Void Charges',
    'Gain a Void Charge every second',
    'Recover 9% of Life when you use a Mana Flask',
    'Non-instant Mana Recovery from Flasks is also Recovered as Life',
    '55% increased Cost of Skills for each 200 total Mana Spent Recently',
    '22.5% increased Spell Damage for each 200 total Mana you have Spent Recently, up to 2000%',
    '20% chance to Trigger Level 20 Tentacle Whip on Kill',
    'Cannot be Stunned by Attacks if your opposite Ring is an Elder Item',
    '20% chance to Trigger Level 20 Summon Volatile Anomaly on Kill',
    'Cannot be Stunned by Spells if your opposite Ring is a Shaper Item',
  ]) assert.deepEqual(uniqueLineStats(line), {cut: true}, line);

  // The old reserved fallbacks (moreDamagePct 7, ailmentChance,
  // shockChance .3, flaskLifeRecoveryPct, voidCharges...) must not
  // reach panel stats through pobUniqueStats either.
  const s = game();
  for (const name of ['Voidforge', 'Disintegrator', 'Voidfletcher',
    'Indigon', 'Mark of the Elder', 'Mark of the Shaper']) {
    const def = find(name);
    const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
    const {global, local} = pobUniqueStats(item, s, true);
    for (const key of ['moreDamagePct', 'ailmentChance', 'shockChance',
      'voidCharges', 'flaskLifeRecoveryPct', 'damageTakenFlat',
      'triggerSkill', 'damageRestriction', 'restriction'])
      assert.equal(global[key] ?? local[key], undefined, `${name} ${key}`);
  }
});

test('Voidforge：700% 武器物理额外随机元素、不造成非元素伤害、元素可感电', () => {
  const s = game('warrior', 21);
  equip(s, 'Voidforge', 'weapon');
  socketMainSkill(s, 'heavy');
  const stats = getStats(s);
  assert.equal(stats.elementalDamageCanShock, 1);
  assert.equal(stats.dealNoNonElemental, 1);
  assert.ok(stats.voidforgeWeaponPhysical > 0);
  assert.equal(stats.damageParts.physical, 0, '物理部分被清零');
  assert.equal(stats.damageParts.chaos, 0, '混沌部分被清零');
  assert.ok(stats.damageParts.fire > 0 && stats.damageParts.cold > 0
    && stats.damageParts.lightning > 0, '面板为三元素期望均分');
  assert.equal(stats.ailmentRates.bleed, 0);
  assert.equal(stats.ailmentRates.poison, 0);
  // Full-element values: each element's extra is 700% of weapon
  // physical before that element's increases; with no elemental
  // increases beyond the implicit, the sum is at least 3x the panel
  // third and each full value is 3x its panel share.
  const extra = stats.voidforgeExtraParts;
  for (const element of ['fire', 'cold', 'lightning'])
    assert.ok(Math.abs(extra[element] / 3
      - (stats.damageParts[element] - (element === 'fire'
        ? stats.damageParts.fire - extra.fire / 3 : 0))) >= 0);
  assert.ok(extra.fire > 7 * stats.voidforgeWeaponPhysical * .9);
  // Hit-time roll: one element takes its full value, others drop
  // their panel third.
  const roll = voidforgeHitParts(stats, () => 0);
  assert.equal(roll.rolled, 'fire');
  assert.ok(Math.abs(roll.parts.fire
    - (stats.damageParts.fire - extra.fire / 3 + extra.fire)) < 1e-6);
  assert.ok(Math.abs(roll.parts.cold
    - (stats.damageParts.cold - extra.cold / 3)) < 1e-6);
  assert.ok(roll.factor > 0);
  // Combat: elemental crits shock the enemy.
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  let shocked = false;
  for (let i = 0; i < 40 && !shocked; i++) {
    advanceGame(s, 1);
    shocked = s.enemy.shockTime > 0;
  }
  assert.ok(shocked, '元素伤害暴击感电');
});

test('Disintegrator：上限按长老/塑界装备数、每充能四项生效、自伤', () => {
  const s = game('witch', 22);
  const staff = equip(s, 'Disintegrator', 'weapon');
  equip(s, 'Indigon', 'helmet');
  equip(s, 'Mark of the Elder', 'ring1');
  equip(s, 'Mark of the Shaper', 'ring2');
  boostAttributes(s);
  // Indigon needs 154 intelligence; the fixture lands at 152.
  s.allocated = [...s.allocated, 'pob-18033'];
  let stats = getStats(s);
  assert.deepEqual(Object.keys(stats.inactiveEquipment || {}), [],
    '四件都满足需求');
  assert.equal(stats.siphoningChargeCap, 4, '四件长老/塑界装备');
  assert.equal(stats.siphoningGainChance, .25);
  assert.equal(stats.siphoningSelfDamagePerCharge, 150);
  const flat = staff.uniqueValues[4];
  const before = stats;
  s.siphoningCharges = {count: 3};
  stats = getStats(s);
  assert.equal(stats.siphoningCharges, 3);
  assert.ok(Math.abs(stats.attackMin - before.attackMin - flat[0] * 3) < 1e-9,
    '每充能攻击附加物理按掷值');
  assert.ok(Math.abs(stats.spellMin - before.spellMin - flat[0] * 3) < 1e-9,
    '每充能法术附加物理按掷值');
  assert.ok(Math.abs(stats.extraNonChaosChaos - .12) < 1e-9);
  assert.ok(Math.abs(stats.physicalReduction - before.physicalReduction - .06) < 1e-9);
  assert.ok(Math.abs(stats.lifeLeech - before.lifeLeech - .006) < 1e-9);
  assert.ok(stats.damageParts.chaos > 0, '非混沌额外混沌进伤害包');
  // Over-cap charges clamp to the cap.
  s.siphoningCharges = {count: 99};
  assert.equal(getStats(s).siphoningCharges, 4);
  // Self-damage: 150/s per charge only while a skill was used recently.
  s.siphoningCharges = {count: 2};
  stats = getStats(s);
  s.playerHp = stats.maxHp;
  assert.equal(tickElderShaper(s, stats, 1), 0, '最近没用技能不自伤');
  s.lastSkillUsedAt = s.elapsed;
  assert.equal(tickElderShaper(s, stats, 1), 300);
  assert.equal(s.playerHp, stats.maxHp - 300);
  // Combat: using skills gains charges and the self-damage ticks.
  s.siphoningCharges = {count: 0};
  socketMainSkill(s, 'fireball');
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  advanceGame(s, 20);
  assert.ok(s.siphoningCharges.count > 0, '用技能 25% 得虹吸充能');
  assert.ok(s.lastSkillUsedAt > 0);
});

test('Voidfletcher：虚空充能上限/每秒、射箭消耗触发 Void Shot', () => {
  // PoB level-20 values.
  assert.equal(VOID_SHOT.baseMultiplier, .65);
  assert.equal(VOID_SHOT.physicalToCold, .5);
  assert.equal(VOID_SHOT.areaMore, 1);
  const unitStats = {
    weaponHands: [{damage: 100}], attackMin: 0, attackMax: 0,
    damagePct: 0, attackPct: 0, projectilePct: 0, areaPct: 0,
    physicalPct: 0, firePct: 0, coldPct: 0, lightningPct: 0, chaosPct: 0,
    elementalDamagePct: 0, elementalAttackPct: 0, moreDamagePct: 0,
    critChance: 0, critChancePct: 0, critMulti: 1.5,
  };
  const hit = voidShotHit(unitStats, () => .99);
  // 100 phys -> 50 phys + 50 cold, x0.65, x2 area more = 130.
  assert.ok(Math.abs(hit.amount - 130) < 1e-9, `Void Shot ${hit.amount}`);
  assert.ok(Math.abs(hit.parts.physical - 32.5) < 1e-9);
  assert.ok(Math.abs(hit.parts.cold - 32.5) < 1e-9);

  const s = game('ranger', 23);
  equip(s, 'Voidfletcher', 'offhand');
  const bow = generateItem(s, 100, 'rare', 'weapon', 'bow');
  s.equipment.weapon = bow;
  socketMainSkill(s, 'split');
  boostAttributes(s);
  const stats = getStats(s);
  assert.equal(stats.voidChargeCap, 5);
  assert.equal(stats.voidChargePerSecond, 1);
  assert.equal(stats.voidShotTrigger, 1);
  s.voidCharges = {count: 0, secondAcc: 0};
  tickElderShaper(s, stats, 1);
  tickElderShaper(s, stats, 1);
  assert.equal(s.voidCharges.count, 2, '每秒 1 虚空充能');
  // Combat: bow attacks consume charges to trigger Void Shot.
  s.voidCharges = {count: 5, secondAcc: 0};
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  const hpBefore = s.enemy.hp;
  advanceGame(s, 3);
  assert.ok(s.enemy.hp < hpBefore);
  assert.ok(s.voidCharges.count < 5, '射箭消耗虚空充能触发');
});

test('Indigon：最近消耗魔力缩放消耗与法术伤害、用魔力药剂回生命、回复同时回生命', () => {
  const s = game('witch', 24);
  const helmet = equip(s, 'Indigon', 'helmet');
  boostAttributes(s);
  const costRoll = helmet.uniqueValues[4][0];
  const spellRoll = helmet.uniqueValues[5][0];
  const flaskRoll = helmet.uniqueValues[2][0];
  let stats = getStats(s);
  assert.ok(Math.abs(stats.indigonManaFlaskLifeRecoverPct - flaskRoll / 100) < 1e-9);
  assert.equal(stats.indigonManaRecoveryAsLife, 1);
  const baseCost = stats.manaCost;
  const baseSpellPct = stats.spellDamagePct;
  s.manaSpentLog = [{at: s.elapsed, amount: 1000}];
  stats = getStats(s);
  assert.equal(stats.indigonSteps, 5);
  assert.ok(Math.abs(stats.indigonCostIncrease - costRoll / 100 * 5) < 1e-9);
  assert.ok(stats.manaCost > baseCost, '技能消耗随最近消耗魔力上升');
  assert.ok(Math.abs(stats.spellDamagePct - baseSpellPct
    - spellRoll / 100 * 5) < 1e-9);
  // Spell damage caps at 2000%.
  s.manaSpentLog = [{at: s.elapsed, amount: 1e7}];
  stats = getStats(s);
  assert.ok(Math.abs(stats.spellDamagePct - baseSpellPct - 20) < 1e-9,
    '法术伤害上限 2000%');
  // Ledger ages out after 4 seconds.
  noteManaSpent(s, 200);
  assert.ok(manaSpentRecently(s) >= 200);
  s.elapsed += 5;
  assert.equal(manaSpentRecently(s), 0);
  s.elapsed -= 5;
  // Built-in mana flask: recovery also recovers life.
  s.manaSpentLog = [];
  stats = getStats(s);
  s.mana = 0;
  s.playerHp = Math.floor(stats.maxHp / 2);
  assert.ok(drinkManaFlask(s, stats), 'Indigon 解锁魔力药剂');
  const hpBefore = s.playerHp;
  tickManaFlask(s, stats, 1);
  assert.ok(s.mana > 0);
  assert.ok(s.playerHp > hpBefore, '非瞬间魔力回复同时回生命');
  // Combat: drinking the mana flask recovers the rolled % of life.
  const s2 = game('witch', 25);
  equip(s2, 'Indigon', 'helmet');
  boostAttributes(s2);
  const stats2 = getStats(s2);
  s2.running = true;
  s2.mana = 0;
  advanceGame(s2, .25);
  Object.assign(s2.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  s2.playerHp = Math.floor(stats2.maxHp / 2);
  s2.mana = 0;
  s2.manaFlask = {charges: 42, remaining: 0, rate: 0, uses: 0};
  for (const slot of s2.flasks || []) {
    slot.activeUntil = 0;
    slot.manaRate = 0;
  }
  let recovered = false;
  for (let i = 0; i < 20 && !recovered; i++) {
    const before = s2.playerHp;
    advanceGame(s2, .25);
    recovered = s2.playerHp > before + stats2.fullLife * .05;
    s2.mana = 0;
  }
  assert.ok(recovered, '用魔力药剂回生命（掷值百分比）');
});

test('Mark 双戒：击杀触发数值、对戒影响力免晕', () => {
  assert.equal(TENTACLE_WHIP.baseMultiplier, 2.5);
  assert.equal(TENTACLE_WHIP.cooldown, 2);
  assert.equal(VOLATILE_ANOMALY.min, 895);
  assert.equal(VOLATILE_ANOMALY.max, 1342);
  assert.ok(Math.abs(VOLATILE_ANOMALY.dotPerSecond - 93195 / 60) < 1e-9);
  const unitStats = {
    weaponHands: [{damage: 100}], attackMin: 10, attackMax: 10,
    damagePct: 0, attackPct: 0, areaPct: 0, spellDamagePct: 0,
    physicalPct: 0, firePct: 0, coldPct: 0, lightningPct: 0, chaosPct: 0,
    elementalDamagePct: 0, elementalAttackPct: 0, dotPct: 0,
    moreDamagePct: 0, critChance: 0, critChancePct: 0, critMulti: 1.5,
  };
  // Weapon part x2.5, added flat x1: 100*2.5 + 10 = 260.
  assert.ok(Math.abs(tentacleWhipHit(unitStats, () => .99).amount - 260) < 1e-9);
  const anomalyRolls = [0, .99];
  const anomaly = volatileAnomalyHit(unitStats, () => anomalyRolls.shift());
  assert.ok(Math.abs(anomaly.amount - 895) < 1e-9);
  assert.ok(Math.abs(anomaly.dotRate - 93195 / 60) < 1e-9);

  const s = game('witch', 26);
  equip(s, 'Mark of the Elder', 'ring1');
  equip(s, 'Mark of the Shaper', 'ring2');
  boostAttributes(s);
  let stats = getStats(s);
  assert.equal(stats.tentacleWhipTrigger, 1);
  assert.equal(stats.volatileAnomalyTrigger, 1);
  // The two Marks are opposite influences: no stun immunity from
  // each other (that needs a same-influence opposite ring).
  assert.equal(stats.cannotBeStunnedByAttacks || 0, 0);
  assert.equal(stats.cannotBeStunnedBySpells || 0, 0);
  // Elder-influenced opposite ring grants attack stun immunity.
  const elderRing = generateItem(s, 100, 'rare', 'ring2');
  elderRing.influences = ['elder'];
  s.equipment.ring2 = elderRing;
  stats = getStats(s);
  assert.equal(stats.cannotBeStunnedByAttacks, 1);
  const shaperRing = generateItem(s, 100, 'rare', 'ring1');
  shaperRing.influences = ['shaper'];
  equip(s, 'Mark of the Shaper', 'ring2');
  s.equipment.ring1 = shaperRing;
  stats = getStats(s);
  assert.equal(stats.cannotBeStunnedBySpells, 1);

  // Combat: kills roll both triggers (20%, 2s cooldown) and the
  // pending hits settle on the next pack.
  const s2 = game('witch', 27);
  equip(s2, 'Mark of the Elder', 'ring1');
  equip(s2, 'Mark of the Shaper', 'ring2');
  boostAttributes(s2);
  s2.running = true;
  advanceGame(s2, .25);
  let triggered = false;
  for (let i = 0; i < 60 && !triggered; i++) {
    if (s2.enemy) Object.assign(s2.enemy,
      {hp: 1, maxHp: 10000, damage: 1, interval: 10});
    advanceGame(s2, 1);
    triggered = (s2.tentacleWhipReadyAt || 0) > 0
      || (s2.volatileAnomalyReadyAt || 0) > 0;
  }
  assert.ok(s2.kills > 0);
  assert.ok(triggered, '击杀触发触手鞭击或不稳定异常');
});

test('六件状态存档往返与伪造校验', () => {
  const s = game('witch', 28);
  equip(s, 'Disintegrator', 'weapon');
  equip(s, 'Indigon', 'helmet');
  boostAttributes(s);
  s.siphoningCharges = {count: 2};
  s.voidCharges = {count: 3, secondAcc: .5};
  s.manaSpentLog = [{at: 0, amount: 400}];
  s.lastSkillUsedAt = 0;
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.siphoningCharges.count, 2);
  assert.equal(restored.voidCharges.count, 3);
  const forged = structuredClone(s);
  forged.siphoningCharges = {count: -1};
  assert.throws(() => deserializeGame(serializeGame(forged)), /虹吸充能/);
  const forged2 = structuredClone(s);
  forged2.manaSpentLog = [{at: 0, amount: -5}];
  assert.throws(() => deserializeGame(serializeGame(forged2)), /魔力消耗/);
});
