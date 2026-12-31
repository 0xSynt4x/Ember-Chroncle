import {baseDefinition} from '../items/item-bases.mjs';
import {altChargeCount, grantChargesToMax, grantSkillCharge, loseAllCharges, loseOneCharge} from './charges.mjs';
import {equippedUniques as equipped, findUniqueLines as findLines, hasUniqueLine as has, rolledUniqueValue as rolled, sumRolledUnique as sumRolled} from './unique-lines.mjs';
import {mergeStatValue} from '../core/util.mjs';

// B6: charge-adjacent unique state systems and event procs that the
// text-only channel in unique-effects.mjs cannot settle: Rampage, Crab
// Barriers, Spider's Web, Aspects (Cat/Avian/Crab/Spider), Her Embrace /
// Her Blessing, Divine Charges / Divinity, Eaten Souls / Soul Eater,
// timed event buffs (Adrenaline, Chaotic Might, Maddening / Shaper's
// Presence, shrine buffs), player Poisons, Enemy Power scaling and the
// alternative-charge effects (Brutal / Affliction / Absorption / Brine,
// whose stacks live in charges.mjs). Detection is by unique line text on
// equipped items, like elder-shaper.mjs; the text channel returns
// {cut:true} for every line handled here (B6_IMPLEMENTED_LINES), so there
// is no unconditional substitute and no double count.
//
// Original values (PoE Wiki, checked 2026-12-27):
// - Rampage: kill streak, resets after 5s without a kill, cap 1000;
//   2% increased Damage and 1% increased Movement Speed per 20 stacks.
//   Tier nova effects have no single-target channel and are not faked.
// - Crab Barriers: +1 every 0.5s while Aspect of the Crab is active,
//   2% additional Physical Damage Reduction each, lose all when taking
//   physical damage from a hit; base cap 10 (+5 from Craiceann's
//   Carapace; the 10-12 roll is the skill level, level 20 grants 10).
// - Spider's Web: applied every 1s (0.5s with Fenumus' Toxins), 5%
//   increased Damage taken and Hinder (30% reduced Movement Speed) per
//   stack, 6s duration, cap 3 (+1 with Fenumus' Spinnerets).
// - Aspect of the Cat: Cat's Stealth 4s (110% increased Critical Strike
//   Chance, 15% chance to Avoid All Damage from Hits) alternating with
//   Cat's Agility 6s (13% increased Attack and Cast Speed); level-20
//   mid-rolls. Aspect of the Avian: Avian's Might 4s (11% chance to deal
//   Double Damage) alternating with Avian's Flight 4s (12% increased
//   Movement Speed). Aspects reserve 25% mana unless a line removes it.
// - Her Embrace: 123% of Sword Physical Damage as Extra Fire Damage,
//   20% increased Attack/Cast/Movement Speed, Cannot be Stunned, immune
//   to Freeze/Chill/Ignite; degen is on the item line itself.
// - Divinity: 75% more Elemental Damage, 25% less Elemental Damage
//   taken, Immune to Curses, 10s; Divine Charges gain at most 1/second
//   and not while Divinity is active.
// - Eaten Souls: 5% increased Attack and Cast Speed per soul, cap 45,
//   lose 1 every 0.5s after 4s without gaining (players).
// - Adrenaline: 100% increased Damage, 25% increased Attack/Cast/
//   Movement Speed, 10% additional Physical Damage Reduction; cannot be
//   gained or refreshed while active. Chaotic Might: Gain 30% of
//   Physical Damage as Extra Chaos Damage. Maddening Presence: nearby
//   enemies deal 10% reduced Damage and have 10% reduced Action Speed.
//   Shaper's Presence: effects on you expire 20% slower (applied to the
//   timed buffs owned by this module).
// - Brutal Charge: 3% chance to deal Triple Damage, 10% increased Stun
//   Threshold per charge. Affliction: 8% more Damage with Ailments and
//   8% more Effect of Non-Damaging Ailments per charge. Absorption: 12%
//   of Elemental Damage taken Recouped as Energy Shield per charge.
//   Brine: Gain 4% of Physical Damage as Extra Cold and as Extra
//   Lightning Damage per charge, cap = maximum Endurance Charges.
// - Enemy Power: Normal 1, Magic 2, Rare 10, Unique 20.

export const RAMPAGE = Object.freeze({window: 5, cap: 1000});
export const CRAB = Object.freeze({interval: .5, baseCap: 10, reductionPer: .02});
export const SPIDER = Object.freeze({interval: 1, duration: 6, baseCap: 3, damageTakenPer: .05});
export const SOULS = Object.freeze({cap: 45, speedPer: .05});

