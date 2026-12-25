// Jewel affix pools transcribed from Path of Building 3.29 data files
// (vendor PathOfBuilding-v2.67.2): src/Data/ModJewel.lua (normal jewels),
// src/Data/ModJewelAbyss.lua (abyss jewels). Cluster jewels live in
// cluster-jewel-data.mjs. Item data (c) Grinding
// Gear Games. Each row keeps the PoB mod id, side, stat lines with their
// original roll ranges, required item level, exclusion group and the
// default spawn weight. Base-specific weight keys (not_str / abyss_jewel_*
// etc.) are collapsed to the listed weight for this stage; the stat lines
// and ranges are verbatim. Only mods whose lines the engine can settle are
// in the pool; weapon-type-specific and delve/fossil mods are deferred.
const P='prefixes',S='suffixes';
// [id, side, affixName, lines, level, group, weight]
export const NORMAL_JEWEL_MODS=[
 ['PercentIncreasedLifeJewel',P,'Vivid',['(5-7)% increased maximum Life'],1,'PercentIncreasedLifeForJewel',500],
 ['IncreasedLifeJewel',P,'Healthy',['+(8-12) to maximum Life'],1,'IncreasedLifeForJewel',500],
 ['PercentIncreasedManaJewel',P,'Enlightened',['(8-10)% increased maximum Mana'],1,'PercentIncreasedManaForJewel',250],
 ['IncreasedManaJewel',P,'Learned',['+(8-12) to maximum Mana'],1,'IncreasedManaForJewel',500],
 ['IncreasedManaRegenJewel',P,'Energetic',['(12-15)% increased Mana Regeneration Rate'],1,'IncreasedManaRegenForJewel',500],
 ['EnergyShieldJewel',P,'Shimmering',['(6-8)% increased maximum Energy Shield'],1,'EnergyShieldForJewel',500],
 ['IncreasedEnergyShieldJewel_',P,'Glowing',['+(8-12) to maximum Energy Shield'],1,'IncreasedEnergyShieldForJewel',500],
 ['IncreasedArmourJewel',P,'Armoured',['(14-18)% increased Armour'],1,'IncreasedArmourForJewel',500],
 ['IncreasedEvasionJewel',P,'Evasive',['(14-18)% increased Evasion Rating'],1,'IncreasedEvasionForJewel',500],
 ['IncreasedDefensesJewel',P,'Defensive',['(4-6)% increased Global Defences'],1,'IncreasedDefensesForJewel',500],
 ['MinionDamageJewel',P,'Leadership',['Minions deal (14-16)% increased Damage'],1,'MinionDamageForJewel',500],
 ['MinionLifeJewel',P,"Master's",['Minions have (8-12)% increased maximum Life'],1,'MinionLifeForJewel',350],
 ['FireDamageJewel',P,'Flaming',['(14-16)% increased Fire Damage'],1,'FireDamageForJewel',500],
 ['ColdDamageJewel',P,'Chilling',['(14-16)% increased Cold Damage'],1,'ColdDamageForJewel',500],
 ['LightningDamageJewel',P,'Humming',['(14-16)% increased Lightning Damage'],1,'LightningDamageForJewel',500],
 ['PhysicalDamageJewel',P,'Sharpened',['(14-16)% increased Global Physical Damage'],1,'PhysicalDamageForJewel',500],
 ['ChaosDamageJewel',P,'Chaotic',['(9-13)% increased Chaos Damage'],1,'ChaosDamageForJewel',200],
 ['TotemDamageJewel',P,"Shaman's",['(12-16)% increased Totem Damage'],1,'TotemDamageForJewel',350],
 ['FlaskDurationJewel',P,'Prolonging',['(6-10)% increased Flask Effect Duration'],1,'BeltIncreasedFlaskDuration',250],
 ['DamageJewel',S,'of Wounding',['(8-10)% increased Damage'],1,'DamageForJewel',350],
 ['MeleeDamageJewel_',S,'of Combat',['(10-12)% increased Melee Damage'],1,'MeleeDamageForJewel',500],
 ['ProjectileDamageJewel',S,'of Archery',['(10-12)% increased Projectile Damage'],1,'ProjectileDamageForJewel',500],
 ['SpellDamageJewel',S,'of Mysticism',['(10-12)% increased Spell Damage'],1,'SpellDamageForJewel',500],
 ['DamageOverTimeJewel',S,'of Entropy',['(10-12)% increased Damage over Time'],1,'DamageOverTimeForJewel',500],
 ['AreaDamageJewel',S,'of Blasting',['(10-12)% increased Area Damage'],1,'AreaDamageForJewel',500],
 ['AttackSpeedJewel',S,'of Berserking',['(3-5)% increased Attack Speed'],1,'IncreasedAttackSpeedForJewel',500],
 ['CastSpeedJewel',S,'of Enchanting',['(2-4)% increased Cast Speed'],1,'IncreasedCastSpeedForJewel',500],
 ['AttackAndCastSpeedJewel',S,'of Zeal',['(2-4)% increased Attack and Cast Speed'],1,'AttackAndCastSpeedForJewel',350],
 ['StrengthJewel',S,'of Strength',['+(12-16) to Strength'],1,'StrengthForJewel',500],
 ['DexterityJewel',S,'of Dexterity',['+(12-16) to Dexterity'],1,'DexterityForJewel',500],
 ['IntelligenceJewel',S,'of Intelligence',['+(12-16) to Intelligence'],1,'IntelligenceForJewel',500],
 ['AllAttributesJewel',S,'of Adaption',['+(6-8) to all Attributes'],1,'AllAttributesForJewel',300],
 ['LifeOnHitJewel',S,'of Rejuvenation',['Gain (2-3) Life per Enemy Hit with Attacks'],1,'LifeGainPerTargetForJewel',500],
 ['ItemRarityJewel',S,'of Raiding',['(4-6)% increased Rarity of Items found'],1,'ItemRarityForJewel',500],
 ['IncreasedAccuracyJewel',S,'of Accuracy',['+(20-40) to Accuracy Rating'],1,'IncreasedAccuracyForJewel',500],
 ['PercentIncreasedAccuracyJewel',S,'of Precision',['(10-14)% increased Global Accuracy Rating'],1,'IncreasedAccuracyPercentForJewel',500],
 ['CriticalStrikeChanceJewel',S,'of Menace',['(8-12)% increased Global Critical Strike Chance'],1,'CritChanceForJewel',250],
 ['CriticalStrikeMultiplierJewel',S,'of Potency',['+(9-12)% to Global Critical Strike Multiplier'],1,'CritMultiplierForJewel',250],
 ['SpellCritChanceJewel',S,'of Annihilation',['(10-14)% increased Spell Critical Strike Chance'],1,'SpellCritChanceForJewel',250],
 ['FireResistanceJewel',S,'of the Dragon',['+(12-15)% to Fire Resistance'],1,'FireResistanceForJewel',500],
 ['ColdResistanceJewel',S,'of the Beast',['+(12-15)% to Cold Resistance'],1,'ColdResistanceForJewel',500],
 ['LightningResistanceJewel',S,'of Grounding',['+(12-15)% to Lightning Resistance'],1,'LightningResistanceForJewel',500],
 ['AllResistancesJewel',S,'of Resistance',['+(8-10)% to all Elemental Resistances'],1,'AllResistancesForJewel',300],
 ['ChaosResistanceJewel',S,'of Order',['+(7-13)% to Chaos Resistance'],1,'ChaosResistanceForJewel',100],
 ['MaximumFireResistanceJewel',S,'of the Phoenix',['+(1-2)% to maximum Fire Resistance'],1,'MaximumFireResistanceForJewel',100],
 ['StunRecoveryJewel',S,'of Recovery',['(25-35)% increased Stun and Block Recovery'],1,'StunRecoveryForJewel',400],
 ['ManaCostEfficiencyJewel',S,'of Efficiency',['(10-15)% increased Mana Cost Efficiency'],1,'ManaCostEfficiencyForJewel',500],
 ['PoisonDamageForJewel',S,'of Venom',['(16-20)% increased Damage with Poison'],1,'PoisonDamageForJewel',500],
 ['BleedDamageForJewel',S,'of Haemophilia',['(16-20)% increased Damage with Bleeding'],1,'BleedDamageForJewel',500],
 ['BurningDamageForJewel',S,'of Combusting',['(16-20)% increased Burning Damage'],1,'BurningDamageForJewel',500],
 ['JewelFireDamageOverTimeMultiplier1',S,'of Zealousness',['+(6-8)% to Fire Damage over Time Multiplier'],1,'FireDamageOverTimeMultiplier',300],
 ['JewelGlobalDamageOverTimeMultiplier1',S,'of Acrimony',['+(4-6)% to Damage over Time Multiplier'],1,'GlobalDamageOverTimeMultiplier',300],
].map(([id,side,name,lines,level,group,weight])=>({id,side,name,lines,level,group,weight}));

