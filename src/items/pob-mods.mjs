import {ITEM_BASES, UNIQUE_BASES} from '../data/item-base-data.mjs';
import {ITEM_BASE_EXTRA} from '../data/item-base-extra.mjs';
import {passiveCombatCondition} from '../data/pob-passive-effects.mjs';
import {gemLevelLabel, gemLevelStat} from '../skills/gem-levels.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {SUPPORTS} from '../skills/skill-data.mjs';
import {POB_BASE_TAG_IDS, POB_UNIQUE_BASE_TAG_IDS, POB_BASE_TAGS, POB_WEIGHT_TABLES, POB_MOD_ROWS, POB_VEILED_ROWS, POB_BENCH_ROWS, POB_ESSENCES, POB_MOD_PRECISION} from '../data/pob-mod-data.mjs';
export {POB_MOD_SOURCE} from '../data/pob-mod-data.mjs';
import {isUnrevealedVeiled} from './affix-groups.mjs';
import {translatedModText, officialModLine} from './equipment-text.mjs';
import {bench319Types, POST_319_EXPLICIT_MOD_IDS, EXPLICIT_319_WEIGHT_OVERRIDES,
  EXPLICIT_319_RESIST_WEAPON_GROUPS, POST_319_VEILED_MOD_IDS} from '../data/version-exclusions.mjs';
import {RESTORED_319_BENCH_ROWS, RESTORED_319_VEILED_ROWS,
  RESTORED_319_VEILED_WEIGHTS} from '../data/bench-319-restored.mjs';
import {EXPLICIT_319_OVERRIDES, EXPLICIT_319_SEALED, VEILED_319_OVERRIDES,
  VEILED_319_SEALED, BENCH_319_OVERRIDES, BENCH_319_SEALED,
  ESSENCE_319_MODS} from '../data/mod-319-overrides.mjs';

// 3.19 alignment (tools/align-mods-319.mjs, PoB v2.21.1): same-id rows
// take the old lines/level/group/weights/types; rows absent in 3.19 are
// sealed from rolling pools but stay registered for stock items.
const SEALED_319 = {
  explicit: new Set([...EXPLICIT_319_SEALED, ...POST_319_EXPLICIT_MOD_IDS]),
  veiled: new Set([...VEILED_319_SEALED, ...POST_319_VEILED_MOD_IDS]),
  bench: new Set(BENCH_319_SEALED),
};
const OVERRIDES_319 = {
  explicit: EXPLICIT_319_OVERRIDES,
  veiled: VEILED_319_OVERRIDES,
  bench: BENCH_319_OVERRIDES,
};
export {isUnrevealedVeiled};

const baseIds = new Map(ITEM_BASES.map((base, index) => [base.id, POB_BASE_TAG_IDS[index]]));
// Unique-only bases (Marble Amulet etc.) carry their own tag entries;
// a bricked unique keeps its base and must roll rare affixes from it.
const uniqueBaseIds = new Set(UNIQUE_BASES.map(base => base.id));
UNIQUE_BASES.forEach((base, index) => baseIds.set(base.id, POB_UNIQUE_BASE_TAG_IDS[index]));
// Hand-added bases reuse the tag entry of a same-slot base (belt/amulet/ring
// pools are slot-wide in PoB), so affix pools match the original.
for(const extra of ITEM_BASE_EXTRA){
  const donor=ITEM_BASES.findIndex(b=>b.slot===extra.slot);
  if(donor>=0)baseIds.set(extra.id,POB_BASE_TAG_IDS[donor]);
}
const baseTypes = new Map([...ITEM_BASES,...UNIQUE_BASES,...ITEM_BASE_EXTRA].map(base => [base.id, base.type]));
const pools = new Map();
const poolIndexes = new WeakMap();
const candidateCache = new Map();
const eligibleCache = new WeakMap();
const elevations = new WeakMap();
const numberPattern = /-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g;
const statRules = new Map();
const linkedSupports = new Map();
for (const gem of SUPPORTS) {
  const effect = GEM_LEVEL_DATA[gem.id]?.effect;
  if (effect?.startsWith('Support')) linkedSupports.set(effect.toLowerCase(),gem);
}

// A rule only matches the entire stat line. A conditional modifier must never
// become an unconditional bonus just because part of its wording is familiar.
function rule(pattern, stat, label, scope = 'global') {
  statRules.set(pattern, {stat, label, scope, scale:pattern.includes('%') ? 100 : 1});
}
for (const [key, stat, label] of [
  ['Strength','strength','力量'], ['Dexterity','dexterity','敏捷'], ['Intelligence','intelligence','智慧'],
  ['all Attributes','allAttributes','全属性'], ['maximum Life','maxHp','最大生命'], ['maximum Mana','bonusMana','最大魔力'],
  ['maximum Energy Shield','energyShield','最大能量护盾'], ['Evasion Rating','evasionRating','闪避值'],
  ['Armour','armor','护甲'], ['Accuracy Rating','accuracy','命中值'],
]) rule(`+# to ${key}`, stat, label, ['armor','evasionRating','energyShield','accuracy'].includes(stat) ? 'byGroup' : 'global');

for (const [key, stat, label] of [
  ['maximum Life','hpPct','最大生命'], ['maximum Mana','manaPct','最大魔力'],
  ['maximum Energy Shield','energyShieldPct','最大能量护盾'], ['Movement Speed','movementSpeed','移动速度'],
  ['Spell Damage','spellDamagePct','法术伤害'], ['Damage','damagePct','伤害'], ['Damage while Leeching','damageWhileLeeching','偷取期间伤害'], ['Elemental Damage','elementalDamagePct','元素伤害'],
  ['Elemental Damage with Attack Skills','elementalAttackPct','攻击技能元素伤害'],
  ['Fire Damage','firePct','火焰伤害'], ['Cold Damage','coldPct','冰霜伤害'], ['Lightning Damage','lightningPct','闪电伤害'],
  ['Chaos Damage','chaosPct','混沌伤害'], ['Attack Speed','attackSpeed','攻击速度'], ['Cast Speed','castSpeed','施法速度'],
  ['Mana Regeneration Rate','manaRegenPct','魔力回复速度'], ['Life Regeneration rate','lifeRegenRatePct','生命回复速度'],
  ['Spell Critical Strike Chance','spellCritChancePct','法术暴击率'], ['Critical Strike Chance with Bows','bowCritChancePct','弓暴击率'],
  ['Damage with Bow Skills','bowPct','弓技能伤害'], ['Damage with Poison','poisonPct','中毒伤害'], ['Damage with Bleeding','bleedPct','流血伤害'],
  ['Bleeding Duration','bleedDurationPct','流血持续时间'], ['Poison Duration','poisonDurationPct','中毒持续时间'],
  ['Ignite Duration','igniteDurationPct','点燃持续时间'], ['total Recovery per second from Life Leech','lifeLeechSpeedPct','每秒生命偷取总恢复量'],
  ['total Recovery per second from Mana Leech','manaLeechSpeedPct','每秒魔力偷取总恢复量'],
  ['total Recovery per second from Energy Shield Leech','energyShieldLeechSpeedPct','每秒能量护盾偷取总恢复量'],
  ['Mana Reservation Efficiency of Skills','manaReservationEfficiency','技能魔力保留效能'],
  ['effect of Non-Curse Auras from your Skills','auraEffectPct','非诅咒光环效果'],
  ['Global Critical Strike Chance','critChancePct','全域暴击率'], ['Global Accuracy Rating','accuracyPct','全域命中值'],
  ['Stun and Block Recovery','stunRecovery','晕眩和格挡恢复'], ['Stun Duration on Enemies','stunDuration','敌人晕眩时间'],
  ['Flask Charges gained','flaskChargeGainPct','药剂充能获取'], ['Energy Shield Recharge Rate','energyShieldRechargePct','能量护盾充能速度'],
  ['Flask Effect Duration','flaskDurationPct','药剂效果持续时间'], ['Flask Life Recovery rate','flaskLifeRecoveryRatePct','药剂生命恢复速度'],
  ['Flask Mana Recovery rate','flaskManaRecoveryRatePct','药剂魔力恢复速度'], ['Light Radius','lightRadiusPct','照亮范围'],
  ['Effect of Tailwind on you','tailwindEffectPct','自身顺风效果'],
  ['Projectile Speed','projectileSpeedPct','投射物速度'],
  ['Area of Effect','areaOfEffectPct','作用范围'],
  ['Life Recovery rate','lifeRecoveryRatePct','生命恢复速度'],
  ['Mana Recovery rate','manaRecoveryRatePct','魔力恢复速度'],
  ['Stun Threshold','stunThresholdPct','晕眩门槛'],
  ['Ignite Duration on Enemies','igniteDurationPct','敌人点燃持续时间'],
  ['Maximum total Mana Recovery per second from Leech','manaLeechCapPct','每秒魔力偷取总恢复量上限'],
  ['Maximum total Energy Shield Recovery per second from Leech','energyShieldLeechCapPct','每秒能量护盾偷取总恢复量上限'],
  ['Energy Shield Recovery rate','energyShieldRecoveryRatePct','能量护盾恢复速度'],
  ['Effect of your Marks','markEffectPct','印记诅咒效果'],
  ['Effect of Non-Damaging Ailments','nonDamagingAilmentEffect','非伤害型异常状态效果'],
  // Generic ailment duration only: the engine already adds ailmentDurationPct
  // to each specific duration, so also writing the specific fields double-counts.
  ['Duration of Ailments on Enemies','ailmentDurationPct','对敌异常状态持续时间'],
  ['Attack Damage','attackPct','攻击伤害'], ['Melee Damage','meleePct','近战伤害'], ['Projectile Damage','projectilePct','投射物伤害'],
  ['Area Damage','areaPct','范围伤害'], ['Damage over Time','dotPct','持续伤害'], ['Skill Effect Duration','skillDurationPct','技能持续时间'],
  ['Strength','strengthPct','力量'], ['Dexterity','dexterityPct','敏捷'], ['Intelligence','intelligencePct','智慧'],
  ['Attributes',['strengthPct','dexterityPct','intelligencePct'],'全属性'],
  ['Rarity of Items found','itemRarity','物品稀有度'],
  ['Quantity of Items found','itemQuantity','物品数量'],
  ['Attack and Cast Speed',['attackSpeed','castSpeed'],'攻击和施法速度'], ['Global Physical Damage','physicalPct','全域物理伤害'],
  ['Mana Cost Efficiency','manaCostEfficiency','魔力消耗效能'], ['Effect of your Curses','curseEffectPct','诅咒效果'],
  ['Maximum total Life Recovery per second from Leech','lifeLeechCapPct','每秒生命偷取总恢复量上限'],
  ['Trap Damage','trapPct','陷阱伤害'], ['Mine Damage','minePct','地雷伤害'],
  ['Trap Throwing Speed','trapThrowSpeed','陷阱投掷速度'], ['Mine Throwing Speed','mineThrowSpeed','地雷投掷速度'],
  ['Trap and Mine Throwing Speed',['trapThrowSpeed','mineThrowSpeed'],'陷阱和地雷投掷速度'],
  ['Totem Placement speed','totemPlacementSpeed','图腾放置速度'], ['Totem Damage','totemPct','图腾伤害'],
  ['Warcry Speed','warcrySpeed','战吼速度'], ['Warcry Buff Effect','warcryBuffEffect','战吼增益效果'],
  ['Warcry Cooldown Recovery Rate','warcryCooldownRecovery','战吼冷却恢复速度'],
  ['Cooldown Recovery Rate','globalCooldownRecovery','全局冷却恢复速度'], ['Impale Effect','impaleEffect','穿刺效果'],
  ['Burning Damage','fireDotPct','燃烧伤害'], ['Physical Damage over Time','physicalDotPct','物理持续伤害'],
  ['Chaos Damage over Time','chaosDotPct','混沌持续伤害'], ['Projectile Attack Damage','projectileAttackPct','投射物攻击伤害'],
]) rule(`#% increased ${key}`, stat, label);
rule('#% chance to Avoid Elemental Ailments','elementalAilmentAvoidance','避免元素异常状态几率');
rule('You take #% reduced Extra Damage from Critical Strikes','reducedExtraCritDamageTaken','受到的暴击额外伤害降低');
rule('Prevent +#% of Suppressed Spell Damage','suppressedDamagePrevented','压制法术伤害时额外阻止伤害');
rule('Nearby Enemies take #% increased Elemental Damage','enemyElementalDamageTakenPct','附近敌人承受元素伤害提高');
rule('Hits have #% chance to ignore Enemy Physical Damage Reduction','ignorePhysicalReductionChance','击中时无视敌人物理减伤几率');