const LINES = {
  rampage: /^Rampage$/,
  rampageMeleeHits: /^Melee Hits count as Rampage Kills$/,
  rampageAreaPer25: /^([\d.]+)% increased Area of Effect per 25 Rampage Kills$/,
  rampageFrenzyEvery50: /^Gain a Frenzy Charge on every 50th Rampage Kill$/,
  rampageRarityPer15: /^([\d.]+)% increased Rarity of Items found per 15 Rampage Kills$/,
  rampageRecoverLife: /^Recover \(?([\d.-]+)\)?% of Life on Rampage$/,
  rampageVaalSoul: /^Kills grant an additional Vaal Soul if you have Rampaged Recently$/,
  rampageSmokeCloud: /^Creates a Smoke Cloud on Rampage$/,
  rampageUnholyMight: /^Gain Unholy Might for ([\d.]+) seconds on Rampage$/,
  rampageRemoveAilments: /^Removes Elemental Ailments on Rampage$/,
  rampagePhysImmune: /^Gain Immunity to Physical Damage for 1\.5 seconds on Rampage$/,
  rampageAtMaxEndurance: /^Gain Rampage while at Maximum Endurance Charges$/,
  rampageLoseEndurance: /^Lose all Endurance Charges when Rampage ends$/,
  aspectCat: /^Grants Level 20 Aspect of the Cat Skill$/,
  aspectAvian: /^Grants Level 20 Aspect of the Avian Skill$/,
  aspectCrab: /^Grants Level 20 Aspect of the Crab Skill$/,
  aspectSpider: /^Grants Level 20 Aspect of the Spider Skill$/,
  aspectCatNoReservation: /^Aspect of the Cat has no Reservation$/,
  catStealthDuration: /^\+([\d.]+) seconds to Cat's Stealth Duration$/,
  catAgilityDuration: /^\+([\d.]+) seconds to Cat's Agility Duration$/,
  avianFlightDuration: /^\+?\((-?[\d.]+)-(-?[\d.]+)\) seconds to Avian's Flight Duration$/,
  catStealthCharges: /^Gain up to your maximum number of Frenzy and Power Charges when you gain Cat's Stealth$/,
  catAgilityCharges: /^Gain up to your maximum number of Frenzy and Endurance Charges when you gain Cat's Agility$/,
  catStealthPhasing: /^You have Phasing while you have Cat's Stealth$/,
  catAgilityOnslaught: /^You have Onslaught while you have Cat's Agility$/,
  catCritFlat: /^\+([\d.]+)% to Critical Strike Chance while affected by Aspect of the Cat$/,
  catStealthBlind: /^Critical Strikes have \(([\d.-]+)\)% chance to Blind Enemies while you have Cat's Stealth$/,
  avianBuffEffect: /^([\d.]+)% increased Aspect of the Avian Buff Effect$/,
  avianAllies: /^Aspect of the Avian also grants Avian's Might and Avian's Flight to nearby Allies$/,
  avianFlightRegen: /^Regenerate ([\d.]+) (Life|Mana) per Second while you have Avian's Flight$/,
  crabMaxBonus: /^\+([\d.]+) to Maximum number of Crab Barriers$/,
  crabDamagePer: /^([\d.]+)% increased Damage per Crab Barrier$/,
  crabGainToMaxChance: /^([\d.]+)% chance that if you would gain a Crab Barrier, you instead gain up to$/,
  crabBlockAt5: /^\+([\d.]+)% Chance to Block Attack Damage while you have at least 5 Crab Barriers$/,
  crabBlockAt10: /^\+([\d.]+)% Chance to Block Attack Damage while you have at least 10 Crab Barriers$/,
  crabCannotLoseRecently: /^Cannot lose Crab Barriers if you have lost Crab Barriers Recently$/,
  crabStunImmune10: /^Cannot be Stunned if you have at least 10 Crab Barriers$/,
  crabLoseOnly: /^You only lose \(([\d.-]+)\) Crab Barriers when you take Physical Damage from a Hit$/,
  spiderIntervalHalf: /^Aspect of the Spider inflicts Spider's Webs and Hinder every 0\.5 Seconds instead$/,
  spiderExtraStack: /^Aspect of the Spider can inflict Spider's Web on Enemies an additional time$/,
  spiderDurationPct: /^\(([\d.-]+)\)% increased Aspect of the Spider Debuff Duration$/,
  spiderAreaPct: /^\(([\d.-]+)\)% increased Aspect of the Spider Area of Effect$/,
  spiderEnemyDamageLess: /^Enemies affected by your Spider's Webs deal ([\d.]+)% reduced Damage$/,
  spiderEnemyResistDown: /^Enemies affected by your Spider's Webs have -([\d.]+)% to All Resistances$/,
  spiderDamageAt3: /^\(([\d.-]+)\)% increased Damage with Hits and Ailments against Enemies affected by 3 Spider's Webs$/,
  spiderFlatChaosPerWeb: /^Adds \(([\d.-]+)\) to \(([\d.-]+)\) Chaos Damage for each Spider's Web on the Enemy$/,
  spiderEsOnHit: /^Gain \(([\d.-]+)\) Energy Shield for each Enemy you Hit which is affected by a Spider's Web$/,
  spiderPowerOnHit: /^([\d.]+)% chance to gain a Power Charge on hitting an Enemy affected by a Spider's Web$/,
  herEmbrace: /^Gain Her Embrace for 3 seconds when you Ignite an Enemy$/,
  herEmbraceDegen: /^While in Her Embrace, take 0\.5% of your total Maximum Life and Energy Shield as Fire Damage per second per Level$/,
  herBlessing: /^Gain Her Blessing for 3 seconds when you Ignite an Enemy$/,
  herBlessingBlind: /^([\d.]+)% chance to Blind nearby Enemies when gaining Her Blessing$/,
  herBlessingAvoid: /^100% chance to Avoid being Ignited, Chilled or Frozen with Her Blessing$/,
  herBlessingSpeed: /^([\d.]+)% increased Attack and Movement Speed with Her Blessing$/,
  herBlessingExtraFire: /^Gain \(([\d.-]+)\)% of Sword Physical Damage as Extra Fire Damage$/,
  divineMax: /^\+([\d.]+) to maximum Divine Charges$/,
  divineOnHit: /^Gain a Divine Charge on Hit$/,
  divinityOnMax: /^You gain Divinity for ([\d.]+) seconds on reaching maximum Divine Charges$/,
  divineLoseOnDivinity: /^Lose all Divine Charges when you gain Divinity$/,
  enemyPowerCritMulti: /^Hits with this Weapon have \+([\d.]+)% to Critical Strike Multiplier per Enemy Power$/,
  enemyPowerInstantLeech: /^([\d.]+)% of Leech from Hits with this Weapon is Instant per Enemy Power$/,
  // Event procs
  eatSoulsRareKill: /^Eat \(([\d.-]+)\) Souls when you Kill a Rare or Unique Enemy with this Weapon$/,
  eatSoulHitRare: /^Eat a Soul when you Hit a Rare or Unique Enemy, no more than once every 0\.5 seconds$/,
  soulEaterOnVaal: /^Gain Soul Eater for ([\d.]+) seconds when you use a Vaal Skill$/,
  soulEaterFlask: /^Gain Soul Eater during any Flask Effect$/,
  loseSoulsFlask: /^Lose all Eaten Souls when you use a Flask$/,
  maxSoulsBonus: /^\+?\((-?[\d.]+)-(-?[\d.]+)\) to maximum number of Eaten Souls$/,
  shrineOnRareKill: /^Gain a random Shrine Buff for ([\d.]+) seconds when you Kill a Rare or Unique Enemy$/,
  shrineEvery10: /^Gain a random Blood Shrine buff every 10 seconds$/,
  shrineEffectPct: /^\(([\d.-]+)\)% increased Effect of Shrine Buffs on you$/,
  shrineDurationPct: /^\(([\d.-]+)\)% increased Duration of Shrine Effects on you$/,
  adrenalineOnKill: /^Gain Adrenaline for \(?([\d.-]+)\)? seconds on Kill$/,
  chaoticMightOnKill: /^([\d.]+)% chance to gain Chaotic Might for ([\d.]+) seconds on Kill$/,
  maddeningOnRareKill: /^Gain Maddening Presence for ([\d.]+) seconds when you Kill a Rare or Unique Enemy$/,
  shaperPresenceOnRareKill: /^Gain Shaper's Presence for ([\d.]+) seconds when you kill a Rare or Unique Enemy$/,
  esOnShockedKill: /^\+?\(([\d.-]+)\) Energy Shield gained on Killing a Shocked Enemy$/,
  manaOnFrozenKill: /^\+?\(([\d.-]+)\) Mana gained on Killing a Frozen Enemy$/,
  loseManaSkill: /^Lose ([\d.]+) Mana when you use a Skill$/,
  loseManaRangeSkill: /^Lose \(([\d.-]+)\) Mana when you use a Skill$/,
  loseManaPctAttack: /^Lose ([\d.]+)% of Mana when you use an Attack Skill$/,
  sacrificeLifeSpellPct: /^Sacrifice ([\d.]+)% of your Life when you Use or Trigger a Spell Skill$/,
  sacrificeLifeForEs: /^Sacrifice \(([\d.-]+)\)% of Life to gain that much Energy Shield when you Cast a Spell$/,
  manastorm: /^When you Cast a Spell, Sacrifice all Mana to gain Added Maximum Lightning Damage equal to ([\d.]+)% of Sacrificed Mana for ([\d.]+) seconds$/,
  takeFireSkillUse: /^Take \(([\d.-]+)\) Fire Damage when you Use a Skill$/,
  groundOnBlock: /^100% chance to create (Consecrated|Desecrated) Ground when you Block$/,
  tarOnBlock: /^Spreads Tar when you Block$/,
  scorchOnBlock: /^Scorch Enemies in Close Range when you Block$/,
  lifeOnSuppress: /^Recover \(([\d.-]+)\) Life when you Suppress Spell Damage$/,
  debilitateOnSuppress: /^Debilitate Enemies for ([\d.]+) Seconds when you Suppress their Spell Damage$/,
  blindOnHit: /^([\d.]+)% Global chance to Blind Enemies on hit$/,
  exposureOnHit: /^([\d.]+)% chance to inflict (Cold|Fire) Exposure on Hit$/,
  witheredOnHit: /^\(([\d.-]+)\)% chance to inflict Withered for 2 seconds on Hit$/,
  corrosionOnHit: /^\(([\d.-]+)\)% chance to inflict Corrosion on Hit with Attacks$/,
  witherVsPoisoned: /^Wither on Hit with this weapon against Enemies with at least ([\d.]+) Poisons on them$/,
  ashMinionOnHit: /^Summoned Skeletons Cover Enemies in Ash on Hit$/,
  ashZombieOnHit: /^Raised Zombies Cover Enemies in Ash on Hit$/,
  chillWhenStun: /^All Attack Damage Chills when you Stun$/,
  rageToMaxChance: /^\(([\d.-]+)\)% chance that if you would gain Rage on Hit, you instead gain up to your maximum Rage$/,
  manaBurnRemoveKill: /^([\d.]+)% chance to remove 1 Mana Burn on Kill$/,
  binoSpread: /^On Killing a Poisoned Enemy, Enemies within 3 metres are Poisoned, and you and$/,
  igniteSpreadKill: /^When you Kill an Ignited Enemy, inflict an equivalent Ignite on each nearby Enemy$/,
  shockSpreadKill: /^When you Kill a Shocked Enemy, inflict an equivalent Shock on each nearby Enemy$/,
  burnScorchedKill: /^\(([\d.-]+)\)% chance when you Kill a Scorched Enemy to Burn Each surrounding$/,
  hallowingFlameConsecrated: /^Inflict Hallowing Flame on Hit while on Consecrated Ground$/,
  golemTaunt: /^Socketed Golem Skills have ([\d.]+)% chance to Taunt on Hit$/,
  bestialBleed: /^Projectiles from Attacks have 100% chance to inflict Bleeding on Hit while you have a Bestial Minion$/,
  // Player poisons
  poisonChanceSelf: /^\+([\d.]+)% chance to be Poisoned$/,
  poisonMaxRes: /^\+([\d.]+)% to all maximum Resistances while Poisoned$/,
  poisonExpireSlower: /^Poisons on you expire ([\d.]+)% slower$/,
  poisonedChilled: /^You are Chilled when you are Poisoned$/,
  poisonDamagePer: /^([\d.]+)% increased Damage for each Poison on you up to a maximum of ([\d.]+)%$/,
  poisonSpeedPer: /^([\d.]+)% increased Movement Speed for each Poison on you up to a maximum of ([\d.]+)%$/,
  // Phasing / fortification / elemental overload special states
  phasingAttackSpeedLess: /^([\d.]+)% reduced Attack Speed while Phasing$/,
  phasingMoveSpeed: /^([\d.]+)% increased Movement Speed while Phasing$/,
  phasingAvoidElemental: /^\+?\(([\d.-]+)\)% chance to Avoid Damage of each Element from Hits while Phasing$/,
  phasingAvoidPhysical: /^\+?\(([\d.-]+)\)% chance to Avoid Physical Damage from Hits while Phasing$/,
  phasingDamageTaken: /^([\d.]+)% increased Damage taken while Phasing$/,
  phasingEvasion: /^([\d.]+)% increased Evasion Rating while Phasing$/,
  unholyMightPermanent: /^Unholy Might$/,
  unholyMightNoEs: /^You have Unholy Might while you have no Energy Shield$/,
  augyreOverload: /^Every 16 seconds you gain Elemental Overload for 8 seconds$/,
  augyreResolute: /^You have Resolute Technique while you do not have Elemental Overload$/,
  augyrePhysResolute: /^([\d.]+)% increased Physical Damage while you have Resolute Technique$/,
  fortifyMaxBonus: /^\+?\(([\d.-]+)\) to maximum Fortification$/,
  fortifyDurationPct: /^\(([\d.-]+)\)% increased Fortification Duration$/,
  fortifyMaxSpeed: /^\(([\d.-]+)\)% increased Attack and Cast Speed while at maximum Fortification$/,
  // Charge gain events handled here (conditions the charge module lacks)
  powerOnHitChance: /^([\d.]+)% chance to gain a Power Charge on Hit$/,
  frenzyOnCritClose: /^\(([\d.-]+)\)% chance to gain a Frenzy Charge on Critical Strike at Close Range$/,
  frenzyOnFrozenKill: /^([\d.]+)% chance to gain a Frenzy Charge on Killing a Frozen Enemy$/,
  frenzyOnCritPerEnemy: /^\(([\d.-]+)\)% chance to gain a Frenzy Charge for each Enemy you hit with a Critical Strike$/,
  powerOnFrozenHit: /^([\d.]+)% chance to gain a Power Charge when you Hit a Frozen Enemy$/,
  powerOnKnockback: /^([\d.]+)% chance to gain a Power Charge if you Knock an Enemy Back with Melee Damage$/,
  powerOnNonCrit: /^Gain a Power Charge on Non-Critical Strike$/,
  powerOnCurseCast: /^\(([\d.-]+)\)% chance to gain a Power Charge when you Cast a Curse Spell$/,
  frenzyOnStun: /^([\d.]+)% chance to gain a Frenzy Charge when you Stun an Enemy$/,
  enduranceOnNoArmourHit: /^\(([\d.-]+)\)% chance to gain an Endurance Charge on Hitting an Enemy with no Armour$/,
  frenzyOnNoEvasionHit: /^\(([\d.-]+)\)% chance to gain a Frenzy Charge on Hitting an Enemy with no Evasion Rating$/,
  powerOnVollCrit: /^Gain a Power Charge for each Enemy you hit with a Critical Strike$/,
  frenzyOnPoisonKill5: /^\(([\d.-]+)\)% chance to gain a Frenzy Charge on Killing an Enemy affected by at least 5 Poisons$/,
  powerOnPoisonKillFew: /^\(([\d.-]+)\)% chance to gain a Power Charge on Killing an Enemy affected by fewer than 5 Poisons$/,
  frenzyOnHitBlinded: /^\(([\d.-]+)\)% chance to gain a Frenzy Charge on Hit while Blinded$/,
  powerOnHitPoisoned: /^Gain a Power Charge on Hit while Poisoned$/,
  frenzyOnHitBleeding: /^Gain a Frenzy Charge on Hit while Bleeding$/,
  chargeOnVaalAll: /^Gain an Endurance Charge, Frenzy Charge, and Power Charge when you use a Vaal Skill$/,
  powerToMaxVaal: /^Gain up to maximum Power Charges when you use a Vaal Skill$/,
  enduranceToMaxCritTaken: /^Gain up to maximum Endurance Charges when you take a Critical Strike$/,
  allyPowerOnKill: /^([\d.]+)% chance to grant a Power Charge to nearby Allies on Kill$/,
  allyFrenzyOnHit: /^([\d.]+)% chance to grant a Frenzy Charge to nearby Allies on Hit$/,
  allyEnduranceOnHit: /^([\d.]+)% chance to grant an Endurance Charge to nearby Allies on Hit$/,
  // B13b remaining sweep.
  chinSolClose: /^([\d.]+)% more Damage with Arrow Hits at Close Range$/,
  chinSolKnockback: /^Bow Knockback at Close Range$/,
  avianMightDuration: /^\+?\((-?[\d.]+)-(-?[\d.]+)\) seconds to Avian's Might Duration$/,
  avianMightAdded: /^Adds \(([\d.-]+)\) to \(([\d.-]+)\) (Cold|Lightning) Damage while you have Avian's Might$/,
  catStealthMove: /^([\d.]+)% increased Movement Speed while you have Cat's Stealth$/,
  vulconus: /^Every 8 seconds, gain Avatar of Fire for 4 seconds$/,
  vulconusArmor: /^\+2000 Armour while you do not have Avatar of Fire$/,
  bloodsoaked: /^Every 10 seconds:$/,
  bloodsoakedHit: /^Gain 2% of Life per Enemy Hit with Attacks for 5 seconds$/,
  bloodsoakedKill: /^Gain 5% of Life per Enemy Killed for 5 seconds$/,
  ferventZeal: /^Gain Sacrificial Zeal when you use a Skill, dealing you 150% of the Skill's Mana Cost as Physical Damage per Second$/,
  ferventIgnore: /^Hits have \(([\d.-]+)% chance to ignore Enemy Physical Damage Reduction while you have Sacrificial Zeal$/,
  maloneySmoke: /^([\d.]+)% chance to create a Smoke Cloud when Hit$/,
  asenathExplode: /^Enemies Killed near corpses affected by your Curses explode, dealing$/,
  asenathPct: /^([\d.]+)% of their Life as Physical Damage$/,
  apepEsPoison: /^Regenerate ([\d.]+) Energy Shield per Second per Poison on you, up to ([\d.]+) per second$/,
  servantDecay: /^Gain \(([\d.-]+)% of Non-Chaos Damage as Extra Chaos Damage per Summoned Void Spawn$/,
  stormseeker: /^\(([\d.-]+)% increased Effect of Shocks you inflict while Leeching Energy Shield$/,
  stormseekerMana: /^\(([\d.-]+)% increased Effect of Chills you inflict while Leeching Mana$/,
  sandstormVisage: /^Base Spell Critical Strike Chance of Spells is equal to that of Main Hand Weapon$/,
  tidesUtility: /^Utility Flasks gain \(([\d.-]+)\) Charges every 3 seconds$/,
  whileLeechingDamage: /^\(([\d.-]+)% increased Damage while Leeching$/,
  goblinedgeCullLife: /^Gain \(([\d.-]+) Life on Culling Strike$/,
  goblinedgeCullMana: /^Gain \(([\d.-]+) Mana on Culling Strike$/,
  stormseekerUnaffectedChill: /^Unaffected by Chill while Leeching Mana$/,
  stormseekerUnaffectedShock: /^Unaffected by Shock while Leeching Energy Shield$/,
  scalesUnaffected: /^Unaffected by Ignite or Shock if Maximum Life and Maximum Mana are within ([\d.]+)$/,
  allyFrenzyOnKill: /^([\d.]+)% chance to grant a Frenzy Charge to nearby Allies on Kill$/,
  minionSameCharges: /^Minions have the same maximum number of Endurance, Frenzy and Power Charges as you$/,
  minionCritPerMaxPower: /^Minions have ([\d.]+)% increased Critical Strike Chance per Maximum Power Charge you have$/,
  esRechargeOnBlock: /^\(([\d.-]+)\)% chance for Energy Shield Recharge to start when you Block$/,
  esRechargeOnSkill: /^([\d.]+)% chance for Energy Shield Recharge to start when you use a Skill$/,
  esRechargeOnKill: /^\(([\d.-]+)\)% chance for Energy Shield Recharge to start when you Kill an Enemy$/,
  esRechargeRateLess: /^\(([\d.-]+)\)% less Energy Shield Recharge Rate$/,
  esRechargeSlowerFlask: /^([\d.]+)% slower start of Energy Shield Recharge during any Flask Effect$/,
  phasingEsRechargeRecent: /^You have Phasing if Energy Shield Recharge has started Recently$/,
  flaskChargesBleeding: /^Enemies you inflict Bleeding on grant \(([\d.-]+)\)% increased Flask Charges$/,
  flaskChargeLessKill: /^([\d.]+)% less Flask Charges gained from Kills$/,
  flaskChargePerSecondUniqueHit: /^Flasks gain ([\d.]+) Charge per second if you've Hit a Unique Enemy Recently$/,
  utilityFlaskCharges: /^Utility Flasks gain \(([\d.-]+)\) Charges every 3 seconds$/,
  goblinedgeAttackSpeed: /^\(([\d.-]+)\)% increased Attack Speed if you haven't gained a Frenzy Charge Recently$/,
  goblinedgeCrit: /^\(([\d.-]+)\)% increased Critical Strike Chance if you haven't gained a Power Charge Recently$/,
  goblinedgeDurationCull: /^\+([\d.]+) seconds to Duration of Frenzy and Power Charges on Culling Strike$/,
  willclashPowerPerSecond: /^Gain a Power Charge every Second if you haven't lost Power Charges Recently$/,
  ephemeralCritRecent: /^\+?\(([\d.-]+)\)% to Critical Strike Multiplier if you've gained a Power Charge Recently$/,
  kingsguardLifeOnLose: /^Gain ([\d.]+) Life when you lose an Endurance Charge$/,
  chainAtMaxFrenzy: /^Skills Chain an additional time while at maximum Frenzy Charges$/,
  poisonAtMaxFrenzy: /^Attacks have ([\d.]+)% chance to Poison while at maximum Frenzy Charges$/,
};


export function newUniqueStates() {
  return {
    rampageKills: 0, rampageTimer: 0, rampageEndedAt: -99,
    crab: 0, crabAcc: 0, crabLostAt: -99,
    webs: [], webAcc: 0, webEnemyKey: null,
    aspectPhase: 0, aspectTimer: 0, aspectKind: null,
    herEmbraceUntil: 0, herBlessingUntil: 0,
    divine: 0, divineLastGainAt: -99, divinityUntil: 0,
    souls: 0, soulLastGainAt: -99, soulEaterUntil: 0, soulDecayAcc: 0, soulHitAt: -99,
    adrenalineUntil: 0, chaoticMightUntil: 0, maddeningUntil: 0, shaperPresenceUntil: 0,
    shrineTimer: 0, augyreTimer: 0, overloadUntil: 0,
    poisons: [], allyCharges: {frenzy: [], power: [], endurance: []},
    manastormAmount: 0, manastormUntil: 0, bloodsoakedTimer: 0, bloodsoakedUntil: 0, zealUntil: 0, tidesAcc: 0, pendingCorpseExplode: 0,
    pendingIgniteRate: 0, pendingShock: 0, pendingPoisonRate: 0, pendingBurnRate: 0,
    binoRegenUntil: 0, physImmuneUntil: 0, esRechargeStartedAt: -99,
    lastLostEndurance: 0, secondAcc: 0,
  };
}
export function uniqueStates(s) {
  s.uniqueStates ??= newUniqueStates();
  return s.uniqueStates;
}
export function validateUniqueStates(raw) {
  if (raw.uniqueStates === undefined) return;
  const u = raw.uniqueStates;
  const numeric = ['rampageKills', 'rampageTimer', 'crab', 'crabAcc', 'webAcc',
    'aspectPhase', 'aspectTimer', 'herEmbraceUntil', 'herBlessingUntil', 'divine',
    'divinityUntil', 'souls', 'soulEaterUntil', 'adrenalineUntil',
    'chaoticMightUntil', 'maddeningUntil', 'shaperPresenceUntil'];
  if (!u || typeof u !== 'object' || numeric.some(key => !Number.isFinite(u[key])) ||
      !Array.isArray(u.webs) || !Array.isArray(u.poisons) ||
      u.rampageKills < 0 || u.rampageKills > RAMPAGE.cap || u.crab < 0 || u.crab > 30 ||
      u.souls < 0 || u.souls > 60 || u.divine < 0 || u.divine > 30)
    throw Error('传奇专属状态记录无效。');
  Object.assign(raw.uniqueStates, {...newUniqueStates(), ...u});
}

export function enemyPower(e) {
  if (!e || e.hp <= 0) return 0;
  if (e.isBoss) return 20;
  return e.rarity === 'rare' ? 10 : e.rarity === 'magic' ? 2 : 1;
}
function aspectKind(s) {
  if (has(s, LINES.aspectCat)) return 'cat';
  if (has(s, LINES.aspectAvian)) return 'avian';
  if (has(s, LINES.aspectCrab)) return 'crab';
  if (has(s, LINES.aspectSpider)) return 'spider';
  return null;
}
function crabCap(s) {
  return CRAB.baseCap + sumRolled(s, LINES.crabMaxBonus);
}
function webCap(s) {
  return SPIDER.baseCap + (has(s, LINES.spiderExtraStack) ? 1 : 0);
}
function soulCap(s) {
  const bonus = findLines(s, LINES.maxSoulsBonus)
    .reduce((sum, entry) => sum + rolled(entry, 1, 0), 0);
  return Math.max(0, SOULS.cap + bonus);
}
const shaperSlow = (s, u) => u.shaperPresenceUntil > s.elapsed ? .8 : 1;

// ---------------------------------------------------------------------------
// Stat fold: called from calculateStats right after elderShaperStats, so
// damage/speed/defence aggregation below consumes these values.
// ---------------------------------------------------------------------------
export function uniqueStatesStats(s, skill, result) {
  const u = uniqueStates(s);
  // Register equipped unique charge-grant lines by colour so the
  // charge system enables/keeps that colour (charges.mjs registry).
  // Ally/minion grants do not grant the player a charge.
  for (const {def} of equipped(s))
    for (const line of def.lines) {
      if (!/\\bgain\\b/i.test(line.text)
          || /allies|minions|lose/i.test(line.text)) continue;
      for (const type of ['frenzy', 'power', 'endurance'])
        if (new RegExp(`\\bgain\\b[^.]*\\b${type}(?: and (?:frenzy|power|endurance))? charges?\\b`, 'i')
            .test(line.text))
          result['chargeGrantSource' + type[0].toUpperCase()
            + type.slice(1)] = 1;
    }
  const now = s.elapsed;
  const tags = skill?.tags ?? [];
  const isAttack = tags.includes('攻击');
  // Ground-on-block sources are standing flags: ground bodies are
  // permanent while the source is equipped (2026-12-31 decision), so
  // applyGroundStats settles them without waiting for a block.
  const groundOnBlock = findLines(s, LINES.groundOnBlock)[0];
  if (groundOnBlock?.match[1] === 'Consecrated') result.consecratedOnBlock = 1;
  if (groundOnBlock?.match[1] === 'Desecrated') result.desecratedOnBlock = 1;
  if (has(s, LINES.tarOnBlock)) result.tarOnBlock = 1;

  // Alternative charges (stacks in charges.mjs).
  const brutal = altChargeCount(s.charges, 'brutal');
  if (brutal) {
    result.tripleDamageChance = (result.tripleDamageChance || 0) + .03 * brutal;
    result.stunThresholdPct += .1 * brutal;
  }
  const affliction = altChargeCount(s.charges, 'affliction');
  if (affliction) {
    result.ailmentMoreFactor = (result.ailmentMoreFactor || 1) * Math.pow(1.08, affliction);
    result.nonDamagingAilmentEffect += Math.pow(1.08, affliction) - 1;
  }
  const absorption = altChargeCount(s.charges, 'absorption');
  if (absorption) result.esRecoup += .12 * absorption;
  const brine = altChargeCount(s.charges, 'brine');
  if (brine) {
    result.extraPhysCold += .04 * brine;
    result.extraPhysLightning += .04 * brine;
  }

  // Rampage.
  if (u.rampageKills > 0 && has(s, LINES.rampage)) {
    const steps = Math.floor(u.rampageKills / 20);
    result.damagePct += .02 * steps;
    result.movementSpeed += .01 * steps;
    result.areaOfEffectPct += sumRolled(s, LINES.rampageAreaPer25) / 100 *
      Math.floor(u.rampageKills / 25);
    result.itemRarity += sumRolled(s, LINES.rampageRarityPer15) / 100 *
      Math.floor(u.rampageKills / 15);
  }
  if (u.physImmuneUntil > now) result.physImmune = 1;
  // Gluttonous Tide: stored arrows fire on the next bow attack.
  if (s.charges?.gluttonArrows > 0 && s.equipment?.weapon?.weaponType === 'bow')
    result.additionalProjectiles = (result.additionalProjectiles || 0) +
      s.charges.gluttonArrows;
  // Tar spread on block: Hinder, 50% reduced enemy movement speed.
  if ((s.groundBuffs?.tarUntil || 0) > now)
    result.enemySlowPct = (result.enemySlowPct || 0) + .5;

  // Aspects. Only one Aspect can be active; the granted skill is assumed
  // active while its item is equipped (25% reservation unless removed).
  const kind = aspectKind(s);
  if (kind) {
    result.aspectKind = kind;
    if (!(kind === 'cat' && has(s, LINES.aspectCatNoReservation)))
      result.aspectReservationPct = .25;
    if (kind === 'cat') {
      result.critChance += sumRolled(s, LINES.catCritFlat) / 100;
      if (u.aspectPhase === 0) {
        result.critChancePct += 1.1;
        result.avoidAllHitChance = (result.avoidAllHitChance || 0) + .15;
        if (has(s, LINES.catStealthPhasing)) result.phasing = 1;
        result.catStealthBlindChance = sumRolled(s, LINES.catStealthBlind) / 100;
      } else {
        result.attackSpeed += .13; result.castSpeed += .13;
        if (has(s, LINES.catAgilityOnslaught)) result.aspectOnslaught = 1;
      }
    } else if (kind === 'avian') {
      const effect = 1 + sumRolled(s, LINES.avianBuffEffect) / 100;
      const alliesToo = has(s, LINES.avianAllies);
      if (u.aspectPhase === 0) {
        result.doubleDamageChance += .11 * effect;
        if (alliesToo) result.minionDoubleDamageChance =
          (result.minionDoubleDamageChance || 0) + .11 * effect;
      } else {
        result.movementSpeed += .12 * effect;
        if (alliesToo) result.minionMovementSpeed =
          (result.minionMovementSpeed || 0) + .12 * effect;
        for (const entry of findLines(s, LINES.avianFlightRegen)) {
          if (entry.match[2] === 'Life') result.regen += Number(entry.match[1]);
          else result.bonusManaRegen += Number(entry.match[1]);
        }
      }
    } else if (kind === 'crab') {
      result.physicalReduction += CRAB.reductionPer * u.crab;
      result.damagePct += sumRolled(s, LINES.crabDamagePer) / 100 * u.crab;
      if (u.crab >= 5) result.block += sumRolled(s, LINES.crabBlockAt5) / 100;
      if (u.crab >= 10) {
        result.block += sumRolled(s, LINES.crabBlockAt10) / 100;
        if (has(s, LINES.crabStunImmune10)) result.cannotBeStunned = 1;
      }
    } else if (kind === 'spider') {
      const webs = u.webs.length;
      result.spiderWebs = webs;
      if (webs > 0) {
        result.enemyDamageTakenPct = (result.enemyDamageTakenPct || 0) +
          SPIDER.damageTakenPer * webs;
        result.enemySlowPct = Math.max(result.enemySlowPct || 0, .3);
        result.enemyDamageLessPct = Math.max(result.enemyDamageLessPct || 0,
          sumRolled(s, LINES.spiderEnemyDamageLess) / 100);
        result.enemyResistDown = (result.enemyResistDown || 0) +
          sumRolled(s, LINES.spiderEnemyResistDown) / 100;
        if (webs >= 3)
          result.damagePct += sumRolled(s, LINES.spiderDamageAt3) / 100;
        for (const entry of findLines(s, LINES.spiderFlatChaosPerWeb)) {
          result.chaosMin += rolled(entry, 1, 0) * webs;
          result.chaosMax += rolled(entry, 2, 1) * webs;
        }
      }
    }
  }

  // Her Embrace / Her Blessing.
  if (u.herEmbraceUntil > now) {
    result.extraPhysFire += 1.23;
    result.attackSpeed += .2; result.castSpeed += .2; result.movementSpeed += .2;
    result.cannotBeStunned = 1;
    result.igniteAvoidance = 1; result.chillAvoidance = 1; result.freezeAvoidance = 1;
    result.herEmbraceActive = 1;
  }
  if (u.herBlessingUntil > now) {
    result.extraPhysFire += sumRolled(s, LINES.herBlessingExtraFire) / 100;
    const speed = sumRolled(s, LINES.herBlessingSpeed) / 100;
    result.attackSpeed += speed; result.movementSpeed += speed;
    if (has(s, LINES.herBlessingAvoid)) {
      result.igniteAvoidance = 1; result.chillAvoidance = 1; result.freezeAvoidance = 1;
    }
  }

  // Divinity.
  if (u.divinityUntil > now) {
    result.elementalMoreFactor = (result.elementalMoreFactor || 1) * 1.75;
    result.elementalHitTakenLessPct = 1 - (1 - (result.elementalHitTakenLessPct || 0)) * .75;
    result.curseImmune = 1;
  }

  // Eaten Souls / Soul Eater.
  if (u.souls > 0) {
    result.attackSpeed += SOULS.speedPer * u.souls;
    result.castSpeed += SOULS.speedPer * u.souls;
  }

  // Timed event buffs.
  if (u.adrenalineUntil > now) {
    result.damagePct += 1;
    result.attackSpeed += .25; result.castSpeed += .25; result.movementSpeed += .25;
    result.physicalReduction += .1;
  }
  if (u.chaoticMightUntil > now) result.extraPhysChaos += .3;
  if (u.maddeningUntil > now) {
    result.enemyDamageLessPct = Math.max(result.enemyDamageLessPct || 0, .1);
    result.enemySlowPct = Math.max(result.enemySlowPct || 0, .1);
  }
  if (result.aspectOnslaught) {
    result.attackSpeed += .2; result.castSpeed += .2; result.movementSpeed += .2;
  }
  // Shrine buff granted by unique lines (pool shared with ascendancy).
  result.uniqueShrine = (has(s, LINES.shrineOnRareKill) || has(s, LINES.shrineEvery10) ||
    has(s, LINES.shrineEffectPct) || has(s, LINES.shrineDurationPct)) ? 1 : 0;
  if (s.ascSys?.shrine && s.ascSys.shrineUntil > now && result.uniqueShrine) {
    const scale = 1 + sumRolled(s, LINES.shrineEffectPct) / 100;
    for (const [key, value] of Object.entries(s.ascSys.shrine.stats))
      result[key] = (result[key] || 0) + value * scale;
  }

  // Augyre Elemental Overload cycle / Resolute Technique.
  if (has(s, LINES.augyreOverload)) {
    if (u.overloadUntil > now) result.augyreOverload = 1;
    else if (has(s, LINES.augyreResolute)) {
      result.resoluteTechnique = 1;
      result.physicalPct += sumRolled(s, LINES.augyrePhysResolute) / 100;
    }
  }

  // Enemy Power scaling (Nametaker).
  const power = enemyPower(s.enemy);
  if (power > 0) {
    result.critMulti += sumRolled(s, LINES.enemyPowerCritMulti) / 100 * power;
    result.instantLeechPct = Math.min(1, (result.instantLeechPct || 0) +
      sumRolled(s, LINES.enemyPowerInstantLeech) / 100 * power);
  }

  // Player poisons.
  const poisonCount = u.poisons.length;
  if (poisonCount > 0) {
    result.maxFireResistance += sumRolled(s, LINES.poisonMaxRes) / 100;
    result.maxColdResistance += sumRolled(s, LINES.poisonMaxRes) / 100;
    result.maxLightningResistance += sumRolled(s, LINES.poisonMaxRes) / 100;
    result.maxChaosResistance += sumRolled(s, LINES.poisonMaxRes) / 100;
    for (const entry of findLines(s, LINES.poisonDamagePer))
      result.damagePct += Math.min(Number(entry.match[2]),
        Number(entry.match[1]) * poisonCount) / 100;
    for (const entry of findLines(s, LINES.poisonSpeedPer))
      result.movementSpeed += Math.min(Number(entry.match[2]),
        Number(entry.match[1]) * poisonCount) / 100;
    if (has(s, LINES.poisonedChilled)) result.selfChilled = 1;
  }

  // Phasing-conditional lines (phasing state from any source).
  const phasing = result.phasing || s.phasingUntil > now;
  if (phasing) {
    result.attackSpeed -= sumRolled(s, LINES.phasingAttackSpeedLess) / 100;
    result.movementSpeed += sumRolled(s, LINES.phasingMoveSpeed) / 100;
    result.avoidElementalHitChance = (result.avoidElementalHitChance || 0) +
      sumRolled(s, LINES.phasingAvoidElemental) / 100;
    result.avoidPhysicalHitChance = (result.avoidPhysicalHitChance || 0) +
      sumRolled(s, LINES.phasingAvoidPhysical) / 100;
    result.damageTakenPct = (result.damageTakenPct || 0) +
      sumRolled(s, LINES.phasingDamageTaken) / 100;
    result.evasionRatingPct += sumRolled(s, LINES.phasingEvasion) / 100;
  }
  if (now - u.esRechargeStartedAt < 4 && has(s, LINES.phasingEsRechargeRecent))
    result.phasing = 1;

  // Unholy Might permanent / while no ES (engine buff channel).
  if (has(s, LINES.unholyMightPermanent) ||
      (has(s, LINES.unholyMightNoEs) && (s.barrier || 0) <= 0))
    result.unholyMightPermanent = 1;

  // Fortification lines.
  result.fortifyMaxBonus = (result.fortifyMaxBonus || 0) + sumRolled(s, LINES.fortifyMaxBonus);
  result.fortifyDurationPct = (result.fortifyDurationPct || 0) +
    sumRolled(s, LINES.fortifyDurationPct) / 100;
  if (s.fortifyTimer > 0 && s.fortifyStacks >= 20 + Math.floor(result.fortifyMaxBonus || 0)) {
    const speed = sumRolled(s, LINES.fortifyMaxSpeed) / 100;
    result.attackSpeed += speed; result.castSpeed += speed;
  }

  // Charge-state conditionals the conditional channel cannot see.
  const charges = s.charges;
  if (charges?.enabled) {
    if (charges.sinceGain.frenzy >= 4)
      result.attackSpeed += sumRolled(s, LINES.goblinedgeAttackSpeed) / 100;
    if (charges.sinceGain.power >= 4)
      result.critChancePct += sumRolled(s, LINES.goblinedgeCrit) / 100;
    if (charges.sinceGain.power < 4)
      result.critMulti += sumRolled(s, LINES.ephemeralCritRecent) / 100;
    const atMax = type => charges.cap[type] > 0 &&
      charges.stacks[type].length >= charges.cap[type];
    if (atMax('frenzy')) {
      if (has(s, LINES.chainAtMaxFrenzy)) result.extraChain = (result.extraChain || 0) + 1;
      result.poisonChance = (result.poisonChance || 0) +
        sumRolled(s, LINES.poisonAtMaxFrenzy) / 100;
    }
  }

  // Ally / minion charges (Victario's Charity, Devourer of Minds).
  const ally = {frenzy: 0, power: 0, endurance: 0};
  for (const type of Object.keys(ally))
    ally[type] = u.allyCharges[type].filter(until => until > now).length;
  if (has(s, LINES.minionSameCharges) && charges?.enabled)
    for (const type of Object.keys(ally))
      ally[type] = Math.max(ally[type], charges.stacks[type].length);
  if (ally.frenzy || ally.power || ally.endurance) {
    result.minionAttackSpeed = (result.minionAttackSpeed || 0) + .04 * ally.frenzy;
    result.minionCastSpeed = (result.minionCastSpeed || 0) + .04 * ally.frenzy;
    result.minionCritChancePct = (result.minionCritChancePct || 0) + .5 * ally.power;
    result.minionPhysicalReduction = (result.minionPhysicalReduction || 0) +
      .04 * ally.endurance;
    result.allyChargeCounts = ally;
  }
  if (charges?.enabled)
    result.minionCritChancePct = (result.minionCritChancePct || 0) +
      sumRolled(s, LINES.minionCritPerMaxPower) / 100 * charges.cap.power;

  // Event-proc stat channels (rolled on the event by the engine).
  result.blindChance += sumRolled(s, LINES.blindOnHit) / 100;
  for (const entry of findLines(s, LINES.exposureOnHit))
    result[entry.match[2].toLowerCase() + 'ExposureChance'] =
      (result[entry.match[2].toLowerCase() + 'ExposureChance'] || 0) +
      Number(entry.match[1]) / 100;
  result.witherChance = (result.witherChance || 0) +
    sumRolled(s, LINES.witheredOnHit) / 100;
  const enemyPoisons = s.enemy?.ailments?.filter(a => a.kind === 'poison' && a.remaining > 0).length || 0;
  for (const entry of findLines(s, LINES.witherVsPoisoned))
    if (enemyPoisons >= Number(entry.match[1])) result.witherChance = 1;
  if (has(s, LINES.ashMinionOnHit) || has(s, LINES.ashZombieOnHit))
    result.minionAshOnHit = 1;
  if (has(s, LINES.chillWhenStun)) result.chillWhenStun = 1;
  result.rageToMaxChance = sumRolled(s, LINES.rageToMaxChance) / 100;
  result.esRechargeRateLessPct = sumRolled(s, LINES.esRechargeRateLess) / 100;
  if (result.anyFlaskEffectActive)
    result.esRechargeSlowerStartPct = sumRolled(s, LINES.esRechargeSlowerFlask) / 100;
  result.flaskChargeGainPct += s.enemy?.ailments?.some(a => a.kind === 'bleed' && a.remaining > 0)
    ? sumRolled(s, LINES.flaskChargesBleeding) / 100 : 0;
  result.flaskChargeKillLessPct = sumRolled(s, LINES.flaskChargeLessKill) / 100;
  // Utility-flask charges per 3s already flow through the mapped
  // flaskChargesPerSecond channel; Medved's Challenge adds its
  // per-second charge while a Unique enemy was hit recently.
  if (has(s, LINES.flaskChargePerSecondUniqueHit) &&
      s.recent?.uniqueHit !== undefined && now - s.recent.uniqueHit < 4)
    result.flaskChargesPerSecond = (result.flaskChargesPerSecond || 0) + 1;
  if (has(s, LINES.bestialBleed) && (s.allies?.units || []).some(unit => unit.hp > 0 &&
      /beast|bestial|cat|bird|spider|crab/i.test(unit.kind || unit.family || '')))
    result.bleedChance = 1;
  if (has(s, LINES.golemTaunt))
    result.golemTauntChance = sumRolled(s, LINES.golemTaunt) / 100;
  if (u.manastormUntil > now && u.manastormAmount > 0)
    result.lightningMax = (result.lightningMax || 0) + u.manastormAmount;
  if (u.binoRegenUntil > now) result.regen += 400;
  // B13b state folds.
  const closeRange=(s.enemy?.distance ?? 30) <= 20;
  if (closeRange && isAttack && tags.includes('投射物') &&
      s.equipment?.weapon?.weaponType === 'bow') {
    const chin=sumRolled(s, LINES.chinSolClose)/100;
    if (chin) mergeStatValue(result,'moreDamagePct',chin);
  }
  if (kind==='avian' && u.aspectPhase===0)
    for (const entry of findLines(s, LINES.avianMightAdded)) {
      const type=entry.match[3].toLowerCase();
      result[type+'Min']=(result[type+'Min']||0)+rolled(entry,1,0);
      result[type+'Max']=(result[type+'Max']||0)+rolled(entry,2,1);
    }
  if (kind==='cat' && u.aspectPhase===0)
    result.movementSpeed += sumRolled(s, LINES.catStealthMove)/100;
  if (has(s, LINES.vulconus)) {
    const avatar=(now % 8) < 4;
    if (avatar) result.avatarOfFire=1;
    else if (has(s, LINES.vulconusArmor)) result.armor=(result.armor||0)+2000;
  }
  if (u.zealUntil > now)
    result.ignorePhysicalReductionChance=(result.ignorePhysicalReductionChance||0)+
      sumRolled(s, LINES.ferventIgnore)/100;
  if (s.leech?.life?.length)
    result.damagePct += sumRolled(s, LINES.whileLeechingDamage)/100;
  if (s.leech?.energyShield?.length)
    result.shockEffectPct=(result.shockEffectPct||0)+
      sumRolled(s, LINES.stormseeker)/100;
  if (s.leech?.mana?.length)
    result.chillEffectPct=(result.chillEffectPct||0)+
      sumRolled(s, LINES.stormseekerMana)/100;
  if (has(s, LINES.sandstormVisage) && tags.includes('法术')) {
    // Item instances carry no properties; the base definition does.
    // Engine applies this after the gem's own base crit override.
    const weaponCrit=baseDefinition(s.equipment?.weapon)?.properties?.critical_strike_chance;
    if (weaponCrit) result.sandstormWeaponCrit=weaponCrit/10000;
  }
  // Apep's Slumber ES regen per poison on you.
  for (const entry of findLines(s, LINES.apepEsPoison))
    result.energyShieldRegenPerSecond=(result.energyShieldRegenPerSecond||0)+
      Math.min(Number(entry.match[2]), Number(entry.match[1])*u.poisons.length);
  // Servant of Decay: extra chaos per Void Spawn alive.
  {
    const per=sumRolled(s, LINES.servantDecay)/100;
    if (per) {
      const spawns=(s.allies?.units||[]).filter(unit=>unit.hp>0 &&
        /void.?spawn/i.test(unit.actor||unit.family||unit.kind||'')).length;
      if (spawns) result.extraNonChaosChaos=(result.extraNonChaosChaos||0)+per*spawns;
    }
  }
  if (s.leech?.mana?.length && has(s, LINES.stormseekerUnaffectedChill))
    result.chillAvoidance = 1;
  if (s.leech?.energyShield?.length &&
      has(s, LINES.stormseekerUnaffectedShock))
    result.shockAvoidance = 1;
  {
    const scales = findLines(s, LINES.scalesUnaffected)[0];
    if (scales && Math.abs((result.fullLife || result.maxHp || 0) -
        (result.maxMana || 0)) <= Number(scales.match[1])) {
      result.igniteAvoidance = 1; result.shockAvoidance = 1;
    }
  }
  // User decision 2026-12-27: "while on Consecrated Ground" item
  // bonuses are always on (compromise; ground creation/regen unchanged).
  result.damagePct = (result.damagePct || 0) + sumRolled(s,
    /^([\d.]+)% increased Damage while on Consecrated Ground$/) / 100;
  result.uniqueStatesSignature = uniqueStatesSignature(s);
  return result;
}

export function uniqueStatesSignature(s) {
  const u = s.uniqueStates || newUniqueStates();
  const now = s.elapsed;
  return JSON.stringify([
    Math.floor(u.rampageKills / 5), u.crab, u.webs.length, u.aspectPhase,
    aspectKind(s), u.herEmbraceUntil > now, u.herBlessingUntil > now,
    u.divinityUntil > now, u.souls, u.adrenalineUntil > now,
    u.chaoticMightUntil > now, u.maddeningUntil > now, u.overloadUntil > now,
    u.poisons.length, u.manastormUntil > now ? Math.round(u.manastormAmount) : 0,
    u.binoRegenUntil > now, u.physImmuneUntil > now, s.charges?.gluttonArrows || 0,
    s.ascSys?.shrineUntil > now ? s.ascSys.shrine?.id : null,
    enemyPower(s.enemy),
    s.charges?.enabled ? [altChargeCount(s.charges, 'brutal'),
      altChargeCount(s.charges, 'affliction'), altChargeCount(s.charges, 'absorption'),
      altChargeCount(s.charges, 'brine'),
      s.charges.sinceGain.frenzy >= 4, s.charges.sinceGain.power >= 4] : null,
    Object.values(u.allyCharges).map(list => list.filter(until => until > now).length),
    s.phasingUntil > now, (s.barrier || 0) <= 0,
    s.enemy?.ailments?.some(a => a.kind === 'bleed' && a.remaining > 0) || false,
    Math.min(12, s.enemy?.ailments?.filter(a => a.kind === 'poison').length || 0),
    (s.enemy?.distance ?? 30) <= 20, u.bloodsoakedUntil > now, u.zealUntil > now,
    Math.floor(now/4)%2, s.leech?.life?.length>0, s.leech?.mana?.length>0,
    s.leech?.energyShield?.length>0,
  ]);
}

// ---------------------------------------------------------------------------
// Event handlers. Engine calls these at the real event points; ctx carries
// the enemy snapshot and helpers the module must not reimplement.
// ---------------------------------------------------------------------------
function gainSouls(s, amount) {
  const u = uniqueStates(s);
  u.souls = Math.min(soulCap(s), u.souls + amount);
  u.soulLastGainAt = s.elapsed;
}
function startRampage(s, ctx) {
  const u = uniqueStates(s);
  // "On Rampage" procs fire when the streak starts (first kill).
  const recover = sumRolled(s, LINES.rampageRecoverLife);
  if (recover) ctx.healPct(recover / 100);
  if (has(s, LINES.rampageSmokeCloud)) s.smokeCloudUntil = s.elapsed + 4;
  const unholy = findLines(s, LINES.rampageUnholyMight)[0];
  if (unholy) s.unholyMightUntil = Math.max(s.unholyMightUntil || 0,
    s.elapsed + Number(unholy.match[1]));
  if (has(s, LINES.rampageRemoveAilments) && s.playerAilments) {
    s.playerAilments.ignite = 0; s.playerAilments.chill = 0;
    s.playerAilments.shock = 0; s.playerAilments.freeze = 0;
  }
  if (has(s, LINES.rampagePhysImmune)) u.physImmuneUntil = s.elapsed + 1.5;
}
export function uniqueStatesOnKill(s, stats, ctx) {
  const u = uniqueStates(s);
  const e = ctx.enemy;
  const rareOrUnique = e.isBoss || e.rarity === 'rare';
  if (has(s, LINES.rampage)) {
    if (u.rampageKills === 0) startRampage(s, ctx);
    u.rampageKills = Math.min(RAMPAGE.cap, u.rampageKills + 1);
    u.rampageTimer = RAMPAGE.window;
    if (has(s, LINES.rampageFrenzyEvery50) && u.rampageKills % 50 === 0)
      grantSkillCharge(s.charges, 'frenzy', ctx.rng);
  }
  if (has(s, LINES.rampageVaalSoul) &&
      (u.rampageKills > 0 || s.elapsed - u.rampageEndedAt < 4))
    ctx.grantVaalSoul(1);
  if (rareOrUnique) {
    const eat = findLines(s, LINES.eatSoulsRareKill)[0];
    if (eat) gainSouls(s, Math.round(rolled(eat)));
    const shrine = findLines(s, LINES.shrineOnRareKill)[0];
    if (shrine) ctx.grantShrine(Number(shrine.match[1]) *
      (1 + sumRolled(s, LINES.shrineDurationPct) / 100));
    const maddening = findLines(s, LINES.maddeningOnRareKill)[0];
    if (maddening) u.maddeningUntil = s.elapsed + Number(maddening.match[1]);
    const shaper = findLines(s, LINES.shaperPresenceOnRareKill)[0];
    if (shaper) u.shaperPresenceUntil = s.elapsed + Number(shaper.match[1]);
  }
  if (u.soulEaterUntil > s.elapsed ||
      (has(s, LINES.soulEaterFlask) && stats.anyFlaskEffectActive))
    gainSouls(s, 1);
  const adrenaline = findLines(s, LINES.adrenalineOnKill)[0];
  if (adrenaline && u.adrenalineUntil <= s.elapsed)
    u.adrenalineUntil = s.elapsed + rolled(adrenaline);
  const chaotic = findLines(s, LINES.chaoticMightOnKill)[0];
  if (chaotic && ctx.rng() < Number(chaotic.match[1]) / 100)
    u.chaoticMightUntil = s.elapsed + Number(chaotic.match[2]);
  if (ctx.shocked) {
    const es = findLines(s, LINES.esOnShockedKill)[0];
    if (es) s.barrier = Math.min(stats.barrierMax, (s.barrier || 0) + rolled(es));
    if (has(s, LINES.shockSpreadKill)) u.pendingShock = 1;
  }
  if (ctx.frozen) {
    const mana = findLines(s, LINES.manaOnFrozenKill)[0];
    if (mana) s.mana = Math.min(stats.manaCap, (s.mana || 0) + rolled(mana));
    if (has(s, LINES.frenzyOnFrozenKill) &&
        ctx.rng() < sumRolled(s, LINES.frenzyOnFrozenKill) / 100)
      grantSkillCharge(s.charges, 'frenzy', ctx.rng);
  }
  if (ctx.ignited && has(s, LINES.igniteSpreadKill))
    u.pendingIgniteRate = Math.max(u.pendingIgniteRate, ctx.igniteRate || 0);
  if (ctx.scorched) {
    const burn = findLines(s, LINES.burnScorchedKill)[0];
    if (burn && ctx.rng() < rolled(burn) / 100)
      u.pendingBurnRate = Math.max(u.pendingBurnRate, e.maxHp * .08);
  }
  if (ctx.poisoned && has(s, LINES.binoSpread)) {
    u.pendingPoisonRate = Math.max(u.pendingPoisonRate, ctx.poisonRate || 0);
    u.binoRegenUntil = s.elapsed + 2;
  }
  const esRecharge = findLines(s, LINES.esRechargeOnKill)[0];
  if (esRecharge && ctx.rng() < rolled(esRecharge) / 100) ctx.startEsRecharge();
  const manaBurn = findLines(s, LINES.manaBurnRemoveKill)[0];
  if (manaBurn && ctx.rng() < Number(manaBurn.match[1]) / 100)
    for (const slot of s.flasks || [])
      if (slot.manaBurn > 0) slot.manaBurn = Math.max(0, slot.manaBurn - 1);
  // Charge gain on kill conditions.
  const poisons = ctx.enemyPoisonCount || 0;
  const frenzyPoison = findLines(s, LINES.frenzyOnPoisonKill5)[0];
  if (frenzyPoison && poisons >= 5 && ctx.rng() < rolled(frenzyPoison) / 100)
    grantSkillCharge(s.charges, 'frenzy', ctx.rng);
  const powerPoison = findLines(s, LINES.powerOnPoisonKillFew)[0];
  if (powerPoison && poisons < 5 && ctx.rng() < rolled(powerPoison) / 100)
    grantSkillCharge(s.charges, 'power', ctx.rng);
  const allyPower = findLines(s, LINES.allyPowerOnKill)[0];
  if (allyPower && ctx.rng() < Number(allyPower.match[1]) / 100)
    u.allyCharges.power.push(s.elapsed + 4);
  const allyFrenzy = findLines(s, LINES.allyFrenzyOnKill)[0];
  if (allyFrenzy && ctx.rng() < Number(allyFrenzy.match[1]) / 100)
    u.allyCharges.frenzy.push(s.elapsed + 4);
  if (u.bloodsoakedUntil > s.elapsed && has(s, LINES.bloodsoakedKill))
    ctx.healPct(.05);
  if ((e.cullDamage||0)>0) {
    const life=sumRolled(s, LINES.goblinedgeCullLife);
    if (life) ctx.healFlat(life);
    const mana=sumRolled(s, LINES.goblinedgeCullMana);
    if (mana) s.mana=Math.min(stats.manaCap,(s.mana||0)+mana);
  }
  // Asenath's: cursed corpse explodes; single-target fold carries the
  // explosion to the next enemy via pendingCorpseExplode (tick settles).
  if (e.curses && Object.values(e.curses).some(c=>c.until>s.elapsed)) {
    const pct=has(s, LINES.asenathExplode)?sumRolled(s, LINES.asenathPct)/100:0;
    if (pct) u.pendingCorpseExplode=Math.max(u.pendingCorpseExplode,(e.maxHp||0)*pct);
  }
}

export function uniqueStatesOnHit(s, stats, ctx) {
  const u = uniqueStates(s);
  const e = ctx.enemy;
  if (e.isBoss || e.rarity === 'rare') {
    s.recent.uniqueHit = s.elapsed;
    if (has(s, LINES.eatSoulHitRare) && s.elapsed - u.soulHitAt >= .5) {
      u.soulHitAt = s.elapsed;
      gainSouls(s, 1);
    }
  }
  if (has(s, LINES.rampage) && has(s, LINES.rampageMeleeHits) && ctx.melee) {
    if (u.rampageKills === 0) startRampage(s, ctx);
    u.rampageKills = Math.min(RAMPAGE.cap, u.rampageKills + 1);
    u.rampageTimer = RAMPAGE.window;
  }
  // Divine Charges: at most one per second, none during Divinity.
  if (has(s, LINES.divineOnHit) && u.divinityUntil <= s.elapsed &&
      s.elapsed - u.divineLastGainAt >= 1) {
    u.divineLastGainAt = s.elapsed;
    u.divine += 1;
    const cap = sumRolled(s, LINES.divineMax) || 10;
    if (u.divine >= cap) {
      const duration = findLines(s, LINES.divinityOnMax)[0];
      u.divinityUntil = s.elapsed + (duration ? Number(duration.match[1]) : 10);
      if (has(s, LINES.divineLoseOnDivinity)) u.divine = 0;
    }
  }
  if (u.webs.length > 0) {
    const es = findLines(s, LINES.spiderEsOnHit)[0];
    if (es) s.barrier = Math.min(stats.barrierMax, (s.barrier || 0) + rolled(es));
    const power = findLines(s, LINES.spiderPowerOnHit)[0];
    if (power && ctx.rng() < Number(power.match[1]) / 100)
      grantSkillCharge(s.charges, 'power', ctx.rng);
  }
  // Charge gain on hit conditions.
  const roll = (pattern, type) => {
    const entry = findLines(s, pattern)[0];
    if (entry && ctx.rng() < rolled(entry) / 100)
      grantSkillCharge(s.charges, type, ctx.rng);
  };
  roll(LINES.powerOnHitChance, 'power');
  if (ctx.frozen) roll(LINES.powerOnFrozenHit, 'power');
  if (ctx.crit) {
    roll(LINES.frenzyOnCritPerEnemy, 'frenzy');
    // Close Range: a melee hit lands inside close range by definition;
    // ranged hits use the enemy distance (20 units = 2 metres).
    if (ctx.melee || (e.distance ?? 30) <= 20) roll(LINES.frenzyOnCritClose, 'frenzy');
    if (has(s, LINES.powerOnVollCrit)) grantSkillCharge(s.charges, 'power', ctx.rng);
    if (s.charges?.sources.losePowerOnCrit) loseAllCharges(s.charges, 'power');
    const blind = stats.catStealthBlindChance || 0;
    if (blind && ctx.rng() < blind) ctx.blindEnemy(4);
  } else if (has(s, LINES.powerOnNonCrit)) {
    grantSkillCharge(s.charges, 'power', ctx.rng);
  }
  // Stun procs settle in uniqueStatesOnStun (engine rolls stun later).
  // Ceaseless Feast armour/evasion conditions and Corrosion: enemies in
  // this model carry no armour/evasion rating, so there is no true
  // channel; the lines stay cut and are reported as remaining.
  if (ctx.playerBlinded) roll(LINES.frenzyOnHitBlinded, 'frenzy');
  if (ctx.playerBleeding && has(s, LINES.frenzyOnHitBleeding))
    grantSkillCharge(s.charges, 'frenzy', ctx.rng);
  if (u.poisons.length > 0 && has(s, LINES.powerOnHitPoisoned))
    grantSkillCharge(s.charges, 'power', ctx.rng);
  const allyFrenzy = findLines(s, LINES.allyFrenzyOnHit)[0];
  if (allyFrenzy && ctx.rng() < Number(allyFrenzy.match[1]) / 100)
    u.allyCharges.frenzy.push(s.elapsed + 4);
  const allyEndurance = findLines(s, LINES.allyEnduranceOnHit)[0];
  if (allyEndurance && ctx.rng() < Number(allyEndurance.match[1]) / 100)
    u.allyCharges.endurance.push(s.elapsed + 4);
  if (has(s, LINES.hallowingFlameConsecrated)) // consecrated bonus always on (2026-12-27)
    ctx.hallowingFlame();
  if (has(s, LINES.chinSolKnockback) && stats.skillTags?.includes('投射物') &&
      s.equipment?.weapon?.weaponType==='bow' && (e.distance ?? 30) <= 20)
    e.distance=Math.min(40,(e.distance ?? 30)+5);
  if (u.bloodsoakedUntil > s.elapsed && has(s, LINES.bloodsoakedHit) &&
      stats.skillTags?.includes('攻击')) ctx.healPct(.02);
}

export function uniqueStatesOnIgnite(s, ctx) {
  const u = uniqueStates(s);
  if (has(s, LINES.herEmbrace)) u.herEmbraceUntil = s.elapsed + 3;
  if (has(s, LINES.herBlessing)) {
    const fresh = u.herBlessingUntil <= s.elapsed;
    u.herBlessingUntil = s.elapsed + 3;
    const blind = findLines(s, LINES.herBlessingBlind)[0];
    if (fresh && blind && ctx.rng() < Number(blind.match[1]) / 100)
      ctx.blindEnemy(4);
  }
}

export function uniqueStatesOnBlock(s, stats, ctx) {
  if (s.charges?.sources.losePowerOnBlock) loseAllCharges(s.charges, 'power');
  const ground = findLines(s, LINES.groundOnBlock)[0];
  // Both grounds also settle permanently from the standing flags in
  // uniqueStatesStats; the timed creation keeps the creation trigger
  // (and linger/arcane-surge side effects) faithful.
  if (ground && ground.match[1] === 'Consecrated')
    ctx.createGround('consecrated', 4);
  if (ground && ground.match[1] === 'Desecrated')
    ctx.createGround('desecrated', 8);
  if (has(s, LINES.tarOnBlock)) ctx.createGround('tar', 4);
  if (has(s, LINES.scorchOnBlock)) ctx.scorchEnemy(.1, 4);
  const esRecharge = findLines(s, LINES.esRechargeOnBlock)[0];
  if (esRecharge && ctx.rng() < rolled(esRecharge) / 100) ctx.startEsRecharge();
}

export function uniqueStatesOnSuppress(s, stats, ctx) {
  const life = findLines(s, LINES.lifeOnSuppress)[0];
  if (life) ctx.healFlat(rolled(life));
  const debilitate = findLines(s, LINES.debilitateOnSuppress)[0];
  if (debilitate) ctx.debilitateEnemy(Number(debilitate.match[1]));
}

// Player took a hit. ctx: {physicalDamage, crit, raw, rng, healFlat}
export function uniqueStatesOnHitTaken(s, stats, ctx) {
  const u = uniqueStates(s);
  if (s.charges?.sources.loseEnduranceOnHitTaken)
    loseAllCharges(s.charges, 'endurance');
  if (ctx.crit && has(s, LINES.enduranceToMaxCritTaken))
    grantChargesToMax(s.charges, 'endurance', ctx.rng);
  // Crab Barriers are lost on physical hit damage.
  if (ctx.physicalDamage > 0 && u.crab > 0) {
    if (has(s, LINES.crabCannotLoseRecently) && s.elapsed - u.crabLostAt < 4) {
      // protected
    } else {
      const loseOnly = findLines(s, LINES.crabLoseOnly)[0];
      const lost = loseOnly ? Math.min(u.crab, Math.round(rolled(loseOnly))) : u.crab;
      u.crab -= lost;
      u.crabLostAt = s.elapsed;
    }
  }
  // Player poison infliction (Apep's): poison DPS is 30% of the hit per
  // second for 2 seconds, the original poison base.
  const poisonChance = sumRolled(s, LINES.poisonChanceSelf) / 100;
  if (poisonChance > 0 && !stats.poisonImmune && ctx.rng() < poisonChance
      && !(stats.poisonImmuneAtStacks && u.poisons.length >= stats.poisonImmuneAtStacks)) {
    const slower = sumRolled(s, LINES.poisonExpireSlower) / 100;
    u.poisons.push({rate: ctx.raw * .3,
      remaining: 2 * (1 + slower) * Math.max(0, 1 - (stats.poisonDurationTakenLessPct || 0))});
  }
  const smoke=findLines(s, LINES.maloneySmoke)[0];
  if (smoke && ctx.rng() < Number(smoke.match[1])/100)
    s.smokeCloudUntil=s.elapsed+4;
}

// Skill use. ctx: {isAttack, isSpell, isCurse, isVaal, rng}
export function uniqueStatesOnSkillUse(s, stats, ctx) {
  const u = uniqueStates(s);
  if (ctx.isAttack && s.equipment?.weapon?.weaponType === 'bow' &&
      s.charges?.gluttonArrows > 0) s.charges.gluttonArrows = 0;
  const loseFlat = sumRolled(s, LINES.loseManaSkill) + sumRolled(s, LINES.loseManaRangeSkill);
  if (loseFlat) s.mana = Math.max(0, (s.mana || 0) - loseFlat);
  if (ctx.isAttack) {
    const pct = sumRolled(s, LINES.loseManaPctAttack) / 100;
    if (pct) s.mana = Math.max(0, (s.mana || 0) * (1 - pct));
  }
  if (ctx.isSpell) {
    const sacrifice = sumRolled(s, LINES.sacrificeLifeSpellPct) / 100;
    if (sacrifice) s.playerHp = Math.max(1, s.playerHp - stats.fullLife * sacrifice);
    const forEs = findLines(s, LINES.sacrificeLifeForEs)[0];
    if (forEs) {
      const amount = stats.fullLife * rolled(forEs) / 100;
      s.playerHp = Math.max(1, s.playerHp - amount);
      s.barrier = Math.min(stats.barrierMax, (s.barrier || 0) + amount);
    }
    const storm = findLines(s, LINES.manastorm)[0];
    if (storm && (s.mana || 0) > 0) {
      const sacrificed = s.mana;
      s.mana = 0;
      const amount = sacrificed * Number(storm.match[1]) / 100;
      if (amount >= u.manastormAmount || u.manastormUntil <= s.elapsed) {
        u.manastormAmount = amount;
        u.manastormUntil = s.elapsed + Number(storm.match[2]);
      }
    }
  }
  if (ctx.isAttack) {
    // Echoes of Creation exert sacrifice settles once in
    // uniqueSystemsOnSkillUse from the exerting-cry list.
  }
  if (has(s, LINES.ferventZeal)) {
    u.zealUntil=s.elapsed+4;
    u.zealManaCost=stats.manaCost||0;
  }
  const takeFire = findLines(s, LINES.takeFireSkillUse)[0];
  if (takeFire) ctx.selfDamage(rolled(takeFire) * (1 - (stats.fireResistance || 0)));
  const esRecharge = findLines(s, LINES.esRechargeOnSkill)[0];
  if (esRecharge && ctx.rng() < Number(esRecharge.match[1]) / 100)
    ctx.startEsRecharge();
  if (ctx.isCurse) {
    const power = findLines(s, LINES.powerOnCurseCast)[0];
    if (power && ctx.rng() < rolled(power) / 100)
      grantSkillCharge(s.charges, 'power', ctx.rng);
  }
  if (ctx.isVaal) {
    if (has(s, LINES.chargeOnVaalAll))
      for (const type of ['endurance', 'frenzy', 'power'])
        grantSkillCharge(s.charges, type, ctx.rng);
    if (has(s, LINES.powerToMaxVaal)) grantChargesToMax(s.charges, 'power', ctx.rng);
    const soulEater = findLines(s, LINES.soulEaterOnVaal)[0];
    if (soulEater && u.soulEaterUntil <= s.elapsed)
      u.soulEaterUntil = s.elapsed + Number(soulEater.match[1]);
  }
}

export function uniqueStatesOnFlaskUse(s) {
  const u = uniqueStates(s);
  if (has(s, LINES.loseSoulsFlask)) u.souls = 0;
}

// Per-tick advance. Returns self-damage per second already scaled by dt
// for the engine to apply through its wound channel.
export function tickUniqueStates(s, stats, dt, ctx) {
  const u = uniqueStates(s);
  const now = s.elapsed;
  let selfDamage = 0;
  // Rampage streak expiry.
  if (u.rampageKills > 0) {
    u.rampageTimer -= dt * shaperSlow(s, u);
    if (u.rampageTimer <= 0) {
      u.rampageKills = 0;
      u.rampageEndedAt = now;
      if (has(s, LINES.rampageLoseEndurance)) loseAllCharges(s.charges, 'endurance');
    }
  }
  if (has(s, LINES.rampageAtMaxEndurance) && s.charges?.enabled &&
      s.charges.cap.endurance > 0 &&
      s.charges.stacks.endurance.length >= s.charges.cap.endurance &&
      u.rampageKills === 0 && has(s, LINES.rampage)) {
    startRampage(s, ctx);
    u.rampageKills = 1;
    u.rampageTimer = RAMPAGE.window;
  }
  // Aspects.
  const kind = aspectKind(s);
  if (kind !== u.aspectKind) {
    u.aspectKind = kind; u.aspectPhase = 0; u.aspectTimer = 0;
    if (kind === 'cat') onCatPhase(s, ctx);
  }
  if (kind === 'cat' || kind === 'avian') {
    u.aspectTimer += dt;
    const durations = kind === 'cat'
      ? [4 + sumRolled(s, LINES.catStealthDuration),
         6 + sumRolled(s, LINES.catAgilityDuration)]
      : [4 + findLines(s, LINES.avianMightDuration).reduce((sum, entry) => sum + rolled(entry, 1, 0), 0), 4 + findLines(s, LINES.avianFlightDuration)
          .reduce((sum, entry) => sum + rolled(entry, 1, 0), 0)];
    if (u.aspectTimer >= Math.max(.5, durations[u.aspectPhase])) {
      u.aspectTimer = 0;
      u.aspectPhase = 1 - u.aspectPhase;
      if (kind === 'cat') onCatPhase(s, ctx);
    }
  } else if (kind === 'crab') {
    u.crabAcc += dt;
    while (u.crabAcc >= CRAB.interval) {
      u.crabAcc -= CRAB.interval;
      const toMax = findLines(s, LINES.crabGainToMaxChance)[0];
      if (toMax && ctx.rng() < Number(toMax.match[1]) / 100) u.crab = crabCap(s);
      else u.crab = Math.min(crabCap(s), u.crab + 1);
    }
  } else if (kind === 'spider') {
    const interval = has(s, LINES.spiderIntervalHalf) ? .5 : SPIDER.interval;
    u.webAcc += dt;
    const enemyKey = s.enemy ? s.enemy.startedAt : null;
    if (enemyKey !== u.webEnemyKey) { u.webEnemyKey = enemyKey; u.webs = []; }
    while (u.webAcc >= interval) {
      u.webAcc -= interval;
      if (s.enemy?.hp > 0 && u.webs.length < webCap(s))
        u.webs.push(SPIDER.duration *
          (1 + sumRolled(s, LINES.spiderDurationPct) / 100));
    }
    u.webs = u.webs.map(remaining => remaining - dt).filter(remaining => remaining > 0);
  }
  if (kind !== 'crab') u.crab = 0;
  if (kind !== 'spider') u.webs = [];
  // Souls decay.
  if (u.souls > 0 && now - u.soulLastGainAt >= 4) {
    u.soulDecayAcc += dt;
    while (u.soulDecayAcc >= .5 && u.souls > 0) {
      u.soulDecayAcc -= .5;
      u.souls -= 1;
    }
  } else u.soulDecayAcc = 0;
  // Player poisons.
  if (u.poisons.length) {
    let rate = 0;
    for (const poison of u.poisons) {
      rate += poison.rate;
      poison.remaining -= dt * (1 + Math.max(0, stats.debuffExpireFasterPct || 0));
    }
    u.poisons = u.poisons.filter(poison => poison.remaining > 0);
    // Solaris Lorica: reduced chaos damage taken over time (poison).
    selfDamage += rate * dt * (1 - (stats.chaosResistance || 0))
      * Math.max(0, 1 - (stats.chaosDotTakenReducedPct || 0));
  }
  // Her Embrace degen: 0.5% of total max Life+ES as Fire per second per
  // character level, mitigated by fire resistance.
  if (u.herEmbraceUntil > now && has(s, LINES.herEmbraceDegen))
    selfDamage += .005 * s.level * (stats.fullLife + stats.barrierMax) *
      (1 - (stats.fireResistance || 0)) * dt;
  // Charge self-damage lines (Nebuloch / Shimmeron) settle in the
  // conditional channel as selfDamagePerSecond; pending one-shot charge
  // damage (Replica Tulfall) and self-shock (Malachai's Loop) land here.
  if (s.charges?.pendingSelfDamage > 0) {
    selfDamage += s.charges.pendingSelfDamage * (1 - (stats.coldResistance || 0));
    s.charges.pendingSelfDamage = 0;
  }
  if (s.charges?.pendingShockSelf) {
    s.charges.pendingShockSelf = 0;
    if (s.playerAilments) s.playerAilments.shock = Math.max(s.playerAilments.shock, 2);
  }
  // Kingsguard: life per Endurance Charge lost.
  const kingsguard = sumRolled(s, LINES.kingsguardLifeOnLose);
  if (kingsguard && s.charges) {
    const lost = s.charges.lost.endurance - u.lastLostEndurance;
    if (lost > 0) ctx.healFlat(kingsguard * lost);
  }
  if (s.charges) u.lastLostEndurance = s.charges.lost.endurance;
  // Per-second charge gains.
  u.secondAcc += dt;
  while (u.secondAcc >= 1) {
    u.secondAcc -= 1;
    if (has(s, LINES.willclashPowerPerSecond) && s.charges?.enabled &&
        s.charges.sinceLoss.power >= 4)
      grantSkillCharge(s.charges, 'power', ctx.rng);
  }
  // Waxen Soul shrine cycle / Augyre overload cycle.
  if (has(s, LINES.shrineEvery10)) {
    u.shrineTimer += dt;
    if (u.shrineTimer >= 10) {
      u.shrineTimer = 0;
      ctx.grantShrine(10 * (1 + sumRolled(s, LINES.shrineDurationPct) / 100));
    }
  }
  if (has(s, LINES.augyreOverload)) {
    u.augyreTimer += dt;
    if (u.augyreTimer >= 16) {
      u.augyreTimer = 0;
      u.overloadUntil = now + 8;
    }
  }
  if (u.zealUntil > now && u.zealManaCost)
    selfDamage += 1.5 * u.zealManaCost * dt *
      (1 - Math.min(.9, stats.reduction || 0));
  // Bloodsoaked Medallion cycle.
  {
    const entry=findLines(s, LINES.bloodsoaked)[0];
    if (entry) {
      u.bloodsoakedTimer += dt;
      if (u.bloodsoakedTimer >= 10) {
        u.bloodsoakedTimer = 0;
        u.bloodsoakedUntil = now + 5;
      }
    }
  }
  // Tides of Time: utility flask charges only.
  {
    const per=sumRolled(s, LINES.tidesUtility);
    if (per) {
      u.tidesAcc += dt;
      while (u.tidesAcc >= 3) {
        u.tidesAcc -= 3;
        for (const slot of s.flasks||[])
          if (slot.flask && (slot.kind==='utility'||slot.utility||
              /utility/.test(slot.flask.kind||'')))
            slot.charges=Math.min(slot.flask.chargesMax??slot.maxCharges??Infinity,(slot.charges||0)+per);
      }
    }
  }
  // Pending reflect / Retch settle on the current enemy; corpse
  // explosion uses the engine pendingExplosion next-spawn channel.
  if (s.enemy?.hp>0 && s.pendingMeleeReflect>0) {
    const amount=s.pendingMeleeReflect; s.pendingMeleeReflect=0;
    s.enemy.hp=Math.max(0,s.enemy.hp-amount);
    if (stats.reflectLeechLifePct>0) ctx.healFlat(amount*stats.reflectLeechLifePct);
  }
  if (s.enemy?.hp>0 && s.pendingRetchChaos>0) {
    const amount=s.pendingRetchChaos; s.pendingRetchChaos=0;
    s.enemy.hp=Math.max(0,s.enemy.hp-amount);
  }
  if (u.pendingCorpseExplode>0) {
    const amount=u.pendingCorpseExplode; u.pendingCorpseExplode=0;
    if (s.pendingExplosion && s.pendingExplosion.type==='physical')
      s.pendingExplosion.amount+=amount;
    else if (!s.pendingExplosion) s.pendingExplosion={amount,type:'physical'};
    else { s.pendingExplosions??=[]; s.pendingExplosions.push({amount,type:'physical'}); }
  }
  // Ally charge expiry cleanup.
  for (const type of Object.keys(u.allyCharges))
    u.allyCharges[type] = u.allyCharges[type].filter(until => until > now);
  return selfDamage;
}
function onCatPhase(s, ctx) {
  const u = uniqueStates(s);
  if (u.aspectPhase === 0 && has(s, LINES.catStealthCharges)) {
    grantChargesToMax(s.charges, 'frenzy', ctx.rng);
    grantChargesToMax(s.charges, 'power', ctx.rng);
  }
  if (u.aspectPhase === 1 && has(s, LINES.catAgilityCharges)) {
    grantChargesToMax(s.charges, 'frenzy', ctx.rng);
    grantChargesToMax(s.charges, 'endurance', ctx.rng);
  }
}

export function uniqueStatesOnStun(s, stats, ctx) {
  const entry = findLines(s, LINES.frenzyOnStun)[0];
  if (entry && ctx.rng() < rolled(entry) / 100)
    grantSkillCharge(s.charges, 'frenzy', ctx.rng);
  if (stats.chillWhenStun) ctx.chillEnemy(.3, 2);
  // Hegemony's Era knockback condition: no knockback channel; remaining.
}

// Badge of the Brotherhood / Replica: chance to lose a charge when
// gaining Elusive / Fortification.
export function uniqueStatesOnGainElusive(s, ctx) {
  const entry = findLines(s,
    /^\([\d.-]+\)% chance to lose a Power Charge when you gain Elusive$/)[0];
  if (entry && ctx.rng() < rolled(entry) / 100) loseOneCharge(s.charges, 'power');
}
export function uniqueStatesOnGainFortification(s, ctx) {
  const entry = findLines(s,
    /^\([\d.-]+\)% chance to lose an Endurance Charge when you gain Fortification$/)[0];
  if (entry && ctx.rng() < rolled(entry) / 100)
    loseOneCharge(s.charges, 'endurance');
}
