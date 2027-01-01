// Import only the equipment lists. PoB's Item.lua counts implicits before filtering variants.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ITEM_BASES, UNIQUE_BASES, ITEM_BASE_SOURCE} from '../src/data/item-base-data.mjs';
import {gemLevelStat, gemLevelLabel} from '../src/skills/gem-levels.mjs';
// ≤3.1 年代解锁名单与运行时共用同一份真相源，勿在此另抄。
import {isPreElderUnlockedUnique} from '../src/data/unique-era-data.mjs';
import {UNIQUE_319_LINE_OVERRIDES} from '../src/data/unique-319-overrides.mjs';

const source = 'PathOfBuilding-dev/src/Data/Uniques';
const files = 'axe mace sword bow wand staff dagger claw shield quiver helmet body gloves boots belt amulet ring'.split(' ');
const outputArg=process.argv.find(arg=>arg.startsWith('--output='))?.slice(9);
const output = outputArg ? pathToFileURL(resolve(outputArg))
  : new URL('../src/data/pob-unique-data.mjs', import.meta.url);
const bases = new Map([...ITEM_BASES, ...UNIQUE_BASES].map(base => [base.english, base]));
// Uniques/staff.lua uses the accented spelling, Bases/staff.lua uses ASCII.
bases.set('Maelström Staff', bases.get('Maelstrom Staff'));
const digest = createHash('sha256');
const names = {
  'Headhunter':'猎首', 'Mageblood':'魔血', 'Tabula Rasa':'无尽之衣', "Kaom's Heart":'冈姆的壮志',
  "Kaom's Roots":'冈姆的稳重之靴', "Kaom's Sign":'冈姆的远见', "Kaom's Way":'冈姆之路',
  'Goldrim':'金缕帽', 'Wanderlust':'苦行之履', 'Lifesprig':'生机之记', 'Quill Rain':'骤雨之弦',
  'Storm Cloud':'暴雨之弦', 'Silverbranch':'银枝', 'Windripper':'裂风', 'Death’s Opus':'死亡之作',
  'Dreadarc':'恐惧之镰', 'The Screaming Eagle':'尖鸣之鹰', 'The Gryphon':'狮鹫', 'Actum':'裁决',
  'Redbeak':'赤喙', 'The Princess':'公主', 'The Tempest':'暴风雨', 'Oni-Goroshi':'鬼弑',
  'Abyssus':'深渊之唤', 'The Baron':'男爵', 'Devoto’s Devotion':'德沃托的信念之盔',
  'Shavronne’s Wrappings':'薛朗的护身长袍', 'Carcass Jack':'尸体爆破', 'The Covenant':'血誓',
  'Belly of the Beast':'兽腹', 'Lightning Coil':'雷语', 'Queen of the Forest':'森林之后',
  'Atziri’s Step':'阿兹里的金履', 'Skyforth':'天赋之履', 'Seven-League Step':'七里靴',
  'Astramentis':'均衡之符', 'Carnage Heart':'屠戮之心', 'The Anvil':'信念之砧',
  'Eye of Chayula':'夏乌拉之眼', 'Presence of Chayula':'夏乌拉之印', 'The Pandemonius':'群魔殿',
  'Blackheart':'黑心', 'Le Heup of All':'英灵宝环', 'Dream Fragments':'梦语之痕',
  'Berek’s Grip':'贝雷克的冰与雷之曲', 'Berek’s Pass':'贝雷克的冰与火之歌',
  'Berek’s Respite':'贝雷克的火与雷之乐', 'The Taming':'元素之章', 'Pyre':'燃焰',
  'Praxis':'普拉克斯', 'Thief’s Torment':'窃罪', 'Perandus Signet':'普兰德斯之印',
  'Meginord’s Girdle':'梅吉诺德的力量泉源', 'Belt of the Deceiver':'狡徒束腰', 'Wurm’s Molt':'龙蜕之带',
  'Aegis Aurora':'极光之盾', 'The Squire':'侍从', 'Lioneye’s Remorse':'狮眼的荣耀之盾',
  'Facebreaker':'毁面者', 'Lochtonial Caress':'意志呼唤', 'Hrimsorrow':'冰冷之眼',
  'Ondar’s Clasp':'恩德的迅影', 'Tombfist':'陵拳', 'The Embalmer':'福尔的裹手',
  'Void Battery':'潜能魔棒', 'Apep’s Rage':'艾普之怒', 'The Poet’s Pen':'羽毛笔',
  'The Searing Touch':'炽炎之使', 'Pledge of Hands':'誓约', 'The Whispering Ice':'冰点低语',
  'Starforge':'塑星者', 'Voidforge':'裂界者', 'Paradoxica':'悖论', 'Cospri’s Malice':'卡斯普里的怨恨',
  'Bino’s Kitchen Knife':'比诺的厨刀', 'Arakaali’s Fang':'阿拉卡力之牙', 'Bloodseeker':'嗜血之爪',
  'The Wasp Nest':'蜂巢', 'The Iron Fortress':'钢铁壁垒', 'Hyrri’s Ire':'西里的战衣',
  'Karui Ward':'卡鲁的战徽', 'Heatshiver':'寒焰', 'Breathstealer':'窃息',
  'Faithguard':'信仰之卫', 'Cadigan’s Crown':'卡迪根之冠', 'Nightgrip':'夜之触', 'Olroth’s Charge':'奥尔罗斯的冲锋',
  'Medved’s Challenge':'梅德韦德的挑战', 'Incandescent Heart':'炽炎之心', 'Original Sin':'原罪', 'The Consuming Dark':'蚕食之暗',
  'Infernal Mantle':'炼狱之衣', 'Cloak of Defiance':'卫道之袍', 'The Surrender':'降伏', 'Crown of Thorns':'荆棘之冠',
  'Geofri’s Sanctuary':'吉尔菲的圣殿', 'Giantsbane':'巨人之祸', 'Repentance':'悔悟', 'Kikazaru':'基加萨鲁',
  'Duskdawn':'宵晓', 'Taryn’s Shiver':'塔林的战栗', 'Shimmeron':'闪耀', 'Nebuloch':'尼布洛克', 'Scaeva':'食蚜',
  'Soul Tether':'灵魂羁绊', 'The Dark Seer':'黑暗先知', 'The Blood Dance':'鲜血狂舞', 'Darkray Vectors':'暗雷',
};
function displayName(english) {
  const key = english.replace(/^Replica /, '');
  const name = names[key] ?? names[key.replaceAll("'", '’')];
  return name ? (english.startsWith('Replica ') ? '仿品·' : '') + name : english;
}

