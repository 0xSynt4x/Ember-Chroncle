// B8 batch differential tests: system linkage (minions, auras /
// reservation, flasks, warcries, totems, curses on hit/block and on the
// player, block/evade/suppress/ward, crit) and the special states left
// from B6 (Headhunter-family modifier stealing, Doppelganger
// Insane/Sane, Annihilation's Approach, Mageblood), plus B9 jewel
// channels that needed combat state. Each test compares against the
// no-item / zero-state baseline so an estimated substitute cannot pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharges} from '../src/combat/charges.mjs';
import {uniqueSystems, uniqueSystemsStats, uniqueSystemsLateStats,
  uniqueSystemsFinalStats, uniqueSystemsOnKill, uniqueSystemsOnHit,
  uniqueSystemsOnBlock, uniqueSystemsOnHitTaken, uniqueSystemsTick,
  applyCurseToPlayer, applyUniqueCurse, playerCurseCount,
  validateUniqueSystems, magebloodSlots}
  from '../src/combat/unique-systems.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {enemyDefense} from '../src/combat/defense.mjs';
import {unresolvedUniqueJewelLines, UNIQUE_JEWEL_POOL_EXCLUSIONS}
  from '../src/game/unique-jewels.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
function stateWith(english, slot = 'belt') {
  const def = find(english);
  assert.ok(def, english);
  return {elapsed: 0, level: 90, playerHp: 1000, playerEs: 0, mana: 500,
    barrier: 0, equipment: {[slot]: {uniqueId: def.id, uniqueValues: []}},
    charges: createCharges({enabled: true,
      sources: {power: true, frenzy: true, endurance: true}}),
    allies: {units: []}, playerAilments: {bleeds: []},
    recent: {}, flasks: [], enemy: null, uniqueSkillState: {buffs: {}}};
}
const skill = {tags: ['攻击', '近战']};
const baseResult = () => ({damagePct: 0, attackSpeed: 0, castSpeed: 0,
  movementSpeed: 0, block: 0, spellBlock: 0, critChance: .1, critMulti: 1.5,
  critChancePct: 0, resistance: 0, fireResistance: 0, coldResistance: 0,
  lightningResistance: 0, chaosResistance: 0, hpPct: 0, manaPct: 0,
  energyShieldPct: 0, energyShield: 0, ward: 0, wardPct: 0, minionPct: 0,
  minionLifePct: 0, flaskEffectPct: 0, areaOfEffectPct: 0,
  actionSpeedPct: 0, lifeRegenPct: 0, elementalPct: 0});
const fold = (s, result = baseResult(), sk = skill) =>
  uniqueSystemsStats(s, sk, result);
const ctx = (extra = {}) => ({rng: () => 0, healFlat: () => {},
  selfDamage: () => {}, grantVaalSoul: () => {}, ...extra});

test('召唤专属：附加伤害/家族 more/上限系数/Avatar 通道', () => {
  const clay = fold(stateWith('Clayshaper', 'weapon'));
  assert.ok(clay.minionAddedFlat.golem.physical[0] > 0);
  const mont = fold(stateWith("Mon'tregul's Grasp", 'weapon'));
  assert.equal(mont.minionZombieCapFactor, .5);
  assert.equal(mont.minionZombieLifeFlat, 5000);
  assert.ok(mont.minionFamilyMore.zombie > 0);
  const ironState = stateWith('The Iron Mass', 'weapon');
  ironState.recent = {mainHandHit: ironState.elapsed};
  const iron = fold(ironState);
  assert.equal(iron.minionFamilyMore.skeleton, 2); // triple damage
  const earendel = fold(stateWith("Earendel's Embrace", 'weapon'));
  assert.equal(earendel.skeletonAvatarOfFire, 1);
  const covenant = fold(stateWith('Mark of the Red Covenant', 'helmet'));
  assert.equal(covenant.minionSrsCapFactor, .25);
  const speaker = fold(stateWith("Speaker's Wreath", 'helmet'));
  assert.equal(speaker.minionOnlyKillIgnited, 1);
  const chains = fold(stateWith('Chains of Command', 'body'));
  assert.equal(chains.nonAnimatedMinionsForbidden, 1);
});

