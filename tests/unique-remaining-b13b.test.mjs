import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {incomingParts} from '../src/combat/defense.mjs';
const incomingDamageBySource=(s,r,raw)=>incomingParts(s,r,raw,false,false);
import {paymentPool, paySkillCost, drainHit, tickRecovery} from '../src/combat/survival.mjs';
import {advanceLeech, createLeechState as createLeech} from '../src/combat/leech.mjs';
import {applyRageStats} from '../src/combat/rage.mjs';
import {applyCurseToPlayer, applyUniqueCurse} from '../src/combat/unique-systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// B13b remaining sweep: differential tests. Text rules must produce the
// key, and the combat consumer must change behaviour with vs without it.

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

test('B13b 文本规则生产真键（承伤转化/平坦/护甲适用/消耗/吸血/怒火）', () => {
  assert.deepEqual(uniqueLineStats('20% of Fire Damage from Hits taken as Cold Damage'),
    {fireTakenAsCold: .2});
  assert.deepEqual(uniqueLineStats('40% of Elemental Damage from Hits taken as Physical Damage'),
    {fireTakenAsPhysical: .4, coldTakenAsPhysical: .4, lightningTakenAsPhysical: .4});
  assert.deepEqual(uniqueLineStats('-50 Fire Damage taken from Hits'),
    {flatFireReduction: 50});
  assert.deepEqual(uniqueLineStats('Armour also applies to Lightning Damage taken from Hits'),
    {armorAppliesLightning: 1});
  assert.deepEqual(uniqueLineStats('Attacks Cost Life instead of Mana'), {attackLifeCost: 1});
  assert.deepEqual(uniqueLineStats('Skills Cost Energy Shield instead of Mana or Life'), {esCost: 1});
  assert.deepEqual(uniqueLineStats('Maximum Recovery per Energy Shield Leech is Doubled'),
    {energyShieldLeechCapPct: 1});
  assert.deepEqual(uniqueLineStats('Gain an Endurance Charge when you are Hit'),
    {enduranceChargeOnHit: 1});
  assert.deepEqual(uniqueLineStats('Maximum Rage is Halved'), {maxRageHalved: 1});
  assert.deepEqual(uniqueLineStats('Summoned Skeletons take 22.5% of their Maximum Life per second as Fire Damage'),
    {skeletonDegenFirePct: .225});
  assert.deepEqual(uniqueLineStats('20% less Attack Speed'), {attackSpeedLessPct: .2});
  assert.deepEqual(uniqueLineStats('Your Movement Speed is 150% of its base value'),
    {movementSpeedSet: 1.5});
  assert.deepEqual(uniqueLineStats('You have no Intelligence'), {noIntelligence: 1});
});

test('承伤转化 from Hits 与平坦承伤在 defense 真结算', () => {
  const base = {seed: 1, enemy: {distance: 30}, elapsed: 0};
  const stats = {reduction: 0, physicalReduction: 0, fireResistance: 0,
    coldResistance: 0, lightningResistance: 0, chaosResistance: 0};
  const plain = incomingDamageBySource(structuredClone(base), stats, 1000, 1);
  const shifted = incomingDamageBySource(structuredClone(base),
    {...stats, fireTakenAsCold: 1, coldResistance: .75}, 1000, 1);
  assert.ok(shifted.attack + shifted.spell < plain.attack + plain.spell,
    'fire taken as cold is resisted by cold resistance');
  const flat = incomingDamageBySource(structuredClone(base),
    {...stats, flatPhysicalTakenExtra: 100}, 1000, 1);
  assert.ok(Math.abs((flat.attack - plain.attack) - 100) < 1e-6);
});

test('护甲适用闪电/混沌后置减伤，绕盾份额暂存', () => {
  const base = {seed: 1, enemy: {distance: 30}, elapsed: 0};
  const stats = {reduction: .5, physicalReduction: 0, fireResistance: 0,
    coldResistance: 0, lightningResistance: 0, chaosResistance: 0};
  const plain = incomingDamageBySource(structuredClone(base), stats, 1000, 1);
  const armoured = incomingDamageBySource(structuredClone(base),
    {...stats, armorAppliesFire: 1, armorAppliesCold: 1, armorAppliesLightning: 1, armorAppliesChaos: 1}, 1000, 1);
  assert.ok(armoured.attack + armoured.spell < plain.attack + plain.spell);
  const state = structuredClone(base);
  incomingDamageBySource(state, {...stats, physicalBypassEsPct: 1}, 1000, 1);
  assert.ok(state.pendingEsBypassShare > 0);
});

test('消耗池：攻击耗生命 / 技能耗护盾 / Covenant 额外成本', () => {
  const mk = extra => ({
    state: {playerHp: 1000, barrier: 500, mana: 0, elapsed: 0,
      charges: {enabled: false}, recent: {}},
    stats: {manaCost: 100, linkedBaseManaCost: 100, skillLifeCost: 0,
      skillShieldCost: 0, manaCap: 100, maxMana: 100, barrierMax: 500,
      skillTags: ['攻击'], ...extra},
  });
  let {state, stats} = mk({attackLifeCost: 1});
  assert.equal(paymentPool(state, stats, true), 'playerHp');
  paySkillCost(state, stats, 'playerHp');
  assert.equal(state.playerHp, 900);
  ({state, stats} = mk({esCost: 1}));
  assert.equal(paymentPool(state, stats, false), 'barrier');
  paySkillCost(state, stats, 'barrier');
  assert.equal(state.barrier, 400);
  ({state, stats} = mk({covenantLifeCostPct: .5}));
  state.mana = 100;
  assert.equal(paymentPool(state, stats, false), 'mana');
  paySkillCost(state, stats, 'mana');
  assert.equal(state.playerHp, 950, 'covenant life cost is 50% of base mana cost');
});

