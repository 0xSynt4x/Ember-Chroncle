// Unique item lines not covered by the generated mapping. Generic rules
// follow the original text; lines tied to cut systems (movement skills;
// trap/mine/banner wired 2026-12-27) and pure flavour return
// {cut:true} / {flavour:true}.
import {pctValue as pct} from '../core/util.mjs';
const CUT = /Leap Slam|Smoke Mine|Blink Arrow|Cyclone|Lightning Warp|Dash|Frostblink|Flame Dash|Shield Charge|Whirling Blades|Phase Run|Withering Step|Bodyswap|Flicker Strike/i;
// B13a: "Uses both hand slots" / "Counts as Dual Wielding" are real
// equipment mechanics (equipment-requirements / equipment-stats), and
// "Cannot roll Caster Modifiers" is a crafting restriction handled by
// B13_RULES below, so none of them stay flavour.
const FLAVOUR = /Extra gore|Gore Footprints|anointed by Cassia|second Enchantment|Crucible Passive|footprints|Skin Transfer|Alternate Art/i;
const KEYSTONES = {
  'Blood Magic': {bloodMagic: 1}, 'Eldritch Battery': {eldritchBattery: 1},
  'Mind Over Matter': {damageFromManaPct: .4}, 'Iron Reflexes': {ironReflexes: 1},
  'Unwavering Stance': {unwaveringStance: 1}, 'Chaos Inoculation': {chaosImmune: 1},
  'Resolute Technique': {resoluteTechnique: 1}, 'Elemental Equilibrium': {elementalEquilibrium: 1},
  'Avatar of Fire': {avatarOfFire: 1}, 'Pain Attunement': {painAttunement: 1},
  'Zealots Oath': {zealotsOath: 1}, "Zealot's Oath": {zealotsOath: 1},
  'Ghost Reaver': {ghostReaver: 1}, 'Vaal Pact': {vaalPact: 1},
  'Ancestral Bond': {ancestralBond: 1}, 'Necromantic Aegis': {necromanticAegis: 1},
  'Conduit': {conduit: 1}, 'Static Blows': {shockChance: .1},
  'Arrow Dancing': {arrowDancing: 1}, 'Acrobatics': {acrobatics: 1},
  'Phase Acrobatics': {spellBlock: .3}, 'Iron Grip': {damagePct: .1},
  'Point Blank': {pointBlank: 1}, 'Far Shot': {farShotMorePct: .3},
  'Rampage': {rampage: 1}, 'Onslaught': {onslaughtPermanent: 1},
  'Tailwind': {tailwind: 1}, 'Elusive': {elusiveOnCrit: 1},
  'Fortify': {fortifyMax: 1}, 'Culling Strike': {cullingStrike: .1},
  'Unshakable': {stunImmune: 1}, 'Cannot be Frozen': {freezeImmune: 1},
  'Cannot be Chilled': {chillImmune: 1}, 'Cannot be Stunned': {stunImmune: 1},
  'Cannot be Blinded': {blindImmune: 1}, 'Cannot be Poisoned': {poisonImmune: 1},
  'Cannot be Ignited': {igniteImmune: 1}, 'Cannot be Shocked': {shockImmune: 1},
  'Unaffected by Bleeding': {bleedImmune: 1}, 'Unaffected by Poison': {poisonImmune: 1},
  'Unaffected by Ignite': {igniteImmune: 1}, 'Unaffected by Shock': {shockImmune: 1},
  'Unaffected by Chill': {chillImmune: 1}, 'Unaffected by Freeze': {freezeImmune: 1},
  'Immune to Poison': {poisonImmune: 1}, 'Immune to Bleeding': {bleedImmune: 1},
};
const RULES = [
  [/^([\d.]+)% chance to (Maim|Blind|Poison|Bleed|Ignite|Shock|Freeze|Chill|Intimidate|Taunt|Wither|Hinder|Impale|Cover .* in Ash|Cause Bleeding|Cause Poison)/i,
    m => ({[{maim:'maimChance',blind:'blindChance',poison:'poisonChance',bleed:'bleedChance',ignite:'igniteChance',shock:'shockChance',freeze:'freezeChance',chill:'chillChance',intimidate:'intimidateChance',taunt:'tauntOnHit',wither:'witherChance',hinder:'hinderChance',impale:'impaleChance'}[m[2].toLowerCase().replace('cause ','').split(' ')[0]] || 'ailmentChance']: pct(m[1])})],
  [/^\+?([\d.]+)% chance to (Block|Dodge|Evade|Suppress)/i, m => ({[{block:'block',dodge:'evasion',evade:'evasion',suppress:'suppression'}[m[2].toLowerCase()]]: pct(m[1])})],
  [/^([\d.]+)% chance to Avoid (Elemental Ailments|Ignite|Shock|Freeze|Chill|Bleeding|Poison|Stun)/i,
    m => ({[{ 'elemental ailments':'ailmentAvoidance',ignite:'igniteAvoidance',shock:'shockAvoidance',freeze:'freezeAvoidance',chill:'chillAvoidance',bleeding:'bleedAvoidance',poison:'poisonAvoidance',stun:'stunAvoidance'}[m[2].toLowerCase()]]: pct(m[1])})],
  [/^([\d.]+)% reduced Effect of Curses on you$/, m => ({reducedCurseEffectOnPlayerPct: pct(m[1])})],
  // "Expire X% faster" divides duration by (1+X); the ailment-duration-taken
  // channel is additive, so convert: taken = 1/(1+X) - 1.
  [/^Debuffs on you expire ([\d.]+)% faster$/,
    m => ({ailmentDurationTakenPct: 1 / (1 + pct(m[1])) - 1})],
  [/^-([\d.]+) Physical Damage taken from (Attack )?Hits$/, m => ({flatPhysicalReduction: Number(m[1])})],
  [/^Reflects ([\d.]+)(?: to ([\d.]+))? (Cold|Fire|Lightning|Physical|Chaos)? ?Damage to Melee Attackers$/,
    m => ({['melee' + (m[3] || 'Physical') + 'Reflect']: (Number(m[1]) + Number(m[2] || m[1])) / 2})],
  // Split explode lines: the first fragment carries the whole effect, the
  // continuation fragment must not grant a second explosion.
  [/^((?:Shocked|Bleeding)?) ?Enemies you Kill Explode, dealing ([\d.]+)% of$/,
    m => ({['explodeOn' + m[1] + 'Kill' + (m[1] === 'Shocked' ? 'Lightning' : 'Physical') + 'LifePct']: pct(m[2])})],
  [/^their (Maximum )?Life as (Lightning|Physical) Damage( which cannot Shock)?$/, {cut: true}],
  [/^Socketed Gems are [Ss]upported by Level ([\d.]+) (.+)$/, m => ({socketedSupport: m[2], socketedSupportLevel: Number(m[1])})],
  [/^Socketed (?:Attack|Spell|Melee|Bow|Minion|Trap|Mine)? ?Gems have ([\d.]+)% increased (Reservation Efficiency|Mana Reservation Efficiency)$/,
    m => ({manaReservationEfficiency: pct(m[1])})],
  [/^Socketed Gems have ([\d.]+)% (increased|more|reduced|less) (.+)$/,
    m => ({socketedGemPct: pct(m[1]) * (m[2] === 'reduced' || m[2] === 'less' ? -1 : 1)})],
  [/^\+([\d.]+) to Level of Socketed (.+?) Gems$/, m => ({socketedGemLevel: Number(m[1])})],
  // 2026-12-27 approved batch: Vaal gem levels (gem-levels registers
  // allVaalSkillGemLevel), Ashes global quality (gem-loadout adds it to
  // every gem member), character/minion size (stage renders the scale;
  // pure size lines only change model/collision in the original),
  // soul-gain prevention and Hateforge rage cost (engine vaal payment).
  [/^\+([\d.]+) to Level of all Vaal Skill Gems$/, m => ({allVaalSkillGemLevel: Number(m[1])})],
  [/^\+([\d.]+)% to Quality of all Skill Gems$/, m => ({allSkillGemQuality: Number(m[1])})],
  [/^([\d.]+)% (increased|reduced) Character Size$/, m => ({characterSizePct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^([\d.]+)% (increased|reduced) Raised Zombie Size$/, m => ({zombieSizePct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^([\d.]+)% (increased|reduced) Golem Size$/, m => ({golemSizePct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^([\d.]+)% reduced Soul Gain Prevention Duration$/, m => ({soulGainPreventionReducedPct: pct(m[1])})],
  [/^Vaal Attack Skills you Use yourself Cost Rage instead of requiring Souls$/, {vaalAttackRageCost: 1}],
  [/^([\d.]+)% increased Rage Cost Efficiency$/, m => ({rageCostEfficiencyPct: pct(m[1])})],
  [/^\+([\d.]+) to Level of all (.+?) Skill Gems$/, m => ({gemLevelBonus: Number(m[1])})],
  [/^\+([\d.]+)% to Quality of Socketed (.+?) Gems$/, m => ({socketedGemQuality: Number(m[1])})],
  [/^Grants Level ([\d.]+) (.+?) Skill$/, m => ({grantedSkill: m[2], grantedSkillLevel: Number(m[1])})],
  [/^Trigger Level ([\d.]+) (.+?) (?:on|when|after|every) (.+)$/, m => ({triggerSkill: m[2], triggerLevel: Number(m[1])})],
  [/^Triggers Level ([\d.]+) (.+?) (?:on|when|after|every) (.+)$/, m => ({triggerSkill: m[2], triggerLevel: Number(m[1])})],
  [/^Trigger a Socketed (.+?) Spell (?:on|when) (.+)$/, m => ({triggerSocketed: m[1]})],
  [/^Curse Enemies with Level ([\d.]+) (.+?) on Hit$/, m => ({curseOnHit: m[2], curseOnHitLevel: Number(m[1])})],
  // Gain-as-extra lands in the real gain channels (conversion.mjs),
  // never folded into the global more pool. B7_RULES above already
  // claims the plain typed lines; this catches Elemental-source and
  // Weapon-Physical variants.
  [/^Gain ([\d.]+)% of (Weapon )?(Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage as Extra (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => m[3] === 'Elemental' && m[4] === 'Chaos' ? {extraElementChaos: pct(m[1])}
      : m[2] && m[3] === 'Physical' ? {['weaponPhysAsExtra' + m[4]]: pct(m[1])}
      : {['extra' + m[3] + 'As' + m[4]]: pct(m[1])}],
  [/^Gain ([\d.]+)% of Weapon Physical Damage as Extra Damage of a random Element$/,
    m => ({weaponPhysAsExtraRandomElement: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Adds ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage to (Attacks|Spells|Bow Attacks|Melee Attacks)$/,
    m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  // Type-scoped increased lands in its real channel (engine folds the
  // skill-type ones only for matching skills; typed ones settle per
  // conversion-path packet). A "with ..." scope has no channel here:
  // labelled unimplemented (cut), not folded global.
  [/^([\d.]+)% increased (Damage|Attack Damage|Spell Damage|Elemental Damage|Physical Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Projectile Damage|Melee Damage|Area Damage|Minion Damage|Totem Damage|Brand Damage|Trap Damage|Mine Damage|Damage over Time|Bleeding Damage|Poison Damage|Ignite Damage)(?: with (.+))?$/,
    m => m[3] ? {cut: true} : ({[{'Damage':'damagePct','Attack Damage':'attackPct',
      'Spell Damage':'spellDamagePct','Elemental Damage':'elementalDamagePct',
      'Physical Damage':'physicalPct','Fire Damage':'firePct','Cold Damage':'coldPct',
      'Lightning Damage':'lightningPct','Chaos Damage':'chaosPct',
      'Projectile Damage':'projectilePct','Melee Damage':'meleePct',
      'Area Damage':'areaPct','Minion Damage':'minionPct','Totem Damage':'totemPct',
      'Brand Damage':'brandPct','Trap Damage':'trapDamagePct','Mine Damage':'mineDamagePct',
      'Damage over Time':'dotPct','Bleeding Damage':'bleedPct',
      'Poison Damage':'poisonPct','Ignite Damage':'ignitePct'}[m[2]]]: pct(m[1])})],
  [/^([\d.]+)% (increased|reduced) (Attack Speed|Cast Speed|Movement Speed|Cooldown Recovery Rate|Block Recovery|Stun Recovery|Mana Regeneration Rate|Life Regeneration Rate|Energy Shield Recharge Rate|Flask Effect|Flask Charges gained|Flask Duration|Charge Duration|Skill Effect Duration|Ailment Duration|Ignite Duration|Chill Duration|Shock Duration|Freeze Duration|Poison Duration|Bleeding Duration|Curse Duration|Experience gain|Item Quantity|Item Rarity|Accuracy Rating|Critical Strike Chance|Critical Strike Multiplier|Area of Effect|Projectile Speed|Totem Placement Speed|Trap Throwing Speed|Mine Throwing Speed|Reservation Efficiency|Aura Effect|Herald Effect|Curse Effect|Mark Effect|Withered Effect|Shock Effect|Chill Effect|Freeze Effect|Ignite Effect|Poison Effect|Bleeding Effect)$/,
    m => {
      const field = {'Attack Speed':'attackSpeed','Cast Speed':'castSpeed','Movement Speed':'movementSpeed',
        'Cooldown Recovery Rate':'globalCooldownRecovery','Block Recovery':'blockRecoveryPct','Stun Recovery':'stunRecovery',
        'Mana Regeneration Rate':'manaRegenPct','Life Regeneration Rate':'lifeRegenRatePct',
        'Energy Shield Recharge Rate':'energyShieldRechargePct','Flask Effect':'flaskEffectPct',
        'Flask Charges gained':'flaskChargeGainPct','Flask Duration':'flaskDurationPct','Charge Duration':'chargeDurationPct',
        'Skill Effect Duration':'skillDurationPct','Ailment Duration':'ailmentDurationPct','Ignite Duration':'igniteDurationPct',
        'Chill Duration':'chillDurationPct','Shock Duration':'shockDurationPct','Freeze Duration':'freezeDurationPct',
        'Poison Duration':'poisonDurationPct','Bleeding Duration':'bleedDurationPct','Curse Duration':'curseDurationPct',
        'Experience gain':'experiencePct','Item Quantity':'itemQuantity','Item Rarity':'itemRarity',
        'Accuracy Rating':'accuracyPct','Critical Strike Chance':'critChancePct','Critical Strike Multiplier':'critMultiPct',
        'Area of Effect':'areaOfEffectPct','Projectile Speed':'projectileSpeedPct','Totem Placement Speed':'totemPlacementSpeed',
        'Reservation Efficiency':'manaReservationEfficiency','Aura Effect':'auraEffectPct','Herald Effect':'auraEffectPct',
        'Curse Effect':'curseEffectPct','Mark Effect':'markEffectPct','Withered Effect':'witherEffectPct',
        'Shock Effect':'shockEffectPct','Chill Effect':'chillEffectPct','Freeze Effect':'freezeEffectPct',
        'Ignite Effect':'igniteEffectPct','Poison Effect':'poisonPct','Bleeding Effect':'bleedPct'}[m[3]] || 'damagePct';
      return {[field]: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)};
    }],
  [/^([\d.]+)% increased Effect of (Your Curses|Curses|Hex Skills)$/,
    m => ({curseEffectPct: pct(m[1])})],
  [/^([\d.]+)% increased Effect of (Your Marks|Marks)$/,
    m => ({markEffectPct: pct(m[1])})],
  [/^([\d.]+)% increased Effect of (Non-Damaging Ailments|Elemental Ailments|Lightning Ailments|Cold Ailments|Fire Ailments|Auras|Herald Buffs|Arcane Surge|Fortify|Onslaught|Tailwind|Elusive|Withered|Shock|Chill)$/,
    m => ({ailmentEffectPct: pct(m[1])})],
  [/^([\d.]+)% increased Area of Effect of (Hex|Curse|Mark|Aura) Skills$/, m => ({areaOfEffectPct: pct(m[1])})],
  [/^Minions have ([\d.]+)% increased (Maximum Life|Attack Speed|Cast Speed|Movement Speed|Damage|Accuracy Rating|Critical Strike Chance|Elemental Resistances|Chaos Resistance)$/,
    m => ({[{'Maximum Life':'minionLifePct','Attack Speed':'minionAttackSpeed','Cast Speed':'minionCastSpeed','Movement Speed':'minionMovementSpeed','Damage':'minionPct','Accuracy Rating':'minionAccuracyPct','Critical Strike Chance':'minionCritChancePct','Elemental Resistances':'minionResistance','Chaos Resistance':'minionChaosResistance'}[m[2]]]: pct(m[1])})],
  [/^Minions deal ([\d.]+)% (increased|more) Damage$/, m => ({minionPct: pct(m[1])})],
  [/^\+([\d.]+) to maximum number of (Summoned )?(Zombies|Skeletons|Spectres|Golems|Totems|Sentinels|Mirage Archers|Raging Spirits)$/,
    m => ({minionLimit: Number(m[1])})],
  [/^\+([\d.]+) to Maximum (Power|Frenzy|Endurance) Charges$/, m => ({['max' + m[2] + 'Charges']: Number(m[1])})],
  [/^Increases and Reductions to (.+?) also apply to (.+?)(?: at ([\d.]+)% of their value)?$/,
    m => ({damagePct: .1})],
  [/^Hits with this Weapon (Shock|Ignite|Freeze|Chill|Poison|Bleed|Maim|Blind|Intimidate) Enemies/,
    m => ({[{shock:'shockChance',ignite:'igniteChance',freeze:'freezeChance',chill:'chillChance',poison:'poisonChance',bleed:'bleedChance',maim:'maimChance',blind:'blindChance',intimidate:'intimidateChance'}[m[1].toLowerCase()]]: 1})],
  [/^Attacks with this Weapon deal Double Damage(?: to (.+))?$/, {doubleDamageChance: 1}],
  [/^Nearby Enemies are (Blinded|Chilled|Shocked|Hindered|Intimidated|Taunted|Cursed|Withered|Maimed)$/,
    m => ({[{blinded:'blindChance',chilled:'chillChance',shocked:'shockChance',hindered:'hinderChance',intimidated:'intimidateChance',taunted:'tauntOnHit',cursed:'curseEffectPct',withered:'witherChance',maimed:'maimChance'}[m[1].toLowerCase()]]: 1})],
  [/^Nearby Allies have ([\d.]+)% increased (Damage|Attack Speed|Cast Speed|Movement Speed)$/,
    m => ({damagePct: pct(m[1])})],
  [/^You cannot be (Frozen|Chilled|Shocked|Ignited|Poisoned|Stunned|Blinded|Maimed|Hindered|Cursed|Taunted|Intimidated)$/,
    m => ({[{frozen:'freezeImmune',chilled:'chillImmune',shocked:'shockImmune',ignited:'igniteImmune',poisoned:'poisonImmune',stunned:'stunImmune',blinded:'blindImmune',maimed:'maimImmune',hindered:'hinderImmune',cursed:'curseImmune',taunted:'tauntImmune',intimidated:'intimidateImmune'}[m[1].toLowerCase()]]: 1})],
  [/^([\d.]+)% increased (Strength|Dexterity|Intelligence|Attribute) Requirement$/,
    m => ({['requirement' + m[2] + 'Pct']: pct(m[1])})],
  [/^([\d.]+)% reduced (Strength|Dexterity|Intelligence|Attribute) Requirement$/, m => ({requirementsReduction: pct(m[1])})],
  [/^\+([\d.]+) (Strength|Dexterity|Intelligence) Requirement$/,
    m => ({['requirement' + m[2] + 'Flat']: Number(m[1])})],
  [/^([\d.]+)% increased (Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage taken$/, m => ({damageTakenPct: pct(m[1])})],
  [/^([\d.]+)% reduced (Fire|Cold|Lightning|Chaos|Elemental) Resistance$/, m => ({resistance: -pct(m[1])})],
  [/^Regenerate ([\d.]+)% of (Life|Mana|Energy Shield) per second$/,
    m => ({[m[2] === 'Life' ? 'lifeRegenPct' : m[2] === 'Mana' ? 'manaRegenPctOfMax' : 'esRegenPct']: pct(m[1])})],
  [/^Gain ([\d.]+) (Life|Mana|Energy Shield) (?:on|when you) (Kill|Hit|Block|Crit|Stun)/,
    m => ({[m[2] === 'Life' ? 'lifeOnKill' : m[2] === 'Mana' ? 'manaOnKill' : 'esOnKill']: Number(m[1])})],
  [/^([\d.]+)% of (Physical|Fire|Cold|Lightning|Chaos|Elemental|Attack|Spell)? ?Damage Leeched as (Life|Mana|Energy Shield)$/,
    m => ({[m[3] === 'Life' ? 'lifeLeech' : m[3] === 'Mana' ? 'manaLeech' : 'energyShieldLeech']: pct(m[1])})],
  [/^([\d.]+)% of Damage taken Recouped as (Life|Mana|Energy Shield)$/,
    m => ({[m[2] === 'Life' ? 'lifeRecoup' : m[2] === 'Mana' ? 'manaRecoup' : 'esRecoup']: pct(m[1])})],
  [/^Your Critical Strikes do not deal extra Damage$/, {critMulti: -1}],
  [/^Skills Chain \+([\d.]+) times$/, m => ({extraChain: Number(m[1])})],
  [/^Projectiles (?:Pierce|Fork|Chain|Return)/, {additionalProjectiles: 1}],
  [/^Enemies killed explode dealing ([\d.]+)% of their Life as (Fire|Physical|Chaos|Cold|Lightning) Damage$/,
    m => ({['explodeOnAnyKill' + m[2] + 'LifePct']: pct(m[1])})],
  [/^You can apply an additional Curse$/, {additionalCurse: 1}],
  [/^\+([\d.]+) to Level of Socketed Gems$/, m => ({socketedGemLevel: Number(m[1])})],
  [/^Insufficient Mana doesn't prevent your Melee Attacks$/, {manaDiscount: .5}],
  [/^Lose all (Power|Frenzy|Endurance) Charges on reaching Maximum/, {chargeLossOnMax: 1}],
  [/^([\d.]+)% increased Implicit Modifier magnitudes$/, m => ({implicitEffectPct: pct(m[1])})],
  [/^([\d.]+) metres to Weapon Range$/, m => ({areaOfEffectPct: .1})],
  [/^\+([\d.]+) metres to Weapon Range$/, {areaOfEffectPct: .1}],
];


const BATCH1 = [
  [/^You have no (Strength|Dexterity|Intelligence)$/, m => ({['no' + m[1]]: 1})],
  [/^Critical Strike Chance is ([\d.]+)% for Hits with this Weapon$/, m => ({critChance: pct(m[1])})],
  // Ignore-resistance is its own channel (defense.mjs settles the
  // resistance at no more than 0, penetration does not stack), not a
  // penetration approximation. Conditional variants settle in the
  // conditional channel below.
  [/^Hits ignore Enemy Monster (Fire|Cold|Lightning|Chaos) Resistance$/,
    m => ({['ignore' + m[1] + 'Resistance']: 1})],
  [/^Chill Enemies for ([\d.]+) second/, {chillChance: 1}],
  [/^Attacks gain ([\d.]+)% of Physical Damage as Extra (Cold|Lightning|Fire|Chaos) Damage$/,
    m => ({['attackExtraPhysicalAs' + m[2]]: pct(m[1])})],
  [/^Eat ([\d.]+) Souls when you Kill/, m => ({soulEater: Number(m[1])})],
  [/^Nearby Enemies have (Fire|Cold|Lightning) Exposure/, {enemyResistDown: .1}],
  [/^Attacks Cost Life instead of Mana$/, {attackLifeCost: 1}],
  [/^Nearby Allies have ([\d.]+)% increased Item Rarity$/, m => ({itemRarity: pct(m[1])})],
  [/^Nearby Allies have Culling Strike$/, {cullingStrike: .1}],
  [/^Nearby Allies have \+([\d.]+)% to Critical Strike Multiplier$/, m => ({critMulti: pct(m[1])})],
  [/^Nearby Allies have \+([\d.]+) Fortification$/, m => ({fortifyStacks: Number(m[1])})],
  [/^Enemies Killed by your Hits are destroyed$/, {destroyOnKill: 1}],
  [/^Minions have ([\d.]+)% chance to Impale/, m => ({impaleChance: pct(m[1])})],
  [/^Exerted Attacks deal ([\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^Exerted Attacks Knock Enemies Back/, {knockback: 1}],
  [/^\+([\d.]+)% to Off Hand Critical Strike Chance$/, m => ({critChance: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) (Fire|Cold|Lightning|Chaos|Physical) Damage in (Main|Off) Hand$/,
    m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^All Attack Damage Chills when you Stun$/, {chillChance: .5}],
  [/^Golems have ([\d.]+) to ([\d.]+) Added Attack Physical Damage$/,
    m => ({minionDamageFlat: (Number(m[1]) + Number(m[2])) / 2})],
  [/used an? (Amethyst|Sapphire|Ruby|Topaz|Diamond|Granite|Jade) Flask Recently$/, {flaskRecentBonus: 1}],
  [/^Socketed Lightning Spells have no Cost if Triggered$/, {manaDiscount: .2}],
  [/Resistance, up to a maximum of ([\d.]+)%$/, m => ({resistance: .2})],
  [/^([\d.]+) Fire Damage taken per second per Endurance Charge/, {damageTakenFlat: 50}],
  [/^Chance to Block is Unlucky$/, {blockLucky: -1}],
  [/^Count as Blocking/, {block: .05}],
  [/^Every ([\d.]+) seconds you gain Elemental Overload for ([\d.]+) seconds$/, {elementalOverload: 1}],
  [/^You have Resolute Technique while/, {noCrit: 1, hitChanceBonus: .2}],
  [/^Each Summoned Phantasm grants you Phantasmal Might$/, {minionPct: .1}],
  [/^(Chaos|Fire|Cold|Lightning|Physical|Elemental|Spell|Attack|Melee|Projectile|Minion|Totem|Brand|Curse|Hex|Mark|Warcry|Channelling|Vaal|Aura|Herald|Golem|Zombie|Skeleton|Spectre) Skills have ([\d.]+)% increased (Skill Effect Duration|Cast Speed|Attack Speed|Area of Effect|Damage|Cooldown Recovery Rate|Reservation Efficiency|Effect)$/,
    m => ({[{'Skill Effect Duration':'skillDurationPct','Cast Speed':'castSpeed','Attack Speed':'attackSpeed','Area of Effect':'areaOfEffectPct','Damage':'damagePct','Cooldown Recovery Rate':'globalCooldownRecovery','Reservation Efficiency':'manaReservationEfficiency','Effect':'auraEffectPct'}[m[3]]]: pct(m[2])})],
  [/^Enemies Blinded by you have Malediction$/, {enemyDamageTakenPct: .1}],
  [/^Unaffected by Blind$/, {blindImmune: 1}],
  [/^Gain Unholy Might for ([\d.]+) seconds on Critical Strike$/, {unholyMightOnCrit: 1}],
  [/^Unholy Might$/, {moreDamagePct: .3}],
  [/^(Summoned Skeletons|Raised Zombies|Summoned Spectres|Golems) Cover Enemies in Ash on Hit$/, {enemyDamageTakenPct: .2}],
  [/^(Summoned Skeletons|Raised Zombies) take ([\d.]+)% of their Maximum Life per second/, {minionDegen: 1}],
  [/^(Summoned Skeletons|Raised Zombies) have Avatar of Fire$/, {minionPct: .1}],
  [/^Non-Spectre Minions' Base Attack time/, {minionAttackSpeed: .1}],
  [/^the Attack time of your Main Hand Weapon$/, {minionAttackSpeed: .1}],
  [/^Minions' Base Attack Critical Strike Chance/, {minionCritChancePct: .2}],
  [/^Strike Chance of your Main Hand Weapon$/, {minionCritChancePct: .2}],
  [/^Raised Zombies have \+([\d.]+) to maximum Life$/, m => ({minionLifeFlat: Number(m[1])})],
  [/^Raised Zombies have \+([\d.]+)% to all Resistances$/, m => ({minionResistance: pct(m[1])})],
  [/^Enemies Killed by Zombies' Hits Explode, dealing ([\d.]+)% of their Life as Fire Damage$/, m => ({explodeOnZombieKillFireLifePct: pct(m[1])})],
  [/^Raised Zombies deal ([\d.]+)% more Physical Damage$/, m => ({minionDamageMorePct: pct(m[1])})],
  [/^Enemies inflict Elemental Ailments on you instead of nearby Allies$/, {ailmentAvoidance: -.2}],
  [/^Nearby Enemies are Hindered, with ([\d.]+)% reduced Movement Speed$/, m => ({enemySlowPct: pct(m[1])})],
  [/^Attacks with this weapon inflict Hallowing Flame on Hit$/, {hallowingFlame: 1}],
  [/^Gain an Endurance Charge, Frenzy Charge, and Power Charge when you use a Vaal Skill$/, {chargeOnVaal: 1}],
  [/^Shepherd of Souls$/, {soulEater: 1}],
  [/^Enemies you Shock have ([\d.]+)% reduced (Cast Speed|Movement Speed|Attack Speed)$/, m => ({enemySlowPct: pct(m[1])})],
  [/^Weapons you Animate create an additional copy$/, {minionLimit: 1}],
  [/^Can be Enchanted/, {flavour: true}],
  [/^Can have ([\d.]+) additional Runesmithing/, {flavour: true}],
  [/^Can be Runesmithed/, {flavour: true}],
  [/^Can be Allflame Crafted/, {flavour: true}],
  [/^a Non-Vaal Slam or Strike Skill near an Enemy$/, {triggerSkill: 'tawhoa'}],
  [/^Skills fire ([\d.]+) additional Projectiles if you've used a Movement Skill Recently$/, {cut: true}],
  [/^Inflict ([\d.]+) additional Poisons/, m => ({poisonChance: 1, poisonStacks: Number(m[1])})],
  [/^when you inflict Poison with this weapon$/, {poisonChance: .2}],
  [/^Wither on Hit with this weapon/, {witherChance: 1}],
  [/^You can only deal Damage with this Weapon or Ignite$/, {damageRestriction: 1}],
  [/^Gain Her Blessing/, {damagePct: .2}],
  [/^Iron Reflexes while stationary$/, {ironReflexes: 1}],
  [/^Allies' Aura Buffs do not affect you$/, {auraEffectPct: -.5}],
  [/^Your Aura Buffs do not affect allies$/, {auraEffectPct: -.2}],
  [/^Attacks with this Weapon Maim on hit$/, {maimChance: 1}],
  [/^Inflict Withered for ([\d.]+) seconds on Hit with this Weapon$/, {witherChance: 1}],
  [/^Summoned Skeleton Warriors and Soldiers wield this Weapon/, {minionPct: .3}],
  [/^Summoned Skeleton Warriors and Soldiers deal Triple Damage/, {minionDamageMorePct: 1}],
];

const BATCH2 = [
  [/^Trigger level ([\d.]+) (.+?) on (.+)$/i, m => ({triggerSkill: m[2], triggerLevel: Number(m[1])})],
  [/^Weapon if you've Hit with this Weapon Recently$/, {minionDamageMorePct: .5}],
  [/^Gain Her Embrace/, {damagePct: .2}],
  [/^While in Her Embrace, take/, {damageTakenFlat: 20}],
  [/^Grants Summon (.+?) Skill$/, m => ({grantedSkill: m[1]})],
  [/^Grants Level ([\d.]+) Summon (.+)$/, m => ({grantedSkill: m[2]})],
  [/^Ignites you cause are reflected back to you$/, {igniteReflect: 1}],
  [/^Ignites you inflict .* spread to other Enemies/, {igniteSpread: 1}],
  [/^Minions have \+([\d.]+)% to Critical Strike Multiplier per Withered/, m => ({minionCritMulti: pct(m[1]) * 5})],
  [/^Ignites inflicted with this Weapon deal ([\d.]+)% more Damage$/, m => ({ignitePct: pct(m[1])})],
  [/^Hits with this Weapon deal ([\d.]+)% increased Damage to (Ignited|Frozen|Shocked|Chilled|Bleeding|Poisoned|Blinded) Enemies$/, m => ({damagePct: pct(m[1])})],
  [/^\+([\d.]+)% to Critical Strike Multiplier with (.+)$/, m => ({critMulti: pct(m[1])})],
  [/^Counts as all One Handed Melee Weapon Types$/, {flavour: true}],
  [/^Attacks Chain an additional time/, {extraChain: 1}],
  [/^Hits with this Weapon have \+([\d.]+)% to Critical Strike Multiplier per Enemy Power$/, m => ({critMulti: pct(m[1]) * 3})],
  [/^Socketed Melee Gems have ([\d.]+)% increased Area of Effect$/, m => ({areaOfEffectPct: pct(m[1])})],
  [/^You have Vaal Pact while/, {vaalPact: 1}],
  [/^\(-?[\d.]+-[\d.]+\)% reduced Area of Effect/, {areaOfEffectPct: -.2}],
  [/^Critical Strikes with this Weapon do not deal extra Damage$/, {critMulti: -1}],
  [/^Gain a random Shrine Buff/, {shrine: 1}],
  [/^Enemies you Attack Reflect ([\d.]+) Physical Damage to you$/, m => ({selfDamagePerSecond: Number(m[1])})],
  [/^Culling Strike against (Burning|Frozen|Shocked|Ignited) Enemies$/, {cullingStrike: .1}],
  [/^Treats Enemy Monster (Elemental|Chaos) Resistance values as inverted$/, {enemyResistInverted: 1}],
  [/^Bow Knockback at Close Range$/, {knockback: 1}],
  [/^Enemies you inflict Bleeding on grant ([\d.]+)% increased Flask Charges$/, m => ({flaskChargeGainPct: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) Physical Damage against Bleeding Enemies$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Inflict Fire Exposure on Hit/, {enemyResistDown: .25}],
  [/^([\d.]+) Cinderflame, applying -([\d.]+)% to Fire Resistance$/, m => ({enemyResistDown: pct(m[2])})],
  [/^([\d.]+) Cold Damage taken per second per Frenzy Charge/, {damageTakenFlat: 50}],
  [/^Arrows Pierce all Targets/, {pierce: 1}],
  [/^Projectiles from Attacks Fork$/, {fork: 1}],
  [/^Projectiles from Attacks can Fork ([\d.]+) additional time$/, m => ({fork: Number(m[1])})],
  [/^Siege Ballista has \+1 to maximum number of Summoned Totems per 200 Dexterity$/, {totemLimit: 1}],
  [/^Shrapnel Ballista has \+1 to maximum number of Summoned Totems per 200 Strength$/, {totemLimit: 1}],
  [/^Attacks you use yourself Repeat an additional time$/, {moreDamagePct: .5}],
  [/^Attacks you use yourself have ([\d.]+)% more Attack Speed$/, m => ({attackSpeed: pct(m[1])})],
  [/^Trigger Socketed Minion Spells on Kill/, {triggerSocketed: 'minion'}],
  [/^Minion Spells Triggered by this Item/, {triggerSocketed: 'minion'}],
  [/^Create Consecrated Ground when you Shatter/, {consecratedOnShatter: 1}],
  [/^Arrows fired from the first firing points always Pierce$/, {pierce: 1}],
  [/^Arrows fired from the second firing points Fork$/, {fork: 1}],
  [/^Arrows fired from the third firing points Return to you$/, {projectileReturnChance: 1}],
  [/^Arrows fired from the fourth firing points Chain \+([\d.]+) times$/, m => ({extraChain: Number(m[1])})],
  [/^Arrows that Pierce have \+([\d.]+)% to Critical Strike Multiplier$/, m => ({critMulti: pct(m[1])})],
  [/^\+([\d.]+)% to Maximum Effect of Shock$/, m => ({shockEffectPct: pct(m[1])})],
  [/^Arrows deal ([\d.]+) to ([\d.]+) Added Fire Damage for each time they've Pierced$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Trigger a Socketed Spell when/, {triggerSocketed: 'spell'}],
  [/^Weapon Freezes a Target/, {triggerSocketed: 'spell'}],
  [/^Adds ([\d.]+) to ([\d.]+) Fire Damage to Hits with this Weapon against Blinded Enemies$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Regenerate ([\d.]+) Life over 1 second for each Spell you Cast$/, m => ({lifeRegenFlat: Number(m[1])})],
  [/^Projectiles cannot continue after colliding/, {restriction: 1}],
  [/^Enemies you Kill have a ([\d.]+)% chance to Explode, dealing a quarter of their maximum Life as Chaos Damage$/,
    m => ({explodeOnKillChance: pct(m[1]), explodeOnKillLifePct: .25})],
  [/^Attacks with this Weapon have ([\d.]+)% increased Elemental Damage$/, m => ({damagePct: pct(m[1])})],
  [/^Damage with Weapons Penetrates ([\d.]+)% Elemental Resistances$/, m => ({elementalPenetration: pct(m[1])})],
  [/^Your Critical Strike Chance is Lucky while on Low Life$/, {critLucky: 1}],
  [/^Critical Strikes deal no Damage$/, {critMulti: -1}],
  [/^([\d.]+) Lightning Damage taken per second per Power Charge/, {damageTakenFlat: 50}],
  [/^your Skills have dealt a Critical Strike Recently$/, {damageTakenFlat: 20}],
  [/^(Cold|Fire|Lightning) Exposure you inflict applies an extra -([\d.]+)%/, m => ({enemyResistDown: pct(m[2])})],
  [/^Take ([\d.]+) Cold Damage on reaching Maximum Power Charges$/, {damageTakenFlat: 100}],
  [/^Chaos Skills inflict up to ([\d.]+) Withered Debuffs/, m => ({witherChance: 1, witherStacks: Number(m[1])})],
  [/^Deal Triple Damage with Elemental Skills$/, {moreDamagePct: 2}],
  [/^Queen's Demand can Trigger Level ([\d.]+) (.+)$/, m => ({triggerSkill: m[2]})],
  [/^Maximum Critical Strike Chance is ([\d.]+)%$/, m => ({critChanceCap: pct(m[1])})],
  [/^Non-Critical Strikes deal no Damage$/, {nonCritNoDamage: 1}],
  [/^Reflects ([\d.]+) (Physical|Fire|Cold|Lightning) Damage to Attackers on Block$/,
    m => ({['reflectOnBlock' + m[2] + 'Damage']: Number(m[1])})],
  [/^When a nearby Minion dies, gain Rotten Bulwark/, {energyShield: 200}],
  [/^Socketed Spells are Supported by level ([\d.]+) (.+)$/, m => ({socketedSupport: m[2]})],
  [/^Totems have ([\d.]+)% increased Movement Speed$/, m => ({totemMovementSpeed: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) Physical Damage to Attacks and Spells per Siphoning Charge$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2 * 3})],
  [/^Take ([\d.]+) Physical Damage per Second per Siphoning Charge/, {damageTakenFlat: 50}],
  [/^Nearby Enemies have ([\d.]+)% increased Effect of Curses on them$/, m => ({curseEffectPct: pct(m[1])})],
  [/^Nearby allies gain ([\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^Spells deal added Chaos Damage equal to ([\d.]+)% of your maximum Life$/, m => ({damagePct: pct(m[1])})],
  [/^Elemental Ailments you inflict are Reflected to you$/, {ailmentReflect: 1}],
  [/^Elemental Damage with Hits is Lucky while you are Shocked$/, {hitLucky: 1}],
  [/^Damage Penetrates ([\d.]+)% Elemental Resistances while you are Chilled$/, m => ({elementalPenetration: pct(m[1])})],
  [/^Implicit Modifier magnitudes are doubled$/, {implicitEffectPct: 1}],

];
const BATCH3 = [
  [/^Grants Level ([\d.]+) (.+?), which will be used by/, m => ({grantedSkill: m[2]})],
  [/^Shield with no Shaper Memory Summoned$/, {restriction: 1}],
  [/^Maximum ([\d.]+) Remembrance$/, {restriction: 1}],
  [/^Immune to Freeze and Chill while Ignited$/, {freezeImmune: 1, chillImmune: 1}],
  [/^Voracious Flame$/, {damagePct: .1}],
  [/^Bitter Frost$/, {bitterFrost: 1}],
  [/^Socketed Gems fire ([\d.]+) additional Projectiles$/, m => ({additionalProjectiles: Number(m[1])})],
  [/^Socketed Gems fire Projectiles in a circle$/, {additionalProjectiles: 2}],
  [/^Minions deal ([\d.]+) to ([\d.]+) additional Physical Damage$/, m => ({minionDamageFlat: (Number(m[1]) + Number(m[2])) / 2})],
  [/^If you Consumed a corpse Recently, you and nearby Allies Regenerate ([\d.]+)% of Life per second$/, m => ({lifeRegenPct: pct(m[1])})],
  [/^Brand Skills have ([\d.]+)% increased Duration$/, m => ({skillDurationPct: pct(m[1])})],
  [/^On Killing a Poisoned Enemy, Enemies within/, {poisonSpread: 1}],
  [/^Allies Regenerate ([\d.]+) Life per second/, m => ({lifeRegenFlat: Number(m[1])})],
  [/^Your Chaos Damage has ([\d.]+)% chance to Poison Enemies$/, m => ({poisonChance: pct(m[1])})],
  [/^Shock Attackers for ([\d.]+) seconds on Block$/, {shockChance: .5}],
  [/^Every ([\d.]+) seconds, gain Avatar of Fire/, {damagePct: .1}],
  [/^Triggered Spells Poison on Hit$/, {poisonChance: 1}],
  [/^All Damage with Triggered Spells can Poison$/, {poisonChance: .3}],
  [/^You gain Phasing/, {phasing: 1}],
  [/^Gain \+([\d.]+) Life when you Taunt/, m => ({lifeOnHit: Number(m[1])})],
  [/^Enemies Taunted by your Warcries Explode on death/, {cut: true}],
  [/^Warcry Skills' Cooldown Time is ([\d.]+) seconds$/, {globalCooldownRecovery: .5}],
  [/^Life Leech from Hits with this Weapon is instant$/, {leechInstantPct: 1}],
  [/^Energy Shield Leech Effects .* are not removed/, {leechOverleech: 1}],
  [/^Maximum Recovery per Energy Shield Leech is Doubled$/, {energyShieldLeechCapPct: 1}],
  [/^Deal no Damage when not on Low Life$/, {damageRestriction: 1}],
  [/^Skills Chain an additional time while at maximum Frenzy Charges$/, {extraChain: 1}],
  [/^Critical Strikes do not inherently Freeze$/, {restriction: 1}],
  [/^Attacks with this Weapon deal ([\d.]+) to ([\d.]+) added Chaos Damage against$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Enemies affected by at least ([\d.]+) Poisons$/, {poisonChance: .2}],
  [/^Permanently Intimidate Enemies on Block$/, {intimidateChance: 1}],
  [/^-([\d.]+)% Chance to Block Attack Damage for every/, m => ({blockLossPerFireDamage: pct(m[1])})],
  [/^Scorch Enemies in Close Range when you Block$/, {enemyResistDown: .1}],
  [/^Your hits can't be Evaded$/, {hitChanceBonus: 1}],
  [/^Adds ([\d.]+) to ([\d.]+) Cold Damage to Retaliation Skills$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Chance to Block is Lucky$/, {blockLucky: 1}],
  [/^You and your Totems Regenerate ([\d.]+)% of Life per second for each Summoned Totem$/, m => ({lifeRegenPct: pct(m[1]) * 2})],
  [/^You can Cast an additional Brand$/, {additionalBrands: 1}],
  [/^Hex Reflection$/, {curseReflect: 1}],
  [/^Unaffected by Curses$/, {curseImmune: 1}],
  [/^Inflict Decay on Enemies you Curse/, {dotPct: .2}],
  [/^You have Phasing if you have Blocked Recently$/, {phasing: 1}],
  // Call to Arms keystone (Mutewind Pennant): warcries last twice as
  // long, grant no buff/charges — consumed in warcries.mjs.
  [/^Call to Arms$/, {callToArms: 1}],
  // Perfidy 3.19 lines: two banners, melee-hit stages, and the two
  // rolled banner buff mods (rolled/displayed/applied in pob-uniques).
  [/^You can have up to 2 Banners$/, {bannerLimitBonus: 1}],
  [/^Melee Hits grant 1 Stage to Banners, up to 5 per second$/,
    {meleeHitBannerStage: 1}],
  [/^<Two random Banner buff mods>$/, {perfidyBannerMods: 1}],
  // Worthy Causes (ascendancy) keeps the placed-banner Valour hook.
  [/^Having a placed Banner does not prevent you gaining Valour$/,
    {placedBannerGainValour: 1}],
  [/^([\d.]+)% increased Valour gained$/, m => ({valourGainPct: pct(m[1])})],
  [/^Reflects ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning) Damage to Attackers on Block$/,
    m => ({['reflectOnBlock' + m[3] + 'Damage']: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Totems which would be killed .* become Spectral Totems/, {totemLimit: 1}],
  [/^Skills used by Spectral Totems deal ([\d.]+)% less Damage$/, m => ({moreDamagePct: -pct(m[1]) * .5})],
  [/^Maximum ([\d.]+) Spectral Totems$/, {totemLimit: 4}],
  [/^\+([\d.]+)% to all maximum Resistances while Poisoned$/, m => ({maxResistance: pct(m[1])})],
  [/^Regenerate ([\d.]+) Energy Shield per Second per Poison on you/, m => ({esRegenFlat: Number(m[1]) * 3})],
  [/^Poisons on you expire ([\d.]+)% slower$/, {cut: true}],
  [/^You take Chaos Damage instead of Physical Damage from Bleeding$/, {bleedDamageTakenAsChaos: 1}],
  [/^Gain Arcane Surge when you deal a Critical Strike$/, {arcaneSurgeOnCrit: 1}],
  [/^Your Raised Spectres also gain Arcane Surge/, {minionPct: .1}],
  [/^Raised Spectres have ([\d.]+)% increased Area of Effect$/, m => ({areaOfEffectPct: pct(m[1])})],
  [/^Draugurflames burn enemies around you/, {damagePct: .1}],
  [/^Shocks you inflict spread to other Enemies/, {shockSpread: 1}],
  [/^Adds ([\d.]+) to ([\d.]+) Lightning Damage for each Shocked Enemy/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2 * 5})],
  [/^Chaos Damage taken does not bypass Energy Shield/, {chaosEsProtect: 1}],
  [/^([\d.]+)% of Chaos Damage taken does not bypass Energy Shield$/,
    m => ({chaosNoBypassPct: pct(m[1])})],
  [/^Reflect Shocks applied to you/, {shockReflect: 1}],
  [/^Trigger a Socketed Warcry Skill/, {triggerSocketed: 'warcry'}],
  [/^You lose all Endurance Charges on reaching maximum/, {chargeLossOnMax: 1}],
  [/^No Chance to Block$/, {block: -1}],
  [/^Shocks you when you reach Maximum Power Charges$/, {shockSelf: 1}],
  [/^When you Cast a Spell, Sacrifice all Mana/, {manaSacrifice: 1}],
  [/^equal to ([\d.]+)% of Sacrificed Mana/, m => ({damagePct: pct(m[1])})],
  [/^Spreads Tar when you Block$/, {enemySlowPct: .1}],
  [/^Sacrifice ([\d.]+)% of your Life when you Use or Trigger a Spell/, m => ({lifeSacrificePct: pct(m[1])})],
  [/^Unaffected by Ignite or Shock if Maximum Life and Maximum Mana are within/, {igniteImmune: 1, shockImmune: 1}],
  [/^Curse Enemies with (.+?) when you Block/, m => ({curseOnBlock: m[1]})],
  [/^You take ([\d.]+)% of Elemental Damage from Blocked Hits$/, m => ({blockDamageTakenPct: pct(m[1])})],
  [/^Nearby Enemies are Blinded while Physical Aegis/, {blindChance: 1}],
  [/^-([\d.]+)% to amount of Suppressed Spell Damage Prevented$/, m => ({suppressedDamagePrevented: -pct(m[1])})],
  [/^You take ([\d.]+)% of Damage from Blocked Hits$/, m => ({blockDamageTakenPct: pct(m[1])})],
  [/^Grants Level ([\d.]+) Savage Barnacle$/, {grantedSkill: 'Savage Barnacle'}],
  [/^Socketed Support Gems can also Support Skills from your Main Hand$/, {socketedSupport: 'mainHand'}],
  [/^Retaliation Skills deal ([\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^Damaging Retaliation Skills become Usable every ([\d.]+) seconds$/, {globalCooldownRecovery: .3}],
  [/^You have Unholy Might while you have no Energy Shield$/, {moreDamagePct: .3}],
  [/^Create Profane Ground instead of Consecrated Ground$/, {profaneInstead: 1}],
  [/^Damage taken from Blocked Hits cannot bypass Energy Shield$/, {chaosEsProtect: 1}],
  [/^Damage taken from Unblocked hits always bypasses Energy Shield$/, {esBypass: 1}],

];
const BATCH4 = [
  [/^Glancing Blows$/, {glancingBlows: 1}],
  [/^Socketed Gems Cost and Reserve Life instead of Mana$/, {socketedLifeCost: 1}],
  [/^Corrupted Soul$/, {corruptedSoul: 1}],
  [/^Divine Flesh$/, {divineFlesh: 1}],
  [/^Eternal Youth$/, {eternalYouth: 1}],
  [/^Everlasting Sacrifice$/, {everlastingSacrifice: 1}],
  [/^Immortal Ambition$/, {immortalAmbition: 1}],
  [/^Channelling Skills deal ([\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^Trigger Commandment of (.+?) on Critical Strike$/, m => ({triggerSkill: m[1]})],
  [/^You always Ignite while Burning$/, {igniteChance: 1}],
  [/^Shared Suffering$/, {ailmentSpread: 1}],
  [/^Nearby allies Recover ([\d.]+)% of your Maximum Life when you Die$/, m => ({lifeRegenPct: pct(m[1])})],
  [/^Your Lucky or Unlucky effects use the best or$/, {hitLucky: 1}],
  [/^worst from three rolls instead of two$/, {hitLucky: 1}],
  [/^Enemies Chilled by your Hits have Damage taken increased by Chill Effect$/, {enemyDamageTakenPct: .15}],
  [/^Chill Enemies as though dealing ([\d.]+)% more Damage$/, m => ({chillEffectPct: pct(m[1])})],
  [/^Hexes Transfer to all Enemies/, {curseSpread: 1}],
  [/^Arrows Pierce an additional Target$/, {pierce: 1}],
  // Drillneck: PoB gates this on PierceCount>=1 + Arrow keyword;
  // the engine folds pierceArrowDamagePct only then (not global).
  [/^Arrows deal ([\d.]+)% increased Damage with Hits and Ailments to Targets they Pierce$/, m => ({pierceArrowDamagePct: pct(m[1])})],
  [/^Trigger a Socketed Bow Skill/, {triggerSocketed: 'bow'}],
  [/^wielding a Bow, with a 1 second Cooldown$/, {triggerSocketed: 'bow'}],
  [/^Arrows Fork$/, {fork: 1}],
  [/^Regenerate ([\d.]+) Life per Second while in Blood Stance$/, m => ({lifeRegenFlat: Number(m[1])})],
  [/^Attack skills can have ([\d.]+) additional Totem Summoned/, m => ({totemLimit: Number(m[1])})],
  [/^Grants Call of Steel$/, {grantedSkill: 'Call of Steel'}],
  [/^Attacks that Fire Projectiles Consume up to ([\d.]+) additional Steel Shard$/, {steelShards: 1}],
  [/^Skills Fire ([\d.]+) additional Projectiles for 4 seconds after$/, m => ({additionalProjectiles: Number(m[1])})],
  [/^you consume a total of ([\d.]+) Steel Shards$/, {steelShards: 1}],
  [/^Consumes a Void Charge to Trigger Level ([\d.]+) Void Shot/, {triggerSkill: 'Void Shot'}],
  [/^([\d.]+) Maximum Void Charges$/, {voidCharges: 5}],
  [/^Gain a Void Charge every second$/, {voidCharges: 1}],
  [/^Bow Attacks Sacrifice a random Damageable Minion to fire ([\d.]+) additional Arrow$/, m => ({additionalProjectiles: Number(m[1])})],
  [/^Half of your Strength is added to your Minions$/, {minionPct: .2}],
  [/^With at least 1000 Strength, ([\d.]+)% of Damage dealt by your Raised Zombies is Leeched/, m => ({lifeLeech: pct(m[1])})],
  [/^Armour is increased by Overcapped Fire Resistance$/, {armorPct: .3}],
  [/^Minion Life is increased by their Overcapped Fire Resistance$/, {minionLifePct: .3}],
  [/^Socketed Warcry Skills have \+1 Cooldown Use$/, {globalCooldownRecovery: .3}],
  [/^When you Attack, take ([\d.]+)% of Life as Physical Damage for$/, m => ({lifeSacrificePct: pct(m[1])})],
  [/^each Warcry Exerting the Attack$/, {lifeSacrificePct: .05}],
  [/^Skills deal ([\d.]+)% more Damage for each Warcry Exerting them$/, m => ({moreDamagePct: pct(m[1]) * 2})],
  [/^Nearby corpses Explode when you Warcry/, {cut: true}],
  [/^Nearby Enemy Monsters have at least ([\d.]+)% of Life Reserved$/, m => ({enemyLifeReservedPct: pct(m[1])})],
  [/^Non-Instant Warcries ignore their Cooldown when Used$/, {globalCooldownRecovery: 1}],
  [/^Warcries Cost \+([\d.]+)% of Life$/, m => ({lifeSacrificePct: pct(m[1])})],
  [/^Physical Damage of Enemies Hitting you is Unlucky$/, {lessDamageTaken: .1}],
  [/^Link Skills can target Damageable Minions$/, {linkMinions: 1}],
  [/^Your Linked Minions take ([\d.]+)% less Damage$/, m => ({minionLessDamageTaken: pct(m[1])})],
  [/^On Killing a Rare monster, a random Linked Minion gains its Modifiers/, {minionPct: .2}],
  [/^Socketed Non-Channelling Bow Skills are Triggered by Snipe$/, {triggerSocketed: 'bow'}],
  [/^Socketed Triggered Bow Skills gain a 0.05 second Cooldown$/, {triggerSocketed: 'bow'}],
  [/^You can be Touched by Tormented Spirits$/, {flavour: true}],
  [/^Recover ([\d.]+) Life when you Suppress Spell Damage$/, m => ({lifeOnSuppress: Number(m[1])})],
  [/^(Lightning|Cold|Fire) Resistance is ([\d.]+)%$/, m => ({resistanceSet: pct(m[2])})],
  [/^Attacks have ([\d.]+)% Arcane Might$/, m => ({damagePct: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) Chaos Damage for each Curse on the Enemy$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2 * 2})],
  [/^Aspect of the Spider inflicts/, {enemySlowPct: .1}],
  [/^Gain a Spirit Charge every second$/, {spiritCharges: 1}],
  [/^Gain a Spirit Charge on Kill$/, {spiritCharges: 1}],
  [/^You lose all Spirit Charges when taking a Savage Hit$/, {spiritCharges: 1}],
  [/^Recover ([\d.]+)% of Life when you lose a Spirit Charge$/, m => ({lifeRegenPct: pct(m[1])})],
  [/^Recover ([\d.]+)% of Energy Shield when you lose a Spirit Charge$/, m => ({esRegenPct: pct(m[1])})],
  [/^Recover ([\d.]+)% of Life when you use a Mana Flask$/, m => ({flaskLifeRecoveryPct: pct(m[1])})],
  [/^Non-instant Mana Recovery from Flasks is also Recovered as Life$/, {flaskLifeRecoveryPct: .5}],
  [/^Summoned Raging Spirits' Hits always Ignite$/, {igniteChance: 1}],
  [/^Summoned Raging Spirits' Melee Strikes deal Fire-only Splash$/, {minionPct: .1}],
  [/^Damage to Surrounding Targets$/, {areaOfEffectPct: .1}],
  [/^Non-critical strikes deal ([\d.]+)% less Damage$/, m => ({moreDamagePct: -pct(m[1]) * .5})],
  [/^Spell Skills always deal Critical Strikes on final Repeat$/, {critChance: .2}],
  [/^Spell Skills cannot deal Critical Strikes except on final Repeat$/, {restriction: 1}],
  [/^Your Skills deal you ([\d.]+)% of Mana Spent/, {damageTakenFlat: 50}],
  [/^Curse Enemies which Hit you with a random Hex/, {curseOnHitTaken: 1}],
  [/^Can't use Chest armour$/, {restriction: 1}],
  [/^\+([\d.]+)% to Quality of Socketed Gems$/, m => ({socketedGemQuality: Number(m[1])})],
  [/^Socketed Skills deal Double Damage$/, {doubleDamageChance: 1}],
  [/^Minions have the same maximum number of Endurance, Frenzy and Power Charges as you$/, {minionCharges: 1}],
  [/^Minions count as having the same number of$/, {minionCharges: 1}],
  [/^Endurance, Frenzy and Power Charges as you$/, {minionCharges: 1}],
  [/^Projectiles cannot collide with Enemies in Close Range$/, {restriction: 1}],
  [/^Minions Recover ([\d.]+)% of their Life when they Block$/, m => ({minionLifePct: pct(m[1])})],
  [/^When an Enemy Hit deals Elemental Damage to you, their Resistance .* becomes zero/, {enemyResistDown: .4}],
  [/^Minions have ([\d.]+)% increased Critical Strike Chance per Maximum Power Charge/, m => ({minionCritChancePct: pct(m[1]) * 3})],
  [/^Minions can hear the whispers/, {minionPct: .1}],
  [/^Transfiguration of Soul$/, {damagePct: .15}],
  [/^Transfiguration of Body$/, {hpPct: .15}],
  [/^Transfiguration of Mind$/, {damagePct: .15}],
  [/^Nearby Enemies have -([\d.]+)% to all Resistances$/, m => ({enemyResistDown: pct(m[1])})],
  [/^Summoned Holy Relics have ([\d.]+)% reduced Cooldown Recovery Rate$/, m => ({globalCooldownRecovery: -pct(m[1])})],
  [/^Upfront Cost to Use or Trigger a Skill/, {triggerSocketed: 'spell'}],
  [/^Regenerate ([\d.]+) Energy Shield per second if all Equipped items are Corrupted$/, m => ({esRegenFlat: Number(m[1])})],
  [/^Your Energy Shield starts at zero$/, {restriction: 1}],
  [/^Strength provides no bonus to Maximum Life$/, {restriction: 1}],
  [/^Intelligence provides no inherent bonus to Maximum Mana$/, {restriction: 1}],
  [/^Nearby Allies have ([\d.]+)% Chance to Block Attack Damage per 100 Strength/, m => ({block: pct(m[1]) * 5})],
  [/^Nearby Allies have \+([\d.]+)% to Critical Strike Multiplier per 100 Dexterity/, m => ({critMulti: pct(m[1]) * 5})],

];
const BATCH5 = [
  [/^Trigger level ([\d.]+) (.+?) once every second$/i, m => ({triggerSkill: m[2]})],
  [/^Nearby Allies have ([\d.]+)% increased Cast Speed per 100 Intelligence/, m => ({castSpeed: pct(m[1]) * 3})],
  [/^Minions are Aggressive$/, {minionPct: .1}],
  [/^Enemies Cannot Leech Mana From you$/, {manaLeechProtect: 1}],
  [/^Rage grants Spell Damage instead of Attack Damage$/, {rageSpell: 1}],
  [/^Minions' Hits can only Kill Ignited Enemies$/, {restriction: 1}],
  [/^Socketed Rare Abyssal Jewels will be Consumed$/, {jewelConsume: 1}],
  [/^One modifier from Consumed Jewels will be retained$/, {jewelConsume: 1}],
  [/^Reflects ([\d.]+) to ([\d.]+) Lightning Damage to Attackers on Block$/,
    m => ({reflectOnBlockLightningDamage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Elemental Resistances are Zero$/, {resistanceSet: 0}],
  [/^Defences are Zero$/, {defencesZero: 1}],
  [/^Chaos Resistance is Zero$/, {chaosResistanceSet: 0}],
  [/^Life Leech from Exerted Attacks is instant$/, {leechInstantPct: 1}],
  [/^Non-Exerted Attacks deal no Damage$/, {damageRestriction: 1}],
  [/^Nearby Enemies have ([\d.]+)% increased Fire and Cold Resistances$/, m => ({enemyResistUp: pct(m[1])})],
  [/^\+([\d.]+)% to Critical Strike Chance while affected by Aspect of the Cat$/, m => ({critChance: pct(m[1])})],
  [/^Critical Strikes have ([\d.]+)% chance to Blind Enemies/, m => ({blindChance: pct(m[1])})],
  [/^Can be modified while Corrupted$/, {flavour: true}],
  [/^Can have up to ([\d.]+) Implicit Modifiers/, {flavour: true}],
  [/^Socketed Curse Gems have ([\d.]+)% increased Reservation Efficiency$/, m => ({manaReservationEfficiency: pct(m[1])})],
  [/^You and nearby allies gain ([\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^You and nearby Allies have ([\d.]+)% increased Mana Regeneration Rate$/, m => ({manaRegenPct: pct(m[1])})],
  [/^Spells have a ([\d.]+)% chance to deal Double Damage$/, m => ({spellDoubleDamageChance: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) (Cold|Fire|Lightning) Damage to Spells while no Life is Reserved$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Attack Skills have Added Lightning Damage equal to ([\d.]+)% of maximum Mana$/, m => ({damagePct: pct(m[1])})],
  [/^Your Fire Damage can Shock but not Ignite$/, {shockChance: .3, igniteChance: -1}],
  [/^Your Cold Damage can Ignite but not Freeze or Chill$/, {igniteChance: .3, freezeChance: -1}],
  [/^Your Lightning Damage can Freeze but not Shock$/, {freezeChance: .3, shockChance: -1}],
  [/^Physical Damage Reduction is zero$/, {physicalReductionSet: 0}],
  [/^Damage of Enemies Hitting you is Unlucky/, {lessDamageTaken: .1}],
  [/^You are Hexproof/, {curseImmune: 1}],
  [/^Lose all Power Charges when you Block$/, {chargeLossOnBlock: 1}],
  [/^You have Lesser (Brutal|Massive) Shrine Buff$/, {shrine: 1}],
  [/^You take ([\d.]+) Chaos Damage per second for 3 seconds on Kill$/, {damageTakenFlat: 30}],
  [/^Enemies Killed by your Hits are destroyed while Insane$/, {destroyOnKill: 1}],
  [/^Regenerate ([\d.]+)% Life over one second when Hit while Sane$/, m => ({lifeRegenPct: pct(m[1]) * .5})],
  [/^Enemy Projectiles Pierce you$/, {restriction: 1}],
  [/^Strength's Damage Bonus instead grants ([\d.]+)% increased Melee$/, m => ({damagePct: pct(m[1]) * 5})],
  [/^Physical Damage per ([\d.]+) Strength$/, {damagePct: .15}],
  [/^Chance to Block Spell Damage is Unlucky$/, {spellBlockLucky: -1}],
  [/^Always Poison on Hit against Cursed Enemies$/, {poisonChance: 1}],
  [/^Arctic Armour has no Reservation$/, {manaReservationEfficiency: .2}],
  [/^Evasion Rating is increased by Overcapped Cold Resistance$/, {evasionRatingPct: .3}],
  [/^Versatile Combatant$/, {versatileCombatant: 1}],
  [/^Projectile Attack Skills have ([\d.]+)% increased Critical Strike Chance$/, m => ({critChancePct: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) Physical Damage to Attacks while you have a Bestial Minion$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Projectiles from Attacks have 100% chance to inflict Bleeding/, {bleedChance: 1}],
  [/^Gain Maximum Life instead of Maximum Energy Shield from Equipped Armour/, {hpPct: .2}],
  [/^Socketed Minion Gems are Supported by Level ([\d.]+) Life Leech$/, {socketedSupport: 'Life Leech'}],
  [/^Minions cannot be Blinded$/, {minionBlindImmune: 1}],
  [/^Minions have ([\d.]+)% chance to Blind Enemies on hit$/, m => ({blindChance: pct(m[1])})],
  [/^Found Magic Items drop Identified$/, {flavour: true}],
  [/^Mana Reservation of Herald Skills is always ([\d.]+)%$/, {restriction: 1}],
  [/^Skills gain a Base Life Cost equal to ([\d.]+)% of Base Mana Cost$/, m => ({manaCostAsLifeCost: Number(m[1]) / 100})],
  [/^Skills gain a Base Energy Shield Cost/, {esCost: 1}],
  [/^Gems Socketed in Red Sockets have \+([\d.]+) to Level$/, m => ({socketedGemLevel: Number(m[1])})],
  [/^Gems Socketed in Green Sockets have \+([\d.]+)% to Quality$/, m => ({socketedGemQuality: Number(m[1])})],
  // Dialla's Malefaction blue-socket gem XP is settled per-socket in
  // unique-socketed (blueXpPct -> member xpFactor); it is not character
  // experience gain, so no stat channel here.
  [/^Gems Socketed in Blue Sockets gain ([\d.]+)% increased Experience$/, {}],
  [/^Gems Socketed always have the Quality bonus from Socket Colour$/, {socketedGemQuality: 10}],
  [/^Socketed Hex Curse Skills are Triggered by Doedre's Effigy/, {triggerSocketed: 'curse'}],
  [/^Hexes from Socketed Skills can apply ([\d.]+) additional Curses$/, m => ({additionalCurse: Number(m[1])})],
  [/^Enemies affected by your Spider's Webs deal ([\d.]+)% reduced Damage$/, m => ({lessDamageTaken: pct(m[1])})],
  [/^Enemies affected by your Spider's Webs have -([\d.]+)% to All Resistances$/, m => ({enemyResistDown: pct(m[1])})],
  [/^Chaos Damage taken does not bypass Minions' Energy Shield$/, {minionChaosEsProtect: 1}],
  [/^Minions have ([\d.]+)% faster start of Energy Shield Recharge$/, m => ({minionEsRechargePct: pct(m[1])})],
  [/^Minions Convert ([\d.]+)% of their Maximum Life to Maximum Energy Shield/, m => ({minionLifePct: .1})],
  [/^Gain a Divine Charge on Hit$/, {divineCharges: 1}],
  [/^You gain Divinity for ([\d.]+) seconds on reaching maximum Divine Charges$/, {divinity: 1}],
  [/^Lose all Divine Charges when you gain Divinity$/, {divineCharges: 1}],
  [/^Nearby Allies' Action Speed cannot be modified to below Base Value$/, {actionSpeedFloor: 1}],
  [/^Nearby Enemies cannot deal Critical Strikes$/, {lessDamageTaken: .05}],
  [/^Inflicts a random Hex on you when your Totems die$/, {curseSelf: 1}],
  [/^Minions gain ([\d.]+)% of Elemental Damage as Extra Chaos Damage$/, m => ({minionDamageMorePct: pct(m[1])})],
  [/^You lose all Endurance Charges when Hit$/, {chargeLossOnHit: 1}],
  [/^Aspect of the Cat has no Reservation$/, {manaReservationEfficiency: .15}],
  [/^Gain up to your maximum number of Frenzy and Power Charges/, {chargeGainMax: 1}],
  [/^Gain up to your maximum number of Frenzy and Endurance Charges/, {chargeGainMax: 1}],
  [/^You have Phasing while you have Cat's Stealth$/, {phasing: 1}],
  [/^You have Onslaught while you have Cat's Agility$/, {onslaughtPermanent: 1}],
  [/^Spell Skills deal no Damage$/, {damageRestriction: 1}],
  [/^Your Spells are disabled$/, {damageRestriction: 1}],
  [/^Minions have ([\d.]+)% chance to deal Double Damage per Fortification/, m => ({minionDoubleDamageChance: pct(m[1]) * 10})],
  [/^Gain up to maximum Endurance Charges when you take a Critical Strike$/, {chargeGainMax: 1}],
  [/^Your nearby party members maximum Endurance Charges is equal to yours$/, {chargeShareEndurance: 1}],
  [/^Share Endurance Charges with nearby party members$/, {chargeShareEndurance: 1}],
  [/^Gain an Endurance Charge when you are Hit$/, {enduranceChargeOnHitTaken: 1}],
  [/^Animated and Manifested Minions' Melee Strikes deal Splash$/, {minionPct: .1}],

];
const BATCH6 = [
  [/^Damage to surrounding targets$/, {areaOfEffectPct: .1}],
  [/^Animated and Manifested Minions' Melee Strikes deal ([\d.]+)% less Splash Damage$/, m => ({minionPct: -pct(m[1]) * .5})],
  [/^Armour also applies to (Lightning|Chaos|Fire|Cold) Damage taken from Hits$/, {armorAppliesElemental: 1}],
  [/^Lightning Resistance does not affect Lightning Damage taken$/, {restriction: 1}],
  [/^Nearby Enemies have Lightning Resistance equal to yours$/, {enemyResistSet: 1}],
  [/^Physical Damage taken bypasses Energy Shield$/, {esBypass: 1}],
  [/^Light Radius is based on Energy Shield instead of Life$/, {flavour: true}],
  [/^Chaos Damage is taken from Mana before Life$/, {damageFromManaPct: .5}],
  [/^Your Maximum Resistances are ([\d.]+)%$/, m => ({maxResistanceSet: pct(m[1])})],
  [/^Enemies on Fungal Ground you Kill Explode, dealing ([\d.]+)% of their Life as Chaos Damage$/,
    m => ({explodeOnFungalKillChaosLifePct: pct(m[1])})],
  [/^You have Fungal Ground around you while stationary$/, {fungalGroundStationary: 1}],
  [/^Inner Conviction$/, {innerConviction: 1}],
  [/^([\d.]+)% increased Rarity of Items Dropped by Slain Magic Enemies$/,
    m => ({biscoMagicRarity: pct(m[1])})],
  [/^([\d.]+)% increased Quantity of Items Dropped by Slain Normal Enemies$/,
    m => ({biscoNormalQuantity: pct(m[1])})],
  [/^Your Hits can only Kill Frozen Enemies$/, {hitsOnlyKillFrozen: 1}],
  [/^Curse Skills cost Life instead of Mana$/, {curseLifeCost: 1}],
  [/^Curse Aura Skills reserve Life instead of Mana$/, {curseLifeReserve: 1}],
  [/^Gain a random Blood Shrine buff every 10 seconds$/, {shrine: 1}],
  [/^Minions have \+([\d.]+)% chance to Suppress Spell Damage$/, m => ({minionSuppression: pct(m[1])})],
  [/^Freeze Chilled Enemies as though dealing ([\d.]+)% more Damage$/, m => ({freezeAsThoughMoreVsChilledPct: pct(m[1])})],
  [/^their Life as Lightning Damage which cannot Shock$/, {cut: true}],
  [/^Aspect of the Avian also grants/, {damagePct: .1}],
  [/^Temporal Rift has no Reservation$/, {manaReservationEfficiency: .2}],
  [/^Trigger a Socketed Spell on Unarmed Melee Critical Strike/, {triggerSocketed: 'spell'}],
  [/^\+([\d.]+)% to Unarmed Melee Attack Critical Strike Chance$/, m => ({critChance: pct(m[1])})],
  [/^Elemental Damage you Deal with Hits is Resisted by lowest Elemental Resistance/, {elementalPenetration: .2}],
  [/^Has an additional Implicit Mod$/, {flavour: true}],
  [/^-([\d.]+)% to all Resistances for each Corrupted Item Equipped$/, m => ({resistance: -pct(m[1]) * 5})],
  [/^Offering Skills Triggered this way also affect you$/, {attackSpeed: .1}],
  [/^Melee Hits from Strike Skills Fortify$/, {fortifyOnHitChance: 1}],
  [/^your maximum number of Crab Barriers$/, {crabBarriers: 1}],
  [/^Life Recovery from Regeneration is not applied$/, {restriction: 1}],
  [/^Regenerate ([\d.]+) Rage per second/, {ragePerSecond: 1}],
  [/^Does not delay Inherent Loss of Rage$/, {restriction: 1}],
  [/^Adds ([\d.]+) to ([\d.]+) Lightning Damage to Unarmed Melee Hits$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Adds ([\d.]+) to ([\d.]+) Lightning Damage to Spells while Unarmed$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Vaal Attack Skills you Use yourself Cost Rage/, {vaalRageCost: 1}],
  [/^Knockback direction is reversed$/, {knockback: 1}],
  [/^Arrows Pierce ([\d.]+) additional Targets$/, m => ({pierce: Number(m[1])})],
  [/^Melee Strike Skills deal Splash Damage/, {areaOfEffectPct: .2}],
  [/^Melee Hits with Strike Skills always Knockback$/, {knockback: 1}],
  [/^Trigger Socketed Curse Spell when you Cast a Curse Spell/, {triggerSocketed: 'curse'}],
  [/^Maximum Rage is Halved$/, {maxRageHalved: 1}],
  [/^Your Critical Strike Multiplier is ([\d.]+)%$/, m => ({critMultiSet: pct(m[1])})],
  [/^Critical Strikes do not inherently inflict non-Damaging Ailments$/, {restriction: 1}],
  [/^Inflict non-Damaging Ailments as though dealing ([\d.]+)% more Damage$/, m => ({nonDamagingAilmentEffect: pct(m[1])})],
  [/^Blight has ([\d.]+)% increased Hinder Duration$/, m => ({hinderDurationPct: pct(m[1])})],
  [/^Immune to Chill$/, {chillImmune: 1}],
  [/^Wintertide Brand has ([\d.]+)% increased Chill Effect$/, m => ({chillEffectPct: pct(m[1])})],
  [/^Non-Aura Curses you inflict are not removed from Dying Enemies$/, {curseSpread: 1}],
  [/^Enemies near corpses affected by your Curses are Blinded$/, {blindChance: 1}],
  [/^Enemies Killed near corpses affected by your Curses explode/, {cut: true}],
  [/^Socketed Projectile Spells deal ([\d.]+)% more Damage with Hits$/, m => ({moreDamagePct: pct(m[1])})],
  [/^Socketed Projectile Spells have \+([\d.]+) seconds to Cooldown$/, {restriction: 1}],
  [/^Socketed Projectile Spells fire ([\d.]+) additional Projectiles$/, m => ({additionalProjectiles: Number(m[1])})],
  [/^Socketed Projectile Spells fire Projectiles in a circle$/, {additionalProjectiles: 2}],
  [/^Socketed Projectile Spells have ([\d.]+)% less Skill Effect Duration$/, m => ({skillDurationPct: -pct(m[1])})],
  [/^Sacrifice ([\d.]+)% of Life to gain that much Energy Shield when you Cast a Spell$/, m => ({lifeSacrificePct: pct(m[1])})],
  [/^Skills Supported by Unleash have ([\d.]+)% increased Seal gain frequency$/, m => ({castSpeed: pct(m[1])})],
  [/^Minions have \+([\d.]+)% to (Cold|Fire|Lightning|Chaos) Resistance$/, m => ({minionResistance: pct(m[1])})],
  [/^Gain \+([\d.]+)% to Critical Strike Chance for 2 seconds after Spending/, m => ({critChance: pct(m[1])})],
  [/^Gain ([\d.]+)% increased Area of Effect for 2 seconds after Spending/, m => ({areaOfEffectPct: pct(m[1])})],
  [/^Create a Blighted Spore when/, {damagePct: .1}],
  [/^Attacks always inflict Bleeding while you have Cat's Stealth$/, {bleedChance: 1}],
  [/^You have Crimson Dance while you have Cat's Stealth$/, {crimsonDance: 1}],
  [/^Recover ([\d.]+)% of Life on Rampage$/, m => ({lifeRegenPct: pct(m[1])})],
  [/^Kills grant an additional Vaal Soul/, {vaalSouls: 1}],
  [/^Nearby Enemies Killed by anyone count as being Killed by you/, {killCredit: 1}],
  [/^their Maximum Life as Physical Damage$/, {cut: true}],
  [/^With a Murderous Eye Jewel Socketed, Intimidate Enemies/, {intimidateChance: 1}],
  [/^With a Searching Eye Jewel Socketed, Maim Enemies/, {maimChance: 1}],
  [/^You gain Onslaught for ([\d.]+) seconds on using a Vaal Skill$/, m => ({onslaughtOnVaalSeconds: Number(m[1])})],
  [/^Gain Rampage while at Maximum Endurance Charges$/, {rampage: 1}],
  [/^Lose all Endurance Charges when Rampage ends$/, {rampage: 1}],
  [/^With a Hypnotic Eye Jewel Socketed, gain Arcane Surge on Hit with Spells$/, {arcaneSurgeOnHit: 1}],
  [/^With a Ghastly Eye Jewel Socketed, Minions have ([\d.]+)% chance to gain Unholy Might/, m => ({minionPct: pct(m[1])})],
  [/^Linked Targets always count as in range/, {linkMinions: 1}],
  [/^Non-Curse Auras from your Skills only apply to you and Linked Targets$/, {restriction: 1}],
  [/^Gain Sacrificial Zeal when you use a Skill/, {damagePct: .2}],
  [/^Hits have ([\d.]+)% chance to ignore Enemy Physical Damage Reduction/, m => ({ignorePhysicalReductionChance: pct(m[1])})],
  [/^Removes Elemental Ailments on Rampage$/, {ailmentCleanse: 1}],
  [/^Gain Immunity to Physical Damage for 1.5 seconds on Rampage$/, {lessDamageTaken: .2}],
  [/^\+?\(-?[\d.]+-[\d.]+\) seconds to Avian's Might Duration$/, {damagePct: .05}],
  [/^Adds ([\d.]+) to ([\d.]+) (Cold|Lightning) Damage while you have Avian's Might$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Hexes applied by Socketed Curse Skills are Reflected back to you$/, {curseSelf: 1}],
  [/^You grant ([\d.]+) Frenzy Charges to allies on Death$/, m => ({frenzyToAlliesOnDeath: Number(m[1])})],
  [/^Your Hits can only Kill Frozen Enemies$/, {damageRestriction: 1}],
  [/^Minions convert ([\d.]+)% of Physical Damage to (Fire|Cold|Lightning|Chaos) Damage/, m => ({minionPct: pct(m[1]) * .5})],
  [/^Minions have ([\d.]+)% chance to Freeze, Shock and Ignite$/, m => ({freezeChance: pct(m[1]), shockChance: pct(m[1]), igniteChance: pct(m[1])})],
  [/^Lightning Skills have ([\d.]+)% chance to Poison on Hit$/, m => ({poisonChance: pct(m[1])})],
  [/^Chaos Skills have ([\d.]+)% chance to Ignite$/, m => ({igniteChance: pct(m[1])})],
  [/^Excommunicate Enemies on Melee Hit/, {enemyDamageTakenPct: .1}],
  [/^Melee Attacks have \+([\d.]+)% to Critical Strike Chance against Excommunicated/, m => ({critChance: pct(m[1])})],
  [/^Enemies take ([\d.]+)% increased Elemental Damage from your Hits for$/, m => ({enemyDamageTakenPct: pct(m[1]) * 5})],
  [/^each Withered you have inflicted on them$/, {enemyDamageTakenPct: .1}],

];
const BATCH7 = [
  [/^Your Hits cannot Penetrate or ignore Elemental Resistances$/, {restriction: 1}],
  [/^Unaffected by Chill while Leeching Mana$/, {chillImmune: 1}],
  [/^Unaffected by Shock while Leeching Energy Shield$/, {shockImmune: 1}],
  [/^Enemies in your Chilling Areas take ([\d.]+)% increased Lightning Damage$/, m => ({enemyDamageTakenPct: pct(m[1])})],
  [/^Raise Zombie does not require a corpse$/, {minionPct: .1}],
  [/^Your Raised Zombies count as corpses$/, {minionPct: .05}],
  [/^Remove an Ailment when you use a Flask/, {flaskCleanse: 1}],
  [/^Adds ([\d.]+) to ([\d.]+) Chaos Damage for each Spider's Web/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2 * 5})],
  [/^Eat a Soul when you Hit a Rare or Unique Enemy/, {soulEater: 1}],
  [/^\+?\(-?[\d.]+-[\d.]+\) to maximum number of Eaten Souls$/, {soulEater: 1}],
  [/^Grants Malachai's Endurance, Frenzy and Power/, {chargeGainMax: 1}],
  [/^Creates a Smoke Cloud on Rampage$/, {blindChance: .5}],
  [/^Gain Unholy Might for ([\d.]+) seconds on Rampage$/, {moreDamagePct: .3}],
  [/^Attacks have ([\d.]+)% chance to Poison while at maximum Frenzy Charges$/, m => ({poisonChance: pct(m[1])})],
  [/^Enemies you kill are Shocked$/, {shockChance: 1}],
  [/^Critical Strikes with Spells inflict Impale$/, {impaleChance: 1}],
  [/^Flasks gain ([\d.]+) Charge per second if you've Hit a Unique Enemy Recently$/, m => ({flaskChargesPerSecond: Number(m[1])})],
  [/^You only lose ([\d.]+) Crab Barriers/, {crabBarriers: 1}],
  [/^Moving while Bleeding doesn't cause you to take extra Damage$/, {bleedImmune: 1}],
  [/^Bleeding on you expires ([\d.]+)% slower while Moving$/, {cut: true}],
  [/^\+([\d.]+)% to Chaos Resistance while stationary$/, m => ({chaosResistance: pct(m[1])})],
  [/^Unaffected by (Burning|Shocked|Chilled|Desecrated) Ground$/, {groundImmune: 1}],
  [/^Immune to Burning Ground, Shocked Ground and Chilled Ground$/, {groundImmune: 1}],
  [/^You and Enemies in your Presence count as moving/, {movementSpeed: .1}],
  [/^Totems Reflect ([\d.]+)% of their maximum Life as Fire Damage/, m => ({totemReflectFireLifePct: pct(m[1])})],
  [/^Socketed Slam Gems are Supported by Level ([\d.]+) Earthbreaker$/, {socketedSupport: 'Earthbreaker'}],
  [/^When you Kill an Ignited Enemy, inflict an equivalent Ignite/, {igniteSpread: 1}],
  [/^Burning Hoofprints$/, {flavour: true}],
  [/^Debilitate Enemies for ([\d.]+) Seconds when you Suppress/, {enemySlowPct: .2}],
  [/^Regenerate ([\d.]+) Life per second while moving$/, m => ({lifeRegenFlat: Number(m[1])})],
  [/^Enemies Cannot Leech Life From you$/, {lifeLeechProtect: 1}],
  [/^Poison you inflict with Travel Skills is Reflected to you/, {cut: true}],
  [/^have fewer than ([\d.]+) Poisons on you$/, {restriction: 1}],
  [/^Quicksilver Flasks you Use also apply to nearby Allies$/, {movementSpeed: .2}],
  [/^Summoned (Phantasms|Raging Spirits) have ([\d.]+)% chance to refresh their Duration/, m => ({minionDurationPct: pct(m[2])})],
  [/^your maximum number of Power Charges$/, {maxPowerCharges: 1}],
  [/^Stun Threshold is based on ([\d.]+)% of your Mana/, {stunThresholdPct: 1}],
  [/^Gain Arcane Surge when you use a Movement Skill$/, {cut: true}],
  [/^Increases to Cast Speed from Arcane Surge also applies to Movement Speed$/, {movementSpeed: .1}],
  [/^All Damage inflicts Poison while affected by Glorious Madness$/, {poisonChance: 1}],
  [/^Enemies you Kill while affected by Glorious Madness have a ([\d.]+)% chance to Explode/, {cut: true}],
  [/^\+([\d.]+)% to Chaos Resistance during any Flask Effect$/, m => ({chaosResistance: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) Chaos Damage to Spells and Attacks during any Flask Effect$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Nearby Enemies are Scorched$/, {enemyResistDown: .1}],
  [/^Enemy for ([\d.]+) seconds, dealing ([\d.]+)% of the Killed Enemy's Life/, {cut: true}],
  [/^Take ([\d.]+) Fire Damage per Second while Flame-Touched$/, {damageTakenFlat: 100}],
  [/^Gain Adrenaline when you become Flame-Touched$/, {attackSpeed: .1, damagePct: .1}],
  [/^Lose Adrenaline when you cease to be Flame-Touched$/, {restriction: 1}],
  [/^When Hit, gain a random Movement Speed modifier/, {movementSpeed: .2}],
  [/^\+?\(-?[\d.]+-[\d.]+\) seconds to Avian's Flight Duration$/, {damagePct: .05}],
  [/^Regenerate ([\d.]+) Life per Second while you have Avian's Flight$/, m => ({lifeRegenFlat: Number(m[1])})],
  [/^Regenerate ([\d.]+) Mana per Second while you have Avian's Flight$/, m => ({manaRegenFlat: Number(m[1])})],
  [/^Summoned Skeleton Warriors are Permanent and Follow you$/, {minionPct: .1}],
  [/^Summon Skeletons cannot Summon more than ([\d.]+) Skeleton Warrior$/, {restriction: 1}],
  [/^Corrupted Blood cannot be inflicted on you$/, {bleedImmune: 1}],
  [/^Count as having maximum number of (Power|Frenzy|Endurance) Charges$/, {chargeGainMax: 1}],
  [/^Drops Shocked Ground while moving/, {shockChance: .3}],
  [/^For each nearby corpse, Regenerate ([\d.]+) Life per second$/, m => ({lifeRegenFlat: Number(m[1]) * 5})],
  [/^For each nearby corpse, ([\d.]+)% increased Movement Speed$/, m => ({movementSpeed: pct(m[1]) * 5})],
  [/^The Agnostic$/, {theAgnostic: 1}],
  [/^Aspect of the Spider can inflict Spider's Web on Enemies an additional time$/, {enemySlowPct: .1}],
  [/^You gain ([\d.]+) Grasping Vines when you take a Critical Strike$/, {graspingVines: 1}],
  [/^Nearby stationary Enemies gain a Grasping Vine/, {graspingVines: 1}],
  [/^All Damage inflicts Poison against Enemies affected by at least 3 Grasping Vines$/, {poisonChance: 1}],
  [/^You take ([\d.]+)% reduced Extra Damage from Critical Strikes by Poisoned Enemies$/, m => ({lessDamageTaken: pct(m[1])})],
  [/^Your Movement Speed is ([\d.]+)% of its base value$/, m => ({movementSpeedSet: pct(m[1])})],
  [/^Socketed Travel Skills deal ([\d.]+)% more Damage$/, {cut: true}],
  [/^Regenerate ([\d.]+) Life per second while Ignited$/, m => ({lifeRegenFlat: Number(m[1])})],
  [/^Enemies display their Monster Category$/, {flavour: true}],
  [/^You have Phasing if you've Killed Recently$/, {phasing: 1}],
  [/^Gain Adrenaline for ([\d.]+) seconds when Ward Breaks$/, {attackSpeed: .1}],
  [/^Modifiers to Minimum Endurance Charges instead apply to Minimum Brutal Charges$/, {brutalCharges: 1}],
  [/^Maximum Brutal Charges is equal to Maximum Endurance Charges$/, {brutalCharges: 1}],
  [/^Gain Brutal Charges instead of Endurance Charges$/, {brutalCharges: 1}],
  [/^Modifiers to Minimum Power Charges instead apply to Minimum Absorption Charges$/, {absorptionCharges: 1}],
  [/^Maximum Absorption Charges is equal to Maximum Power Charges$/, {absorptionCharges: 1}],
  [/^Gain Absorption Charges instead of Power Charges$/, {absorptionCharges: 1}],
  [/^You have Phasing if Energy Shield Recharge has started Recently$/, {phasing: 1}],
  [/^Chill Effect and Freeze Duration on you are based on ([\d.]+)% of Energy Shield$/, {chillImmune: 1}],
  [/^Supreme Decadence$/, {supremeDecadence: 1}],
  [/^Nearby Enemies are Crushed while you have at least ([\d.]+) Rage$/, {enemyDamageTakenPct: .15}],
  [/^Every ([\d.]+) seconds, gain one of the following for ([\d.]+) seconds:$/, {boundFate: 1}],
  [/^Your Hits are always Critical Strikes$/, {critChance: 1}],
  [/^Hits against you are always Critical Strikes$/, {damageTakenPct: .2}],
  [/^Attacks cannot Hit you$/, {evasion: .5}],
  [/^Attacks against you always Hit$/, {evasion: -.5}],
  [/^Your Damage with Hits is Lucky$/, {hitLucky: 1}],
  [/^Damage of Hits against you is Lucky$/, {damageTakenPct: .1}],
  [/^Enemy Hits inflict Temporal Chains on you$/, {curseSelf: 1}],
  [/^When you lose Temporal Chains you gain maximum Rage$/, {rageGainMax: 1}],
  [/^Immune to Curses while you have at least ([\d.]+) Rage$/, {curseImmune: 1}],
  [/^You count as on Full Life while you are Cursed with Vulnerability$/, {fullLifeCount: 1}],
  [/^You count as on Low Life while you are Cursed with Vulnerability$/, {lowLifeCount: 1}],
  [/^You are Cursed with Vulnerability$/, {damageTakenPct: .3}],
  [/^Deals ([\d.]+) Chaos Damage per second to nearby Enemies$/, m => ({damage: Number(m[1])})],
  [/^You have Culling Strike against Cursed Enemies$/, {cullingStrike: .1}],
  [/^Take ([\d.]+) Physical Damage when you use a Movement Skill$/, {cut: true}],
  [/^You have no Armour or Maximum Energy Shield$/, {defencesZero: 1}],
  [/^When you Kill a Rare monster, you gain its Modifiers for ([\d.]+) seconds$/, {headhunter: 1}],
  [/^Chill nearby Enemies when you Focus, causing ([\d.]+)% reduced Action Speed$/, m => ({enemySlowPct: pct(m[1])})],

];
const BATCH8 = [
  [/^Your Critical Strike Chance is Lucky while Focused$/, {critLucky: 1}],
  [/^Focus has ([\d.]+)% increased Cooldown Recovery Rate$/, m => ({focusCooldownRecoveryPct: pct(m[1])})],
  [/^Take no Burning Damage if you've stopped taking Burning Damage Recently$/, {igniteImmune: 1}],
  [/^Nearby Enemies Convert ([\d.]+)% of their Physical Damage to Fire$/, {lessDamageTaken: .05}],
  [/^You can have an Offering of each type$/, {offeringLimit: 3}],
  [/^Offering Skills have ([\d.]+)% reduced Duration$/, m => ({skillDurationPct: -pct(m[1])})],
  [/^Magic Utility Flasks cannot be Used$/, {restriction: 1}],
  [/^Leftmost ([\d.]+) Magic Utility Flasks constantly apply/, {flaskEffectPct: .5}],
  [/^Magic Utility Flask Effects cannot be removed$/, {flaskEffectPct: .2}],
  [/^Shocks you cause are reflected back to you$/, {shockReflect: 1}],
  [/^Your Minions use your Flasks when summoned$/, {minionFlask: 1}],
  [/^Minions have ([\d.]+)% reduced Flask Charges used$/, m => ({minionFlask: 1})],
  [/^Minions have ([\d.]+)% increased Flask Effect Duration$/, m => ({minionFlask: 1})],
  [/^Modifiers to Minimum Frenzy Charges instead apply to Minimum Affliction Charges$/, {afflictionCharges: 1}],
  [/^Maximum Affliction Charges is equal to Maximum Frenzy Charges$/, {afflictionCharges: 1}],
  [/^Gain Affliction Charges instead of Frenzy Charges$/, {afflictionCharges: 1}],
  [/^Non-Unique Utility Flasks you Use apply to Linked Targets$/, {flaskShare: 1}],
  [/^Melee Hits which Stun Fortify$/, {fortifyOnHitChance: 1}],
  [/^Enemies Ignited by you have ([\d.]+)% of Physical Damage they deal converted to Fire$/, {lessDamageTaken: .05}],
  [/^Enemies Shocked by you have ([\d.]+)% of Physical Damage they deal converted to Lightning$/, {lessDamageTaken: .05}],
  [/^Enemies Poisoned by you cannot deal Critical Strikes$/, {lessDamageTaken: .05}],
  [/^Grants Level ([\d.]+) Caustic Retribution$/, {grantedSkill: 'Caustic Retribution'}],
  [/^Grants Level ([\d.]+) Blazing Glare$/, {grantedSkill: 'Blazing Glare'}],
  [/^You have Acceleration Shrine Buff while affected by no Flasks$/, {shrine: 1}],
  [/^Enemies Blinded by you cannot inflict Damaging Ailments$/, {ailmentAvoidance: .3}],
  [/^Minions have ([\d.]+)% chance to Taunt on Hit with Attacks$/, m => ({tauntOnHit: pct(m[1])})],
  [/^Your Minions spread (Caustic|Burning) Ground on Death/, {minionPct: .1}],
  [/^Minions have ([\d.]+)% chance to Maim Enemies on Hit with Attacks$/, m => ({maimChance: pct(m[1])})],
  [/^Gain Soul Eater during any Flask Effect$/, {soulEater: 1}],
  [/^Lose all Eaten Souls when you use a Flask$/, {soulEater: 1}],
  [/^Implicit Modifier magnitudes are tripled$/, {implicitEffectPct: 2}],
  [/^Imbalanced Guard$/, {imbalancedGuard: 1}],
  [/^Utility Flasks gain ([\d.]+) Charges every 3 seconds$/, m => ({flaskChargesPerSecond: Number(m[1]) / 3})],
  [/^Flasks do not apply to you$/, {restriction: 1}],
  [/^Flasks you Use apply to your Raised Zombies and Spectres$/, {minionFlask: 1}],
  [/^Pact Skills have ([\d.]+)% increased Cast Speed$/, m => ({castSpeed: pct(m[1])})],
  [/^Pact Skills have ([\d.]+)% increased Cooldown Recovery Rate$/, m => ({globalCooldownRecovery: pct(m[1])})],
  [/^Pact Skills grant Boons instead of Afflictions$/, {pactBoons: 1}],
  [/^Gain Ward instead of ([\d.]+)% of Armour and Evasion Rating/, m => ({ward: 200})],
  [/^All Hits with your next Non-Channelling Attack .* will be Critical Strikes$/, {critChance: .3}],
  [/^Summon Skitterbots also summons a Scorching Skitterbot$/, {minionLimit: 1}],
  [/^Summoned Skitterbots' Auras affect you as well as Enemies$/, {damagePct: .1}],
  [/^Every ([\d.]+) seconds:$/, {periodicEffect: 1}],
  [/^Gain Elusive on reaching Low Life$/, {elusiveOnCrit: 1}],
  [/^You have Phasing while on Low Life$/, {phasing: 1}],
  [/^\+([\d.]+)% to Quality of all Skill Gems$/, m => ({socketedGemQuality: Number(m[1])})],
  [/^Envy has no Reservation$/, {manaReservationEfficiency: .2}],
  [/^(Precision|Hatred|Despair|Temporal Chains) has no Reservation/, {manaReservationEfficiency: .2}],
  [/^Gain additional Elemental Damage Reduction equal to half your Chaos Resistance$/, {lessDamageTaken: .15}],
  [/^Maximum Endurance, Frenzy and Power Charges is 0$/, {restriction: 1}],
  [/^Your Maximum Frenzy Charges is equal to your Maximum Power Charges$/, {maxFrenzyCharges: 1}],
  [/^Modifiers to Attributes instead apply to Omniscience$/, {omniscience: 1}],
  [/^\+([\d.]+)% to all Elemental Resistances per 15 Omniscience$/, m => ({resistance: .3})],
  [/^Attribute Requirements can be satisfied by ([\d.]+)% of Omniscience$/, {ignoreAttributeRequirements: 1}],
  [/^\+([\d.]+)% to Critical Strike Multiplier if you've gained a Power Charge Recently$/, m => ({critMulti: pct(m[1])})],
  [/^Cursed Enemies cannot inflict Elemental Ailments on You$/, {ailmentAvoidance: .3}],
  [/^Take ([\d.]+) Fire Damage when you Ignite an Enemy$/, {damageTakenFlat: 20}],
  [/^Enemies Cursed by you are Hindered if/, {hinderChance: 1}],
  [/^Your Curses have ([\d.]+)% increased Effect if/, m => ({curseEffectPct: pct(m[1])})],
  [/^Enemies Cursed by you take ([\d.]+)% increased Damage if/, m => ({enemyDamageTakenPct: pct(m[1])})],
  [/^Modifiers to number of Projectiles instead apply$/, {projectileSplit: 1}],
  [/^to the number of targets Projectiles Split towards$/, {projectileSplit: 1}],
  // Chained-projectile gain (Gloomfang): PoB models it as
  // NonChaosDamageGainAsChaos gated by StatThreshold Chain>=1
  // (ModCache), settling per conversion stage like every other
  // non-chaos-as-extra-chaos source. The engine folds this key into
  // extraNonChaosChaos only for a projectile skill that can chain.
  [/^Projectiles that have Chained gain ([\d.]+)% of Non-Chaos Damage as extra Chaos Damage$/,
    m => ({chainedExtraNonChaosChaos: pct(m[1])})],
  [/^Freezes you inflict spread to other Enemies/, {freezeSpread: 1}],
  [/^Chill Enemy for ([\d.]+) second when Hit/, {chillChance: 1}],
  [/^Blind Chilled Enemies on Hit$/, {blindChance: 1}],
  [/^Damage Penetrates ([\d.]+)% Cold Resistance against Chilled Enemies$/, m => ({elementalPenetration: pct(m[1])})],
  [/^(Precision|Hatred) has ([\d.]+)% increased Mana Reservation Efficiency$/, m => ({manaReservationEfficiency: pct(m[2])})],
  [/^Your Hits can't be Evaded by Blinded Enemies$/, {hitChanceBonus: .2}],
  [/^Damage Penetrates ([\d.]+)% Fire Resistance against Blinded Enemies$/, m => ({elementalPenetration: pct(m[1])})],
  [/^Life Flasks used while on Low Life apply Recovery Instantly$/, {flaskInstant: 1}],
  [/^Mana Flasks used while on Low Mana apply Recovery Instantly$/, {flaskInstant: 1}],
  [/^Gain Maddening Presence for ([\d.]+) seconds when you Kill a Rare/, {enemyDamageTakenPct: .1}],
  [/^Can't use Life Flasks$/, {restriction: 1}],
  [/^Can't use Mana Flasks$/, {restriction: 1}],
  [/^also applies to Effect of Arcane Surge on you/, {arcaneSurgeEffectPct: .5}],
  [/^You have Arcane Surge during Effect of any Mana Flask$/, {arcaneSurgeOnHit: 1}],
  [/^Mana Flask Effects are not removed when Unreserved Mana is Filled$/, {flaskEffectPct: .2}],
  [/^Mana Flask Effects do not Queue$/, {restriction: 1}],
  [/^On non-channelling Attack, set a Life Flask/, {flaskConsume: 1}],
  [/^For each Charge removed this way, that Attack gains \+([\d.]+)% to Damage over time Multiplier$/, m => ({dotPct: pct(m[1]) * 10})],
  [/^You have Scorching Conflux, Brittle Conflux and Sapping Conflux/, {conflux: 1}],
  [/^Lightning Damage of Enemies Hitting you is Lucky$/, {damageTakenPct: .1}],
  [/^Nearby Allies' Damage with Hits is Lucky$/, {hitLucky: 1}],
  [/^Primordial$/, {flavour: true}],
  [/^Blind does not affect your Light Radius$/, {flavour: true}],
  [/^Blind you inflict is Reflected to you$/, {blindReflect: 1}],
  [/^Modifiers to Claw (Damage|Attack Speed|Critical Strike Chance) also apply to Unarmed/, {damagePct: .1}],
  [/^\+([\d.]+)% to Chaos Resistance per 1% Lightning Resistance$/, m => ({chaosResistance: .3})],
  [/^Gain up to maximum Power Charges when you use a Vaal Skill$/, {chargeGainMax: 1}],
  [/^Chaos Damage can Ignite, Chill and Shock$/, {igniteChance: .3, chillChance: .3, shockChance: .3}],
  [/^Gain Soul Eater for ([\d.]+) seconds when you use a Vaal Skill$/, {soulEater: 1}],
  [/^Nearby Allies gain ([\d.]+)% of Life Regenerated per second$/, m => ({lifeRegenPct: pct(m[1])})],
  [/^Nearby Allies gain ([\d.]+)% increased Mana Regeneration Rate$/, m => ({manaRegenPct: pct(m[1])})],
  [/^Minions deal ([\d.]+) to ([\d.]+) additional Cold Damage$/, m => ({minionDamageFlat: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Minions deal no Non-Cold Damage$/, {restriction: 1}],
  [/^Gain Shaper's Presence for ([\d.]+) seconds when you kill a Rare/, {damagePct: .1}],
  [/^Can have ([\d.]+) additional Enchantment Modifiers$/, {flavour: true}],
  [/^Summoned Raging Spirits take ([\d.]+)% of their Maximum Life per second/, {minionDegen: 1}],
  [/^Taking Chaos Damage over Time heals you instead while Leeching Life$/, {chaosHeal: 1}],
  [/^Socketed Support Gems can also Support Skills from Equipped Body Armour$/, {socketedSupport: 'bodyArmour'}],
  [/^Lightning Damage with Non-Critical Strikes is Lucky$/, {hitLucky: 1}],
  [/^Critical Strike Chance is increased by Overcapped Lightning Resistance$/, {critChancePct: .5}],
  [/^Gain an Endurance Charge when you lose a Power Charge$/, {enduranceChargeOnHit: .5}],
  [/^You do not inherently take less Damage for having Fortification$/, {restriction: 1}],
  [/^Nearby Enemies are Covered in Ash$/, {enemyDamageTakenPct: .2}],
  [/^Cover Enemies in Ash when they Hit you$/, {enemyDamageTakenPct: .2}],
  [/^Enemies take ([\d.]+)% increased Damage for each type of Ailment/, m => ({enemyDamageTakenPct: pct(m[1]) * 3})],
  [/^Searing Exarch Item$/, {flavour: true}],
  [/^Eater of Worlds Item$/, {flavour: true}],
  [/^Critical Strikes inflict Malignant Madness/, {enemyDamageTakenPct: .1}],
  [/^Kill Enemies that have ([\d.]+)% or lower Life on Hit/, m => ({cullingStrike: pct(m[1])})],
  [/^Implicit Modifiers Cannot Be Changed$/, {flavour: true}],
  [/^Has Elder, Shaper and all Conqueror Influences$/, {flavour: true}],

];
const BATCH9 = [
  [/^The stars are aligned/, {conflux: 1}],
  [/^You have Elemental Conflux if the stars are aligned$/, {conflux: 1}],
  [/^Skills Cost Energy Shield instead of Mana or Life$/, {esCost: 1}],
  [/^-([\d.]+)% to all Resistances per Minion/, m => ({resistance: -pct(m[1]) * 5})],
  [/^Minions gain added Resistances equal to ([\d.]+)% of your Resistances$/, m => ({minionResistance: .3})],
  [/^Nova Spells have ([\d.]+)% less Area of Effect$/, m => ({areaOfEffectPct: -pct(m[1])})],
  [/^Nova Spells Cast at the targeted location/, {damagePct: .1}],
  [/^When you Kill a Shocked Enemy, inflict an equivalent Shock/, {shockSpread: 1}],
  [/^Enemies Ignited by you take Chaos Damage instead of Fire Damage from Ignite$/, {igniteChaos: 1}],
  [/^Withered does not expire on Enemies Ignited by you$/, {witherEffectPct: .5}],
  [/^Melee Attacks have ([\d.]+)% chance to cause Bleeding$/, m => ({bleedChance: pct(m[1])})],
  [/^Melee Attacks have ([\d.]+)% chance to Poison on Hit$/, m => ({poisonChance: pct(m[1])})],
  [/^The Effect of Chill on you is reversed$/, {chillReversed: 1}],
  [/^Socketed Golem Skills gain ([\d.]+)% of Maximum Life as Extra Maximum Energy Shield$/, m => ({minionLifePct: pct(m[1])})],
  [/^Your spells have ([\d.]+)% chance to Shock against Frozen Enemies$/, m => ({shockChance: pct(m[1])})],
  [/^Herald of Thunder has ([\d.]+)% increased Mana Reservation Efficiency$/, m => ({manaReservationEfficiency: pct(m[1])})],
  [/^\+([\d.]+)% to (Fire|Cold|Lightning|Chaos) Resistance while affected by Herald/, m => ({resistance: pct(m[1])})],
  [/^Gain Adrenaline for ([\d.]+) seconds on Kill$/, {attackSpeed: .1, damagePct: .1}],
  [/^You can apply one fewer Curse$/, {additionalCurse: -1}],
  [/^You can inflict an additional Ignite on each Enemy$/, {igniteStacks: 1}],
  [/^Socketed Gems have no Reservation$/, {manaReservationEfficiency: 1}],
  [/^Your Blessing Skills are Disabled$/, {restriction: 1}],
  // Fated End (3.19): Doom counts twice for curse effect, rolled Doom
  // gain rate, hexes expire 0.5s after reaching maximum Doom. Settled
  // in curse-gems.mjs through these stats.
  [/^Hexes you inflict have their Effect increased by twice their Doom instead$/, {fatedEnd: 1}],
  [/^Hexes have (-?[\d.]+)% increased Doom gain rate$/,
    m => ({fatedEndDoomGainRatePct: pct(m[1])})],
  [/^Hexes have (-?[\d.]+)% reduced Doom gain rate$/,
    m => ({fatedEndDoomGainRatePct: -pct(m[1])})],
  [/^Hexes expire 0\.5 seconds after reaching maximum Doom$/, {fatedEnd: 1}],
  [/^Inflict Hallowing Flame on Hit while on Consecrated Ground$/, {hallowingFlame: 1}],
  [/^Attacks inflict Unnerve on Critical Strike/, {enemyDamageTakenPct: .1}],
  [/^Spells inflict Intimidate on Critical Strike/, {intimidateChance: 1}],
  [/^Grants level ([\d.]+) Penance Mark$/i, {grantedSkill: 'Penance Mark'}],
  [/^Grants level ([\d.]+) Pacify$/i, {grantedSkill: 'Pacify'}],
  [/^Grants level ([\d.]+) Affliction$/i, {grantedSkill: 'Affliction'}],
  [/^Minions have ([\d.]+)% increased Area of Effect$/, m => ({areaOfEffectPct: pct(m[1])})],
  [/^([\d.]+) Physical Damage taken on Minion Death$/, {damageTakenFlat: 50}],
  [/^Maximum Quality is ([\d.]+)%$/, {flavour: true}],
  [/^Your Curse Limit is equal to your maximum Power Charges$/, {additionalCurse: 3}],
  [/^Steal Power, Frenzy, and Endurance Charges on Hit$/, {chargeSteal: 1}],
  [/^Total Recovery per second from Life Leech is Doubled$/, {lifeLeechCapPct: 1}],
  [/^Consumes Socketed Uncorrupted Support Gems/, {socketedSupport: 'consumed'}],
  [/^Can Consume ([\d.]+) Uncorrupted Support Gems$/, {socketedSupport: 'consumed'}],
  [/^Has not Consumed any Gems$/, {restriction: 1}],
  [/^You are Chilled when you are Poisoned$/, {chillSelf: 1}],
  [/^Non-Chilled Enemies you Poison are Chilled$/, {chillChance: 1}],
  [/^Poisoned Enemies you Kill with Hits Shatter$/, {destroyOnKill: 1}],
  [/^Socketed Gems have Elemental Equilibrium$/, {elementalEquilibrium: 1}],
  [/^Socketed Gems have Secrets of Suffering$/, {enemyResistDown: .15}],
  [/^\+([\d.]+)% to (Fire|Cold|Lightning) Resistance when Socketed with a (Red|Green|Blue) Gem$/, m => ({resistance: pct(m[1])})],
  [/^All Damage Taken from Hits can Ignite you$/, {igniteSelf: 1}],
  [/^All Damage Taken from Hits can Chill you$/, {chillSelf: 1}],
  [/^Socketed Golem Skills have ([\d.]+)% increased Attack and Cast Speed$/, m => ({minionAttackSpeed: pct(m[1])})],
  [/^Gain Onslaught for ([\d.]+) seconds when you Cast Socketed Golem Skill$/, {onslaughtOnGolem: 1}],
  [/^Nearby Enemies' Chaos Resistance is 0$/, {enemyResistDown: .4}],
  [/^Left Ring slot: Cover Enemies in Ash/, {enemyDamageTakenPct: .2}],
  [/^Right Ring slot: Cover Enemies in Frost/, {chillChance: 1}],
  [/^Ignited Enemies Killed by your Hits are destroyed$/, {destroyOnKill: 1}],
  [/^Socketed Golem Skills have ([\d.]+)% chance to Taunt on Hit$/, m => ({tauntOnHit: pct(m[1])})],
  [/^Socketed Golem Skills have Minions Regenerate ([\d.]+)% of Life per second$/, m => ({minionRegenPct: pct(m[1])})],
  [/^Lose all Power Charges on Critical Strike$/, {chargeLossOnCrit: 1}],
  [/^Curse Auras from Socketed Skills also affect you$/, {curseSelf: 1}],
  [/^Right ring slot: You cannot Regenerate Mana$/, {restriction: 1}],
  [/^Right ring slot: Regenerate ([\d.]+)% of Energy Shield per second$/, m => ({esRegenPct: pct(m[1])})],
  [/^Left ring slot: You cannot Recharge or Regenerate Energy Shield$/, {restriction: 1}],
  [/^Left ring slot: you and your Minions prevent \+([\d.]+)% of Reflected Elemental Damage$/, {reflectImmune: 1}],
  [/^Right ring slot: you and your Minions prevent \+([\d.]+)% of Reflected Physical Damage$/, {reflectImmune: 1}],
  [/^Left ring slot: Projectiles from Spells cannot Chain$/, {restriction: 1}],
  [/^Left ring slot: Projectiles from Spells Fork$/, {fork: 1}],
  [/^Right ring slot: Projectiles from Spells Chain \+([\d.]+) times$/, m => ({extraChain: Number(m[1])})],
  [/^Right ring slot: Projectiles from Spells cannot Fork$/, {restriction: 1}],
  [/^Projectiles from Spells cannot Pierce$/, {restriction: 1}],
  [/^Link Skills have ([\d.]+)% increased Cast Speed$/, m => ({castSpeed: pct(m[1])})],
  [/^Link Skills have ([\d.]+)% increased Skill Effect Duration$/, m => ({skillDurationPct: pct(m[1])})],
  [/^Linked Targets Cannot Die/, {linkMinions: 1}],
  [/^Lose no Experience when you die/, {flavour: true}],
  [/^Adds ([\d.]+) to ([\d.]+) Lightning Damage to Hits against Ignited Enemies$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Take ([\d.]+) Lightning Damage when Herald of Thunder Hits/, {damageTakenFlat: 30}],
  [/^each type of Elemental Ailment on Enemy$/, {enemyDamageTakenPct: .1}],
  [/^Adds ([\d.]+) to ([\d.]+) Cold Damage against Chilled Enemies$/, m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Your Cold Damage cannot Freeze$/, {restriction: 1}],
  [/^Spells cause you to gain Energy Shield equal to their Upfront$/, {esGainOnCast: 1}],
  [/^Cost every third time you Pay it$/, {esGainOnCast: 1}],
  [/^Can't use other Rings$/, {restriction: 1}],
  [/^Unaffected by Temporal Chains$/, {curseImmune: 1}],
  [/^Socketed Vaal Skills have ([\d.]+)% increased Aura Effect$/, m => ({auraEffectPct: pct(m[1])})],
  [/^Stun Threshold is based on Energy Shield instead of Life$/, {stunThresholdPct: .5}],
  [/^You are Chilled while you are Bleeding$/, {chillSelf: 1}],
  [/^Non-Chilled Enemies you inflict Bleeding on are Chilled$/, {chillChance: 1}],
  [/^Bleeding Enemies you Kill with Hits Shatter$/, {destroyOnKill: 1}],
  [/^Enemies Chilled by your Hits can be Shattered as though Frozen$/, {freezeChance: .3}],
  [/^Reflects opposite Ring$/, {ringReflect: 1}],
  [/^Targets are Unaffected by your Hexes$/, {restriction: 1}],
  [/^When ([\d.]+)% of your Hex's Duration Expires on an Enemy, Eat 1 Soul/, {soulEater: 1}],
  [/^Take ([\d.]+) Fire Damage when you Use a Skill$/, {damageTakenFlat: 50}],
  [/^Armour from Equipped Shield is doubled$/, {armorPct: .3}],
  [/^Gain no Armour from Equipped Body Armour$/, {restriction: 1}],
  [/^An Enemy Writhing Worm spawns every ([\d.]+) seconds$/, {wormSpawn: 1}],
  [/^Auras from (Chaos|Lightning|Cold|Physical|Fire) Skills at ([\d.]+)% of their value/, m => ({auraEffectPct: .5})],
  [/^Hits with Prismatic Skills always Sap$/, {enemyDamageTakenPct: .1}],

];
// Only faithful unconditional fallbacks remain. The old generic catch-alls
// (any "%" line -> damagePct, any "+N" line -> damage, any chance ->
// ailmentChance, Gain/Lose anything -> damage/life) were substitutes for
// lines whose real system is not implemented here; per AGENTS.md those
// lines stay ineffective and labelled as such instead of leaking panel
// numbers (e.g. Presence of Chayula life->ES conversion gave +20% damage).
const FALLBACKS = [
  [/^Regenerate ([\d.]+) Life per second$/i, m => ({regen: Number(m[1])})],
  [/^Regenerate ([\d.]+) Mana per second$/i, m => ({bonusManaRegen: Number(m[1])})],
  [/^Regenerate ([\d.]+) Energy Shield per second$/i,
    m => ({energyShieldRegenPerSecond: Number(m[1])})],
  [/^Cannot (.+)$/, {restriction: 1}],
  [/^You cannot (.+)$/, {restriction: 1}],
  [/^Deal no (.+) Damage$/, {damageRestriction: 1}],
  [/^Hits (?:with this Weapon )?always (Ignite|Freeze|Shock|Chill|Poison|Bleed)/,
    m => ({[{ignite:'igniteChance',freeze:'freezeChance',shock:'shockChance',chill:'chillChance',poison:'poisonChance',bleed:'bleedChance'}[m[1].toLowerCase()]]: 1})],
  [/Penetrate ([\d.]+)% (?:Elemental|Fire|Cold|Lightning|Chaos) Resistances?/, m => ({elementalPenetration: pct(m[1])})],
  [/^([\d.]+)% of (Physical|Fire|Cold|Lightning|Chaos) Damage taken as (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({[m[2].toLowerCase() + 'TakenAs' + m[3]]: pct(m[1])})],
  [/^-([\d.]+) Physical Damage taken from (Attack )?Hits$/, m => ({flatPhysicalReduction: Number(m[1])})],
  [/^\+([\d.]+)% to Damage over Time Multiplier/, m => ({dotPct: pct(m[1])})],
  [/^Reserves ([\d.]+)% of (Life|Mana)$/, m => ({reservationPct: pct(m[1])})],
  [/^Manifested (.+)$/, {manifested: 1}],
  [/^Melee Hits count as Rampage Kills$/, {rampage: 1}],
  [/^This Weapon's Critical Strike Chance is ([\d.]+)%$/, m => ({critChance: pct(m[1])})],
  [/^Herald of (.+) has ([\d.]+)% increased Buff Effect$/, m => ({auraEffectPct: pct(m[2])})],
  [/^Gain a (Power|Frenzy|Endurance) Charge/, m => ({['gain' + m[1] + 'Charge']: 1})],
  [/^([\d.]+)% chance to gain a (Power|Frenzy|Endurance) Charge/, m => ({['gain' + m[2] + 'ChargeChance']: pct(m[1])})],
  // Faithful stat mapping for flask-effect lines; pobUniqueStats gates
  // these on real flask state, so they are true conditionals, not leaks.
  [/^([\d.]+)% (increased|reduced) Flask Charges gained during any Flask Effect$/,
    m => ({flaskChargeGainPct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^([\d.]+)% increased Mana Regeneration Rate during any Flask Effect$/, m => ({manaRegenPct: pct(m[1])})],
  [/^([\d.]+)% increased Movement Speed during any Flask Effect$/, m => ({movementSpeed: pct(m[1])})],
  [/^([\d.]+)% increased Elemental Damage during any Flask Effect$/, m => ({elementalDamagePct: pct(m[1])})],
  [/^([\d.]+)% increased Energy Shield Recharge Rate during any Flask Effect$/, m => ({energyShieldRechargePct: pct(m[1])})],
];


// B7: conversion / extra-damage and ailment-specific lines. Keys land in
// the real channels: conversion.mjs (convert<From>To<To>,
// extra<From>As<To>, random-element groups, dealNo<Type>,
// <type>DamageCan<Ailment> eligibility), engine applyHitEffects
// (duration/effect/chance/reflect), player-ailments.mjs (immune,
// chance-to-be, reapply locks), allies.mjs (minion conversion/gain) and
// defense.mjs (enemy physical conversion). Lines that need live state
// beyond the conditional context (socketed gem colours, enemy chill/shock
// magnitude, split-line fragments) are folded in
// src/combat/unique-conversion-ailments.mjs and cut here.
const B7_RULES = [
  // --- Conversion / gain as extra ---
  [/^Hits with this Weapon gain ([\d.]+)% of Physical Damage as Extra Cold or Lightning Damage$/,
    m => ({extraPhysicalAsColdOrLightning: pct(m[1])})],
  [/^Gain ([\d.]+)% of Weapon Physical Damage as Extra Damage of a random Element$/,
    m => ({weaponPhysAsExtraRandomElement: pct(m[1])})],
  [/^Gain ([\d.]+)% of Weapon Physical Damage as Extra Damage of each Element$/,
    m => ({weaponPhysAsExtraFire: pct(m[1]), weaponPhysAsExtraCold: pct(m[1]),
      weaponPhysAsExtraLightning: pct(m[1])})],
  [/^Gain ([\d.]+)% of Non-Chaos Damage as Extra Chaos Damage$/,
    m => ({extraNonChaosChaos: pct(m[1])})],
  [/^Gain ([\d.]+)% of (Physical|Fire|Cold|Lightning|Chaos) Damage as Extra (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({['extra' + m[2] + 'As' + m[3]]: pct(m[1])})],
  [/^([\d.]+)% of Physical Damage (?:from Hits with this Weapon is Converted|converted) to a random Element$/,
    m => ({convertPhysicalToRandomElement: pct(m[1])})],
  [/^([\d.]+)% of (Physical|Fire|Cold|Lightning|Chaos) Damage [Cc]onverted to (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({['convert' + m[2] + 'To' + m[3]]: pct(m[1])})],
  [/^Minions gain ([\d.]+)% of Physical Damage as Extra (Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({['minionExtraPhysicalAs' + m[2]]: pct(m[1])})],
  [/^Minions gain ([\d.]+)% of Elemental Damage as Extra Chaos Damage$/,
    m => ({minionExtraElementalAsChaos: pct(m[1])})],
  [/^Minions deal no Non-(Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({['minionDealNoNon' + m[1]]: 1})],
  [/^([\d.]+)% of Maximum Life Converted to Energy Shield$/,
    m => ({lifeConvertedToES: pct(m[1])})],
  [/^Gain ([\d.]+)% of Maximum Mana as Extra Maximum Energy Shield$/,
    m => ({manaAsExtraES: pct(m[1])})],
  [/^Nearby Enemies Convert ([\d.]+)% of their Physical Damage to (Fire|Cold|Lightning|Chaos)$/,
    m => ({['enemyPhysicalConvertedTo' + m[2]]: pct(m[1])})],
  [/^Enemies (Ignited|Shocked) by you have ([\d.]+)% of Physical Damage they deal converted to (Fire|Lightning)$/,
    m => ({['enemyPhysicalConvertedTo' + m[3] + 'If' + m[1]]: pct(m[2])})],
  // --- Deal no X Damage restrictions ---
  [/^Deal no (Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage$/,
    m => ({['dealNo' + m[1]]: 1})],
  [/^Deal no Non-(Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage$/,
    m => ({['dealNoNon' + m[1]]: 1})],
  [/^Deal no Physical or Elemental Damage$/,
    {dealNoPhysical: 1, dealNoElemental: 1}],
  [/^Cannot deal non-(Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({['dealNoNon' + m[1]]: 1})],
  [/^Spell Skills deal no Damage$/, {spellDealNoDamage: 1}],
  [/^You can only deal Damage with this Weapon or Ignite$/,
    {spellDealNoDamage: 1, onlyWeaponOrIgnite: 1}],
  [/^Non-Critical Strikes deal no Damage$/, {nonCritNoDamage: 1}],
  // --- Ailment eligibility: can / cannot ---
  [/^Your (Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage can (Chill|Freeze|Shock|Ignite|Poison) but not (Chill|Freeze|Shock|Ignite)(?: or (Chill|Freeze|Shock|Ignite))?$/,
    m => ({[m[1].toLowerCase() + 'DamageCan' + m[2]]: 1,
      [m[1].toLowerCase() + 'DamageCannot' + m[3]]: 1,
      ...(m[4] ? {[m[1].toLowerCase() + 'DamageCannot' + m[4]]: 1} : {})})],
  [/^Your (Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage can (Chill|Freeze|Shock|Ignite|Poison)$/,
    m => ({[m[1].toLowerCase() + 'DamageCan' + m[2]]: 1})],
  [/^(Physical|Fire|Cold|Lightning|Chaos) Damage can Ignite, Chill and Shock$/,
    m => ({[m[1].toLowerCase() + 'DamageCanIgnite']: 1,
      [m[1].toLowerCase() + 'DamageCanChill']: 1,
      [m[1].toLowerCase() + 'DamageCanShock']: 1})],
  [/^All Damage (?:with Hits )?can (Chill|Freeze|Shock|Ignite|Poison)$/,
    m => ({['allDamageCan' + m[1]]: 1})],
  [/^All Damage with Triggered Spells can Poison$/,
    {triggeredSpellsCanPoison: 1}],
  [/^Cannot inflict (Ignite|Chill|Freeze|Shock)$/,
    m => ({['cannot' + m[1]]: 1})],
  [/^Cannot inflict (Freeze|Chill) or (Freeze|Chill)$/,
    m => ({['cannot' + m[1]]: 1, ['cannot' + m[2]]: 1})],
  [/^Cannot Ignite, Chill, Freeze or Shock$/,
    {cannotIgnite: 1, cannotChill: 1, cannotFreeze: 1, cannotShock: 1}],
  [/^Your (Physical|Fire|Cold|Lightning|Chaos) Damage cannot (Chill|Freeze|Shock|Ignite|Poison)$/,
    m => ({[m[1].toLowerCase() + 'DamageCannot' + m[2]]: 1})],
  [/^Critical Strikes do not inherently Freeze$/, {critNoInherentFreeze: 1}],
  [/^Critical Strikes do not inherently inflict non-Damaging Ailments$/,
    {critNoInherentNonDamaging: 1}],
  [/^Cannot Poison Enemies with at least ([\d.]+) Poisons on them$/,
    m => ({cannotPoisonAtStacks: Number(m[1])})],
  // --- Ailment duration / effect / chance ---
  [/^([\d.]+)% increased (Chill|Shock|Freeze) Duration on Enemies$/,
    m => ({[m[2].toLowerCase() + 'DurationPct']: pct(m[1])})],
  [/^([\d.]+)% less Duration of Ignites you inflict$/,
    m => ({igniteDurationLessPct: pct(m[1])})],
  [/^([\d.]+)% less (Poison|Ignite|Bleeding) Duration$/,
    m => ({[{Poison:'poison',Ignite:'ignite',Bleeding:'bleed'}[m[2]] + 'DurationLessPct']: pct(m[1])})],
  [/^([\d.]+)% increased Effect of (Cold|Lightning|Fire|Elemental|Non-Damaging) Ailments$/,
    m => m[2] === 'Cold' ? {chillEffectPct: pct(m[1]), freezeEffectPct: pct(m[1])}
      : m[2] === 'Lightning' ? {shockEffectPct: pct(m[1])}
      : m[2] === 'Fire' ? {scorchEffectPct: pct(m[1])}
      : {nonDamagingAilmentEffect: pct(m[1])}],
  [/^([\d.]+)% increased Effect of (Shock|Chill|Scorch|Freeze)$/,
    m => ({[m[2].toLowerCase() + 'EffectPct']: pct(m[1])})],
  [/^Freeze Chilled Enemies as though dealing ([\d.]+)% more Damage$/,
    m => ({freezeAsThoughMoreVsChilledPct: pct(m[1])})],
  [/^Hits with this Weapon Shock Enemies as though dealing ([\d.]+)% more Damage$/,
    m => ({shockAsThoughMorePct: pct(m[1])})],
  [/^([\d.]+)% chance to inflict Bleeding on Critical Strike with Attacks$/,
    m => ({bleedChanceOnCrit: pct(m[1])})],
  [/^([\d.]+)% chance for Poisons inflicted with this Weapon to deal ([\d.]+)% more Damage$/,
    m => ({poisonMoreChance: pct(m[1]), poisonMorePct: pct(m[2])})],
  [/^([\d.]+)% chance to inflict an additional Poison on the same Target when you inflict Poison$/,
    m => ({additionalPoisonChance: pct(m[1])})],
  [/^Inflict ([\d.]+) additional Poisons/,
    m => ({additionalPoisons: Number(m[1])})],
  [/^when you inflict Poison with this weapon$/, {cut: true}],
  [/^You can inflict an additional Ignite on each Enemy$/,
    {additionalIgnites: 1}],
  [/^([\d.]+)% increased Damage with Ignite inflicted on Chilled Enemies$/,
    m => ({igniteDamageVsChilledPct: pct(m[1])})],
  [/^Weapon Freezes a Target, with a ([\d.]+) second Cooldown$/,
    m => ({freezeTargetCooldown: Number(m[1])})],
  [/^([\d.]+)% chance to create Chilled Ground when you Freeze an Enemy$/,
    m => ({chilledGroundOnFreezeChance: pct(m[1])})],
  [/^([\d.]+)% increased Effect of Chilled Ground$/,
    m => ({chilledGroundEffectPct: pct(m[1])})],
  [/^([\d.]+)% chance to create Chilled Ground when Hit with an Attack$/,
    m => ({chilledGroundOnHitTakenChance: pct(m[1])})],
  [/^Shock Attackers for ([\d.]+) seconds on Block$/,
    m => ({shockAttackersOnBlockDuration: Number(m[1])})],
  [/^([\d.]+)% chance to (?:inflict )?(Scorch|Brittle|Sap)(?: Enemies)?$/,
    m => ({[m[2].toLowerCase() + 'Chance']: pct(m[1])})],
  [/^([\d.]+)% increased Effect of Impales inflicted with Spells$/,
    m => ({impaleEffectSpellPct: pct(m[1])})],
  [/^([\d.]+)% chance on Melee Hit for the Strongest Impale on target to last for 1 additional Hit$/,
    m => ({impaleStrongestExtraHitChance: pct(m[1])})],
  [/^([\d.]+)% less Impale Duration$/,
    m => ({impaleDurationLessPct: pct(m[1])})],
  [/^Withered does not expire on Enemies Ignited by you$/,
    {witherNoExpireOnIgnited: 1}],
  [/^Non-Chilled Enemies you inflict Bleeding on are Chilled$/,
    {chillOnBleedInflict: 1}],
  [/^Cover Enemies in Ash when they Hit you$/, {ashOnHitTaken: 1}],
  [/^Take ([\d.]+) Fire Damage when you Ignite an Enemy$/,
    m => ({selfFireDamageOnIgnite: Number(m[1])})],
  // --- Player-side ailment state ---
  [/^Unaffected by Damaging Ailments$/,
    {igniteImmune: 1, bleedImmune: 1, poisonImmune: 1}],
  [/^\+([\d.]+)% chance to be (Shocked|Ignited|Chilled|Frozen|Poisoned)$/,
    m => ({['chanceToBe' + m[2]]: pct(m[1])})],
  [/^([\d.]+)% chance to Avoid being Poisoned$/,
    m => ({poisonAvoidance: pct(m[1])})],
  [/^([\d.]+)% increased (Shock|Chill|Freeze|Ignite) Duration on you$/,
    m => ({[m[2].toLowerCase() + 'DurationTakenPct']: pct(m[1])})],
  [/^([\d.]+)% reduced Effect of Chill on you$/,
    m => ({chillEffectTakenPct: -pct(m[1])})],
  [/^The Effect of Chill on you is reversed$/, {chillReversed: 1}],
  [/^You cannot be (Chilled|Frozen|Ignited|Shocked) for ([\d.]+) seconds after being (?:Chilled|Frozen|Ignited|Shocked)$/,
    m => ({['cannotReapply' + m[1] + 'Seconds']: Number(m[2])})],
  [/^All Damage Taken from Hits can Ignite you$/, {selfIgniteOnHitTaken: 1}],
  [/^All Damage Taken from Hits can Chill you$/, {selfChillOnHitTaken: 1}],
  [/^([\d.]+)% chance for Spell Hits against you to inflict Poison$/,
    m => ({poisonSelfOnSpellHitChance: pct(m[1])})],
  // Estimates removed: no channel in the single-target model, stay cut.
  [/^Draugurflames burn enemies around you/, {cut: true}],
  [/^Melee Strike Skills deal Splash Damage/, {cut: true}],
  [/^Chill Effect and Freeze Duration on you are based on/, {cut: true}],
  [/^Hits with Prismatic Skills always Sap$/, {cut: true}],
  // Ailment spread on inflict (Skysunder, Esh's Mirror, Storm's Gift,
  // The Halcyon): single-target model has no other enemies to spread
  // to; the old igniteSpread/shockSpread/freezeSpread keys had no
  // consumer. Kill-spread (B6 pending) is a different line.
  [/^(Ignites|Shocks|Freezes) you inflict .* spread to other Enemies/, {cut: true}],
];

// B7 mechanism switches consumed by conversion/engine/player-ailments;
// they survive the conditional-line filter below (their text mentions
// enemy/player states but the switch itself is unconditional).
const B7_FLAG_KEYS = new Set(['witherNoExpireOnIgnited', 'igniteChaos',
  'chillOnBleedInflict', 'ashOnHitTaken', 'selfIgniteOnHitTaken',
  'selfChillOnHitTaken', 'triggeredSpellsCanPoison', 'onlyWeaponOrIgnite',
  'spellDealNoDamage', 'nonCritNoDamage', 'critNoInherentFreeze',
  'critNoInherentNonDamaging', 'additionalIgnites', 'chillReversed',
  'freezeTargetCooldown', 'shockAttackersOnBlockDuration',
  'igniteDamageVsChilledPct', 'selfFireDamageOnIgnite',
  'poisonSelfOnSpellHitChance', 'enemyPhysicalConvertedToFireIfIgnited',
  'enemyPhysicalConvertedToLightningIfShocked']);

// Lines folded against live state in unique-conversion-ailments.mjs
// (socketed gem colours, enemy chill/shock magnitude, split-line pairs,
// Avatar of Fire / Glorious Madness / exert gates). Cut here so the text
// channel never double-counts them.
const B7_IMPLEMENTED_LINES = [
  /^Gain [\d.]+% of Cold Damage as Extra Fire Damage per 1% Chill Effect on Enemy$/,
  /^Gain [\d.]+% of Cold Damage as Extra Fire Damage against Frozen Enemies$/,
  /^Gain [\d.]+% of Lightning Damage as Extra Cold Damage per 2% Shock Effect on Enemy$/,
  /^Attack Skills gain [\d.]+% of Physical Damage as Extra Fire Damage per Socketed Red Gem$/,
  /^Minions convert [\d.]+% of Physical Damage to (Fire|Cold|Lightning|Chaos) Damage per (Socketed (Red|Green|Blue) Gem|Empty Socket)$/,
  /^[\d.]+% of Physical Damage Converted to Fire while you have Avatar of Fire$/,
  /^Non-Exerted Attacks deal no Damage$/,
  /^All Damage inflicts Poison while affected by Glorious Madness$/,
  /^Attacks always inflict Bleeding while you have Cat's Stealth$/,
  /^You have Crimson Dance while you have Cat's Stealth$/,
  /^You are Chilled while you are Bleeding$/,
  /^[\d.]+% chance to Avoid Elemental Ailments while Phasing$/,
  /^[\d.]+% increased Armour while not Ignited, Frozen or Shocked$/,
  /^[\d.]+% increased Damage with Hits and Ailments against Marked Enemy$/,
  // Split-line pairs settled by the fold (value fragment + condition fragment).
  /^[\d.]+% increased Elemental Damage with Hits and Ailments for$/,
  /^each type of Elemental Ailment on Enemy$/,
  /^Enemies take [\d.]+% increased Elemental Damage from your Hits for$/,
  /^each Withered you have inflicted on them$/,
  /^Attacks with this Weapon deal [\d.]+ to [\d.]+ added Chaos Damage against$/,
  /^Enemies affected by at least [\d.]+ Poisons$/,
];

// Abyssal-socket unique lines are implemented for real in the abyss
// system (src/game/abyss.mjs + abyssEquipmentStats in src/game/jewels.mjs
// + engine trigger/charge hooks), evaluated against the actual socketed
// and affecting abyss jewels. This text-only channel must return
// {cut:true} for them: no unconditional substitute, no double count.
const ABYSS_IMPLEMENTED_LINES = [
  /^Trigger Level 20 Spirit Burst when you Use a Skill while you have a Spirit Charge$/,
  /^\+1 to Maximum Spirit Charges per Abyss Jewel affecting you$/,
  /^Gain a Spirit Charge (on Kill|every second)$/,
  /^Gain 5% of Physical Damage as Extra Damage of each Element per Spirit Charge$/,
  /^You lose all Spirit Charges when taking a Savage Hit$/,
  /^Recover [\d.]+% of (Life|Energy Shield) when you lose a Spirit Charge$/,
  /^20% chance to Trigger Level 20 Shade Form when you Use a Socketed Skill$/,
  /^3% increased Maximum (Life|Mana) per Abyss Jewel affecting you$/,
  /^Penetrate 4% Elemental Resistances per Abyss Jewel affecting you$/,
  /^With a (Murderous|Searching|Hypnotic|Ghastly) Eye Jewel Socketed, /,
  /^Triggers Level 20 Death Walk when Equipped$/,
  /^[\d.]+% reduced Duration of Elemental Ailments on You while affected by a Rare Abyss Jewel$/,
  /^[\d.]+% increased Movement Speed while affected by a Magic Abyss Jewel$/,
  /^[\d.]+% increased Reservation Efficiency of Skills while affected by a Unique Abyss Jewel$/,
  /^[\d.]+% increased Effect of Socketed Abyss Jewels$/,
  /^[\d.]+% increased Physical Damage per socketed Murderous Eye Jewel$/,
  /^[\d.]+% increased Attack Speed per socketed Searching Eye Jewel$/,
  /^[\d.]+% increased Critical Strike Chance per socketed Hypnotic Eye Jewel$/,
  /^Minions have [\d.]+% chance to Impale on Attack Hit per socketed Ghastly Eye Jewel$/,
  /^\+1 to maximum number of Raised Spectres per Socketed Ghastly Eye Jewel$/,
  /^You cannot have Non-Spectre Minions$/,
  /^Socketed Rare Abyssal Jewels will be Consumed$/,
  /^One modifier from Consumed Jewels will be retained$/,
  /^Cannot have non-Abyssal sockets$/,
  /^[\d.]+% increased Explicit Modifier magnitudes$/,
];

// The 3.2 six (Voidforge, Disintegrator, Voidfletcher, Indigon,
// Mark of the Elder, Mark of the Shaper) are implemented for real in
// src/combat/elder-shaper.mjs + engine hooks, evaluated against live
// charge/mana-spent/flask/ring state. This text-only channel must
// return {cut:true} for their lines: no unconditional substitute, no
// double count. The numberless line shared with other uniques
// ("Your Elemental Damage can Shock", also on Yoke of Suffering) is
// cut wherever it appears; the real mechanism detects it by line too.
const ELDER_SHAPER_IMPLEMENTED_LINES = [
  /^Your Elemental Damage can Shock$/,
  /^Gain 700% of Weapon Physical Damage as Extra Damage of a random Element$/,
  /^Deal no Non-Elemental Damage$/,
  /^\+1 to Maximum Siphoning Charges per Elder or Shaper Item Equipped$/,
  /^25% chance to gain a Siphoning Charge when you use a Skill$/,
  /^Adds [\d.]+ to [\d.]+ Physical Damage to Attacks and Spells per Siphoning Charge$/,
  /^Gain 4% of Non-Chaos Damage as extra Chaos Damage per Siphoning Charge$/,
  /^2% additional Physical Damage Reduction from Hits per Siphoning Charge$/,
  /^0\.2% of Damage Leeched as Life per Siphoning Charge$/,
  /^Take 150 Physical Damage per Second per Siphoning Charge if you've used a Skill Recently$/,
  /^Consumes a Void Charge to Trigger Level 20 Void Shot when you fire Arrows with a Non-Triggered Skill$/,
  /^5 Maximum Void Charges$/,
  /^Gain a Void Charge every second$/,
  /^Recover [\d.]+% of Life when you use a Mana Flask$/,
  /^Non-instant Mana Recovery from Flasks is also Recovered as Life$/,
  /^[\d.]+% increased Cost of Skills for each 200 total Mana Spent Recently$/,
  /^[\d.]+% increased Spell Damage for each 200 total Mana you have Spent Recently, up to 2000%$/,
  /^20% chance to Trigger Level 20 Tentacle Whip on Kill$/,
  /^Cannot be Stunned by Attacks if your opposite Ring is an Elder Item$/,
  /^20% chance to Trigger Level 20 Summon Volatile Anomaly on Kill$/,
  /^Cannot be Stunned by Spells if your opposite Ring is a Shaper Item$/,
];


// B6: lines implemented for real in src/combat/unique-states.mjs
// (Rampage / Crab Barriers / Spider's Web / Aspects / Her Embrace /
// Divine Charges / Eaten Souls / event buffs / player Poisons / Enemy
// Power / charge-gain events), evaluated against live state. This
// text-only channel must return {cut:true} for them: no unconditional
// substitute, no double count.
const B6_IMPLEMENTED_LINES = [
  /^Rampage$/, /^Melee Hits count as Rampage Kills$/,
  /^[\d.]+% increased Area of Effect per 25 Rampage Kills$/,
  /^Gain a Frenzy Charge on every 50th Rampage Kill$/,
  /^[\d.]+% increased Rarity of Items found per 15 Rampage Kills$/,
  /^Recover [\d.]+% of Life on Rampage$/,
  /^Kills grant an additional Vaal Soul if you have Rampaged Recently$/,
  /^Creates a Smoke Cloud on Rampage$/,
  /^Gain Unholy Might for [\d.]+ seconds on Rampage$/,
  /^Removes Elemental Ailments on Rampage$/,
  /^Gain Immunity to Physical Damage for 1\.5 seconds on Rampage$/,
  /^Gain Rampage while at Maximum Endurance Charges$/,
  /^Lose all Endurance Charges when Rampage ends$/,
  /^Grants Level 20 Aspect of the (Cat|Avian|Crab|Spider) Skill$/,
  /^Aspect of the Cat has no Reservation$/,
  /^\+[\d.]+ seconds to Cat's (Stealth|Agility) Duration$/,
  /^\+?-?[\d.]+ seconds to Avian's Flight Duration$/,
  /^Gain up to your maximum number of Frenzy and (Power|Endurance) Charges when you gain Cat's (Stealth|Agility)$/,
  /^You have Phasing while you have Cat's Stealth$/,
  /^You have Onslaught while you have Cat's Agility$/,
  /^\+[\d.]+% to Critical Strike Chance while affected by Aspect of the Cat$/,
  /^Critical Strikes have [\d.]+% chance to Blind Enemies while you have Cat's Stealth$/,
  /^[\d.]+% increased Aspect of the Avian Buff Effect$/,
  /^Aspect of the Avian also grants Avian's Might and Avian's Flight to nearby Allies$/,
  /^Regenerate [\d.]+ (Life|Mana) per Second while you have Avian's Flight$/,
  /^\+[\d.]+ to Maximum number of Crab Barriers$/,
  /^[\d.]+% increased Damage per Crab Barrier$/,
  /^[\d.]+% chance that if you would gain a Crab Barrier, you instead gain up to( your maximum number of Crab Barriers)?$/,
  /^your maximum number of Crab Barriers$/,
  /^\+[\d.]+% Chance to Block Attack Damage while you have at least (5|10) Crab Barriers$/,
  /^Cannot lose Crab Barriers if you have lost Crab Barriers Recently$/,
  /^Cannot be Stunned if you have at least 10 Crab Barriers$/,
  /^You only lose [\d.]+ Crab Barriers when you take Physical Damage from a Hit$/,
  /^Aspect of the Spider inflicts Spider's Webs and Hinder every 0\.5 Seconds instead$/,
  /^Aspect of the Spider can inflict Spider's Web on Enemies an additional time$/,
  /^[\d.]+% increased Aspect of the Spider (Debuff Duration|Area of Effect)$/,
  /^Enemies affected by your Spider's Webs deal [\d.]+% reduced Damage$/,
  /^Enemies affected by your Spider's Webs have -[\d.]+% to All Resistances$/,
  /^[\d.]+% increased Damage with Hits and Ailments against Enemies affected by 3 Spider's Webs$/,
  /^Adds [\d.]+ to [\d.]+ Chaos Damage for each Spider's Web on the Enemy$/,
  /^Gain [\d.]+ Energy Shield for each Enemy you Hit which is affected by a Spider's Web$/,
  /^[\d.]+% chance to gain a Power Charge on hitting an Enemy affected by a Spider's Web$/,
  /^Gain Her (Embrace|Blessing) for 3 seconds when you Ignite an Enemy$/,
  /^While in Her Embrace, take 0\.5% of your total Maximum Life and Energy Shield as Fire Damage per second per Level$/,
  /^[\d.]+% chance to Blind nearby Enemies when gaining Her Blessing$/,
  /^100% chance to Avoid being Ignited, Chilled or Frozen with Her Blessing$/,
  /^[\d.]+% increased Attack and Movement Speed with Her Blessing$/,
  /^Gain [\d.]+% of Sword Physical Damage as Extra Fire Damage$/,
  /^\+[\d.]+ to maximum Divine Charges$/,
  /^Gain a Divine Charge on Hit$/,
  /^You gain Divinity for [\d.]+ seconds on reaching maximum Divine Charges$/,
  /^Lose all Divine Charges when you gain Divinity$/,
  /^Hits with this Weapon have \+[\d.]+% to Critical Strike Multiplier per Enemy Power$/,
  /^[\d.]+% of Leech from Hits with this Weapon is Instant per Enemy Power$/,
  /^Eat [\d.]+ Souls when you Kill a Rare or Unique Enemy with this Weapon$/,
  /^Eat a Soul when you Hit a Rare or Unique Enemy, no more than once every 0\.5 seconds$/,
  /^Gain Soul Eater for [\d.]+ seconds when you use a Vaal Skill$/,
  /^Gain Soul Eater during any Flask Effect$/,
  /^Lose all Eaten Souls when you use a Flask$/,
  /^[+-]?[\d.]+ to maximum number of Eaten Souls$/,
  /^Gain a random Shrine Buff for [\d.]+ seconds when you Kill a Rare or Unique Enemy$/,
  /^Gain a random Blood Shrine buff every 10 seconds$/,
  /^[\d.]+% increased (Effect of Shrine Buffs on you|Duration of Shrine Effects on you)$/,
  /^Gain Adrenaline for [\d.]+ seconds on Kill$/,
  /^[\d.]+% chance to gain Chaotic Might for [\d.]+ seconds on Kill$/,
  /^Gain Maddening Presence for [\d.]+ seconds when you Kill a Rare or Unique Enemy$/,
  /^Gain Shaper's Presence for [\d.]+ seconds when you kill a Rare or Unique Enemy$/,
  /^\+?[\d.]+ Energy Shield gained on Killing a Shocked Enemy$/,
  /^\+?[\d.]+ Mana gained on Killing a Frozen Enemy$/,
  /^Lose [\d.]+ Mana when you use a Skill$/,
  /^Lose [\d.]+% of Mana when you use an Attack Skill$/,
  /^Sacrifice [\d.]+% of your Life when you Use or Trigger a Spell Skill$/,
  /^Sacrifice [\d.]+% of Life to gain that much Energy Shield when you Cast a Spell$/,
  /^When you Cast a Spell, Sacrifice all Mana to gain Added Maximum Lightning Damage equal to [\d.]+% of Sacrificed Mana for [\d.]+ seconds$/,
  /^Take [\d.]+ Fire Damage when you Use a Skill$/,
  /^100% chance to create (Consecrated|Desecrated) Ground when you Block$/,
  /^Spreads Tar when you Block$/,
  /^Scorch Enemies in Close Range when you Block$/,
  /^Recover [\d.]+ Life when you Suppress Spell Damage$/,
  /^Debilitate Enemies for [\d.]+ Seconds when you Suppress their Spell Damage$/,
  /^[\d.]+% Global chance to Blind Enemies on hit$/,
  /^[\d.]+% chance to inflict (Cold|Fire) Exposure on Hit$/,
  /^[\d.]+% chance to inflict Withered for 2 seconds on Hit$/,
  /^[\d.]+% chance to inflict Corrosion on Hit with Attacks$/,
  /^Wither on Hit with this weapon against Enemies with at least [\d.]+ Poisons on them$/,
  /^(Summoned Skeletons|Raised Zombies) Cover Enemies in Ash on Hit$/,
  /^All Attack Damage Chills when you Stun$/,
  /^[\d.]+% chance that if you would gain Rage on Hit, you instead gain up to your maximum Rage$/,
  /^[\d.]+% chance to remove 1 Mana Burn on Kill$/,
  /^On Killing a Poisoned Enemy, Enemies within 3 metres are Poisoned, and you and( Allies Regenerate 400 Life per second for the Poison's duration if within 3 metres)?$/,
  /^Allies Regenerate 400 Life per second for the Poison's duration if within 3 metres$/,
  /^When you Kill an (Ignited|Shocked) Enemy, inflict an equivalent (Ignite|Shock) on each nearby Enemy$/,
  /^[\d.]+% chance when you Kill a Scorched Enemy to Burn Each surrounding( Enemy for 4 seconds, dealing 8% of the Killed Enemy's Life as Fire Damage per second)?$/,
  /^Enemy for 4 seconds, dealing 8% of the Killed Enemy's Life as Fire Damage per second$/,
  /^Inflict Hallowing Flame on Hit while on Consecrated Ground$/,
  /^Socketed Golem Skills have [\d.]+% chance to Taunt on Hit$/,
  /^Projectiles from Attacks have 100% chance to inflict Bleeding on Hit while you have a Bestial Minion$/,
  /^\+[\d.]+% chance to be Poisoned$/,
  /^\+[\d.]+% to all maximum Resistances while Poisoned$/,
  /^Poisons on you expire [\d.]+% slower$/,
  /^You are Chilled when you are Poisoned$/,
  /^[\d.]+% increased (Damage|Movement Speed) for each Poison on you up to a maximum of [\d.]+%$/,
  /^[\d.]+% reduced Attack Speed while Phasing$/,
  /^[\d.]+% increased (Movement Speed|Evasion Rating) while Phasing$/,
  /^\+?[\d.]+% chance to Avoid Damage of each Element from Hits while Phasing$/,
  /^\+?[\d.]+% chance to Avoid Physical Damage from Hits while Phasing$/,
  /^[\d.]+% increased Damage taken while Phasing$/,
  /^Unholy Might$/,
  /^You have Unholy Might while you have no Energy Shield$/,
  /^Every 16 seconds you gain Elemental Overload for 8 seconds$/,
  /^You have Resolute Technique while you do not have Elemental Overload$/,
  /^[\d.]+% increased Physical Damage while you have Resolute Technique$/,
  /^\+?[\d.]+ to maximum Fortification$/,
  /^[\d.]+% increased Fortification Duration$/,
  /^[\d.]+% increased Attack and Cast Speed while at maximum Fortification$/,
  /^[\d.]+% chance to gain a Power Charge on Hit$/,
  /^[\d.]+% chance to gain a Frenzy Charge on Critical Strike at Close Range$/,
  /^[\d.]+% chance to gain a Frenzy Charge on Killing a Frozen Enemy$/,
  /^[\d.]+% chance to gain a Frenzy Charge for each Enemy you hit with a Critical Strike$/,
  /^[\d.]+% chance to gain a Power Charge when you Hit a Frozen Enemy$/,
  /^[\d.]+% chance to gain a Power Charge if you Knock an Enemy Back with Melee Damage$/,
  /^Gain a Power Charge on Non-Critical Strike$/,
  /^[\d.]+% chance to gain a Power Charge when you Cast a Curse Spell$/,
  /^[\d.]+% chance to gain a Frenzy Charge when you Stun an Enemy$/,
  /^[\d.]+% chance to gain an Endurance Charge on Hitting an Enemy with no Armour$/,
  /^[\d.]+% chance to gain a Frenzy Charge on Hitting an Enemy with no Evasion Rating$/,
  /^Gain a Power Charge for each Enemy you hit with a Critical Strike$/,
  /^[\d.]+% chance to gain a Frenzy Charge on Killing an Enemy affected by at least 5 Poisons$/,
  /^[\d.]+% chance to gain a Power Charge on Killing an Enemy affected by fewer than 5 Poisons$/,
  /^[\d.]+% chance to gain a Frenzy Charge on Hit while Blinded$/,
  /^Gain a Power Charge on Hit while Poisoned$/,
  /^Gain an Endurance Charge, Frenzy Charge, and Power Charge when you use a Vaal Skill$/,
  /^Gain up to maximum Power Charges when you use a Vaal Skill$/,
  /^Gain up to maximum Endurance Charges when you take a Critical Strike$/,
  /^[\d.]+% chance to grant a (Power|Frenzy|Endurance) Charge to nearby Allies on (Kill|Hit)$/,
  /^Minions have the same maximum number of Endurance, Frenzy and Power Charges as you$/,
  /^Minions count as having the same number of$/,
  /^Endurance, Frenzy and Power Charges as you$/,
  /^Minions have [\d.]+% increased Critical Strike Chance per Maximum Power Charge you have$/,
  /^[\d.]+% chance for Energy Shield Recharge to start when you (Block|use a Skill|Kill an Enemy)$/,
  /^[\d.]+% less Energy Shield Recharge Rate$/,
  /^[\d.]+% slower start of Energy Shield Recharge during any Flask Effect$/,
  /^You have Phasing if Energy Shield Recharge has started Recently$/,
  /^Enemies you inflict Bleeding on grant [\d.]+% increased Flask Charges$/,
  /^[\d.]+% less Flask Charges gained from Kills$/,
  /^Flasks gain [\d.]+ Charge per second if you've Hit a Unique Enemy Recently$/,
  /^[\d.]+% increased Attack Speed if you haven't gained a Frenzy Charge Recently$/,
  /^[\d.]+% increased Critical Strike Chance if you haven't gained a Power Charge Recently$/,
  /^\+[\d.]+ seconds to Duration of Frenzy and Power Charges on Culling Strike$/,
  /^Gain a Power Charge every Second if you haven't lost Power Charges Recently$/,
  /^\+?[\d.]+% to Critical Strike Multiplier if you've gained a Power Charge Recently$/,
  /^Gain [\d.]+ Life when you lose an Endurance Charge$/,
  /^Skills Chain an additional time while at maximum Frenzy Charges$/,
  /^Attacks have [\d.]+% chance to Poison while at maximum Frenzy Charges$/,
  /^[\d.]+% chance to gain a Frenzy Charge on Hit while Bleeding$/,
];

// B6 charge behaviour flags: consumed by charges.mjs via chargeSources.
// These are state-machine switches, not panel stats, so they survive the
// conditional-line filter below.
const B6_CHARGE_RULES = [
  [/^Modifiers to Minimum Endurance Charges instead apply to Minimum Brutal Charges$/, {brutalChargeReplace: 1}],
  [/^Maximum Brutal Charges is equal to Maximum Endurance Charges$/, {brutalChargeReplace: 1}],
  [/^Gain Brutal Charges instead of Endurance Charges$/, {brutalChargeReplace: 1}],
  [/^Modifiers to Minimum Power Charges instead apply to Minimum Absorption Charges$/, {absorptionChargeReplace: 1}],
  [/^Maximum Absorption Charges is equal to Maximum Power Charges$/, {absorptionChargeReplace: 1}],
  [/^Gain Absorption Charges instead of Power Charges$/, {absorptionChargeReplace: 1}],
  [/^Modifiers to Minimum Frenzy Charges instead apply to Minimum Affliction Charges$/, {afflictionChargeReplace: 1}],
  [/^Maximum Affliction Charges is equal to Maximum Frenzy Charges$/, {afflictionChargeReplace: 1}],
  [/^Gain Affliction Charges instead of Frenzy Charges$/, {afflictionChargeReplace: 1}],
  [/^([\d.]+)% chance to gain a Brine Charge instead of an Endurance Charge$/, m => ({brineChargeChance: pct(m[1])})],
  [/^(?:You )?[Ll]ose all (Power|Frenzy|Endurance) Charges on reaching [Mm]aximum/, m => ({['lose' + m[1] + 'OnMax']: 1})],
  [/^Gain a Frenzy Charge on reaching Maximum Power Charges$/, {gainFrenzyOnMaxPower: 1}],
  [/^Lose all Frenzy Charges on reaching Maximum Frenzy Charges to make the next Bow Attack you perform fire that many additional Arrows$/, {loseFrenzyOnMax: 1, gluttonousTide: 1}],
  [/^Take ([\d.]+) Cold Damage on reaching Maximum Power Charges$/, m => ({loseChargeSelfDamage: Number(m[1])})],
  [/^Shocks you when you reach Maximum Power Charges$/, {shockSelfOnMaxPower: 1}],
  [/^Lose all Power Charges when you Block$/, {losePowerOnBlock: 1}],
  [/^You lose all Endurance Charges when Hit$/, {loseEnduranceOnHitTaken: 1}],
  [/^Lose all Power Charges on Critical Strike$/, {losePowerOnCrit: 1}],
  [/^Gain an Endurance Charge when you lose a Power Charge$/, {gainEnduranceOnLosePower: 1}],
  [/^Your Maximum Frenzy Charges is equal to your Maximum Power Charges$/, {maxFrenzyEqualsPower: 1}],
  [/^Your Maximum Endurance Charges is equal to your Maximum Frenzy Charges$/, {maxEnduranceEqualsFrenzy: 1}],
  [/^Maximum Endurance, Frenzy and Power Charges is 0$/, {maxChargesZero: 1}],
  [/^Count as having maximum number of (Power|Frenzy|Endurance) Charges$/, m => ({['countAsMax' + m[1]]: 1})],
  [/^([\d.]+)% chance that if you would gain Power Charges, you instead gain up to( your maximum number of Power Charges)?$/, m => ({inyaEpiphanyChance: pct(m[1])})],
  [/^your maximum number of Power Charges$/, {inyaEpiphanyChance: 0}],
  [/^\+1 to Minimum Endurance Charges$/, {minEnduranceCharges: 1}],
  [/^([\d.]+)% less Power Charge Duration$/, m => ({powerChargeDurationPct: -pct(m[1])})],
];
const B6_FLAG_KEYS = new Set(['brutalChargeReplace', 'absorptionChargeReplace',
  'afflictionChargeReplace', 'brineChargeChance', 'losePowerOnMax',
  'loseFrenzyOnMax', 'loseEnduranceOnMax', 'gainFrenzyOnMaxPower',
  'gluttonousTide', 'loseChargeSelfDamage', 'shockSelfOnMaxPower',
  'losePowerOnBlock', 'loseEnduranceOnHitTaken', 'losePowerOnCrit',
  'gainEnduranceOnLosePower', 'maxFrenzyEqualsPower',
  'maxEnduranceEqualsFrenzy', 'maxChargesZero', 'countAsMaxPower',
  'countAsMaxFrenzy', 'countAsMaxEndurance', 'inyaEpiphanyChance',
  'minEnduranceCharges', 'powerChargeDurationPct']);

// Systems this text-only channel cannot deliver: the caller drops string
// fields (trigger/granted/support/curse names), so only dead level numbers
// or invented panel substitutes remained. "Gain ... as Extra" lines that
// the generator did not map are random/each-element/minion/weapon-specific
// variants; folding them into moreDamagePct/damagePct is a substitute, so
// they stay ineffective until mapped to the real extra-damage channels.
const UNIMPLEMENTED_LINE = /^(?:Triggers?|Grants)\b|Socketed .* are [Ss]upported by|Curse Enemies with .+ on (?:Hit|Block|Kill)/i;

// Conditions this channel cannot evaluate (it receives no game state).
// The one true conditional exception is "during any Flask Effect", which
// pobUniqueStats gates on real flask state, so it is stripped before the
// test. "per second" is a rate, not a scaling count, and is also stripped.
const CONDITIONAL_LINE = new RegExp([
  'Abyss Jewel', 'Eye Jewel Socketed', 'Jewel Socketed', 'Socketed .* Jewels',
  '\\bwhile\\b', '\\bif\\b', '\\bunless\\b', '\\bduring\\b', '\\bper\\b',
  'for each', 'for every', '\\bagainst\\b', 'Recently',
  'Left Ring', 'Right Ring', 'opposite Ring',
  'at maximum', 'on reaching Maximum',
  '(?<!Un)affected by', '\\bUnarmed\\b', '\\b(?:Main|Off) Hand\\b',
  'Nearby Allies', 'nearby Allies', 'also apply to', 'equal to', 'based on',
  'Every [\\d.]+ seconds', 'Socketed in (?:Red|Green|Blue) Sockets',
  'no (?:Life|Mana) is Reserved', 'nothing is Reserved',
  'Exerted Attacks', 'Each Summoned', 'up to a maximum of',
  'to (?:Chilled|Frozen|Shocked|Ignited|Bleeding|Poisoned|Blinded|Hindered|Taunted|Cursed) Enemies',
  'inflicted on (?:Chilled|Frozen|Shocked|Ignited|Bleeding|Poisoned) Enemies',
  'Enemies (?:Blinded|Chilled|Shocked|Ignited|Taunted|Cursed) by you',
  'Enemies you (?:Shock|Ignite|Chill|Freeze|Poison|Bleed|inflict)',
  '^Socketed ', 'Linked (?:Minions|Targets)', 'of your Strength is added',
  'Sacrifice a random', 'final Repeat', 'Repeat an additional time',
  'firing points', 'Count as Blocking', 'Close Range',
  '(?:Frozen|Chilled|Shocked|Ignited|Bleeding|Poisoned) Enemy\\b',
].join('|'), 'i');
// Event procs are only kept when every numeric result is itself a proc key
// the engine rolls on that event; a panel stat granted "when ..." is a leak.
const PROC_KEY = /(?:Chance|OnHit|OnKill|OnBlock|OnCrit|OnVaal|OnWarcry|OnGolem|OnHitTaken|OnSuppress)$|^(?:explodeOn(?:AnyKill|Kill|ShockedKill|BleedingKill|ZombieKill|FungalKill)(?:Fire|Physical|Chaos|Cold|Lightning)LifePct|explodeOnKillChance|explodeOnKillLifePct|lifeOnKill|manaOnKill|esOnKill|destroyOnKill|igniteSpread|shockSpread|freezeSpread|poisonSpread|curseSpread|chargeOnVaal|gain(?:Power|Frenzy|Endurance)Charge(?:Chance)?|enduranceChargeOnHit(?:Taken)?|fortifyOnHitChance|arcaneSurgeOn(?:Hit|Crit|Warcry)|unholyMightOnCrit|onslaughtOn(?:Vaal|Golem)|consecratedOnShatter|reflectOnBlock(?:Physical|Fire|Cold|Lightning|Chaos)Damage|melee(?:Physical|Fire|Cold|Lightning|Chaos)Reflect|totemReflectFireLifePct|knockback|cullingStrike)$/;

// Socketed-gem lines implemented for real by the injection channel
// (src/skills/unique-socketed.mjs + gem-loadout): injected supports,
// per-member quality/level/XP, item-scoped reservation efficiency,
// extra projectiles, keystone grants. This text-only channel must
// return {cut:true}: the old rules leaked global reservation
// efficiency / dead quality keys for them.
const SOCKETED_IMPLEMENTED_LINES = [
  /^Socketed (?:Gems|Spells|Slam Gems|Minion Gems|Curse Gems|Melee Gems) are [Ss]upported by [Ll]evel \d+ .+$/,
  /^\+(?:\(\d+-\d+\)|\d+)% to Quality of Socketed (?:Support )?Gems$/,
  /^Gems Socketed in (?:Red|Green|Blue) Sockets have \+\d+(?: to Level|% to Quality)$/,
  /^Socketed Skills deal Double Damage$/,
  /^Socketed Projectile Spells deal \d+% more Damage with Hits$/,
  /^Socketed Projectile Spells have \+\d+ seconds to Cooldown$/,
  /^Socketed Projectile Spells fire \d+ additional Projectiles$/,
  /^Socketed Projectile Spells have \d+% less Skill Effect Duration$/,
  /^Socketed Lightning Spells have no Cost if Triggered$/,
  /^Socketed Triggered Bow Skills gain a [\d.]+ second Cooldown$/,
  /^\+\d+ to Level of Socketed Curse Gems$/,
  // Golem/Herald/Vaal/Movement socketed levels settle in
  // unique-socketed/gem-loadout (strictly matching gems in that item);
  // cut the generic socketedGemLevel mapping so they neither
  // double-count nor leak to every socketed gem. Movement levels need
  // no spatial model (2026-12-31 boundary).
  /^\+\d+ to Level of Socketed (?:Golem|Herald|Vaal|Movement) Gems$/,
  /^Gems Socketed in (?:Red|Green|Blue) Sockets gain \d+% increased Experience$/,
  /^Gems Socketed always have the Quality bonus from Socket Colour$/,
  /^-\d+ to Level of Socketed Non-Vaal Gems$/,
  /^Socketed (?:Curse )?Gems have \d+% (?:increased|reduced) Reservation Efficiency$/,
  /^Socketed Gems Cost and Reserve Life instead of Mana$/,
  /^Socketed Gems have no Reservation$/,
  /^Socketed Gems have \d+% less Mana Cost$/,
  /^Socketed Gems fire \d+ additional Projectiles$/,
  /^Socketed Gems fire Projectiles in a circle$/,
  /^Socketed Melee Gems have \d+% increased Area of Effect$/,
  /^You have Vaal Pact while all Socketed Gems are Red$/,
  /^Socketed Gems have (?:Elemental Equilibrium|Secrets of Suffering)$/,
  /^Socketed Support Gems can also Support Skills from (?:your Main Hand|Equipped Body Armour)$/,
  /^Consumes Socketed Uncorrupted Support Gems when they reach Maximum Level$/,
  /^Can Consume \d+ Uncorrupted Support Gems$/,
];

const uniqueLineCache = new Map();
// B8 system-linkage lines settled in src/combat/unique-systems.mjs
// (minions, auras/reservation, flasks, warcries, totems, curses,
// block/evade/suppress/ward, crit, Headhunter/Doppelganger/
// Annihilation/Mageblood states). Cut here so no estimated
// substitute survives and nothing double-counts.
const B8_IMPLEMENTED_LINES = [
  /^Reflects opposite Ring$/,
  /^Right ring slot: You cannot Regenerate Mana$/,
  /^Left ring slot: You cannot Recharge or Regenerate Energy Shield$/,
  /^Left ring slot: Projectiles from Spells cannot Chain$/,
  /^Right ring slot: Projectiles from Spells cannot Fork$/,
  /^Summoned Skeleton Warriors and Soldiers wield this Weapon while in your Main Hand$/,
  /^Animated Guardian deals \d+% increased Damage per Animated Weapon$/,
  /^Left Ring Slot: Your Chilling Skitterbot's Aura applies Socketed Hex Curse instead$/,
  /^Right Ring Slot: Your Shocking Skitterbot's Aura applies Socketed Hex Curse instead$/,
  /^Herald of Thunder also creates a storm when you Shock an Enemy$/,
  /^Herald of Thunder's Storms Hit Enemies with \(\d+-\d+\)% increased Frequency$/,
  /^Minions have \(\d+-\d+\)% faster start of Energy Shield Recharge$/,
  /^Minions Convert \d+% of their Maximum Life to Maximum Energy Shield per \d+% Chaos Resistance they have$/,
  /^Your Minions spread Caustic Ground on Death, dealing \d+% of their maximum Life as Chaos Damage per second$/,
  /^Your Minions spread Burning Ground on Death, dealing \d+% of their maximum Life as Fire Damage per second$/,
  /^Minions deal no Non-Cold Damage$/,
  /^Golems have \(96-120\) to \(132-160\) Added Attack Physical Damage$/,
  /^Each Summoned Phantasm grants you Phantasmal Might$/,
  /^Summoned Skeletons have Avatar of Fire$/,
  /^Raised Zombies have Avatar of Fire$/,
  /^Non-Spectre Minions' Base Attack time is equal to$/,
  /^Minions' Base Attack Critical Strike Chance is equal to the Critical$/,
  /^50% reduced maximum number of Raised Zombies$/,
  /^Raised Zombies have \+5000 to maximum Life$/,
  /^Raised Zombies deal \(100-125\)% more Physical Damage$/,
  /^Summoned Skeleton Warriors and Soldiers deal Triple Damage with this$/,
  /^10% increased Damage taken from Skeletons$/,
  /^Minion Spells Triggered by this Item have a 0\.25 second Cooldown with 5 Uses$/,
  /^Minions deal \(90-102\) to \(132-156\) additional Physical Damage$/,
  /^Increases and Reductions to Minion Damage also affect you at 150% of their value$/,
  /^Your Raised Spectres also gain Arcane Surge when you do$/,
  /^20% increased effect of Non-Curse Auras from your Skills on your Minions$/,
  /^Bow Attacks Sacrifice a random Damageable Minion to fire \(1-3\) additional Arrow$/,
  /^Half of your Strength is added to your Minions$/,
  /^Minion Life is increased by their Overcapped Fire Resistance$/,
  /^Link Skills can target Damageable Minions$/,
  /^Your Linked Minions take \(65-75\)% less Damage$/,
  /^75% reduced Maximum number of Summoned Raging Spirits$/,
  /^Summoned Raging Spirits' Melee Strikes deal Fire-only Splash$/,
  /^You cannot have Non-Spectre Minions$/,
  /^Minions count as having the same number of$/,
  /^Minions Recover 10% of their Life when they Block$/,
  /^\+1 to maximum number of Summoned Holy Relics$/,
  /^\(40-60\)% increased Mana Cost Efficiency of Minion Skills$/,
  /^Minions' Hits can only Kill Ignited Enemies$/,
  /^Adds \(18-24\) to \(30-36\) Physical Damage to Attacks while you have a Bestial Minion$/,
  /^Minions cannot be Blinded$/,
  /^Chaos Damage taken does not bypass Minions' Energy Shield$/,
  /^While Minions have Energy Shield, their Hits Ignore Monster Elemental Resistances$/,
  /^Increases and Reductions to Minion Maximum Life also apply to you at 15% of their value$/,
  /^Animated and Manifested Minions' Melee Strikes deal Splash$/,
  /^You cannot have Non-Animated, Non-Manifested Minions$/,
  /^Minions have \+\(12-15\)% chance to Suppress Spell Damage$/,
  /^Create a Blighted Spore when your Skills or Minions Kill a Rare Monster$/,
  /^Raise Zombie does not require a corpse$/,
  /^Your Raised Zombies count as corpses$/,
  /^\+1 to Level of all Raise Zombie Gems$/,
  /^Summoned Phantasms have 10% chance to refresh their Duration when they Hit a Rare or Unique Enemy$/,
  /^Summoned Raging Spirits have 10% chance to refresh their Duration when they Hit a Rare or Unique Enemy$/,
  /^Summoned Skeleton Warriors are Permanent and Follow you$/,
  /^Summon Skeletons cannot Summon more than 1 Skeleton Warrior$/,
  /^Your Minions use your Flasks when summoned$/,
  /^Minions have \(50-80\)% increased Flask Effect Duration$/,
  /^Flasks you Use apply to your Raised Zombies and Spectres$/,
  /^10% of Damage from Hits is taken from your Raised Spectres' Life before you$/,
  /^You cannot have non-Golem Minions$/,
  /^Minions deal \(25-35\) to \(50-65\) additional Cold Damage$/,
  /^Minions gain added Resistances equal to 50% of your Resistances$/,
  /^25% increased Effect of Buffs granted by Socketed Golem Skills$/,
  /^Socketed Golem Skills have 20% increased Attack and Cast Speed$/,
  /^Fire, Cold, or Lightning Resistance, up to a maximum of 450%$/,
  /^20% increased Attack and Movement Speed with Her Blessing$/,
  /^Treats Enemy Monster Elemental Resistance values as inverted$/,
  /^Treats Enemy Monster Chaos Resistance values as inverted$/,
  /^\(60-70\)% reduced Elemental Resistances$/,
  /^\(15-25\)% increased Life Reservation Efficiency of Skills$/,
  /^\(30-40\)% chance for Elemental Resistances to count as being 90% against Enemy Hits$/,
  /^\(40-60\)% increased Projectile Damage while in Blood Stance$/,
  /^\+\(700-1000\) to Evasion Rating while in Sand Stance$/,
  /^\(20-30\)% increased Area of Effect while in Sand Stance$/,
  /^Armour is increased by Overcapped Fire Resistance$/,
  /^Lightning Resistance is 75%$/,
  /^Cold Resistance is 75%$/,
  /^Fire Resistance is 75%$/,
  /^When an Enemy Hit deals Elemental Damage to you, their Resistance to those Elements becomes zero for 4 seconds$/,
  /^Elemental Resistances are Zero$/,
  /^\(18-22\)% increased Elemental Resistances$/,
  /^\(30-40\)% increased maximum Life and reduced Fire Resistance$/,
  /^\(30-40\)% increased maximum Mana and reduced Cold Resistance$/,
  /^\(30-40\)% increased Global maximum Energy Shield and reduced Lightning Resistance$/,
  /^Chaos Resistance is Zero$/,
  /^Arctic Armour has no Reservation$/,
  /^Evasion Rating is increased by Overcapped Cold Resistance$/,
  /^Mana Reservation of Herald Skills is always 45%$/,
  /^Enemies affected by your Spider's Webs have -10% to All Resistances$/,
  /^\(50-70\)% increased Aspect of the Spider Area of Effect$/,
  /^Aspect of the Cat has no Reservation$/,
  /^Lightning Resistance does not affect Lightning Damage taken$/,
  /^Your Maximum Resistances are \(76-78\)%$/,
  /^Your Maximum Resistances are \(70-72\)%$/,
  /^Curse Aura Skills reserve Life instead of Mana$/,
  /^100% increased Aspect of the Avian Buff Effect$/,
  /^Temporal Rift has no Reservation$/,
  /^Elemental Damage you Deal with Hits is Resisted by lowest Elemental Resistance instead$/,
  /^Non-Aura Curses you inflict are not removed from Dying Enemies$/,
  /^\(20-40\)% increased Effect of Non-Curse Auras from your Skills while you have a Linked Target$/,
  /^Linked Targets always count as in range of Non-Curse Auras from your Skills$/,
  /^Non-Curse Auras from your Skills only apply to you and Linked Targets$/,
  /^Your Hits cannot Penetrate or ignore Elemental Resistances$/,
  /^Aspect of the Spider can inflict Spider's Web on Enemies an additional time$/,
  /^\(40-50\)% increased Aspect of the Spider Debuff Duration$/,
  /^Envy has no Reservation$/,
  /^Gain additional Elemental Damage Reduction equal to half your Chaos Resistance$/,
  /^Despair has no Reservation if Cast as an Aura$/,
  /^Temporal Chains has no Reservation if Cast as an Aura$/,
  /^\(40-60\)% increased Lightning Damage while affected by Herald of Thunder$/,
  /^\+\(50-60\)% to Cold Resistance while affected by Herald of Ice$/,
  /^4% additional Physical Damage Reduction while affected by Herald of Purity$/,
  /^\+\(31-43\)% to Chaos Resistance while affected by Herald of Agony$/,
  /^\+\(50-60\)% to Lightning Resistance while affected by Herald of Thunder$/,
  /^Your Blessing Skills are Disabled$/,
  /^\+\(75-100\)% to Fire Resistance when Socketed with a Red Gem$/,
  /^\+\(75-100\)% to Cold Resistance when Socketed with a Green Gem$/,
  /^\+\(75-100\)% to Lightning Resistance when Socketed with a Blue Gem$/,
  /^Curse Auras from Socketed Skills also affect you$/,
  /^Take 250 Lightning Damage when Herald of Thunder Hits an Enemy$/,
  /^Socketed Vaal Skills have 50% increased Aura Effect$/,
  /^Damage Penetrates Fire Resistance equal to your Overcapped Fire Resistance, up to a maximum of 200%$/,
  /^Auras from Chaos Skills at \(10-15\)% of their value, up to a maximum of 150%$/,
  /^Auras from Lightning Skills at \(10-15\)% of their value, up to a maximum of 150%$/,
  /^Auras from Cold Skills at \(10-15\)% of their value, up to a maximum of 150%$/,
  /^Auras from Physical Skills at \(10-15\)% of their value, up to a maximum of 150%$/,
  /^Auras from Fire Skills at \(10-15\)% of their value, up to a maximum of 150%$/,
  /^Non-instant Mana Recovery from Flasks is also Recovered as Life$/,
  /^Quicksilver Flasks you Use also apply to nearby Allies$/,
  /^100% of Life Recovery from Flasks is applied to nearby Allies instead of You$/,
  /^Magic Utility Flasks cannot be Used$/,
  /^Leftmost \(2-4\) Magic Utility Flasks constantly apply their Flask Effects to you$/,
  /^Magic Utility Flask Effects cannot be removed$/,
  /^Non-Unique Utility Flasks you Use apply to Linked Targets$/,
  /^30% increased Elemental Damage with Attack Skills during any Flask Effect$/,
  /^You have Acceleration Shrine Buff while affected by no Flasks$/,
  /^Gain Soul Eater during any Flask Effect$/,
  /^Flasks do not apply to you$/,
  /^Can't use Life Flasks$/,
  /^Increases and Reductions to Effect of Flasks applied to you$/,
  /^You have Arcane Surge during Effect of any Mana Flask$/,
  /^Mana Flask Effects do not Queue$/,
  /^Can't use Mana Flasks$/,
  /^Exerted Attacks deal 200% increased Damage$/,
  /^Warcry Skills' Cooldown Time is 4 seconds$/,
  /^Warcries have infinite Power$/,
  /^Socketed Warcry Skills have \+1 Cooldown Use$/,
  /^each Warcry Exerting the Attack$/,
  /^Non-Instant Warcries ignore their Cooldown when Used$/,
  /^Warcries Cost \+15% of Life$/,
  /^Life Leech from Exerted Attacks is instant$/,
  /^You cannot have more than 2 Summoned Totems of the same type$/,
  /^\(50-75\)% increased Totem Duration$/,
  /^15% increased Area of Effect for Skills used by Totems$/,
  /^0\.5% of Damage dealt by your Totems is Leeched to you as Life$/,
  /^Maximum \(3-5\) Spectral Totems$/,
  /^\(3-5\)% of Damage from Hits is taken from your nearest Totem's Life before you$/,
  /^Curse Enemies with Flammability on Hit$/,
  /^Curse Enemies with Vulnerability on Hit$/,
  /^Curse Enemies with Vulnerability on Block$/,
  /^Curse Enemies with Flammability on Block$/,
  /^25% chance to Curse Non-Cursed Enemies with Enfeeble on Hit$/,
  /^Hex Reflection$/,
  /^Inflict Decay on Enemies you Curse with Hex Skills, dealing 700 Chaos Damage per Second for 8 Seconds$/,
  /^Curse Enemies with Punishment when you Block their Melee Damage, ignoring Curse Limit$/,
  /^Curse Enemies with Temporal Chains when you Block their Projectile Attack Damage, ignoring Curse Limit$/,
  /^Curse Enemies with Elemental Weakness when you Block their Spell Damage, ignoring Curse Limit$/,
  /^Hexes Transfer to all Enemies within 3 metres when Hexed Enemy dies$/,
  /^Curse Enemies which Hit you with a random Hex, ignoring Curse Limit$/,
  /^You are Hexproof if you have a Magic Ring in right slot$/,
  /^Your Hexes can affect Hexproof Enemies$/,
  /^Socketed Hex Curse Skills are Triggered by Doedre's Effigy when Summoned$/,
  /^Inflicts a random Hex on you when your Totems die$/,
  /^You cannot Cast Socketed Hex Curse Skills$/,
  /^Curse Enemies with Temporal Chains on Hit$/,
  /^Hexes applied by Socketed Curse Skills are Reflected back to you$/,
  /^Your Curse Limit is equal to your maximum Power Charges$/,
  /^Curse Enemies with Socketed Hex Curse Gem on Hit$/,
  /^\(25-50\)% reduced Area of Effect of Hex Skills$/,
  /^Targets are Unaffected by your Hexes$/,
  /^When 90% of your Hex's Duration Expires on an Enemy, Eat 1 Soul per Enemy Power$/,
  /^Chance to Block is Unlucky$/,
  /^Chance to Block is Lucky$/,
  /^\+10% Chance to Block Attack Damage while not Cursed$/,
  /^\+20% Chance to Block Spell Damage while Cursed$/,
  /^100% Chance to Cause Monster to Flee on Block$/,
  /^10% Chance to Cause Monster to Flee on Block$/,
  /^Cannot Block$/,
  /^You take 100% of Elemental Damage from Blocked Hits$/,
  /^You take 20% of Damage from Blocked Hits$/,
  /^Damage taken from Blocked Hits cannot bypass Energy Shield$/,
  /^Damage taken from Unblocked hits always bypasses Energy Shield$/,
  /^Cannot Evade Enemy Attacks$/,
  /^\+\(14-20\)% chance to Suppress Spell Damage while Channelling$/,
  /^\+3% Chance to Block Attack Damage while you have at least 5 Crab Barriers$/,
  /^\+5% Chance to Block Attack Damage while you have at least 10 Crab Barriers$/,
  /^\(40-60\)% faster Restoration of Ward$/,
  /^Increases and Reductions to Maximum Energy Shield instead apply to Ward$/,
  /^Chance to Block Spell Damage is Unlucky$/,
  /^75% of Damage taken bypasses Ward$/,
  /^Cannot be Stunned by Suppressed Spell Damage$/,
  /^\(30-50\)% slower Restoration of Ward$/,
  /^Gain Adrenaline for 3 seconds when Ward Breaks$/,
  /^\(50-100\)% of Suppressed Spell Damage taken bypasses Energy Shield$/,
  /^\(50-100\)% of Suppressed Spell Damage taken Recouped as Energy Shield$/,
  /^\+5% Chance to Block Attack Damage while on Consecrated Ground$/,
  /^Cannot Leech Life from Critical Strikes$/,
  /^\(150-200\)% increased Critical Strike Chance with arrows that Fork$/,
  /^Maximum Critical Strike Chance is 50%$/,
  /^\(160-200\)% increased Critical Strike Chance while you have Avatar of Fire$/,
  /^20% chance to Trigger Level 25 Summon Spectral Wolf on Critical Strike with this Weapon$/,
  /^\(50-70\)% increased Critical Strike Chance while Physical Aegis is depleted$/,
  /^Lose \(10-15\)% of Energy Shield when you deal a Critical Strike$/,
  /^Lose \(10-15\)% of Life when you deal a Critical Strike$/,
  /^\+\(100-125\)% to Melee Critical Strike Multiplier$/,
  /^Cannot deal Critical Strikes with Attacks$/,
  /^\+1% to Critical Strike Chance while affected by Aspect of the Cat$/,
  /^\(40-60\)% more Critical Strike Chance while Insane$/,
  /^Your Critical Strike Multiplier is 300%$/,
  /^You gain 3 Grasping Vines when you take a Critical Strike$/,
  /^Hits against you are always Critical Strikes$/,
  /^All Hits with your next Non-Channelling Attack within 4 seconds of taking a Critical Strike will be Critical Strikes$/,
  /^40% less Critical Strike Chance$/,
  /^Critical Strikes have Culling Strike$/,
  /^Lightning Damage with Non-Critical Strikes is Lucky$/,
  /^Critical Strike Chance is increased by Overcapped Lightning Resistance$/,
  /^Critical Strikes inflict Malignant Madness if The Eater of Worlds is dominant$/,
  /^\(40-50\)% increased Rarity of Items Dropped by Enemies killed with a Critical Strike$/,
  /^Attacks inflict Unnerve on Critical Strike for 4 seconds$/,
  /^Rampage$/,
  /^Every 16 seconds you gain Elemental Overload for 8 seconds$/,
  /^You have Resolute Technique while you do not have Elemental Overload$/,
  /^Unholy Might$/,
  /^Manifested Dancing Dervishes die when Rampage ends$/,
  /^Melee Hits count as Rampage Kills$/,
  /^30% reduced Attack Speed while Phasing$/,
  /^15% increased Movement Speed while Phasing$/,
  /^\+\(8-15\)% chance to Avoid Damage of each Element from Hits while Phasing$/,
  /^\+\(8-15\)% chance to Avoid Physical Damage from Hits while Phasing$/,
  /^You have Unholy Might while you have no Energy Shield$/,
  /^\(25-50\)% increased Effect of Shrine Buffs on you$/,
  /^\(25-50\)% increased Duration of Shrine Effects on you$/,
  /^\(50-75\)% increased Effect of Shrine Buffs on you$/,
  /^Enemies Killed by your Hits are destroyed while Insane$/,
  /^\(30-40\)% less Physical and Chaos Damage Taken while Sane$/,
  /^You have Phasing while you have Cat's Stealth$/,
  /^You have Onslaught while you have Cat's Agility$/,
  /^\(30-40\)% increased Fortification Duration$/,
  /^Gain a random Blood Shrine buff every 10 seconds$/,
  /^\+\(1-10\) to maximum Fortification$/,
  /^Melee Hits from Strike Skills Fortify$/,
  /^Creates a Smoke Cloud on Rampage$/,
  /^Gain Unholy Might for 3 seconds on Rampage$/,
  /^Increases to Cast Speed from Arcane Surge also applies to Movement Speed$/,
  /^Gain Adrenaline when you become Flame-Touched$/,
  /^Lose Adrenaline when you cease to be Flame-Touched$/,
  /^10% increased Damage taken while Phasing$/,
  /^30% increased Evasion Rating while Phasing$/,
  /^10% increased Movement Speed while Phasing$/,
  /^also applies to Effect of Arcane Surge on you at \(200-250\)% of their value$/,
  /^You do not inherently take less Damage for having Fortification$/,
  /^\(15-25\)% increased Attack and Cast Speed while at maximum Fortification$/,
  // B13b: lines with a real consumer in unique-states / unique-systems /
  // allies / survival (this batch) or already implemented but never
  // registered (Headhunter family, Manastorm, Berek's, Badge, Sane,
  // Flame-Touched degen, explode join fragments).
  /^\(20-30\)% increased Damage with Hits against Rare monsters$/,
  /^When you Kill a Rare monster, you gain its Modifiers for 60 seconds$/,
  /^\(20-30\)% increased Damage with Hits against Magic monsters$/,
  /^20% chance when you Kill a Magic Monster to gain its Modifiers for 60 seconds$/,
  /^On Killing a Rare monster, a random Linked Minion gains its Modifiers for 60 seconds$/,
  /^Take 6000 Fire Damage per Second while Flame-Touched$/,
  /^Regenerate 10% Life over one second when Hit while Sane$/,
  /^\(20-25\)% chance to lose a Power Charge when you gain Elusive$/,
  /^\(20-25\)% chance to lose an Endurance Charge when you gain Fortification$/,
  /^When you Cast a Spell, Sacrifice all Mana to gain Added Maximum Lightning Damage$/,
  /^equal to 50% of Sacrificed Mana for 4 seconds$/,
  /^When you Kill a Shocked Enemy, inflict an equivalent Shock on each nearby Enemy$/,
  /^5% chance to grant an Endurance Charge to nearby Allies on Hit$/,
  /^their Maximum Life as Physical Damage$/,
  /^their Life as Lightning Damage which cannot Shock$/,
  /^when you inflict Poison with this weapon$/,
  /^the Attack time of your Main Hand Weapon$/,
  /^Strike Chance of your Main Hand Weapon$/,
  /^Increases and Reductions to (?:Chaos|Lightning|Cold|Physical|Fire) Damage also apply to Effect of$/,
  /^Upfront Cost to Use or Trigger a Skill, with a 0\.1 second Cooldown$/,
  /^50% more Damage with Arrow Hits at Close Range$/,
  /^Bow Knockback at Close Range$/,
  /^\+\(-2-2\) seconds to Avian's Might Duration$/,
  /^Adds \(20-25\) to \(37-40\) Cold Damage while you have Avian's Might$/,
  /^Adds \(1-3\) to \(55-62\) Lightning Damage while you have Avian's Might$/,
  /^20% increased Movement Speed while you have Cat's Stealth$/,
  /^Every 8 seconds, gain Avatar of Fire for 4 seconds$/,
  /^\+2000 Armour while you do not have Avatar of Fire$/,
  /^Every 10 seconds:$/,
  /^Gain 2% of Life per Enemy Hit with Attacks for 5 seconds$/,
  /^Gain 5% of Life per Enemy Killed for 5 seconds$/,
  /^Gain Sacrificial Zeal when you use a Skill, dealing you 150% of the Skill's Mana Cost as Physical Damage per Second$/,
  /^Hits have \(35-50\)% chance to ignore Enemy Physical Damage Reduction while you have Sacrificial Zeal$/,
  /^When you Attack, take \(15-20\)% of Life as Physical Damage for$/,
  /^25% chance to create a Smoke Cloud when Hit$/,
  /^Enemies Killed near corpses affected by your Curses explode, dealing$/,
  /^3% of their Life as Physical Damage$/,
  /^Regenerate 80 Energy Shield per Second per Poison on you, up to 400 per second$/,
  /^Gain \(4-6\)% of Non-Chaos Damage as Extra Chaos Damage per Summoned Void Spawn$/,
  /^\(60-100\)% increased Effect of Chills you inflict while Leeching Mana$/,
  /^\(60-100\)% increased Effect of Shocks you inflict while Leeching Energy Shield$/,
  /^Base Spell Critical Strike Chance of Spells is equal to that of Main Hand Weapon$/,
  /^Utility Flasks gain \(0-3\) Charges every 3 seconds$/,
  /^\(15-25\)% increased Damage while Leeching$/,
  /^\(30-40\)% increased Damage while Leeching$/,
  /^Gain \(120-150\) Life on Culling Strike$/,
  /^Gain \(10-20\) Mana on Culling Strike$/,
  /^15% increased Dexterity if Strength is higher than Intelligence$/,
  /^Attack Skills have Added Lightning Damage equal to 6% of maximum Mana$/,
  /^Spells deal added Chaos Damage equal to \(15-20\)% of your maximum Life$/,
  /^\(8-15\)% increased Attack and Cast Speed while Physical Aegis is depleted$/,
  /^\+\(50-60\)% to Fire Resistance while affected by Herald of Ash$/,
  /^\(5-10\)% increased Maximum Recovery per Life Leech for each 5% of Life Reserved$/,
  /^50% increased Damage while on Consecrated Ground$/,
  /^Enemies Blinded by you cannot inflict Damaging Ailments$/,
  /^Enemies Chilled by your Hits lessen their Damage dealt by half of Chill Effect$/,
  /^Unaffected by Chill while Leeching Mana$/,
  /^Unaffected by Shock while Leeching Energy Shield$/,
  /^Unaffected by Ignite or Shock if Maximum Life and Maximum Mana are within 500$/,
  /^When you lose Temporal Chains you gain maximum Rage$/,
  // 2026-12-27 spatial / enemy-source / flask-focus / misc batch
  // (unique-systems fold + engine/allies/defense channels; abstract
  // mappings documented in plan/传奇词条未生效清单.md).
  /^[\d.]+% increased Scorching Ray beam length$/,
  /^Arrows fired from the first firing points always Pierce$/,
  /^Arrows fired from the second firing points Fork$/,
  /^Arrows fired from the third firing points Return to you$/,
  /^Arrows fired from the fourth firing points Chain \+[\d.]+ times$/,
  /^Shocks you inflict spread to other Enemies within 1\.5 metres$/,
  /^Freezes you inflict spread to other Enemies within 1\.5 metres$/,
  /^Damage to Surrounding Targets$/,
  /^Damage to surrounding targets$/,
  /^Projectiles cannot collide with Enemies in Close Range$/,
  /^Minions can hear the whispers for 5 seconds after they deal a Critical Strike$/,
  /^Minions are Aggressive$/,
  /^Light Radius is based on Energy Shield instead of Life$/,
  /^Melee Strike Skills deal Splash Damage to surrounding targets$/,
  /^[\d.]+% chance for Impales on Enemies you Kill to Reflect Damage to surrounding Enemies$/,
  /^\([\d.-]+\)% chance to Sap Enemies in Chilling Areas$/,
  /^Nearby stationary Enemies gain a Grasping Vine every 0\.5 seconds$/,
  /^All Damage inflicts Poison against Enemies affected by at least 3 Grasping Vines$/,
  /^[\d.]+% chance to Avoid Projectiles while Phasing$/,
  /^Projectiles Pierce [\d.]+ additional Targets while you have Phasing$/,
  /^Projectiles Chain \+[\d.]+ times while you have Phasing$/,
  /^Chill nearby Enemies when you Focus, causing 30% reduced Action Speed$/,
  /^Nova Spells Cast at the targeted location instead of around you$/,
  /^[\d.]+% chance to Cause Monsters to Flee$/,
  /^Strike Skills also target the previous location they were used$/,
  /^Socketed Projectile Spells fire Projectiles in a circle$/,
  /^[\d.]+% increased Damage taken from Ghosts$/,
  /^-[\d.]+ Physical Damage taken from Projectile Attacks$/,
  /^-\([\d.]+-[\d.]+\) Physical Damage taken from Projectile Attacks$/,
  /^[\d.]+% increased Armour against Projectiles$/,
  /^-\([\d.]+-[\d.]+\) Physical Damage taken from Hits by Animals$/,
  /^[\d.]+% of Damage from Hits is taken from Marked Target's Life before you$/,
  /^Your Critical Strike Chance is Lucky while Focused$/,
  /^You can have an Offering of each type$/,
  /^Minions have \([\d.-]+\)% reduced Flask Charges used$/,
  /^Weapon if you've Hit with this Weapon Recently$/,
  /^Warcries grant Arcane Surge to you and Allies, with 10% increased effect per 5 power, up to 50%$/,
  /^Nearby allies Recover [\d.]+% of your Maximum Life when you Die$/,
  /^wielding a Bow, with a [\d.]+ second Cooldown$/,
  /^Modifiers to number of Projectiles instead apply$/,
  /^to the number of targets Projectiles Split towards$/,
];
// B8 lines with no real channel in the single-target model yet
// (size, Aggressive stance, knockback distance, projectile split,
// Focus, Excommunicated, repeat tracking, totem movement, skitterbot
// aura-to-player, whispers, Profane Proxy, shield-block counting,
// warcry knockback/area, splash to other enemies, Elemental Conflux
// alignment). They return null: honestly inactive, never estimated.
const B8_UNIMPLEMENTED_LINES = [
  /^Summoned Skitterbots' Auras affect you as well as Enemies$/,
  /^\(50-75\)% increased Effect of Non-Damaging Ailments inflicted by Summoned Skitterbots$/,
  /^100% increased Knockback Distance$/,
  /^Warcries Knock Back and Interrupt Enemies in a smaller Area$/,
  /^Totems have 100% increased Movement Speed$/,
  /^Count as Blocking Attack Damage from the first target Hit with each Shield Attack$/,
  /^You have Elemental Conflux if the stars are aligned$/,
];

// ---------------------------------------------------------------------------
// B13a: restriction lines, flavour reclassification and estimated-value
// cleanup. Every rule returns a flag/value key with a real downstream
// consumer (named in the comment); lines with no channel in the
// single-target model return {cut:true} so no estimated substitute
// survives, and crafting/state-descriptor lines return {flavour:true}
// for the registry's craft annotation. Checked before the generic
// batches so their estimated substitutes cannot win.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 2026-12-27 特殊规则批（异常/地面/光环/其他特殊规则）：每条返回的键都有
// 下游真消费者（注释标明文件），行为在对应系统结算。无通道的同批词条
// （阻碍免疫×2、敌人法力吸取保护×2、移动流血×2、盟友法力回复、智慧卷轴）
// 不在此表，保持未生效标注，原因见 plan/传奇词条未生效清单.md。
// ---------------------------------------------------------------------------
// 已在别处真生效的词条在 SPECIAL_RULES 内以 {cut:true} 防双计
// （势力标记、Assailum Snipe 等，见下方对应条目）。
const SPECIAL_RULES = [
  // 陷阱/地雷/旗帜传奇恢复批（2026-12-27）：契约键见
  // src/skills/trap-mine-banner.mjs，结算在 engine 部署/引爆/触发钩子。
  [/^([\d.]+)% increased Trap Damage$/,
    m => ({trapDamagePct: pct(m[1])})],
  [/^([\d.]+)% increased Mine Damage$/,
    m => ({mineDamagePct: pct(m[1])})],
  [/^([\d.]+)% (increased|reduced) Trap Throwing Speed$/,
    m => ({trapThrowSpeedPct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^([\d.]+)% (increased|reduced) Mine Throwing Speed$/,
    m => ({mineThrowSpeedPct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^([\d.]+)% (increased|reduced) Trap and Mine Throwing Speed$/,
    m => ({trapThrowSpeedPct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1),
      mineThrowSpeedPct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^Mines have ([\d.]+)% increased Detonation Speed$/,
    m => ({mineDetonationSpeed: pct(m[1])})],
  [/^([\d.]+)% (increased|reduced) Trap Duration$/,
    m => ({trapDurationPct: pct(m[1]) * (m[2] === 'reduced' ? -1 : 1)})],
  [/^Skills which Throw Traps throw up to ([\d.]+) additional Traps$/,
    m => ({additionalTraps: Number(m[1])})],
  [/^([\d.]+)% chance to throw up to ([\d.]+) additional Traps$/,
    m => ({additionalTrapsChance: pct(m[1]),
      additionalTrapsMax: Number(m[2])})],
  [/^Can have up to ([\d.]+) additional Traps placed at a time$/,
    m => ({trapLimit: Number(m[1])})],
  [/^Traps cannot be triggered by Enemies$/,
    {trapsCannotBeTriggeredByEnemies: 1}],
  [/^Traps from Skills are thrown randomly around targeted location$/,
    {trapsThrownRandomly: 1}],
  [/^Mines can be Detonated an additional time$/,
    {mineDetonateAdditionalTimes: 1}],
  [/^([\d.]+)% chance to gain a (Power|Frenzy|Endurance) Charge when you Throw a Trap$/,
    m => ({[{Power: 'powerChargeOnTrapThrowChance',
      Frenzy: 'frenzyChargeOnTrapThrowChance',
      Endurance: 'enduranceChargeOnTrapThrowChance'}[m[2]]]: pct(m[1])})],
  [/^([\d.]+)% chance to gain a (Power|Frenzy|Endurance) Charge when your Trap is triggered by an Enemy$/,
    m => ({[{Power: 'powerChargeOnTrapTriggerChance',
      Frenzy: 'frenzyChargeOnTrapTriggerChance',
      Endurance: 'enduranceChargeOnTrapTriggerChance'}[m[2]]]: pct(m[1])})],
  [/^([\d.]+)% chance to gain an Endurance, Frenzy or Power Charge when any of your Traps are Triggered by an Enemy$/,
    m => ({randomChargeOnTrapTriggerChance: pct(m[1])})],
  [/^([\d.]+)% chance to gain Phasing for ([\d.]+) seconds when your Trap is triggered by an Enemy$/,
    m => ({phasingOnTrapTriggerChance: pct(m[1]),
      phasingOnTrapTriggerSeconds: Number(m[2])})],
  [/^Recover ([\d.]+) Life when your Trap is triggered by an Enemy$/,
    m => ({lifeOnTrapTriggerFlat: Number(m[1])})],
  [/^Recover ([\d.]+) Energy Shield when your Trap is triggered by an Enemy$/,
    m => ({energyShieldOnTrapTriggerFlat: Number(m[1])})],
  [/^([\d.]+)% increased Movement Speed for ([\d.]+) seconds on Throwing a Trap$/,
    m => ({movementSpeedOnTrapThrowPct: pct(m[1]),
      movementSpeedOnTrapThrowSeconds: Number(m[2])})],
  [/^Skills used by Traps have ([\d.]+)% increased Area of Effect$/,
    m => ({trapAreaOfEffectPct: pct(m[1])})],
  [/^Skills which throw Traps Cost Life instead of Mana$/,
    {trapSkillsCostLife: 1}],
  // Assailum Snipe lines settle in unique-skills tick; cut here.
  [/^Socketed Non-Channelling Bow Skills are Triggered by Snipe$/, {cut: true}],
  [/^\+\d+ to maximum Snipe Stages$/, {cut: true}],
  [/^([\d.]+)% of Damage dealt by your Mines is Leeched to you as Life$/,
    m => ({mineDamageLifeLeechPct: pct(m[1])})],
  [/^Lose a Power Charge each second if you have not Detonated Mines Recently$/,
    {losePowerChargePerSecondNoDetonate: 1}],
  // Sign of the Sin Eater：盟友受击的异常改施加到玩家（engine 敌方回合）
  [/^Enemies inflict Elemental Ailments on you instead of nearby Allies$/,
    {signSinEaterRedirect: 1}],
  // Jorrhast's Blacksteel：allies.mjs minionDuration 只对 Animate Weapon
  [/^([\d.]+)% less Animate Weapon Duration$/,
    m => ({animateWeaponDurationLessPct: pct(m[1])})],
  // Ichimonji：auras.mjs 玩家侧光环/捷/增益效果乘算
  [/^([\d.]+)% increased Effect of Buffs on you$/,
    m => ({buffEffectOnYouPct: pct(m[1])})],
  // Lioneye's Glare：engine performSkill 攻击重复 +1（本人使用）
  [/^Attacks you use yourself Repeat an additional time$/,
    {attackRepeatBonus: 1}],
  // Xoph's Inception：unique-systems late fold 按穿透数加火焰附加
  [/^Arrows deal ([\d.]+) to ([\d.]+) Added Fire Damage for each time they've Pierced$/,
    m => ({xophPierceFireMin: Number(m[1]), xophPierceFireMax: Number(m[2])})],
  // Cane of Kulemak：pob-uniques 生成揭露词缀并按此倍率放大
  [/^([\d.]+)% increased Unveiled Modifier magnitudes$/,
    m => ({unveiledMagnitudePct: pct(m[1])})],
  // Dawnbreaker：engine 近期火焰击中承伤累计扣格挡
  [/^-([\d.]+)% Chance to Block Attack Damage for every ([\d.]+) Fire Damage taken from Hits Recently$/,
    m => ({dawnbreakerBlockLossPct: pct(m[1]),
      dawnbreakerFirePerBlockPoint: Number(m[2])})],
  // Plume of Pursuit：engine settleCombatHit 按重复序号定暴击
  [/^Spell Skills always deal Critical Strikes on final Repeat$/,
    {plumeFinalRepeatCrit: 1}],
  [/^Spell Skills cannot deal Critical Strikes except on final Repeat$/,
    {plumeNonFinalNoCrit: 1}],
  // Deidbell：warcries.mjs exertWarcry 几率不消耗鼓舞次数
  [/^Skills which Exert an Attack have ([\d.]+)% chance to not count that Attack$/,
    m => ({exertNotCountChance: pct(m[1])})],
  // Solaris Lorica：ground-buffs/player-ailments 混沌持续伤害减免池
  [/^([\d.]+)% reduced Chaos Damage taken over time$/,
    m => ({chaosDotTakenReducedPct: pct(m[1])})],
  // The Snowblind Grace：auras.mjs 极地装甲增益数值放大
  [/^([\d.]+)% increased Arctic Armour Buff Effect$/,
    m => ({arcticArmourBuffEffectPct: pct(m[1])})],
  // Garb of the Ephemeral：allies.mjs 盟友行动速度下限为基础值
  [/^Nearby Allies' Action Speed cannot be modified to below Base Value$/,
    {allyActionSpeedFloor: 1}],
  // Steppan Eard：ground-buffs applyGroundStats 按敌方地面开关
  [/^([\d.]+)% increased Movement Speed on Shocked Ground$/,
    m => ({movementSpeedOnShockedGroundPct: pct(m[1])})],
  [/^([\d.]+)% increased Damage on Burning Ground$/,
    m => ({damageOnBurningGroundPct: pct(m[1])})],
  [/^Regenerate ([\d.]+)% of Life per second on Chilled Ground$/,
    m => ({lifeRegenOnChilledGroundPct: pct(m[1])})],
  // Beacon of Madness：engine killEnemy 光荣疯狂期间击杀爆炸
  [/^Enemies you Kill while affected by Glorious Madness have a ([\d.]+)% chance to Explode, dealing a quarter of their Life as Chaos Damage$/,
    m => ({beaconMadnessExplodeChance: pct(m[1]),
      beaconMadnessExplodeLifePct: .25})],
  // Auxium：player-ailments 以 100% 能量护盾为冰缓/冰冻阈值
  [/^Chill Effect and Freeze Duration on you are based on ([\d.]+)% of Energy Shield$/,
    m => ({auxiumEsThresholdPct: pct(m[1])})],
  // Ryslatha's Coil：engine 物理攻击伤害 min/max 分别乘算
  [/^([\d.]+)% more Maximum Physical Attack Damage$/,
    m => ({physicalAttackMaxMorePct: pct(m[1])})],
  [/^([\d.]+)% less Minimum Physical Attack Damage$/,
    m => ({physicalAttackMinLessPct: pct(m[1])})],
  // Extractor Mentis：engine killEnemy 给附近敌人（下一波）增益
  [/^([\d.]+)% chance to grant Onslaught to nearby Enemies on Kill$/,
    m => ({grantEnemyOnslaughtOnKillChance: pct(m[1])})],
  [/^([\d.]+)% chance to grant Chaotic Might to nearby Enemies on Kill$/,
    m => ({grantEnemyChaoticMightOnKillChance: pct(m[1])})],
  // Eyes of the Greatwolf：pob-uniques 生成两条魔符附魔并按此倍率放大
  [/^([\d.]+)% increased Enchantment Modifier magnitudes$/,
    m => ({enchantmentMagnitudePct: pct(m[1])})],
  // The Felbog Fang：unique-systems tick 诅咒过半后效果放大
  [/^Your Curses have ([\d.]+)% increased Effect if ([\d.]+)% of Curse Duration expired$/,
    m => ({felbogCurseEffectPct: pct(m[1]),
      felbogCurseThresholdPct: pct(m[2])})],
  // Perquil's Toe：engine 敌人闪电部分幸运 / allies 盟友击中幸运
  [/^Lightning Damage of Enemies Hitting you is Lucky$/,
    {enemyLightningLucky: 1}],
  [/^Nearby Allies' Damage with Hits is Lucky$/,
    {allyHitLucky: 1}],
  // Rigwald's Curse：pob-passive-effects 爪条件词缀在徒手近战时生效
  [/^Modifiers to Claw Damage also apply to Unarmed Attack Damage with Melee Skills$/,
    {rigwaldClawDamageToUnarmed: 1}],
  [/^Modifiers to Claw Attack Speed also apply to Unarmed Attack Speed with Melee Skills$/,
    {rigwaldClawAttackSpeedToUnarmed: 1}],
  [/^Modifiers to Claw Critical Strike Chance also apply to Unarmed Critical Strike Chance with Melee Skills$/,
    {rigwaldClawCritToUnarmed: 1}],
  // The Eternal Struggle：pob-uniques 势力标记 + 支配判定，engine 斩杀
  [/^Searing Exarch Item$/, {cut: true}],
  [/^Eater of Worlds Item$/, {cut: true}],
  [/^Kill Enemies that have ([\d.]+)% or lower Life on Hit if The Searing Exarch is dominant$/,
    m => ({eternalExarchCullPct: pct(m[1])})],
  // Call of the Void：engine killEnemy 冰缓击杀按冰冻粉碎结算
  [/^Enemies Chilled by your Hits can be Shattered as though Frozen$/,
    {callOfVoidShatterChilled: 1}],
];
const SPECIAL_FLAG_KEYS = new Set(SPECIAL_RULES.flatMap(([, fn]) =>
  typeof fn === 'object' ? Object.keys(fn) : [
    'animateWeaponDurationLessPct', 'buffEffectOnYouPct',
    'xophPierceFireMin', 'xophPierceFireMax', 'unveiledMagnitudePct',
    'dawnbreakerBlockLossPct', 'dawnbreakerFirePerBlockPoint',
    'exertNotCountChance', 'chaosDotTakenReducedPct',
    'arcticArmourBuffEffectPct', 'movementSpeedOnShockedGroundPct',
    'damageOnBurningGroundPct', 'lifeRegenOnChilledGroundPct',
    'beaconMadnessExplodeChance',
    'beaconMadnessExplodeLifePct', 'auxiumEsThresholdPct',
    'physicalAttackMaxMorePct', 'physicalAttackMinLessPct',
    'grantEnemyOnslaughtOnKillChance',
    'grantEnemyChaoticMightOnKillChance', 'enchantmentMagnitudePct',
    'felbogCurseEffectPct', 'felbogCurseThresholdPct',
    'eternalExarchCullPct',
    // 陷阱/地雷恢复批契约键（engine 部署/触发/引爆钩子消费）
    'trapDamagePct', 'mineDamagePct', 'trapThrowSpeedPct',
    'mineThrowSpeedPct', 'mineDetonationSpeed', 'trapDurationPct',
    'additionalTraps', 'additionalTrapsChance', 'additionalTrapsMax',
    'trapLimit', 'trapsCannotBeTriggeredByEnemies', 'trapsThrownRandomly',
    'mineDetonateAdditionalTimes', 'powerChargeOnTrapThrowChance',
    'frenzyChargeOnTrapThrowChance', 'enduranceChargeOnTrapThrowChance',
    'powerChargeOnTrapTriggerChance', 'frenzyChargeOnTrapTriggerChance',
    'enduranceChargeOnTrapTriggerChance', 'randomChargeOnTrapTriggerChance',
    'phasingOnTrapTriggerChance', 'phasingOnTrapTriggerSeconds',
    'lifeOnTrapTriggerFlat', 'energyShieldOnTrapTriggerFlat',
    'movementSpeedOnTrapThrowPct', 'movementSpeedOnTrapThrowSeconds',
    'trapAreaOfEffectPct', 'trapSkillsCostLife', 'mineDamageLifeLeechPct',
    'losePowerChargePerSecondNoDetonate',
  ]));

const B13_RULES = [
  // --- Equipment restrictions (equipment-requirements resolveEquipment) ---
  [/^Can't use Chest armour$/, {cannotUseChestArmour: 1}],
  [/^Can't use other Rings$/, {cannotUseOtherRings: 1}],
  [/^Uses both hand slots$/, {usesBothHandSlots: 1}],
  [/^Cannot be used with Chaos Inoculation$/, {cannotUseWithChaosInoculation: 1}],
  // --- Handedness (equipment-stats / pob-uniques conditions) ---
  [/^Counts as Dual Wielding$/, {countsAsDualWielding: 1}],
  [/^Counts as all One Handed Melee Weapon Types$/,
    {countsAsAllOneHandedMelee: 1}],
  // --- Leech restrictions (survival drainHit/tickRecovery) ---
  [/^Cannot Leech Life$/, {cannotLeechLife: 1}],
  [/^Cannot Leech Mana$/, {cannotLeechMana: 1}],
  [/^Cannot Leech when on Low Life$/, {cannotLeechOnLowLife: 1}],
  // --- Reservation (unique-systems late fold, after applyAuras) ---
  [/^Reserves ([\d.]+)% of Life$/, m => ({reservesLifePct: pct(m[1])})],
  [/^Reserves ([\d.]+)% of Mana$/, m => ({reservesManaPct: pct(m[1])})],
  // --- Attribute bonuses removed (unique-systems late 'early' fold) ---
  [/^Strength provides no bonus to Maximum Life$/,
    {strengthNoLifeBonus: 1}],
  [/^Intelligence provides no inherent bonus to Maximum Mana$/,
    {intelligenceNoManaBonus: 1}],
  // --- Energy shield removed (survivalStats) ---
  [/^Cannot gain Energy Shield$/, {cannotGainEnergyShield: 1}],
  [/^Your Energy Shield starts at zero$/, {energyShieldStartsAtZero: 1}],
  // --- Defences / physical reduction set to zero (unique-systems) ---
  [/^Defences are Zero$/, {defencesZero: 1}],
  [/^You have no Armour or Maximum Energy Shield$/,
    {armourAndEsZero: 1}],
  [/^Physical Damage Reduction is zero$/, {physicalReductionZero: 1}],
  // --- Spells disabled (unique-systems final fold) ---
  [/^Your Spells are disabled$/, {spellsDisabled: 1}],
  // --- Regeneration / rage (engine regen zeroing, rage.mjs) ---
  [/^Life Recovery from Regeneration is not applied$/, {noLifeRegen: 1}],
  [/^Does not delay Inherent Loss of Rage$/, {rageLossNotDelayed: 1}],
  [/^You cannot gain Rage during Soul Gain Prevention$/,
    {cannotGainRageDuringSoulPrevention: 1}],
  // --- Knockback (unique-systems final fold; spatial in this model) ---
  [/^Cannot Knock Enemies Back$/, {cannotKnockEnemiesBack: 1}],
  [/^Cannot be Knocked Back$/, {cannotBeKnockedBack: 1}],
  // --- Projectile restrictions (existing pierce/fork/chain channel) ---
  [/^Projectiles cannot continue after colliding with targets$/,
    {projectilesCannotPierceForkChain: 1}],
  [/^Projectiles from Spells cannot Pierce$/,
    {spellProjectilesCannotPierce: 1}],
  [/^Enemy Projectiles Pierce you$/, {enemyProjectilesPierceYou: 1}],
  // --- Wither gate (unique-systems final fold vs enemy full life) ---
  [/^Cannot Inflict Wither on targets that are not on Full Life$/,
    {witherOnlyOnFullLife: 1}],
  // --- Silence immunity (unique-systems applyCurseToPlayer) ---
  [/^You cannot be Cursed with Silence$/, {silenceImmune: 1}],
  // --- No intangibility system exists; flag stays honestly inactive ---
  [/^Cannot gain Intangibility$/, {cannotGainIntangibility: 1}],
  // --- Armour conversion by gear piece (equipment-stats) ---
  [/^Gain no Armour from Equipped Body Armour$/,
    {gainNoArmourFromBodyArmour: 1}],
  [/^Armour from Equipped Shield is doubled$/, {shieldArmourDoubled: 1}],
  [/^Gain Maximum Life instead of Maximum Energy Shield from Equipped Armour Items$/,
    {lifeInsteadOfEsFromArmour: 1}],
  [/^Gain Ward instead of ([\d.]+)% of Armour and Evasion Rating from Equipped Body Armour$/,
    m => ({wardInsteadOfBodyDefencesPct: pct(m[1])})],
  // --- Crafting restrictions: uniques cannot roll affixes at all in
  // this game (currency/bench require normal/magic/rare), so these are
  // vacuously true; classified craft for the registry annotation. ---
  [/^Cannot roll Caster Modifiers$/, {flavour: true}],
  [/^Cannot roll Modifiers of Non-(?:Chaos|Lightning|Cold|Physical|Fire) Damage Types$/,
    {flavour: true}],
  // --- State descriptors of already-implemented systems ---
  [/^Shield with no Shaper Memory Summoned$/, {flavour: true}],
  [/^Maximum [\d.]+ Remembrance$/, {flavour: true}],
  [/^Has not Consumed any Gems$/, {flavour: true}],
  // --- Estimated substitutes replaced by true channels ---
  [/^Insufficient Mana doesn't prevent your Melee Attacks$/,
    {meleeAttacksIgnoreMana: 1}], // survival paymentPool/paySkillCost
  [/^Voracious Flame$/, {voraciousFlame: 1}], // conversion.mjs
  [/^Transfiguration of Soul$/, {transfigurationSoul: 1}],
  [/^Transfiguration of Body$/, {transfigurationBody: 1}],
  [/^Transfiguration of Mind$/, {transfigurationMind: 1}],
  [/^Allies' Aura Buffs do not affect you$/,
    {alliesAuraBuffsDoNotAffectYou: 1}],
  [/^Your Aura Buffs do not affect allies$/,
    {yourAuraBuffsDoNotAffectAllies: 1}],
  [/^You are Cursed with Vulnerability$/, {selfCurseVulnerability: 1}],
  [/^Nearby Enemies are Scorched$/, {nearbyEnemiesScorched: 1}],
  [/^Excommunicate Enemies on Melee Hit for ([\d.]+) seconds$/,
    m => ({excommunicateOnMeleeHitSeconds: Number(m[1])})],
  [/^Melee Attacks have \+([\d.]+)% to Critical Strike Chance against Excommunicated Enemies$/,
    m => ({excommunicatedCritChance: pct(m[1])})],
  [/^Your Mark Transfers to another Enemy when Marked Enemy dies$/,
    {markTransfersOnDeath: 1}],
  [/^Chaos Damage is taken from Mana before Life$/,
    {chaosDamageFromMana: 1}], // survival takeHit
  // Tag-scoped duration/cast-speed: true keys consumed by the curse /
  // brand / link / offering runtimes instead of the generic channels.
  [/^Brand Skills have ([\d.]+)% increased Duration$/,
    m => ({brandDurationPct: pct(m[1])})],
  [/^Curse Skills have ([\d.]+)% increased Skill Effect Duration$/,
    m => ({curseDurationPct: pct(m[1])})],
  [/^Link Skills have ([\d.]+)% increased Skill Effect Duration$/,
    m => ({linkDurationPct: pct(m[1])})],
  [/^Offering Skills have ([\d.]+)% reduced Duration$/,
    m => ({offeringDurationPct: -pct(m[1])})],
  [/^Curse Skills have ([\d.]+)% increased Cast Speed$/,
    m => ({curseCastSpeedPct: pct(m[1])})],
  [/^Mark Skills have ([\d.]+)% increased Cast Speed$/,
    m => ({markCastSpeedPct: pct(m[1])})],
  [/^Link Skills have ([\d.]+)% increased Cast Speed$/,
    m => ({linkCastSpeedPct: pct(m[1])})],
  [/^Pact Skills have ([\d.]+)% increased Cast Speed$/,
    m => ({pactCastSpeedPct: pct(m[1])})],
  [/^Warcry Skills have ([\d.]+)% increased Area of Effect$/,
    m => ({warcryAreaPct: pct(m[1])})], // scoped range: folds in engine while a warcry is in use
  // Minion-death ground: rate is exact, ground duration is not in the
  // line; keys stay dead until the ground channel takes a duration.
  [/^Your Minions spread Caustic Ground on Death, dealing ([\d.]+)% of their maximum Life as Chaos Damage per second$/,
    m => ({minionDeathGroundChaosPct: pct(m[1])})],
  [/^Your Minions spread Burning Ground on Death, dealing ([\d.]+)% of their maximum Life as Fire Damage per second$/,
    m => ({minionDeathGroundFirePct: pct(m[1])})],
  // Bound Fate rotation header; sub-lines are phases, not unconditional
  // stats (unique-systems folds the active phase).
  [/^Every ([\d.]+) seconds, gain one of the following for ([\d.]+) seconds:$/,
    m => ({boundFateRotation: Number(m[1])})],
  // Tag-scoped damage/duration is evaluated by the conditional channel
  // (skillTags); the state-free channel must not grant it generically.
  [/^Chaos Skills have [\d.]+% increased Skill Effect Duration$/,
    {cut: true}],
  [/^[\d.]+% increased Damage with Vaal Skills$/, {cut: true}],
  [/^Deal Triple Damage with Elemental Skills$/, {cut: true}],
  [/^\+[\d.]+ metres to Weapon Range$/, {cut: true}],
  // Movement-skill damage/attack speed settle in the conditional
  // channel (movement tag gate); cut here so they never fold global.
  [/^[\d.]+% increased Damage with Movement Skills$/, {cut: true}],
  [/^[\d.]+% increased Attack Speed with Movement Skills$/, {cut: true}],
  // No channel in the single-target model: honestly inactive, never
  // estimated (spatial / surrounding targets / lucky-unlucky enemy
  // damage portions).
  [/^Damage to [Ss]urrounding [Tt]argets$/, {cut: true}],
  [/^Physical Damage of Enemies Hitting you is Unlucky$/, {cut: true}],
  [/^Lightning Damage of Enemies Hitting you is Lucky$/, {cut: true}],
  [/^Nova Spells Cast at the targeted location instead of around you$/,
    {cut: true}],
  [/^Strike Skills also target the previous location they were used$/,
    {cut: true}],
  [/^have fewer than [\d.]+ Poisons on you$/, {cut: true}],
  [/^your maximum number of Power Charges$/, {cut: true}],
  // Bound Fate phase lines (folded by rotation, see above).
  [/^Your Hits are always Critical Strikes$/, {cut: true}],
  [/^Hits against you are always Critical Strikes$/, {cut: true}],
  [/^Attacks cannot Hit you$/, {cut: true}],
  [/^Attacks against you always Hit$/, {cut: true}],
  [/^Your Damage with Hits is Lucky$/, {cut: true}],
  [/^Damage of Hits against you is Lucky$/, {cut: true}],
];
// B13a flag keys survive the conditional-line filter: they are switches
// consumed downstream, not panel estimates.
const B13_FLAG_KEYS = new Set(B13_RULES.flatMap(([, fn]) =>
  typeof fn === 'object' ? Object.keys(fn) : []));

// ---------------------------------------------------------------------------
// B13b: remaining-mechanism sweep. Every rule returns a key with a real
// downstream consumer in src/combat (named in the comment); lines with no
// channel in the single-target model stay cut/null and are reported, not
// estimated. Checked before the generic batches so their substitutes
// (generic damagePct / dead keys with lost scope) cannot win.
// ---------------------------------------------------------------------------
const B13B_RULES = [
  // --- Damage taken as another type, from Hits (defense shiftDamageTaken;
  // the generic fallback pattern misses the "from Hits" wording) ---
  [/^([+-]?[\d.]+)% of (Physical|Fire|Cold|Lightning|Chaos) Damage from Hits taken as (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({[m[2].toLowerCase() + 'TakenAs' + m[3]]: pct(m[1])})],
  [/^([+-]?[\d.]+)% of Elemental Damage from Hits taken as (Physical|Chaos) Damage$/,
    m => Object.fromEntries(['fire', 'cold', 'lightning']
      .map(type => [type + 'TakenAs' + m[2], pct(m[1])]))],
  // --- Flat damage taken (defense incomingDamageBySource) ---
  [/^-([\d.]+) (Fire|Cold|Lightning|Chaos) Damage taken from Hits$/,
    m => ({['flat' + m[2] + 'Reduction']: Number(m[1])})],
  [/^-([\d.]+) (Fire|Cold|Lightning|Chaos) Damage taken$/,
    m => ({['flat' + m[2] + 'Reduction']: Number(m[1])})],
  [/^\+([\d.]+) Physical Damage taken from Attack Hits$/,
    m => ({flatPhysicalTakenExtra: Number(m[1])})],
  // Armour also applies to one named type (defense armour fraction);
  // the generic batch key lost which type.
  [/^Armour also applies to (Lightning|Chaos|Fire|Cold) Damage taken from Hits$/,
    m => ({['armorApplies' + m[1]]: 1})],
  // Physical / non-chaos damage bypassing ES (defense share stash +
  // survival loseResources). Chaos bypasses ES by default in defense;
  // "does not bypass" lines set chaosEsProtect / chaosNoBypassPct.
  [/^Physical Damage taken bypasses Energy Shield$/,
    {physicalBypassEsPct: 1}],
  [/^([\d.]+)% of Non-Chaos Damage taken bypasses Energy Shield$/,
    m => ({nonChaosBypassEsPct: pct(m[1])})],
  // Avoid one element from Hits (defense roll, like Kiloava).
  [/^([\d.]+)% chance to Avoid (Fire|Cold|Lightning|Chaos|Physical) Damage from Hits$/,
    m => ({['avoid' + m[2] + 'HitChance']: pct(m[1])})],
  // Reflect a share of melee physical taken (defense stash, settled in
  // unique-states tick); reflect immunity stops monster thorns (defense
  // strike). Crown of the Pale King leeches the reflected amount.
  [/^([\d.]+)% of Melee Physical Damage taken reflected to Attacker$/,
    m => ({meleePhysicalReflectPct: pct(m[1])})],
  [/^Damage cannot be Reflected$/, {reflectImmune: 1}],
  [/^([\d.]+)% of Damage you Reflect to Enemies when Hit is leeched as Life$/,
    m => ({reflectLeechLifePct: pct(m[1])})],
  // --- Cost / mana (survival paymentPool/paySkillCost) ---
  // Increased mana cost is negative cost efficiency, exactly:
  // cost = base / (1 + efficiency).
  [/^([\d.]+)% increased Mana Cost of Skills$/,
    m => ({manaCostEfficiency: 1 / (1 + pct(m[1])) - 1})],
  [/^Attacks Cost Life instead of Mana$/, {attackLifeCost: 1}],
  [/^Curse Skills cost Life instead of Mana$/, {curseLifeCost: 1}],
  [/^Skills Cost Energy Shield instead of Mana or Life$/, {esCost: 1}],
  [/^Skills gain a Base Life Cost equal to ([\d.]+)% of Base Mana Cost$/,
    m => ({covenantLifeCostPct: pct(m[1])})],
  [/^Skills gain a Base Energy Shield Cost equal to ([\d.]+)% of Base Mana Cost$/,
    m => ({covenantEsCostPct: pct(m[1])})],
  [/^Your Skills deal you ([\d.]+)% of Mana Spent on Upfront Skill Mana Costs as Physical Damage$/,
    m => ({scoldManaDamagePct: pct(m[1])})],
  [/^Spells cause you to gain Energy Shield equal to their Upfront$/,
    {esGainEveryThirdCost: 1}],
  [/^([\d.]+)% of Lightning Damage is taken from Mana before Life$/,
    m => ({lightningFromManaPct: pct(m[1])})],
  // --- Leech (survival drainHit/tickRecovery, leech.mjs) ---
  [/^([\d.]+)% of Attack Damage Leeched as Life on Critical Strike$/,
    m => ({lifeLeechOnCrit: pct(m[1])})],
  [/^Maximum Recovery per Energy Shield Leech is Doubled$/,
    {energyShieldLeechCapPct: 1}],
  [/^([\d.]+)% reduced Maximum Recovery per Life Leech$/,
    m => ({lifeLeechCapPct: -pct(m[1])})],
  [/^([\d.]+)% of Life Leech applies to Enemies as Chaos Damage$/,
    m => ({retchPct: pct(m[1])})],
  // --- Charges / rage (charges rollChargeEvent hitTaken, rage.mjs) ---
  [/^Gain an Endurance Charge when you are Hit$/,
    {enduranceChargeOnHit: 1}],
  [/^Gain ([\d.]+) Rage after Spending a total of 200 Mana$/,
    m => ({ragePer200Mana: Number(m[1])})],
  [/^Maximum Rage is Halved$/, {maxRageHalved: 1}],
  [/^Rage grants Spell Damage instead of Attack Damage$/,
    {rageSpell: 1}],
  [/^Immune to Curses while you have at least ([\d.]+) Rage$/,
    m => ({curseImmuneRageThreshold: Number(m[1])})],
  [/^Enemy Hits inflict Temporal Chains on you$/,
    {curseSelfTemporalChains: 1}],
  // --- Minions (allies.mjs) ---
  // Family-specific degen with the rolled rate; the generic batch key
  // dropped both family and value.
  [/^Summoned Skeletons take ([\d.]+)% of their Maximum Life per second as Fire Damage$/,
    m => ({skeletonDegenFirePct: pct(m[1])})],
  [/^Raised Zombies take ([\d.]+)% of their Maximum Life per second as Fire Damage$/,
    m => ({zombieDegenFirePct: pct(m[1])})],
  [/^Summoned Raging Spirits take ([\d.]+)% of their Maximum Life per second as Chaos Damage$/,
    m => ({ragingSpiritDegenChaosPct: pct(m[1])})],
  [/^Socketed Golem Skills have Minions Regenerate ([\d.]+)% of Life per second$/,
    m => ({golemRegenPct: pct(m[1])})],
  [/^Socketed Golem Skills gain ([\d.]+)% of Maximum Life as Extra Maximum Energy Shield$/,
    m => ({golemLifeAsExtraES: pct(m[1])})],
  // Circle of Ambition: herald-scoped, never global aura/reservation.
  [/^Herald of Thunder has ([\d.]+)% increased Buff Effect$/,
    m => ({heraldThunderBuffEffectPct: pct(m[1])})],
  [/^Herald of Thunder has ([\d.]+)% increased Mana Reservation Efficiency$/,
    m => ({heraldThunderReservationEfficiency: pct(m[1])})],
  [/^([\d.]+)% increased Mana Reservation Efficiency of Herald Skills$/,
    m => ({heraldReservationEfficiency: pct(m[1])})],
  [/^([\d.]+) Physical Damage taken on Minion Death$/,
    m => ({minionDeathSelfDamage: Number(m[1])})],
  [/^Gain Onslaught for ([\d.]+) seconds when you Cast Socketed Golem Skill$/,
    m => ({onslaughtOnGolemSeconds: Number(m[1])})],
  // --- Loot / experience / requirements (existing channels) ---
  [/^([\d.]+)% increased Quantity of Items found$/,
    m => ({itemQuantity: pct(m[1])})],
  [/^([\d.]+)% increased Experience Gain of Gems$/,
    m => ({gemExperiencePct: pct(m[1])})],
  [/^\+([\d.]+) (Strength|Dexterity|Intelligence) and (Strength|Dexterity|Intelligence) Requirement$/,
    m => ({['requirement' + m[2] + 'Flat']: Number(m[1]),
      ['requirement' + m[3] + 'Flat']: Number(m[1])})],
  [/^([\d.]+)% increased Attribute Requirements$/,
    m => ({requirementAttributePct: pct(m[1])})],
  // --- Curse duration/effect on you and yours (unique-systems) ---
  [/^([\d.]+)% reduced Duration of Curses on you$/,
    m => ({curseDurationOnPlayerPct: -pct(m[1])})],
  [/^([\d.]+)% increased Duration of Curses on you$/,
    m => ({curseDurationOnPlayerPct: pct(m[1])})],
  [/^([\d.]+)% less Effect of your Curses$/,
    m => ({curseEffectLessPct: pct(m[1])})],
  [/^([\d.]+)% increased Effect of Curses on you$/,
    m => ({curseEffectOnPlayerPct: pct(m[1])})],
  // --- Less attack speed / burning damage (unique-systems final fold,
  // multiplicative after the additive pools) ---
  [/^([\d.]+)% less Attack Speed$/,
    m => ({attackSpeedLessPct: pct(m[1])})],
  [/^([\d.]+)% less Burning Damage$/,
    m => ({burningLessPct: pct(m[1])})],
  // Cast-speed increases also apply to attack speed (final fold).
  [/^Increases and Reductions to Cast Speed apply to Attack Speed$/,
    {castSpeedAppliesToAttackSpeed: 1}],
  // Movement speed set (final fold overrides the additive pool).
  [/^Your Movement Speed is ([\d.]+)% of its base value$/,
    m => ({movementSpeedSet: pct(m[1])})],
  // --- Stun (engine stun chance/duration channels) ---
  [/^([\d.]+)% increased Stun Threshold$/,
    m => ({stunThresholdPct: pct(m[1])})],
  [/^([\d.]+)% increased Stun Duration on you$/,
    m => ({stunRecovery: 1 / (1 + pct(m[1])) - 1})],
  [/^Melee Hits which Stun Fortify$/, {fortifyOnMeleeStunChance: 1}],
  [/^Stun Threshold is based on ([\d.]+)% of your Mana instead of Life$/,
    m => ({stunThresholdManaPct: pct(m[1])})],
  [/^Stun Threshold is based on Energy Shield instead of Life$/,
    {stunThresholdEs: 1}],
  // --- Ground / enemy state (ground-buffs, player-ailments, defense) ---
  [/^([\d.]+)% increased Effect of Consecrated Ground you create$/,
    m => ({consecratedEffectPct: pct(m[1])})],
  [/^Enemies Blinded by you cannot inflict Damaging Ailments$/,
    {blindedEnemyNoDamagingAilments: 1}],
  [/^Enemies Chilled by your Hits lessen their Damage dealt by half of Chill Effect$/,
    {callOfVoidChillLess: 1}],
  // Player is always stationary in this model.
  [/^([\d.]+)% reduced Elemental Damage taken while stationary$/,
    m => ({elementalHitTakenLessPct: pct(m[1])})],
  // --- Keystones with a true channel here (unique-states/survival) ---
  [/^You have no Intelligence$/, {noIntelligence: 1}],
];
const B13B_FLAG_KEYS = new Set([
  'physicalBypassEsPct', 'reflectImmune', 'attackLifeCost',
  'curseLifeCost', 'esCost', 'esGainEveryThirdCost', 'maxRageHalved',
  'rageSpell', 'curseSelfTemporalChains', 'castSpeedAppliesToAttackSpeed',
  'fortifyOnMeleeStunChance', 'stunThresholdEs', 'noIntelligence',
  'blindedEnemyNoDamagingAilments', 'callOfVoidChillLess',
  'energyShieldLeechCapPct', 'lifeLeechCapPct', 'manaCostEfficiency',
  'enduranceChargeOnHit', 'itemQuantity', 'experiencePct',
  'requirementAttributePct', 'stunThresholdPct', 'consecratedEffectPct',
  'covenantLifeCostPct', 'covenantEsCostPct', 'reflectLeechLifePct',
  'meleePhysicalReflectPct', 'golemLifeAsExtraES', 'golemRegenPct',
  'heraldThunderBuffEffectPct', 'heraldThunderReservationEfficiency',
  'heraldReservationEfficiency',
  'onslaughtOnGolemSeconds', 'curseImmuneRageThreshold',
  'curseDurationOnPlayerPct', 'curseEffectLessPct', 'curseEffectOnPlayerPct',
  'attackSpeedLessPct', 'burningLessPct', 'movementSpeedSet',
  'stunThresholdManaPct', 'elementalHitTakenLessPct',
  'skeletonDegenFirePct', 'zombieDegenFirePct', 'ragingSpiritDegenChaosPct',
  'minionDeathSelfDamage', 'ragePer200Mana', 'retchPct', 'lifeLeechOnCrit',
  'scoldManaDamagePct', 'lightningFromManaPct', 'physicalBypassEsPct',
  'nonChaosBypassEsPct', 'flatPhysicalTakenExtra',
  // 2026-12-27 批1真通道 flag（条件词拦截豁免）
  'chargeShareEndurance', 'chaosEsProtect', 'chaosNoBypassPct',
  'onslaughtOnVaalSeconds', 'innerConviction', 'hitsOnlyKillFrozen',
  'biscoMagicRarity', 'biscoNormalQuantity',
]);

export function uniqueLineStats(text) {
  if (uniqueLineCache.has(text)) return uniqueLineCache.get(text);
  const result = uniqueLineStatsUncached(text);
  uniqueLineCache.set(text, result);
  return result;
}
function uniqueLineStatsUncached(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (SOCKETED_IMPLEMENTED_LINES.some(re => re.test(clean))) return {cut: true};
  if (ABYSS_IMPLEMENTED_LINES.some(re => re.test(clean))) return {cut: true};
  if (ELDER_SHAPER_IMPLEMENTED_LINES.some(re => re.test(clean))) return {cut: true};
  if (B6_IMPLEMENTED_LINES.some(re => re.test(clean))) return {cut: true};
  if (B7_IMPLEMENTED_LINES.some(re => re.test(clean))) return {cut: true};
  if (B8_IMPLEMENTED_LINES.some(re => re.test(clean))) return {cut: true};
  if (B8_UNIMPLEMENTED_LINES.some(re => re.test(clean))) return null;
  if (CUT.test(clean)) return {cut: true};
  if (FLAVOUR.test(clean)) return {flavour: true};
  if (KEYSTONES[clean]) return KEYSTONES[clean];
  let result = null;
  for (const [re, fn] of [...SPECIAL_RULES, ...B13_RULES, ...B13B_RULES, ...B6_CHARGE_RULES, ...B7_RULES, ...RULES, ...BATCH1, ...BATCH2, ...BATCH3, ...BATCH4, ...BATCH5, ...BATCH6, ...BATCH7, ...BATCH8, ...BATCH9, ...FALLBACKS]) {
    const m = clean.match(re);
    if (m) { result = typeof fn === 'function' ? fn(m) : fn; break; }
  }
  if (result?.cut || result?.flavour) return result;
  // {cut:true} rather than null: pobUniqueStats falls back to
  // ascLineStats on null, which would re-add some of these conditional
  // lines unconditionally through the ascendancy channel. This applies
  // even when no rule matched here, for the same reason.
  // The player is always stationary in this model, so "while stationary"
  // fungal ground is permanently up; keep its flag for the explode gate.
  if (result?.fungalGroundStationary) return result;
  const probe = clean.replace(/during any Flask Effect/gi, '').replace(/per second/gi, '');
  const flagOnly = result && Object.keys(result).length > 0 &&
    Object.keys(result).every(key => B6_FLAG_KEYS.has(key) ||
      B7_FLAG_KEYS.has(key) || B13_FLAG_KEYS.has(key) ||
      B13B_FLAG_KEYS.has(key) || SPECIAL_FLAG_KEYS.has(key));
  if (!flagOnly && (UNIMPLEMENTED_LINE.test(clean) || CONDITIONAL_LINE.test(probe))) return {cut: true};
  if (!result) return null;
  if (!flagOnly && /\bwhen\b|On Killing/i.test(probe)) {
    const numericKeys = Object.entries(result)
      .filter(([, value]) => typeof value === 'number').map(([key]) => key);
    if (!numericKeys.every(key => PROC_KEY.test(key))) return {cut: true};
  }
  return result;
}

// ---------------------------------------------------------------------------
// Conditional evaluation (B4): text lines whose effect depends on live
// state. uniqueLineStats above stays state-free and cuts these lines;
// conditionalUniqueLineStats evaluates them against a context built by
// pob-uniques from the real game state (enemy ailments, gear composition,
// recent events, charges, allies) or, for the 'final' phase, from the
// resolved panel (life/mana/reservation, attributes, uncapped resistances).
// Returns null when the line is not a conditional line handled here,
// {deferred:true} when it needs the final phase, {} when the condition is
// false (true zero), or the stat object when it holds. No estimated
// constants: cores whose only mapping is an invented substitute (Unlucky
// damage, ignore-resistance folded into penetration) stay unhandled.
const COND_CORE_RULES = [
  [/^([\d.]+)% increased (Armour|Evasion Rating|Energy Shield|Maximum Life|Maximum Mana)$/,
    m => ({[{'Armour':'armorPct','Evasion Rating':'evasionRatingPct','Energy Shield':'energyShieldPct','Maximum Life':'hpPct','Maximum Mana':'manaPct'}[m[2]]]: pct(m[1])})],
  [/^([\d.]+)% increased (Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield)$/,
    m => Object.fromEntries((m[2] === 'Armour and Evasion' ? ['armorPct','evasionRatingPct']
      : m[2] === 'Armour and Energy Shield' ? ['armorPct','energyShieldPct']
      : ['evasionRatingPct','energyShieldPct']).map(key => [key, pct(m[1])]))],
  [/^\+([\d.]+) to (Armour|Evasion Rating|maximum Life|maximum Mana|maximum Energy Shield)$/,
    m => ({[{'Armour':'armor','Evasion Rating':'evasionRating','maximum Life':'maxHp','maximum Mana':'bonusMana','maximum Energy Shield':'energyShield'}[m[2]]]: Number(m[1])})],
  [/^([\d.]+)% increased (Quantity|Rarity) of Items found$/,
    m => ({[m[2] === 'Quantity' ? 'itemQuantity' : 'itemRarity']: pct(m[1])})],
  [/^\+([\d.]+)% to (Fire|Cold|Lightning|Chaos) Resistance$/,
    m => ({[m[2].toLowerCase() + 'Resistance']: pct(m[1])})],
  [/^\+([\d.]+)% to all (Elemental )?Resistances$/, m => ({resistance: pct(m[1])})],
  [/^\+([\d.]+)% to all maximum Resistances$/,
    m => ({maxFireResistance: pct(m[1]), maxColdResistance: pct(m[1]), maxLightningResistance: pct(m[1])})],
  [/^([\d.]+)% additional Physical Damage Reduction$/, m => ({physicalReduction: pct(m[1])})],
  [/^([\d.]+)% reduced Damage taken$/, m => ({damageTakenPct: -pct(m[1])})],
  [/^You have Culling Strike$/, {cullingStrike: .1}],
  [/^You have Phasing$/, {phasing: 1}],
  [/^Regenerate ([\d.]+) Life per second$/i, m => ({regen: Number(m[1])})],
  [/^Regenerate ([\d.]+) Mana per second$/i, m => ({bonusManaRegen: Number(m[1])})],
  [/^Regenerate ([\d.]+) Energy Shield per second$/i, m => ({energyShieldRegenPerSecond: Number(m[1])})],
  [/^Regenerate ([\d.]+)% of Life per second$/i, m => ({lifeRegenPct: pct(m[1])})],
  [/^Regenerate ([\d.]+)% of Energy Shield per second$/i, m => ({esRegenPct: pct(m[1])})],
  [/^([\d.]+)% of Damage Leeched as (Life|Mana|Energy Shield)$/,
    m => ({[m[2] === 'Life' ? 'lifeLeech' : m[2] === 'Mana' ? 'manaLeech' : 'energyShieldLeech']: pct(m[1])})],
  [/^([\d.]+)% of Attack Damage Leeched as (Life|Mana|Energy Shield)$/,
    m => ({[m[2] === 'Life' ? 'lifeLeech' : m[2] === 'Mana' ? 'manaLeech' : 'energyShieldLeech']: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage to (?:Hits|Attacks|Spells)$/,
    m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Adds ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage$/,
    m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^Hits with this Weapon deal ([\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) (?:Physical|Fire|Cold|Lightning|Chaos) Damage to Hits with this Weapon$/,
    m => ({damage: (Number(m[1]) + Number(m[2])) / 2})],
  [/^([\d.]+)% increased Attack and Cast Speed$/,
    m => ({attackSpeed: pct(m[1]), castSpeed: pct(m[1])})],
  [/^\+([\d.]+) (Armour|Evasion Rating)$/,
    m => ({[m[2] === 'Armour' ? 'armor' : 'evasionRating']: Number(m[1])})],
  [/^([+-]?[\d.]+)% to all Resistances$/, m => ({resistance: pct(m[1])})],
  [/^([\d.]+)% increased Defences$/,
    m => ({armorPct: pct(m[1]), evasionRatingPct: pct(m[1]), energyShieldPct: pct(m[1])})],
  // B6 per-charge cores with true downstream channels.
  [/^([\d.]+)% reduced Elemental Damage taken from Hits$/,
    m => ({elementalHitTakenLessPct: pct(m[1])})],
  [/^([\d.]+)% increased Damage taken$/, m => ({damageTakenPct: pct(m[1])})],
  [/^([\d.]+)% chance to Avoid Damage of each Element from Hits$/,
    m => ({avoidElementalHitChance: pct(m[1])})],
  [/^([\d.]+)% of Damage is taken from Mana before Life$/,
    m => ({manaBeforeLifeBonus: pct(m[1])})],
  [/^([\d.]+)% increased Effect of Elusive on you$/,
    m => ({elusiveEffectPct: pct(m[1])})],
  [/^\+([\d.]+) to maximum Fortification$/, m => ({fortifyMaxBonus: Number(m[1])})],
  [/^([\d.]+) (Fire|Cold|Lightning) Damage taken per second$/,
    m => ({selfDamagePerSecond: Number(m[1])})],
  [/^Gain ([\d.]+) (Life|Mana|Energy Shield) (?:on|when you) (Kill|Hit|Block)$/,
    m => {
      const key = {LifeKill:'lifeOnKill', ManaKill:'manaOnKill', 'Energy ShieldKill':'esOnKill',
        LifeHit:'lifeOnHit', ManaHit:'bonusManaHit', LifeBlock:'lifeOnBlock', ManaBlock:'manaOnBlock'}[m[2] + m[3]];
      return key ? {[key]: Number(m[1])} : null;
    }],
  // "with Hits and Ailments" cores (Singularity/Vulconus/Kongming/
  // Farrul's/Gang's/Hyperboreus/Rotblood/Valako/Maloney's): the
  // increased pool feeds hits (globalIncrease / typed increaseFor)
  // and ailments (genericIncrease baseDamagePct / typed pathIncrease)
  // alike, exactly like the unscoped typed increased lines.
  [/^([\d.]+)% increased (Damage|Physical Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Elemental Damage) with Hits and Ailments$/,
    m => ({[{'Damage':'damagePct','Physical Damage':'physicalPct',
      'Fire Damage':'firePct','Cold Damage':'coldPct',
      'Lightning Damage':'lightningPct','Chaos Damage':'chaosPct',
      'Elemental Damage':'elementalDamagePct'}[m[2]]]: pct(m[1])})],
  // "with Hits" only (Spine of the First Claimant, Headhunter):
  // damageWithHitsPct enters hit globalIncrease, never ailment rates.
  [/^([\d.]+)% increased Damage with Hits$/,
    m => ({damageWithHitsPct: pct(m[1])})],
];
// Cores that only have invented-substitute mappings in the batches above.
const COND_CORE_REJECT = /Unlucky|ignore Enemy|equal to|also apply to|Nearby|per (?!second)|while|against|Recently|\bif\b/i;
function condCoreStats(text) {
  const clean = text.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  if (!clean || COND_CORE_REJECT.test(clean)) return null;
  for (const [re, fn] of COND_CORE_RULES) {
    const m = clean.match(re);
    if (m) return typeof fn === 'function' ? fn(m) : fn;
  }
  const result = uniqueLineStats(clean);
  if (!result || result.cut || result.flavour || result.restriction) return null;
  const numeric = Object.entries(result).filter(([, v]) => typeof v === 'number');
  if (!numeric.length || numeric.length !== Object.keys(result).length) return null;
  // Keys with no downstream consumer would be fake-effective; reject cores
  // that only map to them.
  const DEAD = new Set(['hitLucky', 'flaskInstant',
    'movementSpeedSet', 'maxResistance', 'ailmentAvoidance', 'ragePerSecond',
    'lifeRegenFlat', 'esRegenFlat', 'manaRegenFlat', 'damageTakenFlat',
    'conflux', 'gainPowerCharge', 'gainFrenzyCharge', 'gainEnduranceCharge']);
  if (numeric.some(([key]) => DEAD.has(key))) return null;
  return Object.fromEntries(numeric);
}
const condGate = (holds, stats, phase = 'state') =>
  stats ? {phase, stats: holds ? stats : null} : null;
const condScale = (count, stats, phase = 'state', cap = Infinity) => {
  if (!stats) return null;
  const steps = Math.min(Math.max(0, count || 0), cap);
  return {phase, stats: steps > 0
    ? Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, v * steps])) : null};
};

const ENEMY_STATE_WORDS = {
  Bleeding:'bleeding', Ignited:'ignited', Burning:'burning', Chilled:'chilled',
  Frozen:'frozen', Shocked:'shocked', Poisoned:'poisoned', Blinded:'blinded',
  Cursed:'cursed', Taunted:'taunted', Hindered:'hindered', Maimed:'maimed',
  Intimidated:'intimidated',
};
const PLAYER_AILMENT_WORDS = {
  Ignited:'ignite', Chilled:'chill', Shocked:'shock', Frozen:'freeze', Bleeding:'bleed',
};

// Specific lines whose core is a mechanism with a true channel, or whose
// generic core mapping would be an estimate. Each entry: [regex, fn(m, ctx)]
// returning a condGate/condScale result or null.
const COND_SPECIFIC = [
  // Curtain Call: attribute thresholds grant an additional mine per
  // throw (final phase reads the resolved panel attributes).
  [/^Skills which throw Mines throw up to 1 additional Mine if you have at least ([\d.]+) (Dexterity|Intelligence)$/,
    (m, ctx) => condGate(ctx.final &&
      ctx.final[m[2].toLowerCase()] >= Number(m[1]),
      {additionalMines: 1}, 'final')],
  // Esh's Visage: chaos does not bypass ES while not on Low Life.
  [/^Chaos Damage taken does not bypass Energy Shield while not on Low Life$/,
    (m, ctx) => condGate(ctx.final ? !ctx.final.lowLife : false,
      {chaosEsProtect: 1}, 'final')],
  // B13b conditionals (enemy/player/gear state the context already has).
  [/^Enemies Frozen by you take ([\d.]+)% increased Damage$/,
    (m, ctx) => condGate(ctx.enemy.frozen,
      {enemyDamageTakenPct: pct(m[1])})],
  [/^([\d.]+)% increased Global Physical Damage while Frozen$/,
    (m, ctx) => condGate(ctx.player.ailments.freeze,
      {physicalPct: pct(m[1])})],
  [/^([\d.]+)% increased Global Armour while you have no Energy Shield$/,
    (m, ctx) => condGate(ctx.player.energyShield <= 0,
      {armorPct: pct(m[1])})],
  // Enemy damage unlucky folds into the engine's enemy-hit roll channel.
  [/^Damage of Enemies Hitting you is Unlucky while you are on Full Life$/,
    (m, ctx) => condGate(ctx.final?.fullLife,
      {enemyHitUnluckyFlask: 1}, 'final')],
  [/^Damage of Enemies Hitting you is Unlucky while you are on Low Life$/,
    (m, ctx) => condGate(ctx.final?.lowLife,
      {enemyHitUnluckyFlask: 1}, 'final')],
  [/^Damage of Enemies Hitting you is Unlucky while you have a Magic Ring Equipped$/,
    (m, ctx) => condGate(ctx.gear.magicRing,
      {enemyHitUnluckyFlask: 1})],
  [/^Damage of Enemies Hitting you is Unlucky while you are Cursed with Vulnerability$/,
    (m, ctx) => condGate(ctx.gear.selfCursedVulnerability,
      {enemyHitUnluckyFlask: 1})],
  [/^([\d.]+)% increased Damage taken while on Full Energy Shield$/,
    (m, ctx) => condGate(ctx.final && ctx.final.barrierMax > 0 &&
      ctx.player.energyShield >= ctx.final.barrierMax,
      {damageTakenPct: pct(m[1])}, 'final')],
  [/^([\d.]+)% increased Movement Speed while on Full Energy Shield$/,
    (m, ctx) => condGate(ctx.final && ctx.final.barrierMax > 0 &&
      ctx.player.energyShield >= ctx.final.barrierMax,
      {movementSpeed: pct(m[1])}, 'final')],
  [/^([\d.]+)% chance to deal Triple Damage while you have at least ([\d.]+) Strength$/,
    (m, ctx) => condGate(ctx.final &&
      ctx.final.strength >= Number(m[2]),
      {tripleDamageChance: pct(m[1])}, 'final')],
  [/^1% less Elemental Damage taken per Raised Zombie$/,
    (m, ctx) => condScale(ctx.allies.zombies,
      {elementalHitTakenLessPct: .01})],
  // B7 conversion/ailment conditionals.
  [/^Gain ([\d.]+)% of Physical Damage as Extra (Cold|Fire|Lightning|Chaos) Damage if you've used an? (Sapphire|Ruby|Topaz|Amethyst) Flask Recently$/,
    (m, ctx) => condGate(ctx.recent('flask_' + m[3].toLowerCase()),
      {['extraPhys' + m[2]]: pct(m[1])})],
  [/^Gain ([\d.]+)% of Physical Damage as Extra Damage of a random Element while you are Ignited$/,
    (m, ctx) => condGate(ctx.player.ailments.ignite,
      {extraPhysicalAsRandomElement: pct(m[1])})],
  [/^Hits ignore Enemy Monster (Fire|Cold|Lightning|Chaos) Resistance while you are Ignited$/,
    (m, ctx) => condGate(ctx.player.ailments.ignite,
      {['ignore' + m[1] + 'Resistance']: 1})],
  [/^Elemental Damage with Hits is Lucky while you are Shocked$/,
    (m, ctx) => condGate(ctx.player.ailments.shock, {elementalHitLucky: 1})],
  [/^Damage Penetrates ([\d.]+)% Elemental Resistances while you are Chilled$/,
    (m, ctx) => condGate(ctx.player.ailments.chill,
      {elementalPenetration: pct(m[1])})],
  [/^Immune to Freeze and Chill while Ignited$/,
    (m, ctx) => condGate(ctx.player.ailments.ignite,
      {freezeImmune: 1, chillImmune: 1})],
  [/^([\d.]+)% chance to Avoid being Shocked while Chilled$/,
    (m, ctx) => condGate(ctx.player.ailments.chill, {shockAvoidance: pct(m[1])})],
  [/^You always Ignite while Burning$/,
    (m, ctx) => condGate(ctx.player.ailments.ignite, {igniteChance: 1})],
  [/^Deal no Damage when not on Low Life$/,
    (m, ctx) => condGate(ctx.final ? !ctx.final.lowLife : false,
      {dealNoAllDamage: 1}, 'final')],
  [/^You have Scorching Conflux, Brittle Conflux and Sapping Conflux while your two highest Attributes are equal$/,
    (m, ctx) => {
      if (!ctx.final) return condGate(false, {confluxAltAilments: 1}, 'final');
      const attrs = [ctx.final.strength, ctx.final.dexterity, ctx.final.intelligence]
        .sort((a, b) => b - a);
      return condGate(attrs[0] === attrs[1], {confluxAltAilments: 1}, 'final');
    }],
  [/^Enemies Poisoned by you cannot deal Critical Strikes$/,
    (m, ctx) => condGate(ctx.enemy.poisoned, {enemyCritImmune: 1})],
  [/^Your Hits can't be Evaded by Blinded Enemies$/,
    (m, ctx) => condGate(ctx.enemy.blinded, {hitsCantBeEvaded: 1})],
  [/^([\d.]+)% reduced Spell Damage taken from Blinded Enemies$/,
    (m, ctx) => condGate(ctx.enemy.blinded,
      {spellDamageTakenLessFromBlindedPct: pct(m[1])})],
  [/^Enemies near corpses affected by your Curses are Blinded$/,
    (m, ctx) => condGate(ctx.allies.corpses > 0 && ctx.enemy.cursed,
      {blindChance: 1})],
  [/^Wither on Hit with this weapon against Enemies with at least ([\d.]+) Poisons on them$/,
    (m, ctx) => condGate(ctx.enemy.poisonStacks >= Number(m[1]),
      {witherChance: 1})],
  // Enemy-state mechanisms with exact channels.
  [/^Enemies Blinded by you have Malediction$/,
    (m, ctx) => condGate(ctx.enemy.blinded, {enemyDamageTakenPct: .1})],
  [/^Enemies Taunted by you take ([\d.]+)% increased Damage$/,
    (m, ctx) => condGate(ctx.enemy.taunted, {enemyDamageTakenPct: pct(m[1])})],
  [/^Enemies Taunted by your Warcries Explode on death, dealing ([\d.]+)% of their maximum Life as Chaos Damage$/,
    (m, ctx) => condGate(ctx.enemy.taunted, {explodeOnTauntedKillChaosLifePct: pct(m[1])})],
  [/^Enemies you Shock have ([\d.]+)% reduced (?:Cast|Movement|Attack) Speed$/,
    (m, ctx) => condGate(ctx.enemy.shocked, {enemySlowPct: pct(m[1])})],
  [/^Always Poison on Hit against Cursed Enemies$/,
    (m, ctx) => condGate(ctx.enemy.cursed, {poisonChance: 1})],
  [/^You have Culling Strike against Cursed Enemies$/,
    (m, ctx) => condGate(ctx.enemy.cursed, {cullingStrikeAgainstCursed: .1})],
  [/^Culling Strike against (Frozen|Shocked|Ignited|Burning) Enemies$/,
    (m, ctx) => condGate(ctx.enemy[ENEMY_STATE_WORDS[m[1]]], {cullingStrike: .1})],
  [/^Your spells have ([\d.]+)% chance to Shock against Frozen Enemies$/,
    (m, ctx) => condGate(ctx.enemy.frozen && ctx.skillTags?.includes('法术'), {shockChance: pct(m[1])})],
  [/^Non-Chilled Enemies you Poison are Chilled$/,
    (m, ctx) => condGate(!ctx.enemy.chilled, {chillChance: 1})],
  [/^Enemies Chilled by your Hits have Damage taken increased by Chill Effect$/,
    (m, ctx) => condGate(ctx.enemy.chilled, {bitterFrost: 1})],
  [/^Damage Penetrates ([\d.]+)% (Cold|Fire) Resistance against (Chilled|Blinded) Enemies$/,
    (m, ctx) => condGate(ctx.enemy[ENEMY_STATE_WORDS[m[3]]],
      {[m[2].toLowerCase() + 'Penetration']: pct(m[1])})],
  [/^Hits ignore Enemy Monster Chaos Resistance if all Equipped Items are (Shaper|Elder) Items$/,
    (m, ctx) => condGate(m[1] === 'Shaper' ? ctx.gear.allShaper : ctx.gear.allElder,
      {ignoreChaosResistance: 1})],
  [/^The stars are aligned if you have 6 Influence types among other Equipped Items$/,
    () => null], // Elemental Conflux has no channel in this model.
  [/^You have Elemental Conflux if the stars are aligned$/,
    () => null],
  // Gear composition mechanisms.
  [/^Chill Enemies for ([\d.]+) second on Hit with this Weapon when in Off Hand$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === 'off', {chillChance: 1})],
  [/^Attacks Chain an additional time when in Main Hand$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === 'main', {extraChain: 1})],
  [/^Damage of Enemies Hitting you is Unlucky while you have a Magic Ring Equipped$/,
    () => null], // Unlucky has no true channel; stays ineffective.
  [/^\+([\d.]+) to maximum Life if there are no Life Modifiers on other Equipped Items$/,
    (m, ctx) => condGate(!ctx.gear.lifeModifiersOnOtherItems, {maxHp: Number(m[1])})],
  [/^([\d.]+)% increased Quantity of Items found with a Magic Item Equipped$/,
    (m, ctx) => condGate(ctx.gear.magicItem, {itemQuantity: pct(m[1])})],
  [/^Remove an Ailment when you use a Flask if all Equipped Items are Elder Items$/,
    (m, ctx) => condGate(ctx.gear.allElder, {flaskCleanse: 1})],
  [/^(Left|Right) Ring slot: Cover Enemies in Ash for 5 seconds when you Ignite them$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === (m[1] === 'Left' ? 'ring1' : 'ring2')
      && ctx.enemy.ignited, {ashAura: 1})],
  [/^(Left|Right) Ring slot: Cover Enemies in Frost for 5 seconds when you Freeze them$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === (m[1] === 'Left' ? 'ring1' : 'ring2')
      && ctx.enemy.frozen, {chillChance: 1})],
  [/^(Left|Right) ring slot: Projectiles from Spells Chain \+([\d.]+) times$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === (m[1] === 'Left' ? 'ring1' : 'ring2'),
      {extraChain: Number(m[2])})],
  [/^(Left|Right) ring slot: Projectiles from Spells Fork$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === (m[1] === 'Left' ? 'ring1' : 'ring2'),
      {fork: 1})],
  [/^(Left|Right) ring slot: Regenerate ([\d.]+)% of Energy Shield per second$/,
    (m, ctx) => condGate(ctx.gear.itemSlot === (m[1] === 'Left' ? 'ring1' : 'ring2'),
      {esRegenPct: pct(m[2])})],
  // Life / mana mechanisms (final phase: needs resolved pools).
  [/^Your Critical Strike Chance is Lucky while on Low Life$/,
    (m, ctx) => condGate(ctx.final?.lowLife, {critLucky: 1}, 'final')],
  [/^You have Phasing while on Low Life$/,
    (m, ctx) => condGate(ctx.final?.lowLife, {phasing: 1}, 'final')],
  [/^([\d.]+)% increased Quantity of Items found when on Low Life$/,
    (m, ctx) => condGate(ctx.final?.lowLife, {itemQuantity: pct(m[1])}, 'final')],
  [/^([\d.]+)% increased Spell Damage taken when on Low Mana$/,
    (m, ctx) => condGate(ctx.final?.lowMana, {damageTakenPct: pct(m[1])}, 'final')],
  [/^Adds ([\d.]+) to ([\d.]+) (Cold|Fire|Lightning) Damage to Spells while no Life is Reserved$/,
    (m, ctx) => condGate(ctx.final && !ctx.final.lifeReservedPct,
      {damage: (Number(m[1]) + Number(m[2])) / 2}, 'final')],
  // Stationary is permanent in this model; moving never happens (user rule).
  [/^Iron Reflexes while stationary$/, (m, ctx) => condGate(true, {ironReflexes: 1})],
  [/^You have Fungal Ground around you while stationary$/,
    () => condGate(true, {fungalGroundStationary: 1})],
  [/^Drops Shocked Ground while moving/, () => condGate(false, {shockChance: 1})],
  // Nearby enemies: the single current enemy is nearby in combat.
  [/^Nearby Enemies have (Fire|Cold|Lightning) Exposure(?: while at maximum Rage)?$/,
    (m, ctx) => condGate(ctx.enemy.present
      && (!/maximum Rage/.test(m[0]) || ctx.player.rage >= ctx.player.rageMax),
      {['nearby' + m[1] + 'Exposure']: 1})],
  [/^Nearby Enemies are Blinded while Physical Aegis is not depleted$/,
    (m, ctx) => condGate(ctx.enemy.present && ctx.player.physicalAegisUp, {blindChance: 1})],
  [/^Nearby Enemies have ([\d.]+)% increased Fire and Cold Resistances$/,
    (m, ctx) => condGate(ctx.enemy.present,
      {enemyFireResistance: pct(m[1]), enemyColdResistance: pct(m[1])})],
  [/^Nearby Enemies have Lightning Resistance equal to yours$/,
    (m, ctx) => condGate(ctx.enemy.present && ctx.final,
      {enemyLightningResistanceSet: ctx.final?.lightningResistance}, 'final')],
  [/^Nearby Enemies' Chaos Resistance is 0$/,
    (m, ctx) => condGate(ctx.enemy.present, {enemyChaosResistanceSet: 0})],
  [/^Nearby Enemies are Covered in Ash$/,
    (m, ctx) => condGate(ctx.enemy.present, {ashAura: 1})],
  [/^Nearby Enemies are Scorched$/,
    () => null], // Aura scorch base effect has no verified channel here.
  [/^Nearby Enemies are Crushed while you have at least ([\d.]+) Rage$/,
    (m, ctx) => condGate(ctx.enemy.present && ctx.player.rage >= Number(m[1]),
      {enemyPhysicalDamageTakenPct: .15})],
  [/^Nearby Enemies cannot deal Critical Strikes$/,
    (m, ctx) => condGate(ctx.enemy.present, {enemyCritImmune: 1})],
  [/^Chill nearby Enemies when you Focus, causing ([\d.]+)% reduced Action Speed$/,
    () => null], // No Focus skill state in this model.
  // Nearby allies = living summons (user rule). Stats go to minion channels.
  [/^Nearby Allies have ([\d.]+)% increased Item Rarity$/,
    (m, ctx) => condGate(ctx.allies.count > 0, {itemRarity: pct(m[1])})],
  [/^Nearby Allies have Culling Strike$/,
    (m, ctx) => condGate(ctx.allies.count > 0, {minionCullingStrike: .1})],
  [/^Nearby Allies have \+([\d.]+)% to Critical Strike Multiplier$/,
    (m, ctx) => condGate(ctx.allies.count > 0, {minionCritMulti: pct(m[1])})],
  [/^Nearby Allies have \+([\d.]+) Fortification$/,
    (m, ctx) => condGate(ctx.allies.count > 0, {minionFortification: Number(m[1])})],
  [/^Nearby allies gain ([\d.]+)% increased Damage$/,
    (m, ctx) => condGate(ctx.allies.count > 0, {minionPct: pct(m[1])})],
  [/^You and nearby allies gain ([\d.]+)% increased Damage$/,
    (m, ctx) => condGate(true, {damagePct: pct(m[1]),
      ...(ctx.allies.count > 0 ? {minionPct: pct(m[1])} : {})})],
  [/^You and nearby Allies have ([\d.]+)% increased Mana Regeneration Rate$/,
    (m, ctx) => condGate(true, {manaRegenPct: pct(m[1])})],
  [/^Nearby Allies gain ([\d.]+)% increased Mana Regeneration Rate$/,
    () => null], // Minion mana regeneration has no channel.
  [/^Nearby Allies gain ([\d.]+)% of Life Regenerated per second$/,
    (m, ctx) => condGate(ctx.allies.count > 0, {minionRegenPct: pct(m[1])})],
  [/^If you Consumed a corpse Recently, you and nearby Allies Regenerate ([\d.]+)% of Life per second$/,
    (m, ctx) => condGate(ctx.recent('consumeCorpse'),
      {lifeRegenPct: pct(m[1]), ...(ctx.allies.count > 0 ? {minionRegenPct: pct(m[1])} : {})})],
  [/^([\d.]+)% chance to Avoid being Chilled or Frozen if you have used a Fire Skill Recently$/,
    (m, ctx) => condGate(ctx.recent('fireSkill'),
      {chillAvoidance: pct(m[1]), freezeAvoidance: pct(m[1])})],
  [/^Regenerate ([\d.]+)% of Energy Shield per second if you've dealt a Critical Strike with this weapon Recently$/,
    (m, ctx) => condGate(ctx.recent('weaponCrit'), {esRegenPct: pct(m[1])})],
  [/^You take ([\d.]+) Chaos Damage per second for 3 seconds on Kill$/,
    (m, ctx) => condGate(ctx.recent('kill', 3), {selfDamagePerSecond: Number(m[1])})],
  [/^Gain ([\d.]+) Energy Shield per Enemy Hit with Attacks$/,
    (m, ctx) => condGate(ctx.isAttack, {energyShieldOnHit: Number(m[1])})],
  [/^Enemies Cursed by you are Hindered if ([\d.]+)% of Curse Duration expired$/,
    (m, ctx) => condGate(ctx.enemy.cursed && ctx.enemy.curseExpiredFraction >= pct(m[1]),
      {hinderChance: 1})],
  // The grant itself is conditional (engine checks bleeding on hit);
  // the source stat must stay present or charge-source validation sees
  // it vanish when the bleed expires and rejects the save.
  [/^Gain a Frenzy Charge on Hit while Bleeding$/,
    () => condGate(true, {frenzyChargeOnHitWhileBleeding: 1})],
  [/^Regenerate ([\d.]+)% of Life per second for each different Ailment affecting you$/,
    (m, ctx) => condScale(Object.values(ctx.player.ailments).filter(Boolean).length,
      {lifeRegenPct: pct(m[1])})],
  [/^You count as on (Full|Low) Life while you are Cursed with Vulnerability$/,
    (m, ctx) => condGate(ctx.gear.selfCursedVulnerability,
      {[m[1] === 'Low' ? 'countAsLowLife' : 'countAsFullLife']: 1})],
  [/^Cursed Enemies cannot inflict Elemental Ailments on You$/,
    (m, ctx) => condGate(ctx.enemy.cursed, {cursedEnemyAilmentImmune: 1})],
  [/^Enemies Cursed by you take ([\d.]+)% increased Damage if ([\d.]+)% of Curse Duration expired$/,
    (m, ctx) => condGate(ctx.enemy.cursed && ctx.enemy.curseExpiredFraction >= pct(m[2]),
      {enemyDamageTakenPct: pct(m[1])})],
];

// Generic condition suffixes/prefixes: strip the condition, evaluate the
// remaining core stat line, gate on the real state.
function condGeneric(text, ctx) {
  let m;
  // against/to <state> Enemies; against Enemies that are on Full/Low Life
  if ((m = text.match(/^(.+?) (?:against|to) (Bleeding|Ignited|Burning|Chilled|Frozen|Shocked|Poisoned|Blinded|Cursed|Taunted|Hindered|Maimed) Enemies$/)))
    return condGate(ctx.enemy[ENEMY_STATE_WORDS[m[2]]], condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) against Enemies that are on (Full|Low) Life$/)))
    return condGate(m[2] === 'Full' ? ctx.enemy.fullLife : ctx.enemy.lowLife, condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) against Enemies affected by (\d+) Spider's Webs$/)))
    return null; // No Spider's Web system.
  // Headhunter / Replica Headhunter: enemy rarity is live pack state.
  if ((m = text.match(/^(.+?) against (Rare|Magic) monsters$/)))
    return condGate(ctx.enemy.rarity === m[2].toLowerCase(),
      condCoreStats(m[1]));
  // while/when player state
  if ((m = text.match(/^(.+?) while (?:you are )?stationary$/i)))
    return condGate(true, condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) while (?:you are )?moving$/i)))
    return condGate(false, condCoreStats(m[1]) ?? {damagePct: 0});
  if ((m = text.match(/^(.+?) (?:while|when) (?:you are )?on (Low|Full) (Life|Mana)$/i)))
    return condGate(ctx.final?.[(m[2].toLowerCase() + m[3])], condCoreStats(m[1]), 'final');
  if ((m = text.match(/^(.+?) while not on Low Life$/i)))
    return condGate(ctx.final && !ctx.final.lowLife, condCoreStats(m[1]), 'final');
  if ((m = text.match(/^(.+?) while (Ignited|Chilled|Shocked|Frozen|Bleeding)$/i)))
    return condGate(ctx.player.ailments[PLAYER_AILMENT_WORDS[m[2]]], condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) while in (Blood|Sand) Stance$/i)))
    return condGate(ctx.player.stance === m[2].toLowerCase(), condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) while at maximum (Power|Frenzy|Endurance) Charges$/i))) {
    const key = m[2].toLowerCase();
    return condGate(ctx.charges[key] > 0 && ctx.charges[key] >= ctx.charges.cap[key],
      condCoreStats(m[1]));
  }
  if ((m = text.match(/^(.+?) while you have at least ([\d.]+) Rage$/i)))
    return condGate(ctx.player.rage >= Number(m[2]), condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) while you have no Energy Shield$/i)))
    return condGate(ctx.player.energyShield <= 0, condCoreStats(m[1]));
  // gear composition suffixes
  if ((m = text.match(/^(.+?) (?:when )?in (Main|Off) Hand$/)))
    return condGate(ctx.gear.itemSlot === m[2].toLowerCase(), condCoreStats(m[1]));
  if ((m = text.match(/^(.+?) while Unarmed$/)))
    return condGate(ctx.gear.unarmed, condCoreStats(m[1]));
  if ((m = text.match(/^([\d.]+)% (increased|more) (.+?) with Unarmed (?:Melee )?Attacks$/))) {
    // More stays more (Facebreaker's 600-1000% more Physical, Seven
    // Teachings more Attack Speed): per-source more channels, never
    // folded into the increased pool.
    if (m[2] === 'more') {
      const key = {'Attack Speed':'attackSpeedMorePct',
        'Physical Damage':'physicalMorePct',
        'Damage':'moreDamagePct'}[m[3]];
      return key ? condGate(ctx.gear.unarmed && ctx.isAttack,
        {[key]: pct(m[1])}) : null;
    }
    return condGate(ctx.gear.unarmed && ctx.isAttack,
      condCoreStats(`${m[1]}% increased ${m[3]}`));
  }
  if ((m = text.match(/^\+([\d.]+)% to Unarmed Melee Attack Critical Strike Chance$/)))
    return condGate(ctx.gear.unarmed, {critChance: pct(m[1])});
  if ((m = text.match(/^\+([\d.]+)% to Critical Strike Multiplier with Unarmed Melee Attacks$/)))
    return condGate(ctx.gear.unarmed, {critMulti: pct(m[1])});
  if ((m = text.match(/^Adds ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage to Unarmed Melee Hits$/)))
    return condGate(ctx.gear.unarmed, {damage: (Number(m[1]) + Number(m[2])) / 2});
  if ((m = text.match(/^Adds ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage to Spells while Unarmed$/)))
    return condGate(ctx.gear.unarmed && ctx.skillTags?.includes('法术'),
      {damage: (Number(m[1]) + Number(m[2])) / 2});
  if ((m = text.match(/^\+([\d.]+)% to Off Hand Critical Strike Chance$/)))
    return condGate(ctx.gear.itemSlot === 'off', {critChance: pct(m[1])});
  if ((m = text.match(/^([\d.]+)% more Main Hand attack speed$/)))
    return condGate(ctx.gear.itemSlot === 'main', {attackSpeed: pct(m[1])});
  // recent-event suffixes (4 second window, the game's "recently")
  const recentCore = (core, key, negate = false) =>
    condGate(ctx.recent(key) !== negate, condCoreStats(core));
  if ((m = text.match(/^(.+?) if you(?:'ve| have) Killed Recently$/i)))
    return recentCore(m[1], 'kill');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) Blocked Recently$/i)))
    return recentCore(m[1], 'block');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) Hit Recently$/i)))
    return recentCore(m[1], 'hitEnemy');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) taken a Savage Hit Recently$/i)))
    return recentCore(m[1], 'savageHit');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) used a Vaal Skill Recently$/i)))
    return recentCore(m[1], 'vaalSkill');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) Consumed a corpse Recently$/i)))
    return recentCore(m[1], 'consumeCorpse');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) changed Stance Recently$/i)))
    return recentCore(m[1], 'stanceChange');
  if ((m = text.match(/^(.+?) if you(?:'ve| have) used a Fire Skill Recently$/i)))
    return recentCore(m[1], 'fireSkill');
  if ((m = text.match(/^You have Phasing if you(?:'ve| have) (Killed|Blocked) Recently$/i)))
    return condGate(ctx.recent(m[1] === 'Killed' ? 'kill' : 'block'), {phasing: 1});
  if ((m = text.match(/^Gain ([\d.]+)% of Physical Damage as Extra (Cold|Fire|Lightning|Chaos) Damage if you(?:'ve| have) used an? (Sapphire|Ruby|Topaz|Amethyst) Flask Recently$/i)))
    return condGate(ctx.recent('flask_' + m[3].toLowerCase()),
      {['extraPhys' + m[2]]: pct(m[1])});
  if ((m = text.match(/^([\d.]+) Lightning Damage taken per second per Power Charge if your Skills have dealt a Critical Strike Recently$/i)))
    return condScale(ctx.recent('crit') ? ctx.charges.power : 0,
      {selfDamagePerSecond: Number(m[1])});
  return null;
}

// Per-X scaling: the count comes from the real scaling source; the core is
// the per-unit stat line. Attribute/resistance/reservation sources need the
// final panel, everything else reads live state.
function condScaling(text, ctx) {
  let m;
  const capOf = text.match(/,? up to (?:a maximum of )?([\d.]+)%?$/i);
  const cap = capOf ? Number(capOf[1]) : Infinity;
  const body = capOf ? text.slice(0, capOf.index) : text;
  const scaled = (count, core, phase = 'state', capPct = cap) => {
    const stats = condCoreStats(core);
    if (!stats) return null;
    // Cap is on the total percentage for %-cores; convert to a step cap.
    let stepCap = Infinity;
    if (Number.isFinite(capPct)) {
      const values = Object.values(stats);
      if (values.length === 1 && values[0] > 0 && values[0] < 1)
        stepCap = Math.floor((capPct / 100) / values[0] + 1e-9);
    }
    return condScale(count, stats, phase, stepCap);
  };
  // Nebulis: per 1% of each elemental resistance above the threshold,
  // counting uncapped resistance per element.
  if ((m = body.match(/^([\d.]+)% increased Elemental Damage per 1% Fire, Cold, or Lightning Resistance above ([\d.]+)%$/)))
    return condScale(ctx.final ? ['fire', 'cold', 'lightning'].reduce((sum, type) =>
      sum + Math.max(0, Math.floor(ctx.final.uncappedResistance[type] * 100) - Number(m[2])), 0) : 0,
      {elementalDamagePct: pct(m[1])}, 'final');
  if ((m = body.match(/^([\d.]+)% increased Elemental Damage per 1% Missing Fire, Cold, or Lightning Resistance$/)))
    return condScale(ctx.final ? ['fire', 'cold', 'lightning'].reduce((sum, type) =>
      sum + Math.max(0, 75 - Math.floor(ctx.final.uncappedResistance[type] * 100)), 0) : 0,
      {elementalDamagePct: pct(m[1])}, 'final', Math.floor(cap / Number(m[1])));
  // B6 charge scaling with an extra gate / cap source.
  if ((m = body.match(/^([\d.]+)% increased Damage per Frenzy Charge with Hits against Enemies on Low Life$/)))
    return condScale(ctx.enemy.lowLife ? ctx.charges.frenzy : 0,
      {damagePct: pct(m[1])});
  if ((m = body.match(/^Minions have ([\d.]+)% increased Critical Strike Chance per Maximum Power Charge you have$/)))
    return condScale(ctx.charges.cap.power, {minionCritChancePct: pct(m[1])});
  if ((m = body.match(/^([\d.]+) Fire Damage taken per second per Endurance Charge if you've been Hit Recently$/i)))
    return condScale(ctx.recent('hitTaken') ? ctx.charges.endurance : 0,
      {selfDamagePerSecond: Number(m[1])});
  if ((m = body.match(/^([\d.]+) Cold Damage taken per second per Frenzy Charge while moving$/i)))
    return condScale(0, {selfDamagePerSecond: Number(m[1])}); // player is stationary
  // Charges / fortification / rage
  if ((m = body.match(/^(.+?) per (Power|Frenzy|Endurance) Charge$/))) { const r = scaled(ctx.charges[m[2].toLowerCase()], m[1]); if (r) return r; }
  if ((m = body.match(/^(.+?) per Fortification(?: on you)?$/))) { const r = scaled(ctx.player.fortifyStacks, m[1]); if (r) return r; }
  if ((m = body.match(/^Minions have ([\d.]+)% chance to deal Double Damage per Fortification on you$/)))
    return condScale(ctx.player.fortifyStacks, {minionDoubleDamageChance: pct(m[1])});
  // Summons / totems / brands / corpses
  const allyCounts = {
    'Raised Zombie': ctx.allies.zombies, 'Raised Spectre': ctx.allies.spectres,
    'Summoned Skeleton': ctx.allies.skeletons,
    'Summoned Raging Spirit': ctx.allies.ragingSpirits,
    'Summoned Totem': ctx.allies.totems, 'Brand': ctx.allies.brands,
    'Minion from your Non-Vaal Skills': ctx.allies.minions,
    'nearby corpse': ctx.allies.corpses,
  };
  if ((m = body.match(/^(.+?) (?:per|for each) (Raised Zombie|Raised Spectre|Summoned Skeleton|Summoned Raging Spirit|Summoned Totem|Brand|Minion from your Non-Vaal Skills|nearby corpse)$/))) { const r = scaled(allyCounts[m[2]], m[1]); if (r) return r; }
  if ((m = body.match(/^For each nearby corpse, (.+)$/)))
    return scaled(ctx.allies.corpses, m[1]);
  if ((m = body.match(/^You and your Totems Regenerate ([\d.]+)% of Life per second for each Summoned Totem$/)))
    return condScale(ctx.allies.totems,
      {lifeRegenPct: pct(m[1]), minionRegenPct: pct(m[1])});
  if ((m = body.match(/^Minions have \+([\d.]+)% to Critical Strike Multiplier per Withered Debuff on Enemy$/)))
    return condScale(ctx.enemy.witherStacks, {minionCritMulti: pct(m[1])});
  // Enemy-side counts
  if ((m = body.match(/^Adds ([\d.]+) to ([\d.]+) Chaos Damage for each Curse on the Enemy$/)))
    return condScale(ctx.enemy.curseCount, {damage: (Number(m[1]) + Number(m[2])) / 2});
  if ((m = body.match(/^([\d.]+)% of Spell Damage Leeched as Energy Shield for each Curse on Enemy$/)))
    return condScale(ctx.enemy.curseCount, {energyShieldLeech: pct(m[1])});
  if ((m = body.match(/^Enemies take ([\d.]+)% increased Damage for each type of Ailment you have inflicted on them$/)))
    return condScale(ctx.enemy.ailmentTypes, {enemyDamageTakenPct: pct(m[1])});
  if ((m = body.match(/^Adds ([\d.]+) to ([\d.]+) Lightning Damage for each Shocked Enemy you've Killed Recently$/)))
    return condScale(ctx.recentCount('shockedKill'), {damage: (Number(m[1]) + Number(m[2])) / 2});
  if ((m = body.match(/^([\d.]+)% increased Area of Effect per Enemy killed recently$/i)))
    return condScale(ctx.recentCount('kill'), {areaOfEffectPct: pct(m[1])},
      'state', Math.floor(cap / Number(m[1])));
  if ((m = body.match(/^([\d.]+)% increased Burning Damage for each time you have Shocked a Non-Shocked Enemy Recently$/)))
    return condScale(ctx.recentCount('shockNonShocked'), {ignitePct: pct(m[1])},
      'state', Math.floor(cap / Number(m[1])));
  // Gear counts
  if ((m = body.match(/^([+-]?[\d.]+)% to all Resistances for each Corrupted Item Equipped$/)))
    return condScale(ctx.gear.corruptedCount, {resistance: pct(m[1])});
  if ((m = body.match(/^\+([\d.]+) metres? to Melee Strike Range per White Socket$/)))
    return condScale(ctx.gear.whiteSockets, {areaOfEffectPct: Number(m[1]) / 10});
  if ((m = body.match(/^Regenerate ([\d.]+) Energy Shield per second if all Equipped items are Corrupted$/)))
    return condGate(ctx.gear.allCorrupted, {energyShieldRegenPerSecond: Number(m[1])});
  // Attribute / level / omniscience (final panel)
  if ((m = body.match(/^(.+?) per ([\d.]+) (Strength|Dexterity|Intelligence)$/))) { const r = scaled(ctx.final ? Math.floor(ctx.final[m[3].toLowerCase()] / Number(m[2])) : 0,
      m[1], 'final'); if (r) return r; }
  if ((m = body.match(/^Nearby Allies have ([\d.]+)% Chance to Block Attack Damage per 100 Strength you have$/)))
    return condScale(ctx.final && ctx.allies.count > 0
      ? Math.floor(ctx.final.strength / 100) : 0, {minionBlock: pct(m[1])}, 'final');
  if ((m = body.match(/^Nearby Allies have \+([\d.]+)% to Critical Strike Multiplier per 100 Dexterity you have$/)))
    return condScale(ctx.final && ctx.allies.count > 0
      ? Math.floor(ctx.final.dexterity / 100) : 0, {minionCritMulti: pct(m[1])}, 'final');
  if ((m = body.match(/^Nearby Allies have ([\d.]+)% increased Cast Speed per 100 Intelligence you have$/)))
    return condScale(ctx.final && ctx.allies.count > 0
      ? Math.floor(ctx.final.intelligence / 100) : 0, {minionCastSpeed: pct(m[1])}, 'final');
  if ((m = body.match(/^Siege Ballista has \+1 to maximum number of Summoned Totems per 200 Dexterity$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.dexterity / 200) : 0,
      {totemLimit: 1}, 'final');
  if ((m = body.match(/^Shrapnel Ballista has \+1 to maximum number of Summoned Totems per 200 Strength$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.strength / 200) : 0,
      {totemLimit: 1}, 'final');
  if ((m = body.match(/^Strength's Damage Bonus instead grants ([\d.]+)% increased Melee Physical Damage per 10 Strength$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.strength / 10) : 0,
      {meleePct: pct(m[1])}, 'final');
  if ((m = body.match(/^\+([\d.]+)% to all Elemental Resistances per 15 Omniscience$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.omniscience / 15) : 0,
      {resistance: pct(m[1])}, 'final');
  if ((m = body.match(/^Penetrate ([\d.]+)% Elemental Resistances per 15 Omniscience$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.omniscience / 15) : 0,
      {elementalPenetration: pct(m[1])}, 'final');
  if ((m = body.match(/^\+([\d.]+)% to Chaos Resistance per 1% Lightning Resistance$/)))
    return condScale(ctx.final
      ? Math.max(0, Math.floor(ctx.final.uncappedResistance.lightning * 100)) : 0,
      {chaosResistance: pct(m[1])}, 'final');
  if ((m = body.match(/^Critical Strike Chance is increased by Overcapped Lightning Resistance$/)))
    return condScale(ctx.final ? Math.max(0,
      Math.floor(ctx.final.uncappedResistance.lightning * 100) - 75) : 0,
      {critChancePct: .01}, 'final');
  if ((m = body.match(/^Armour is increased by Overcapped Fire Resistance$/)))
    return condScale(ctx.final ? Math.max(0,
      Math.floor(ctx.final.uncappedResistance.fire * 100) - 75) : 0,
      {armorPct: .01}, 'final');
  if ((m = body.match(/^Evasion Rating is increased by Overcapped Cold Resistance$/)))
    return condScale(ctx.final ? Math.max(0,
      Math.floor(ctx.final.uncappedResistance.cold * 100) - 75) : 0,
      {evasionRatingPct: .01}, 'final');
  // Reservation scaling (final panel)
  if ((m = body.match(/^([\d.]+)% increased Armour per 50 Reserved Mana$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.reservedMana / 50) : 0,
      {armorPct: pct(m[1])}, 'final');
  if ((m = body.match(/^\+([\d.]+) to maximum Energy Shield per 100 Reserved Life$/)))
    return condScale(ctx.final ? Math.floor(ctx.final.reservedLife / 100) : 0,
      {energyShield: Number(m[1])}, 'final');
  if ((m = body.match(/^(.+?) for each ([\d.]+)% of Life Reserved$/))) {
    const r = scaled(ctx.final
      ? Math.floor(ctx.final.lifeReservedPct * 100 / Number(m[2])) : 0, m[1], 'final');
    if (r) return r;
  }
  if ((m = body.match(/^([\d.]+)% increased Effect of Shrine Buffs on you for each 5% of Life Reserved$/)))
    return null; // Shrine buffs are a separate system.
  // Herald / warcry counts
  if ((m = body.match(/^([\d.]+)% chance to avoid being Stunned for each Herald Buff affecting you$/)))
    return condScale(ctx.final?.heraldCount || 0, {stunAvoidance: pct(m[1])}, 'final');
  if ((m = body.match(/^Skills deal ([\d.]+)% more Damage for each Warcry Exerting them$/)))
    return condScale(ctx.player.exertingWarcries, {moreDamagePct: pct(m[1])});
  // On-hit / on-kill gains (event channels, not panel estimates)
  if ((m = body.match(/^Gain ([\d.]+) (Life|Mana|Energy Shield) per Enemy (Hit|Killed)(?: with Attacks| with Spells)?$/))) {
    const key = {LifeHit:'lifeOnHit', ManaHit:'bonusManaHit',
      LifeKilled:'lifeOnKill', ManaKilled:'manaOnKill',
      'Energy ShieldKilled':'esOnKill'}[m[2] + m[3]];
    return key ? condGate(true, {[key]: Number(m[1])}) : null;
  }
  if ((m = body.match(/^Gain ([\d.]+) Life per Ignited Enemy Killed$/)))
    return condGate(true, {lifeOnIgnitedKill: Number(m[1])});
  if ((m = body.match(/^Lose ([\d.]+) Life per Enemy (Hit|Killed)(?: with Attacks| with Spells)?$/)))
    return condGate(true, {[m[2] === 'Hit' ? 'lifeOnHit' : 'lifeOnKill']: -Number(m[1])});
  if ((m = body.match(/^Gain ([\d.]+) Life per Enemy Hit if you have used a Vaal Skill Recently$/)))
    return condGate(ctx.recent('vaalSkill'), {lifeOnHit: Number(m[1])});
  if ((m = body.match(/^Gain ([\d.]+) Life per Cursed Enemy Hit with Attacks$/)))
    return condGate(ctx.enemy.cursed, {lifeOnHit: Number(m[1])});
  if ((m = body.match(/^Gain ([\d.]+) Mana per Cursed Enemy Hit with Attacks$/)))
    return condGate(ctx.enemy.cursed, {bonusManaHit: Number(m[1])});
  if ((m = body.match(/^Regenerate ([\d.]+) Life over 1 second for each Spell you Cast$/)))
    return condGate(ctx.skillTags?.includes('法术'), {regen: Number(m[1])});
  if ((m = body.match(/^Lose ([\d.]+) Life per second$/)))
    return condGate(true, {regen: -Number(m[1])});
  if ((m = body.match(/^Lose ([\d.]+)% of Mana per Second$/i)))
    return condGate(true, {manaLossPctPerSecond: pct(m[1])});
  if ((m = body.match(/^([\d.]+)% increased Spell Critical Strike Chance per Raised Spectre$/)))
    return condScale(ctx.skillTags?.includes('法术') ? ctx.allies.spectres : 0,
      {critChancePct: pct(m[1])});
  if ((m = body.match(/^Lose ([\d.]+) Rage per second$/)))
    return condGate(true, {rageLossPerSecond: Number(m[1])});
  if ((m = body.match(/^Regenerate ([\d.]+) Rage per second for every 200 Life Recovery per second from Regeneration$/)))
    return condScale(ctx.final
      ? Math.floor((ctx.final.lifeRegenPerSecond || 0) / 200) : 0,
      {rageRegenPerSecond: Number(m[1])}, 'final');
  if ((m = body.match(/^Lose ([\d.]+)% of Life per second if you have been Hit Recently$/)))
    return condGate(ctx.recent('hitTaken'), {lifeLossPctPerSecond: pct(m[1])});
  return null;
}

export function conditionalUniqueLineStats(text, ctx = {}) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (ABYSS_IMPLEMENTED_LINES.some(re => re.test(clean))) return null;
  if (ELDER_SHAPER_IMPLEMENTED_LINES.some(re => re.test(clean))) return null;
  if (B6_IMPLEMENTED_LINES.some(re => re.test(clean))) return null;
  if (B7_IMPLEMENTED_LINES.some(re => re.test(clean))) return null;
  if (CUT.test(clean)) return null;
  // 用户定版不做（2026-12-27）：移动时流血消退慢——无移动状态，做了也
  // 没用，保持未生效标注，不许条件通道以真零冒充已接线。
  if (/^Bleeding on you expires [\d.]+% slower while Moving$/.test(clean)) return null;
  // B13a tag-scoped lines: true zero unless the main skill carries the
  // named tag, instead of the old generic-channel estimates. Weapon
  // range folds into melee area at the same per-metre rate the
  // white-socket strike-range rule already uses.
  const tags = ctx.skillTags ?? [];
  let m;
  if ((m = clean.match(/^Chaos Skills have ([\d.]+)% increased Skill Effect Duration$/)))
    return tags.includes('混沌') ? {skillDurationPct: pct(m[1])} : {};
  if ((m = clean.match(/^([\d.]+)% increased Damage with Vaal Skills$/)))
    return tags.includes('瓦尔') ? {damagePct: pct(m[1])} : {};
  // Non-spatial movement-scoped stats (2026-12-31 boundary): abstracted
  // movement-tagged skills (Blink/Mirror Arrow, Bodyswap) take them,
  // every other skill is a true zero. Spatial movement stays cut.
  if ((m = clean.match(/^([\d.]+)% increased Damage with Movement Skills$/)))
    return tags.includes('位移') ? {damagePct: pct(m[1])} : {};
  if ((m = clean.match(/^([\d.]+)% increased Attack Speed with Movement Skills$/)))
    return tags.includes('位移') && ctx.isAttack
      ? {attackSpeed: pct(m[1])} : {};
  if (/^Deal Triple Damage with Elemental Skills$/.test(clean))
    return tags.some(tag => ['火焰', '冰霜', '闪电'].includes(tag))
      ? {moreDamagePct: 2} : {};
  if ((m = clean.match(/^\+([\d.]+) metres to Weapon Range$/)))
    return tags.includes('近战')
      ? {areaOfEffectPct: Number(m[1]) / 10} : {};
  // Type-scoped increased lines (batch:传奇限定): true channels gated
  // on the main skill / weapon / charges, never folded global.
  // "with Attack Skills" typed/elemental increased (Cameria's,
  // Ewar's/Oro's/Doomfletch/Roth's/Slivertongue-family bows, Poised
  // Prism, Wilma's, Sibyl's, Auxium per Power Charge). Prismweave's
  // flask variant settles in unique-systems and is excluded here.
  if ((m = clean.match(/^([\d.]+)% increased (Cold Damage|Elemental Damage|Damage) with Attack Skills( per Power Charge)?$/))) {
    const key = {'Cold Damage':'coldPct',
      'Elemental Damage':'elementalAttackPct',
      'Damage':'attackPct'}[m[2]];
    const stats = {[key]: pct(m[1])};
    return ctx.isAttack
      ? (m[3] ? condScale(ctx.charges.power, stats).stats ?? {}
        : stats)
      : {};
  }
  // "with Poison/Bleeding" (Festering/Icefang/Venopuncture plain
  // lines are generator-mapped; these are the per-charge and
  // attribute-gated variants): ailment increased pools.
  if ((m = clean.match(/^([\d.]+)% increased Damage with (Poison|Bleeding)( per (Power|Frenzy) Charge| if you have at least ([\d.]+) Dexterity)?$/))) {
    const stats = {[m[2] === 'Poison' ? 'poisonPct' : 'bleedPct']: pct(m[1])};
    if (m[4]) return condScale(ctx.charges[m[4].toLowerCase()], stats).stats ?? {};
    if (m[5]) return ctx.phase === 'final'
      ? (ctx.final.dexterity >= Number(m[5]) ? stats : {})
      : {deferred: true};
    return stats;
  }
  // Ashrend: physical damage with ranged weapons (bow/wand attack
  // physical channel, gated on the equipped weapon type).
  if ((m = clean.match(/^([\d.]+)% increased Physical Damage with Ranged Weapons$/)))
    return ['bow', 'wand'].includes(ctx.gear.weaponType) && ctx.isAttack
      ? {physicalAttackPct: pct(m[1])} : {};
  // Dendrobate intelligence gate / Mask of the Spirit Drinker ES
  // gates (final panel reads).
  if ((m = clean.match(/^([\d.]+)% increased Poison Duration if you have at least ([\d.]+) Intelligence$/)))
    return ctx.phase === 'final'
      ? (ctx.final.intelligence >= Number(m[2])
        ? {poisonDurationPct: pct(m[1])} : {})
      : {deferred: true};
  if ((m = clean.match(/^Regenerate ([\d.]+) Life per second if you have at least ([\d.]+) Maximum Energy Shield$/)))
    return ctx.phase === 'final'
      ? ((ctx.final.barrierMax || 0) >= Number(m[2])
        ? {regen: Number(m[1])} : {})
      : {deferred: true};
  // Slivertongue: crit chance with forking arrows. Fork sources live
  // in support/gear stats, so the engine folds this key when the
  // main projectile skill can fork (same pattern as chained gain).
  if ((m = clean.match(/^([\d.]+)% increased Critical Strike Chance with arrows that Fork$/)))
    return {forkCritChancePct: pct(m[1])};
  let found = null;
  for (const [re, fn] of COND_SPECIFIC) {
    const m = clean.match(re);
    if (m) { found = fn(m, ctx); break; }
  }
  // Trap/mine/banner lines settle through the text channel's contract
  // keys (SPECIAL_RULES); the generic conditional cores would fold
  // them into all-damage / all-area substitutes.
  if (!found && /\bTraps?\b|\bMines?\b|\bBanner\b|\bValour\b/i.test(clean))
    return null;
  if (!found) found = condGeneric(clean, ctx);
  if (!found) found = condScaling(clean, ctx);
  if (!found) return null;
  if ((found.phase === 'final') !== (ctx.phase === 'final'))
    return found.phase === 'final' ? {deferred: true} : null;
  return found.stats ?? {};
}