// Abyss jewels: flat life/mana tiers carry their PoB item levels; the rest
// share the normal-jewel lines at the abyss weights from ModJewelAbyss.lua.
export const ABYSS_JEWEL_MODS=[
 ['AbyssJewelAddedLife1',P,'Hale',['+(21-25) to maximum Life'],1,'AbyssJewelLife',500],
 ['AbyssJewelAddedLife2',P,'Healthy',['+(26-30) to maximum Life'],35,'AbyssJewelLife',500],
 ['AbyssJewelAddedLife3',P,'Sanguine',['+(31-35) to maximum Life'],74,'AbyssJewelLife',500],
 ['AbyssJewelAddedLife4',P,'Stalwart',['+(36-40) to maximum Life'],82,'AbyssJewelLife',500],
 ['AbyssJewelAddedMana1',P,'Beryl',['+(20-23) to maximum Mana'],1,'AbyssJewelMana',500],
 ['AbyssJewelAddedMana2',P,'Cobalt',['+(24-27) to maximum Mana'],40,'AbyssJewelMana',500],
 ['AbyssJewelAddedMana3',P,'Azure',['+(28-31) to maximum Mana'],75,'AbyssJewelMana',500],
 ['AbyssJewelAddedMana4',P,'Sapphire',['+(32-34) to maximum Mana'],83,'AbyssJewelMana',500],
 ['AbyssStrengthJewel1_',S,'of Strength',['+(12-16) to Strength'],1,'StrengthForJewel',500],
 ['AbyssDexterityJewel1_',S,'of Dexterity',['+(12-16) to Dexterity'],1,'DexterityForJewel',500],
 ['AbyssIntelligenceJewel1',S,'of Intelligence',['+(12-16) to Intelligence'],1,'IntelligenceForJewel',500],
 ['AbyssAllAttributesJewel1',S,'of Adaption',['+(6-8) to all Attributes'],1,'AllAttributesForJewel',250],
 ['AbyssFireResistanceJewel1',S,'of the Dragon',['+(12-15)% to Fire Resistance'],1,'FireResistanceForJewel',400],
 ['AbyssColdResistanceJewel1',S,'of the Beast',['+(12-15)% to Cold Resistance'],1,'ColdResistanceForJewel',400],
 ['AbyssLightningResistanceJewel1',S,'of Grounding',['+(12-15)% to Lightning Resistance'],1,'LightningResistanceForJewel',400],
 ['AbyssAllResistancesJewel1',S,'of Resistance',['+(8-10)% to all Elemental Resistances'],1,'AllResistancesForJewel',200],
 ['AbyssChaosResistanceJewel1',S,'of Order',['+(7-13)% to Chaos Resistance'],1,'ChaosResistanceForJewel',100],
 ['AbyssAttackSpeedJewel1_',S,'of Berserking',['(3-5)% increased Attack Speed'],50,'IncreasedAttackSpeedForJewel',750],
 ['AbyssCastSpeedJewel1',S,'of Enchanting',['(2-4)% increased Cast Speed'],50,'IncreasedCastSpeedForJewel',750],
 ['AbyssCriticalStrikeChanceJewel1',S,'of Menace',['(8-12)% increased Global Critical Strike Chance'],50,'CritChanceForJewel',900],
 ['AbyssCriticalStrikeMultiplierJewel1',S,'of Potency',['+(9-12)% to Global Critical Strike Multiplier'],50,'CritMultiplierForJewel',900],
].map(([id,side,name,lines,level,group,weight])=>({id,side,name,lines,level,group,weight}));