test('吸血 instant 与 overleech 不在满血清实例', () => {
  const state = {playerHp: 500, mana: 0, barrier: 0, elapsed: 0,
    leech: createLeech()};
  const stats = {maxHp: 1000, fullLife: 1000, manaCap: 100, barrierMax: 0,
    energyShield: 0, lifeLeech: .1, physicalLifeLeech: 0, manaLeech: 0, physicalManaLeech: 0, energyShieldLeech: 0, spellEnergyShieldLeech: 0, leechInstantPct: 1,
    lifeLeechCapPct: 0, manaLeechCapPct: 0, energyShieldLeechCapPct: 0,
    lifeLeechSpeedPct: 0, manaLeechSpeedPct: 0, lifeRecoveryMod: 1};
  drainHit(state, stats, 1000, 1, null, false, true);
  assert.equal(state.playerHp, 600, 'instant leech heals immediately');
  const leech = createLeech();
  leech.life.push({rate: 100, remaining: 200, time: 2});
  const kept = advanceLeech(leech, {hp: 1000, maxHp: 1000, mana: 0,
    maxMana: 100, energyShield: 0, maxEnergyShield: 0, dt: .25,
    overleechLife: true});
  assert.ok(kept.state.life.length > 0, 'overleech instance survives full life');
  const cleared = advanceLeech(leech, {hp: 1000, maxHp: 1000, mana: 0,
    maxMana: 100, energyShield: 0, maxEnergyShield: 0, dt: .25});
  assert.equal(cleared.state.life.length, 0);
});

test('The Retch 按实际吸血回复累计混沌伤害', () => {
  const state = {playerHp: 500, mana: 0, barrier: 0, elapsed: 0, lastDamageAt: 0,
    leech: createLeech()};
  state.leech.life.push({rate: 100, remaining: 200, time: 2});
  const stats = {maxHp: 1000, fullLife: 1000, manaCap: 100, barrierMax: 0,
    energyShield: 0, lifeLeechCapPct: 0, manaLeechCapPct: 0,
    energyShieldLeechCapPct: 0, lifeRecoveryMod: 1, manaRecoveryMod: 1,
    esRecoveryMod: 1, retchPct: 2, regen: 0, lifeRegenPct: 0, chargeDelay: 99, chargeRate: 0, lastDamageAt: 0,
    manaRegen: 0, manaCap2: 0};
  tickRecovery(state, stats, .25);
  assert.ok(state.playerHp > 500);
  assert.ok(state.pendingRetchChaos > 0);
});

test('怒火：上限减半与法术怒火', () => {
  const state = {rage: {value: 30}, elapsed: 0};
  const halved = {maxRageHalved: 1, rageWhenHit: 1};
  applyRageStats(state, halved, {tags: ['攻击']});
  assert.equal(halved.rageCap, 15);
  assert.equal(halved.rage, 15);
  const spell = {rageSpell: 1, ragePer200Mana: 8, moreDamagePct: 0};
  applyRageStats(state, spell, {tags: ['法术']});
  assert.equal(spell.rageAttackMore, 0);
  assert.ok(spell.moreDamagePct > 0);
});

test('诅咒持续时间与诅咒效果 less', () => {
  const {state, after} = equipUnique("Atziri's Mirror");
  assert.ok(after.curseDurationOnPlayerPct < 0);
  const id = applyCurseToPlayer(state, after, 'Temporal Chains', 8);
  assert.ok(id);
  const entry = Object.values(state.uniqueSystems.playerCurses)[0];
  assert.ok(entry.duration < 8);
  const doedre = equipUnique("Doedre's Skin");
  assert.ok(doedre.after.curseEffectLessPct > 0);
  doedre.state.enemy = {hp: 100, maxHp: 100, curseGems: {}};
  applyUniqueCurse(doedre.state, doedre.after, 'Vulnerability');
  const curse = Object.values(doedre.state.enemy.curseGems)[0];
  assert.ok(curse.scale < 1);
});

test('装备差分：Chin Sol / Stampede / Actum / Emberwake / Wilma', () => {
  const chin = equipUnique('Chin Sol');
  chin.state.enemy = {distance: 10, hp: 100, maxHp: 100, ailments: []};
  const close = getStats(chin.state);
  chin.state.enemy.distance = 35;
  const far = getStats(chin.state);
  assert.ok((close.moreDamagePct || 0) >= (far.moreDamagePct || 0));
  const stampede = equipUnique('The Stampede');
  assert.equal(stampede.after.movementSpeed, 1.5);
  const actum = equipUnique('Actum');
  assert.equal(actum.after.intelligence, 0);
  const emberwake = equipUnique('Emberwake');
  assert.ok(emberwake.after.burningLessPct > 0);
  const wilma = equipUnique("Wilma's Requital");
  assert.ok(wilma.after.castSpeedAppliesToAttackSpeed);
});

test('已实现未登记词条登记为 implemented-cut（uniqueLineStats 返回 cut）', () => {
  for (const text of [
    'When you Kill a Rare monster, you gain its Modifiers for 60 seconds',
    'Take 6000 Fire Damage per Second while Flame-Touched',
    'Regenerate 10% Life over one second when Hit while Sane',
    'When you Kill a Shocked Enemy, inflict an equivalent Shock on each nearby Enemy',
    '50% more Damage with Arrow Hits at Close Range',
    'Every 8 seconds, gain Avatar of Fire for 4 seconds',
    'Enemies Blinded by you cannot inflict Damaging Ailments',
  ]) assert.deepEqual(uniqueLineStats(text), {cut: true}, text);
});