for (const [key, stat, label] of [
  ['Armour','armorPct','护甲'], ['Energy Shield','energyShieldPct','能量护盾'], ['Evasion Rating','evasionRatingPct','闪避值'],
  ['Armour and Evasion',['armorPct','evasionRatingPct'],'护甲和闪避值'],
  ['Armour and Energy Shield',['armorPct','energyShieldPct'],'护甲和能量护盾'],
  ['Evasion and Energy Shield',['evasionRatingPct','energyShieldPct'],'闪避值和能量护盾'],
  ['Armour, Evasion and Energy Shield',['armorPct','evasionRatingPct','energyShieldPct'],'护甲、闪避值和能量护盾'],
  ['Physical Damage','physicalPct','物理伤害'], ['Critical Strike Chance','critChancePct','暴击率'],
]) rule(`#% increased ${key}`, stat, label, 'byGroup');

const elements = [['Fire','火焰'],['Cold','冰霜'],['Lightning','闪电'],['Chaos','混沌']];
const damageTypes = [['Physical','物理'], ...elements];
for (const [type,label] of damageTypes) {
  rule(`#% of ${type} Damage Leeched as Life`, `${type.toLowerCase()}LifeLeech`, `${label}伤害偷取生命`);
}
for (const [index,[element, label]] of elements.entries()) {
  rule(`+#% to ${element} Resistance`, `${element.toLowerCase()}Resistance`, `${label}抗性`);
  rule(`Damage Penetrates #% ${element} Resistance`, `${element.toLowerCase()}Penetration`, `${label}抗性穿透`);
  rule(`Attacks with this Weapon Penetrate #% ${element} Resistance`, `attack${element}Penetration`, `本武器攻击${label}抗性穿透`, 'local');
  rule(`#% of Physical Damage Converted to ${element} Damage`, `physTo${element}`, `物理伤害转为${label}伤害`);
  rule(`#% of Physical Damage from Hits taken as ${element} Damage`, `physicalTakenAs${element}`, `击中物理伤害改为承受${label}伤害`);
  rule(`Gain #% of Physical Damage as Extra ${element} Damage`, `extraPhys${element}`, `按物理伤害额外获得${label}伤害`);
  rule(`+#% to maximum ${element} Resistance`, `max${element}Resistance`, `${label}抗性上限`);
  for (const [other, otherLabel] of elements.slice(index + 1)) {
    rule(`+#% to ${element} and ${other} Resistances`,
      [`${element.toLowerCase()}Resistance`,`${other.toLowerCase()}Resistance`], `${label}和${otherLabel}抗性`);
  }
}
for (const [type, label] of [['Physical','物理'],['Fire','火焰'],['Cold','冰霜'],['Chaos','混沌']]) {
  rule(`+#% to ${type} Damage over Time Multiplier`, `${type.toLowerCase()}DotMultiplier`, `${label}持续伤害加成`);
  rule(`+#% to ${type} Damage over Time Multiplier with Attack Skills`, `attack${type}DotMultiplier`, `攻击技能${label}持续伤害加成`);
}
for (const [pattern, stat, label] of [
  ['+#% to all Elemental Resistances','resistance','全元素抗性'], ['+#% to Global Critical Strike Multiplier','critMulti','全域暴击伤害倍率'],
  ['+#% to all maximum Resistances',['maxFireResistance','maxColdResistance','maxLightningResistance','maxChaosResistance'],'所有抗性上限'],
  ['+# to Armour and Evasion Rating',['armor','evasionRating'],'护甲和闪避值'],
  ['#% additional Physical Damage Reduction','physicalReduction','额外物理伤害减免'],
  ['#% faster start of Energy Shield Recharge','fasterESRecharge','能量护盾充能启动速度'],
  ['Reflects # Physical Damage to Melee Attackers','meleePhysicalReflect','对近战攻击者反射物理伤害'],
  ['Bow Attacks fire # additional Arrows','additionalArrows','弓攻击额外箭矢'],
  ['#% of Damage taken Recouped as Life','lifeRecoup','承受伤害补偿为生命'],
  ['#% of Damage taken Recouped as Mana','manaRecoup','承受伤害补偿为魔力'],
  ['Recover #% of Life on Kill','lifeOnKillPct','击杀恢复最大生命'],
  ['Recover #% of Mana on Kill','manaOnKillPct','击杀恢复最大魔力'],
  ['Recover #% of Energy Shield on Kill','esOnKillPct','击杀恢复最大能量护盾'],
  ['Recover #% of Life when you Block','lifeOnBlockPct','格挡时恢复最大生命'],
  ['Recover #% of your maximum Mana when you Block','manaOnBlockPct','格挡时恢复最大魔力'],
  ['Recover #% of Energy Shield when you Block','esOnBlockPct','格挡时恢复最大能量护盾'],
  ['Gain # Life per Enemy Hit with Spells','spellLifeOnHit','法术击中回复生命'],
  ['Ignites you inflict deal Damage #% faster','igniteFaster','点燃伤害结算速度'],
  ['Poisons you inflict deal Damage #% faster','poisonFaster','中毒伤害结算速度'],
  ['Bleeding you inflict deals Damage #% faster','bleedFaster','流血伤害结算速度'],
  ['Exerted Attacks deal #% increased Damage','exertedAttackDamage','竭尽攻击伤害'],
  ['Channelling Skills have # to Total Mana Cost','channelManaCostFlat','引导技能总魔力消耗'],
  ['Non-Channelling Skills have # to Total Mana Cost','nonChannelManaCostFlat','非引导技能总魔力消耗'],
  ['Socketed Attacks have # to Total Mana Cost','socketedAttackManaCostFlat','插槽内攻击技能总魔力费用'],
  ['+#% to Damage over Time Multiplier','dotMultiplier','持续伤害加成'],
  ['+#% to Damage over Time Multiplier with Attack Skills','attackDotMultiplier','攻击技能持续伤害加成'],
  ['Attacks have +#% to Critical Strike Chance','attackCritFlat','攻击基础暴击率'],
  ['+#% to Spell Critical Strike Chance','spellCritFlat','法术基础暴击率'],
  ['+#% to Critical Strike Multiplier with Bows','bowCritMulti','弓暴击伤害倍率'],
  ['Regenerate #% of Life per second','lifeRegenPct','每秒回复最大生命'],
  ['Regenerate #% of Mana per second','manaRegenFraction','每秒回复最大魔力'],
  ['Gain #% of Elemental Damage as Extra Chaos Damage','extraElementChaos','额外元素伤害的混沌伤害'],
  ['Gain #% of Non-Chaos Damage as extra Chaos Damage','extraNonChaosChaos','按非混沌伤害额外获得混沌伤害'],
  ['Damage Penetrates #% Elemental Resistances','elementalPenetration','元素抗性穿透'],
  ['#% chance to Avoid being Stunned','stunAvoidance','避免晕眩几率'],
  ['#% chance to Avoid being Frozen','freezeAvoidance','避免冰冻几率'],
  ['#% chance to Avoid being Chilled','chillAvoidance','避免冰缓几率'],
  ['#% chance to Avoid being Ignited','igniteAvoidance','避免点燃几率'],
  ['#% chance to Avoid being Shocked','shockAvoidance','避免感电几率'],
  ['#% chance to Freeze, Shock and Ignite',['freezeChance','shockChance','igniteChance'],'冰冻、感电和点燃几率'],
  ['#% chance to deal Double Damage','doubleDamageChance','造成双倍伤害几率'],
  ['Spells have a #% chance to deal Double Damage','spellDoubleDamageChance','法术造成双倍伤害几率'],
  ['#% chance to cause Bleeding on Hit','bleedChance','击中造成流血几率'],
  ['#% chance to Poison on Hit','poisonChance','击中造成中毒几率'],
  ['+# to Dexterity and Intelligence',['dexterity','intelligence'],'敏捷和智慧'],
  ['+# to Strength and Intelligence',['strength','intelligence'],'力量和智慧'],
  ['+# to Strength and Dexterity',['strength','dexterity'],'力量和敏捷'],
  ['#% reduced Enemy Stun Threshold','stunThresholdReduction','敌人晕眩门槛降低'], ['#% reduced Flask Charges used','flaskChargeUsePct','药剂充能消耗降低'],
  ['#% chance for Flasks you use to not consume Charges','flaskNoConsumeChance','使用药剂时不消耗充能几率'],
  ['Flasks applied to you have #% increased Effect','flaskEffectPct','药剂效果'], ['#% Chance to Block Spell Damage','spellBlock','法术格挡'],
  ['+#% Chance to Block Spell Damage','spellBlock','法术格挡'], ['+#% Chance to Block Attack Damage','block','攻击格挡'],
  ['#% Chance to Block Attack Damage','block','攻击格挡'], ['+#% to maximum Chance to Block Attack Damage','maxBlock','攻击格挡上限'],
  ['+#% to maximum Chance to Block Spell Damage','maxSpellBlock','法术格挡上限'],
  ['+#% Chance to Block Attack Damage while Dual Wielding','dualWieldBlock','双持时攻击格挡'],
  ['#% increased Physical Attack Damage while Dual Wielding','dualWieldPhysicalAttackPct','双持时攻击物理伤害'],
  ['Chaos Skills have #% increased Skill Effect Duration','chaosSkillDurationPct','混沌技能效果持续时间'],
  ['Gain # Mana per Enemy Hit with Attacks','attackManaOnHit','攻击击中回复魔力'],
  ['+#% chance to Suppress Spell Damage','suppression','法术压制率'], ['#% chance to Ignite','igniteChance','点燃几率'],
  ['#% chance to Freeze','freezeChance','冻结几率'], ['#% chance to Shock','shockChance','感电几率'],
  ['#% of Physical Attack Damage Leeched as Life','attackPhysicalLifeLeech','物理攻击伤害偷取生命'],
  ['#% of Physical Attack Damage Leeched as Mana','attackPhysicalManaLeech','物理攻击伤害偷取魔力'],
  ['#% of Damage Leeched as Energy Shield','energyShieldLeech','伤害偷取能量护盾'],
  ['#% of Spell Damage Leeched as Energy Shield','spellEnergyShieldLeech','法术伤害偷取能量护盾'],
  ['#% of Fire Damage Leeched as Energy Shield','fireEnergyShieldLeech','火焰伤害偷取能量护盾'],
  ['#% of Cold Damage Leeched as Energy Shield','coldEnergyShieldLeech','冰霜伤害偷取能量护盾'],
  ['#% of Lightning Damage Leeched as Energy Shield','lightningEnergyShieldLeech','闪电伤害偷取能量护盾'],
  ['Regenerate # Life per second','regen','每秒回复生命'], ['Regenerate # Mana per second','bonusManaRegen','每秒回复魔力'],
  ['Gain # Life per Enemy Hit with Attacks','lifeOnHit','攻击击中回复生命'], ['Grants # Life per Enemy Hit','lifeOnHit','击中回复生命'],
  ['Gain # Life per Enemy Killed','lifeOnKill','击杀回复生命'], ['Gain # Mana per Enemy Killed','manaOnKill','击杀回复魔力'],
  ['Minions deal #% increased Damage','minionPct','召唤生物伤害'],
  ['Minions have #% increased maximum Life','minionLifePct','召唤生物最大生命'],
  ['Minions Regenerate #% of Life per second','minionRegenPct','召唤生物每秒回复最大生命'],
  ['Minions have #% increased Attack Speed','minionAttackSpeed','召唤生物攻击速度'],
  ['Minions have #% increased Cast Speed','minionCastSpeed','召唤生物施法速度'],
  ['Minions have #% increased Movement Speed','minionMovementSpeed','召唤生物移动速度'],
  ['#% increased Minion Duration','minionDurationPct','召唤物持续时间'],
  ['#% increased Minion Accuracy Rating','minionAccuracyPct','召唤物命中值'],
  ['+# to maximum number of Raised Zombies','minionZombieLimit','僵尸数量上限'],
  ['+# to maximum number of Skeletons','minionSkeletonLimit','骷髅数量上限'],
  ['+# to maximum number of Spectres','minionSpectreLimit','灵体数量上限'],
  ['+# to maximum number of Summoned Golems','minionGolemLimit','魔像数量上限'],
  ['+# to maximum number of Summoned Phantasms','minionPhantasmLimit','幻灵数量上限'],
  ['Minions have #% increased Attack and Cast Speed',['minionAttackSpeed','minionCastSpeed'],'召唤生物攻击和施法速度'],
  ['Minions have #% increased Critical Strike Chance','minionCritChancePct','召唤生物暴击率'],
  ['Minions have +#% to Critical Strike Multiplier','minionCritMulti','召唤生物暴击伤害倍率'],
  ['Minions have +#% to all Elemental Resistances','minionResistance','召唤生物全元素抗性'],
  ['Minions have +#% to all maximum Elemental Resistances','minionMaxResistance','召唤生物全元素抗性上限'],
  ['Minions have #% additional Physical Damage Reduction','minionPhysicalReduction','召唤生物额外物理伤害减免'],
]) rule(pattern, stat, label);
rule('Attacks with this Weapon Penetrate #% Elemental Resistances',
  ['attackFirePenetration','attackColdPenetration','attackLightningPenetration'], '本武器攻击元素抗性穿透', 'local');
