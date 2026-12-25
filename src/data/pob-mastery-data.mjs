// Mastery types and effects transcribed from Path of Building 3.29
// TreeData/3_29/tree.lua (isMastery nodes, masteryEffects). Each effect
// keeps its PoB effect id and stat lines. `stats` is present only where the
// engine already settles that exact effect; effects without `stats` are
// listed for reference and are not selectable yet (no fake equivalence).
// The cluster-to-type mapping in the original tree is per mastery node;
// until the full tree extraction lands, a cluster's type is derived from
// the dominant stat theme of its notables (see src/core/mastery.mjs).
export const MASTERY_TYPES={
 life:{name:'生命专精',pobName:'Life Mastery',effects:[
  {effect:47642,lines:['+30 to maximum Life'],stats:{maxHp:30},text:'最大生命 +30'},
  {effect:64381,lines:['10% more Maximum Life if you have at least 6 Life Masteries allocated'],text:'若已分配至少 6 个生命专精，最大生命总增 10%（未结算）'},
  {effect:34242,lines:['15% increased maximum Life if there are no Life Modifiers on Equipped Body Armour'],text:'胸甲无生命词缀时最大生命 +15%（未结算）'},
  {effect:31822,lines:['You count as on Low Life while at 55% of maximum Life or below'],text:'生命不高于 55% 时视为低血（未结算）'},
  {effect:21468,lines:['You count as on Full Life while at 90% of maximum Life or above'],text:'生命不低于 90% 时视为满血（未结算）'},
 ]},
 mana:{name:'魔力专精',pobName:'Mana Mastery',effects:[
  {effect:2902,lines:['Regenerate 5 Mana per second'],stats:{bonusManaRegen:5},text:'每秒回复 5 魔力'},
  {effect:12119,lines:['15% increased Mana Cost Efficiency'],stats:{manaCostEfficiency:.15},text:'魔力消耗效能 +15%'},
  {effect:64875,lines:['12% increased Mana Reservation Efficiency of Skills'],stats:{manaReservationEfficiency:.12},text:'技能魔力保留效能 +12%'},
  {effect:59064,lines:['10% of Damage taken Recouped as Mana'],stats:{manaRecoup:.10},text:'承受伤害的 10% 以魔力回收'},
 ]},
 armour:{name:'护甲专精',pobName:'Armour Mastery',effects:[
  {effect:48720,lines:['You take 30% reduced Extra Damage from Critical Strikes'],stats:{reducedExtraCritDamageTaken:.30},text:'受到的暴击额外伤害降低 30%'},
  {effect:46180,lines:['+1 Armour per 2 Strength'],text:'每 2 力量 +1 护甲（未结算）'},
  {effect:59754,lines:["20% chance to Defend with 200% of Armour"],text:'20% 几率以 200% 护甲防御（未结算）'},
 ]},
 evasion:{name:'闪避专精',pobName:'Evasion Mastery',effects:[
  {effect:61741,lines:['30% chance to Avoid being Poisoned','30% chance to Avoid Bleeding'],stats:{poisonAvoidance:.30,bleedAvoidance:.30},text:'避免中毒/流血几率 +30%'},
  {effect:37190,lines:['40% increased Evasion Rating if you have been Hit Recently'],text:'近期被击中时闪避值 +40%（未结算）'},
 ]},
 energyShield:{name:'能量护盾专精',pobName:'Energy Shield Mastery',effects:[
  {effect:35810,lines:['Regenerate 2% of Energy Shield per second'],text:'每秒回复 2% 能量护盾（未结算）'},
  {effect:30520,lines:['10% less Physical Damage Taken while on Full Energy Shield'],text:'能量护盾满时承受物理伤害总降 10%（未结算）'},
 ]},
 elemental:{name:'元素专精',pobName:'Elemental Mastery',effects:[
  {effect:48385,lines:['Exposure you inflict applies at least -18% to the affected Resistance'],text:'你施加的曝露至少 -18% 抗性（未结算）'},
  {effect:25681,lines:['3% chance for Hits to deal 300% of Physical Damage as Extra Damage of a random Element'],text:'击中 3% 几率额外造成 300% 物理的随机元素伤害（未结算）'},
 ]},
 fire:{name:'火焰专精',pobName:'Fire Mastery',effects:[
  {effect:65020,lines:['40% of Physical Damage Converted to Fire Damage'],stats:{physToFire:.40},text:'40% 物理伤害转为火焰伤害'},
  {effect:36313,lines:['+12% to Fire Damage over Time Multiplier'],stats:{fireDotMultiplier:.12},text:'火焰持续伤害加成 +12%（原版另有自身点燃持续时间 +50%，未结算）',partial:true},
 ]},
 cold:{name:'冰霜专精',pobName:'Cold Mastery',effects:[
  {effect:4116,lines:['40% of Physical Damage Converted to Cold Damage'],stats:{physToCold:.40},text:'40% 物理伤害转为冰霜伤害'},
  {effect:13267,lines:['10% Chance to Inflict Cold Exposure on Hit with Cold Damage'],text:'冰霜击中 10% 几率施加冰霜曝露（未结算）'},
 ]},
 lightning:{name:'闪电专精',pobName:'Lightning Mastery',effects:[
  {effect:53046,lines:['40% of Physical Damage Converted to Lightning Damage'],stats:{physToLightning:.40},text:'40% 物理伤害转为闪电伤害'},
  {effect:50993,lines:['+15% to Maximum Effect of Shock'],text:'感电最大效果 +15%（未结算）'},
 ]},
 chaos:{name:'混沌专精',pobName:'Chaos Mastery',effects:[
  {effect:21652,lines:['40% of Physical Damage Converted to Chaos Damage'],stats:{physToChaos:.40},text:'40% 物理伤害转为混沌伤害'},
  {effect:1727,lines:['+1% to maximum Chaos Resistance'],stats:{maxChaosResistance:.01},text:'混沌抗性上限 +1%'},
 ]},
 physical:{name:'物理专精',pobName:'Physical Mastery',effects:[
  {effect:39010,lines:['Hits have 50% chance to ignore Enemy Physical Damage Reduction'],stats:{ignorePhysicalReductionChance:.50},text:'击中 50% 几率无视敌人物理减伤'},
  {effect:32255,lines:['10% more Maximum Physical Attack Damage'],text:'物理攻击最大伤害总增 10%（未结算）'},
 ]},
 attack:{name:'攻击专精',pobName:'Attack Mastery',effects:[
  {effect:64511,lines:['Monsters cannot Block your Attacks'],text:'怪物无法格挡你的攻击（未结算）'},
  {effect:11938,lines:['5% increased Attack Speed per Enemy in Close Range'],text:'近距离每个敌人攻击速度 +5%（未结算）'},
 ]},
 caster:{name:'施法专精',pobName:'Caster Mastery',effects:[
  {effect:61071,lines:["6% increased Cast Speed for each different Non-Instant Spell you've Cast Recently"],text:'近期每施放一种不同法术施法速度 +6%（未结算）'},
 ]},
 critical:{name:'暴击专精',pobName:'Critical Mastery',effects:[
  {effect:61534,lines:['You take 30% reduced Extra Damage from Critical Strikes'],stats:{reducedExtraCritDamageTaken:.30},text:'受到的暴击额外伤害降低 30%'},
  {effect:2987,lines:['+25% to Critical Strike Multiplier against Unique Enemies'],text:'对传奇敌人暴击倍率 +25%（未结算）'},
  {effect:52684,lines:['150% increased Critical Strike Chance against Enemies that are on Full Life'],text:'对满血敌人暴击率 +150%（未结算）'},
 ]},
 projectile:{name:'投射物专精',pobName:'Projectile Mastery',effects:[
  {effect:52404,lines:['1% increased Projectile Damage per 16 Dexterity'],text:'每 16 敏捷投射物伤害 +1%（未结算）'},
  {effect:1167,lines:['15% more Projectile Speed'],stats:{projectileSpeedPct:.15},text:'投射物速度总增 15%（按提高结算）',partial:true},
 ]},
 minion:{name:'召唤专精',pobName:'Minion Offence Mastery',effects:[
  {effect:41544,lines:['Minions have 30% increased Area of Effect'],text:'召唤物作用范围 +30%（未结算）'},
  {effect:47429,lines:['Minions Hits have 50% chance to ignore Enemy Physical Damage Reduction'],text:'召唤物击中 50% 几率无视物理减伤（未结算）'},
 ]},
 flask:{name:'药剂专精',pobName:'Flask Mastery',effects:[
  {effect:29214,lines:['Life Flasks gain 1 Charge every 3 seconds','Mana Flasks gain 1 Charge every 3 seconds'],stats:{lifeFlaskChargesPer3s:1,manaFlaskChargesPer3s:1},text:'生命/魔力药剂每 3 秒获得 1 充能'},
  {effect:40906,lines:['25% chance to gain a Flask Charge when you deal a Critical Strike'],stats:{flaskChargeOnCrit:.25},text:'暴击时 25% 几率获得药剂充能'},
 ]},
 attributes:{name:'属性专精',pobName:'Attributes Mastery',effects:[
  {effect:5356,lines:['5% increased Attributes'],stats:{strengthPct:.05,dexterityPct:.05,intelligencePct:.05},text:'力量、敏捷、智慧 +5%'},
 ]},
 accuracy:{name:'命中专精',pobName:'Accuracy Mastery',effects:[
  {effect:9755,lines:['+500 to Accuracy Rating','-2 to Accuracy Rating per Level'],text:'命中值 +500，每级 -2（未结算）'},
  {effect:51147,lines:['Gain Accuracy Rating equal to your Intelligence'],text:'获得等同于智慧的命中值（未结算）'},
 ]},
 dot:{name:'持续伤害专精',pobName:'Damage Over Time Mastery',effects:[
  {effect:34420,lines:['15% increased Duration of Ailments on Enemies','15% increased Skill Effect Duration'],stats:{ailmentDurationPct:.15,skillDurationPct:.15},text:'敌人异常持续时间 +15%，技能持续时间 +15%'},
  {effect:11521,lines:['10% less Damage Taken from Damage over Time'],stats:{damageTakenFromDotPct:-.10},text:'承受持续伤害总降 10%（按降低结算）',partial:true},
 ]},
 protection:{name:'防护专精',pobName:'Protection Mastery',effects:[
  {effect:4319,lines:['Your Elemental Resistances cannot be lowered by Curses'],text:'元素抗性无法被诅咒降低（未结算）'},
  {effect:9074,lines:['Corrupted Blood cannot be inflicted on you'],text:'无法被腐化之血影响（未结算）'},
 ]},
 recovery:{name:'回复专精',pobName:'Recovery Mastery',effects:[
  {effect:45653,lines:['Regenerate 50 Life per second'],stats:{regen:50},text:'每秒回复 50 生命'},
 ]},
 block:{name:'格挡专精',pobName:'Block Mastery',effects:[
  {effect:55013,lines:['+2% to maximum Chance to Block Attack Damage'],stats:{maxBlock:.02},text:'攻击格挡率上限 +2%'},
  {effect:44840,lines:['+2% to maximum Chance to Block Spell Damage'],stats:{maxSpellBlock:.02},text:'法术格挡率上限 +2%'},
 ]},
 charge:{name:'充能球专精',pobName:'Charge Mastery',effects:[
  {effect:29652,lines:['100% increased Charge Duration'],stats:{chargeDurationPct:1},text:'充能球持续时间 +100%'},
  {effect:40307,lines:['3% increased Damage per Endurance, Frenzy or Power Charge'],text:'每颗耐力/狂怒/暴击球伤害 +3%（未结算）'},
 ]},
};
