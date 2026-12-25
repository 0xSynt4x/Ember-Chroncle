// Passive-tree stat lines the PoB translator left in node.unsupported,
// mapped here into engine stats/conditions. Magnitudes are parsed from
// the PoB line text, never hardcoded. Lines whose mechanic has no
// channel in this game (banner/valour: discarded by user decision;
// purely spatial lines in a single-target model) either stay unmapped
// (banner) or land in a named stat that is shown on the character
// sheet but has no combat effect yet; those are marked SPATIAL below
// and reported as such, never converted into a generic damage bonus
// (repo AGENTS.md).
const pct = v => Number(v) / 100;
// Rule forms: [regex, fn(match) -> {stats?, conditions?, text}]
// conditions entries: {tags:[...]} or {stance:'blood'|'sand'} plus stats,
// evaluated by passiveStats in src/data/pob-passive-effects.mjs.
const S = (stats, text) => ({stats, text});
const C = (cond, stats, text) => ({conditions: [{...cond, stats}], text});
const RULES = [
  // --- Curses / hexes / marks ---
  [/^Curse Skills have (\d+)% increased Cast Speed$/, m => S({curseCastSpeedPct: pct(m[1])}, `诅咒技能施法速度 +${m[1]}%`)],
  [/^Mark Skills have (\d+)% increased Cast Speed$/, m => S({markCastSpeedPct: pct(m[1])}, `印记技能施法速度 +${m[1]}%`)],
  [/^(\d+)% increased Area of Effect of Hex Skills$/, m => S({hexAreaPct: pct(m[1])}, `咒术范围 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% increased Mana Reservation Efficiency of Curse Aura Skills$/, m => S({curseAuraReservationEfficiency: pct(m[1])}, `诅咒光环魔力保留效率 +${m[1]}%`)],
  [/^(\d+)% increased Mana Cost Efficiency of Mark Skills$/, m => S({markCostEfficiency: pct(m[1])}, `印记技能魔力消耗效率 +${m[1]}%`)],
  [/^You can apply an additional Curse$/, () => S({additionalCurse: 1}, '可额外施加 1 个诅咒')],
  [/^(\d+)% reduced Effect of Curses on you$/, m => S({reducedCurseEffectOnPlayerPct: pct(m[1])}, `自身受到的诅咒效果 -${m[1]}%`)],
  [/^Cursed Enemies you Kill are destroyed$/, () => S({destroyCursedOnKill: 1}, '击杀被诅咒敌人时将其摧毁')],
  [/^Enemies Cursed by you have (\d+)% reduced Life Regeneration Rate$/, m => S({cursedEnemyRegenLessPct: pct(m[1])}, `被你诅咒的敌人生命回复 -${m[1]}%`)],
  [/^Enemies you Curse cannot Recharge Energy Shield$/, () => S({cursedEnemyNoEsRecharge: 1}, '被你诅咒的敌人无法充能护盾')],
  [/^Refresh Duration of Chill and Shock on Enemies you Curse$/, () => S({curseRefreshChillShock: 1}, '诅咒敌人时刷新其冰缓与感电持续时间')],
  [/^Remove Elemental Ailments when you Cast a Curse Spell$/, () => S({curseCastCleanseAilments: 1}, '施放诅咒法术时移除元素异常')],
  [/^Curses are inflicted on you instead of Linked targets$/, () => S({linkCurseTransferToYou: 1}, '连接目标受到的诅咒改为施加于你')],
  // --- Links ---
  [/^Link Skills have (\d+)% increased Buff Effect$/, m => S({linkBuffEffectPct: pct(m[1])}, `连接技能增益效果 +${m[1]}%`)],
  [/^Link Skills have (\d+)% increased Skill Effect Duration$/, m => S({linkDurationPct: pct(m[1])}, `连接技能效果持续时间 +${m[1]}%`)],
  [/^(\d+)% increased Mana Cost Efficiency of Link Skills$/, m => S({linkCostEfficiency: pct(m[1])}, `连接技能魔力消耗效率 +${m[1]}%`)],
  [/^Link Skills have (\d+)% increased Cast Speed$/, m => S({linkCastSpeedPct: pct(m[1])}, `连接技能施法速度 +${m[1]}%`)],
  [/^\+(\d+) to Level of all Link Skill Gems$/, m => S({linkGemLevelBonus: Number(m[1])}, `所有连接技能石等级 +${m[1]}`)],
  [/^(\d+)% increased Defences while you have at least four Linked targets$/, m => S({linkDefencesPct: pct(m[1])}, `至少连接 4 个目标时防御 +${m[1]}%`)],
  [/^(\d+)% increased Movement Speed while you have at least two Linked targets$/, m => S({linkMovementSpeedPct: pct(m[1])}, `至少连接 2 个目标时移动速度 +${m[1]}%`)],
  [/^(\d+)% chance for Energy Shield Recharge to start when you Link to a target$/, m => S({linkEsRechargeChance: pct(m[1])}, `连接目标时 ${m[1]}% 几率开始充能护盾`)],
  [/^Link Skills have (\d+)% increased Buff Effect if you have Linked to a target Recently$/, m => S({linkBuffEffectRecentPct: pct(m[1])}, `近期连接过目标时连接增益效果 +${m[1]}%`)],
  [/^(\d+)% increased Buff Effect of your Links for which 50% of Link Duration has Expired$/, m => S({linkBuffEffectAfterHalfPct: pct(m[1])}, `连接持续时间过半后增益效果 +${m[1]}%`)],
  // --- Brands ---
  [/^(\d+)% increased Brand Damage$/, m => C({tags: ['烙印']}, {damagePct: pct(m[1])}, `烙印伤害 +${m[1]}%`)],
  [/^(\d+)% increased Brand Critical Strike Chance$/, m => C({tags: ['烙印']}, {critChancePct: pct(m[1])}, `烙印暴击率 +${m[1]}%`)],
  [/^\+(\d+)% to Brand Critical Strike Multiplier$/, m => C({tags: ['烙印']}, {critMulti: pct(m[1])}, `烙印暴击倍率 +${m[1]}%`)],
  [/^Brand Skills have (\d+)% increased Duration$/, m => S({brandDurationPct: pct(m[1])}, `烙印技能持续时间 +${m[1]}%`)],
  [/^(\d+)% increased Cast Speed with Brand Skills$/, m => C({tags: ['烙印']}, {castSpeed: pct(m[1])}, `烙印技能施法速度 +${m[1]}%`)],
  [/^(\d+)% increased Brand Attachment range$/, m => S({brandAttachmentRangePct: pct(m[1])}, `烙印附着范围 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^Brand Recall has (\d+)% increased Cooldown Recovery Rate$/, m => S({brandRecallCooldownRecoveryPct: pct(m[1])}, `烙印召回冷却恢复 +${m[1]}%`)],
  [/^You can Cast (\d+) additional Brands$/, m => S({additionalBrands: Number(m[1])}, `可额外施放 ${m[1]} 个烙印`)],
  [/^Enemies take (\d+)% increased Damage for each of your Brands Attached to them$/, m => S({enemyDamageTakenPerBrandPct: pct(m[1])}, `敌人每附着一个你的烙印，承受伤害 +${m[1]}%`)],
  // --- Heralds ---
  [/^(\d+)% increased Mana Reservation Efficiency of Herald Skills$/, m => S({heraldReservationEfficiency: pct(m[1])}, `捷技能魔力保留效率 +${m[1]}%`)],
  [/^(\d+)% increased Effect of Herald Buffs on you$/, m => S({heraldEffectPct: pct(m[1])}, `捷增益效果 +${m[1]}%`)],
  [/^Herald Skills have (\d+)% increased Area of Effect$/, m => S({heraldAreaPct: pct(m[1])}, `捷技能范围 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% increased Damage for each Herald affecting you$/, m => S({damagePerHeraldPct: pct(m[1])}, `每个影响你的捷使伤害 +${m[1]}%`)],
  // --- Consecrated ground / arcane surge / withered / elusive ---
  [/^(\d+)% increased Effect of Consecrated Ground you create$/, m => S({consecratedEffectPct: pct(m[1])}, `你创造的奉献地面效果 +${m[1]}%`)],
  [/^Consecrated Ground you create grants (\d+)% increased Accuracy Rating to you and Allies$/, m => S({consecratedAccuracyPct: pct(m[1])}, `奉献地面使你与盟友命中值 +${m[1]}%`)],
  [/^(\d+)% chance to create Consecrated Ground on Melee Kill, lasting (\d+) seconds$/, m => S({consecratedOnMeleeKillChance: pct(m[1]), consecratedOnMeleeKillDuration: Number(m[2])}, `近战击杀时 ${m[1]}% 几率创造持续 ${m[2]} 秒的奉献地面`)],
  [/^(\d+)% increased Effect of Arcane Surge on you$/, m => S({arcaneSurgeEffectPct: pct(m[1])}, `奥术涌动效果 +${m[1]}%`)],
  [/^(\d+)% chance to gain Arcane Surge when you Kill an Enemy$/, m => S({arcaneSurgeOnKillChance: pct(m[1])}, `击杀时 ${m[1]}% 几率获得奥术涌动`)],
  [/^(\d+)% increased Effect of Arcane Surge on you per\s*200 Mana spent Recently, up to (\d+)%$/, m => S({arcaneSurgeEffectPerManaPct: pct(m[1]), arcaneSurgeEffectCapPct: pct(m[2])}, `近期每消耗 200 魔力，奥术涌动效果 +${m[1]}%，上限 ${m[2]}%`)],
  [/^Withered you Inflict expires (\d+)% slower$/, m => S({witherDurationPct: 1 / (1 - pct(m[1])) - 1}, `你施加的枯萎消退速度 -${m[1]}%`)],
  [/^(\d+)% increased Effect of Withered$/, m => S({witherEffectPct: pct(m[1])}, `枯萎效果 +${m[1]}%`)],
  [/^(\d+)% increased Elusive Effect$/, m => S({elusiveEffectPct: pct(m[1])}, `灵巧效果 +${m[1]}%`)],
  // --- Phasing / fortification / block recovery ---
  [/^(\d+)% chance to gain Phasing for (\d+) seconds on Kill$/, m => S({phasingOnKillChance: pct(m[1]), phasingOnKillDuration: Number(m[2])}, `击杀时 ${m[1]}% 几率获得幻影行走 ${m[2]} 秒`)],
  [/^(\d+)% increased Movement Speed while Phasing$/, m => S({phasingMovementSpeedPct: pct(m[1])}, `幻影行走时移动速度 +${m[1]}%`)],
  [/^(\d+)% increased Evasion Rating while Phasing$/, m => S({phasingEvasionPct: pct(m[1])}, `幻影行走时闪避值 +${m[1]}%`)],
  [/^\+(\d+) to maximum Fortification$/, m => S({fortifyMaxBonus: Number(m[1])}, `护体层数上限 +${m[1]}`)],
  [/^(\d+)% increased Fortification Duration$/, m => S({fortifyDurationPct: pct(m[1])}, `护体持续时间 +${m[1]}%`)],
  [/^Fortifying Hits grant (\d+)% increased Fortification$/, m => S({fortifyGainPct: pct(m[1])}, `护体命中给予的护体 +${m[1]}%`)],
  [/^Fortifying Hits against Unique Enemies grant (\d+)% increased Fortification$/, m => S({fortifyGainVsUniquePct: pct(m[1])}, `对传奇敌人的护体命中给予的护体 +${m[1]}%`)],
  [/^Melee Hits which Stun have (\d+)% chance to Fortify$/, m => S({fortifyOnMeleeStunChance: pct(m[1])}, `近战击晕时 ${m[1]}% 几率获得护体`)],
  [/^Regenerate ([\d.]+)% of Life per second per Fortification$/, m => S({lifeRegenPerFortificationPct: pct(m[1])}, `每层护体每秒回复 ${m[1]}% 生命`)],
  [/^(\d+)% increased Block Recovery$/, m => S({blockRecoveryPct: pct(m[1])}, `格挡恢复 +${m[1]}%（无格挡硬直模型，无额外效果）`)], // SPATIAL
  // --- Corpses / totems ---
  [/^Corpses you Spawn have (\d+)% increased Maximum Life$/, m => S({corpseLifePct: pct(m[1])}, `你生成的灵柩生命 +${m[1]}%`)],
  [/^Desecrate and Unearth have \+(\d+) to Maximum number of corpses allowed$/, m => S({additionalCorpses: Number(m[1])}, `亵渎与掘地灵柩上限 +${m[1]}`)],
  [/^(\d+)% increased Damage if you have Consumed a corpse Recently$/, m => S({damageIfConsumedCorpsePct: pct(m[1])}, `近期消耗灵柩后伤害 +${m[1]}%`)],
  [/^Regenerate (\d+)% of Life per second if you've Consumed a corpse Recently$/, m => S({lifeRegenIfConsumedCorpsePct: pct(m[1])}, `近期消耗灵柩后每秒回复 ${m[1]}% 生命`)],
  [/^(\d+)% increased Totem Duration$/, m => S({totemDurationPct: pct(m[1])}, `图腾持续时间 +${m[1]}%`)],
  [/^(\d+)% increased Movement Speed per Summoned Totem$/, m => S({movementSpeedPerTotemPct: pct(m[1])}, `每个召唤图腾使移动速度 +${m[1]}%`)],
  // --- Traps / mines ---
  [/^(\d+)% increased Critical Strike Chance with Traps$/, m => C({tags: ['陷阱']}, {critChancePct: pct(m[1])}, `陷阱暴击率 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier with Traps$/, m => C({tags: ['陷阱']}, {critMulti: pct(m[1])}, `陷阱暴击倍率 +${m[1]}%`)],
  [/^(\d+)% increased Critical Strike Chance with Mines$/, m => C({tags: ['地雷']}, {critChancePct: pct(m[1])}, `地雷暴击率 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier with Mines$/, m => C({tags: ['地雷']}, {critMulti: pct(m[1])}, `地雷暴击倍率 +${m[1]}%`)],
  [/^(\d+)% increased Mine Duration$/, m => S({mineDurationPct: pct(m[1])}, `地雷持续时间 +${m[1]}%`)],
  [/^(\d+)% increased Mana Reservation Efficiency of Skills that throw Mines$/, m => S({mineReservationEfficiency: pct(m[1])}, `投掷地雷技能魔力保留效率 +${m[1]}%`)],
  [/^Skills used by Mines have (\d+)% increased Area of Effect$/, m => C({tags: ['地雷']}, {areaOfEffectPct: pct(m[1])}, `地雷技能范围 +${m[1]}%`)],
  [/^Skills used by Mines have (\d+)% increased Area of Effect if you Detonated a Mine Recently$/, m => S({mineAreaIfDetonatedPct: pct(m[1])}, `近期引爆地雷后地雷技能范围 +${m[1]}%`)],
  [/^Skills used by Mines deal (\d+)% increased Area Damage if you Detonated a Mine Recently$/, m => S({mineAreaDamageIfDetonatedPct: pct(m[1])}, `近期引爆地雷后地雷范围伤害 +${m[1]}%`)],
  [/^Mine Damage Penetrates (\d+)% Elemental Resistances$/, m => C({tags: ['地雷']}, {elementalPenetration: pct(m[1])}, `地雷伤害穿透 ${m[1]}% 元素抗性`)],
  [/^(\d+)% increased Trap Trigger Area of Effect$/, m => S({trapTriggerAreaPct: pct(m[1])}, `陷阱触发范围 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% Chance for Traps to Trigger an additional time$/, m => S({trapAdditionalTriggerChance: pct(m[1])}, `陷阱 ${m[1]}% 几率额外触发一次`)],
  [/^Mines have a (\d+)% chance to be Detonated an Additional Time$/, m => S({mineAdditionalDetonationChance: pct(m[1])}, `地雷 ${m[1]}% 几率额外引爆一次`)],
  [/^Skills which Throw Traps have \+(\d+) Cooldown Use$/, m => S({trapCooldownUses: Number(m[1])}, `投掷陷阱技能冷却次数 +${m[1]}`)],
  [/^(\d+)% chance to gain a (Frenzy|Power) Charge when your Trap is triggered by an Enemy$/, m => S({[m[2] === 'Frenzy' ? 'frenzyChargeOnTrapTriggerChance' : 'powerChargeOnTrapTriggerChance']: pct(m[1])}, `陷阱被敌人触发时 ${m[1]}% 几率获得${m[2] === 'Frenzy' ? '狂怒' : '暴击'}球`)],
  [/^(\d+)% chance to gain a Power Charge when your Mine is Detonated targeting an Enemy$/, m => S({powerChargeOnMineDetonateChance: pct(m[1])}, `地雷引爆敌人时 ${m[1]}% 几率获得暴击球`)],
  [/^(\d+)% increased Critical Strike Chance for each Mine Detonated\s*Recently, up to (\d+)%$/, m => S({critChancePerMineDetonatedPct: pct(m[1]), critChancePerMineDetonatedCapPct: pct(m[2])}, `近期每引爆一颗地雷暴击率 +${m[1]}%，上限 ${m[2]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier for each Mine Detonated\s*Recently, up to (\d+)%$/, m => S({critMultiPerMineDetonatedPct: pct(m[1]), critMultiPerMineDetonatedCapPct: pct(m[2])}, `近期每引爆一颗地雷暴击倍率 +${m[1]}%，上限 ${m[2]}%`)],
  // --- Stances / warcries / movement & guard skills ---
  [/^(\d+)% increased Attack Damage while in Blood Stance$/, m => C({stance: 'blood'}, {attackPct: pct(m[1])}, `血姿态时攻击伤害 +${m[1]}%`)],
  [/^(\d+)% increased Attack Speed while in Sand Stance$/, m => C({stance: 'sand'}, {attackSpeed: pct(m[1])}, `沙姿态时攻击速度 +${m[1]}%`)],
  [/^(\d+)% increased Cooldown Recovery Rate for Stance Skills$/, m => S({stanceCooldownRecoveryPct: pct(m[1])}, `姿态技能冷却恢复 +${m[1]}%`)],
  [/^(\d+)% increased Mana Reservation Efficiency of Stance Skills$/, m => S({stanceReservationEfficiency: pct(m[1])}, `姿态技能魔力保留效率 +${m[1]}%`)],
  [/^You have Onslaught if you've changed Stance Recently$/, () => S({onslaughtOnStanceChange: 1}, '近期切换姿态时获得猛攻')],
  [/^Warcry Skills have (\d+)% increased Area of Effect$/, m => S({warcryAreaPct: pct(m[1])}, `战吼范围 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% increased Cooldown Recovery Rate of Movement Skills$/, m => S({movementSkillCooldownRecoveryPct: pct(m[1])}, `位移技能冷却恢复 +${m[1]}%`)],
  [/^(\d+)% increased Mana Regeneration if you've used a Movement Skill Recently$/, m => S({manaRegenIfMovementSkillPct: pct(m[1])}, `近期使用位移技能后魔力回复 +${m[1]}%`)],
  [/^Remove (Bleeding|Corrupted Blood) when you use a Guard Skill$/, m => S({[m[1] === 'Bleeding' ? 'guardRemovesBleeding' : 'guardRemovesCorruptedBlood']: 1}, `使用守卫技能时移除${m[1] === 'Bleeding' ? '流血' : '腐化之血'}`)],
  [/^Remove Maim and Hinder when you use a Flask$/, () => S({flaskRemovesMaimHinder: 1}, '使用药剂时移除瘫痪与阻碍')],
  // --- Retaliation ---
  [/^(\d+)% chance when you use a Retaliation Skill for a different Retaliation Skill to become Usable$/, m => S({retaliationUsableChance: pct(m[1])}, `使用报复技能时 ${m[1]}% 几率使另一报复技能可用`)],
  [/^Every fourth Retaliation Skill you use always Critically Strikes$/, () => S({retaliationFourthCrit: 1}, '每第四次报复技能必定暴击')],
  [/^Retaliation Skills Fortify on Melee Hit$/, () => S({retaliationFortifyOnHit: 1}, '报复技能近战命中时获得护体')],
  [/^(\d+)% increased Effect of Non-Curse Auras from your Skills on Enemies$/, m => S({auraEffectOnEnemiesPct: pct(m[1])}, `非诅咒光环对敌人的效果 +${m[1]}%`)],
  // --- Spatial / projectile shape (single-target model: stat only) ---
  [/^\+([\d.]+) metres to Melee Strike Range( with Swords)?$/, m => S({meleeStrikeRange: Number(m[1])}, `近战打击范围 +${m[1]} 米${m[2] ? '（持剑）' : ''}（单目标模型无额外效果）`)], // SPATIAL
  [/^\+([\d.]+) metres to Melee Strike Range while at least 5 Enemies are Nearby$/, m => S({meleeStrikeRangeNearby: Number(m[1])}, `附近至少 5 个敌人时近战打击范围 +${m[1]} 米（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% increased Chaining range$/, m => S({chainRangePct: pct(m[1])}, `连锁范围 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^Projectiles Pierce (\d+) additional Targets?$/, m => S({additionalPierce: Number(m[1])}, `投射物额外穿透 ${m[1]} 个目标（单目标模型无额外效果）`)], // SPATIAL
  [/^Projectiles Pierce an additional Target$/, () => S({additionalPierce: 1}, '投射物额外穿透 1 个目标（单目标模型无额外效果）')], // SPATIAL
  [/^Projectiles have (\d+)% chance for an additional Projectile when Forking$/, m => S({forkAdditionalProjectileChance: pct(m[1])}, `投射物分叉时 ${m[1]}% 几率额外产生一个投射物（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% (increased|reduced) Projectile Fork angle$/, m => S({forkAnglePct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)}, `投射物分叉角度 ${m[2] === 'reduced' ? '-' : '+'}${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% chance to Knock Enemies Back on hit$/, m => S({knockbackChance: pct(m[1])}, `命中时 ${m[1]}% 几率击退敌人（单目标模型无额外效果）`)], // SPATIAL
  [/^(\d+)% increased Knockback Distance$/, m => S({knockbackDistancePct: pct(m[1])}, `击退距离 +${m[1]}%（单目标模型无额外效果）`)], // SPATIAL
  [/^Knocks Back Enemies if you get a Critical Strike with a Staff$/, () => S({knockbackOnStaffCrit: 1}, '持法杖暴击时击退敌人（单目标模型无额外效果）')], // SPATIAL
  [/^Melee Strike Skills deal Splash Damage to surrounding targets$/, () => S({meleeSplash: 1}, '近战打击技能对周围目标造成溅射伤害（单目标模型无额外效果）')], // SPATIAL
  [/^Ignore all Movement Penalties from Armour$/, () => S({ignoreArmourMovementPenalty: 1}, '无视护甲的移动速度惩罚')],
  // --- Conditional damage / ailment multipliers ---
  [/^\+(\d+)% to Damage over Time Multiplier for Ailments from Critical Strikes$/, m => S({ailmentDotMultiplierFromCrit: pct(m[1])}, `暴击施加异常的持续伤害加成 +${m[1]}%`)],
  [/^\+(\d+)% to Damage over Time Multiplier for Poison from Critical Strikes$/, m => S({poisonDotMultiplierFromCrit: pct(m[1])}, `暴击施加中毒的持续伤害加成 +${m[1]}%`)],
  [/^Critical Strikes with Daggers Poison the Enemy$/, () => S({daggerCritPoison: 1}, '匕首暴击使敌人中毒')],
  [/^(\d+)% increased Damage if you've Shattered an Enemy Recently$/, m => S({damageIfShatteredPct: pct(m[1])}, `近期粉碎敌人后伤害 +${m[1]}%`)],
  [/^(\d+)% more Spell Damage if you've been Stunned while Casting Recently$/, m => S({moreSpellDamageIfStunnedCastingPct: pct(m[1])}, `近期施法时被击晕后法术伤害总增 +${m[1]}%`)],
  [/^(\d+)% increased Melee Damage with Hits at Close Range$/, m => S({meleeCloseRangeDamagePct: pct(m[1])}, `近距离近战命中伤害 +${m[1]}%`)],
  [/^Projectiles deal (\d+)% increased Damage with Hits to targets at the start\s*of their movement, reducing to 0% as they travel farther$/, m => S({projectileCloseDamagePct: pct(m[1])}, `投射物近距离命中伤害最高 +${m[1]}%`)],
  [/^Projectiles gain Damage as they travel farther, dealing up\s*to (\d+)% increased Damage with Hits to targets$/, m => S({projectileFarDamagePct: pct(m[1])}, `投射物远距离命中伤害最高 +${m[1]}%`)],
  [/^Every 10 seconds, gain (\d+)% of Physical Damage\s*as Extra Fire Damage for 4 seconds$/, m => S({periodicExtraPhysFirePct: pct(m[1])}, `每 10 秒获得物理伤害的 ${m[1]}% 作为额外火焰伤害，持续 4 秒`)],
  [/^Increases and Reductions to Minion Damage also affect you$/, () => S({minionDamageAffectsYou: 1}, '召唤物伤害的增减同样影响你')],
  [/^Increases and Reductions to Minion Attack Speed also affect you$/, () => S({minionAttackSpeedAffectsYou: 1}, '召唤物攻击速度的增减同样影响你')],
  // --- Mana / cost / regen conditionals ---
  [/^(\d+)% increased Mana Cost of Skills$/, m => S({manaDiscount: -pct(m[1])}, `技能魔力消耗 +${m[1]}%`)],
  [/^Attack Skills Cost Life instead of (\d+)% of Mana Cost$/, m => S({attackLifeCostPctOfMana: pct(m[1])}, `攻击技能以生命支付 ${m[1]}% 魔力消耗`)],
  [/^(\d+)% increased Spell Damage per 100 Maximum Mana, up to (\d+)%$/, m => S({spellDamagePer100ManaPct: pct(m[1]), spellDamagePer100ManaCapPct: pct(m[2])}, `每 100 最大魔力法术伤害 +${m[1]}%，上限 ${m[2]}%`)],
  [/^(\d+)% increased Mana Regeneration Rate per 1% Chance to Block Spell Damage$/, m => S({manaRegenPerSpellBlockPct: pct(m[1])}, `每 1% 法术格挡几率魔力回复 +${m[1]}%`)],
  [/^Every 4 seconds, Regenerate (\d+)% of Life over one second$/, m => S({lifeRegenPct: pct(m[1]) / 4}, `每 4 秒在 1 秒内回复 ${m[1]}% 生命`)],
  // --- Player ailment / stun defence ---
  [/^Debuffs on you expire (\d+)% faster$/, m => S({debuffExpireFasterPct: pct(m[1])}, `自身减益消退速度 +${m[1]}%`)],
  [/^(\d+)% reduced Bleed Duration on you$/, m => S({bleedDurationOnYouLessPct: pct(m[1])}, `自身流血持续时间 -${m[1]}%`)],
  [/^Bleeding enemies cannot inflict Bleeding on you$/, () => S({bleedingEnemiesCannotBleedYou: 1}, '流血敌人无法使你流血')],
  [/^Ignited enemies cannot Ignite you$/, () => S({ignitedEnemiesCannotIgniteYou: 1}, '点燃敌人无法点燃你')],
  [/^Enemies Cannot Leech Life From you$/, () => S({enemiesCannotLeechYou: 1}, '敌人无法从你身上吸取生命')],
  [/^Moving while Bleeding doesn't cause Minions to take extra Damage$/, () => S({bleedingMoveMinionSafe: 1}, '流血时移动不使召唤物承受额外伤害')],
  [/^Regenerate (\d+)% of (Life|Energy Shield) over 1 second when Stunned$/, m => S({[m[2] === 'Life' ? 'lifeRegenOnStunPct' : 'esRegenOnStunPct']: pct(m[1])}, `被击晕时 1 秒内回复 ${m[1]}% ${m[2] === 'Life' ? '生命' : '护盾'}`)],
  [/^(\d+)% of Damage taken from Stunning Hits is Recovered as Life$/, m => S({stunningHitLifeRecoveryPct: pct(m[1])}, `击晕命中伤害的 ${m[1]}% 回复为生命`)],
  [/^Hits Stun as though dealing (\d+)% more Melee Fire Damage$/, m => S({stunAsMoreMeleeFirePct: pct(m[1])}, `命中击晕按 +${m[1]}% 近战火焰伤害计算`)],
  [/^Ignites from Stunning Melee Hits deal (\d+)% more Damage$/, m => S({igniteFromStunningHitMorePct: pct(m[1])}, `击晕近战命中的点燃伤害总增 +${m[1]}%`)],
  // --- Enemy debuffs on hit ---
  [/^(\d+)% chance to Maim Enemies on Critical Strike with Attacks$/, m => S({maimOnAttackCritChance: pct(m[1])}, `攻击暴击时 ${m[1]}% 几率瘫痪敌人`)],
  [/^Crush Enemies for (\d+) seconds when you Hit them while they are on Full Life$/, m => S({crushOnFullLifeSeconds: Number(m[1])}, `命中满血敌人时碾压其 ${m[1]} 秒`)],
  [/^Nearby Enemies are Covered in Ash if you haven't moved in the past 2 seconds$/, () => S({ashNearbyIfStationary: 1}, '静止 2 秒后附近敌人被灰烬覆盖')],
  [/^Enemies Become Chilled as they Unfreeze, causing (\d+)% reduced Action Speed$/, m => S({chillOnUnfreezeActionLessPct: pct(m[1])}, `敌人解冻时冰缓，行动速度 -${m[1]}%`)],
  [/^(\d+)% chance to Steal Power, Frenzy, and Endurance Charges on Hit with Claws$/, m => S({chargeStealOnClawHitChance: pct(m[1])}, `爪命中时 ${m[1]}% 几率偷取暴击、狂怒与耐力球`)],
  [/^Flasks adjacent to active Tinctures gain (\d+) charges when you Hit an\s*Enemy with a Melee Weapon, no more than once every second$/, m => S({tinctureAdjacentFlaskCharges: Number(m[1])}, `近战命中时，相邻于生效酊剂的药剂获得 ${m[1]} 充能（每秒至多一次）`)],
  // --- Cluster-jewel notables: conditional lines with a real channel ---
  // recent keys are only ones the engine actually records (s.recent).
  [/^(\d+)% increased Critical Strike Chance if you haven't Blocked Recently$/, m => C({recent: 'block', negateRecent: true}, {critChancePct: pct(m[1])}, `近期未格挡时暴击率 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier if you have Blocked Recently$/, m => C({recent: 'block'}, {critMulti: pct(m[1])}, `近期格挡后暴击倍率 +${m[1]}%`)],
  [/^(\d+)% increased Movement Speed if you've dealt a Critical Strike Recently$/, m => C({recent: 'crit'}, {movementSpeed: pct(m[1])}, `近期暴击后移动速度 +${m[1]}%`)],
  [/^\+(\d+)% to Physical Damage over Time Multiplier if you've dealt a Critical Strike Recently$/, m => C({recent: 'crit'}, {physicalDotMultiplier: pct(m[1])}, `近期暴击后物理持续伤害加成 +${m[1]}%`)],
  [/^(\d+)% increased Elemental Damage if you've Ignited an Enemy Recently$/, m => C({recent: 'igniteEnemy'}, {elementalDamagePct: pct(m[1])}, `近期点燃敌人后元素伤害 +${m[1]}%`)],
  [/^(\d+)% increased Elemental Damage if you've Shocked an Enemy Recently$/, m => C({recent: 'shockEnemy'}, {elementalDamagePct: pct(m[1])}, `近期感电敌人后元素伤害 +${m[1]}%`)],
  [/^(\d+)% increased Mana Regeneration Rate if you have Frozen an Enemy Recently$/, m => C({recent: 'freezeEnemy'}, {manaRegenPct: pct(m[1])}, `近期冻结敌人后魔力回复 +${m[1]}%`)],
  [/^(\d+)% increased Mana Regeneration Rate if you have Shocked an Enemy Recently$/, m => C({recent: 'shockEnemy'}, {manaRegenPct: pct(m[1])}, `近期感电敌人后魔力回复 +${m[1]}%`)],
  // Channelling skills carry the 引导 tag; the bonus applies only while
  // the current skill is a channelling skill.
  [/^Channelling Skills deal (\d+)% increased Damage$/, m => C({tags: ['引导']}, {damagePct: pct(m[1])}, `引导技能伤害 +${m[1]}%`)],
  [/^Regenerate ([\d.]+)% of Life per second while Channelling$/, m => C({tags: ['引导']}, {lifeRegenPct: pct(m[1])}, `引导时每秒回复 ${m[1]}% 生命`)],
  [/^Channelling Skills have (\d+)% increased Attack and Cast Speed$/, m => C({tags: ['引导']}, {attackSpeed: pct(m[1]), castSpeed: pct(m[1])}, `引导技能攻击与施法速度 +${m[1]}%`)],
  [/^(\d+)% increased Attack and Cast Speed while Channelling$/, m => C({tags: ['引导']}, {attackSpeed: pct(m[1]), castSpeed: pct(m[1])}, `引导时攻击与施法速度 +${m[1]}%`)],
  // Unaffected-by-chill has no immune channel the engine reads;
  // chillAvoidance at 100% is the channel that stops chill applying.
  [/^Unaffected by Chill while Channelling$/, () => C({tags: ['引导']}, {chillAvoidance: 1}, '引导时不受冰缓影响')],
  [/^(\d+)% chance to Avoid being Stunned while Channelling$/, m => C({tags: ['引导']}, {stunAvoidance: pct(m[1])}, `引导时 ${m[1]}% 几率避免晕眩`)],
  [/^(\d+)% increased Critical Strike Chance while Channelling$/, m => C({tags: ['引导']}, {critChancePct: pct(m[1])}, `引导时暴击率 +${m[1]}%`)],
  [/^\+(\d+)% Chance to Block Attack Damage while Channelling$/, m => C({tags: ['引导']}, {block: pct(m[1])}, `引导时攻击格挡率 +${m[1]}%`)],
  [/^\+(\d+)% Chance to Block Spell Damage while Channelling$/, m => C({tags: ['引导']}, {spellBlock: pct(m[1])}, `引导时法术格挡率 +${m[1]}%`)],
  // Flask-effect / resource / fortify combat conditions.
  [/^(\d+)% increased Attack and Cast Speed during any Flask Effect$/, m => C({combat: 'anyFlaskEffect'}, {attackSpeed: pct(m[1]), castSpeed: pct(m[1])}, `任意药剂生效期间攻击与施法速度 +${m[1]}%`)],
  [/^(\d+)% increased Damage during any Flask Effect$/, m => C({combat: 'anyFlaskEffect'}, {damagePct: pct(m[1])}, `任意药剂生效期间伤害 +${m[1]}%`)],
  [/^Regenerate ([\d.]+)% of Life per second during any Flask Effect$/, m => C({combat: 'anyFlaskEffect'}, {lifeRegenPct: pct(m[1])}, `任意药剂生效期间每秒回复 ${m[1]}% 生命`)],
  [/^(\d+)% increased Spell Damage while on Full Energy Shield$/, m => C({combat: 'playerFullEnergyShield'}, {spellDamagePct: pct(m[1])}, `满能量护盾时法术伤害 +${m[1]}%`)],
  [/^(\d+)% increased Damage with Attack Skills while Fortified$/, m => C({combat: 'fortified'}, {attackPct: pct(m[1])}, `护体期间攻击伤害 +${m[1]}%`)],
  // Target-ailment combat conditions.
  [/^Damage Penetrates (\d+)% Cold Resistance against Chilled Enemies$/, m => C({combat: 'enemyChilled'}, {coldPenetration: pct(m[1])}, `对冰缓敌人穿透 ${m[1]}% 冰霜抗性`)],
  [/^([\d.]+)% of Attack Damage Leeched as Life against Bleeding Enemies$/, m => C({tags: ['攻击'], combat: 'enemyBleeding'}, {lifeLeech: pct(m[1])}, `对流血敌人攻击伤害偷取 ${m[1]}% 生命`)],
  [/^(\d+)% chance to Blind with Hits against Bleeding Enemies$/, m => C({combat: 'enemyBleeding'}, {blindChance: pct(m[1])}, `命中流血敌人时 ${m[1]}% 几率致盲`)],
  [/^(\d+)% increased Effect of Cold Ailments you inflict on Shocked Enemies$/, m => C({combat: 'enemyShocked'}, {chillEffectPct: pct(m[1])}, `对感电敌人施加的冰霜异常效果 +${m[1]}%`)],
  [/^(\d+)% increased Effect of Lightning Ailments you inflict on Chilled Enemies$/, m => C({combat: 'enemyChilled'}, {shockEffectPct: pct(m[1])}, `对冰缓敌人施加的闪电异常效果 +${m[1]}%`)],
  // Tag-scoped skill lines.
  [/^Lightning Skills have (\d+)% reduced Enemy Stun Threshold$/, m => C({tags: ['闪电']}, {stunThresholdReduction: pct(m[1])}, `闪电技能降低敌人晕眩门槛 ${m[1]}%`)],
  [/^Chaos Skills ignore interruption from Stuns$/, () => C({tags: ['混沌']}, {castingStunAvoidance: 1}, '混沌技能施放不被晕眩打断')],
  [/^Skills used by Traps have (\d+)% increased Area of Effect$/, m => C({tags: ['陷阱']}, {areaOfEffectPct: pct(m[1])}, `陷阱技能范围 +${m[1]}%`)],
  [/^Trap Damage Penetrates (\d+)% Elemental Resistances$/, m => C({tags: ['陷阱']}, {elementalPenetration: pct(m[1])}, `陷阱伤害穿透 ${m[1]}% 元素抗性`)],
  // Engine folds damagePct += block * 100 * damagePctPerBlockChance, so
  // "X% increased Damage per 1% Chance to Block" is pct(X) in that channel.
  [/^(\d+)% increased Damage per 1% Chance to Block Attack Damage$/, m => S({damagePctPerBlockChance: pct(m[1])}, `每 1% 攻击格挡率使伤害 +${m[1]}%`)],
  // You + nearby allies: player regen plus minion regen (totems have no
  // regen channel, so the totem share of "allies" is not covered).
  [/^You and nearby Allies Regenerate ([\d.]+)% of Life per second$/, m => S({lifeRegenPct: pct(m[1]), minionRegenPct: pct(m[1])}, `你与附近盟友每秒回复 ${m[1]}% 生命`)],
  // --- Cluster notables: named-aura reservation efficiency ---
  // Each aura has its own scoped channel (<aura>ReservationEfficiency),
  // consumed only for that aura's mana reservation in skills/auras.mjs.
  [/^(Anger|Determination|Discipline|Grace|Haste|Hatred|Malevolence|Pride|Purity of Fire|Purity of Ice|Purity of Lightning|Wrath|Zealotry) has (\d+)% increased Mana Reservation Efficiency$/, m => {
    const auras = {
      Anger: ['angerReservationEfficiency', '愤怒'],
      Determination: ['determinationReservationEfficiency', '坚定'],
      Discipline: ['disciplineReservationEfficiency', '纪律'],
      Grace: ['graceReservationEfficiency', '优雅'],
      Haste: ['hasteReservationEfficiency', '迅捷'],
      Hatred: ['hatredReservationEfficiency', '憎恨'],
      Malevolence: ['malevolenceReservationEfficiency', '恶意'],
      Pride: ['prideReservationEfficiency', '骄傲'],
      'Purity of Fire': ['purityOfFireReservationEfficiency', '火焰净化'],
      'Purity of Ice': ['purityOfIceReservationEfficiency', '冰霜净化'],
      'Purity of Lightning': ['purityOfLightningReservationEfficiency', '闪电净化'],
      Wrath: ['wrathReservationEfficiency', '雷霆'],
      Zealotry: ['zealotryReservationEfficiency', '热情'],
    };
    const [key, label] = auras[m[1]];
    return S({[key]: pct(m[2])}, `${label}魔力保留效率 +${m[2]}%`);
  }],
  // Non-curse aura duration: divine-blessing aura uptime and Vaal aura
  // buffs (skills/auras.mjs tickBlessings, skills/vaal-buffs.mjs).
  [/^Non-Curse Aura Skills have (\d+)% increased Duration$/, m => S({nonCurseAuraDurationPct: pct(m[1])}, `非诅咒光环技能持续时间 +${m[1]}%`)],
  // Aura effect on you only: added to the player-side aura effect in
  // applyAuras, never to the ally share (that is auraEffectPct).
  [/^Auras from your Skills have (\d+)% increased Effect on you$/, m => S({auraEffectOnYouPct: pct(m[1])}, `你的技能光环对你的效果 +${m[1]}%`)],
  [/^Auras from your Skills have (\d+)% increased Effect on you for each Herald affecting you, up to a maximum of (\d+)%$/, m => S({auraEffectOnYouPerHeraldPct: pct(m[1]), auraEffectOnYouPerHeraldCapPct: pct(m[2])}, `每个影响你的捷使你的技能光环对你的效果 +${m[1]}%，上限 ${m[2]}%`)],
  // --- Cluster notables: warcries / exerted / taunt / intimidate / hallowing ---
  // On-warcry effects are consumed in skills/warcries.mjs
  // (applyWarcryUseEffects) for both the auto-warcry system and gem
  // warcries; magnitudes below are parsed, never hardcoded there.
  [/^Warcries have (\d+)% Chance to grant an Endurance, Frenzy or Power Charge per Power$/, m => S({warcryChargeChancePerPower: pct(m[1])}, `战吼每点威力有 ${m[1]}% 几率给予一颗耐力、狂怒或暴击球`)],
  [/^Enemies Taunted by your Warcries are Intimidated$/, () => S({warcryTauntIntimidates: 1}, '被你的战吼嘲讽的敌人被威吓')],
  [/^When you Warcry, you and nearby Allies gain Onslaught for (\d+) seconds$/, m => S({warcryOnslaughtDuration: Number(m[1])}, `使用战吼时，你与附近盟友获得猛攻 ${m[1]} 秒`)],
  [/^Gain (\d+)% increased Armour per 5 Power for (\d+) seconds when you Warcry, up to a maximum of (\d+)%$/, m => S({warcryArmourPer5PowerPct: pct(m[1]), warcryArmourDuration: Number(m[2]), warcryArmourCapPct: pct(m[3])}, `使用战吼时每 5 点威力使护甲 +${m[1]}%，持续 ${m[2]} 秒，上限 ${m[3]}%`)],
  [/^Exerted Attacks have (\d+)% chance to deal Double Damage$/, m => S({exertedDoubleDamageChance: pct(m[1])}, `竭尽攻击有 ${m[1]}% 几率造成双倍伤害`)],
  [/^(\d+)% chance to Intimidate nearby Enemies for (\d+) seconds on Melee Kill$/, m => S({intimidateOnMeleeKillChance: pct(m[1]), intimidateOnMeleeKillDuration: Number(m[2])}, `近战击杀时 ${m[1]}% 几率威吓附近敌人 ${m[2]} 秒`)],
  [/^(\d+)% chance to Taunt Enemies on Projectile Hit$/, m => S({tauntOnProjectileHitChance: pct(m[1])}, `投射物命中时 ${m[1]}% 几率嘲讽敌人`)],
  [/^Your Warcries inflict Hallowing Flame$/, () => S({warcryHallowingFlame: 1}, '你的战吼施加圣焰')],
  // Magnitude per percentage point of attack block chance: the engine
  // folds block * 100 * hallowMagnitudePerBlockPct into the magnitude.
  [/^Hallowing Flame you inflict has (\d+)% increased magnitude per (\d+)% Attack Block chance$/, m => S({hallowMagnitudePerBlockPct: pct(m[1]) / Number(m[2])}, `你施加的圣焰每 ${m[2]}% 攻击格挡率使强度 +${m[1]}%`)],
];

export function passiveLineEffect(line) {
  const text = line.replace(/\s+/g, ' ').trim();
  for (const [re, fn] of RULES) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return null;
}

// Fold a node's unsupported lines into stats/conditions/description.
// Unmapped lines (banner/valour: discarded system) stay in unsupported.
export function applyPassiveLineEffects(node) {
  if (!node.unsupported?.length) return node;
  const stats = {...node.stats};
  const conditions = [...(node.conditions || [])];
  const texts = [];
  const unmapped = [];
  for (let i = 0; i < node.unsupported.length; i++) {
    const line = node.unsupported[i];
    let effect = passiveLineEffect(line);
    // PoB wraps some long stat lines across two entries (e.g. Purposeful
    // Harbinger); join with the next entry only when the joined text maps.
    if (!effect && i + 1 < node.unsupported.length) {
      effect = passiveLineEffect(`${line} ${node.unsupported[i + 1]}`);
      if (effect) i++;
    }
    if (!effect) { unmapped.push(line); continue; }
    for (const [k, v] of Object.entries(effect.stats || {}))
      stats[k] = (stats[k] || 0) + v;
    conditions.push(...(effect.conditions || []));
    if (effect.text) texts.push(effect.text);
  }
  const description = [node.description === '仅供路径连接。' ? '' : node.description,
    ...texts].filter(Boolean).join('，');
  const out = {...node, stats, description: description || node.description};
  if (conditions.length) out.conditions = conditions;
  if (unmapped.length) out.unsupported = unmapped; else delete out.unsupported;
  return out;
}