rule('#% increased Chance to Block', 'blockPct', '格挡率', 'local');
rule('#% reduced Attribute Requirements', 'requirementsReduction', '属性需求降低', 'local');

const chargeTypes = [
  ['Frenzy','狂怒','Cold','冰霜'], ['Power','暴击','Lightning','闪电'], ['Endurance','耐力','Fire','火焰'],
];
const chargeDamageLines = new Map();
for (const [type,label,element,elementLabel] of chargeTypes) {
  rule(`+# to Maximum ${type} Charges`, `max${type}Charges`, `${label}球上限`);
  const article = type === 'Endurance' ? 'an' : 'a';
  const key = type.toLowerCase();
  rule(`#% chance to gain ${article} ${type} Charge on Kill`, `${key}ChargeOnKill`, `击杀获得${label}球几率`);
  rule(`#% chance to gain ${article} ${type} Charge on Critical Strike`, `${key}ChargeOnCrit`, `暴击获得${label}球几率`);
  rule(`#% chance to gain ${article} ${type} Charge when you Block`, `${key}ChargeOnBlock`, `格挡时获得${label}球几率`);
  if (type === 'Frenzy') {
    rule('#% increased Accuracy Rating per Frenzy Charge', 'accuracyPerFrenzyChargePct', '每颗狂怒球提高命中值');
  }
  if (type === 'Endurance') {
    rule('+#% Chance to Block Attack Damage per Endurance Charge', 'blockPerEnduranceCharge', '每颗耐力球提高攻击格挡');
  }
  rule(`#% increased ${type} Charge Duration`, `${key}ChargeDurationPct`, `${label}球持续时间`);
  const pattern = `# to # ${element === 'Cold' ? 'Added ' : ''}${element} Damage per ${type} Charge`;
  const prefix = `${element.toLowerCase()}Per${type}Charge`;
  chargeDamageLines.set(pattern, {scope:'global', label:`每颗${label}球附加${elementLabel}伤害`,
    stats:[`${prefix}Min`,`${prefix}Max`], scale:1, pair:true});
}
rule('#% chance to gain an Endurance Charge when you Hit a Bleeding Enemy',
  'enduranceChargeOnHitBleedingEnemy', '击中流血敌人获得耐力球几率');
rule('+# to maximum number of Summoned Totems','totemLimit','可召唤图腾数量上限');

const attributes = [['Strength','力量'], ['Dexterity','敏捷'], ['Intelligence','智慧']];
const attributeDamageLines = new Map();
const weaponAttributeDamagePattern = /^Adds (\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|\d+(?:\.\d+)?) to (\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|\d+(?:\.\d+)?) (Fire|Cold|Lightning) Damage to Attacks with this Weapon per 10 (Strength|Dexterity|Intelligence)$/;
const weaponAttributeDamageElements = {
  Fire:{attribute:'Strength',label:'力量',elementLabel:'火焰'},
  Cold:{attribute:'Dexterity',label:'敏捷',elementLabel:'冰霜'},
  Lightning:{attribute:'Intelligence',label:'智慧',elementLabel:'闪电'},
};
for (const [attribute,label] of attributes) {
  for (const divisor of [10,15,16]) {
    const spell = divisor !== 15;
    const stat = `${spell ? 'spellDamage' : 'damage'}Per${divisor}${attribute}`;
    const pattern = `1% increased ${spell ? 'Spell ' : ''}Damage per ${divisor} ${attribute}`;
    attributeDamageLines.set(pattern, {scope:'global', stats:[stat], scale:100,
      label:`每 ${divisor} 点${label}提高${spell ? '法术' : ''}伤害`});
  }
}

function range(token) {
  const negative = token.startsWith('-');
  const parts = token.replace(/[()]/g,'').replace(/^-/, '').split('-');
  const [first, last = first] = parts.map(value => Number(value) * (negative ? -1 : 1));
  const precision = Math.max(...parts.map(value => value.split('.')[1]?.length || 0));
  return {min:Math.min(first,last), max:Math.max(first,last), step:10 ** -precision};
}

