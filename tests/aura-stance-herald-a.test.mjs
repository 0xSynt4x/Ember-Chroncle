import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAuras, persistentSkillRuntime} from '../src/skills/auras.mjs';
import {
  POB_PERSISTENT_AURA_GEMS, resolvePobPersistentAuraGem,
} from '../src/skills/pob-persistent-effect-rules.mjs';
import {canSupport, skillForId, SUPPORTS} from '../src/skills/skill-data.mjs';
import {blessingForGroup} from '../src/skills/reservation-links.mjs';
import {createGame, getStats, perform, generateItem} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
function selected(id, pool = 'mana', level = 20, quality = 0, extra = {}) {
  const source = resolvePobPersistentAuraGem(id, level, quality);
  return {id, instanceId: id + '-' + pool, pool, level,
    stats: source.stats, reservation: source.reservation, ...extra};
}
function calculate(auras, bonuses = {}, state = {}, minion = null) {
  const stats = {
    intelligence: 0, maxMana: 10000, manaCap: 10000, maxHp: 1000,
    armor: 0, regen: 0, resistance: 0, accuracy: 0, critChancePct: 0,
    spellCritChancePct: 0, attackSpeed: 0, castSpeed: 0,
    movementSpeed: 0, manaRegen: 0, manaRecoveryMod: 1, manaRegenPct: 0,
    damagePct: 0, ...bonuses,
  };
  applyAuras({level: 10, elapsed: 0, stance: 'blood', ...state}, stats, minion, auras);
  return stats;
}

test('附加伤害系数按等级需求缩放：愤怒/雷霆/冰捷/雷捷 20 级原值', () => {
  assert.deepEqual(resolvePobPersistentAuraGem('pob-anger', 20).stats,
    {fireMin: 109, fireMax: 155});
  const wrath = resolvePobPersistentAuraGem('pob-wrath', 20).stats;
  assert.equal(wrath.attackLightningMin, 16);
  assert.equal(wrath.attackLightningMax, 248);
  const ice = resolvePobPersistentAuraGem('pob-herald-of-ice', 20).stats;
  assert.equal(ice.attackColdMin, 38);
  assert.equal(ice.attackColdMax, 56);
  const thunder = resolvePobPersistentAuraGem('pob-herald-of-thunder', 20).stats;
  assert.equal(thunder.attackLightningMin, 19);
  assert.equal(thunder.attackLightningMax, 76);
});

test('光环集合按 aura tag：含骄傲与血肉与岩石，捷移出', () => {
  const ids = POB_PERSISTENT_AURA_GEMS.map(gem => gem.id);
  assert.ok(ids.includes('pob-pride'));
  assert.ok(ids.includes('pob-flesh-and-stone'));
  for (const herald of ['pob-herald-of-ash', 'pob-herald-of-ice', 'pob-herald-of-thunder'])
    assert.equal(ids.includes(herald), false, herald);
  assert.equal(ids.includes('pob-blood-and-sand'), false);
});

test('捷不吃光环效果，只吃捷效果；品质给元素伤害提高', () => {
  const plain = calculate([selected('pob-herald-of-ice')]);
  const auraBoosted = calculate([selected('pob-herald-of-ice')], {auraEffectPct: 1});
  assert.equal(auraBoosted.attackColdMin, plain.attackColdMin);
  const heraldBoosted = calculate([selected('pob-herald-of-ice')], {heraldEffectPct: .5});
  assert.equal(heraldBoosted.attackColdMin, 57); // trunc(38 * 1.5)
  const quality = calculate([selected('pob-herald-of-ice', 'mana', 20, 20)]);
  near(quality.coldPct, .15);
  const ash = calculate([selected('pob-herald-of-ash', 'mana', 20, 20)]);
  near(ash.firePct, .15);
  near(ash.spellFireMorePct, .12);
});

test('坚定固定护甲 2051 与护甲总增，憎恨 18% 冰霜总增，final 独立通道', () => {
  const det = calculate([selected('pob-determination')]);
  assert.equal(det.armor, 2051);
  near(det.armorMorePct, .49);
  assert.equal(det.armorPct || 0, 0);
  const hatred = calculate([selected('pob-hatred')]);
  near(hatred.extraPhysCold, .25);
  near(hatred.coldMorePct, .18);
  const grace = calculate([selected('pob-grace')]);
  near(grace.evasionMorePct, .29);
  assert.equal(grace.evasionRating, 2575);
  const zealotry = calculate([selected('pob-zealotry')]);
  near(zealotry.spellMorePct, .15);
  assert.equal(zealotry.spellDamagePct || 0, 0);
  const malevolence = calculate([selected('pob-malevolence')]);
  near(malevolence.dotMorePct, .2);
  assert.equal(malevolence.dotPct || 0, 0);
  const wrath = calculate([selected('pob-wrath')]);
  near(wrath.spellLightningMorePct, .21);
});

test('光环效果缩放取整：百分比整点、固定值整数', () => {
  const purity = calculate([selected('pob-purity-of-fire')], {auraEffectPct: .5});
  near(purity.maxFireResistance, .06); // trunc(4% * 1.5)
  near(purity.fireResistance, .61); // trunc(41% * 1.5)
  const anger = calculate([selected('pob-anger')], {auraEffectPct: .1});
  assert.equal(anger.fireMin, 119); // trunc(109 * 1.1)
  assert.equal(anger.fireMax, 170);
});