test('召唤联动作用于你：Scourge/Rigwald 按比例折叠', () => {
  const s = stateWith('The Scourge', 'weapon');
  const r = fold(s, {...baseResult(), minionPct: 2});
  uniqueSystemsLateStats(s, skill, r, 'early');
  assert.ok(r.damagePct > 0);
  const s2 = stateWith("Rigwald's Hunt", 'helmet');
  const r2 = fold(s2, {...baseResult(), minionLifePct: 1});
  uniqueSystemsLateStats(s2, skill, r2, 'early');
  assert.ok(r2.hpPct > 0);
});

test('光环/抗性：反转、最低抗、设定值、负抗', () => {
  const rak = stateWith("Rakiata's Dance", 'weapon');
  const r = fold(rak);
  assert.equal(r.enemyElementalResistInverted, 1);
  const enemy = {isBoss: true, hp: 100, monsterMods: []};
  const def = enemyDefense(rak, enemy, r);
  assert.ok(def.resistance.fire < 0); // boss 40% inverted
  const admiral = fold(stateWith('The Admiral', 'body'));
  assert.equal(admiral.enemyLowestElementalResist, 1);
  const cowl = stateWith('Cowl of the Cryophile', 'helmet');
  const rc = fold(cowl);
  uniqueSystemsFinalStats(cowl, skill, rc);
  assert.equal(rc.coldResistance, .75);
  const anni = stateWith('The Annihilating Light', 'weapon');
  const ra = fold(anni);
  assert.ok(ra.reducedElementalResistPct > 0);
  ra.uncappedResistances = {fire: -.5, cold: -.5, lightning: -.5, chaos: 0};
  uniqueSystemsFinalStats(anni, skill, ra);
  assert.equal(ra.fireResistance, -.5);
});

test('保留：无保留技能、捷保留 45%、生命保留效率', () => {
  const snow = fold(stateWith('The Snowblind Grace', 'body'));
  assert.deepEqual(snow.noReservationSkillIds, ['pob-arctic-armour']);
  const calamity = fold(stateWith('The Coming Calamity', 'body'));
  assert.equal(calamity.heraldReservation45, 1);
  const blood = fold(stateWith('Bloodseeker', 'weapon'));
  assert.ok(blood.lifeReservationEfficiencyBonus > 0);
});

test('Mageblood：左数魔法功能药剂常驻且不可主动使用', () => {
  const s = stateWith('Mageblood', 'belt');
  s.flasks = [
    {flask: {baseId: 'granite', rarity: 'magic'}, charges: 0, activeUntil: 0},
    {flask: {baseId: 'diamond', rarity: 'magic'}, charges: 0, activeUntil: 0},
    {flask: {baseId: 'ruby', rarity: 'rare'}, charges: 0, activeUntil: 0},
    {flask: {baseId: 'life', rarity: 'magic'}, charges: 0, activeUntil: 0},
  ];
  const slots = magebloodSlots(s);
  assert.ok(slots.length >= 2);
  assert.ok(slots.every(slot => slot.flask.rarity === 'magic'));
  const r = fold(s);
  assert.ok(r.magebloodFlasks >= 2);
  assert.ok(slots[0].activeUntil > s.elapsed);
  // Text channel no longer estimates flask effect.
  assert.deepEqual(uniqueLineStats(
    'Leftmost (2-4) Magic Utility Flasks constantly apply their Flask Effects to you'),
    {cut: true});
});