// Match complete modifiers. Only the explicitly supported conditions below may be separated.
const flat = {
  'maximum Life':['maxHp','最大生命'], 'maximum Mana':['bonusMana','最大魔力'],
  'Maximum Life':['maxHp','最大生命'], 'Maximum Rage':['maxRage','怒火上限'],
  'Strength':['strength','力量'], 'Dexterity':['dexterity','敏捷'], 'Intelligence':['intelligence','智慧'],
  'Strength and Dexterity':['strength dexterity','力量和敏捷'], 'Strength and Intelligence':['strength intelligence','力量和智慧'],
  'Dexterity and Intelligence':['dexterity intelligence','敏捷和智慧'], 'all Attributes':['allAttributes','全属性'],
  'Armour':['armor','护甲','defence'], 'Evasion Rating':['evasionRating','闪避值','defence'],
  'maximum Energy Shield':['energyShield','最大能量护盾','defence'], 'Accuracy Rating':['accuracy','命中值','weapon'],
  'Armour and Evasion Rating':['armor evasionRating','护甲和闪避值','defence'],
  'Evasion Rating and Energy Shield':['evasionRating energyShield','闪避值和能量护盾','defence'],
  'Ward':['ward','结界','defence'], 'Total Mana Cost of Skills':['manaCostFlat','技能总魔力消耗'],
  'Maximum Mana':['bonusMana','最大魔力'], 'Maximum Energy Shield':['energyShield','最大能量护盾','defence'],
  'Maximum Frenzy Charges':['maxFrenzyCharges','狂怒球上限'], 'Maximum Endurance Charges':['maxEnduranceCharges','耐力球上限'],
  'Maximum Power Charges':['maxPowerCharges','暴击球上限'],
  'maximum number of Summoned Totems':['totemLimit','图腾召唤上限'],
  'maximum number of Raised Zombies':['minionZombieLimit','僵尸召唤上限'],
  'maximum number of Skeletons':['minionSkeletonLimit','骷髅召唤上限'],
  'maximum number of Spectres':['minionSpectreLimit','幽魂召唤上限'],
  'maximum number of Summoned Golems':['minionGolemLimit','魔像召唤上限'],
  'maximum number of Summoned Phantasms':['minionPhantasmLimit','幻灵召唤上限'],
};
const percentages = {
  'all Elemental Resistances':['resistance','所有元素抗性'], 'Fire Resistance':['fireResistance','火焰抗性'],
  'Cold Resistance':['coldResistance','冰霜抗性'], 'Lightning Resistance':['lightningResistance','闪电抗性'],
  'Chaos Resistance':['chaosResistance','混沌抗性'], 'Cold and Lightning Resistances':['coldResistance lightningResistance','冰霜和闪电抗性'],
  'Fire and Cold Resistances':['fireResistance coldResistance','火焰和冰霜抗性'],
  'Fire and Lightning Resistances':['fireResistance lightningResistance','火焰和闪电抗性'],
  'maximum Fire Resistance':['maxFireResistance','火焰抗性上限'], 'maximum Cold Resistance':['maxColdResistance','冰霜抗性上限'],
  'maximum Lightning Resistance':['maxLightningResistance','闪电抗性上限'],
  'maximum Chaos Resistance':['maxChaosResistance','混沌抗性上限'],
  'Lightning and Chaos Resistances':['lightningResistance chaosResistance','闪电和混沌抗性'],
  'Fire and Chaos Resistances':['fireResistance chaosResistance','火焰和混沌抗性'],
  'Cold and Chaos Resistances':['coldResistance chaosResistance','冰霜和混沌抗性'],
  'all maximum Resistances':['maxFireResistance maxColdResistance maxLightningResistance maxChaosResistance','所有抗性上限'],
  'all maximum Elemental Resistances':['maxFireResistance maxColdResistance maxLightningResistance','所有元素抗性上限'],
  'Global Critical Strike Multiplier':['critMulti','全域暴击伤害加成'], 'Critical Strike Multiplier':['critMulti','暴击伤害加成'],
  'Damage over Time Multiplier for Ailments':['igniteDotMultiplier poisonDotMultiplier bleedDotMultiplier','异常状态持续伤害加成'],
  'Chance to Block':['block','格挡率','shield'], 'Chance to Block Attack Damage':['block','攻击格挡率','shield'],
  'Chance to Block Spell Damage':['spellBlock','法术格挡率'], 'chance to Suppress Spell Damage':['suppression','法术压制率'],
  'chance to Block Spell Damage':['spellBlock','法术格挡率'],
  'maximum Chance to Block Attack Damage':['maxBlock','攻击格挡率上限'],
  'maximum Chance to Block Spell Damage':['maxSpellBlock','法术格挡率上限'],
  'Critical Strike Chance':['attackCritFlat spellCritFlat','攻击和法术基础暴击率'],
  'Attack Critical Strike Chance':['attackCritFlat','攻击基础暴击率'], 'Spell Critical Strike Chance':['spellCritFlat','法术基础暴击率'],
  'Damage over Time Multiplier':['dotMultiplier','持续伤害加成'],
  'Damage over Time Multiplier for Poison':['poisonDotMultiplier','中毒持续伤害加成'],
  'Damage over Time Multiplier for Bleeding':['bleedDotMultiplier','流血持续伤害加成'],
  'Damage over Time Multiplier for Ignite':['igniteDotMultiplier','点燃持续伤害加成'],
  'chance to cause Bleeding on Hit':['bleedChance','击中时流血几率'], 'chance to Poison on Hit':['poisonChance','击中时中毒几率'],
  'chance to Ignite':['igniteChance','点燃几率'], 'chance to Freeze':['freezeChance','冻结几率'], 'chance to Shock':['shockChance','感电几率'],
  'chance to Avoid being Stunned':['stunAvoidance','避免晕眩几率'],
  'chance to Avoid Elemental Ailments':['elementalAilmentAvoidance','避免元素异常状态几率'],
  'chance to Avoid being Ignited':['igniteAvoidance','避免点燃几率'],
  'chance to Avoid being Chilled':['chillAvoidance','避免冰缓几率'],
  'chance to be inflicted with Bleeding when Hit by an Attack':['bleedOnAttackHitChance','受到攻击击中时被施加流血几率'],
  'chance to Poison':['poisonChance','中毒几率'],
  'chance to deal Double Damage':['doubleDamageChance','双倍伤害几率'],
  'chance to Freeze, Shock and Ignite':['freezeChance shockChance igniteChance','冻结、感电和点燃几率'],
  'of Damage Leeched as Life':['lifeLeech','伤害生命偷取'], 'of Damage Leeched as Mana':['manaLeech','伤害魔力偷取'],
  'of Elemental Damage Leeched as Life':['fireLifeLeech coldLifeLeech lightningLifeLeech','元素伤害生命偷取'],
  'of Damage taken Recouped as Life':['lifeRecoup','承受伤害补偿为生命'],
  'of Damage taken Recouped as Mana':['manaRecoup','承受伤害补偿为魔力'],
  'of Damage taken Recouped as Energy Shield':['esRecoup','承受伤害补偿为能量护盾'],
  'of Physical Damage from Hits taken as Fire Damage':['physicalTakenAsFire','击中物理伤害转为火焰承受'],
  'of Physical Damage from Hits taken as Cold Damage':['physicalTakenAsCold','击中物理伤害转为冰霜承受'],
  'of Physical Damage from Hits taken as Lightning Damage':['physicalTakenAsLightning','击中物理伤害转为闪电承受'],
  'of Physical Damage from Hits taken as Chaos Damage':['physicalTakenAsChaos','击中物理伤害转为混沌承受'],
  'additional Physical Damage Reduction':['physicalReduction','额外物理伤害减免'],
  'of Physical Damage Converted to Fire Damage':['physToFire','物理伤害转为火焰伤害'],
  'of Physical Damage Converted to Cold Damage':['physToCold','物理伤害转为冰霜伤害'],
  'of Physical Damage Converted to Lightning Damage':['physToLightning','物理伤害转为闪电伤害'],
  'of Physical Damage Converted to Chaos Damage':['physToChaos','物理伤害转为混沌伤害'],
  'of Lightning Damage Converted to Cold Damage':['lightningToCold','闪电伤害转为冰霜伤害'],
  'of Cold Damage Converted to Fire Damage':['coldToFire','冰霜伤害转为火焰伤害'],
  'of Fire Damage Converted to Chaos Damage':['fireToChaos','火焰伤害转为混沌伤害'],
};
const increases = {
  'Armour':['armorPct','护甲','defence'], 'Evasion Rating':['evasionRatingPct','闪避值','defence'],
  'Energy Shield':['energyShieldPct','能量护盾','defence'], 'maximum Energy Shield':['energyShieldPct','最大能量护盾'],
  'Armour and Evasion':['armorPct evasionRatingPct','护甲和闪避值','defence'],
  'Evasion Rating and Armour':['armorPct evasionRatingPct','护甲和闪避值','defence'],
  'Armour and Energy Shield':['armorPct energyShieldPct','护甲和能量护盾','defence'],
  'Evasion and Energy Shield':['evasionRatingPct energyShieldPct','闪避值和能量护盾','defence'],
  'Armour, Evasion and Energy Shield':['armorPct evasionRatingPct energyShieldPct','护甲、闪避值和能量护盾','defence'],
  'Global Defences':['armorPct evasionRatingPct energyShieldPct wardPct','全域防御'],
  'Global Evasion Rating':['evasionRatingPct','全域闪避值'],
  'Defences from Equipped Shield':['shieldDefencesPct','已装备盾牌的防御'],
  'bonuses gained from Equipped Quiver':['quiverBonusPct','已装备箭袋的词缀效果'],
  'Ward':['wardPct','结界','defence'],
  'Totem Life':['totemLifePct','图腾生命'],
  'Totem Placement speed':['totemPlacementSpeed','图腾放置速度'],
  'Totem Damage':['totemPct','图腾伤害'],
  'Strength':['strengthPct','力量'], 'Dexterity':['dexterityPct','敏捷'], 'Intelligence':['intelligencePct','智慧'],
  'Attributes':['strengthPct dexterityPct intelligencePct','所有属性'],
  'Life Regeneration rate':['lifeRegenRatePct','生命再生速度'],
  'Life Recovery rate':['lifeRecoveryRatePct','生命恢复速度'],
  'Energy Shield Recovery rate':['energyShieldRecoveryRatePct','能量护盾恢复速度'],
  'Recovery rate of Life and Energy Shield':['lifeRecoveryRatePct energyShieldRecoveryRatePct','生命和能量护盾恢复速度'],
  'Light Radius':['lightRadiusPct','照亮范围'],
  'Warcry Speed':['warcrySpeed','战吼速度'],
  'Warcry Buff Effect':['warcryBuffEffect','战吼增益效果'],
  'Warcry Cooldown Recovery Rate':['warcryCooldownRecovery','战吼冷却恢复速度'],
  'Trap Throwing Speed':['trapThrowSpeed','陷阱投掷速度'],
  'Cooldown Recovery Rate for throwing Traps':['trapCooldownRecovery','陷阱投掷冷却恢复速度'],
  'Impale Effect':['impaleEffect','穿刺效果'],
  'Rarity of Items found':['itemRarity','物品稀有度'],
  'Item Rarity':['itemRarity','物品稀有度'],
  'Rarity of Items Dropped by Frozen Enemies':['frozenItemRarity','冻结敌人的掉落物品稀有度'],
  'Rarity of Items Dropped by Slain Shocked Enemies':['shockedItemRarity','感电敌人的掉落物品稀有度'],
  'Maximum Life':['hpPct','最大生命'], 'Maximum Energy Shield':['energyShieldPct','最大能量护盾'],
  'maximum Life, Mana and Global Energy Shield':['hpPct manaPct energyShieldPct','最大生命、魔力和全域能量护盾'],
  'Mana Cost Efficiency':['manaCostEfficiency','魔力消耗效能'],
  'Power Charge Duration':['powerChargeDurationPct','暴击球持续时间'],
  'Frenzy Charge Duration':['frenzyChargeDurationPct','狂怒球持续时间'],
  'Endurance Charge Duration':['enduranceChargeDurationPct','耐力球持续时间'],
  'Endurance, Frenzy and Power Charge Duration':['enduranceChargeDurationPct frenzyChargeDurationPct powerChargeDurationPct','耐力球、狂怒球和暴击球持续时间'],
  'Chance to Block':['blockPct','格挡率','shield'],
  'maximum Life':['hpPct','最大生命'], 'maximum Mana':['manaPct','最大魔力'],
  'Mana Regeneration Rate':['manaRegenPct','魔力再生速度'], 'Energy Shield Recharge Rate':['energyShieldRechargePct','能量护盾充能速度'],
  'Movement Speed':['movementSpeed','移动速度'], 'Cast Speed':['castSpeed','施法速度'],
  'Global Attack Speed':['attackSpeed','全域攻击速度'],
  'Minion Duration':['minionDurationPct','召唤物持续时间'],
  'Minion Attack Speed':['minionAttackSpeed','召唤生物攻击速度'],
  'Minion Movement Speed':['minionMovementSpeed','召唤生物移动速度'],
  'Attack Speed':['attackSpeed','攻击速度','weapon'], 'Attack and Cast Speed':['attackSpeed castSpeed','攻击和施法速度'],
  'Critical Strike Chance':['critChancePct','暴击率','weapon'], 'Global Critical Strike Chance':['critChancePct','全域暴击率'],
  'Spell Critical Strike Chance':['spellCritChancePct','法术暴击率'],
  'Critical Strike Chance for Spells':['spellCritChancePct','法术暴击率'],
  'Critical Strike Chance with Bows':['bowCritChancePct','弓攻击暴击率'],
  'Global Accuracy Rating':['accuracyPct','全域命中值'], 'Accuracy Rating':['accuracyPct','命中值'],
  'Physical Damage':['physicalPct','物理伤害','weapon'], 'Global Physical Damage':['physicalPct','全域物理伤害'],
  'Physical Attack Damage':['physicalAttackPct','物理攻击伤害'], 'Physical Damage with Attacks':['physicalAttackPct','攻击物理伤害'],
  'Damage':['damagePct','伤害'], 'Global Damage':['damagePct','全域伤害'],
  'Attack Damage':['attackPct','攻击伤害'], 'Melee Damage':['meleePct','近战伤害'],
  'Spell Damage':['spellDamagePct','法术伤害'], 'Projectile Damage':['projectilePct','投射物伤害'], 'Area Damage':['areaPct','范围伤害'],
  'Projectile Attack Damage':['projectileAttackPct','投射物攻击伤害'],
  'Projectile Speed':['projectileSpeedPct','投射物速度'], 'Area of Effect':['areaOfEffectPct','效果区域'],
  'Fire Damage':['firePct','火焰伤害'], 'Cold Damage':['coldPct','冰霜伤害'], 'Lightning Damage':['lightningPct','闪电伤害'],
  'Chaos Damage':['chaosPct','混沌伤害'], 'Elemental Damage':['elementalDamagePct','元素伤害'],
  'Elemental Damage with Attack Skills':['elementalAttackPct','攻击技能的元素伤害'],
  'Damage over Time':['dotPct','持续伤害'], 'Damage with Bleeding':['bleedPct','流血伤害'],
  'Damage with Poison':['poisonPct','中毒伤害'], 'Damage with Ignite':['ignitePct','点燃伤害'],
  'Skill Effect Duration':['skillDurationPct','技能效果持续时间'], 'Poison Duration':['poisonDurationPct','中毒持续时间'],
  'Bleeding Duration':['bleedDurationPct','流血持续时间'], 'Burning Damage':['fireDotPct','燃烧伤害'],
  'Effect of Non-Damaging Ailments':['nonDamagingAilmentEffect','非伤害型异常状态效果'],
  'Duration of Ailments on Enemies':['ailmentDurationPct bleedDurationPct igniteDurationPct poisonDurationPct','敌人异常状态持续时间'],
  'Freeze Duration on Enemies':['freezeDurationPct','敌人身上冻结持续时间'],
  'Duration of Elemental Ailments on Enemies':['elementalAilmentDurationPct','敌人身上元素异常状态持续时间'],
  'Duration of Lightning Ailments':['lightningAilmentDurationPct','闪电异常状态持续时间'],
  'Elemental Ailment Duration on you':['elementalAilmentDurationTakenPct','自身元素异常状态持续时间'],
  'Freeze Duration on you':['freezeDurationTakenPct','自身冻结持续时间'],
  'Stun and Block Recovery':['stunRecovery','晕眩和格挡恢复速度'], 'Stun Duration on Enemies':['stunDuration','敌人晕眩时间'],
  'Reservation Efficiency of Skills':['manaReservationEfficiency','技能保留效能'],
  'Mana Reservation Efficiency of Skills':['manaReservationEfficiency','技能魔力保留效能'],
  'Effect of Non-Curse Auras from your Skills':['auraEffectPct','技能的非诅咒光环效果'],
  'effect of Non-Curse Auras from your Skills':['auraEffectPct','技能的非诅咒光环效果'],
  'total Recovery per second from Life Leech':['lifeLeechSpeedPct','每秒生命偷取总回复量'],
  'total Recovery per second from Mana Leech':['manaLeechSpeedPct','每秒魔力偷取总回复量'],
  'Maximum total Life Recovery per second from Leech':['lifeLeechCapPct','每秒生命偷取总回复量上限'],
  'Maximum total Mana Recovery per second from Leech':['manaLeechCapPct','每秒魔力偷取总回复量上限'],
  'Ignite Duration on Enemies':['igniteDurationPct','敌人点燃持续时间'],
  'Effect of your Curses':['curseEffectPct','诅咒效果'], 'Flask Charges gained':['flaskChargeGainPct','药剂充能获取量'],
  'Effect of Flasks on you':['flaskEffectPct','自身药剂效果'],
  'Life Recovery from Flasks':['flaskPct','生命药剂回复量'],
  'Mana Recovery from Flasks':['flaskManaRecoveryPct','魔力药剂回复量'],
  'Flask Effect Duration':['flaskDurationPct','药剂效果持续时间'],
  'Flask Life Recovery rate':['flaskLifeRecoveryRatePct','药剂生命恢复速度'],
};
const direct = {
  'Regenerate # Life per second':['regen','每秒再生生命'], 'Regenerate #% of Life per second':['lifeRegenPct','每秒再生生命',.01],
  'Regenerate # Life per Second':['regen','每秒再生生命'], '#% of Life Regenerated per Second':['lifeRegenPct','每秒再生生命',.01],
  'Regenerate #% of Mana per second':['manaRegenFraction','每秒再生魔力',.01],
  '#% faster start of Energy Shield Recharge':['fasterESRecharge','能量护盾充能启动速度',.01],
  'Gain # Rage on Melee Hit':['rageOnMeleeHit','近战击中获得怒火'],
  'Gain # Life per Enemy Hit with Spells':['spellLifeOnHit','法术击中获得生命'],
  'Reflects # Physical Damage to Melee Attackers':['meleePhysicalReflect','对近战攻击者反射物理伤害'],
  'Bow Attacks fire # additional Arrows':['additionalArrows','弓攻击额外箭矢'],
  'Skills fire # additional Projectiles':['additionalProjectiles','技能额外投射物'],
  'Ignites you inflict deal Damage #% faster':['igniteFaster','造成的点燃伤害结算速度',.01],
  'Poisons you inflict deal Damage #% faster':['poisonFaster','造成的中毒伤害结算速度',.01],
  'Bleeding you inflict deals Damage #% faster':['bleedFaster','造成的流血伤害结算速度',.01],
  'Damaging Ailments deal damage #% faster':['igniteFaster poisonFaster bleedFaster','伤害型异常状态伤害结算速度',.01],
  '#% less Damage taken':['lessDamageTaken','承受伤害额外降低',.01],
  'Regenerate # Mana per second':['bonusManaRegen','每秒再生魔力'],
  'Grants # Life per Enemy Hit':['lifeOnHit','每击中一名敌人获得生命'], 'Gain # Life per Enemy Hit with Attacks':['lifeOnHit','攻击击中获得生命'],
  'Grants # Mana per Enemy Hit':['bonusManaHit','每击中一名敌人获得魔力'],
  'Gain # Mana per Enemy Hit with Attacks':['attackManaOnHit','攻击击中获得魔力'],
  'Gain # Life per Enemy Killed':['lifeOnKill','击败敌人获得生命'], 'Gain # Mana per Enemy Killed':['manaOnKill','击败敌人获得魔力'],
  '# Life gained on Kill':['lifeOnKill','击败敌人获得生命'], 'Regenerate # Mana per Second':['bonusManaRegen','每秒再生魔力'],
  'Recover #% of Life on Kill':['lifeOnKillPct','击败敌人时回复生命',.01],
  'Recover #% of Mana on Kill':['manaOnKillPct','击败敌人时回复魔力',.01],
  'Recover #% of Energy Shield on Kill':['esOnKillPct','击败敌人时回复能量护盾',.01],
  'Gain #% of Maximum Life as Extra Maximum Energy Shield':['lifeAsExtraES','获得等同于最大生命的额外能量护盾',.01],
  'Recover Energy Shield equal to #% of Armour when you Block':['esOnBlockPerArmour','格挡时按护甲值回复能量护盾',.01],
  'Recover # Life when you Block':['lifeOnBlock','格挡时回复生命'],
  '# Life gained when you Block':['lifeOnBlock','格挡时回复生命'], '# Mana gained when you Block':['manaOnBlock','格挡时回复魔力'],
  '# to # Added Physical Damage with Bow Attacks':['bowAttackMin bowAttackMax','弓攻击附加物理伤害'],
  '# to # Lightning Damage':['lightningMin lightningMax','附加闪电伤害'],
  '# to # Added Cold Damage':['attackColdMin attackColdMax','攻击附加冰霜伤害'],
  'Flasks applied to you have #% increased Effect':['flaskEffectPct','自身药剂效果',.01],
  'Flasks applied to you have #% reduced Effect':['flaskEffectPct','自身药剂效果',-.01],
  '#% increased Flask Charges used':['flaskChargeUsePct','药剂充能消耗降低',-.01],
  'You take #% reduced Extra Damage from Critical Strikes':['reducedExtraCritDamageTaken','受到的暴击额外伤害降低',.01],
  'Minions deal #% increased Damage':['minionPct','召唤生物伤害',.01], 'Minions deal #% reduced Damage':['minionPct','召唤生物伤害',-.01],
  'Minions have #% increased maximum Life':['minionLifePct','召唤生物最大生命',.01],
  'Minions have #% reduced maximum Life':['minionLifePct','召唤生物最大生命',-.01],
  'Minions have #% increased Attack Speed':['minionAttackSpeed','召唤生物攻击速度',.01],
  'Minions have #% increased Movement Speed':['minionMovementSpeed','召唤生物移动速度',.01],
  'Minions have #% reduced Movement Speed':['minionMovementSpeed','召唤生物移动速度',-.01],
  'Minions have #% to Chaos Resistance':['minionChaosResistance','召唤生物混沌抗性',.01],
  'Minions have #% chance to inflict Withered on Hit':['minionWitherChance','召唤物击中施加枯萎几率',.01],
  'Minions have #% chance to Poison Enemies on Hit':['minionPoisonChance','召唤物击中中毒几率',.01],
  'Minions Recover #% of Life on Killing a Poisoned Enemy':['minionLifeOnPoisonedKillPct','召唤物击杀中毒敌人回复生命',.01],
  'Minions Regenerate #% of Life per second':['minionRegenPct','召唤生物每秒回复最大生命',.01],
  'Minions have #% increased Critical Strike Chance':['minionCritChancePct','召唤生物暴击率',.01],
  'Minions have #% increased Attack and Cast Speed':['minionAttackSpeed minionCastSpeed','召唤生物攻击和施法速度',.01],
  'Minions have #% to all Elemental Resistances':['minionResistance','召唤生物全元素抗性',.01],
  'Minions have #% to all maximum Elemental Resistances':['minionMaxResistance','召唤生物全元素抗性上限',.01],
  'Minions have #% Chance to Block Attack Damage':['minionBlock','召唤生物攻击格挡率',.01],
  'Minions have #% Chance to Block Spell Damage':['minionSpellBlock','召唤生物法术格挡率',.01],
  '#% reduced Enemy Stun Threshold':['stunThresholdReduction','敌人晕眩门槛降低',.01],
  '#% reduced Flask Charges used':['flaskChargeUsePct','药剂充能消耗降低',.01],
  'Damage Penetrates #% Elemental Resistances':['elementalPenetration','元素抗性穿透',.01],
  'Gain #% of Elemental Damage as Extra Chaos Damage':['extraElementChaos','元素伤害的额外混沌伤害',.01],
  'increased bonuses gained from Equipped Quiver':['quiverBonusPct','已装备箭袋的词缀效果',.01],
};
const damageTypes = {Physical:'物理', Fire:'火焰', Cold:'冰霜', Lightning:'闪电', Chaos:'混沌'};
for (const [type, name] of Object.entries(damageTypes)) {
  const key = type.toLowerCase();
  percentages[`${type} Damage over Time Multiplier`] = [`${key}DotMultiplier`, `${name}持续伤害加成`];
  if (type === 'Physical') continue;
  percentages[`of ${type} Damage Leeched as Life`] = [`${key}LifeLeech`, `${name}伤害生命偷取`];
  direct[`Damage Penetrates #% ${type} Resistance`] = [`${key}Penetration`, `${name}抗性穿透`, .01];
  direct[`Damage Penetrates #% of ${type} Resistance`] = direct[`Damage Penetrates #% ${type} Resistance`];
  direct[`Gain #% of Physical Damage as Extra ${type} Damage`] = [`extraPhys${type}`, `物理伤害的额外${name}伤害`, .01];
}