test('血肉与岩石：沙姿态致盲+非附近攻击总减15%，血姿态残废承伤吃光环效果', () => {
  const sand = calculate(
    [selected('pob-flesh-and-stone', 'mana', 20, 0, {stanceCooldown: 1})],
    {}, {stance: 'sand'});
  assert.equal(sand.sandBlind, 1);
  near(sand.sandAttackHitTaken, -.15);
  const blood = calculate(
    [selected('pob-flesh-and-stone', 'mana', 20, 0, {stanceCooldown: 1})],
    {auraEffectPct: 1}, {stance: 'blood'});
  near(blood.bloodPhysicalHitTaken, .22);
  assert.equal(blood.sandBlind || 0, 0);
});

test('残废辅助可支持血肉与岩石，慷慨不可支持敌方光环', () => {
  const maim = SUPPORTS.find(gem => gem.id === 'pob-support-maim');
  assert.equal(canSupport(maim, skillForId('pob-flesh-and-stone')), true);
  const generosity = SUPPORTS.find(gem => gem.id === 'pob-support-generosity');
  assert.equal(canSupport(generosity, skillForId('pob-pride')), false);
  assert.equal(canSupport(generosity, skillForId('pob-flesh-and-stone')), false);
  assert.equal(canSupport(generosity, skillForId('pob-anger')), true);
});

test('友军份额补齐：速度/命中/暴击/抗性/附加伤害入 allyAura', () => {
  const stats = calculate([
    selected('pob-haste'), selected('pob-precision'),
    selected('pob-purity-of-fire'), selected('pob-anger'),
  ], {maxMana: 1000, manaCap: 100000});
  near(stats.allyAura.attackSpeed, .24 * .5);
  near(stats.allyAura.accuracy, 701 * .5);
  near(stats.allyAura.critChancePct, .58 * .5);
  near(stats.allyAura.fireResistance, .41 * .5);
  near(stats.allyAura.maxFireResistance, .04 * .5);
  near(stats.allyAura.fireMin, 109 * .5);
});

test('生命保留效率无智力公式', () => {
  const stats = calculate([selected('pob-vitality', 'life')], {intelligence: 1000});
  assert.equal(stats.lifeReservationEfficiency, 0);
  const bonus = calculate([selected('pob-vitality', 'life')],
    {intelligence: 1000, lifeReservationEfficiencyBonus: .3});
  near(bonus.lifeReservationEfficiency, .3);
});

test('永恒祝福覆盖召唤与捷的魔力保留', () => {
  const eternal = selected('pob-hatred', 'mana', 20, 0, {
    blessing: {type: 'eternal', auraEffectPct: .19, cost: 0},
    reservation: {manaPct: 0, manaPercentPresent: true, lifePct: 0,
      lifePercentPresent: false, manaFlat: null, lifeFlat: null},
  });
  const stats = calculate([eternal, selected('pob-herald-of-ice')],
    {}, {}, {manaPercent: 25, lifePercent: 0, aura: true, available: true});
  assert.equal(stats.minionReservationActive, false);
  assert.match(stats.minionReservation.pauseReason, /永恒祝福/);
  const herald = stats.persistentSkillStatus['pob-herald-of-ice-mana'];
  assert.equal(herald.active, false);
  assert.match(herald.pauseReason, /永恒祝福/);
  assert.equal(stats.persistentSkillStatus['pob-hatred-mana'].active, true);
});

test('祝福品质：三种祝福都给光环效果', () => {
  for (const id of ['pob-support-divine-blessing',
    'pob-support-eternal-blessing', 'pob-support-guardians-blessing']) {
    const support = SUPPORTS.find(gem => gem.id === id);
    const group = {
      supports: [{definition: support,
        instance: {level: 20, quality: 20}, qualityBonus: 0, levelBonus: 0}],
      active: [],
    };
    const blessing = blessingForGroup(group, skillForId('pob-hatred'), {});
    assert.ok(blessing, id);
    // Level-20 row plus trunc(0.25 * 20) = 5 quality points.
    const base = {divine: 29, eternal: 19, guardian: 27}[blessing.type];
    near(blessing.auraEffectPct, (base + 5) / 100);
  }
});

test('姿态冷却吃姿态冷却恢复天赋', () => {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s);
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  const gem = createGemInstance(s, 'pob-blood-and-sand', {level: 6});
  assert.ok(perform(s, 'gem-socket', {slot: 'body', index: 0, id: gem.id}).ok);
  const base = persistentSkillRuntime(s, getStats(s))
    .find(entry => entry.id === 'pob-blood-and-sand');
  const boosted = persistentSkillRuntime(s,
    {...getStats(s), stanceCooldownRecoveryPct: 1})
    .find(entry => entry.id === 'pob-blood-and-sand');
  assert.ok(base.stanceCooldown > 0);
  assert.ok(boosted.stanceCooldown < base.stanceCooldown);
});