test('药剂联动：Khatal 禁用、Umbilicus 转召唤、Screams 神龛', () => {
  const khatal = fold(stateWith("Khatal's Geyser", 'belt'));
  assert.equal(khatal.cantUseLifeFlasks, 1);
  assert.equal(khatal.manaFlaskNoQueue, 1);
  const umb = fold(stateWith('Umbilicus Immortalis', 'belt'));
  assert.equal(umb.flasksApplyToMinionsOnly, 1);
  const screams = fold(stateWith('Screams of the Desiccated', 'belt'));
  assert.equal(screams.accelerationShrine, 1);
  assert.ok(screams.actionSpeedPct > 0);
});

test('战吼：冷却设定、无限威力、忽略冷却、生命消耗', () => {
  const aldhih = fold(stateWith('Al Dhih', 'weapon'));
  assert.equal(aldhih.warcryCooldownSet, 4);
  const red = fold(stateWith('Redblade Banner', 'offhand'));
  assert.equal(red.warcryInfinitePower, 1);
  const howl = fold(stateWith('Howlcrack', 'helmet'));
  assert.equal(howl.warcryIgnoreCooldown, 1);
  assert.equal(howl.warcryLifeCostPct, .15);
  const echoes = fold(stateWith('Echoes of Creation', 'helmet'));
  assert.equal(echoes.warcryCooldownUse, 1, '+1 cooldown use, not extra exerts');
  assert.equal(echoes.extraExerts || 0, 0);
  assert.equal(echoes.warcryExertSacrificePct, .15);
});

test('图腾：持续/范围/吸血/承伤转移/同类上限', () => {
  const crust = fold(stateWith("The Crustacean's Call", 'amulet'));
  assert.ok(crust.totemDurationPct > 0);
  const troll = fold(stateWith('Trolltimber Spire', 'offhand'));
  assert.ok(troll.totemAreaPct > 0);
  assert.ok(troll.totemLeechPct > 0);
  const dawn = fold(stateWith('Dawnstrider', 'boots'));
  assert.ok(dawn.totemDamageSharePct > 0);
  const cadigan = fold(stateWith("Cadigan's Authority", 'helmet'));
  assert.equal(cadigan.totemSameTypeCap, 2);
});

test('诅咒命中/格挡施加 + 诅咒上限（Anathema）', () => {
  const s = stateWith('Dreadarc', 'weapon');
  s.enemy = {hp: 1000, maxHp: 1000, rarity: 'normal', monsterMods: [],
    curseGems: {}};
  const r = fold(s);
  uniqueSystemsOnHit(s, r, {critical: false}, ctx());
  assert.ok(Object.keys(s.enemy.curseGems).length >= 1);
  const entry = Object.values(s.enemy.curseGems)[0];
  assert.equal(entry.itemCurse, true);
  const anathema = fold(stateWith('Anathema', 'ring'));
  assert.equal(anathema.curseLimitSet, 3);
});

test('玩家被诅咒系统：施加、折叠、免疫、Self-Flagellation 计数', () => {
  const s = stateWith('Soul Mantle', 'body');
  const r = fold(s);
  applyCurseToPlayer(s, r, 'Enfeeble', 8);
  assert.equal(playerCurseCount(s), 1);
  const r2 = fold(s);
  assert.ok(r2.playerEnfeebled > 0);
  assert.ok(r2.damagePct < 0);
  // Curse limit on the player defaults to 1.
  applyCurseToPlayer(s, r, 'Vulnerability', 8);
  assert.equal(playerCurseCount(s), 1);
  const s2 = stateWith('Soul Mantle', 'body');
  const r3 = fold(s2, {...baseResult(), damagePerPlayerCursePct: .15,
    additionalCurseOnPlayer: 1});
  applyCurseToPlayer(s2, r3, 'Enfeeble', 8);
  applyCurseToPlayer(s2, r3, 'Vulnerability', 8);
  assert.equal(playerCurseCount(s2), 2);
  const r4 = fold(s2, {...baseResult(), damagePerPlayerCursePct: .15});
  assert.ok(r4.damagePct > -.15); // +30% from two curses offsets Enfeeble
});