const fixedEffects = {
  'Gain a Flask Charge when you deal a Critical Strike':['flaskChargeOnCrit','暴击时获得药剂充能'],
  'Increases and Reductions to Cast Speed also Apply to Trap Throwing Speed':
    ['castSpeedAppliesToTrapThrowingSpeed','施法速度增减也作用于陷阱投掷速度'],
  'Gain a Power Charge on Killing a Frozen Enemy':['powerChargeOnKillFrozenEnemy','击杀冰冻敌人获得暴击球'],
  'Gain a Power Charge after Spending a total of 200 Mana':['powerChargeOnManaSpent','累计支付 200 点魔力后获得一颗暴击球'],
  'Bow Attacks fire an additional Arrow':['additionalArrows','弓攻击额外发射 1 支箭矢'],
  'Attacks fire an additional Projectile':['additionalProjectiles','攻击额外发射 1 个投射物',1,'attack'],
  'Attacks fire an additional Projectile when in Off Hand':['additionalProjectiles','在副手时 · 攻击额外发射 1 个投射物',1,'offAttack'],
  'Unwavering Stance':['unwaveringStance','坚定之心'], 'Pain Attunement':['painAttunement','苦痛灵曲'],
  "Zealot's Oath":['zealotsOath','狂热誓言'], 'Mind Over Matter':['mindOverMatter','心灵升华'],
  'Vaal Pact':['vaalPact','瓦尔冥约'], 'Iron Grip':['ironGrip','钢铁之握'], 'Iron Will':['ironWill','钢铁意志'],
  'Battlemage':['battlemage','战斗法师'], 'Never deal Critical Strikes':['noCrit','无法造成暴击'],
  'You have no Life Regeneration':['noLifeRegen','无法再生生命'], 'Cannot be Stunned':['stunAvoidance','免疫晕眩'],
  'Ignore Stuns while Casting':['castingStunAvoidance','施法时忽略晕眩'],
  'Cannot be Ignited':['igniteAvoidance','免疫点燃'], 'Cannot be Frozen':['freezeAvoidance','免疫冻结'],
  'Cannot be Shocked':['shockAvoidance','免疫感电'], 'Cannot be Chilled':['chillAvoidance','免疫冰缓'],
  'Bleeding cannot be inflicted on you':['bleedImmune','无法被施加流血'],
  'Take no Extra Damage from Critical Strikes':['reducedExtraCritDamageTaken','免疫暴击额外伤害'],
  'Take no Extra Damage from Critical Strikes if you have a Magic Ring in left slot':
    ['reducedExtraCritDamageTaken','左戒指为魔法物品时 · 免疫暴击额外伤害',1,'magicLeftRing'],
  "Hits can't be Evaded":['hitsCantBeEvaded','击中无法被闪避'],
  'Culling Strike':['cullingStrike','终结（生命不高于 10%）',.1],
  'Your Spells have Culling Strike':['cullingStrike','法术具有终结（生命不高于 10%）',.1,'spell'],
  'Bow Attacks have Culling Strike':['cullingStrike','弓攻击具有终结（生命不高于 10%）',.1,'bowAttack'],
};