export function parseLine(text, group, ranges) {
  const offset = ranges.length;
  if (text === 'Gain a Power Charge after Spending a total of 200 Mana') {
    return {offset,scope:'global',stats:['powerChargeOnManaSpent'],label:'累计支付 200 点魔力后获得一颗暴击球',constant:1};
  }
  const weaponAttributeDamage = text.match(weaponAttributeDamagePattern);
  const weaponElement = weaponAttributeDamageElements[weaponAttributeDamage?.[3]];
  if (weaponAttributeDamage && weaponElement?.attribute === weaponAttributeDamage[4]) {
    const [, minimum, maximum, element, attribute] = weaponAttributeDamage;
    ranges.push(range(minimum),range(maximum));
    return {offset,scope:'local',stats:[`attack${element}MinPer${attribute}`,`attack${element}MaxPer${attribute}`],
      label:`每 10 点${weaponElement.label}为本武器攻击附加${weaponElement.elementLabel}伤害`,scale:1,pair:true};
  }
  const pattern = text.replace(numberPattern, token => {
    ranges.push(range(token));
    return '#';
  });
  const scales = POB_MOD_PRECISION[pattern.replaceAll('+#','#')];
  if (scales) {
    for (const [i, scale] of scales.entries()) {
      const bounds = ranges[offset + i];
      if (bounds.min !== bounds.max) bounds.step = Math.min(bounds.step, 1 / scale);
    }
  }
  const gemStat = gemLevelStat(pattern);
  if (gemStat) return {offset, scope:'global', label:gemLevelLabel(gemStat), stats:[gemStat], scale:1};
  const added = pattern.match(/^Adds # to # (Physical|Fire|Cold|Lightning|Chaos) Damage(?: to (Attacks|Spells))?$/);
  if (added) {
    const [, damage, target] = added;
    const local = !target && group.startsWith('Local');
    const generic = !target && !local;
    const prefix = generic ? damage.toLowerCase() : (target === 'Spells' ? 'spell' : 'attack') + (damage === 'Physical' ? '' : damage);
    const type = {Physical:'物理',Fire:'火焰',Cold:'冰霜',Lightning:'闪电',Chaos:'混沌'}[damage];
    const appliesTo = generic ? '全域' : target === 'Spells' ? '法术' : '攻击';
    return {offset, scope:local ? 'local' : 'global', label:`${appliesTo}附加${type}伤害`,
      stats:[`${prefix}Min`,`${prefix}Max`], scale:1, pair:true};
  }
  let effect = statRules.get(pattern);
  if (pattern === '#% increased Attack Speed' && group.startsWith('Local')) {
    effect = {...effect, stat:'localAttackSpeed', scope:'local'};
  }
  if (!effect) return {offset, text};
  const {label,scale} = effect;
  let scope = effect.scope === 'byGroup' ? (group.startsWith('Local') ? 'local' : 'global') : effect.scope;
  if (group.includes('Local') && ['attackPhysicalLifeLeech','attackPhysicalManaLeech'].includes(effect.stat)) {
    return {offset, scope:'local', label, scale, stats:[effect.stat.replace('attackPhysical','physical')]};
  }
  if (group.includes('Local') && ['lifeOnHit','physicalLifeLeech','physicalManaLeech','bleedChance','poisonChance'].includes(effect.stat)) {
    scope = 'local';
  }
  const stat = scope === 'local' && effect.stat === 'critChancePct' ? 'localCritChancePct' : effect.stat;
  return {offset, scope, label, scale, stats:[].concat(stat),
    ...(effect.note ? {note:effect.note} : {})};
}

// Each recent modifier has its own gear key. Store the actual event state for
// the engine's four-second expiry check, including for inverted conditions.
const recentLines = new Map();
const recentBonuses = [];
function recentRule(pattern, event, target, label, {pair = false, inverted = false, constant, scale} = {}) {
  const prefix = `${target}If${inverted ? 'Not' : ''}${event[0].toUpperCase()}${event.slice(1)}Recently`;
  const stats = pair ? [`${prefix}Min`,`${prefix}Max`] : [prefix];
  recentLines.set(pattern, {scope:'global', stats, label, pair, constant,
    scale:scale ?? (pattern.includes('%') ? 100 : 1)});
  recentBonuses.push({event, target, stats, pair, inverted});
}
recentRule("#% increased Attack Speed if you've Killed Recently", 'kill', 'attackSpeed', '近期有击杀时攻击速度');
recentRule("#% increased Cast Speed if you've Killed Recently", 'kill', 'castSpeed', '近期有击杀时施法速度');
recentRule("#% increased Area of Effect if you've Killed Recently", 'kill', 'areaOfEffectPct', '近期有击杀时作用范围');
recentRule("#% increased Area of Effect if you've dealt a Culling Strike Recently", 'cull', 'areaOfEffectPct', '近期以终结斩杀时作用范围');
recentRule('#% increased Area of Effect if you have Stunned an Enemy Recently', 'stunEnemy', 'areaOfEffectPct', '近期使敌人晕眩时作用范围');
recentRule('#% increased Critical Strike Chance if you have Killed Recently', 'kill', 'critChancePct', '近期有击杀时暴击率');
recentRule("+#% to Critical Strike Multiplier if you've Killed Recently", 'kill', 'critMulti', '近期有击杀时暴击伤害倍率');
recentRule("#% increased Attack Speed if you've been Hit Recently", 'hitTaken', 'attackSpeed', '近期被击中时攻击速度');
recentRule("#% increased Movement Speed if you've Hit an Enemy Recently", 'hitEnemy', 'movementSpeed', '近期击中敌人时移动速度');
recentRule("#% increased Movement Speed if you haven't been Hit Recently", 'hitTaken', 'movementSpeed', '近期未被击中时移动速度', {inverted:true});
// 3.19 range units (+1 = 0.1 metres), both spellings.
recentRule('+# to Melee Strike Range if you have Killed Recently', 'kill', 'meleeStrikeRange', '近期有击杀时近战打击范围', {scale:10});
recentRule('+# metres to Melee Strike Range if you have Killed Recently', 'kill', 'meleeStrikeRange', '近期有击杀时近战打击范围');
recentRule('+#% Chance to Block Attack Damage if you have Blocked Attack Damage Recently', 'blockAttack', 'block', '近期格挡攻击时攻击格挡');
recentRule('+#% Chance to Block Spell Damage if you have Blocked Spell Damage Recently', 'blockSpell', 'spellBlock', '近期格挡法术时法术格挡');
recentRule("#% increased Elemental Damage if you've dealt a Critical Strike Recently", 'crit', 'elementalDamagePct', '近期造成暴击时元素伤害');
recentRule("+#% to Critical Strike Multiplier if you haven't dealt a Critical Strike Recently", 'crit', 'critMulti', '近期未暴击时暴击伤害倍率', {inverted:true});
recentRule("#% increased Critical Strike Chance if you haven't dealt a Critical Strike Recently", 'crit', 'critChancePct', '近期未暴击时暴击率', {inverted:true});
recentRule('+#% to Critical Strike Multiplier if you have Blocked Recently', 'block', 'critMulti', '近期有格挡时暴击伤害倍率');
recentRule("+# Armour if you've Blocked Recently", 'block', 'armor', '近期有格挡时护甲');
recentRule('#% chance to deal Double Damage if you have Stunned an Enemy Recently', 'stunEnemy', 'doubleDamageChance', '近期使敌人晕眩时造成双倍伤害几率');
for (const [type,stat,label] of [
  ['Life','lifeRecoveryRatePct','生命'], ['Mana','manaRecoveryRatePct','魔力'], ['Energy Shield','energyShieldRecoveryRatePct','能量护盾'],
]) {
  recentRule(`#% increased ${type} Recovery Rate if you haven't Killed Recently`, 'kill', stat, `近期未击杀时${label}恢复速度`, {inverted:true});
}
// PoB 3.29 CalcPerform.lua defines the base Tailwind buff as 8% action speed.
recentRule('You have Tailwind if you have dealt a Critical Strike Recently', 'crit', 'actionSpeedPct', '近期造成暴击时获得顺风（行动速度 +8%）', {constant:.08});
recentRule("Adds # to # Fire Damage if you've Blocked Recently", 'block', 'fire', '近期有格挡时附加火焰伤害', {pair:true});
for (const [type,label] of damageTypes) {
  recentRule(`Adds # to # ${type} Damage if you've dealt a Critical Strike Recently`, 'crit', type.toLowerCase(),
    `近期造成暴击时附加${label}伤害`, {pair:true});
}

const flaskBonuses = new Map();
for (const [pattern,target,label] of [
  ['#% increased Attack Speed','attackSpeed','攻击速度'],
  ['#% increased Cast Speed','castSpeed','施法速度'],
  ['#% increased Movement Speed','movementSpeed','移动速度'],
  ['#% increased Damage','damagePct','伤害'],
  ['#% increased Melee Damage','meleePct','近战伤害'],
  ['#% increased Projectile Attack Damage','projectileAttackPct','投射物攻击伤害'],
  ['#% increased Spell Damage','spellDamagePct','法术伤害'],
  ['+#% to Chaos Resistance','chaosResistance','混沌抗性'],
  ['Damage Penetrates #% Elemental Resistances','elementalPenetration','元素抗性穿透'],
  ['+#% to Critical Strike Multiplier','critMulti','暴击伤害倍率'],
  ['#% increased Critical Strike Chance','critChancePct','暴击率'],
]) {
  const key = `${target}DuringFlask`;
  rule(`${pattern} during any Flask Effect`, key, `任意药剂生效期间${label}`);
  flaskBonuses.set(key,target);
}
// Bench crafts whose stats already settle elsewhere (charges, banner,
// brand, player ailments, conversion gain edges) map onto those stats.
for (const [type,stat,label] of [
  ['Endurance','minEnduranceCharges','最低耐力球数量'],
  ['Frenzy','minFrenzyCharges','最低狂怒球数量'],
  ['Power','minPowerCharges','最低暴击球数量'],
]) rule(`+# to Minimum ${type} Charges`, stat, label);
rule('Banner Skills have #% increased Aura Effect','bannerEffectPct','旗帜技能光环效果');
rule('#% increased Brand Attachment range','brandAttachmentRangePct','烙印附着范围');
rule('+#% Chaos Resistance against Damage Over Time','chaosResistanceAgainstDotPct','对持续伤害的混沌抗性');
for (const [element,label] of [['Fire','火焰'],['Cold','冰霜'],['Lightning','闪电']]) {
  rule(`Gain #% of ${element} Damage as Extra Chaos Damage`,
    `extra${element}AsChaos`, `按${label}伤害额外获得混沌伤害`);
}
rule('#% chance to Blind Enemies on hit','blindChance','击中致盲几率');
rule('#% chance to gain Arcane Surge when you Kill an Enemy','arcaneSurgeOnKillChance','击杀获得奥术涌动几率');
rule('+# metres to Melee Strike Range','meleeStrikeRange','近战打击范围');
// 3.19 wording (PoB v2.21.1) for renamed/reworked modifiers. Reverting
// lines to the old text must not turn a settled modifier unmapped.
rule('#% increased Critical Strike Chance for Spells','spellCritChancePct','法术暴击率');
rule('Gain # Life per Enemy Hit by Attacks','lifeOnHit','攻击击中回复生命');
// 3.19 maximum Doom keeps its own value (+5/+10), same as the passive
// side: there is no Doom settlement yet, so it must not be approximated
// as curse effect; the note labels it as having no actual effect.
statRules.set('Hexes you inflict have +# to maximum Doom',
  {stat:'maxDoomBonus', label:'咒术最大末日值', scope:'global', scale:1,
    note:'暂无实际效果：无末日值结算'});
rule('Overwhelm #% Physical Damage Reduction','overwhelmPct','压倒物理减伤');
rule('Hits with this Weapon Overwhelm #% Physical Damage Reduction',
  'overwhelmPct','本武器压倒物理减伤');
rule('#% increased Onslaught Effect','onslaughtEffectPct','猛攻效果');
rule('#% reduced Mana Cost of Skills','manaDiscount','技能魔力费用降低');
rule('+#% Chance to Block','block','攻击格挡');
rule('+#% Chance to Block Attack Damage while wielding a Staff',
  'block','持长杖时攻击格挡');
rule('Minions have +# to Accuracy Rating','minionAccuracyFlat','召唤物命中值');
rule('# Life gained when you Block','lifeOnBlock','格挡回复生命');
// Old range units: +1 range = 0.1 metres in the current settlement.
statRules.set('+# to Melee Strike Range',
  {stat:'meleeStrikeRange', label:'近战打击范围', scope:'global', scale:10});
statRules.set('+# to Weapon Range',
  {stat:'meleeStrikeRange', label:'武器范围', scope:'global', scale:10});
statRules.set('+# metres to Weapon Range',
  {stat:'meleeStrikeRange', label:'武器范围', scope:'global', scale:1});

const nearbyBonuses = new Map();
for (const [pattern,target,label] of [
  ['#% increased Attack Speed','attackSpeed','攻击速度'],
  ['+#% Critical Strike Multiplier','critMulti','暴击伤害倍率'],
  ['Regenerate # Energy Shield per second','energyShieldRegenPerSecond','每秒能量护盾回复'],
]) {
  const key = `${target}IfRareOrUniqueNearby`;
  rule(`${pattern} while a Rare or Unique Enemy is Nearby`, key, `附近有稀有或传奇敌人时${label}`);
  nearbyBonuses.set(key,target);
}

const targetAilmentOffenseLines = new Map([
  ['#% increased Damage with Hits against Chilled Enemies', {
    stats:['hitDamageAgainstChilledEnemiesPct'], condition:'chilled', damageChannel:'hits',
    label:'冰缓敌人时击中伤害', scale:100,
  }],
  ['#% increased Damage with Hits and Ailments against Blinded Enemies', {
    stats:['hitAndAilmentDamageAgainstBlindedEnemiesPct'], condition:'blinded', damageChannel:'hitsAndAilments',
    label:'致盲敌人时击中与异常伤害', scale:100,
  }],
  ['#% increased Critical Strike Chance against Shocked Enemies', {
    stats:['critChanceAgainstShockedEnemiesPct'], condition:'shocked', damageChannel:'conditionalCritical',
    label:'感电敌人时暴击率', scale:100,
  }],
  ['#% increased Critical Strike Chance against Poisoned Enemies', {
    stats:['critChanceAgainstPoisonedEnemiesPct'], condition:'poisoned', damageChannel:'conditionalCritical',
    label:'中毒敌人时暴击率', scale:100,
  }],
  ['#% increased Critical Strike Chance against Blinded Enemies', {
    stats:['critChanceAgainstBlindedEnemiesPct'], condition:'blinded', damageChannel:'conditionalCritical',
    label:'致盲敌人时暴击率', scale:100,
  }],
  ['Adds # to # Fire Damage against Burning Enemies', {
    stats:['fireMinAgainstBurningEnemies','fireMaxAgainstBurningEnemies'], condition:'burning', damageChannel:'allHits',
    label:'燃烧敌人时附加火焰伤害', scale:1, pair:true,
  }],
  ['# to # added Fire Damage against Burning Enemies', {
    stats:['fireMinAgainstBurningEnemies','fireMaxAgainstBurningEnemies'], condition:'burning', damageChannel:'allHits',
    label:'燃烧敌人时附加火焰伤害', scale:1, pair:true,
  }],
  ['Adds # to # Fire Damage against Ignited Enemies', {
    stats:['fireMinAgainstIgnitedEnemies','fireMaxAgainstIgnitedEnemies'], condition:'ignited', damageChannel:'allHits',
    label:'点燃敌人时附加火焰伤害', scale:1, pair:true,
  }],
  ['Adds # to # Cold Damage against Chilled or Frozen Enemies', {
    stats:['coldMinAgainstChilledOrFrozenEnemies','coldMaxAgainstChilledOrFrozenEnemies'],
    conditions:['chilled','frozen'], conditionMode:'any', damageChannel:'allHits',
    label:'冰缓或冰冻敌人时附加冰霜伤害', scale:1, pair:true,
  }],
  ['Adds # to # Lightning Damage against Shocked Enemies', {
    stats:['lightningMinAgainstShockedEnemies','lightningMaxAgainstShockedEnemies'], condition:'shocked', damageChannel:'allHits',
    label:'感电敌人时附加闪电伤害', scale:1, pair:true,
  }],
]);

// Conditional gear modifiers are resolved after both hands and attributes are
// known. Other importers using parseLine have their own source-specific gates.
export function equipmentLine(text, group, ranges) {
  const parsed = parseLine(text, group, ranges);
  if (parsed.stats) {
    if (group === 'CullingStrikeOnBleedingEnemiesUber' && parsed.stats.includes('physicalPct')) {
      return {...parsed,scope:'local'};
    }
    return parsed;
  }
  const {offset} = parsed;
  const pattern = text.replace(numberPattern, '#');
  const targetAilmentOffense = targetAilmentOffenseLines.get(pattern);
  if (targetAilmentOffense) return {offset, scope:'global', ...targetAilmentOffense};
  if (pattern === 'Auras from your Skills grant #% increased Damage to you and Allies') {
    return {offset,scope:'global',stats:['auraDamagePct'],label:'技能光环为你和友军提高伤害',scale:100};
  }
  if (pattern === '#% chance to Chill Attackers for # seconds on Block') {
    return {offset,scope:'global',stats:['chillAttackersOnBlockChance'],label:'格挡时冰缓攻击者几率',scale:100};
  }
  if (pattern === 'Melee Hits which Stun have #% chance to Fortify') {
    return {offset,scope:'global',stats:['fortifyOnMeleeStunChance'],label:'近战击晕时获得护体几率',scale:100};
  }
  if (text === '1% increased Damage per 1% Chance to Block Attack Damage') {
    return {offset,scope:'global',stats:['damagePctPerBlockChance'],label:'每 1% 攻击格挡率提高 1% 伤害',constant:.01};
  }
  if (text === 'Gain an Endurance, Frenzy or Power charge when you Block') {
    return {offset,scope:'global',stats:['randomChargeOnBlockChance'],label:'格挡时随机获得一种球',constant:1};
  }
  if (pattern === '#% chance to gain a Power, Frenzy or Endurance Charge on Kill') {
    return {offset,scope:'global',stats:['randomChargeOnKillChance'],label:'击杀时随机获得一种球的几率',scale:100};
  }
  if (pattern === '#% chance to Ignore Stuns while Casting' ||
      pattern === '#% chance to Avoid interruption from Stuns while Casting') {
    return {offset,scope:'global',stats:['castingStunAvoidance'],label:'施法时避免晕眩几率',scale:100};
  }
  if (text === 'Cannot be Chilled') {
    return {offset,scope:'global',stats:['chillAvoidance'],label:'无法被冰缓',constant:1};
  }
  if (text === 'Cannot be Frozen') {
    return {offset,scope:'global',stats:['freezeAvoidance'],label:'无法被冰冻',constant:1};
  }
  if (pattern === '+# to Level of Socketed Active Skill Gems') {
    return {offset,scope:'global',stats:['socketedSkillGemLevel'],
      label:'插槽内主动技能宝石等级',scale:1};
  }
  const strikeTarget = text.match(/^Strike Skills target (\d+) additional nearby Enem(?:y|ies)$/);
  if (strikeTarget) {
    return {offset,scope:'global',stats:['strikeAdditionalTargets'],
      label:`打击技能额外目标 +${strikeTarget[1]}`,constant:Number(strikeTarget[1])};
  }
  if (pattern === '#% chance to Blind Enemies on Hit with Attacks') {
    return {offset,scope:'global',stats:['blindChance'],label:'攻击击中致盲几率',scale:100};
  }
  if (pattern === '#% chance to Avoid Bleeding') {
    return {offset,scope:'global',stats:['bleedAvoidance'],label:'避免流血几率',scale:100};
  }
  if (pattern === 'Items and Gems have #% reduced Attribute Requirements') {
    return {offset,scope:'global',stats:['globalAttributeRequirementsPct'],label:'装备与宝石属性需求',scale:100,sign:-1};
  }
  if (pattern === '#% chance to gain Onslaught for # seconds on Kill' &&
      text.endsWith(' chance to gain Onslaught for 4 seconds on Kill')) {
    return {offset,scope:'global',stats:['onslaughtOnKillChance'],scale:100,label:'击杀获得 4 秒猛攻的几率'};
  }
  const support = text.match(/^Socketed Gems are supported by Level (\d+) ([A-Za-z ]+)$/i);
  if (support) {
    // 3.19 support names: Onslaught is its own restored gem (Momentum
    // replaced it in 3.21 and is sealed); Increased Duration ->
    // More Duration (renamed after 3.19).
    const supportName = {'increased duration':'More Duration'}
      [support[2].toLowerCase()] || support[2];
    const gem = linkedSupports.get(`support${supportName.replaceAll(' ','').toLowerCase()}`);
    const level = Number(support[1]);
    if (gem && level <= GEM_LEVEL_DATA[gem.id].cap) {
      return {offset,scope:'local',supportId:gem.id,stats:[`socketedSupport:${gem.id}`],constant:level,
        label:`插槽内宝石获得 ${level} 级${gem.name}`};
    }
  }
  if (text === '1% increased Critical Strike Chance per 10 Strength') {
    return {offset, scope:'global', stats:['critChancePer10Strength'], label:'每 10 点力量提高暴击率', scale:100};
  }
  if (text === 'Bow Attacks fire an additional Arrow') {
    return {offset, scope:'global', stats:['additionalArrows'], label:'弓攻击额外箭矢 +1', constant:1};
  }
  if (text === 'Skills fire an additional Projectile') {
    return {offset, scope:'global', stats:['additionalProjectiles'], label:'技能额外投射物 +1', constant:1};
  }
  if (text === 'Grants Level 1 Convocation Skill') {
    return {offset, scope:'global', stats:['convocationLevel'], label:'授予 1 级号召技能', constant:1};
  }
  if (text === 'Mana Flasks gain 1 Charge every 3 seconds') {
    return {offset, scope:'global', stats:['manaFlaskChargesPer3s'], label:'魔力药剂每 3 秒获得 1 点充能', constant:1};
  }
  if (pattern === 'Gain # Mana per Enemy Hit with Spells') {
    return {offset, scope:'global', stats:['spellManaOnHit'], label:'法术击中回复魔力', scale:1};
  }
  if (text === 'Hits with this Weapon have Culling Strike against Bleeding Enemies') {
    return {offset,scope:'local',stats:['weaponCullBleeding'],label:'本武器命中流血敌人时终结（生命不高于 10%）',constant:.1};
  }
  if (text === 'Culling Strike') {
    return {offset, scope:'global', stats:['cullingStrike'], label:'终结（击中后生命不高于 10% 时斩杀）', constant:.1};
  }
  if (text === 'Gain Accuracy Rating equal to your Strength') {
    return {offset, scope:'global', stats:['accuracyPerStrength'], label:'获得等同于力量的命中值', constant:1};
  }
  const conditional = recentLines.get(pattern) || chargeDamageLines.get(pattern) || attributeDamageLines.get(text);
  if (conditional) return {offset, ...conditional};
  for (const [type,label] of chargeTypes) {
    if (pattern === `#% increased Damage per ${type} Charge`) {
      return {offset, scope:'global', stats:[`damagePer${type}Charge`], label:`每颗${label}球提高伤害`, scale:100};
    }
  }
  if (pattern === '#% chance to Impale Enemies on Hit with Attacks') {
    const local = group.startsWith('Local');
    return {offset, scope:local ? 'local' : 'global', stats:[local ? 'impaleChance' : 'attackImpaleChance'], label:'攻击命中穿刺几率', scale:100};
  }
  if (pattern === 'Attacks have #% chance to cause Bleeding') {
    return {offset, scope:'global', stats:['bleedChance'], label:'攻击造成流血几率', scale:100};
  }
  if (pattern === '#% reduced Flask Charges gained') {
    return {offset, scope:'global', stats:['flaskChargeGainPct'], label:'药剂充能获取', scale:100, sign:-1};
  }
  if (pattern === '#% reduced Damage taken from Damage Over Time') {
    return {offset, scope:'global', stats:['damageTakenFromDotPct'], label:'持续伤害承受', scale:100, sign:-1};
  }
  if (pattern === '#% reduced Effect of Chill and Shock on you') {
    return {offset, scope:'global', stats:['chillEffectTakenPct','shockEffectTakenPct'],
      label:'自身冰缓与感电效果', scale:100, sign:-1};
  }
  if (pattern === '#% reduced Effect of Chill on you') {
    return {offset, scope:'global', stats:['chillEffectTakenPct'],
      label:'自身冰缓效果', scale:100, sign:-1};
  }
  if (pattern === '#% reduced Effect of Shock on you') {
    return {offset, scope:'global', stats:['shockEffectTakenPct'],
      label:'自身感电效果', scale:100, sign:-1};
  }
  if (pattern === '#% reduced Ignite Duration on you') {
    return {offset, scope:'global', stats:['igniteDurationTakenPct'],
      label:'自身点燃持续时间', scale:100, sign:-1};
  }
  if (pattern === '#% reduced Effect of Curses on you') {
    return {offset, scope:'global', stats:['reducedCurseEffectOnPlayerPct'],
      label:'自身受到的诅咒效果降低', scale:100};
  }
  if (text === 'Projectiles Pierce an additional Target') {
    return {offset, scope:'global', stats:['additionalPierce'],
      label:'投射物额外穿透 1 个目标', constant:1};
  }
  if (text === 'Light Radius is based on Energy Shield instead of Life') {
    return {offset, scope:'global', stats:['lightRadiusFromEs'],
      label:'照亮范围按能量护盾计算', constant:1};
  }
  if (text === "Hits can't be Evaded") {
    return {offset, scope:'local', stats:['hitsCantBeEvaded'], label:'本武器击中无法被闪避', constant:1};
  }
  // 3.19 old-form lines (user decision 2026-12-31: settle for real).
  // Curse-on-hit influence mods carry their own increased effect; the
  // stat key keeps curse identity so unique-systems can apply a level 1
  // item curse with exactly this source's effect bonus. The Breach form
  // adds a chance roll in front (two values: chance, effect).
  const curseNamesZh = {Conductivity:'导电', Flammability:'易燃',
    Vulnerability:'脆弱', Frostbite:'冻伤',
    'Elemental Weakness':'元素要害', Despair:'绝望'};
  const curseOnHit = text.match(
    /^(?:(\d+)% chance to )?Curse Enemies with (.+?) on Hit, with (\d+)% increased Effect$/);
  if (curseOnHit && curseNamesZh[curseOnHit[2]]) {
    const name = curseOnHit[2];
    const zh = curseNamesZh[name];
    if (curseOnHit[1]) return {offset, scope:'global', effects:[
      {offset, scope:'global', stats:[`curseOnHitChance:${name}`],
        label:`击中时以${zh}诅咒敌人的几率`, scale:100},
      {offset:offset + 1, scope:'global', stats:[`curseOnHitChanceEffect:${name}`],
        label:`击中诅咒${zh}效果提高`, scale:100},
    ]};
    return {offset, scope:'global', stats:[`curseOnHitEffect:${name}`],
      label:`击中时以${zh}诅咒敌人，效果提高`, scale:100};
  }
  if (text === 'You can apply an additional Curse') {
    return {offset, scope:'global', stats:['additionalCurse'],
      label:'可额外施加 1 个诅咒', constant:1};
  }
  if (pattern === '#% increased Mana Reservation Efficiency of Curse Aura Skills') {
    return {offset, scope:'global', stats:['curseAuraReservationEfficiency'],
      label:'诅咒光环魔力保留效率提高', scale:100};
  }
  if (pattern === '+#% Chance to Block Projectile Attack Damage') {
    return {offset, scope:'global', stats:['projectileBlock'],
      label:'投射物攻击格挡几率', scale:100};
  }
  return parsed;
}

export function applyPobModConditions(s, result, skill) {
  const add = (key, amount) => {
    if (amount) result[key] = (result[key] || 0) + amount;
  };
  const weaponAttributeDamage = result.weaponAttributeDamage;
  delete result.weaponAttributeDamage;
  if (weaponAttributeDamage && skill.tags.includes('攻击') && !skill.tags.includes('召唤')) {
    for (const {weapon,weight} of weaponAttributeDamage) {
      for (const [element,attribute] of [['Fire','Strength'],['Cold','Dexterity'],['Lightning','Intelligence']]) {
        const scale = Math.floor((result[attribute.toLowerCase()] || 0) / 10);
        for (const end of ['Min','Max']) {
          const key = `attack${element}${end}Per${attribute}`;
          add(`attack${element}${end}`,scale * (weapon[key] || 0) * weight);
          delete weapon[key];
        }
      }
    }
  }
  for (const [key,target] of nearbyBonuses) {
    if (!result[key]) continue;
    // A boss is the current game's unique enemy, in the same encounter.
    result.rareOrUniqueEnemyNearby ??= Boolean(s.enemy?.isBoss && s.enemy.hp > 0);
    if (result.rareOrUniqueEnemyNearby) add(target,result[key]);
  }
  for (const [key,target] of flaskBonuses) {
    if (!result[key]) continue;
    result.anyFlaskActive ??= s.flaskHealing > 0 || s.manaFlask?.remaining > 0
      || (s.flasks || []).some(slot => slot.flask && slot.flask.kind !== 'tincture' && slot.activeUntil > s.elapsed);
    if (result.anyFlaskActive) add(target,result[key]);
  }
  if (result.damageWhileLeeching) {
    const active = passiveCombatCondition('leeching',s,result);
    result.passiveCombatChecks ??= [];
    if (!result.passiveCombatChecks.some(check => check.condition === 'leeching')) {
      result.passiveCombatChecks.push({condition:'leeching',active});
    }
    if (active) add('damagePct',result.damageWhileLeeching);
  }
  for (const {event,target,stats,pair,inverted} of recentBonuses) {
    const value = result[stats[0]];
    if (!value && !(pair && result[stats[1]])) continue;
    const age = s.elapsed - s.recent?.[event];
    const active = age >= 0 && age < 4;
    const checks = result.recentChecks ??= [];
    if (!checks.some(check => check.key === event && check.seconds === 4)) {
      checks.push({key:event, seconds:4, active});
    }
    if (active === inverted) continue;
    if (pair) {
      const prefix = target === 'physical' ? (skill.tags.includes('攻击') ? 'attack' : 'spell') : target;
      add(`${prefix}Min`, value);
      add(`${prefix}Max`, result[stats[1]]);
    } else if (target === 'actionSpeedPct') {
      // CalcPerform.lua rounds Tailwind down to whole percentage points.
      add(target, Math.floor(value * 100 * (1 + (result.tailwindEffectPct || 0))) / 100);
    } else add(target, value);
  }
  add('accuracy', result.strength * result.accuracyPerStrength);
  add('critChancePct', Math.floor(result.strength / 10) * result.critChancePer10Strength);
  add('manaCostFlat', skill.tags.includes('引导') ? result.channelManaCostFlat : result.nonChannelManaCostFlat);
  if (skill.tags.includes('攻击') && result.gemLayout?.mainActive) {
    add('manaCostFlat', result.socketedAttackManaCostFlat);
  }
  if (skill.tags.includes('法术') && !skill.tags.includes('召唤')) add('bonusManaHit',result.spellManaOnHit);
  if (skill.tags.includes('攻击')) {
    add('physicalLifeLeech', result.attackPhysicalLifeLeech);
    add('physicalManaLeech', result.attackPhysicalManaLeech);
    add('impaleChance', result.attackImpaleChance);
    add('dotMultiplier', result.attackDotMultiplier);
    for (const type of ['Physical','Cold','Fire','Chaos']) {
      add(`${type.toLowerCase()}DotMultiplier`, result[`attack${type}DotMultiplier`]);
    }
    if (skill.tags.includes('投射物')) add('attackPct', result.projectileAttackPct);
  }
  if (skill.tags.includes('混沌')) add('skillDurationPct', result.chaosSkillDurationPct);
  if (result.dualWielding) {
    add('block', result.dualWieldBlock);
    add('physicalAttackPct', result.dualWieldPhysicalAttackPct);
  }
  add('bleedPct', result.physicalDotPct);
  add('poisonPct', result.chaosDotPct);
  add('ignitePct', result.fireDotPct);
  for (const [attribute] of attributes) {
    const value = result[attribute.toLowerCase()];
    add('damagePct', Math.floor(value / 15) * result[`damagePer15${attribute}`]);
    add('spellDamagePct', Math.floor(value / 10) * result[`spellDamagePer10${attribute}`]);
    add('spellDamagePct', Math.floor(value / 16) * result[`spellDamagePer16${attribute}`]);
  }
  for (const [type,,element] of chargeTypes) {
    const damage = result[`damagePer${type}Charge`];
    const accuracy = type === 'Frenzy' ? result.accuracyPerFrenzyChargePct : 0;
    const block = type === 'Endurance' ? result.blockPerEnduranceCharge : 0;
    const key = element.toLowerCase();
    const prefix = `${key}Per${type}Charge`;
    const min = result[`${prefix}Min`], max = result[`${prefix}Max`];
    if (!damage && !min && !max && !accuracy && !block) continue;
    result.usesChargeMods = true;
    const count = s.charges?.enabled ? s.charges.stacks[type.toLowerCase()].length : 0;
    add('damagePct', count * damage);
    add('accuracyPct', count * accuracy);
    add('block', count * block);
    add(`${key}Min`, count * min);
    add(`${key}Max`, count * max);
  }
}

const definitions = new Map();
const sources = {explicit:[], veiled:[], bench:[], essence:[], temple:[]};
const NATURAL_GLOBAL_COOLDOWN_MOD_IDS = new Set([
  'CooldownRecoveryInfluence1','CooldownRecoveryInfluence2','IncreasedCooldownRecoveryBootsUber1',
  'IncreasedCooldownRecoveryUber1','IncreasedCooldownRecoveryUber2_',
  'CooldownRecoveryHighInfluence1','CooldownRecoveryHighInfluence2',
]);

function register(def) {
  definitions.set(def.id, def);
  sources[def.source].push(def);
}

function registerRow(row, source) {
  const [sourceId,sideIndex,name,rowLines,rowLevel,rowGroup,weightIndex,multiplierIndex,modTags,addsTags,statOrder,rowTypes,restrictionFlags] = row;
  // 3.19 override (PoB v2.21.1 lines/level/group/side/types/weights).
  const override = OVERRIDES_319[source]?.[sourceId];
  const lines = override?.lines || rowLines;
  const level = override?.level ?? rowLevel;
  const group = override?.group || rowGroup;
  const types = override?.types || rowTypes;
  const id = source === 'explicit' ? sourceId : `${source}:${sourceId}`;
  const ranges = [];
  const effects = lines.flatMap(text => {
    const effect = equipmentLine(text, group, ranges);
    return (effect.effects || [effect]).map(parsed =>
      parsed.stats?.length === 1 && parsed.stats[0] === 'globalCooldownRecovery' &&
      source !== 'bench' && !NATURAL_GLOBAL_COOLDOWN_MOD_IDS.has(sourceId)
        ? {offset:parsed.offset,text}
        : parsed,
    );
  });
  const side = (override?.side ?? sideIndex) ? 'suffixes' : 'prefixes';
  const elevated = source === 'explicit' && name.includes('Elevated');
  // A Maven variant can gain a new group suffix while retaining the original
  // family's exclusion, including when combined with a second influence.
  const modifierGroups = elevated && group.endsWith('Maven') ? [group.slice(0,-5)] : [];
  const primary = effects.find(line => line.stats);
  const stat = primary?.stats[0] || 'pobText';
  const mapped = effects.every(effect => effect.stats);
  // 3.19 权重回退（version-exclusions）：旧偷取前缀行权重被新版
  // 数据清零、抗性行丢了 weapon 部位，在此按 3.19 口径恢复。
  let weights = override?.weights || POB_WEIGHT_TABLES[weightIndex];
  if (source === 'explicit' && EXPLICIT_319_WEIGHT_OVERRIDES[sourceId])
    weights = EXPLICIT_319_WEIGHT_OVERRIDES[sourceId];
  else if (source === 'explicit' && EXPLICIT_319_RESIST_WEAPON_GROUPS[group] &&
      !weights.some(([tag]) => tag === 'weapon'))
    weights = [['weapon', EXPLICIT_319_RESIST_WEAPON_GROUPS[group]], ...weights];
  else if (source === 'veiled' && !override?.weights &&
      RESTORED_319_VEILED_WEIGHTS[sourceId])
    weights = RESTORED_319_VEILED_WEIGHTS[sourceId];
  const sealed319 = SEALED_319[source]?.has(sourceId) || false;
  register({id,source,sourceId,side,name,lines,level,group,modifierGroups,tags:modTags,addsTags:override?.addsTags || addsTags,modTags,restrictionFlags,ranges,effects,stat,statOrder,mapped,
    ...(override ? {aligned319:true,
      ...(override.lines ? {linesAligned319:true} : {}),
      ...(override.level !== undefined ? {levelAligned319:true} : {}),
      ...(override.group ? {groupAligned319:true} : {}),
      ...(override.side !== undefined ? {sideAligned319:true} : {})} : {}),
    ...(sealed319 ? {sealed319:true} : {}),
    ...(elevated ? {elevated:true} : {}),
    ...(source === 'veiled' ? {artisan:'veiled'} : {}), ...(source === 'bench' ? {types:bench319Types(group, types),crafted:true} : {}),
    partial:!mapped && !!primary, weights,
    multipliers:override?.multipliers || POB_WEIGHT_TABLES[multiplierIndex]});
}
for (const row of POB_MOD_ROWS) registerRow(row, 'explicit');
for (const row of POB_VEILED_ROWS) registerRow(row, 'veiled');
for (const row of RESTORED_319_VEILED_ROWS) registerRow(row, 'veiled');
for (const row of POB_BENCH_ROWS) registerRow(row, 'bench');
for (const row of RESTORED_319_BENCH_ROWS) registerRow(row, 'bench');
for (const [essenceId,essenceName,essenceType,essenceTier,mods] of POB_ESSENCES) {
  // 3.19 essence mapping (Essence.lua v2.21.1) wins where it differs.
  // Superseded current mappings stay registered (stock essence affixes
  // keep validating/settling) but are sealed out of the essence pool.
  const alignedMods = ESSENCE_319_MODS[essenceId];
  const byId = new Map();
  const registerEssence = (sourceId, types, sealed319) => {
    const id = `essence:${essenceType}:${essenceTier}:${sourceId}`;
    const existing = byId.get(id);
    if (existing) {
      existing.types = [...new Set([...existing.types, ...types])];
      if (!sealed319) delete existing.sealed319;
      return;
    }
    const def = {...definitions.get(sourceId), id, source:'essence', artisan:'essence', types,
      essenceId, essenceName, essenceType, essenceTier,
      ...(alignedMods ? {aligned319:true} : {}),
      ...(sealed319 ? {sealed319:true} : {})};
    byId.set(id, def);
    register(def);
  };
  for (const [sourceId,types] of mods)
    registerEssence(sourceId, types, !!alignedMods);
  for (const [sourceId,types] of alignedMods || [])
    registerEssence(sourceId, types, false);
}

// Temple (Incursion) signature mods: zero natural spawn weight, granted
// only by the temple drop source (league-drops temple-item). Only the
// current item-level-50 Guatelitzi life forms are sourced (user decision
// 2026-12-31); the legacy level-1 forms stay unsourced. Types gate the
// slot exactly like essences: body armour vs jewellery.
const TEMPLE_LIFE_MODS = [
  ['IncreasedLifeEnhancedLevel50BodyMod', ['Body Armour']],
  ['IncreasedLifeEnhancedLevel50Mod_', ['Ring', 'Amulet', 'Belt']],
];
for (const [sourceId, types] of TEMPLE_LIFE_MODS) {
  register({...definitions.get(sourceId), id:`temple:${sourceId}`,
    source:'temple', artisan:'temple', types});
}

export function pobMod(id) {
  return definitions.get(id);
}

// Modifier groups present in one source table (explicit/veiled/bench/...).
export function pobModGroups(source) {
  return [...new Set((sources[source] || []).map(def => def.group))];
}

const damageTags = ['fire','cold','lightning','chaos','physical'];
const restrictionFlagNames = ['noAttack','noCaster',...damageTags.map(type => `only${type[0].toUpperCase()}${type.slice(1)}Damage`)];

export function pobRestrictionFlags(item) {
  const flags = new Set(restrictionFlagNames.filter(flag => item?.[flag] === true));
  for (const affix of [...(item?.prefixes || []),...(item?.suffixes || [])]) {
    if (isUnrevealedVeiled(affix)) continue;
    for (const flag of pobMod(affix.id)?.restrictionFlags || []) flags.add(flag);
  }
  return flags;
}

export function isPobRestrictionAffix(affix) {
  return Boolean(pobMod(affix?.id)?.restrictionFlags?.length);
}

function modIsRestricted(def, flags) {
  if (flags.has('noAttack') && def.modTags.includes('attack')) return true;
  if (flags.has('noCaster') && def.modTags.includes('caster')) return true;
  const allowedDamage = damageTags.filter(type => flags.has(`only${type[0].toUpperCase()}${type.slice(1)}Damage`));
  return allowedDamage.length > 0 && def.modTags.some(tag => damageTags.includes(tag) && !allowedDamage.includes(tag));
}

// The socket layout decides which grants apply to this skill. Do not add
// levels together when two sources happen to grant the same support.
export function itemSupportGems(item) {
  const grants = [];
  for (const affix of [...(item?.prefixes || []),...(item?.suffixes || [])]) {
    if (isUnrevealedVeiled(affix)) continue;
    const def = pobMod(affix.id);
    if (!def) continue;
    for (const effect of def.effects) {
      if (effect.supportId) grants.push({id:effect.supportId,level:effect.constant,source:def.name});
    }
  }
  return grants;
}

// ModExplicit has no explicit upgrade pointer. Match only a unique natural T1
// on this base and influence. These three families replace a secondary stat.
const replacedStats = new Set(['IgniteChanceAndDamage','FreezeChanceAndDuration','ShockChanceAndEffect']);
function indexElevations(pool, upgrades) {
  const byOriginal = new Map(), byId = new Map();
  const top = pool.filter(def => def.influence && def.tier === 1);
  for (const upgrade of upgrades) {
    const group = upgrade.modifierGroups[0] || upgrade.group;
    const matches = top.filter(def => def.influence === upgrade.influence && def.side === upgrade.side &&
      def.group === group && (replacedStats.has(group) || def.statOrder.every(stat => upgrade.statOrder.includes(stat))));
    if (matches.length !== 1) continue;
    const [original] = matches;
    upgrade.originalId = original.id;
    byOriginal.set(original.id, byOriginal.has(original.id) ? null : upgrade);
  }
  for (const upgrade of byOriginal.values()) if (upgrade) byId.set(upgrade.id, upgrade);
  elevations.set(pool, {byOriginal,byId});
}

function candidates(item, source = 'explicit') {
  // Unique-only bases stay out of ordinary crafting pools; only a
  // bricked (corrupted rare) item on such a base rolls affixes.
  if (uniqueBaseIds.has(item?.baseId) &&
      !(item.rarity === 'rare' && item.corrupted)) return [];
  const index = baseIds.get(item?.baseId);
  const base = POB_BASE_TAGS[index];
  if (!base || !Object.hasOwn(sources,source)) return [];
  const baseType = baseTypes.get(item.baseId);
  // Save validation asks for the same base pool once per affix; the
  // influence scan + key build dominated that path. Memoize the pool
  // lookup itself (pools below already memoize construction).
  const memoKey = `${source}:${item.baseId}:${source === 'explicit' ? [...(item.influences || [])].sort().join(',') : ''}`;
  const memoized = candidateCache.get(memoKey);
  if (memoized) return memoized;
  const influences = source === 'explicit' ? Object.entries(base.influenceTags).filter(([id]) => item.influences?.includes(id)) : [];
  const cacheKey = source === 'bench' || source === 'essence' || source === 'temple' ? `${source}:${baseType}` :
    `${source}:${index}:${influences.map(([id]) => id).join(',')}`;
  if (pools.has(cacheKey)) {
    const pool = pools.get(cacheKey);
    candidateCache.set(memoKey, pool);
    return pool;
  }
  const byInfluence = new Map(influences.map(([id,tag]) => [tag,id]));
  const tags = new Set([...base.tags, ...byInfluence.keys()]);
  const matches = ([tag]) => tags.has(tag);
  const pool = [];
  const upgrades = [];
  const tiers = new Map();
  for (const def of sources[source]) {
    // Master recipes and essences grant an explicit mod by exact item type,
    // including mods with zero natural spawn weight in ModExplicit.lua.
    const match = def.types ? (def.types.includes(baseType) ? [null,1] : null) : def.weights.find(matches);
    if (!match) continue;
    const influence = byInfluence.get(match[0]);
    // PoB Classes/Item.lua assigns a selection weight of 1000 for an Elevated
    // influence match. Its source spawn weight stays zero in every natural pool.
    const selectionWeight = def.elevated && influence ? 1000 : match[1];
    if (!selectionWeight) continue;
    const multiplier = def.types ? 100 : def.multipliers.find(matches)?.[1] ?? 100;
    const weight = selectionWeight * multiplier / 100;
    if (weight <= 0) continue;
    const entry = {...def, weight, ...(influence ? {influence} : {})};
    if (def.elevated) {
      if (influence) upgrades.push({...entry, tier:1});
      continue;
    }
    pool.push(entry);
    // Sealed 3.19-absent forms rank in their own series so they cannot
    // shift the tier numbers of the rollable 3.19 forms.
    const series = `${entry.side}:${entry.group}:${entry.statOrder}:${influence || ''}:${entry.essenceType ?? ''}:${entry.sealed319 ? 'sealed' : ''}`;
    entry.series = series;
    if (!tiers.has(series)) tiers.set(series, []);
    tiers.get(series).push(entry);
  }
  // Tier numbers describe the full series on this particular base. Item level
  // filters after ranking, so a low-level roll does not turn into T1.
  for (const list of tiers.values()) {
    list.sort((a,b) => b.level - a.level || (b.essenceTier || 0) - (a.essenceTier || 0));
    let tier = 0;
    let previous;
    for (const entry of list) {
      // Equal-level alternatives such as the three Hunter Conflux mods share
      // a tier. Their source row order does not make one an upgrade of another.
      if (!previous || entry.level !== previous.level || entry.essenceTier !== previous.essenceTier) tier++;
      entry.tier = tier;
      previous = entry;
    }
  }
  if (upgrades.length) indexElevations(pool, upgrades);
  pools.set(cacheKey, pool);
  candidateCache.set(memoKey, pool);
  return pool;
}

export function pobModsForItem(item, side, usedGroups = new Set()) {
  // 3.19 不存在的显式形态不进滚动池；定义与候选表保留，
  // 已有存档词缀的校验/结算/神圣石重骰不受影响。
  return eligible(candidates(item), item, side, usedGroups)
    .filter(def => !def.sealed319);
}

export function pobSpecialModsForItem(item, source, side, usedGroups = new Set()) {
  if (source === 'explicit' || !source) return [];
  // Cannot-roll-attack/caster crafts do not restrict the veiled pool:
  // unveiling ignores them in the original.
  const pool = eligible(candidates(item, source), item, side, usedGroups, source === 'veiled', source);
  // Sealed forms (post-3.19 veiled rows, superseded essence mappings)
  // stay out of unveil/essence pools; definitions remain. Bench recipes
  // are filtered by crafting-bench via POST_319_BENCH_RECIPES instead, so
  // a direct craft attempt can report the exclusion reason.
  return source === 'bench' ? pool : pool.filter(def => !def.sealed319);
}

// Existing affixes can add spawn tags to the item (PoB addsTags, e.g.
// grants_2h_support from a Maim-support suffix). Generation weights are
// first-match over base + influence + added tags, so an added tag ahead of
// the static match can zero out (or reweight) a candidate: a second
// two-handed support grant must not roll once the tag is present.
function addedSpawnTags(item) {
  const tags = new Set();
  for (const affix of [...(item?.prefixes || []), ...(item?.suffixes || [])]) {
    if (isUnrevealedVeiled(affix)) continue;
    for (const tag of pobMod(affix.id)?.addsTags || []) tags.add(tag);
  }
  return tags;
}

function eligible(pool, item, side, usedGroups, ignoreRestrictions = false, source = 'explicit') {
  const restrictions = ignoreRestrictions ? new Set() : pobRestrictionFlags(item);
  const addedTags = addedSpawnTags(item);
  // Offline batches generate hundreds of items from the same bases.
  // Eligibility depends only on this key (the pool already encodes base
  // and influences), so reuse the filtered pool instead of rescanning
  // every candidate for every affix roll. Return a copy: some callers
  // splice their pool.
  // baseId/influences stay in the key: bench/essence pools are shared
  // by item type, but the added-tag reweight below reads this base's
  // own spawn tags.
  const cacheKey = [item.baseId,[...(item.influences||[])].sort().join(','),
    side || '', item.level, source, ignoreRestrictions ? 1 : 0,
    [...usedGroups].sort().join(','), [...restrictions].sort().join(','),
    [...addedTags].sort().join(',')].join('|');
  let byKey = eligibleCache.get(pool);
  if (!byKey) { byKey = new Map(); eligibleCache.set(pool, byKey); }
  const cached = byKey.get(cacheKey);
  if (cached) return cached.slice();
  const remember = result => { byKey.set(cacheKey, result); return result.slice(); };
  const basic = def => (!side || def.side === side) && def.level <= item.level &&
    !usedGroups.has(def.group) && !def.modifierGroups.some(group => usedGroups.has(group)) &&
    !modIsRestricted(def, restrictions);
  const added = addedTags;
  if (!added.size) return remember(pool.filter(basic));
  const base = POB_BASE_TAGS[baseIds.get(item?.baseId)];
  const tags = new Set(base?.tags || []);
  if (source === 'explicit' && base) {
    for (const [id, tag] of Object.entries(base.influenceTags)) {
      if (item.influences?.includes(id)) tags.add(tag);
    }
  }
  for (const tag of added) tags.add(tag);
  const result = [];
  for (const def of pool) {
    if (!basic(def)) continue;
    // Bench/essence entries match by exact item type, not spawn weights.
    if (def.types) { result.push(def); continue; }
    const match = def.weights.find(([tag]) => tags.has(tag));
    if (!match || !match[1]) continue;
    const multiplier = def.multipliers.find(([tag]) => tags.has(tag))?.[1] ?? 100;
    const weight = match[1] * multiplier / 100;
    if (weight <= 0) continue;
    result.push(weight === def.weight ? def : {...def, weight});
  }
  return remember(result);
}

function elevationFor(item, originalId, allowRestricted = false) {
  const upgrade = elevations.get(candidates(item))?.byOriginal.get(originalId);
  if (upgrade && upgrade.level <= item.level && pobMod(originalId).level <= item.level &&
      (allowRestricted || !modIsRestricted(upgrade, pobRestrictionFlags(item)))) return upgrade;
}

export function pobElevationFor(item, originalId) {
  return elevationFor(item, originalId);
}

function available(item, id, allowRestricted = false) {
  const def = pobMod(id);
  if (def?.elevated) {
    const upgrade = elevations.get(candidates(item))?.byId.get(id);
    return upgrade && elevationFor(item, upgrade.originalId, allowRestricted);
  }
  let entry;
  if (def) {
    const pool = candidates(item, def.source);
    let index = poolIndexes.get(pool);
    if (!index) {
      index = new Map();
      for (const candidate of pool) if (!index.has(candidate.id)) index.set(candidate.id, candidate);
      poolIndexes.set(pool, index);
    }
    const found = index.get(id);
    entry = found && found.level <= item.level ? found : undefined;
  }
  return entry && (allowRestricted || def.source === 'veiled' ||
    !modIsRestricted(entry, pobRestrictionFlags(item))) ? entry : undefined;
}

export function rollRange({min,max,step}, rng) {
  if (min === max) return min;
  const scale = Math.round(1 / step);
  const count = Math.round((max - min) * scale) + 1;
  return (Math.round(min * scale) + Math.min(count - 1, Math.floor(rng() * count))) / scale;
}

function instantiate(def, values) {
  const {id,group,modifierGroups,tier,name,stat,influence,artisan,crafted} = def;
  const primary = def.effects.find(line => line.stats);
  const value = primary ? primary.constant ?? values[primary.offset] * (primary.sign ?? 1) / primary.scale : values[0] ?? 0;
  return {id,group,modifierGroups:[...modifierGroups],tier,name,stat,value,values,
    ...(def.elevated ? {elevated:true} : {}),
    ...(influence ? {influence} : {}), ...(artisan ? {artisan} : {}), ...(crafted ? {crafted} : {})};
}

function makePobModWithAllowance(item, id, rng, allowRestricted) {
  const def = available(item, id, allowRestricted);
  if (!def) return null;
  return instantiate(def, def.ranges.map(bounds => rollRange(bounds, rng)));
}

export function makePobMod(item, id, rng = Math.random) {
  return makePobModWithAllowance(item, id, rng, false);
}

// An exact transfer keeps every number and takes its tier from the new base.
// Unveiling instead carries variable rolls across in order, skipping constants.
export function transferPobRoll(item, id, original) {
  const dest = available(item, id, id === original.id);
  const source = pobMod(original.id);
  if (!dest || !source) return null;
  if (id === original.id) return instantiate(dest, [...original.values]);
  const ratios = source.ranges.flatMap(({min,max}, index) =>
    max === min ? [] : [(original.values[index] - min) / (max - min)]);
  let cursor = 0;
  const values = dest.ranges.map(({min,max,step}) => {
    if (min === max) return min;
    const ratio = ratios[cursor++] ?? ratios[0] ?? .5;
    const scale = Math.round(1 / step);
    return Math.round((min + ratio * (max - min)) * scale) / scale;
  });
  return instantiate(dest, values);
}

export function rollPobMod(item, side, rng = Math.random, usedGroups) {
  const pool = pobModsForItem(item, side, usedGroups);
  if (!pool.length) return null;
  let position = rng() * pool.reduce((sum,entry) => sum + entry.weight, 0);
  const selected = pool.find(entry => (position -= entry.weight) < 0) || pool.at(-1);
  return makePobMod(item, selected.id, rng);
}

export function rerollPobMod(item, affix, rng = Math.random) {
  const rolled = makePobModWithAllowance(item, affix.id, rng, true);
  return rolled && {...affix, ...rolled};
}

export function stepPobMod(item, affix, direction, rng = Math.random) {
  const current = available(item, affix.id, true);
  if (!current) return null;
  if (current.elevated) {
    return makePobMod(item, direction > 0 ? current.originalId : current.id, rng);
  }
  const restrictions = pobRestrictionFlags(item);
  const next = candidates(item, current.source).find(def => def.series === current.series &&
    def.tier === current.tier + direction && def.level <= item.level && !modIsRestricted(def, restrictions) &&
    // 升降阶不能步入 3.19 不存在的封存形态（如长杖 +4 法术宝石档）。
    !def.sealed319);
  return rerollPobMod(item, {...affix, id:next?.id || current.id}, rng);
}

export function pobModStats(affix) {
  const result = {local:{},global:{}};
  if (isUnrevealedVeiled(affix)) return result;
  const def = pobMod(affix.id);
  if (!def) return result;
  for (const {stats,scope,offset,pair,scale,sign = 1,constant} of def.effects) {
    if (!stats) continue;
    const target = result[scope];
    stats.forEach((key, index) => {
      const value = constant ?? affix.values[offset + (pair ? index : 0)] * sign / scale;
      target[key] = (target[key] || 0) + value;
    });
  }
  return result;
}

// One official line per effect: hybrids are separate lines in the
// original tooltip, never joined with separators.
export function pobModLines(affix) {
  const def = pobMod(affix.id);
  if (!def) return [];
  // Values are stored in display units; round float noise before formatting.
  const value = index => Math.round(affix.values[index] * 1e6) / 1e6;
  return def.effects.map(({stats,offset,label,scale,pair,text,sign = 1,constant,note}) => {
    if (constant !== undefined) return label;
    if (!stats) {
      let cursor = offset;
      const zh = translatedModText(text, affix.values.slice(cursor));
      return `${zh ?? text.replace(numberPattern, () => affix.values[cursor++])}（未结算）`;
    }
    const number = value(offset) * sign;
    const line = pair
      ? officialModLine(label, `${number}–${value(offset + 1)}`, {pair:true})
      : officialModLine(label, number, {percent:scale === 100});
    return note ? `${line}（${note}）` : line;
  });
}

export function pobModText(affix) {
  return pobModLines(affix).join(' · ');
}

export function validatePobMod(item, side, affix) {
  try {
    return validatePobModStrict(item, side, affix);
  } catch (error) {
    // Stock affixes rolled before the 3.19 alignment may exceed the new
    // ranges, sit on a changed side/group/tier, or no longer be available
    // on the base (level/weight/types reverted). Keep the item and its
    // rolled values settling as-is instead of failing the load or
    // silently deleting equipment; only structural sanity is required.
    // New rolls/crafts/unveils/essences only produce 3.19 forms, and a
    // divine reroll brings values back into the 3.19 range.
    const def = pobMod(affix?.id);
    if (def && (def.aligned319 || def.sealed319) &&
        Array.isArray(affix.values) && affix.values.every(Number.isFinite) &&
        stockAffixPlausible(item, side, affix, def))
      return true;
    throw error;
  }
}

// Plausibility bounds for a pre-alignment stock affix: precision and
// value/derived-value consistency always hold; ranges may exceed the
// 3.19 bounds only where the lines themselves changed (or the form is
// sealed, in which case its own ranges still bind); side/level may
// differ only where the alignment changed them.
function stockAffixPlausible(item, side, affix, def) {
  if (side !== def.side && !def.sideAligned319) return false;
  // Influence guard: the alignment never changed influence sourcing, so
  // a stock influence affix must still sit on an item carrying that
  // influence, and an influence-only mod must carry its marker. Without
  // this the stock fallback would bless a forged influence affix on an
  // ordinary item (strict validation fails it, fallback must not pass).
  const itemInfluences = item?.influences || [];
  if (affix.influence && !itemInfluences.includes(affix.influence))
    return false;
  // Only explicit-pool entries carry an influence marker.
  if (affix.influence && def.source !== 'explicit') return false;
  const base = POB_BASE_TAGS[baseIds.get(item?.baseId)];
  if (base && def.source === 'explicit') {
    const byTag = new Map(Object.entries(base.influenceTags)
      .map(([id, tag]) => [tag, id]));
    const routes = new Set();
    let naturalRoute = false;
    for (const [tag, weight] of def.weights) {
      // Elevated rows carry weight 0 on their influence tag (selection
      // weight is assigned in candidates()); they are still routes.
      if (byTag.has(tag)) {
        if (weight || def.elevated) routes.add(byTag.get(tag));
      } else if (weight) naturalRoute = true;
    }
    if (affix.influence && routes.size && !routes.has(affix.influence))
      return false;
    if ((def.elevated || (routes.size && !naturalRoute)) &&
        !routes.has(affix.influence)) return false;
  } else if (def.elevated && !affix.influence) return false;
  // Artisan/crafted/elevated markers never changed in the alignment.
  if (affix.artisan !== def.artisan || affix.crafted !== def.crafted ||
      affix.elevated !== def.elevated) return false;
  if (def.level > item.level && !def.levelAligned319) return false;
  if (affix.values.length !== def.ranges.length &&
      !def.sealed319 && !def.linesAligned319) return false;
  for (const [index, value] of affix.values.entries()) {
    const range = def.ranges[index];
    if (!range) continue;
    const scale = Math.round(1 / range.step);
    if (value !== Math.round(value * scale) / scale) return false;
    if (def.sealed319 || !def.linesAligned319) {
      if (value < range.min || value > range.max) return false;
    } else {
      const span = range.max - range.min;
      if (value < range.min - span - Math.abs(range.min) * .6 ||
          value > range.max + span + Math.abs(range.max) * .6) return false;
    }
  }
  if (affix.values.length === def.ranges.length) {
    const expected = instantiate(def, affix.values);
    if (Number.isFinite(expected.value) &&
        Math.abs(affix.value - expected.value) > 1e-9) return false;
    // Tier/name/group/stat may only differ where the alignment moved them.
    const poolTier = available(item, affix.id, true)?.tier;
    if (poolTier !== undefined && affix.tier !== poolTier &&
        (!def.sealed319 && Math.abs(affix.tier - poolTier) > 2 ||
         !def.sealed319 && !def.linesAligned319 && !def.levelAligned319 &&
         !def.groupAligned319)) return false;
    if (!def.groupAligned319 && !def.sealed319 &&
        JSON.stringify(affix.modifierGroups) !== JSON.stringify(expected.modifierGroups))
      return false;
    if (affix.group !== expected.group && !def.groupAligned319 && !def.sealed319)
      return false;
  }
  return true;
}

function validatePobModStrict(item, side, affix) {
  const def = available(item, affix?.id, true);
  const values = affix?.values;
  if (!def || side !== def.side || !Array.isArray(values) || values.length !== def.ranges.length) {
    throw Error('PoB 词缀的基底、势力、部位、等级或数值数量无效。');
  }
  for (const [index,{min,max,step}] of def.ranges.entries()) {
    const value = values[index];
    const scale = Math.round(1 / step);
    if (!Number.isFinite(value) || value < min || value > max || value !== Math.round(value * scale) / scale) {
      throw Error('PoB 词缀数值超出阶级范围或精度无效。');
    }
  }
  const expected = instantiate(def, values);
  if (['id','name','group','tier','stat','value','influence','artisan','crafted','elevated'].some(key => affix[key] !== expected[key]) ||
      !Array.isArray(affix.modifierGroups) || affix.modifierGroups.length !== expected.modifierGroups.length ||
      expected.modifierGroups.some((group,i) => group !== affix.modifierGroups[i])) {
    throw Error('PoB 词缀组、阶级、属性或数值无效。');
  }
  return true;
}