test('格挡联动：Lucky/Unlucky、不能格挡/闪避、Ward 通道', () => {
  const svalinn = stateWith('Svalinn', 'offhand');
  const r = fold(svalinn, {...baseResult(), block: .5});
  uniqueSystemsFinalStats(svalinn, skill, r);
  assert.ok(r.block > .5);
  const monastery = stateWith('The Monastery Bell', 'offhand');
  const r2 = fold(monastery, {...baseResult(), block: .5});
  uniqueSystemsFinalStats(monastery, skill, r2);
  assert.ok(r2.block < .5);
  const apple = fold(stateWith('The Eternal Apple', 'offhand'));
  assert.equal(apple.cannotBlock, 1);
  const ezomyte = fold(stateWith('Ezomyte Hold', 'offhand'));
  assert.equal(ezomyte.cannotEvade, 1);
  const faith = fold(stateWith('Faithguard', 'helmet'));
  assert.ok(faith.wardRestorationPct > 0);
  assert.equal(faith.esIncreasesToWard, 1);
});

test('暴击联动：上限、倍率设定、less、不能暴击', () => {
  const winds = stateWith('The Winds of Fate', 'weapon');
  const r = fold(winds, {...baseResult(), critChance: .9});
  uniqueSystemsFinalStats(winds, skill, r);
  assert.equal(r.critChance, .5);
  const maligaro = stateWith("Maligaro's Virtuosity", 'gloves');
  const r2 = fold(maligaro);
  uniqueSystemsFinalStats(maligaro, skill, r2);
  assert.equal(r2.critMulti, 3);
  const mary = stateWith("Marylene's Fallacy", 'amulet');
  const r3 = fold(mary, {...baseResult(), critChance: .5});
  uniqueSystemsFinalStats(mary, skill, r3);
  assert.ok(Math.abs(r3.critChance - .3) < 1e-9);
  assert.equal(r3.critCullingStrike, .1);
  const sand = fold(stateWith('Sandstorm Visage', 'helmet'));
  assert.equal(sand.noCrit, 1);
});

test('Headhunter：击杀稀有怪偷词缀 60 秒并折叠', () => {
  const s = stateWith('Headhunter', 'belt');
  const r = fold(s);
  const rare = {rarity: 'rare', hp: 0, monsterMods: ['hasted', 'deadly']};
  uniqueSystemsOnKill(s, r, rare, ctx());
  assert.equal(uniqueSystems(s).stolen.length, 1);
  assert.equal(uniqueSystems(s).stolen[0].until, 60);
  const r2 = fold(s);
  assert.ok(r2.stolenModCount >= 2);
  assert.ok(r2.attackSpeed > 0);
  s.elapsed = 61;
  const r3 = fold(s);
  assert.equal(r3.stolenModCount, undefined);
});

test('Replica Headhunter：几率偷魔法怪词缀', () => {
  const s = stateWith('Replica Headhunter', 'belt');
  const r = fold(s);
  uniqueSystemsOnKill(s, r,
    {rarity: 'magic', hp: 0, monsterMods: ['hasted']}, ctx({rng: () => 0}));
  assert.equal(uniqueSystems(s).stolen.length, 1);
  const s2 = stateWith('Replica Headhunter', 'belt');
  uniqueSystemsOnKill(s2, fold(s2),
    {rarity: 'magic', hp: 0, monsterMods: ['hasted']}, ctx({rng: () => .99}));
  assert.equal(uniqueSystems(s2).stolen.length, 0);
});

test('Doppelgänger：清醒减伤+回复，疯狂暴击 more', () => {
  const s = stateWith("Doppelgänger Guise", 'body');
  const sane = fold(s);
  assert.equal(sane.insane, 0);
  assert.ok(sane.saneLessPhysChaosPct > 0);
  uniqueSystemsOnHitTaken(s, sane, {critical: false, damage: 100}, ctx());
  assert.ok(uniqueSystems(s).saneRegenUntil > 0);
  s.uniqueSkillState.buffs.Unhinge = 5;
  const insane = fold(s);
  assert.equal(insane.insane, 1);
  assert.ok(insane.critMorePct > 0);
  assert.equal(insane.destroyOnKill, 1);
});