const conditions = {
  'while Dual Wielding':['dual','双持时'], 'while holding a Shield':['shield','持盾时'],
  'when in Main Hand':['main','在主手时'], 'in Main Hand':['main','在主手时'],
  'when in Off Hand':['off','在副手时'], 'while in Off Hand':['off','在副手时'], 'in Off Hand':['off','在副手时'],
  'with a Normal Item Equipped':['hasNormal','装备普通物品时'],
  'while your Off Hand is empty':['emptyOffhand','副手为空时'],
  "if you've Warcried Recently":['recentWarcry','近期使用过战吼时'],
  'if no Equipped Items are Corrupted':['noneCorrupted','已装备物品均未腐化时'],
  'if all Equipped Items are Corrupted':['allCorrupted','已装备物品均已腐化时'],
  'for each Map Item Modifier affecting the Area':['mapMods','地图每条区域词缀'],
  'per Empty Socket':['emptySockets','本装备每个空插槽'],
  'per Socketed Gem':['socketedGems','本装备每颗已插入宝石'],
  'per Level':['level','每级'], 'for each Unique Item Equipped':['uniqueCount','每件已装备传奇'],
  'for each Corrupted Item Equipped':['corruptedCount','每件已装备腐化物品'],
  'for each Uncorrupted Item Equipped':['uncorruptedCount','每件已装备未腐化物品'],
};
for (const [type, name] of Object.entries({Frenzy:'狂怒球', Power:'暴击球', Endurance:'耐力球'})) {
  conditions[`per ${type} Charge`] = ['perCharge', `每颗${name}`, type.toLowerCase()];
  conditions[`per ${type} charge`] = conditions[`per ${type} Charge`];
  conditions[`while you have no ${type} Charges`] = ['noCharges', `没有${name}时`, type.toLowerCase()];
  conditions[`while you have a ${type} Charge`] = ['hasCharge', `有${name}时`, type.toLowerCase()];
  conditions[`while at maximum ${type} Charges`] = ['maxCharges', `${name}达到上限时`, type.toLowerCase()];
  conditions[`while at Maximum ${type} Charges`] = conditions[`while at maximum ${type} Charges`];
}

// Conditions which depend on combat, the equipped item or other slots are
// character modifiers. A conditional attack speed roll on a sword, for
// instance, must not change its local attack rate.
const conditional = new Map();
function register(suffix, label, fields) {
  conditional.set(suffix.toLowerCase(), {label, fields});
}
for (const [event, key, name] of [
  ['Killed','kill','击败敌人'], ['Hit','hitEnemy','击中敌人'], ['Hit an Enemy','hitEnemy','击中敌人'],
  ['been Hit','hitTaken','受到击中'], ['Blocked','block','格挡'], ['Blocked Spell Damage','blockSpell','格挡法术伤害'],
  ['Blocked Attack Damage','blockAttack','格挡攻击伤害'], ['dealt a Critical Strike','crit','暴击'],
  ['dealt a Non-Critical Strike','nonCrit','造成非暴击击中'], ['Shocked an Enemy','shockEnemy','使敌人感电'],
  ['Ignited an Enemy','igniteEnemy','点燃敌人'], ['Frozen an Enemy','freezeEnemy','冻结敌人'],
]) {
  for (const [prefix, negateRecent] of [["if you've",false],['if you have',false],["if you haven't",true],['if you have not',true]]) {
    register(`${prefix} ${event} Recently`, `近期${negateRecent ? '未' : '曾'}${name}时`, {recent:key, seconds:4, negateRecent});
  }
}
register("if you've dealt a Critical Strike in the past # seconds", '过去 8 秒内暴击时', {recent:'crit', seconds:8, timeInText:true});
for (const [type, life, label] of [['Low','low','低血'],['Full','full','满血']]) {
  for (const when of ['while','when']) register(`${when} on ${type} Life`, `${label}时`, {life});
}
for (const [type, name] of [['Elder','裂界者'],['Shaper','塑界者']]) {
  const influence = type.toLowerCase();
  register(`if your opposite Ring is ${type === 'Elder' ? 'an' : 'a'} ${type} Item`, `另一枚戒指为${name}物品时`, {condition:'oppositeRing', influence});
  register(`per ${type} Item Equipped`, `每件已装备的${name}物品`, {condition:'influenceCount', influence});
}
for (const [type, color] of Object.entries({Red:'红',Green:'绿',Blue:'蓝',White:'白'})) {
  register(`per ${type} Socket`, `本装备每个${color}色插槽`, {condition:'socketColor', color});
  register(`for each Empty ${type} Socket on any Equipped Item`, `所有装备每个空${color}色插槽`, {condition:'emptyColor', color});
}
register('while wielding a Sword', '持剑时', {condition:'weaponType', weaponType:'sword'});
register('against Ignited Enemies', '敌人被点燃时', {condition:'enemyIgnited', attackOnly:true});

