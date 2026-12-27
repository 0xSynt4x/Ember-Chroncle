// Passive-tree stat lines the PoB translator left in node.unsupported,
// mapped here into engine stats/conditions. Magnitudes are parsed from
// the PoB line text, never hardcoded. Lines whose mechanic has no
// channel in this game (purely spatial lines whose pack-model
// conversion factor is not decided yet, or discarded systems) land
// in a named stat shown on the character sheet but with no combat
// effect yet; those are marked SPATIAL / 暂无实际效果 below and
// reported as such, never converted into a generic damage bonus
// (repo AGENTS.md). Trap/mine/banner lines map into the contract in
// src/skills/trap-mine-banner.mjs, settled by the engine.
const pct = v => Number(v) / 100;
// Rule forms: [regex, fn(match) -> {stats?, conditions?, text}]
// conditions entries: {tags:[...]} or {stance:'blood'|'sand'} plus stats,
// evaluated by passiveStats in src/data/pob-passive-effects.mjs.
const S = (stats, text) => ({stats, text});
const C = (cond, stats, text) => ({conditions: [{...cond, stats}], text});
const RULES = [
  // --- Curses / hexes / marks ---
  [/^Curse Skills have (\d+)% increased Cast Speed$/, m => S({curseCastSpeedPct: pct(m[1])}, `诅咒技能施法速度 +${m[1]}%（暂无实际效果：诅咒自动施加无施法间隔）`)],
  [/^Mark Skills have (\d+)% increased Cast Speed$/, m => S({markCastSpeedPct: pct(m[1])}, `印记技能施法速度 +${m[1]}%（暂无实际效果：印记自动施加无施法间隔）`)],
  [/^(\d+)% increased Area of Effect of Hex Skills$/, m => S({hexAreaPct: pct(m[1])}, `咒术范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% increased Mana Reservation Efficiency of Curse Aura Skills$/, m => S({curseAuraReservationEfficiency: pct(m[1])}, `诅咒光环魔力保留效率 +${m[1]}%`)],
  [/^(\d+)% increased Mana Cost Efficiency of Mark Skills$/, m => S({markCostEfficiency: pct(m[1])}, `印记技能魔力消耗效率 +${m[1]}%`)],
  [/^You can apply an additional Curse$/, () => S({additionalCurse: 1}, '可额外施加 1 个诅咒')],
  [/^(\d+)% reduced Effect of Curses on you$/, m => S({reducedCurseEffectOnPlayerPct: pct(m[1])}, `自身受到的诅咒效果 -${m[1]}%`)],
  [/^Cursed Enemies you Kill are destroyed$/, () => S({destroyCursedOnKill: 1}, '击杀被诅咒敌人时将其摧毁')],
  [/^Enemies Cursed by you have (\d+)% reduced Life Regeneration Rate$/, m => S({cursedEnemyRegenLessPct: pct(m[1])}, `被你诅咒的敌人生命回复 -${m[1]}%`)],
  [/^Enemies you Curse cannot Recharge Energy Shield$/, () => S({cursedEnemyNoEsRecharge: 1}, '被你诅咒的敌人无法充能护盾（暂无实际效果：敌人无能量护盾系统）')],
  [/^Refresh Duration of Chill and Shock on Enemies you Curse$/, () => S({curseRefreshChillShock: 1}, '诅咒敌人时刷新其冰缓与感电持续时间')],
  [/^Remove Elemental Ailments when you Cast a Curse Spell$/, () => S({curseCastCleanseAilments: 1}, '施放诅咒法术时移除元素异常')],
  [/^Curses are inflicted on you instead of Linked targets$/, () => S({linkCurseTransferToYou: 1}, '连接目标受到的诅咒改为施加于你（暂无实际效果：链接目标无受诅咒系统）')],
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
  [/^(\d+)% increased Brand Attachment range$/, m => S({brandAttachmentRangePct: pct(m[1])}, `烙印附着范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Brand Recall has (\d+)% increased Cooldown Recovery Rate$/, m => S({brandRecallCooldownRecoveryPct: pct(m[1])}, `烙印召回冷却恢复 +${m[1]}%`)],
  [/^You can Cast (\d+) additional Brands$/, m => S({additionalBrands: Number(m[1])}, `可额外施放 ${m[1]} 个烙印`)],
  [/^Enemies take (\d+)% increased Damage for each of your Brands Attached to them$/, m => S({enemyDamageTakenPerBrandPct: pct(m[1])}, `敌人每附着一个你的烙印，承受伤害 +${m[1]}%`)],
  // --- Heralds ---
  [/^(\d+)% increased Mana Reservation Efficiency of Herald Skills$/, m => S({heraldReservationEfficiency: pct(m[1])}, `捷技能魔力保留效率 +${m[1]}%`)],
  [/^(\d+)% increased Effect of Herald Buffs on you$/, m => S({heraldEffectPct: pct(m[1])}, `捷增益效果 +${m[1]}%`)],
  [/^Herald Skills have (\d+)% increased Area of Effect$/, m => S({heraldAreaPct: pct(m[1])}, `捷技能范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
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
  // "Skills which Throw Traps have +N Cooldown Use" (Overprepared)
  // stays unmapped/unsupported: the engine cooldown model is a single
  // cooldownRemaining per gem with no stored-use recharge queue for
  // non-Vaal skills, so a burst-use count cannot be settled honestly
  // yet (see trap-mine-banner audit notes).
  [/^(\d+)% chance to gain a (Frenzy|Power) Charge when your Trap is triggered by an Enemy$/, m => S({[m[2] === 'Frenzy' ? 'frenzyChargeOnTrapTriggerChance' : 'powerChargeOnTrapTriggerChance']: pct(m[1])}, `陷阱被敌人触发时 ${m[1]}% 几率获得${m[2] === 'Frenzy' ? '狂怒' : '暴击'}球`)],
  [/^(\d+)% chance to gain a Power Charge when your Mine is Detonated targeting an Enemy$/, m => S({powerChargeOnMineDetonateChance: pct(m[1])}, `地雷引爆敌人时 ${m[1]}% 几率获得暴击球`)],
  [/^(\d+)% increased Critical Strike Chance for each Mine Detonated\s*Recently, up to (\d+)%$/, m => S({critChancePerMineDetonatedPct: pct(m[1]), critChancePerMineDetonatedCapPct: pct(m[2])}, `近期每引爆一颗地雷暴击率 +${m[1]}%，上限 ${m[2]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier for each Mine Detonated\s*Recently, up to (\d+)%$/, m => S({critMultiPerMineDetonatedPct: pct(m[1]), critMultiPerMineDetonatedCapPct: pct(m[2])}, `近期每引爆一颗地雷暴击倍率 +${m[1]}%，上限 ${m[2]}%`)],
  // --- Banners / Valour (contract in skills/trap-mine-banner.mjs;
  // gain/placement/aura settlement in core/engine.mjs) ---
  [/^(\d+)% increased Valour gained$/, m => S({valourGainPct: pct(m[1])}, `英勇获取 +${m[1]}%`)],
  [/^Banner Skills have (\d+)% increased Duration$/, m => S({bannerDurationPct: pct(m[1])}, `旗帜技能持续时间 +${m[1]}%`)],
  [/^Banner Skills have (\d+)% increased Aura Effect$/, m => S({bannerEffectPct: pct(m[1])}, `旗帜技能光环效果 +${m[1]}%`)],
  [/^Banner Skills have (\d+)% increased Area of Effect$/, m => S({bannerAreaPct: pct(m[1])}, `旗帜技能范围 +${m[1]}%`)],
  [/^\+(\d+) to maximum Valour$/, m => S({maxValourBonus: Number(m[1])}, `英勇上限 +${m[1]}`)],
  [/^Gain (\d+) Endurance Charges when you consume maximum Valour to place a Banner$/, m => S({enduranceChargeOnFullValourBanner: Number(m[1])}, `以满英勇插旗时获得 ${m[1]} 颗耐力球`)],
  [/^Gain (\d+) Frenzy Charges when you consume maximum Valour to place a Banner$/, m => S({frenzyChargeOnFullValourBanner: Number(m[1])}, `以满英勇插旗时获得 ${m[1]} 颗狂怒球`)],
  [/^Banners also grant \+(\d+)% to all Elemental Resistances to you and Allies$/, m => S({bannerElementalResistancePct: pct(m[1])}, `旗帜使你与盟友元素抗性 +${m[1]}%`)],
  [/^Your Banner Buffs Linger on you for (\d+) seconds after you leave the Area$/, m => S({bannerLingerSeconds: Number(m[1])}, `离开旗帜范围后旗帜增益残留 ${m[1]} 秒`)],
  [/^Enemies Killed near your Banner have (\d+)% chance to Explode, dealing a tenth of their Life as Physical Damage$/, m => S({bannerExplodeChance: pct(m[1]), bannerExplodeLifePct: .1}, `在旗帜附近被击杀的敌人 ${m[1]}% 几率爆炸，造成其生命十分之一的物理伤害`)],
  // --- Stances / warcries / movement & guard skills ---
  [/^(\d+)% increased Attack Damage while in Blood Stance$/, m => C({stance: 'blood'}, {attackPct: pct(m[1])}, `血姿态时攻击伤害 +${m[1]}%`)],
  [/^(\d+)% increased Attack Speed while in Sand Stance$/, m => C({stance: 'sand'}, {attackSpeed: pct(m[1])}, `沙姿态时攻击速度 +${m[1]}%`)],
  [/^(\d+)% increased Cooldown Recovery Rate for Stance Skills$/, m => S({stanceCooldownRecoveryPct: pct(m[1])}, `姿态技能冷却恢复 +${m[1]}%`)],
  [/^(\d+)% increased Mana Reservation Efficiency of Stance Skills$/, m => S({stanceReservationEfficiency: pct(m[1])}, `姿态技能魔力保留效率 +${m[1]}%`)],
  [/^You have Onslaught if you've changed Stance Recently$/, () => S({onslaughtOnStanceChange: 1}, '近期切换姿态时获得猛攻')],
  [/^Warcry Skills have (\d+)% increased Area of Effect$/, m => S({warcryAreaPct: pct(m[1])}, `战吼范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% increased Cooldown Recovery Rate of Movement Skills$/, m => S({movementSkillCooldownRecoveryPct: pct(m[1])}, `位移技能冷却恢复 +${m[1]}%`)],
  [/^(\d+)% increased Mana Regeneration if you've used a Movement Skill Recently$/, m => S({manaRegenIfMovementSkillPct: pct(m[1])}, `近期使用位移技能后魔力回复 +${m[1]}%`)],
  [/^Remove (Bleeding|Corrupted Blood) when you use a Guard Skill$/, m => S({[m[1] === 'Bleeding' ? 'guardRemovesBleeding' : 'guardRemovesCorruptedBlood']: 1}, `使用守卫技能时移除${m[1] === 'Bleeding' ? '流血' : '腐化之血'}${m[1] === 'Bleeding' ? '' : '（暂无实际效果：玩家无腐化之血状态）'}`)],
  [/^Remove Maim and Hinder when you use a Flask$/, () => S({flaskRemovesMaimHinder: 1}, '使用药剂时移除瘫痪与阻碍（暂无实际效果：玩家无瘫痪/阻碍状态）')],
  // --- Retaliation ---
  [/^(\d+)% chance when you use a Retaliation Skill for a different Retaliation Skill to become Usable$/, m => S({retaliationUsableChance: pct(m[1])}, `使用报复技能时 ${m[1]}% 几率使另一报复技能可用`)],
  [/^Every fourth Retaliation Skill you use always Critically Strikes$/, () => S({retaliationFourthCrit: 1}, '每第四次报复技能必定暴击')],
  [/^Retaliation Skills Fortify on Melee Hit$/, () => S({retaliationFortifyOnHit: 1}, '报复技能近战命中时获得护体')],
  [/^(\d+)% increased Effect of Non-Curse Auras from your Skills on Enemies$/, m => S({auraEffectOnEnemiesPct: pct(m[1])}, `非诅咒光环对敌人的效果 +${m[1]}%`)],
  // --- Spatial / projectile shape (pack model, factor undecided: stat only) ---
  [/^\+([\d.]+) metres to Melee Strike Range( with Swords)?$/, m => S({meleeStrikeRange: Number(m[1])}, `近战打击范围 +${m[1]} 米${m[2] ? '（持剑）' : ''}（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^\+([\d.]+) metres to Melee Strike Range while at least 5 Enemies are Nearby$/, m => S({meleeStrikeRangeNearby: Number(m[1])}, `附近至少 5 个敌人时近战打击范围 +${m[1]} 米（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% increased Chaining range$/, m => S({chainRangePct: pct(m[1])}, `连锁范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Projectiles Pierce (\d+) additional Targets?$/, m => S({additionalPierce: Number(m[1])}, `投射物额外穿透 ${m[1]} 个目标（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Projectiles Pierce an additional Target$/, () => S({additionalPierce: 1}, '投射物额外穿透 1 个目标（怪群模型下折算系数未拍板，暂无实际效果）')], // SPATIAL
  [/^Projectiles have (\d+)% chance for an additional Projectile when Forking$/, m => S({forkAdditionalProjectileChance: pct(m[1])}, `投射物分叉时 ${m[1]}% 几率额外产生一个投射物（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% (increased|reduced) Projectile Fork angle$/, m => S({forkAnglePct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)}, `投射物分叉角度 ${m[2] === 'reduced' ? '-' : '+'}${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% chance to Knock Enemies Back on hit$/, m => S({knockbackChance: pct(m[1])}, `命中时 ${m[1]}% 几率击退敌人（暂无实际效果：击退已拍板不做）`)], // SPATIAL
  [/^(\d+)% increased Knockback Distance$/, m => S({knockbackDistancePct: pct(m[1])}, `击退距离 +${m[1]}%（暂无实际效果：击退已拍板不做）`)], // SPATIAL
  [/^Knocks Back Enemies if you get a Critical Strike with a Staff$/, () => S({knockbackOnStaffCrit: 1}, '持法杖暴击时击退敌人（暂无实际效果：击退已拍板不做）')], // SPATIAL
  [/^Melee Strike Skills deal Splash Damage to surrounding targets$/, () => S({meleeSplash: 1}, '近战打击技能对周围目标造成溅射伤害（怪群模型下折算系数未拍板，暂无实际效果）')], // SPATIAL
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
  [/^Moving while Bleeding doesn't cause Minions to take extra Damage$/, () => S({bleedingMoveMinionSafe: 1}, '流血时移动不使召唤物承受额外伤害（暂无实际效果：挂机模型无移动流血）')],
  [/^Regenerate (\d+)% of (Life|Energy Shield) over 1 second when Stunned$/, m => S({[m[2] === 'Life' ? 'lifeRegenOnStunPct' : 'esRegenOnStunPct']: pct(m[1])}, `被击晕时 1 秒内回复 ${m[1]}% ${m[2] === 'Life' ? '生命' : '护盾'}`)],
  [/^(\d+)% of Damage taken from Stunning Hits is Recovered as Life$/, m => S({stunningHitLifeRecoveryPct: pct(m[1])}, `击晕命中伤害的 ${m[1]}% 回复为生命`)],
  [/^Hits Stun as though dealing (\d+)% more Melee Fire Damage$/, m => S({stunAsMoreMeleeFirePct: pct(m[1])}, `命中击晕按 +${m[1]}% 近战火焰伤害计算`)],
  [/^Ignites from Stunning Melee Hits deal (\d+)% more Damage$/, m => S({igniteFromStunningHitMorePct: pct(m[1])}, `击晕近战命中的点燃伤害总增 +${m[1]}%`)],
  // --- Enemy debuffs on hit ---
  [/^(\d+)% chance to Maim Enemies on Critical Strike with Attacks$/, m => S({maimOnAttackCritChance: pct(m[1])}, `攻击暴击时 ${m[1]}% 几率瘫痪敌人`)],
  [/^Crush Enemies for (\d+) seconds when you Hit them while they are on Full Life$/, m => S({crushOnFullLifeSeconds: Number(m[1])}, `命中满血敌人时碾压其 ${m[1]} 秒`)],
  [/^Nearby Enemies are Covered in Ash if you haven't moved in the past 2 seconds$/, () => S({ashNearbyIfStationary: 1}, '静止 2 秒后附近敌人被灰烬覆盖')],
  [/^Enemies Become Chilled as they Unfreeze, causing (\d+)% reduced Action Speed$/, m => S({chillOnUnfreezeActionLessPct: pct(m[1])}, `敌人解冻时冰缓，行动速度 -${m[1]}%`)],
  [/^(\d+)% chance to Steal Power, Frenzy, and Endurance Charges on Hit with Claws$/, m => S({chargeStealOnClawHitChance: pct(m[1])}, `爪命中时 ${m[1]}% 几率偷取暴击、狂怒与耐力球（暂无实际效果：偷球已拍板不做）`)],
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
  [/^Auras from your Skills have (\d+)% increased Effect on you for each Herald affecting you, up to (?:a maximum of )?(\d+)%$/, m => S({auraEffectOnYouPerHeraldPct: pct(m[1]), auraEffectOnYouPerHeraldCapPct: pct(m[2])}, `每个影响你的捷使你的技能光环对你的效果 +${m[1]}%，上限 ${m[2]}%`)],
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
  // --- Cluster notables: heralds (state-gated; folded in calculateStats
  // once applyAuras has counted active heralds, herald-skill damage/crit
  // applies to minions from herald skills in combat/allies.mjs, exposure
  // in combat/defense.mjs) ---
  [/^Nearby Enemies have (Cold|Fire|Lightning) Exposure while you are affected by Herald of (Ice|Ash|Thunder)$/, m => S({[`heraldExposure${m[1]}`]: 1}, `受${{Ice: '冰霜', Ash: '灰烬', Thunder: '雷霆'}[m[2]]}之捷影响时，附近敌人受到${{Cold: '冰霜', Fire: '火焰', Lightning: '闪电'}[m[1]]}曝露`)],
  [/^(\d+)% increased Damage while affected by a Herald$/, m => S({damageWhileHeraldPct: pct(m[1])}, `受捷影响时伤害 +${m[1]}%`)],
  [/^Minions deal (\d+)% increased Damage while you are affected by a Herald$/, m => S({minionDamageWhileHeraldPct: pct(m[1])}, `你受捷影响时召唤物伤害 +${m[1]}%`)],
  [/^Herald Skills deal (\d+)% increased Damage$/, m => S({heraldSkillDamagePct: pct(m[1])}, `捷技能伤害 +${m[1]}%`)],
  [/^Herald Skills deal (\d+)% increased Damage over Time$/, m => S({heraldSkillDotPct: pct(m[1])}, `捷技能持续伤害 +${m[1]}%`)],
  [/^(\d+)% chance to Freeze, Shock and Ignite while affected by a Herald$/, m => S({ailmentChanceWhileHerald: pct(m[1])}, `受捷影响时冻结、感电与点燃几率 +${m[1]}%`)],
  [/^(\d+)% increased Elemental Damage while affected by a Herald$/, m => S({elementalDamageWhileHeraldPct: pct(m[1])}, `受捷影响时元素伤害 +${m[1]}%`)],
  [/^(\d+)% increased Damage over Time while affected by a Herald$/, m => S({dotWhileHeraldPct: pct(m[1])}, `受捷影响时持续伤害 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Chance of Herald Skills$/, m => S({heraldSkillCritChance: pct(m[1])}, `捷技能暴击率 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier if you dealt a Critical Strike with a Herald Skill Recently$/, m => S({critMultiIfHeraldCritPct: pct(m[1])}, `近期捷技能暴击后暴击倍率 +${m[1]}%`)],
  [/^Minions have (\d+)% increased Movement Speed for each Herald affecting you$/, m => S({minionMovementSpeedPerHeraldPct: pct(m[1])}, `每个影响你的捷使召唤物移动速度 +${m[1]}%`)],
  // --- Cluster notables: curses (enemyCursed combat condition in
  // data/pob-passive-effects.mjs; hexproof pierce is per curse gem id,
  // consumed in skills/curse-gems.mjs against hexproof enemies) ---
  [/^(\d+)% reduced Effect of Curses on you during Effect of any Mana Flask$/, m => S({reducedCurseEffectOnPlayerDuringManaFlaskPct: pct(m[1])}, `魔力药剂生效期间自身受到的诅咒效果 -${m[1]}%`)],
  [/^Regenerate ([\d.]+)% of Energy Shield per second if you've Cursed an Enemy Recently$/, m => S({esRegenIfCursedRecentlyPct: pct(m[1])}, `近期诅咒敌人后每秒回复 ${m[1]}% 能量护盾`)],
  [/^Enemies you Curse take (\d+)% increased Damage$/, m => S({cursedEnemyDamageTakenPct: pct(m[1])}, `被你诅咒的敌人承受伤害 +${m[1]}%`)],
  [/^(\d+)% increased Area of Effect of Curse Aura Skills$/, m => S({curseAuraAreaPct: pct(m[1])}, `诅咒光环范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(Enfeeble|Flammability|Frostbite|Conductivity|Despair|Vulnerability|Punishment|Temporal Chains|Elemental Weakness) can affect Hexproof Enemies$/, m => {
    const gems = {Enfeeble: ['pob-enfeeble', '衰弱'], Flammability: ['pob-flammability', '易燃'],
      Frostbite: ['pob-frostbite', '冻伤'], Conductivity: ['pob-conductivity', '导电'],
      Despair: ['mechanic-curse-abyss', '绝望'], Vulnerability: ['pob-vulnerability', '脆弱'],
      Punishment: ['pob-punishment', '惩罚'], 'Temporal Chains': ['mechanic-curse-chains', '时空锁链'],
      'Elemental Weakness': ['mechanic-curse-frailty', '元素要害']};
    const [id, label] = gems[m[1]];
    return S({[`hexproofPierce:${id}`]: 1}, `${label}可以影响咒术免疫的敌人`);
  }],
  [/^(\d+)% increased Critical Strike Chance against Cursed Enemies$/, m => S({critChanceAgainstCursedPct: pct(m[1])}, `对被诅咒敌人的暴击率 +${m[1]}%`)],
  // Malediction itself is the fixed game debuff (+10% damage taken);
  // only the expired-duration fraction comes from the line.
  [/^Enemies Cursed by you have Malediction if (\d+)% of Curse Duration expired$/, m => S({maledictionCurseExpiredFraction: pct(m[1])}, `诅咒持续时间消逝 ${m[1]}% 后，被你诅咒的敌人获得恶咒`)],
  [/^Enemies you Curse are Unnerved$/, () => S({unnervedOnCurse: 1}, '被你诅咒的敌人被震慑')],
  // Culling Strike threshold is the fixed 10% game rule.
  [/^You have Culling Strike against Cursed Enemies$/, () => S({cullingStrikeAgainstCursed: .1}, '对被诅咒敌人终结')],
  [/^(\d+)% increased Damage with Ignites inflicted on Cursed Enemies$/, m => C({combat: 'enemyCursed'}, {ignitePct: pct(m[1])}, `对被诅咒敌人施加的点燃伤害 +${m[1]}%`)],
  [/^(\d+)% increased Duration of Freezes you inflict on Cursed Enemies$/, m => C({combat: 'enemyCursed'}, {freezeDurationPct: pct(m[1])}, `对被诅咒敌人施加的冻结持续时间 +${m[1]}%`)],
  [/^(\d+)% increased Effect of Shocks you inflict on Cursed Enemies$/, m => C({combat: 'enemyCursed'}, {shockEffectPct: pct(m[1])}, `对被诅咒敌人施加的感电效果 +${m[1]}%`)],
  [/^Recover ([\d.]+)% of Energy Shield when you Kill a Cursed Enemy$/, m => S({esOnCursedKillPct: pct(m[1])}, `击杀被诅咒敌人时回复 ${m[1]}% 能量护盾`)],
  [/^\+(\d+)% to all maximum Elemental Resistances if you have Killed a Cursed Enemy Recently$/, m => S({maxElementalResistanceIfCursedKillPct: pct(m[1])}, `近期击杀被诅咒敌人后所有元素抗性上限 +${m[1]}%`)],
  // --- Cluster notables: minions (consumed in combat/allies.mjs) ---
  [/^Minions have (\d+)% chance to deal Double Damage while they are on Full Life$/, m => S({minionDoubleDamageFullLifeChance: pct(m[1])}, `召唤物满血时 ${m[1]}% 几率造成双倍伤害`)],
  [/^Minions have (\d+)% chance to Ignite$/, m => S({minionIgniteChance: pct(m[1])}, `召唤物点燃几率 +${m[1]}%`)],
  [/^Minions deal (\d+)% increased Damage with Hits and Ailments against Ignited Enemies$/, m => S({minionDamageVsIgnitedPct: pct(m[1])}, `召唤物对点燃敌人的命中与异常伤害 +${m[1]}%`)],
  [/^Minions gain (\d+)% of Physical Damage as Extra Fire Damage$/, m => S({minionExtraPhysFirePct: pct(m[1])}, `召唤物获得物理伤害的 ${m[1]}% 作为额外火焰伤害`)],
  [/^Minions have a (\d+)% chance to Impale on Hit with Attacks$/, m => S({minionImpaleChance: pct(m[1])}, `召唤物攻击命中时 ${m[1]}% 几率穿刺`)],
  [/^Minions created Recently have (\d+)% increased Attack and Cast Speed$/, m => S({minionRecentAttackCastSpeedPct: pct(m[1])}, `近期召唤的召唤物攻击与施法速度 +${m[1]}%`)],
  [/^Minions created Recently have (\d+)% increased Movement Speed$/, m => S({minionRecentMovementSpeedPct: pct(m[1])}, `近期召唤的召唤物移动速度 +${m[1]}%`)],
  [/^Summoned Skeletons have (\d+)% chance to Wither Enemies for (\d+) seconds on Hit$/, m => S({skeletonWitherChance: pct(m[1]), skeletonWitherDuration: Number(m[2])}, `召唤骷髅命中时 ${m[1]}% 几率枯萎敌人 ${m[2]} 秒`)],
  [/^Summoned Skeletons have (\d+)% of Physical Damage Converted to Chaos Damage$/, m => S({skeletonPhysToChaosPct: pct(m[1])}, `召唤骷髅 ${m[1]}% 物理伤害转化为混沌伤害`)],
  [/^Raised Zombies have (\d+)% chance to Taunt Enemies on Hit$/, m => S({zombieTauntChance: pct(m[1])}, `复苏僵尸命中时 ${m[1]}% 几率嘲讽敌人`)],
  [/^(\d+)% increased Damage per Summoned Golem$/, m => S({damagePerGolemPct: pct(m[1])}, `每个召唤魔像使伤害 +${m[1]}%`)],
  [/^\+(\d+) to Maximum Virulence$/, m => S({maxVirulenceBonus: Number(m[1])}, `毒性上限 +${m[1]}`)],
  [/^Summoned Sentinels have (\d+)% increased Cooldown Recovery Rate$/, m => S({sentinelCooldownRecoveryPct: pct(m[1])}, `召唤哨兵冷却恢复 +${m[1]}%`)],
  [/^Minions created Recently cannot be Damaged$/, () => S({minionRecentInvulnerable: 1}, '近期召唤的召唤物无法被伤害')],
  [/^Regenerate ([\d.]+)% of Life per second if a Minion has Died Recently$/, m => S({lifeRegenIfMinionDiedPct: pct(m[1])}, `近期有召唤物死亡时每秒回复 ${m[1]}% 生命`)],
  [/^Minions Recover (\d+)% of Life on Minion Death$/, m => S({minionRecoverOnMinionDeathPct: pct(m[1])}, `召唤物死亡时其他召唤物回复 ${m[1]}% 生命`)],
  [/^Minions Leech ([\d.]+)% of Damage as Life$/, m => S({minionLeechPct: pct(m[1])}, `召唤物偷取 ${m[1]}% 伤害作为生命`)],
  // --- Cluster notables: totems (recent.totemSummon recorded at every
  // totem placement in core/engine.mjs) ---
  [/^(\d+)% increased Attack and Cast Speed if you've summoned a Totem Recently$/, m => S({attackCastSpeedIfTotemSummonedPct: pct(m[1])}, `近期召唤图腾后攻击与施法速度 +${m[1]}%`)],
  [/^(\d+)% increased Totem Damage if you haven't Summoned a Totem in the past (\d+) seconds$/, m => S({totemDamageIfNotSummonedPct: pct(m[1]), totemDamageIfNotSummonedSeconds: Number(m[2])}, `过去 ${m[2]} 秒未召唤图腾时图腾伤害 +${m[1]}%`)],
  [/^Totems gain \+(\d+)% to Chaos Resistance$/, m => S({totemChaosResistance: pct(m[1])}, `图腾混沌抗性 +${m[1]}%`)],
  [/^Totems Hinder Enemies near them when Summoned$/, () => S({hinderOnTotemSummon: 1}, '召唤图腾时阻碍附近敌人')],
  [/^You have Onslaught if you've Summoned a Totem Recently$/, () => S({onslaughtIfTotemSummoned: 1}, '近期召唤图腾时获得猛攻')],
  [/^Totems' Action Speed cannot be modified to below Base Value$/, () => S({totemActionSpeedFloor: 1}, '图腾行动速度不能降至基础值以下')],
  [/^Totems Regenerate ([\d.]+)% of Life per second$/, m => S({totemRegenPct: pct(m[1])}, `图腾每秒回复 ${m[1]}% 生命`)],
  [/^Gain Arcane Surge when you Summon a Totem$/, () => S({arcaneSurgeOnTotemSummon: 1}, '召唤图腾时获得奥术涌动')],
  [/^Spells cast by Totems deal (\d+)% increased Damage$/, m => S({totemSpellDamagePct: pct(m[1])}, `图腾施放的法术伤害 +${m[1]}%`)],
  // --- Cluster notables: brands ---
  [/^Brand Recall has (\d+)% increased Cooldown Recovery Rate per Brand, up to a maximum of (\d+)%$/, m => S({brandRecallCooldownRecoveryPerBrandPct: pct(m[1]), brandRecallCooldownRecoveryCapPct: pct(m[2])}, `每个烙印使烙印召回冷却恢复 +${m[1]}%，上限 ${m[2]}%`)],
  [/^Skills which create Brands have (\d+)% chance to create an additional Brand$/, m => S({additionalBrandChance: pct(m[1])}, `创造烙印的技能 ${m[1]}% 几率额外创造一个烙印`)],
  [/^Brands have (\d+)% increased Area of Effect if 50% of Attached Duration expired$/, m => S({brandAreaAfterHalfPct: pct(m[1])}, `烙印附着持续时间消逝一半后范围 +${m[1]}%`)],
  // --- Cluster notables: ailments / misc (engine channels in engine.mjs,
  // defense.mjs, survival.mjs; magnitudes parsed, never approximated) ---
  [/^(\d+)% increased Attack Damage per 75 Armour or Evasion Rating on Shield$/, m => S({attackPctPerShieldDefence: pct(m[1])}, `盾牌每 75 点护甲或闪避值使攻击伤害 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier per 10 Maximum Energy Shield on Shield$/, m => S({critMultiPerShieldEs: pct(m[1])}, `盾牌每 10 点能量护盾使暴击倍率 +${m[1]}%`)],
  [/^\+(\d+)% Chance to Block Spell Damage while at Maximum Power Charges$/, m => C({maxCharge: 'power'}, {spellBlock: pct(m[1])}, `暴击球满时法术格挡率 +${m[1]}%`)],
  [/^\+(\d+)% Chance to Block Attack Damage while at Maximum Endurance Charges$/, m => C({maxCharge: 'endurance'}, {block: pct(m[1])}, `耐力球满时攻击格挡率 +${m[1]}%`)],
  [/^(\d+)% increased Effect of Impales inflicted by Hits that also inflict Bleeding$/, m => S({impaleEffectIfBleedingHit: pct(m[1])}, `同时施加流血的命中所施加穿刺效果 +${m[1]}%`)],
  [/^Your Critical Strikes have a (\d+)% chance to deal Double Damage$/, m => S({critDoubleDamageChance: pct(m[1])}, `暴击时 ${m[1]}% 几率造成双倍伤害`)],
  [/^(\d+)% chance to gain Unholy Might for (\d+) seconds on Critical Strike$/, m => S({unholyMightOnCritChance: pct(m[1]), unholyMightDuration: Number(m[2])}, `暴击时 ${m[1]}% 几率获得邪恶之力 ${m[2]} 秒`)],
  [/^\+(\d+)% to Critical Strike Multiplier if you've taken a Savage Hit Recently$/, m => C({recent: 'savageHit'}, {critMulti: pct(m[1])}, `近期承受重创后暴击倍率 +${m[1]}%`)],
  [/^\+(\d+)% to Damage over Time Multiplier for Ignite from Critical Strikes$/, m => S({igniteDotMultiplierFromCrit: pct(m[1])}, `暴击施加点燃的持续伤害加成 +${m[1]}%`)],
  [/^(\d+)% increased Effect of non-Damaging Ailments you inflict with Critical Strikes$/, m => S({nonDamagingAilmentEffectFromCrit: pct(m[1])}, `暴击施加的非伤害型异常效果 +${m[1]}%`)],
  [/^(\d+)% increased Area of Effect if you've Killed at least 5 Enemies Recently$/, m => C({combat: 'killedFiveRecently'}, {areaOfEffectPct: pct(m[1])}, `近期击杀至少 5 个敌人后作用范围 +${m[1]}%`)],
  [/^(\d+)% increased Area of Effect per Power Charge, up to a maximum of (\d+)%$/, m => C({perCharge: 'power', capPct: pct(m[2])}, {areaOfEffectPct: pct(m[1])}, `每颗暴击球使作用范围 +${m[1]}%，上限 ${m[2]}%`)],
  [/^Melee Hits with Maces, Sceptres or Staves Fortify for (\d+) seconds$/, m => S({fortifyOnMeleeHitMaceSceptreStaff: Number(m[1])}, `锤、权杖或长杖近战命中时获得护体 ${m[1]} 秒`)],
  [/^(\d+)% increased Area of Effect per second you've been stationary, up to a maximum of (\d+)%$/, m => S({areaPerStationarySecondPct: pct(m[1]), areaPerStationaryCapPct: pct(m[2])}, `静止每秒作用范围 +${m[1]}%，上限 ${m[2]}%`)],
  [/^(\d+)% chance to gain a Power Charge on Non-Critical Strike with a Claw or Dagger$/, m => S({powerChargeOnNonCritClawDagger: pct(m[1])}, `爪或匕首非暴击命中时 ${m[1]}% 几率获得暴击球`)],
  [/^Enemies Poisoned by you cannot Regenerate Life$/, () => S({poisonedEnemyNoRegen: 1}, '被你毒化的敌人无法回复生命')],
  [/^Enemies Killed with Wand Hits have a (\d+)% chance to Explode, dealing a quarter of their Life as Chaos Damage$/, m => S({explodeOnWandKillChance: pct(m[1]), explodeOnWandKillLifePct: .25}, `魔杖命中击杀的敌人 ${m[1]}% 几率爆炸，造成其生命四分之一的混沌伤害`)],
  [/^(\d+)% increased Attack Speed if you have at least (\d+) Strength$/, m => S({attackSpeedIfStrength: pct(m[1]), attackSpeedStrengthThreshold: Number(m[2])}, `力量至少 ${m[2]} 时攻击速度 +${m[1]}%`)],
  [/^(\d+)% increased Damage with Hits and Ailments against Unique Enemies$/, m => C({combat: 'enemyUnique'}, {damagePct: pct(m[1])}, `对传奇敌人的命中与异常伤害 +${m[1]}%`)],
  [/^(\d+)% increased Attack Speed if you've Hit with your Main Hand Weapon Recently$/, m => C({recent: 'mainHandHit'}, {attackSpeed: pct(m[1])}, `近期主手武器命中后攻击速度 +${m[1]}%`)],
  [/^(\d+)% increased Movement Speed if you've Hit with your Off Hand Weapon Recently$/, m => C({recent: 'offHandHit'}, {movementSpeed: pct(m[1])}, `近期副手武器命中后移动速度 +${m[1]}%`)],
  [/^(\d+)% increased Damage if you've used a Travel Skill Recently$/, m => C({recent: 'movement'}, {damagePct: pct(m[1])}, `近期使用旅行技能后伤害 +${m[1]}%`)],
  [/^(\d+)% increased Main Hand Attack Damage while wielding two different Weapon Types$/, m => C({differentWeaponTypes: true}, {mainHandAttackPct: pct(m[1])}, `持两种不同武器时主手攻击伤害 +${m[1]}%`)],
  [/^(\d+)% increased Off Hand Attack Speed while wielding two different Weapon Types$/, m => C({differentWeaponTypes: true}, {offHandAttackSpeed: pct(m[1])}, `持两种不同武器时副手攻击速度 +${m[1]}%`)],
  [/^(\d+)% increased Attack Damage against Maimed Enemies$/, m => C({tags: ['攻击'], combat: 'enemyMaimed'}, {attackPct: pct(m[1])}, `对瘫痪敌人的攻击伤害 +${m[1]}%`)],
  [/^Attacks have (\d+)% chance to Maim on Hit$/, m => C({tags: ['攻击']}, {maimChance: pct(m[1])}, `攻击命中 ${m[1]}% 几率瘫痪敌人`)],
  [/^Enemies Killed with Attack Hits have a (\d+)% chance to Explode, dealing a tenth of their Life as Physical Damage$/, m => S({explodeOnAttackKillChance: pct(m[1]), explodeOnAttackKillLifePct: .1}, `攻击命中击杀的敌人 ${m[1]}% 几率爆炸，造成其生命十分之一的物理伤害`)],
  [/^\+(\d+)% Chance to Block Spell Damage if you've Cast a Spell Recently$/, m => C({recent: 'castSpell'}, {spellBlock: pct(m[1])}, `近期施放法术后法术格挡率 +${m[1]}%`)],
  [/^(\d+)% chance to gain Arcane Surge when you Hit a Unique enemy$/, m => S({arcaneSurgeOnUniqueHitChance: pct(m[1])}, `命中传奇敌人时 ${m[1]}% 几率获得奥术涌动`)],
  [/^(\d+)% chance to Hinder Enemies on Hit with Spells$/, m => C({tags: ['法术']}, {hinderChance: pct(m[1])}, `法术命中 ${m[1]}% 几率阻碍敌人`)],
  [/^(\d+)% increased Damage while Leeching Energy Shield$/, m => C({combat: 'leechingEnergyShield'}, {damagePct: pct(m[1])}, `偷取能量护盾期间伤害 +${m[1]}%`)],
  [/^(\d+)% increased Attack and Cast Speed while Leeching Energy Shield$/, m => C({combat: 'leechingEnergyShield'}, {attackSpeed: pct(m[1]), castSpeed: pct(m[1])}, `偷取能量护盾期间攻击与施法速度 +${m[1]}%`)],
  [/^(\d+)% increased Elemental Damage if you've Chilled an Enemy Recently$/, m => C({recent: 'chillEnemy'}, {elementalDamagePct: pct(m[1])}, `近期冰缓敌人后元素伤害 +${m[1]}%`)],
  [/^(Cold|Fire|Lightning) Skills have a (\d+)% chance to apply (Cold|Fire|Lightning) Exposure on Hit$/, m => C({tags: [{Cold: '冰霜', Fire: '火焰', Lightning: '闪电'}[m[1]]]}, {[`${m[3].toLowerCase()}ExposureChance`]: pct(m[2])}, `${{Cold: '冰霜', Fire: '火焰', Lightning: '闪电'}[m[1]]}技能命中 ${m[2]}% 几率施加${{Cold: '冰霜', Fire: '火焰', Lightning: '闪电'}[m[3]]}曝露`)],
  [/^(\d+)% chance to Blind nearby Enemies when you use an Elemental Skill$/, m => S({blindOnElementalSkillChance: pct(m[1])}, `使用元素技能时 ${m[1]}% 几率致盲附近敌人`)],
  [/^Nearby Enemies have Fire Exposure$/, () => S({nearbyFireExposure: 1}, '附近敌人受到火焰曝露')],
  [/^(\d+)% chance to create a Smoke Cloud on Kill$/, m => S({smokeCloudOnKillChance: pct(m[1])}, `击杀时 ${m[1]}% 几率创造烟雾云`)],
  [/^Ignited Enemies Killed by your Hits are destroyed$/, () => S({destroyIgnitedOnHitKill: 1}, '被你的命中击杀的点燃敌人被摧毁')],
  [/^Gain (\d+)% of Lightning Damage as Extra Cold Damage against Chilled Enemies$/, m => C({combat: 'enemyChilled'}, {extraLightningCold: pct(m[1])}, `对冰缓敌人获得闪电伤害的 ${m[1]}% 作为额外冰霜伤害`)],
  [/^Lightning Damage with Non-Critical Strikes is Lucky$/, () => S({lightningLuckyNonCrit: 1}, '非暴击的闪电伤害幸运')],
  [/^(\d+)% increased Cold Damage per 25 (Dexterity|Intelligence|Strength)$/, m => S({[`coldPctPer25${m[2]}`]: pct(m[1])}, `每 25 点${{Dexterity: '敏捷', Intelligence: '智慧', Strength: '力量'}[m[2]]}使冰霜伤害 +${m[1]}%`)],
  [/^Recover (\d+)% of Life on Killing a Chilled Enemy$/, m => S({lifeOnChilledKillPct: pct(m[1])}, `击杀冰缓敌人时回复 ${m[1]}% 生命`)],
  [/^Chaos Spells have (\d+)% chance to Hinder Enemies on Hit$/, m => C({tags: ['法术', '混沌']}, {hinderChance: pct(m[1])}, `混沌法术命中 ${m[1]}% 几率阻碍敌人`)],
  [/^Enemies Hindered by you take (\d+)% increased Chaos Damage$/, m => S({hinderedChaosDamageTakenPct: pct(m[1])}, `被你阻碍的敌人承受的混沌伤害 +${m[1]}%`)],
  [/^Enemies you Kill have a (\d+)% chance to Explode, dealing a quarter of their maximum Life as Chaos Damage$/, m => S({explodeOnKillChance: pct(m[1]), explodeOnKillLifePct: .25}, `你击杀的敌人 ${m[1]}% 几率爆炸，造成其最大生命四分之一的混沌伤害`)],
  [/^(\d+)% increased Chaos Damage per 100 maximum Mana, up to a maximum of (\d+)%$/, m => S({chaosPctPer100Mana: pct(m[1]), chaosPctPer100ManaCap: pct(m[2])}, `每 100 最大魔力使混沌伤害 +${m[1]}%，上限 ${m[2]}%`)],
  [/^Enemies Ignited by you have -(\d+)% to Fire Resistance$/, m => S({enemyFireResistanceIfIgnited: -pct(m[1])}, `被你点燃的敌人火焰抗性 -${m[1]}%`)],
  [/^Cannot be Chilled while Burning$/, () => S({cannotChillWhileBurning: 1}, '燃烧时无法被冰缓')],
  [/^(\d+)% chance to Cover Enemies in Ash on Hit while you are Burning$/, m => S({ashOnHitWhileBurningChance: pct(m[1])}, `燃烧时命中 ${m[1]}% 几率使敌人被灰烬覆盖`)],
  [/^(\d+)% increased Damage with Bleeding you inflict on Maimed Enemies$/, m => S({bleedDamageVsMaimedPct: pct(m[1])}, `对瘫痪敌人施加的流血伤害 +${m[1]}%`)],
  [/^\+(\d+)% to Physical Damage over Time Multiplier if you've Spent Life Recently$/, m => C({recent: 'spentLife'}, {physicalDotMultiplier: pct(m[1])}, `近期消耗生命后物理持续伤害加成 +${m[1]}%`)],
  [/^Poisons you inflict on non-Poisoned Enemies deal (\d+)% increased Damage$/, m => S({poisonDamageVsNonPoisonedPct: pct(m[1])}, `对未中毒敌人施加的中毒伤害 +${m[1]}%`)],
  [/^\+(\d+)% to Damage over Time Multiplier for Bleeding you inflict on Poisoned Enemies$/, m => S({bleedDotMultiplierVsPoisoned: pct(m[1])}, `对中毒敌人施加流血的持续伤害加成 +${m[1]}%`)],
  [/^\+(\d+)% to Damage over Time Multiplier for Poison you inflict on Bleeding Enemies$/, m => S({poisonDotMultiplierVsBleeding: pct(m[1])}, `对流血敌人施加中毒的持续伤害加成 +${m[1]}%`)],
  [/^(\d+)% chance to inflict Withered for two seconds on Hit if there are (\d+) or fewer Withered Debuffs on Enemy$/, m => S({witherOnHitChance: pct(m[1]), witherOnHitMaxStacks: Number(m[2])}, `敌人枯萎层数不超过 ${m[2]} 时，命中 ${m[1]}% 几率施加枯萎 2 秒`)],
  [/^Regenerate (\d+)% of Energy Shield per second if you've Killed an Enemy Recently$/, m => C({recent: 'kill'}, {esRegenPct: pct(m[1])}, `近期击杀敌人后每秒回复 ${m[1]}% 能量护盾`)],
  [/^(\d+)% increased Damage with Hits and Ailments against Enemies affected by Ailments$/, m => C({combat: 'enemyAilmented'}, {damagePct: pct(m[1])}, `对受异常状态影响敌人的命中与异常伤害 +${m[1]}%`)],
  [/^Nearby Enemies are Chilled$/, () => S({nearbyChilled: 1}, '附近敌人被冰缓')],
  [/^(\d+)% chance to gain a Power Charge when you Shock a Chilled Enemy$/, m => S({powerChargeOnShockChilled: pct(m[1])}, `感电冰缓敌人时 ${m[1]}% 几率获得暴击球`)],
  [/^(\d+)% increased Cold Damage with Hits against Shocked Enemies$/, m => C({combat: 'enemyShocked'}, {coldPct: pct(m[1])}, `对感电敌人的冰霜命中伤害 +${m[1]}%`)],
  [/^(\d+)% increased Lightning Damage with Hits against Chilled Enemies$/, m => C({combat: 'enemyChilled'}, {lightningPct: pct(m[1])}, `对冰缓敌人的闪电命中伤害 +${m[1]}%`)],
  [/^\+(\d+) Armour per 10 Unreserved Maximum Mana$/, m => S({armorPer10UnreservedMana: Number(m[1])}, `每 10 点未保留最大魔力使护甲 +${m[1]}`)],
  [/^Regenerate ([\d.]+)% of Energy Shield per second while stationary$/, m => S({esRegenPct: pct(m[1])}, `静止时每秒回复 ${m[1]}% 能量护盾`)],
  [/^Gain (\d+)% of Maximum Mana as Extra Maximum Energy Shield$/, m => S({manaAsExtraES: pct(m[1])}, `按最大魔力的 ${m[1]}% 额外获得能量护盾上限`)],
  [/^Gain (\d+)% of Maximum Life as Extra Armour$/, m => S({lifeAsExtraArmour: pct(m[1])}, `按最大生命的 ${m[1]}% 额外获得护甲`)],
  [/^(\d+)% chance to Defend with 200% of Armour$/, m => S({defendDoubleArmourChance: pct(m[1])}, `${m[1]}% 几率以 200% 护甲防御`)],
  [/^Gain 1 Endurance Charge every second if you've been Hit Recently$/, () => S({enduranceChargePerSecondIfHitRecently: 1}, '近期被命中后每秒获得 1 颗耐力球')],
  [/^Regenerate ([\d.]+)% of Energy Shield per second$/, m => S({esRegenPct: pct(m[1])}, `每秒回复 ${m[1]}% 能量护盾`)],
  [/^(\d+)% chance to gain Elusive on Kill$/, m => S({elusiveOnKillChance: pct(m[1])}, `击杀时 ${m[1]}% 几率获得灵巧`)],
  [/^You cannot be (Ignited|Frozen|Shocked) if you've been (Ignited|Frozen|Shocked) Recently$/, m => S({[`cannot${m[1]}IfRecently`]: 1}, `近期被${{Ignited: '点燃', Frozen: '冻结', Shocked: '感电'}[m[1]]}后无法再次被${{Ignited: '点燃', Frozen: '冻结', Shocked: '感电'}[m[1]]}`)],
  // --- Cluster keystones (deep mechanics) ---
  [/^Every second, Consume a nearby Corpse to Recover (\d+)% of Life and Mana$/, m => S({discipleOfKitava: 1, corpseConsumeRecoverPct: pct(m[1])}, `每秒消耗一具附近灵柩，回复 ${m[1]}% 生命与魔力`)],
  [/^(\d+)% more Damage taken if you haven't Consumed a Corpse Recently$/, m => S({damageTakenMoreIfNoCorpseConsumed: pct(m[1])}, `近期未消耗灵柩时承受伤害总增 ${m[1]}%`)],
  [/^You can only have one Herald$/, () => S({loneMessenger: 1}, '只能拥有一个捷')],
  [/^(\d+)% more Effect of Herald Buffs on you$/, m => S({heraldBuffEffectMorePct: pct(m[1])}, `捷增益效果总增 ${m[1]}%`)],
  [/^(\d+)% more Damage with Hits from Herald Skills$/, m => S({heraldHitDamageMorePct: pct(m[1])}, `捷技能命中伤害总增 ${m[1]}%`)],
  [/^(\d+)% more Damage Over Time with Herald Skills$/, m => S({heraldDotDamageMorePct: pct(m[1])}, `捷技能持续伤害总增 ${m[1]}%`)],
  [/^Minions from Herald Skills deal (\d+)% more Damage$/, m => S({heraldMinionDamageMorePct: pct(m[1])}, `捷技能召唤物伤害总增 ${m[1]}%`)],
  [/^Your Aura Skills are Disabled$/, () => S({auraSkillsDisabled: 1}, '你的光环技能被禁用')],
  [/^Gain (\d+) Grasping Vines each second while stationary$/, m => S({graspingVinesPerSecond: Number(m[1])}, `静止时每秒获得 ${m[1]} 层缠绕藤蔓`)],
  [/^(\d+)% chance to deal Double Damage per Grasping Vine$/, m => S({doubleDamageChancePerVine: pct(m[1])}, `每层缠绕藤蔓使双倍伤害几率 +${m[1]}%`)],
  [/^(\d+)% less Damage taken per Grasping Vine$/, m => S({lessDamageTakenPerVine: pct(m[1])}, `每层缠绕藤蔓使承受伤害总降 ${m[1]}%`)],
  [/^Cannot Ignite, Chill, Freeze or Shock$/, () => S({secretsOfSuffering: 1}, '无法点燃、冰缓、冻结或感电')],
  [/^Critical Strikes inflict Scorch, Brittle and Sapped$/, () => S({critInflictsAltAilments: 1}, '暴击施加炙灼、脆弱与衰竭')],
  [/^Attack Projectiles always inflict Bleeding and Maim, and Knock Back Enemies$/, () => S({kineticism: 1}, '攻击投射物总是施加流血与瘫痪，并击退敌人')],
  [/^\+(\d+)% to all Elemental Resistances and maximum Elemental Resistances while affected by a Non-Vaal Guard Skill$/, m => S({guardResistances: pct(m[1])}, `受非瓦尔守卫技能影响时元素抗性与上限 +${m[1]}%`)],
  [/^(\d+)% additional Physical Damage Reduction while affected by a Non-Vaal Guard Skill$/, m => S({guardPhysicalReduction: pct(m[1])}, `受非瓦尔守卫技能影响时额外物理减伤 ${m[1]}%`)],
  [/^(\d+)% more Damage taken if a Non-Vaal Guard Buff was lost Recently$/, m => S({damageTakenMoreIfGuardLost: pct(m[1])}, `近期失去非瓦尔守卫增益时承受伤害总增 ${m[1]}%`)],
  [/^You count as Dual Wielding while you are Unencumbered$/, () => S({hollowPalm: 1}, '无负重时视为双持')],
  [/^(\d+)% more Attack Speed with Melee Skills while you are Unencumbered$/, m => S({hollowPalmMeleeSpeedMore: pct(m[1])}, `无负重时近战攻击速度总增 ${m[1]}%`)],
  [/^Adds (\d+) to (\d+) Attack Physical Damage to Melee Skills per 10 Dexterity while you are Unencumbered$/, m => S({hollowPalmPhysMinPer10Dex: Number(m[1]), hollowPalmPhysMaxPer10Dex: Number(m[2])}, `无负重时每 10 点敏捷使近战攻击附加 ${m[1]} 至 ${m[2]} 物理伤害`)],
  // --- Cluster notables: channelling duration gates (engine tracks
  // continuous channelling seconds in core/engine.mjs tickChannelling) ---
  [/^(\d+)% chance to gain an Endurance Charge each second while Channelling$/, m => S({enduranceChargeChancePerSecondWhileChannelling: pct(m[1])}, `引导时每秒有 ${m[1]}% 几率获得一颗耐力球`)],
  [/^\+(\d+)% to Critical Strike Multiplier if you've been Channelling for at least (\d+) seconds?$/, m => S({critMultiIfChannellingPct: pct(m[1]), critMultiChannellingSeconds: Number(m[2])}, `引导至少 ${m[2]} 秒后暴击倍率 +${m[1]}%`)],
  [/^Remove a Curse after Channelling for (\d+) seconds?$/, m => S({removeCurseAfterChannellingSeconds: Number(m[1])}, `引导 ${m[1]} 秒后移除一个诅咒`)],
  [/^Gain Arcane Surge after Channelling for (\d+) seconds?$/, m => S({arcaneSurgeAfterChannellingSeconds: Number(m[1])}, `引导 ${m[1]} 秒后获得奥术涌动`)],
  // --- Cluster notables: flasks (on-use hooks in core/engine.mjs
  // onFlaskUse; Alchemist's Genius is the fixed game buff: 20% increased
  // flask charges gained and 10% increased flask effect for 4 seconds) ---
  [/^Gain Alchemist's Genius when you use a Flask$/, () => S({alchemistGeniusOnFlaskUse: 1}, '使用药剂时获得炼金天才（药剂充能获取 +20%、药剂效果 +10%，持续 4 秒）')],
  [/^(\d+)% increased Movement Speed while under no Flask Effects$/, m => S({movementSpeedNoFlaskEffectPct: pct(m[1])}, `不受药剂效果影响时移动速度 +${m[1]}%`)],
  [/^Remove Bleeding when you use a Life Flask$/, () => S({removeBleedingOnLifeFlask: 1}, '使用生命药剂时移除流血')],
  [/^(\d+)% reduced Effect of Non-Damaging Ailments on you during Effect of any Life Flask$/, m => S({reducedNonDamagingAilmentEffectDuringLifeFlaskPct: pct(m[1])}, `生命药剂生效期间自身受到的非伤害型异常效果 -${m[1]}%`)],
  [/^(\d+)% chance to gain a Power Charge when you use a Mana Flask$/, m => S({powerChargeChanceOnManaFlask: pct(m[1])}, `使用魔力药剂时 ${m[1]}% 几率获得一颗暴击球`)],
  // --- Cluster notables: taunted enemies / intensity / seals ---
  [/^(\d+)% increased Critical Strike Chance against Taunted Enemies$/, m => C({combat: 'enemyTaunted'}, {critChancePct: pct(m[1])}, `对被嘲讽敌人的暴击率 +${m[1]}%`)],
  [/^\+(\d+)% to Critical Strike Multiplier against Taunted Enemies$/, m => C({combat: 'enemyTaunted'}, {critMulti: pct(m[1])}, `对被嘲讽敌人的暴击倍率 +${m[1]}%`)],
  [/^Spells which can gain Intensity have \+(\d+) to maximum Intensity$/, m => S({maxIntensityBonus: Number(m[1])}, `可获得强度的法术强度上限 +${m[1]}`)],
  [/^Skills Supported by Unleash have (\d+)% increased Seal gain frequency$/, m => S({sealGainFrequencyPct: pct(m[1])}, `释放辅助的技能印记获取频率 +${m[1]}%`)],
  // --- Cluster notables: defence vs DoT / impale / moving / ground ---
  [/^\+(\d+)% Chaos Resistance against Damage Over Time$/, m => S({chaosResistanceAgainstDotPct: pct(m[1])}, `对持续伤害的混沌抗性 +${m[1]}%`)],
  [/^(\d+)% chance to Avoid being Impaled$/, m => S({impaleAvoidance: pct(m[1])}, `${m[1]}% 几率避免被穿刺`)],
  // No movement model in this idle game: user decision 2026-12-26 is to
  // judge "while moving" as "in combat" and annotate it as such.
  [/^\+(\d+)% chance to Suppress Spell Damage while moving$/, m => S({suppressionWhileMovingPct: pct(m[1])}, `移动时法术伤害压制几率 +${m[1]}%（无移动概念，战斗中生效）`)],
  [/^Unaffected by (Burning|Chilled|Shocked) Ground$/, m => S({[`unaffectedBy${m[1]}Ground`]: 1}, `不受${{Burning: '燃烧', Chilled: '冰缓', Shocked: '感电'}[m[1]]}地面影响`)],
  // --- Cluster keystones: projectile topology / fishing ---
  [/^Projectiles cannot Pierce, Fork or Chain$/, () => S({projectilesCannotPierceForkChain: 1}, '投射物无法穿透、分叉或连锁')],
  // No fishing system exists; the stat is recorded and shown, annotated,
  // and grants nothing until such a system exists (user decision).
  [/^(\d+)% increased Fishing Line Strength$/, m => S({fishingLineStrengthPct: pct(m[1])}, `钓鱼线强度 +${m[1]}%（无钓鱼系统，暂无实际效果）`)],

  // --- 3.19 wording variants (tree rollback): same mechanics, older text ---
  [/^(\d+)% increased Global Accuracy Rating$/, m => S({accuracyPct: pct(m[1])}, `命中值 +${m[1]}%`)],
  [/^(\d+)% increased Critical Strike Chance for Spells$/, m => C({tags: ['法术']}, {critChancePct: pct(m[1])}, `法术暴击几率 +${m[1]}%`)],
  [/^(\d+)% increased Global Critical Strike Chance while wielding a Staff$/, m => C({weapons: ['staff']}, {critChancePct: pct(m[1])}, `持长杖时全域暴击几率 +${m[1]}%`)],
  [/^\+(\d+)% to Global Critical Strike Multiplier while wielding a Staff$/, m => C({weapons: ['staff']}, {critMulti: pct(m[1])}, `持长杖时全域暴击倍率 +${m[1]}%`)],
  [/^(\d+)% increased Critical Strike Chance against Marked Enemy$/, m => S({critChanceVsMarkedPct: pct(m[1])}, `对被印记敌人暴击几率 +${m[1]}%（暂无实际效果：印记目标与主目标同一结算，待接）`)],
  [/^(\d+)% increased Critical Strike Chance against Enemies on Full Life$/, m => C({combat: 'enemyFullLife'}, {critChancePct: pct(m[1])}, `对满血敌人暴击几率 +${m[1]}%`)],
  [/^\+(\d+) Life gained on Kill$/, m => S({lifeOnKill: Number(m[1])}, `击杀回复 ${m[1]} 生命`)],
  [/^\+(\d+) Mana gained on Kill$/, m => S({manaOnKill: Number(m[1])}, `击杀回复 ${m[1]} 魔力`)],
  [/^\+(\d+) Energy Shield gained on Kill$/, m => S({esOnKill: Number(m[1])}, `击杀回复 ${m[1]} 能量护盾`)],
  [/^\+(\d+) Life gained for each Enemy hit by your Attacks$/, m => S({lifeOnHit: Number(m[1])}, `攻击命中回复 ${m[1]} 生命`)],
  [/^\+(\d+) Mana gained for each Enemy hit by your Attacks$/, m => S({attackManaOnHit: Number(m[1])}, `攻击命中回复 ${m[1]} 魔力`)],
  [/^Gain (\d+) Mana per Enemy Hit by Attacks if you've used a Mana Flask in the past 10 seconds$/, m => S({manaOnHitIfManaFlaskRecent: Number(m[1])}, `近 10 秒用过魔力药剂时攻击命中回复 ${m[1]} 魔力（暂无实际效果：待接药剂近期条件）`)],
  [/^(\d+)% reduced Mana Cost of Skills$/, m => S({manaDiscount: pct(m[1])}, `技能魔力消耗 -${m[1]}%`)],
  [/^(\d+)% reduced Cost of Skills$/, m => S({manaDiscount: pct(m[1])}, `技能消耗 -${m[1]}%`)],
  [/^(\d+)% reduced Mana Cost of Link Skills$/, m => S({linkCostEfficiency: pct(m[1]) / (1 - pct(m[1]))}, `连接技能魔力消耗 -${m[1]}%`)],
  [/^(\d+)% reduced Mana Cost of Skills while on Full Energy Shield$/, m => C({combat: 'playerFullEnergyShield'}, {manaDiscount: pct(m[1])}, `满能量护盾时技能魔力消耗 -${m[1]}%`)],
  [/^(\d+)% reduced Life Cost of Skills$/, m => S({lifeCostLessPct: pct(m[1])}, `技能生命消耗 -${m[1]}%（暂无实际效果：生命代付无折扣通道）`)],
  [/^(\d+)% increased Damage with Skills that Cost Life$/, m => S({damageWithLifeCostPct: pct(m[1])}, `消耗生命的技能伤害 +${m[1]}%（暂无实际效果：待接生命消耗技能判定）`)],
  [/^Recover (\d+)% of Life on Kill if you've Spent Life Recently$/, m => S({lifeOnKillIfSpentLifePct: pct(m[1])}, `近期消耗过生命时击杀回复 ${m[1]}% 生命（暂无实际效果：待接近期条件）`)],
  [/^(\d+)% increased Onslaught Effect$/, m => S({onslaughtEffectPct: pct(m[1])}, `猛攻效果 +${m[1]}%`)],
  [/^(\d+)% increased Damage with Hits and Ailments against Cursed Enemies$/, m => C({combat: 'enemyCursed'}, {damagePct: pct(m[1])}, `对被诅咒敌人击中与异常伤害 +${m[1]}%`)],
  [/^(\d+)% increased Attack Damage against Bleeding Enemies$/, m => C({combat: 'enemyBleeding', tags: ['攻击']}, {attackPct: pct(m[1])}, `对流血敌人攻击伤害 +${m[1]}%`)],
  [/^Your Linked targets deal (\d+)% increased Damage$/, m => S({linkTargetDamagePct: pct(m[1])}, `连接目标伤害 +${m[1]}%（暂无实际效果：连接目标伤害未单独结算）`)],
  [/^Overwhelm (\d+)% Physical Damage Reduction$/, m => S({overwhelmPct: pct(m[1])}, `压倒 ${m[1]}% 物理减伤（暂无实际效果：敌人无固有物理减伤）`)],
  [/^Impale Damage dealt to Enemies Impaled by you Overwhelms (\d+)% Physical Damage Reduction$/, m => S({impaleOverwhelmPct: pct(m[1])}, `穿刺伤害压倒 ${m[1]}% 物理减伤（暂无实际效果：敌人无固有物理减伤）`)],
  [/^Damage with Weapons Penetrates (\d+)% Elemental Resistance$/, m => C({tags: ['攻击']}, {elementalPenetration: pct(m[1])}, `武器伤害穿透 ${m[1]}% 元素抗性`)],
  [/^(\d+)% chance to Avoid interruption from Stuns while Casting$/, m => S({castingStunAvoidance: pct(m[1])}, `施法时 ${m[1]}% 几率避免被晕眩打断`)],
  [/^(\d+)% reduced Stun Duration on you$/, m => S({stunDurationOnYouLessPct: pct(m[1])}, `自身晕眩持续时间 -${m[1]}%（暂无实际效果：玩家无晕眩持续结算）`)],
  [/^\+(\d+) to Melee Strike Range$/, m => S({meleeStrikeRange: Number(m[1])}, `近战打击范围 +${m[1]}（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^\+(\d+) to Melee Strike Range with Swords$/, m => S({meleeStrikeRangeSword: Number(m[1])}, `持剑近战打击范围 +${m[1]}（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^\+(\d+) to Melee Strike Range while Holding a Shield$/, m => S({meleeStrikeRangeShield: Number(m[1])}, `持盾近战打击范围 +${m[1]}（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^\+(\d+) to Melee Strike Range while at least 5 Enemies are Nearby$/, m => S({meleeStrikeRangeNearby: Number(m[1])}, `附近至少 5 个敌人时近战打击范围 +${m[1]}（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% increased Melee Splash Area of Effect$/, m => S({meleeSplashAreaPct: pct(m[1])}, `近战溅射范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Strike Skills target (\d+) additional nearby Enemy$/, m => S({strikeAdditionalTargets: Number(m[1])}, `打击技能额外打击 ${m[1]} 个附近敌人（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  // Doom has no settlement channel (see Doomsday): recorded, annotated.
  [/^Hexes you inflict have \+(\d+) Doom$/, m => S({hexDoomBonus: Number(m[1])}, `你施加的咒术末日值 +${m[1]}（暂无实际效果：无末日值结算）`)],
  [/^Hexes you inflict have \+(\d+) to maximum Doom$/, m => S({maxDoomBonus: Number(m[1])}, `咒术最大末日值 +${m[1]}（暂无实际效果：无末日值结算）`)],
  [/^\+(\d+) to maximum Doom$/, m => S({maxDoomBonus: Number(m[1])}, `最大末日值 +${m[1]}（暂无实际效果：无末日值结算）`)],
  [/^Hexes have (\d+)% increased Doom gain rate$/, m => S({doomGainRatePct: pct(m[1])}, `咒术末日值获取速度 +${m[1]}%（暂无实际效果：无末日值结算）`)],
  [/^Hex Skills have (\d+)% increased Skill Effect Duration$/, m => S({curseDurationPct: pct(m[1])}, `咒术技能效果持续时间 +${m[1]}%`)],
  [/^(\d+)% chance to Avoid Elemental Ailments while holding a Shield$/, m => C({shield: true}, {ailmentAvoidance: pct(m[1])}, `持盾时 ${m[1]}% 几率避免元素异常`)],
  [/^(\d+)% chance to Avoid being Stunned while holding a Shield$/, m => C({shield: true}, {stunAvoidance: pct(m[1])}, `持盾时 ${m[1]}% 几率避免被晕眩`)],
  [/^Regenerate (\d+)% of Life per second if you've Hit a Cursed Enemy Recently$/, m => S({lifeRegenIfHitCursedPct: pct(m[1])}, `近期命中被诅咒敌人时每秒回复 ${m[1]}% 生命（暂无实际效果：待接近期条件）`)],
  [/^(\d+)% chance to gain an Endurance Charge when you Stun an Enemy with a Melee Hit$/, m => S({enduranceChargeOnMeleeStunChance: pct(m[1])}, `近战命中晕眩敌人时 ${m[1]}% 几率获得耐力球`)],
  [/^Placed Banners also grant (\d+)% increased Attack Damage to you and Allies$/, m => S({bannerPlacedAttackPct: pct(m[1])}, `已插旗帜额外使你与盟友攻击伤害 +${m[1]}%`)],
  [/^(\d+)% increased Damage with Attack Skills while you have at least 20 Fortification$/, m => S({attackDamageAt20FortificationPct: pct(m[1])}, `至少 20 层护体时攻击技能伤害 +${m[1]}%（暂无实际效果：护体层数未进条件结算）`)],
  [/^\+(\d+)% to Damage over Time Multiplier for Ailments$/, m => S({ailmentDotMultiplier: pct(m[1])}, `异常持续伤害倍率 +${m[1]}%`)],
  [/^\+(\d+) Armour per Summoned Totem$/, m => S({armorPerTotem: Number(m[1])}, `每个召唤图腾护甲 +${m[1]}（暂无实际效果：待接图腾计数）`)],
  [/^(\d+)% increased Effect of Buffs your Ancestor Totems grant while Active$/, m => S({ancestorTotemBuffEffectPct: pct(m[1])}, `先祖图腾增益效果 +${m[1]}%（暂无实际效果：先祖图腾增益未单独结算）`)],
  [/^(\d+)% increased (Flammability|Despair|Temporal Chains|Conductivity|Enfeeble|Frostbite|Punishment|Vulnerability|Elemental Weakness) Curse Effect$/, m => S({[{Despair:'abyssCurseEffectPct','Temporal Chains':'chainsCurseEffectPct','Elemental Weakness':'frailtyCurseEffectPct'}[m[2]] || `${m[2].replace(/ /g, '')}CurseEffectPct`]: pct(m[1])}, `${m[2]} 诅咒效果 +${m[1]}%`)],
  [/^(\d+)% chance to Knock Enemies Back on Hit with Spell Damage$/, m => S({spellKnockbackChance: pct(m[1])}, `法术命中 ${m[1]}% 几率击退（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Minions have (\d+)% chance to Knock Enemies Back on Hit with Attacks$/, m => S({minionKnockbackChance: pct(m[1])}, `召唤物攻击命中 ${m[1]}% 几率击退（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Area Skills have (\d+)% chance to Knock Enemies Back on Hit$/, m => S({areaKnockbackChance: pct(m[1])}, `范围技能命中 ${m[1]}% 几率击退（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Your Critical Strikes Knock Back Shocked Enemies$/, () => S({critKnockbackShocked: 1}, '暴击击退感电敌人（怪群模型下折算系数未拍板，暂无实际效果）')], // SPATIAL
  [/^Minions deal (\d+)% increased Damage against Ignited Enemies$/, m => S({minionDamageVsIgnitedPct: pct(m[1])}, `召唤物对点燃敌人伤害 +${m[1]}%`)],
  [/^Arrows gain Critical Strike Chance as they travel farther, up to (\d+)% increased Critical Strike Chance$/, m => S({projectileFarCritPct: pct(m[1])}, `箭矢飞行越远暴击几率越高，上限 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Arrows gain Damage as they travel farther, dealing up to (\d+)% increased Damage with Hits to targets$/, m => S({projectileFarDamagePct: pct(m[1])}, `箭矢飞行越远击中伤害越高，上限 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Melee Hits with a Maces, Sceptres or Staves Fortify for (\d+) seconds$/, m => S({fortifyOnMeleeHitMaceSceptreStaff: Number(m[1])}, `锤、权杖或长杖近战命中时获得护体 ${m[1]} 秒`)],
  [/^(\d+)% increased Movement Speed if you've thrown a Trap or Mine Recently$/, m => S({movementSpeedIfTrapMineRecentPct: pct(m[1])}, `近期投掷过陷阱或地雷时移动速度 +${m[1]}%（暂无实际效果：待接近期条件）`)],
  [/^Brand Recall grants (\d+)% increased Brand Attachment range to recalled Brands$/, m => S({brandRecallAttachmentRangePct: pct(m[1])}, `符阵召回使被召回符阵附着范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Unattached Brands gain (\d+)% increased Brand Attachment Range per second, up to (\d+)%$/, m => S({brandAttachmentRangePerSecondPct: pct(m[1]), brandAttachmentRangeCapPct: pct(m[2])}, `未附着符阵每秒附着范围 +${m[1]}%，上限 ${m[2]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% increased Mana Reservation Efficiency of Banner Skills$/, m => S({bannerReservationEfficiency: pct(m[1])}, `旗帜技能魔力保留效率 +${m[1]}%（暂无实际效果：旗帜无魔力保留结算）`)],
  [/^Attacks with Axes or Swords grant (\d+) Rage on Hit, no more than once every second$/, m => S({rageOnAxeSwordHit: Number(m[1])}, `斧或剑攻击命中获得 ${m[1]} 点怒火（每秒至多一次）`)],
  [/^Freezes you inflict spread to other Enemies within a Radius of (\d+)$/, m => S({freezeSpreadRadius: Number(m[1])}, `你施加的冻结扩散至半径 ${m[1]} 内敌人（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Ignites you inflict spread to other Enemies within a Radius of (\d+)$/, m => S({igniteSpreadRadius: Number(m[1])}, `你施加的点燃扩散至半径 ${m[1]} 内敌人（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^Projectiles deal (\d+)% increased Damage with Hits and Ailments for each remaining Chain$/, m => S({projectileDamagePerChainPct: pct(m[1])}, `投射物每剩余一次连锁击中与异常伤害 +${m[1]}%（暂无实际效果：连锁次数未进伤害结算）`)],
  [/^(\d+)% increased Effect of Infusion$/, m => S({infusionEffectPct: pct(m[1])}, `灌注效果 +${m[1]}%（暂无实际效果：灌注未单独结算）`)],
  [/^(\d+)% increased Movement Speed while you have Infusion$/, m => S({movementSpeedWithInfusionPct: pct(m[1])}, `拥有灌注时移动速度 +${m[1]}%（暂无实际效果：灌注未单独结算）`)],
  [/^While stationary, gain (\d+)% increased Area of Effect every second, up to a maximum of (\d+)%$/, m => S({areaPerStationarySecondPct: pct(m[1]), areaPerStationaryCapPct: pct(m[2])}, `静止时每秒范围效果 +${m[1]}%，上限 ${m[2]}%`)],
  [/^Gain Arcane Surge when your Mine is Detonated targeting an Enemy$/, () => S({arcaneSurgeOnMineDetonate: 1}, '地雷引爆命中敌人时获得秘术增强')],
  [/^Gain Arcane Surge when your Trap is Triggered by an Enemy$/, () => S({arcaneSurgeOnTrapTrigger: 1}, '陷阱被敌人触发时获得秘术增强')],
  [/^(\d+)% increased Projectile Damage with Hits against nearby Enemies$/, m => S({projectileCloseDamagePct: pct(m[1])}, `对附近敌人投射物击中伤害 +${m[1]}%`)],
  [/^Totems' Action Speed cannot be modified to below base value$/, () => S({totemActionSpeedFloor: 1}, '图腾行动速度不低于基础值')],
  [/^(\d+)% increased Totem Placement range$/, m => S({totemPlacementRangePct: pct(m[1])}, `图腾放置范围 +${m[1]}%（怪群模型下折算系数未拍板，暂无实际效果）`)], // SPATIAL
  [/^(\d+)% chance to throw up to (\d+) additional Trap or Mine$/, m => S({additionalTrapsChance: pct(m[1]), additionalTrapsMax: Number(m[2]), additionalMinesChance: pct(m[1]), additionalMinesMax: Number(m[2])}, `${m[1]}% 几率额外投掷至多 ${m[2]} 个陷阱或地雷`)],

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
// Unmapped lines (no engine channel yet) stay in unsupported.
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