test("Annihilation's Approach：Flame-Touched 自伤与肾上腺素", () => {
  const s = stateWith("Annihilation's Approach", 'boots');
  s.uniqueSkillState.buffs['Approaching Flames'] = 5;
  const r = fold(s);
  assert.equal(r.flameTouched, 1);
  let fire = 0;
  uniqueSystemsTick(s, r, 1, ctx({selfDamageFire: amount => { fire += amount; }}));
  assert.equal(fire, 6000);
  assert.ok(s.adrenalineUntil > 0);
});

test('B9 珠宝通道：未解决清单与整件排除收尾', () => {
  const unresolved = unresolvedUniqueJewelLines();
  assert.ok(unresolved.length <= 15, unresolved.join('\n'));
  // Whole-item exclusions, each with its missing-system reason registered
  // in UNIQUE_JEWEL_POOL_EXCLUSIONS (实现不了整件不进池).
  assert.deepEqual(Object.keys(UNIQUE_JEWEL_POOL_EXCLUSIONS).sort(),
    ['ancient-waystones', 'combat-focus-cobalt', 'combat-focus-crimson',
     'combat-focus-viridian', 'corrupted-energy', 'dead-reckoning',
     'dissolution-of-the-flesh', 'divine-inferno', 'hazardous-research',
     'inspired-learning', 'mutated-growth', 'overwhelming-odds',
     'rapid-expansion', 'ring-of-blades', 'shattered-chains',
     'spirit-guards', 'steel-spirit', 'unending-hunger', 'violent-dead',
     'volley-fire', 'warriors-tale', 'winters-bounty']);
});

test('B9 珠宝状态机：Fragile Regrowth / 每秒流失充能 / 强度', () => {
  const s = stateWith('Headhunter', 'belt');
  const r = {...baseResult(), fragileRegrowthMax: 10,
    fragileRegrowthRegenPct: .007, fragileRegrowthPerSecond: 1,
    fragileRegrowthLoseAllOnHit: 1, losePowerPerSecond: 1};
  s.charges.minimum.power = 0;
  s.charges.stacks.power.push({remaining: 10});
  uniqueSystemsTick(s, r, 3, ctx());
  assert.equal(uniqueSystems(s).fragileStacks, 3);
  assert.equal(s.charges.stacks.power.length, 0);
  uniqueSystemsOnHitTaken(s, r, {critical: false, damage: 10}, ctx());
  assert.equal(uniqueSystems(s).fragileStacks, 0);
  s.intensityStacks = 1;
  uniqueSystemsTick(s, r, 1, ctx({}));
  const r2 = {...r, intensityGainPerHalfSecond: 1};
  uniqueSystemsTick(s, r2, 1, ctx());
  assert.ok(s.intensityStacks > 1);
});

test('存档校验：uniqueSystems 结构', () => {
  const raw = {uniqueSystems: {stolen: [{mods: ['hasted'], until: 60}],
    playerCurses: {}}};
  validateUniqueSystems(raw);
  assert.throws(() => validateUniqueSystems(
    {uniqueSystems: {stolen: 'x', playerCurses: {}}}));
  validateUniqueSystems({}); // missing state allowed
});

test('未接管行如实不生效，不估数值', () => {
  // 2026-12-27 空间批后激进/聚焦幸运已真实现，文本通道 cut 防双计。
  assert.deepEqual(uniqueLineStats('Minions are Aggressive'), {cut: true});
  assert.equal(uniqueLineStats('Totems have 100% increased Movement Speed'), null);
  assert.deepEqual(uniqueLineStats('Your Critical Strike Chance is Lucky while Focused'), {cut: true});
  assert.equal(uniqueLineStats('You have Elemental Conflux if the stars are aligned'), null);
});