function effectFor(pattern, base, numbers) {
  if (pattern === '#% of Damage Leeched as Life on Critical Strike') {
    return {keys:['lifeLeechOnCrit'],label:'暴击时伤害生命偷取',local:false,scale:.01};
  }
  const minionFamilies = {
    skeleton:['summon-skeletons'],
    zombie:['raise-zombie'],
    spectre:['raise-spectre'],
    spirit:['summon-raging-spirit'],
    golem:['summon-chaos-golem','summon-ice-golem','summon-flame-golem','summon-lightning-golem','summon-stone-golem','summon-carrion-golem'],
  };
  const familyEffects = {
    '#% increased Skeleton Duration':['minionDurationPct','骷髅持续时间',.01,'skeleton'],
    'Summon Raging Spirit has #% increased Duration':['minionDurationPct','愤怒狂灵持续时间',.01,'spirit'],
    'Summoned Raging Spirits deal #% increased Damage':['minionPct','愤怒狂灵伤害',.01,'spirit'],
    'Summoned Raging Spirits have #% increased maximum Life':['minionLifePct','愤怒狂灵最大生命',.01,'spirit'],
    'Raised Spectres have #% increased maximum Life':['minionLifePct','幽魂最大生命',.01,'spectre'],
    'Raised Zombies have #% increased maximum Life':['minionLifePct','僵尸最大生命',.01,'zombie'],
    'Golems Deal #% less Damage':['minionPct','魔像伤害',-.01,'golem'],
    'Golems have #% less Life':['minionLifePct','魔像最大生命',-.01,'golem'],
    'Golems have #% increased Movement Speed':['minionMovementSpeed','魔像移动速度',.01,'golem'],
  }[pattern];
  if (familyEffects) {
    const [key,label,scale,family] = familyEffects;
    return {keys:[key],label,local:false,scale,condition:'minionFamily',minionFamilies:minionFamilies[family]};
  }
  if (pattern === '#% chance to Avoid being Chilled during Onslaught')
    return {keys:['onslaughtChillAvoidance'],label:'猛攻期间免疫冰缓',local:false,scale:.01};
  if (pattern === '#% increased Evasion Rating during Onslaught')
    return {keys:['onslaughtEvasionPct'],label:'猛攻期间闪避值',local:false,scale:.01};
  const onslaughtProc = pattern.match(/^(?:(#)% chance to )?(?:You )?(?:gain )?Onslaught for # seconds?(?: per Endurance Charge)? (?:on|when) (Kill|Killing Taunted Enemies|Critical Strike|Culling Strike|Cull|Hit|being Hit|Warcry|you Warcry|using a Warcry)$/i);
  if (onslaughtProc) {
    const event = {Kill:'kill','Killing Taunted Enemies':'kill','Critical Strike':'crit','Culling Strike':'cull',Cull:'cull',Hit:'hitTaken','being Hit':'hitTaken',Warcry:'warcry','you Warcry':'warcry','using a Warcry':'warcry'}[onslaughtProc[2]];
    const label = {kill:'击杀',crit:'暴击',cull:'终结',hitEnemy:'击中',hitTaken:'受到击中',warcry:'战吼'}[event];
    const chance=onslaughtProc[1]?numbers[0].value/100:1;
    const duration=numbers[onslaughtProc[1]?1:0].value;
    return {keys:['onslaughtProc'],label:label+'时获得猛攻 '+duration+' 秒',local:false,scale:1,
      onslaughtEvent:event,onslaughtChance:chance,onslaughtDuration:duration,
      onslaughtPerEndurance:/per Endurance Charge/.test(pattern),numbers:[{value:1}],flag:true};
  }
  const leechProc=pattern.match(/^(#)% chance to gain Onslaught for # Seconds when Leech is removed by Filling Unreserved Life$/i);
  if(leechProc)return {keys:['onslaughtProc'],label:'生命吸取填满未保留生命时有几率获得猛攻',local:false,scale:1,
    onslaughtEvent:'leechFilled',onslaughtChance:numbers[0].value/100,onslaughtDuration:numbers[1].value,numbers:[{value:1}],flag:true};
  const gainPermanentOnslaught = pattern.match(/^You have Onslaught while (on Low Life|on Low Mana|at maximum Endurance Charges|Fortified|not on Low Mana)$/);
  if (gainPermanentOnslaught) {
    const condition = {'on Low Life':'lowLife','on Low Mana':'lowMana','at maximum Endurance Charges':'maxEndurance',Fortified:'fortify','not on Low Mana':'notLowMana'}[gainPermanentOnslaught[1]];
    return {keys:['onslaughtConditional'],label:'猛攻条件',local:false,scale:1,numbers:[{value:1}],flag:true,onslaughtCondition:condition};
  }
  const charge = pattern.match(/^(While on Low Life, )?(Life|Mana) Flasks gain # Charges? every # seconds$/);
  if (charge && numbers.at(-1)?.value === 3) {
    const life = charge[2] === 'Life';
    return {keys:[life ? 'lifeFlaskChargesPer3s' : 'manaFlaskChargesPer3s'], scale:1, local:false, timeInText:true,
      label:`${charge[1] ? '低血时 · ' : ''}${life ? '生命' : '魔力'}药剂每 3 秒获得充能`, ...(charge[1] && {life:'low'})};
  }
  if (pattern === "If you've Warcried Recently, you and nearby allies have #% increased Attack, Cast and Movement Speed") {
    return {keys:['attackSpeed','castSpeed','movementSpeed'], condition:'recentWarcry', local:false, scale:.01,
      label:'近期使用过战吼时 · 自身攻击、施法和移动速度'};
  }
  if (pattern === 'If you have Blocked Recently, you and nearby Allies Regenerate #% of Life per second') {
    pattern = 'Regenerate #% of Life per second if you have Blocked Recently';
  }
  const ring = pattern.match(/^(Left|Right) ring slot: (.+)$/);
  if (ring) {
    const effect = numericEffect(ring[2], {}, numbers);
    if (effect) return {...effect, condition:ring[1] === 'Left' ? 'leftRing' : 'rightRing', label:`${ring[1] === 'Left' ? '左' : '右'}戒指栏 · ${effect.label}`};
    return;
  }
  const lower = pattern.toLowerCase();
  for (const [suffix, {label,fields}] of conditional) {
    if (!lower.endsWith(` ${suffix}`)) continue;
    if (fields.timeInText && numbers.at(-1)?.value !== fields.seconds) return;
    const prefix = pattern.slice(0, -suffix.length - 1);
    const effect = numericEffect(prefix, {}, numbers);
    if (!effect) return;
    return {...effect, ...fields, label:`${label} · ${effect.label}`};
  }
  const scaling = pattern.match(/^(.+) per # Player Levels$/);
  if (scaling && numbers.at(-1)?.value > 0) {
    const perLevels = numbers.at(-1).value;
    const effect = numericEffect(scaling[1].replace(' to Attacks with this Weapon',''), base, numbers);
    if (effect) return {...effect, condition:'level', perLevels, label:`每 ${perLevels} 级 · ${effect.label}`};
    return;
  }
  for (const [suffix, [condition,label,charge]] of Object.entries(conditions)) {
    if (!pattern.endsWith(` ${suffix}`)) continue;
    if (base.twoHanded && (condition === 'main' || condition === 'off')) return;
    const localHand = condition === 'main' || condition === 'off' || condition === 'level';
    const effect = numericEffect(pattern.slice(0, -suffix.length - 1), localHand ? base : {}, numbers);
    if (!effect) return;
    return {...effect, condition, charge, label:`${label} · ${effect.label}`};
  }
  return numericEffect(pattern, base, numbers);
}

function numericEffect(pattern, base, numbers = []) {
  const gemKey = gemLevelStat(pattern);
  if (gemKey) return {keys:[gemKey], label:gemLevelLabel(gemKey), local:false, scale:1};
  if (pattern === '#% chance to double Stun Duration') {
    return {keys:['doubleStunDurationChance'], label:'双倍晕眩时间几率', local:false, scale:.01};
  }
  if (pattern === '#% chance to gain an Endurance Charge when you Block') {
    return {keys:['enduranceChargeOnBlock'], label:'格挡时获得耐力球几率', local:false, scale:.01};
  }
  if (pattern === '#% chance to gain a Power, Frenzy or Endurance Charge on Kill') {
    return {keys:['randomChargeOnKillChance'], label:'击杀时随机获得一种球的几率', local:false, scale:.01};
  }
  const chillAttackers = pattern.match(/^(?:(#)% chance to )?Chill Attackers for # seconds on Block$/);
  if (chillAttackers && numbers.at(-1)?.value === 4) {
    if (chillAttackers[1]) {
      return {keys:['chillAttackersOnBlockChance'], label:'格挡时冰缓攻击者几率', local:false, scale:.01, timeInText:true};
    }
    return {keys:['chillAttackersOnBlockChance'], label:'格挡时冰缓攻击者', local:false, scale:1,
      numbers:[{value:1}], flag:true};
  }
  if (pattern === '#% increased Area of Effect of Aura Skills') {
    return {keys:['auraAreaPct'], label:'光环技能范围', local:false, scale:.01};
  }
  if (pattern === '#% increased Attack Damage against Bleeding Enemies') {
    return {keys:['attackPct'], label:'对流血敌人的攻击伤害', local:false, scale:.01,
      attackOnly:true, condition:'enemyBleeding'};
  }
  if (pattern === '#% reduced Enemy Stun Threshold with this Weapon') {
    return {keys:['stunThresholdReduction'], label:'本武器击中降低敌人晕眩门槛', local:false,
      scale:-.01, attackOnly:true};
  }
  const onslaughtProc = pattern.match(/^(?:You )?(?:gain )?Onslaught for (\d+) seconds?(?: per (Endurance) Charge)? (?:on|when) (Kill|Killing Taunted Enemies|Critical Strike|Culling Strike|Cull|Hit|being Hit|Warcry|using a Warcry)$/i);
  if (onslaughtProc) {
    const event = {Kill:'kill', 'Killing Taunted Enemies':'kill', 'Critical Strike':'crit', 'Culling Strike':'cull', Cull:'cull', Hit:'hitTaken', 'being Hit':'hitTaken', Warcry:'warcry', 'using a Warcry':'warcry'}[onslaughtProc[3]];
    const label = {kill:'击杀',crit:'暴击',cull:'终结',hitEnemy:'击中',warcry:'战吼'}[event];
    return {keys:['onslaughtProc'], label:label + '时获得猛攻 ' + onslaughtProc[1] + ' 秒', local:false,
      scale:1, onslaughtEvent:event, onslaughtDuration:Number(onslaughtProc[1]), onslaughtPerEndurance:onslaughtProc[2]?1:0, numbers:[{value:1}], flag:true};
  }
  if (pattern === 'You have Onslaught') return {keys:['onslaughtPermanent'], label:'永久猛攻',local:false,scale:1,numbers:[{value:1}],flag:true};
  const onslaughtCondition = pattern.match(/^You have Onslaught while (on Low Life|on Low Mana|at maximum Endurance Charges|you have Fortify)$/);
  if (onslaughtCondition) {
    const condition = {'on Low Life':'lowLife','on Low Mana':'lowMana','at maximum Endurance Charges':'maxEndurance','you have Fortify':'fortify'}[onslaughtCondition[1]];
    return {keys:['onslaughtConditional'],label:'猛攻条件',local:false,scale:1,numbers:[{value:1}],flag:true,onslaughtCondition:condition};
  }
  if (/^#% increased Effect of Onslaught on you$/.test(pattern))
    return {keys:['onslaughtEffectPct'],label:'猛攻效果',local:false,scale:.01};
  if (pattern === 'Onslaught') {
    return {keys:['onslaughtPermanent'], label:'永久猛攻',local:false,scale:1,numbers:[{value:1}],flag:true};
  }
  const charge = pattern.match(/^(?:You )?(?:(#)% chance to )?gain an? (Frenzy|Power|Endurance) Charge on (Kill|Critical Strike)$/i);
  if (charge) {
    const [, chance, type, event] = charge;
    const chargeType = type.toLowerCase();
    const crit = event === 'Critical Strike';
    const chanceEffect = Boolean(chance);
    const eventLabel = crit ? '暴击' : '击杀';
    const typeLabel = {frenzy:'狂怒球', power:'暴击球', endurance:'耐力球'}[chargeType];
    return {keys:[`${chargeType}ChargeOn${crit ? 'Crit' : 'Kill'}`],
      label:`${eventLabel}获得${typeLabel}${chanceEffect ? '几率' : ''}`, local:false,
      scale:chanceEffect ? .01 : 1, ...(!chanceEffect && {numbers:[{value:1}]}),
      ...(!chanceEffect && {flag:true})};
  }
  const conditionalCharge = {
    '#% chance to gain a Power Charge when you Stun': {
      key:'powerChargeOnStun',label:`眩晕敌人时有 ${numbers[0]?.value ?? 0}% 几率获得暴击球`,
      scale:.01,numbers:[{value:numbers[0]?.value ?? 0}],
    },
    'Gain a Frenzy Charge if an Attack Ignites an Enemy': {
      key:'frenzyChargeOnAttackIgnite',label:'攻击造成点燃时获得狂怒球',scale:1,numbers:[{value:1}],
    },
    'Gain an Endurance Charge if an Attack Freezes an Enemy': {
      key:'enduranceChargeOnAttackFreeze',label:'攻击造成冻结时获得耐力球',scale:1,numbers:[{value:1}],
    },
  }[pattern];
  if (conditionalCharge) {
    const {key,...effect} = conditionalCharge;
    return {...effect,keys:[key],local:false,flag:true};
  }
  const weapon = base.slot === 'weapon';
  const defence = ['helmet','body','boots','gloves'].includes(base.slot) || base.type === 'Shield';
  const scopes = {weapon, defence, shield:base.type === 'Shield'};
  const socketDamage = pattern.match(/^You and Nearby Allies have # to # added (Fire|Cold|Lightning|Chaos) Damage$/);
  if (socketDamage) {
    const element = socketDamage[1].toLowerCase();
    return {keys:[`${element}Min`,`${element}Max`], label:`自身攻击与法术附加${damageTypes[socketDamage[1]]}伤害`,
      scale:1, local:false};
  }
  const restricted = {
    '#% to Critical Strike Multiplier for Spells':['critMulti','法术暴击伤害加成','spellOnly'],
    'Ignites you inflict with Attacks deal Damage #% faster':['igniteFaster','攻击造成的点燃伤害结算速度','attackOnly'],
    '#% increased Cold Damage with Attack Skills':['coldPct','攻击技能冰霜伤害','attackOnly'],
    '#% increased Area of Effect for Attacks':['areaOfEffectPct','攻击效果区域','attackOnly'],
    'Attacks have #% increased Area of Effect':['areaOfEffectPct','攻击效果区域','attackOnly'],
    'Attacks fire # additional Projectile':['additionalProjectiles','攻击额外投射物','attackOnly',1],
    '#% chance to Poison on Hit with Attacks':['poisonChance','攻击击中中毒几率','attackOnly'],
    '#% increased Melee Physical Damage':['physicalAttackPct','近战物理伤害','meleeOnly'],
    '#% increased Claw Physical Damage':['physicalAttackPct','爪物理攻击伤害','claw'],
    '#% increased Damage with Claws':['attackPct','爪攻击伤害','claw'],
  }[pattern];
  if (restricted) {
    const [key,label,scope,scale = .01] = restricted;
    const filter = scope === 'claw' ? {condition:'weaponAttack',weaponType:scope} : {[scope]:true};
    return {keys:[key], label, local:false, scale, ...filter};
  }
  const weaponAdded = pattern.match(/^# to # Added (Cold|Fire|Lightning|Chaos) Damage with (Bow|Wand) Attacks$/);
  if (weaponAdded) {
    const [,type,weapon] = weaponAdded;
    return {keys:[`attack${type}Min`,`attack${type}Max`], label:`${weapon === 'Bow' ? '弓' : '法杖'}攻击附加${damageTypes[type]}伤害`,
      condition:'weaponAttack', weaponType:weapon.toLowerCase(), local:false, scale:1};
  }
  const physicalAttackLeech = pattern.match(/^#% of Physical Attack Damage Leeched as (Life|Mana)$/);
  if (physicalAttackLeech) {
    const life = physicalAttackLeech[1] === 'Life';
    return {keys:[life ? 'physicalLifeLeech' : 'physicalManaLeech'], local:false, scale:.01, attackOnly:true,
      label:`物理攻击伤害${life ? '生命' : '魔力'}偷取`};
  }
  const attackOnly = pattern.match(/^(?:Gain #% of Physical Attack Damage as Extra (Fire|Cold|Lightning|Chaos) Damage|#% of Attack Damage Leeched as (Life|Mana))$/);
  if (attackOnly) {
    const [, type, pool] = attackOnly;
    const key = type ? `extraPhys${type}` : pool === 'Life' ? 'lifeLeech' : 'manaLeech';
    const label = type ? `物理攻击伤害的额外${damageTypes[type]}伤害` : `攻击伤害${pool === 'Life' ? '生命' : '魔力'}偷取`;
    return {keys:[key], label, local:false, scale:.01, attackOnly:true};
  }
  if (pattern === 'Attacks have #% chance to cause Bleeding') {
    return {keys:['bleedChance'], label:'攻击造成流血几率', local:false, scale:.01, attackOnly:true};
  }
  if (pattern === '#% chance to Impale Enemies on Hit with Attacks') {
    return {keys:['impaleChance'], label:'攻击击中穿刺几率', local:false, scale:.01, attackOnly:true};
  }
  const added = pattern.match(/^Adds # to # (Physical|Fire|Cold|Lightning|Chaos) Damage(?: to (Attacks|Spells|Spells and Attacks|Attacks and Spells))?$/);
  if (added) {
    const [,type,scope] = added;
    const local = weapon && !scope;
    const attack = local || scope === 'Attacks' || (!scope && base.type === 'Quiver');
    const spell = scope === 'Spells';
    if (!attack && !spell && type === 'Physical') {
      return {keys:['attackMin','attackMax','spellMin','spellMax'], label:'攻击与法术附加物理伤害', local:false, scale:1, paired:true};
    }
    const prefix = attack ? 'attack' : spell ? 'spell' : '';
    const school = type === 'Physical' ? '' : prefix ? type : type.toLowerCase();
    const label = `${attack ? '攻击' : spell ? '法术' : '攻击与法术'}附加${damageTypes[type]}伤害`;
    return {keys:[`${prefix}${school}Min`, `${prefix}${school}Max`], label, local, scale:1};
  }
  const inc = pattern.match(/^#% (increased|reduced) (.+)$/);
  const simple = pattern.match(/^#(%?) (?:to )?(.+)$/);
  if (pattern === '#% Chance to Block Attack Damage while wielding a Staff' && base.weaponType === 'staff') {
    return {keys:['block'], label:'持长杖时的攻击格挡率', local:false, scale:.01};
  }
  let entry = direct[pattern];
  let scale = entry?.[2] ?? 1;
  if (!entry && inc) {
    entry = increases[inc[2]];
    scale = inc[1] === 'reduced' ? -.01 : .01;
  } else if (!entry && simple) {
    entry = (simple[1] ? percentages : flat)[simple[2]];
    scale = simple[1] ? .01 : 1;
  }
  if (!entry || entry[0] === 'blockPct' && !scopes.shield) return;
  const [keys,label,scope] = entry;
  const local = !!scopes[scope];
  const localKeys = {attackSpeed:'localAttackSpeed', critChancePct:'localCritChancePct'};
  return {keys:keys.split(' ').map(key => local && localKeys[key] || key), label, local, scale};
}

const scalingStats = {
  Strength:['strength','力量'], Dexterity:['dexterity','敏捷'], Intelligence:['intelligence','智慧'],
  'total Attributes':['totalAttributes','属性总和'], 'Player Maximum Life':['fullLife','最大生命'],
  Armour:['armor','护甲'], 'Evasion Rating':['evasionRating','闪避值'], 'Accuracy Rating':['accuracy','命中值'],
  'of the lowest of Armour and Evasion Rating':['lowestDefence','护甲和闪避值中较低的一项'],
  'of your lowest Attribute':['lowestAttribute','最低属性'],
  'Maximum Energy Shield':['energyShield','最大能量护盾'], 'Player Maximum Energy Shield':['energyShield','最大能量护盾'],
  'Maximum Mana':['maxMana','最大魔力'],
  'of Maximum Life or Maximum Mana, whichever is lower':['lowestLifeMana','最大生命和最大魔力中较低的一项'],
};

function scalingEffect(pattern, numbers) {
  if (pattern === "Attacks with this Weapon have Added Maximum Lightning Damage equal to #% of Player's Maximum Energy Shield") {
    return {attribute:'energyShield', proportional:true, withWeapon:true, attackOnly:true, keys:['attackLightningMax'],
      scale:.01, local:false, label:'本武器攻击按最大能量护盾附加最大闪电伤害'};
  }
  if (pattern === 'Adds # to # Fire Damage to Attacks for every #% your Light Radius is above base value') {
    return {attribute:'positiveLightRadius', keys:['attackFireMin','attackFireMax'], scale:1, local:false,
      label:`照亮范围每高于基础值 ${numbers.at(-1).value}% · 攻击附加火焰伤害`};
  }
  if (pattern === "Attacks with this Weapon have Added Fire Damage equal to #% of Player's Maximum Life") {
    return {attribute:'fullLife', proportional:true, withWeapon:true, attackOnly:true, keys:['attackFireMin','attackFireMax'],
      scale:.01, local:false, label:'本武器攻击按最大生命附加火焰伤害'};
  }
  if (pattern === 'Gain Added Chaos Damage equal to #% of Ward') {
    return {attribute:'ward', proportional:true, keys:['chaosMin','chaosMax'], scale:.01, local:false, label:'按结界值附加混沌伤害'};
  }
  if (pattern === '#% of Spell Damage Leeched as Life if Equipped Shield has at least #% Chance to Block') {
    return {attribute:'block', shield:true, threshold:true, spellOnly:true, keys:['lifeLeech'], scale:.01, local:false,
      label:`盾牌自身格挡率达到 ${numbers.at(-1).value}% 时 · 法术伤害生命偷取`};
  }
  const shield = pattern.match(/^(.+) per # (Armour|Evasion Rating|Maximum Energy Shield) on Equipped Shield$/);
  if (shield) {
    const [attribute, name] = scalingStats[shield[2]] ?? ['energyShield','最大能量护盾'];
    const effect = numericEffect(shield[1], {}, numbers);
    if (effect) return {...effect, attribute, shield:true, label:`盾牌每 ${numbers.at(-1).value} 点${name} · ${effect.label}`};
    return;
  }
  const block = pattern.match(/^(.+) per #% Chance to Block Attack Damage$/);
  if (block) {
    const effect = numericEffect(block[1], {}, numbers);
    if (effect) return {...effect, attribute:'block', label:`每 ${numbers.at(-1).value}% 攻击格挡率 · ${effect.label}`};
    return;
  }
  const rage = {
    'Every Rage also grants #% of Physical Damage as Extra Fire Damage':['extraPhysFire','物理伤害的额外火焰伤害'],
    'Each Rage also grants #% to Fire Damage Over Time Multiplier':['fireDotMultiplier','火焰持续伤害加成'],
    'Each Rage also grants #% to Damage over Time Multiplier for Bleeding while wielding an Axe':['bleedDotMultiplier','流血持续伤害加成','axe'],
  }[pattern];
  if (rage) {
    const [key, name, weaponType] = rage;
    return {attribute:'rage', perUnit:true, keys:[key], label:`${weaponType ? '持斧时 · ' : ''}每点怒火 · ${name}`,
      scale:.01, local:false, ...(weaponType && {condition:'weaponType', weaponType})};
  }
  if (pattern === '#% less Damage taken per # Rage, up to a maximum of #%') {
    return {attribute:'rage', capped:true, keys:['lessDamageTaken'], scale:.01, local:false,
      label:`每 ${numbers[1].value} 点怒火 · 承受伤害额外降低（上限 ${numbers[2].value}%）`};
  }
  if (pattern === '#% to Critical Strike Multiplier if Dexterity is higher than Intelligence') {
    return {attribute:'higherDexterity', perUnit:true, keys:['critMulti'], scale:.01, local:false, label:'敏捷高于智慧时 · 暴击伤害加成'};
  }
  const match = pattern.match(/^(.+) (per|if you have at least|while you have at least) # (.+?)(, up to #%| when in Main Hand| when in Off Hand)?$/);
  if (!match || !Object.hasOwn(scalingStats, match[3])) return;
  const [, raw, when, stat, suffix] = match;
  const [attribute, name] = scalingStats[stat];
  const capped = suffix === ', up to #%';
  const threshold = when !== 'per';
  const divisor = numbers.at(capped ? -2 : -1)?.value;
  if (!(divisor > 0)) return;
  const withWeapon = raw.endsWith(' with this Weapon');
  const prefix = raw.replace(/ with this Weapon$/, '');
  // These modifiers depend on the final character value, even on an item
  // whose own armour/attack speed would normally make that stat local.
  const extra = {
    '# to Maximum Life':['maxHp','最大生命'], '# Life':['maxHp','最大生命'], '# Mana':['bonusMana','最大魔力'],
    '# to # Added Attack Chaos Damage':['attackChaosMin attackChaosMax','攻击附加混沌伤害'],
    '# to # added Fire Damage':['fireMin fireMax','攻击与法术附加火焰伤害'],
    '#% increased Physical Weapon Damage':['physicalAttackPct','武器物理伤害',.01,'攻击'],
    '#% increased Projectile Attack Damage':['attackPct','投射物攻击伤害',.01,'投射物'],
    '#% increased Melee Physical Damage':['physicalAttackPct','近战物理伤害',.01,'近战'],
    '#% increased Attack Critical Strike Chance':['critChancePct','攻击暴击率',.01,'攻击'],
    '#% increased Bleeding Duration':['bleedDurationPct','流血持续时间',.01],
    '#% increased Physical Damage Over Time':['physicalDotPct bleedPct','物理持续伤害',.01],
  }[prefix];
  const effect = extra ? {keys:extra[0].split(' '), label:extra[1], local:false, scale:extra[2] ?? 1, skillTag:extra[3]} : numericEffect(prefix, {}, numbers);
  if (!effect) return;
  // Spell critical chance was combined before final life was computed.
  if (attribute === 'fullLife' && effect.keys[0] === 'spellCritChancePct') {
    effect.keys = ['critChancePct'];
    effect.spellOnly = true;
  }
  const hand = suffix && !capped ? conditions[suffix.trim()] : null;
  const scaleLabel = threshold ? `${name}达到 ${divisor} 时` : `每 ${divisor} 点${name}`;
  const label = `${hand ? hand[1] + ' · ' : ''}${scaleLabel} · ${effect.label}${capped ? `（上限 ${numbers.at(-1).value}%）` : ''}`;
  return {...effect, attribute, label, condition:hand?.[0], ...(capped && {capped}), ...(threshold && {threshold}), ...(withWeapon && {withWeapon})};
}

// Fixed numbers stay in source text. The save only needs the random numbers in parentheses.
function parseLine(text, implicit, base) {
  const ranges = [], numbers = [];
  const immunity = text.match(/^Cannot be (Frozen|Ignited|Shocked) if (Dexterity|Strength|Intelligence) is higher than (Intelligence|Dexterity|Strength)$/);
  if (immunity) {
    const [, ailment, higher, lower] = immunity;
    const [key, label] = fixedEffects[`Cannot be ${ailment}`];
    const [attribute, first] = scalingStats[higher];
    const [compareTo, second] = scalingStats[lower];
    return {text, implicit, ranges, mapped:true, keys:[key], label:`${first}高于${second}时 · ${label}`,
      attribute, compareTo, perUnit:true, scale:1, local:false, numbers:[{value:1}], flag:true};
  }
  if (text === 'You cannot be Shocked while at maximum Endurance Charges') {
    return {text, implicit, ranges, mapped:true, keys:['shockAvoidance'], label:'耐力球达到上限时 · 免疫感电',
      condition:'maxCharges', charge:'endurance', scale:1, local:false, numbers:[{value:1}], flag:true};
  }
  if (text === 'Onslaught') {
    return {text,implicit,ranges,mapped:true,keys:['onslaughtPermanent'],label:'永久猛攻',local:false,scale:1,numbers:[{value:1}],flag:true};
  }
  if (text === 'Always Freeze, Shock and Ignite') {
    return {text, implicit, ranges, mapped:true, keys:['freezeChance','shockChance','igniteChance'],
      label:'必定冻结、感电和点燃', local:false, scale:1, numbers:[{value:1}], flag:true};
  }
  const globalRequirement = text.match(/^Items and Gems have (\d+)% (reduced|increased) Attribute Requirements$/);
  if (globalRequirement) {
    const [, amount, direction] = globalRequirement;
    return {text, implicit, ranges, mapped:true, keys:['globalAttributeRequirementsPct'],
      label:'物品和宝石属性需求', local:false, scale:.01,
      numbers:[{value:Number(amount) * (direction === 'reduced' ? -1 : 1)}]};
  }
  if (text === 'Has no Attribute Requirements') {
    return {text, implicit, ranges, mapped:true, keys:['ignoreAttributeRequirements'],
      label:'无属性需求', local:true, scale:1, numbers:[{value:1}], flag:true};
  }
  const lightEffects = {
    'Increases and Reductions to Light Radius also apply to Accuracy':['accuracyPct','照亮范围的增减也作用于命中值',1],
    'Increases and Reductions to Light Radius also apply to Damage':['damagePct','照亮范围的增减也作用于伤害',1],
    'Increases and Reductions to Light Radius also apply to Area of Effect at 50% of their value':
      ['areaOfEffectPct','照亮范围的增减以 50% 的效果作用于效果区域',.5],
  }[text];
  if (lightEffects) {
    const [key, label, value] = lightEffects;
    return {text, implicit, ranges, mapped:true, keys:[key], label, attribute:'lightRadius', perUnit:true,
      scale:.01, local:false, numbers:[{value}], flag:true};
  }
  const block = text.match(/^(Cannot Block|You are at Maximum Chance to Block) (Attack|Spell) Damage( if you have not Blocked Recently)?$/);
  if (block) {
    const key = block[2] === 'Spell' ? 'spellBlock' : 'block';
    const type = block[2] === 'Spell' ? '法术' : '攻击';
    const target = block[1] === 'Cannot Block' ? 'none' : 'maximum';
    const rule = block[3] && conditional.get(block[3].trim().toLowerCase());
    const label = `${rule ? rule.label + ' · ' : ''}${target === 'none' ? `无法格挡${type}伤害` : `${type}格挡率达到上限`}`;
    return {text, implicit, ranges, mapped:true, keys:[key], blockOverride:target, label, local:false,
      scale:1, numbers:[{value:1}], flag:true, ...rule?.fields};
  }
  const recentFlag = text.match(/^You have (Crimson Dance|Zealot's Oath|Vaal Pact|Perfect Agony) (if .+)$/);
  if (recentFlag) {
    const flags = {'Crimson Dance':['crimsonDance','绯红舞蹈'], 'Perfect Agony':['perfectAgony','完美苦痛']};
    const [key, label] = flags[recentFlag[1]] ?? fixedEffects[recentFlag[1]];
    const rule = conditional.get(recentFlag[2].toLowerCase());
    if (rule) return {text, implicit, ranges, mapped:true, keys:[key], label:`${rule.label} · ${label}`, local:false,
      scale:1, numbers:[{value:1}], flag:true, ...rule.fields};
  }
  if (Object.hasOwn(fixedEffects, text)) {
    const [key, label, value = 1, condition] = fixedEffects[text];
    return {text, implicit, ranges, mapped:true, keys:[key], label, local:key === 'hitsCantBeEvaded' && base.slot === 'weapon',
      scale:1, numbers:[{value}], flag:true, condition};
  }
  if (text === 'All Elemental Damage Converted to Chaos Damage') {
    return {text, implicit, ranges, mapped:true, keys:['elementToChaos'], label:'元素伤害转为混沌伤害',
      local:false, scale:.01, numbers:[{value:100}]};
  }
  const noPhysical = text === 'No Physical Damage' && base.slot === 'weapon';
  if (noPhysical || text === 'Has no Energy Shield') {
    return {text, implicit, ranges, mapped:true, keys:[noPhysical ? 'physicalPct' : 'energyShieldPct'], label:noPhysical ? '物理伤害' : '能量护盾',
      local:true, scale:-.01, numbers:[{value:100}]};
  }
  const pattern = text.replace(/([+-]?)(?:\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|(\d+(?:\.\d+)?))/g,
    (_, sign, start, end, fixed) => {
      const factor = sign === '-' ? -1 : 1;
      if (fixed !== undefined) numbers.push({value:factor * Number(fixed)});
      else {
        const decimals = Math.max(...[start,end].map(n => n.split('.')[1]?.length ?? 0));
        numbers.push({index:ranges.length, factor});
        ranges.push({min:Math.min(start,end), max:Math.max(start,end), step:10 ** -decimals});
      }
      return '#';
    });
  const effect = scalingEffect(pattern, numbers) ?? effectFor(pattern, base, numbers);
  const igniteRecovery = pattern === 'Recover #% of Life when you Ignite an Enemy'
    ? {keys:['lifeOnIgnitePct'], label:'点燃敌人时回复最大生命', local:false, scale:.01}
    : pattern === 'Recover # Life when you Ignite an Enemy'
      ? {keys:['lifeOnIgnite'], label:'点燃敌人时回复生命', local:false, scale:1}
      : null;
  const mappedEffect = igniteRecovery ?? effect;
  const line = {text, implicit, ranges, mapped:!!mappedEffect};
  if (mappedEffect) Object.assign(line, mappedEffect, {numbers:mappedEffect.numbers ?? numbers});
  return line;
}

function tagsFor(raw) {
  const tags = {};
  const text = raw.replace(/\{(variant|version|group|tags|enchant|crafted|fractured)(?::([^}]+))?\}/g, (_, key, values) => {
    tags[key] = ['variant','version','group'].includes(key) ? values.split(',').map(Number) : true;
    return '';
  }).trim();
  return {text, ...tags};
}

function currentRows(raw) {
  const value = key => raw.find(line => line.startsWith(`${key}: `))?.slice(key.length + 2);
  const options = key => raw.filter(line => line.startsWith(`${key}: `)).map(line => line.slice(key.length + 2));
  const variants = options('Variant'), versions = options('Version');
  const selected = new Set([Number(value('Selected Variant') ?? variants.length)]);
  for (const suffix of ['', ' Two', ' Three', ' Four', ' Five']) {
    if (value(`Has Alt Variant${suffix}`) === 'true') selected.add(Number(value(`Selected Alt Variant${suffix}`) ?? variants.length));
  }
  const rows = raw.map(tagsFor).filter(row => !row.version || row.version.includes(versions.length));
  const groups = new Map(options('Selected Variant Group').map(pair => pair.split('=').map(Number)));
  const groupIds = [...new Set(rows.flatMap(row => row.group ?? []))].sort((a,b) => a-b);
  // PoB fills each unselected group with the first unused eligible option, in variant index order.
  for (const id of groupIds) {
    if (groups.has(id)) continue;
    const candidates = rows.filter(row => row.group?.includes(id)).flatMap(row => row.variant).sort((a,b) => a-b);
    groups.set(id, candidates.find(index => ![...groups.values()].includes(index)));
  }
  const active = row => (!row.version || row.version.includes(versions.length)) && (!row.variant || (row.group
    ? row.group.some(group => row.variant.includes(groups.get(group)))
    : row.variant.some(index => selected.has(index))));
  return {active, variants:groupIds.length ? [...groups.values()] : [...selected].filter(Boolean), version:versions.at(-1), value};
}

const metadata = /^(?:(?:Variant|Version|Source|League|Upgrade|Has Alt Variant(?: Two| Three)?|Selected (?:Alt )?Variant(?: Group| Two| Three)?|Crafted|Suffix|Energy Shield|Sockets|Talisman Tier|Implicits): |Requires Level \d+$)/;
const itemFlags = new Set(['Elder Item','Shaper Item','Corrupted','Mirrored']);
function importSocketRules(info, lines) {
  const rules = {};
  if (info.sockets) {
    const colors = {R:'红', G:'绿', B:'蓝', W:'白'};
    rules.colors = info.sockets.split('-').map(code => colors[code]);
    if (rules.colors.some(c => !c)) throw Error(`无法识别 ${info.english} 的插槽布局`);
  }
  for (const line of lines) {
    const count = line.text.match(/^Has (\d+) (Abyssal )?Sockets?$/);
    let label;
    if (count) {
      const key = count[2] ? (line.implicit ? 'implicitAbyssal' : 'abyssal') : (line.implicit ? 'implicitCount' : 'count');
      rules[key] = (rules[key] ?? 0) + Number(count[1]);
      label = count[2] ? `预留 ${count[1]} 个深渊插槽（深渊珠宝未开放）` : `提供 ${count[1]} 个技能插槽`;
    } else if (line.text === 'Has no Sockets') {
      rules.none = true;
      label = '无插槽';
    } else if (line.text === 'Sockets cannot be modified') {
      rules.locked = true;
      label = '插槽无法修改';
    } else if (line.text === 'All Sockets are White') {
      rules.white = true;
      label = '所有插槽固定为白色';
    } else continue;
    Object.assign(line, {mapped:true, flag:true, label, keys:[], numbers:[], socketRule:true});
  }
  if (Object.keys(rules).length) info.socketRules = rules;
}

function parseUnique(record, file) {
  const [english,...raw] = record.trim().split('\n').map(line => line.trim()).filter(Boolean);
  const {active, variants, version, value} = currentRows(raw);
  const start = raw.findIndex(line => !metadata.test(line) && !itemFlags.has(line));
  assert.ok(start >= 0, `Missing base for ${english}`);
  const baseLines = raw.splice(start, 1);
  if (baseLines[0].startsWith('{variant:')) {
    while (raw[start]?.startsWith('{variant:')) baseLines.push(...raw.splice(start, 1));
  }
  const chosen = baseLines.map(tagsFor).filter(active);
  assert.equal(chosen.length, 1, `Missing current base for ${english}: ${JSON.stringify(chosen)}`);
  let baseName = chosen[0].text;
  const flags = [], mods = [];
  let remaining = Number(value('Implicits') ?? 0);
  const taggedRows=raw.map(line=>({line,...tagsFor(line)}));
  for(let i=1;i<taggedRows.length;i++){
    if(taggedRows[i].text==='removed by Filling Unreserved Life'&&taggedRows[i-1].text.endsWith('when Leech is')){
      taggedRows[i-1].text+=' '+taggedRows[i].text;
      taggedRows.splice(i,1);
      i--;
    }
  }
  for(const entry of taggedRows){
    if(metadata.test(entry.line))continue;
    const row=entry;
    if (itemFlags.has(row.text)) {
      if (active(row)) flags.push(row.text);
      continue;
    }
    const implicit = remaining > 0 || !!row.enchant;
    if (remaining > 0) remaining--;
    if (active(row)) mods.push({...row, implicit});
  }
  if (baseName === 'Two-Stone Ring') {
    const implicit = mods.find(row => row.implicit)?.text ?? '';
    if (implicit.includes('Cold and Lightning')) baseName += ' (Cold/Lightning)';
    if (implicit.includes('Fire and Cold')) baseName += ' (Fire/Cold)';
  }
  const base = bases.get(baseName);
  const required = raw.find(line => /^Requires Level \d+$/.test(line));
  const level = required ? Number(required.slice(15)) : base?.requirements.level;
  const id = `pob/unique/${file}/${english}${english === "Doryani's Delusion" ? `/${baseName}` : ''}`;
  const info = {id, name:displayName(english), english, baseName, level, variants, version,
    source:value('Source'), league:value('League'), upgrade:value('Upgrade'), sockets:value('Sockets'), flags};
  // Classes/Item.lua removes the underlying ES and Intelligence requirement
  // for these bodies before processing local modifiers.
  if (['Tabula Rasa','Skin of the Loyal','Skin of the Lords','The Apostate'].includes(english)) {
    info.baseOverrides = {energyShield:0};
    info.attributeRequirementOverrides = {intelligence:0};
  }
  // 无基底的行进 unsupported 名单、本就不入掉落池，restricted 保持 true。
  if (!base) return {...info, restricted:true, reason:'游戏未收录此基底', lines:mods.map(({text,implicit}) => ({text,implicit}))};
  const pinned=UNIQUE_319_LINE_OVERRIDES[english];
  const lines = (pinned?pinned.map(([text,implicit=false])=>({text,implicit})):mods)
    .map(row => parseLine(row.text, row.implicit, base));
  importSocketRules(info, lines);
  for (const [i, line] of lines.entries()) {
    if (line.recent) (info.recent ??= []).push(i);
    if (!line.attribute && !line.life && !line.blockOverride) continue;
    const early = line.shield || ['strength','dexterity','intelligence','totalAttributes','lowestAttribute','higherDexterity','ward','lightRadius','positiveLightRadius'].includes(line.attribute);
    const lifePhase = line.life || line.blockOverride || ['energyShield','maxMana','lowestLifeMana'].includes(line.attribute) ||
      line.attribute === 'fullLife' && line.withWeapon;
    const phase = early ? 'attributes' : lifePhase ? 'lifeConditions' : 'defences';
    (info[phase] ??= []).push(i);
  }
  const restrictions = [];
  if (base.uniqueOnly) restrictions.push('传奇专属基底');
  if (info.source) restrictions.push(info.source);
  else if (english.startsWith('Replica ')) restrictions.push('仿品');
  if (flags.length) restrictions.push(...flags);
  if (info.socketRules) restrictions.push('特殊插槽');
  if (value('Crafted')) restrictions.push('特殊工艺');
  if (!lines.some(line => line.mapped)) restrictions.push('暂无已生效属性');
  return {...info, baseId:base.id, slot:base.slot, weaponType:base.weaponType,
    // 年代解锁名单内（≤3.1）restricted 置 false 进常规池；restrictions 保留作来源说明。
    dropLevel:Math.max(base.dropLevel, level),
    restricted:restrictions.length > 0 && !isPreElderUnlockedUnique(id), restrictions, lines};
}

const results = await Promise.allSettled(files.map(file => readFile(new URL(`../${source}/${file}.lua`, import.meta.url), 'utf8')));
const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
if (errors.length) throw new AggregateError(errors, 'Missing Path of Building unique tables');
const rows = [], unsupported = [];
for (const [index, result] of results.entries()) {
  const file = files[index], lua = result.value.replaceAll('\r\n','\n');
  digest.update(file).update(lua);
  const records = lua.matchAll(/\[\[([\s\S]*?)\]\]/g);
  for (const [,record] of records) {
    const row = parseUnique(record, file);
    (row.baseId ? rows : unsupported).push(row);
  }
  assert.ok(!lua.replace(/\[\[[\s\S]*?\]\]|--[^\n]*|return|[\s{},]/g, ''), `Unexpected Lua syntax in ${file}`);
}
const ids = [...rows,...unsupported].map(row => row.id);
assert.equal(new Set(ids).size, ids.length, 'Duplicate unique id');
const lines = rows.flatMap(row => row.lines);
const meta = {source, files, copyright:'Item data (c) Grinding Gear Games', sha256:digest.digest('hex'), baseSha256:ITEM_BASE_SOURCE.sha256,
  total:ids.length, supported:rows.length, unsupported:unsupported.length, ordinary:rows.filter(row => !row.restricted).length,
  lines:lines.length, mapped:lines.filter(line => line.mapped).length};
const array = rows => `[\n${rows.map(row => JSON.stringify(row)).join(',\n')}\n]`;
const generated = `// Generated by tools/import-pob-uniques.mjs from PoB. Item data (c) Grinding Gear Games.\nexport const POB_UNIQUE_SOURCE=${JSON.stringify(meta)};\nexport const POB_UNIQUES=${array(rows)};\nexport const POB_UNIQUE_UNSUPPORTED=${array(unsupported)};\n`;
if (process.argv.includes('--check')) {
  assert.ok((await readFile(output, 'utf8')).replaceAll('\r\n', '\n') === generated, 'Run node tools/import-pob-uniques.mjs to refresh the PoB unique catalogue.');
} else {
  await writeFile(output, generated);
}
console.log(`${meta.supported}/${meta.total} uniques match game bases, ${meta.ordinary} ordinary drops, ${meta.mapped}/${meta.lines} active lines mapped.`);
