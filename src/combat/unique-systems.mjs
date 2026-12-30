import {mirroredEquipment} from '../items/pob-uniques.mjs';
import {monsterModEffects} from './monster-mods.mjs';
import {loseOneCharge} from './charges.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {CORRUPTION_LINES_BY_ID as CORRUPTION_LINES} from '../items/unique-index.mjs';
import {equippedUniques as equipped, findUniqueLines as findLines, hasUniqueLine as has, rolledUniqueValue as rolled, sumRolledUnique as sumRolled} from './unique-lines.mjs';

// B8: system-linkage unique lines the text channel cannot settle alone:
// minion-specific channels, aura/reservation specifics, flask linkage,
// warcry linkage, totem linkage, curse-on-hit/block + curses on the
// player, block/evade/suppress/ward linkage, crit linkage, and the
// special states left from B6 (Headhunter-family modifier stealing,
// Doppelganger Insane/Sane, Annihilation's Approach Flame-Touched,
// Mageblood permanent flasks, shrine leftovers). Detection is by unique
// line text on equipped items, like unique-states.mjs; the text channel
// returns {cut:true} for every line handled here (B8_IMPLEMENTED_LINES
// in unique-effects.mjs), so no estimated substitute survives and
// nothing double-counts. Jewel channels from B9 that need combat state
// (Bloodnotch, Self-Flagellation, Golden Rule, Call of Steel reflected
// damage, off-hand crit, charge loss per second, Fragile Regrowth...)
// also settle here through stats keys produced by unique-jewels.mjs.
//
// Original values used below (PoE Wiki / PoB data):
// - Headhunter / Replica / Hallowed Monarch: stolen modifiers last 60s.
// - Doppelganger Guise: Unhinge grants Insane for its 5s cooldown
//   window (the granted-skill channel already models the buff window);
//   otherwise the player is Sane.
// - Annihilation's Approach: Approaching Flames makes you Flame-Touched
//   for the same 5s window; the item line itself carries the 6000 fire
//   damage per second.
// - Mageblood: leftmost N magic utility flasks apply constantly and
//   cannot be used or removed.
// - Curse-on-hit from items applies a level 1 hex (item curses have no
//   gem level); duration/effect come from the curse gem's own data.

const LINES = {
  // Minions
  golemAddedPhys: /^Golems have \(([\d.-]+)\) to \(([\d.-]+)\) Added Attack Physical Damage$/,
  minionAddedPhys: /^Minions deal \(([\d.-]+)\) to \(([\d.-]+)\) additional Physical Damage$/,
  minionAddedCold: /^Minions deal \(([\d.-]+)\) to \(([\d.-]+)\) additional Cold Damage$/,
  phantasmMight: /^Each Summoned Phantasm grants you Phantasmal Might$/,
  avatarSkeletons: /^Summoned Skeletons have Avatar of Fire$/,
  avatarZombies: /^Raised Zombies have Avatar of Fire$/,
  minionAttackTimeYours: /^Non-Spectre Minions' Base Attack time is equal to$/,
  minionCritYours: /^Minions' Base Attack Critical Strike Chance is equal to the Critical$/,
  zombieCapLess: /^([\d.]+)% reduced maximum number of Raised Zombies$/,
  zombieLifeFlat: /^Raised Zombies have \+([\d.]+) to maximum Life$/,
  zombieMorePhys: /^Raised Zombies deal \(([\d.-]+)\)% more Physical Damage$/,
  skeletonTriple: /^Summoned Skeleton Warriors and Soldiers deal Triple Damage with this$/,
  princessSkeleton: /^([\d.]+)% increased Damage taken from Skeletons$/,
  scourgeMinionDamageYou: /^Increases and Reductions to Minion Damage also affect you at ([\d.]+)% of their value$/,
  rigwaldMinionLifeYou: /^Increases and Reductions to Minion Maximum Life also apply to you at ([\d.]+)% of their value$/,
  spectreArcaneSurge: /^Your Raised Spectres also gain Arcane Surge when you do$/,
  auraEffectMinions: /^([\d.]+)% increased effect of Non-Curse Auras from your Skills on your Minions$/,
  spinehail: /^Bow Attacks Sacrifice a random Damageable Minion to fire \(([\d.-]+)\) additional Arrow$/,
  baronStrength: /^Half of your Strength is added to your Minions$/,
  formlessMinionLife: /^Minion Life is increased by their Overcapped Fire Resistance$/,
  linkMinions: /^Link Skills can target Damageable Minions$/,
  linkedMinionLessTaken: /^Your Linked Minions take \(([\d.-]+)\)% less Damage$/,
  srsCapLess: /^([\d.]+)% reduced Maximum number of Summoned Raging Spirits$/,
  srsSplash: /^Summoned Raging Spirits' Melee Strikes deal Fire-only Splash$/,
  noNonSpectre: /^You cannot have Non-Spectre Minions$/,
  minionBlockRecover: /^Minions Recover ([\d.]+)% of their Life when they Block$/,
  whispers: /^Minions can hear the whispers for 5 seconds after they deal a Critical Strike$/,
  holyRelicCap: /^\+([\d.]+) to maximum number of Summoned Holy Relics$/,
  minionCostEfficiency: /^\(([\d.-]+)\)% increased Mana Cost Efficiency of Minion Skills$/,
  minionsAggressive: /^Minions are Aggressive$/,
  speakerWreath: /^Minions' Hits can only Kill Ignited Enemies$/,
  bestialAdded: /^Adds \(([\d.-]+)\) to \(([\d.-]+)\) Physical Damage to Attacks while you have a Bestial Minion$/,
  minionBlindImmune: /^Minions cannot be Blinded$/,
  minionChaosEs: /^Chaos Damage taken does not bypass Minions' Energy Shield$/,
  minionIgnoreResEs: /^While Minions have Energy Shield, their Hits Ignore Monster Elemental Resistances$/,
  chainsSplash: /^Animated and Manifested Minions' Melee Strikes deal Splash$/,
  noNonAnimated: /^You cannot have Non-Animated, Non-Manifested Minions$/,
  minionSuppress: /^Minions have \+\(([\d.-]+)\)% chance to Suppress Spell Damage$/,
  blightedSpore: /^Create a Blighted Spore when your Skills or Minions Kill a Rare Monster$/,
  zombieNoCorpse: /^Raise Zombie does not require a corpse$/,
  zombieCorpse: /^Your Raised Zombies count as corpses$/,
  raiseZombieLevel: /^\+([\d.]+) to Level of all Raise Zombie Gems$/,
  refreshPhantasm: /^Summoned Phantasms have ([\d.]+)% chance to refresh their Duration when they Hit a Rare or Unique Enemy$/,
  refreshSrs: /^Summoned Raging Spirits have ([\d.]+)% chance to refresh their Duration when they Hit a Rare or Unique Enemy$/,
  skeletonPermanent: /^Summoned Skeleton Warriors are Permanent and Follow you$/,
  skeletonCapOne: /^Summon Skeletons cannot Summon more than 1 Skeleton Warrior$/,
  minionUseFlasks: /^Your Minions use your Flasks when summoned$/,
  minionFlaskDuration: /^Minions have \(([\d.-]+)\)% increased Flask Effect Duration$/,
  minionFlaskChargesLess: /^Minions have \(([\d.-]+)\)% reduced Flask Charges used$/,
  flasksToZombiesSpectres: /^Flasks you Use apply to your Raised Zombies and Spectres$/,
  skitterbotAuraYou: /^Summoned Skitterbots' Auras affect you as well as Enemies$/,
  skitterbotAilment: /^\(([\d.-]+)\)% increased Effect of Non-Damaging Ailments inflicted by Summoned Skitterbots$/,
  spectreDamageShare: /^([\d.]+)% of Damage from Hits is taken from your nearest Spectre's Life before you$/,
  spectreDamageShareRaised: /^([\d.]+)% of Damage from Hits is taken from your Raised Spectres' Life before you$/,
  noNonGolem: /^You cannot have non-Golem Minions$/,
  minionResYours: /^Minions gain added Resistances equal to ([\d.]+)% of your Resistances$/,
  golemBuffEffect: /^([\d.]+)% increased Effect of Buffs granted by Socketed Golem Skills$/,
  golemSocketedSpeed: /^Socketed Golem Skills have ([\d.]+)% increased Attack and Cast Speed$/,
  // Aura / reservation / resistance setting
  resistInvertedElemental: /^Treats Enemy Monster Elemental Resistance values as inverted$/,
  resistInvertedChaos: /^Treats Enemy Monster Chaos Resistance values as inverted$/,
  lowestElementalResist: /^Elemental Damage you Deal with Hits is Resisted by lowest Elemental Resistance instead$/,
  reducedElementalResist: /^\(([\d.-]+)\)% reduced Elemental Resistances$/,
  lifeReservationEfficiency: /^\(([\d.-]+)\)% increased Life Reservation Efficiency of Skills$/,
  kiloavaResist90: /^\(([\d.-]+)\)% chance for Elemental Resistances to count as being 90% against Enemy Hits$/,
  resistSet75: /^(Fire|Cold|Lightning) Resistance is 75%$/,
  elementalResistZero: /^Elemental Resistances are Zero$/,
  chaosResistZero: /^Chaos Resistance is Zero$/,
  increasedElementalResist: /^\(([\d.-]+)\)% increased Elemental Resistances$/,
  glimpseLife: /^\(([\d.-]+)\)% increased maximum Life and reduced Fire Resistance$/,
  glimpseMana: /^\(([\d.-]+)\)% increased maximum Mana and reduced Cold Resistance$/,
  glimpseEs: /^\(([\d.-]+)\)% increased Global maximum Energy Shield and reduced Lightning Resistance$/,
  noReservationSkill: /^(Arctic Armour|Aspect of the Cat|Temporal Rift|Envy) has no Reservation$/,
  noReservationCurseAura: /^(Despair|Temporal Chains) has no Reservation if Cast as an Aura$/,
  heraldReservation45: /^Mana Reservation of Herald Skills is always 45%$/,
  lightningResistNoEffect: /^Lightning Resistance does not affect Lightning Damage taken$/,
  maxResistSet: /^Your Maximum Resistances are \(([\d.-]+)\)%$/,
  curseAuraLifeReserve: /^Curse Aura Skills reserve Life instead of Mana$/,
  curseNotRemovedDying: /^Non-Aura Curses you inflict are not removed from Dying Enemies$/,
  linkedAuraEffect: /^\(([\d.-]+)\)% increased Effect of Non-Curse Auras from your Skills while you have a Linked Target$/,
  linkedAuraRange: /^Linked Targets always count as in range of Non-Curse Auras from your Skills$/,
  linkedAuraOnly: /^Non-Curse Auras from your Skills only apply to you and Linked Targets$/,
  cannotPenetrate: /^Your Hits cannot Penetrate or ignore Elemental Resistances$/,
  heraldThunderDamage: /^\(([\d.-]+)\)% increased Lightning Damage while affected by Herald of Thunder$/,
  heraldIceColdResist: /^\+?\(([\d.-]+)\)% to Cold Resistance while affected by Herald of Ice$/,
  heraldPurityPhys: /^([\d.]+)% additional Physical Damage Reduction while affected by Herald of Purity$/,
  heraldAgonyChaosResist: /^\+?\(([\d.-]+)\)% to Chaos Resistance while affected by Herald of Agony$/,
  heraldThunderLightningResist: /^\+?\(([\d.-]+)\)% to Lightning Resistance while affected by Herald of Thunder$/,
  heraldAshFireResist: /^\+?\(([\d.-]+)% to Fire Resistance while affected by Herald of Ash$/,
  // B13b remaining sweep.
  fractalDex: /^([\d.]+)% increased Dexterity if Strength is higher than Intelligence$/,
  scalesJustice: /^You are Immune to Ignite if your maximum Life and maximum Mana are within ([\d.]+) of each other$/,
  scalesJusticeShock: /^You are Immune to Shock if your maximum Life and maximum Mana are within ([\d.]+) of each other$/,
  divineFlesh: /^All Damage taken bypasses Energy Shield$/,
  corruptedSoulEs: /^Gain ([\d.]+)% of Maximum Life as Extra Maximum Energy Shield$/,
  mindCouncilLightning: /^Attack Skills have Added Lightning Damage equal to ([\d.]+)% of maximum Mana$/,
  burdenShadows: /^Spells deal added Chaos Damage equal to \(([\d.-]+)% of your maximum Life$/,
  ghastlyAegis: /^\(([\d.-]+)% increased Attack and Cast Speed while Physical Aegis is depleted$/,
  bloodseekerCap: /^\(([\d.-]+)% increased Maximum Recovery per Life Leech for each 5% of Life Reserved$/,
  blessingDisabled: /^Your Blessing Skills are Disabled$/,
  socketedColourResist: /^\+?\(([\d.-]+)\)% to (Fire|Cold|Lightning) Resistance when Socketed with a (Red|Green|Blue) Gem$/,
  curseAuraAffectsYou: /^Curse Auras from Socketed Skills also affect you$/,
  stormSecret: /^Take ([\d.]+) Lightning Damage when Herald of Thunder Hits an Enemy$/,
  vaalAuraEffect: /^Socketed Vaal Skills have ([\d.]+)% increased Aura Effect$/,
  enmityPenetrate: /^Damage Penetrates Fire Resistance equal to your Overcapped Fire Resistance, up to a maximum of 200%$/,
  auraFromElement: /^Auras from (Chaos|Lightning|Cold|Physical|Fire) Skills at \(([\d.-]+)\)% of their value, up to a maximum of 150%$/,
  tricksterSmile: /^When an Enemy Hit deals Elemental Damage to you, their Resistance to those Elements becomes zero for 4 seconds$/,
  eternalDamnation: /^Gain additional Elemental Damage Reduction equal to half your Chaos Resistance$/,
  // Flasks
  quicksilverAllies: /^Quicksilver Flasks you Use also apply to nearby Allies$/,
  druggery: /^100% of Life Recovery from Flasks is applied to nearby Allies instead of You$/,
  magebloodCannotUse: /^Magic Utility Flasks cannot be Used$/,
  mageblood: /^Leftmost \(([\d.-]+)\) Magic Utility Flasks constantly apply their Flask Effects to you$/,
  magebloodNoRemove: /^Magic Utility Flask Effects cannot be removed$/,
  linkedFlasks: /^Non-Unique Utility Flasks you Use apply to Linked Targets$/,
  accelerationNoFlask: /^You have Acceleration Shrine Buff while affected by no Flasks$/,
  flasksNotApplyYou: /^Flasks do not apply to you$/,
  cantLifeFlask: /^Can't use Life Flasks$/,
  cantManaFlask: /^Can't use Mana Flasks$/,
  flaskEffectArcane: /^Increases and Reductions to Effect of Flasks applied to you$/,
  arcaneSurgeManaFlask: /^You have Arcane Surge during Effect of any Mana Flask$/,
  manaFlaskNoQueue: /^Mana Flask Effects do not Queue$/,
  arcaneSurgeFlaskValue: /^also applies to Effect of Arcane Surge on you at \(([\d.-]+)\)% of their value$/,
  // Warcry
  exertedDamage: /^Exerted Attacks deal ([\d.]+)% increased Damage$/,
  warcryCooldownSet: /^Warcry Skills' Cooldown Time is ([\d.]+) seconds$/,
  warcryInfinitePower: /^Warcries have infinite Power$/,
  warcryCooldownUse: /^Socketed Warcry Skills have \+([\d.]+) Cooldown Use$/,
  warcrySacrifice: /^each Warcry Exerting the Attack$/,
  warcryArea: /^Warcry Skills have \(([\d.-]+)\)% increased Area of Effect$/,
  warcryIgnoreCooldown: /^Non-Instant Warcries ignore their Cooldown when Used$/,
  warcryLifeCost: /^Warcries Cost \+([\d.]+)% of Life$/,
  exertedInstantLeech: /^Life Leech from Exerted Attacks is instant$/,
  // Totems
  totemCapTwo: /^You cannot have more than 2 Summoned Totems of the same type$/,
  totemMoveSpeed: /^Totems have ([\d.]+)% increased Movement Speed$/,
  totemDuration: /^\(([\d.-]+)\)% increased Totem Duration$/,
  totemArea: /^([\d.]+)% increased Area of Effect for Skills used by Totems$/,
  totemLeech: /^([\d.]+)% of Damage dealt by your Totems is Leeched to you as Life$/,
  spectralTotemCap: /^Maximum \(([\d.-]+)\) Spectral Totems$/,
  totemDamageShare: /^\(([\d.-]+)\)% of Damage from Hits is taken from your nearest Totem's Life before you$/,
  // Curses
  curseOnHit: /^Curse Enemies with (.+?) on Hit$/,
  curseOnHitChance: /^([\d.]+)% chance to Curse Non-Cursed Enemies with (.+?) on Hit$/,
  curseOnBlock: /^Curse Enemies with (.+?) on Block$/,
  curseOnBlockKind: /^Curse Enemies with (.+?) when you Block their (Melee|Projectile Attack|Spell) Damage, ignoring Curse Limit$/,
  hexReflection: /^Hex Reflection$/,
  decayOnCurse: /^Inflict Decay on Enemies you Curse with Hex Skills, dealing 700 Chaos Damage per Second for 8 Seconds$/,
  hexTransfer: /^Hexes Transfer to all Enemies within 3 metres when Hexed Enemy dies$/,
  curseHitYouRandom: /^Curse Enemies which Hit you with a random Hex, ignoring Curse Limit$/,
  hexproofMagicRing: /^You are Hexproof if you have a Magic Ring in right slot$/,
  hexproofPierce: /^Your Hexes can affect Hexproof Enemies$/,
  effigyTrigger: /^Socketed Hex Curse Skills are Triggered by Doedre's Effigy when Summoned$/,
  soulMantle: /^Inflicts a random Hex on you when your Totems die$/,
  cannotCastSocketedHex: /^You cannot Cast Socketed Hex Curse Skills$/,
  hexReflectedYou: /^Hexes applied by Socketed Curse Skills are Reflected back to you$/,
  fatedEnd: /^Non-Aura Hexes expire upon reaching \(([\d.-]+)\)% of base Effect$/,
  curseLimitPower: /^Your Curse Limit is equal to your maximum Power Charges$/,
  curseSocketedOnHit: /^Curse Enemies with Socketed Hex Curse Gem on Hit$/,
  profaneProxyLeft: /^Left Ring Slot: Your Chilling Skitterbot's Aura applies Socketed Hex Curse instead$/,
  profaneProxyRight: /^Right Ring Slot: Your Shocking Skitterbot's Aura applies Socketed Hex Curse instead$/,
  hexAreaLess: /^\(([\d.-]+)\)% reduced Area of Effect of Hex Skills$/,
  hexUnaffected: /^Targets are Unaffected by your Hexes$/,
  coilingSoul: /^When 90% of your Hex's Duration Expires on an Enemy, Eat 1 Soul per Enemy Power$/,
  // Block / evade / suppress / ward
  blockUnlucky: /^Chance to Block is Unlucky$/,
  blockLucky: /^Chance to Block is Lucky$/,
  spellBlockUnlucky: /^Chance to Block Spell Damage is Unlucky$/,
  countBlockingShield: /^Count as Blocking Attack Damage from the first target Hit with each Shield Attack$/,
  fleeOnBlock: /^([\d.]+)% Chance to Cause Monster to Flee on Block$/,
  cannotBlock: /^Cannot Block$/,
  cannotEvade: /^Cannot Evade Enemy Attacks$/,
  blockedDamageTaken: /^You take ([\d.]+)% of (?:Elemental )?Damage from Blocked Hits$/,
  blockedNoBypassEs: /^Damage taken from Blocked Hits cannot bypass Energy Shield$/,
  unblockedBypassEs: /^Damage taken from Unblocked hits always bypasses Energy Shield$/,
  suppressChannelling: /^\+([\d.-]+) chance to Suppress Spell Damage while Channelling$/,
  suppressChannellingPct: /^\+?\(([\d.-]+)\)% chance to Suppress Spell Damage while Channelling$/,
  blockNotCursed: /^\+([\d.]+)% Chance to Block Attack Damage while not Cursed$/,
  spellBlockCursed: /^\+([\d.]+)% Chance to Block Spell Damage while Cursed$/,
  wardFaster: /^\(([\d.-]+)\)% faster Restoration of Ward$/,
  wardSlower: /^\(([\d.-]+)\)% slower Restoration of Ward$/,
  esToWard: /^Increases and Reductions to Maximum Energy Shield instead apply to Ward$/,
  wardBypass: /^([\d.]+)% of Damage taken bypasses Ward$/,
  suppressNoStun: /^Cannot be Stunned by Suppressed Spell Damage$/,
  adrenalineWardBreak: /^Gain Adrenaline for 3 seconds when Ward Breaks$/,
  suppressBypassEs: /^\(([\d.-]+)\)% of Suppressed Spell Damage taken bypasses Energy Shield$/,
  suppressRecoupEs: /^\(([\d.-]+)\)% of Suppressed Spell Damage taken Recouped as Energy Shield$/,
  blockConsecrated: /^\+([\d.]+)% Chance to Block Attack Damage while on Consecrated Ground$/,
  // Crit
  cannotLeechCrit: /^Cannot Leech Life from Critical Strikes$/,
  forkCrit: /^\(([\d.-]+)\)% increased Critical Strike Chance with arrows that Fork$/,
  critChanceCap: /^Maximum Critical Strike Chance is ([\d.]+)%$/,
  avatarCrit: /^\(([\d.-]+)\)% increased Critical Strike Chance while you have Avatar of Fire$/,
  aegisCrit: /^\(([\d.-]+)\)% increased Critical Strike Chance while Physical Aegis is depleted$/,
  loseEsCrit: /^Lose \(([\d.-]+)\)% of Energy Shield when you deal a Critical Strike$/,
  loseLifeCrit: /^Lose \(([\d.-]+)\)% of Life when you deal a Critical Strike$/,
  meleeCritMulti: /^\+?\(([\d.-]+)\)% to Melee Critical Strike Multiplier$/,
  cannotCritAttacks: /^Cannot deal Critical Strikes with Attacks$/,
  finalRepeatCrit: /^Spell Skills always deal Critical Strikes on final Repeat$/,
  onlyFinalRepeatCrit: /^Spell Skills cannot deal Critical Strikes except on final Repeat$/,
  critMultiSet: /^Your Critical Strike Multiplier is ([\d.]+)%$/,
  excommunicatedCrit: /^Melee Attacks have \+\(([\d.-]+)\)% to Critical Strike Chance against Excommunicated Enemies$/,
  vinesCritTaken: /^You gain ([\d.]+) Grasping Vines when you take a Critical Strike$/,
  alwaysCritTaken: /^Hits against you are always Critical Strikes$/,
  focusCritLucky: /^Your Critical Strike Chance is Lucky while Focused$/,
  nextAttackCrit: /^All Hits with your next Non-Channelling Attack within 4 seconds of taking a Critical Strike will be Critical Strikes$/,
  critChanceLess: /^([\d.]+)% less Critical Strike Chance$/,
  critCulling: /^Critical Strikes have Culling Strike$/,
  lightningLuckyNonCrit: /^Lightning Damage with Non-Critical Strikes is Lucky$/,
  madnessCrit: /^Critical Strikes inflict Malignant Madness if The Eater of Worlds is dominant$/,
  rarityCritKill: /^\(([\d.-]+)\)% increased Rarity of Items Dropped by Enemies killed with a Critical Strike$/,
  unnerveCrit: /^Attacks inflict Unnerve on Critical Strike for 4 seconds$/,
  // Special states
  stealRare: /^When you Kill a Rare monster, you gain its Modifiers for 60 seconds$/,
  stealMagic: /^([\d.]+)% chance when you Kill a Magic Monster to gain its Modifiers for 60 seconds$/,
  stealLinkedMinion: /^On Killing a Rare monster, a random Linked Minion gains its Modifiers for 60 seconds$/,
  damageVsRare: /^\(([\d.-]+)\)% increased Damage with Hits against Rare monsters$/,
  damageVsMagic: /^\(([\d.-]+)\)% increased Damage with Hits against Magic monsters$/,
  insaneCrit: /^\(([\d.-]+)\)% more Critical Strike Chance while Insane$/,
  insaneDestroy: /^Enemies Killed by your Hits are destroyed while Insane$/,
  saneLessTaken: /^\(([\d.-]+)\)% less Physical and Chaos Damage Taken while Sane$/,
  saneRegen: /^Regenerate ([\d.]+)% Life over one second when Hit while Sane$/,
  flameTouchedDegen: /^Take ([\d.]+) Fire Damage per Second while Flame-Touched$/,
  adrenalineFlame: /^Gain Adrenaline when you become Flame-Touched$/,
  loseAdrenalineFlame: /^Lose Adrenaline when you cease to be Flame-Touched$/,
  lesserShrine: /^You have Lesser (Brutal|Massive) Shrine Buff$/,
  scornflux: /^Increases to Cast Speed from Arcane Surge also applies to Movement Speed$/,
  willowgiftFortify: /^You do not inherently take less Damage for having Fortification$/,
  confluxStars: /^You have Elemental Conflux if the stars are aligned$/,
  prismweave: /^([\d.]+)% increased Elemental Damage with Attack Skills during any Flask Effect$/,
  devourerCharges: /^Minions count as having the same number of$/,
  manaRecoveryAsLife: /^Non-instant Mana Recovery from Flasks is also Recovered as Life$/,
  dancingDieRampage: /^Manifested Dancing Dervishes die when Rampage ends$/,
  // 2026-12-27 approved batch (rings / minion specials / Storm Secret)
  shavronneNoManaRegen: /^Right ring slot: You cannot Regenerate Mana$/,
  shavronneNoEsRecharge: /^Left ring slot: You cannot Recharge or Regenerate Energy Shield$/,
  snakepitNoChain: /^Left ring slot: Projectiles from Spells cannot Chain$/,
  snakepitNoFork: /^Right ring slot: Projectiles from Spells cannot Fork$/,
  ironMassWield: /^Summoned Skeleton Warriors and Soldiers wield this Weapon while in your Main Hand$/,
  chainsGuardianPerWeapon: /^Animated Guardian deals ([\d.]+)% increased Damage per Animated Weapon$/,
  fleshcrafterEsRechargeStart: /^Minions have \(([\d.-]+)\)% faster start of Energy Shield Recharge$/,
  fleshcrafterLifeToEs: /^Minions Convert ([\d.]+)% of their Maximum Life to Maximum Energy Shield per ([\d.]+)% Chaos Resistance they have$/,
  siegebreakerCaustic: /^Your Minions spread Caustic Ground on Death, dealing ([\d.]+)% of their maximum Life as Chaos Damage per second$/,
  siegebreakerBurning: /^Your Minions spread Burning Ground on Death, dealing ([\d.]+)% of their maximum Life as Fire Damage per second$/,
  sidhebreathColdOnly: /^Minions deal no Non-Cold Damage$/,
  stormSecretOnShock: /^Herald of Thunder also creates a storm when you Shock an Enemy$/,
  stormSecretFrequency: /^Herald of Thunder's Storms Hit Enemies with \(([\d.-]+)\)% increased Frequency$/,
  // 2026-12-27 spatial / enemy-source / flask-focus / misc batch.
  // Abstract mappings are documented per line in
  // plan/传奇词条未生效清单.md; pack effects fold into
  // result.packExtraMultiplier (loot-tuning packMultiplier channel).
  balefireBeam: /^([\d.]+)% increased Scorching Ray beam length$/,
  reachPierce: /^Arrows fired from the first firing points always Pierce$/,
  reachFork: /^Arrows fired from the second firing points Fork$/,
  reachReturn: /^Arrows fired from the third firing points Return to you$/,
  reachChain: /^Arrows fired from the fourth firing points Chain \+([\d.]+) times$/,
  shockSpread: /^Shocks you inflict spread to other Enemies within 1\.5 metres$/,
  freezeSpread: /^Freezes you inflict spread to other Enemies within 1\.5 metres$/,
  srsSplashFragment: /^Damage to Surrounding Targets$/,
  chainsSplashFragment: /^Damage to surrounding targets$/,
  fledglingClose: /^Projectiles cannot collide with Enemies in Close Range$/,
  lightRadiusEs: /^Light Radius is based on Energy Shield instead of Life$/,
  meginordSplash: /^Melee Strike Skills deal Splash Damage to surrounding targets$/,
  impaleReflect: /^([\d.]+)% chance for Impales on Enemies you Kill to Reflect Damage to surrounding Enemies$/,
  algorSap: /^\(([\d.-]+)\)% chance to Sap Enemies in Chilling Areas$/,
  vineNearby: /^Nearby stationary Enemies gain a Grasping Vine every 0\.5 seconds$/,
  vinePoison: /^All Damage inflicts Poison against Enemies affected by at least 3 Grasping Vines$/,
  voidwalkerAvoid: /^([\d.]+)% chance to Avoid Projectiles while Phasing$/,
  voidwalkerPierce: /^Projectiles Pierce ([\d.]+) additional Targets while you have Phasing$/,
  replicaVoidwalkerChain: /^Projectiles Chain \+([\d.]+) times while you have Phasing$/,
  hyperboreusChill: /^Chill nearby Enemies when you Focus, causing 30% reduced Action Speed$/,
  astralNova: /^Nova Spells Cast at the targeted location instead of around you$/,
  fleeOnHit: /^([\d.]+)% chance to Cause Monsters to Flee$/,
  warriorLegacy: /^Strike Skills also target the previous location they were used$/,
  ghostDamageTaken: /^([\d.]+)% increased Damage taken from Ghosts$/,
  flatProjTaken: /^-([\d.]+) Physical Damage taken from Projectile Attacks$/,
  flatProjTakenRolled: /^-\(([\d.]+)-([\d.]+)\) Physical Damage taken from Projectile Attacks$/,
  armourVsProjectiles: /^([\d.]+)% increased Armour against Projectiles$/,
  flatAnimalTaken: /^-\(([\d.]+)-([\d.]+)\) Physical Damage taken from Hits by Animals$/,
  markedShare: /^([\d.]+)% of Damage from Hits is taken from Marked Target's Life before you$/,
  offeringEachType: /^You can have an Offering of each type$/,
  ironMassRecent: /^Weapon if you've Hit with this Weapon Recently$/,
  brinerotSurge: /^Warcries grant Arcane Surge to you and Allies, with 10% increased effect per 5 power, up to 50%$/,
  maligaroRecover: /^Nearby allies Recover ([\d.]+)% of your Maximum Life when you Die$/,
  furyValveA: /^Modifiers to number of Projectiles instead apply$/,
  furyValveB: /^to the number of targets Projectiles Split towards$/,

};


// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
export function newUniqueSystems() {
  return {
    stolen: [],            // [{mods:[ids], until}] Headhunter family
    playerCurses: {},      // curseId -> {until, scale, appliedAt, duration}
    curseImmuneUntil: 0,   // Witchbane
    nextAttackCritUntil: 0,
    saneRegenUntil: 0, saneRegenRate: 0,
    fragileStacks: 0, fragileTimer: 0,
    secondAcc: 0,
    pendingCurseCarry: null, // Asenath / hex transfer: curse ids for next enemy
    pendingMarkCarry: null, // Mercenary's Lot: mark entries for next enemy
    flameTouchedWas: false,
    everlastingWasFull: false,
    survivalFlaskHitAt: -99,
  };
}
export function uniqueSystems(s) {
  s.uniqueSystems ??= newUniqueSystems();
  return s.uniqueSystems;
}
export function validateUniqueSystems(raw) {
  if (raw.uniqueSystems === undefined) return;
  const u = raw.uniqueSystems;
  if (!u || typeof u !== 'object' || !Array.isArray(u.stolen) ||
      !u.playerCurses || typeof u.playerCurses !== 'object' ||
      u.stolen.some(entry => !Array.isArray(entry?.mods) ||
        !Number.isFinite(entry?.until)) ||
      Object.values(u.playerCurses).some(entry =>
        !Number.isFinite(entry?.until) || !Number.isFinite(entry?.scale)))
    throw Error('传奇系统联动状态记录无效。');
  Object.assign(raw.uniqueSystems, {...newUniqueSystems(), ...u});
}

const HEX_IDS = {
  'Flammability': 'pob-flammability', 'Frostbite': 'pob-frostbite',
  'Conductivity': 'pob-conductivity', 'Vulnerability': 'pob-vulnerability',
  'Enfeeble': 'pob-enfeeble', 'Temporal Chains': 'mechanic-curse-chains',
  'Elemental Weakness': 'mechanic-curse-frailty',
  'Despair': 'mechanic-curse-abyss', 'Punishment': 'pob-punishment',
};
const HEX_NAMES = Object.keys(HEX_IDS);

function curseDuration(id, stats) {
  const data = GEM_LEVEL_DATA[id];
  const base = data?.sourceLevelRows?.[0]?.statValues?.base_skill_effect_duration
    ?? data?.sourceSkillDefinition?.constantStats?.value?.base_skill_effect_duration;
  return (base ? base / 1000 : 8) * (1 + (stats?.curseDurationPct || 0));
}
// Apply a hex to the current enemy through the same entry shape the
// curse-gem channel reads. Item curses are level 1; hex effect is halved
// against bosses, matching the curse-gem channel rule.
export function applyUniqueCurse(s, stats, nameOrId, {ignoreLimit = false,
  rng = null, effectPct = 0} = {}) {
  const e = s.enemy;
  if (!e || e.hp <= 0) return null;
  const id = HEX_IDS[nameOrId] || nameOrId;
  if (!Object.values(HEX_IDS).includes(id)) return null;
  if (has(s, LINES.hexUnaffected)) return null;
  const hexproof = monsterModEffects(e).hexproof;
  if (hexproof && !has(s, LINES.hexproofPierce) && !stats?.hexproofPierce &&
      !stats?.[`hexproofPierce:${id}`]) return null;
  e.curseGems ??= {};
  if (!ignoreLimit && !e.curseGems[id]) {
    const limit = curseLimitFor(s, stats);
    const active = Object.entries(e.curseGems)
      .filter(([key, entry]) => entry.until > s.elapsed &&
        Object.values(HEX_IDS).includes(key)).length;
    if (active >= limit) return null;
  }
  const duration = curseDuration(id, stats);
  // Source-specific increased effect (curse-on-hit influence mods) adds
  // into the same increased pool as generic curse effect.
  let scale = (1 + (stats?.curseEffectPct || 0) + effectPct) * (1 - Math.min(.9, stats?.curseEffectLessPct || 0));
  // Fated End: the hex grows to the rolled share of base effect over its
  // duration; curse-gems read entry.scale, so the growth is folded by
  // refreshing scale in tickUniqueSystems (entry.fatedEnd cap).
  const fated = findLines(s, LINES.fatedEnd)[0];
  e.curseGems[id] = {until: s.elapsed + duration, appliedAt: s.elapsed,
    duration, level: 1, quality: 0,
    scale: scale * (e.isBoss ? .5 : 1), itemCurse: true,
    ...(fated ? {fatedEnd: rolled(fated) / 100, baseScale: scale} : {})};
  if (has(s, LINES.decayOnCurse)) {
    e.ailments ??= [];
    e.ailments.push({kind: 'decay', rate: 700, remaining: 8,
      damageType: 'chaos', repeatPolicy: 'stacking'});
  }
  void rng;
  return id;
}
export function curseLimitFor(s, stats) {
  if (has(s, LINES.curseLimitPower))
    return Math.max(0, s.charges?.cap?.power ?? 3);
  return Math.max(0, 1 + Math.floor(stats?.additionalCurse || 0));
}
// Curses on the player (Soul Mantle, Shackles, Rotblood, Self-Flagellation
// counting). Scale 1 = the curse gem's level-1 values; reduced curse
// effect on you and curse immunity apply at fold time.
export function applyCurseToPlayer(s, stats, nameOrId, duration = 8, {level = 1, scale = 1} = {}) {
  // Star of Wraeclast: cannot be cursed with Silence.
  if (nameOrId === 'Silence' && stats?.silenceImmune) return null;
  const id = HEX_IDS[nameOrId] || nameOrId;
  if (!Object.values(HEX_IDS).includes(id)) return null;
  const u = uniqueSystems(s);
  if (u.curseImmuneUntil > s.elapsed || stats?.curseImmune ||
      (stats?.curseImmuneRageThreshold &&
       (s.rage?.value || 0) >= stats.curseImmuneRageThreshold)) {
    // Hex Reflection: a curse that would apply to you is reflected to
    // the enemy instead.
    if (has(s, LINES.hexReflection)) applyUniqueCurse(s, stats, id,
      {ignoreLimit: true});
    return null;
  }
  if (stats?.[`unaffectedBy${Object.keys(HEX_IDS).find(k => HEX_IDS[k] === id)?.replace(/ /g, '')}`])
    return null;
  const limit = 1 + (stats?.additionalCurseOnPlayer || 0);
  const active = Object.entries(u.playerCurses)
    .filter(([, entry]) => entry.until > s.elapsed);
  if (!u.playerCurses[id] && active.length >= limit) {
    const oldest = active.sort((a, b) => a[1].appliedAt - b[1].appliedAt)[0];
    if (oldest) delete u.playerCurses[oldest[0]];
  }
  const scaledDuration = duration * Math.max(0,
    1 + (stats?.curseDurationOnPlayerPct || 0));
  u.playerCurses[id] = {until: s.elapsed + scaledDuration,
    appliedAt: s.elapsed, duration: scaledDuration, scale, level};
  if (has(s, LINES.hexReflection) && s.enemy?.hp > 0)
    applyUniqueCurse(s, stats, id, {ignoreLimit: true});
  // Yugul: chance to reflect the hex to the enemy (you stay cursed).
  else if (stats?.reflectHexChance && s.enemy?.hp > 0
      && (()=>{let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0||1;return (s.seed>>>0)/4294967296;})() < Math.min(1, stats.reflectHexChance))
    applyUniqueCurse(s, stats, id, {ignoreLimit: true});
  return id;
}
export function playerCurseCount(s) {
  const u = s.uniqueSystems;
  if (!u) return 0;
  return Object.values(u.playerCurses)
    .filter(entry => entry.until > s.elapsed).length;
}
function playerCurseValue(id, key, level = 1) {
  const data = GEM_LEVEL_DATA[id];
  return data?.sourceLevelRows?.[Math.min(40, Math.max(1, level)) - 1]?.statValues?.[key]
    ?? data?.sourceSkillDefinition?.constantStats?.value?.[key] ?? 0;
}

// ---------------------------------------------------------------------------
// Stat fold (early): called from calculateStats right after
// uniqueStatesStats, before passives/jewels/flasks merge, so flags and
// minion channels below are consumed by the existing aggregation.
// ---------------------------------------------------------------------------
function stolenEffects(s) {
  const u = s.uniqueSystems;
  const out = {damagePct: 0, speedPct: 0, regenPct: 0, leech: 0,
    critChance: 0, block: 0, reflect: 0, physicalReduction: 0,
    evasionPct: 0, projectiles: 0, resist: {fire: 0, cold: 0,
      lightning: 0, chaos: 0}, stunImmune: false, hexproof: false,
    berserk: false, curseAura: 0};
  if (!u) return out;
  for (const entry of u.stolen) {
    if (entry.until <= s.elapsed) continue;
    const fx = monsterModEffects({monsterMods: entry.mods});
    for (const key of ['damagePct', 'speedPct', 'regenPct', 'leech',
      'critChance', 'block', 'reflect', 'physicalReduction', 'evasionPct',
      'projectiles', 'curseAura']) out[key] += fx[key] || 0;
    for (const type in out.resist) out.resist[type] += fx.resist[type] || 0;
    out.stunImmune ||= fx.stunImmune;
    out.hexproof ||= fx.hexproof;
    out.berserk ||= fx.berserk;
  }
  return out;
}
export function magebloodSlots(s) {
  const entry = findLines(s, LINES.mageblood)[0];
  if (!entry) return [];
  const count = Math.round(rolled(entry));
  return (s.flasks || []).filter(slot => slot?.flask &&
    slot.flask.rarity === 'magic' &&
    ['granite','jade','stibnite','quartz','basalt','ruby','sapphire',
     'topaz','amethyst','diamond','silver','gold','bismuth','aquamarine',
     'sulphur'].includes(slot.flask.baseId)).slice(0, count);
}

export function uniqueSystemsStats(s, skill, result) {
  const u = uniqueSystems(s);
  const now = s.elapsed;
  const tags = skill?.tags ?? [];
  const isAttack = tags.includes('攻击');
  const isMinionSkill = tags.includes('召唤');

  // --- Minion-specific channels (consumed in allies.mjs) ---
  const addedFlat = {};
  const addFlat = (family, type, min, max) => {
    addedFlat[family] ??= {};
    const cur = addedFlat[family][type] || [0, 0];
    addedFlat[family][type] = [cur[0] + min, cur[1] + max];
  };
  for (const e of findLines(s, LINES.golemAddedPhys))
    addFlat('golem', 'physical', rolled(e, 1, 0), rolled(e, 2, 1));
  for (const e of findLines(s, LINES.minionAddedPhys))
    addFlat('all', 'physical', rolled(e, 1, 0), rolled(e, 2, 1));
  for (const e of findLines(s, LINES.minionAddedCold))
    addFlat('all', 'cold', rolled(e, 1, 0), rolled(e, 2, 1));
  if (Object.keys(addedFlat).length) result.minionAddedFlat = addedFlat;
  const familyMore = {};
  for (const e of findLines(s, LINES.zombieMorePhys))
    familyMore.zombie = (familyMore.zombie || 0) + rolled(e) / 100;
  // The Iron Mass: triple damage only while you've Hit with this
  // Weapon Recently (main-hand hit within 4s, weapon slot).
  if (findLines(s, LINES.skeletonTriple).some(e => e.slot === 'weapon') &&
      s.elapsed - (s.recent?.mainHandHit ?? -99) <= 4)
    familyMore.skeleton = 2; // triple total
  if (Object.keys(familyMore).length) result.minionFamilyMore = familyMore;
  result.minionZombieCapFactor = 1 - sumRolled(s, LINES.zombieCapLess) / 100;
  result.minionSrsCapFactor = 1 - sumRolled(s, LINES.srsCapLess) / 100;
  result.minionZombieLifeFlat = sumRolled(s, LINES.zombieLifeFlat);
  result.minionHolyRelicLimit = sumRolled(s, LINES.holyRelicCap);
  if (has(s, LINES.avatarSkeletons)) result.skeletonAvatarOfFire = 1;
  if (has(s, LINES.avatarZombies)) result.zombieAvatarOfFire = 1;
  if (has(s, LINES.minionCritYours)) result.minionBaseCritYours = 1;
  if (has(s, LINES.minionAttackTimeYours)) result.minionAttackTimeYours = 1;
  result.skeletonDamageTakenPct = sumRolled(s, LINES.princessSkeleton) / 100;
  result.auraEffectOnMinionsPct = sumRolled(s, LINES.auraEffectMinions) / 100;
  if (has(s, LINES.noNonAnimated)) result.nonAnimatedMinionsForbidden = 1;
  if (has(s, LINES.noNonGolem)) result.nonGolemMinionsForbidden = 1;
  if (has(s, LINES.speakerWreath)) result.minionOnlyKillIgnited = 1;
  if (has(s, LINES.minionBlindImmune)) result.minionBlindImmune = 1;
  if (has(s, LINES.minionChaosEs)) result.minionChaosEsProtect = 1;
  if (has(s, LINES.minionIgnoreResEs)) result.minionIgnoreResWithEs = 1;
  if (findLines(s, LINES.ironMassWield).some(e => e.slot === 'weapon'))
    result.skeletonWieldWeapon = 1;
  result.chainsGuardianPerWeaponPct =
    sumRolled(s, LINES.chainsGuardianPerWeapon) / 100;
  result.minionEsRechargeStartPct =
    sumRolled(s, LINES.fleshcrafterEsRechargeStart) / 100;
  if (has(s, LINES.fleshcrafterLifeToEs)) result.minionLifeToEsPerChaosRes = 1;
  result.minionDeathCausticGroundPct =
    sumRolled(s, LINES.siegebreakerCaustic) / 100;
  result.minionDeathBurningGroundPct =
    sumRolled(s, LINES.siegebreakerBurning) / 100;
  if (has(s, LINES.sidhebreathColdOnly)) result.minionDealNoNonCold = 1;
  result.minionSuppression = (result.minionSuppression || 0) +
    sumRolled(s, LINES.minionSuppress) / 100;
  result.minionLifeOnBlockPct = Math.max(result.minionLifeOnBlockPct || 0,
    sumRolled(s, LINES.minionBlockRecover) / 100);
  result.linkedMinionLessTakenPct = sumRolled(s, LINES.linkedMinionLessTaken) / 100;
  result.spectreDamageSharePct = (sumRolled(s, LINES.spectreDamageShare) +
    sumRolled(s, LINES.spectreDamageShareRaised)) / 100;
  result.golemBuffEffectPct = (result.golemBuffEffectPct || 0) +
    sumRolled(s, LINES.golemBuffEffect) / 100;
  const golemSpeed = sumRolled(s, LINES.golemSocketedSpeed) / 100;
  if (golemSpeed) result.golemAttackCastSpeedPct = golemSpeed;
  if (isMinionSkill)
    result.manaCostEfficiency = (result.manaCostEfficiency || 0) +
      sumRolled(s, LINES.minionCostEfficiency) / 100;
  result.raiseZombieGemLevelBonus = sumRolled(s, LINES.raiseZombieLevel);
  if (has(s, LINES.skeletonPermanent)) result.skeletonPermanent = 1;
  if (has(s, LINES.skeletonCapOne)) result.skeletonWarriorCapOne = 1;
  if (has(s, LINES.zombieNoCorpse)) result.raiseZombieNoCorpse = 1;
  if (has(s, LINES.zombieCorpse)) result.zombiesCountAsCorpses = 1;
  result.phantasmRefreshChance = sumRolled(s, LINES.refreshPhantasm) / 100;
  result.srsRefreshChance = sumRolled(s, LINES.refreshSrs) / 100;
  // Bestial minion added physical to your attacks.
  const bestial = (s.allies?.units || []).some(unit => unit.hp > 0 &&
    /beast|bestial|cat|bird|spider|crab|ursa/i.test(unit.kind || unit.family || ''));
  if (bestial) for (const e of findLines(s, LINES.bestialAdded)) {
    result.attackMin = (result.attackMin || 0) + rolled(e, 1, 0);
    result.attackMax = (result.attackMax || 0) + rolled(e, 2, 1);
  }
  // Spinehail: bow attacks sacrifice a minion for additional arrows.
  const spine = findLines(s, LINES.spinehail)[0];
  if (spine && s.equipment?.weapon?.weaponType === 'bow' &&
      (s.allies?.units || []).some(unit => unit.hp > 0 && unit.kind !== 'totem')) {
    result.spinehailArrows = Math.round(rolled(spine));
    result.additionalArrows = (result.additionalArrows || 0) +
      result.spinehailArrows;
  }
  // Phantasmal Might: 10% of Physical Damage as Extra Chaos Damage and
  // 10% increased Attack and Cast Speed per... the buff itself is one
  // stack refreshed by each phantasm (PoE Wiki: Phantasmal Might grants
  // 10% phys as extra chaos; The Black Cane grants it per phantasm but
  // the buff does not stack with itself).
  const phantasms = (s.allies?.units || [])
    .filter(unit => unit.hp > 0 && /phantasm/.test(unit.family || '')).length;
  if (phantasms > 0 && has(s, LINES.phantasmMight)) {
    result.extraPhysChaos = (result.extraPhysChaos || 0) + .1;
    result.phantasmalMight = phantasms;
  }

  // --- Aura / reservation / resistance setting ---
  if (has(s, LINES.resistInvertedElemental)) result.enemyElementalResistInverted = 1;
  if (has(s, LINES.resistInvertedChaos)) result.enemyChaosResistInverted = 1;
  if (has(s, LINES.lowestElementalResist)) result.enemyLowestElementalResist = 1;
  result.reducedElementalResistPct = sumRolled(s, LINES.reducedElementalResist) / 100;
  result.resistance = (result.resistance || 0) -
    result.reducedElementalResistPct +
    sumRolled(s, LINES.increasedElementalResist) / 100;
  result.lifeReservationEfficiencyBonus =
    sumRolled(s, LINES.lifeReservationEfficiency) / 100;
  result.kiloavaResist90Chance = sumRolled(s, LINES.kiloavaResist90) / 100;
  for (const e of findLines(s, LINES.resistSet75))
    result[e.match[1].toLowerCase() + 'ResistanceSet'] = .75;
  if (has(s, LINES.elementalResistZero)) {
    result.fireResistanceSet = 0; result.coldResistanceSet = 0;
    result.lightningResistanceSet = 0;
  }
  if (has(s, LINES.chaosResistZero)) result.chaosResistanceSet = 0;
  // Glimpse of Chaos: increased maximum pool, reduced matching resistance
  // (the reduced amount is the same roll in the original item text).
  for (const e of findLines(s, LINES.glimpseLife)) {
    result.hpPct = (result.hpPct || 0) + rolled(e) / 100;
    result.fireResistance = (result.fireResistance || 0) - rolled(e) / 100;
  }
  for (const e of findLines(s, LINES.glimpseMana)) {
    result.manaPct = (result.manaPct || 0) + rolled(e) / 100;
    result.coldResistance = (result.coldResistance || 0) - rolled(e) / 100;
  }
  for (const e of findLines(s, LINES.glimpseEs)) {
    result.energyShieldPct = (result.energyShieldPct || 0) + rolled(e) / 100;
    result.lightningResistance = (result.lightningResistance || 0) - rolled(e) / 100;
  }
  const noReserve = [];
  for (const e of findLines(s, LINES.noReservationSkill)) noReserve.push(e.match[1]);
  for (const e of findLines(s, LINES.noReservationCurseAura)) noReserve.push(e.match[1]);
  if (noReserve.length) {
    result.noReservationSkills = noReserve;
    const ids = {'Arctic Armour': 'pob-arctic-armour',
      'Temporal Rift': 'pob-temporal-rift', 'Envy': 'envy',
      'Despair': 'mechanic-curse-abyss',
      'Temporal Chains': 'mechanic-curse-chains'};
    result.noReservationSkillIds = noReserve.map(name => ids[name]).filter(Boolean);
  }
  if (has(s, LINES.heraldReservation45)) result.heraldReservation45 = 1;
  if (has(s, LINES.lightningResistNoEffect)) result.lightningResistNoEffect = 1;
  const maxResistSet = findLines(s, LINES.maxResistSet)[0];
  if (maxResistSet) result.maxResistanceSet = rolled(maxResistSet) / 100;
  if (has(s, LINES.curseAuraLifeReserve)) result.curseAuraLifeReserve = 1;
  if (has(s, LINES.curseNotRemovedDying)) result.curseCarryOnKill = 1;
  result.linkedAuraEffectPct = sumRolled(s, LINES.linkedAuraEffect) / 100;
  if (has(s, LINES.linkedAuraRange)) result.linkedAuraRange = 1;
  if (has(s, LINES.linkedAuraOnly)) result.linkedAuraOnly = 1;
  if (has(s, LINES.cannotPenetrate)) result.cannotPenetrate = 1;
  if (has(s, LINES.blessingDisabled)) result.blessingSkillsDisabled = 1;
  if (has(s, LINES.curseAuraAffectsYou)) result.curseAuraAffectsYou = 1;
  if (has(s, LINES.decayOnCurse)) result.decayOnCurse = 1;
  if (has(s, LINES.curseLimitPower))
    result.curseLimitSet = Math.max(0, s.charges?.cap?.power ?? 3);
  result.stormSecretDamage = sumRolled(s, LINES.stormSecret);
  if (has(s, LINES.stormSecretOnShock)) result.heraldThunderStormOnShock = 1;
  result.heraldThunderStormFrequencyPct =
    sumRolled(s, LINES.stormSecretFrequency) / 100;
  // Left ring slot is ring1, right is ring2 (same convention as the
  // mapped leftRing/rightRing conditions in pob-uniques).
  if (findLines(s, LINES.shavronneNoManaRegen).some(e => e.slot === 'ring2'))
    result.cannotRegenerateMana = 1;
  if (findLines(s, LINES.shavronneNoEsRecharge).some(e => e.slot === 'ring1'))
    result.cannotRechargeOrRegenerateEs = 1;
  if (findLines(s, LINES.snakepitNoChain).some(e => e.slot === 'ring1'))
    result.spellProjectilesCannotChain = 1;
  if (findLines(s, LINES.snakepitNoFork).some(e => e.slot === 'ring2'))
    result.spellProjectilesCannotFork = 1;
  if (findLines(s, LINES.profaneProxyLeft).some(e => e.slot === 'ring1'))
    result.profaneProxyLeft = 1;
  if (findLines(s, LINES.profaneProxyRight).some(e => e.slot === 'ring2'))
    result.profaneProxyRight = 1;
  result.vaalAuraEffectPct = sumRolled(s, LINES.vaalAuraEffect) / 100;
  for (const e of findLines(s, LINES.auraFromElement))
    result['auraFrom' + e.match[1] + 'Pct'] = rolled(e, 2, 0) / 100;
  if (has(s, LINES.tricksterSmile)) result.tricksterSmile = 1;
  if (s.enemy?.tricksterZeroUntil > now) result.enemyResistZero = 1;
  // Malachai's Artifice: resistance by socketed gem colour in the ring.
  for (const e of findLines(s, LINES.socketedColourResist)) {
    const colours = e.item.sockets?.colors || [];
    const want = e.match[3].toLowerCase();
    const gemmed = (e.item.sockets?.gems || []).some((gem, i) =>
      gem && colours[i] === want);
    if (gemmed)
      result[e.match[2].toLowerCase() + 'Resistance'] =
        (result[e.match[2].toLowerCase() + 'Resistance'] || 0) +
        rolled(e, 1, 0) / 100;
  }

  // --- Flasks ---
  const mage = magebloodSlots(s);
  if (mage.length) {
    result.magebloodFlasks = mage.length;
    for (const slot of mage) slot.activeUntil = Math.max(slot.activeUntil || 0, now + 60);
  }
  if (has(s, LINES.flasksNotApplyYou)) result.flasksApplyToMinionsOnly = 1;
  if (has(s, LINES.flasksToZombiesSpectres) || has(s, LINES.minionUseFlasks) ||
      has(s, LINES.linkedFlasks)) result.flasksApplyToMinions = 1;
  result.minionFlaskDurationPct = sumRolled(s, LINES.minionFlaskDuration) / 100;
  if (has(s, LINES.cantLifeFlask)) result.cantUseLifeFlasks = 1;
  if (has(s, LINES.druggery)) result.flaskLifeRecoveryToAllies = 1;
  if (has(s, LINES.quicksilverAllies) &&
      (s.flasks || []).some(slot => slot?.flask?.baseId === 'quicksilver' &&
        slot.activeUntil > now))
    result.minionMovementSpeed = (result.minionMovementSpeed || 0) + .4;
  if (has(s, LINES.cantManaFlask)) result.cantUseManaFlasks = 1;
  if (has(s, LINES.manaFlaskNoQueue)) result.manaFlaskNoQueue = 1;
  const anyFlask = s.flaskHealing > 0 || s.manaFlask?.remaining > 0 ||
    (s.flasks || []).some(slot => slot?.flask && slot.activeUntil > now);
  if (!anyFlask && has(s, LINES.accelerationNoFlask)) {
    // Acceleration Shrine buff (same pool values as ascendancy shrines),
    // scaled by shrine effect lines.
    const scale = 1 + (result.shrineEffectPct || 0);
    result.actionSpeedPct = (result.actionSpeedPct || 0) + .5 * scale;
    result.projectileSpeedPct = (result.projectileSpeedPct || 0) + .8 * scale;
    result.accelerationShrine = 1;
  }
  for (const e of findLines(s, LINES.lesserShrine)) {
    // Lesser shrine buffs are half the regular shrine values.
    if (e.match[1] === 'Brutal') result.damagePct = (result.damagePct || 0) + .25;
    else {
      result.hpPct = (result.hpPct || 0) + .2;
      result.areaOfEffectPct = (result.areaOfEffectPct || 0) + .2;
    }
  }
  if (s.manaFlask?.remaining > 0 && has(s, LINES.arcaneSurgeManaFlask))
    s.arcaneSurgeUntil = Math.max(s.arcaneSurgeUntil || 0, now + .3);
  // Khatal's Geyser: flask-effect modifiers also scale Arcane Surge.
  const khatal = findLines(s, LINES.arcaneSurgeFlaskValue)[0];
  if (khatal && has(s, LINES.flaskEffectArcane))
    result.arcaneSurgeEffectPct = (result.arcaneSurgeEffectPct || 0) +
      (result.flaskEffectPct || 0) * rolled(khatal) / 100;

  // --- Warcry ---
  result.exertedAttackDamage = (result.exertedAttackDamage || 0) +
    sumRolled(s, LINES.exertedDamage) / 100;
  const cdSet = findLines(s, LINES.warcryCooldownSet)[0];
  if (cdSet) result.warcryCooldownSet = Number(cdSet.match[1]);
  if (has(s, LINES.warcryInfinitePower)) result.warcryInfinitePower = 1;
  // Echoes of Creation: socketed warcries gain +1 cooldown use.
  // That is a stored-use grant, not an extra exert; the engine adds
  // it to the cooldown-use capacity only for cries socketed in the
  // helmet, while extraExerts stays the tree/unique exert grant.
  result.warcryCooldownUse = (result.warcryCooldownUse || 0) +
    sumRolled(s, LINES.warcryCooldownUse);
  if (has(s, LINES.warcrySacrifice)) result.warcryExertSacrificePct = .15;
  // warcryAreaPct arrives via the text channel (B13a); the scoped-range
  // fold in calculateStats consumes it while a warcry is in use.
  if (has(s, LINES.warcryIgnoreCooldown)) result.warcryIgnoreCooldown = 1;
  result.warcryLifeCostPct = sumRolled(s, LINES.warcryLifeCost) / 100;
  if (has(s, LINES.exertedInstantLeech)) result.exertedInstantLeech = 1;

  // --- Totems ---
  if (has(s, LINES.totemCapTwo)) result.totemSameTypeCap = 2;
  result.totemDurationPct = sumRolled(s, LINES.totemDuration) / 100;
  result.totemAreaPct = sumRolled(s, LINES.totemArea) / 100;
  result.totemLeechPct = sumRolled(s, LINES.totemLeech) / 100;
  const spectral = findLines(s, LINES.spectralTotemCap)[0];
  if (spectral) result.totemLimit = (result.totemLimit || 0) +
    Math.max(0, Math.round(rolled(spectral)) - 1);
  result.totemDamageSharePct = sumRolled(s, LINES.totemDamageShare) / 100;

  // --- Curses ---
  if (has(s, LINES.hexproofPierce)) {
    for (const id of Object.values(HEX_IDS)) result[`hexproofPierce:${id}`] = 1;
  }
  if (has(s, LINES.hexproofMagicRing) &&
      s.equipment?.ring2?.rarity === 'magic') result.curseImmune = 1;
  if (u.curseImmuneUntil > now) result.curseImmune = 1;
  if (result.curseImmuneRageThreshold &&
      (s.rage?.value || 0) >= result.curseImmuneRageThreshold)
    result.curseImmune = 1;
  if (has(s, LINES.cannotCastSocketedHex)) result.cannotCastSocketedHex = 1;
  if (has(s, LINES.hexReflectedYou)) result.hexReflectedToYou = 1;
  result.hexAreaLessPct = sumRolled(s, LINES.hexAreaLess) / 100;
  // Player curses fold.
  const curseScale = Math.max(0, (1 -
    Math.min(1, result.reducedCurseEffectOnPlayerPct || 0)) *
    (1 + (result.curseEffectOnPlayerPct || 0)));
  for (const [id, entry] of Object.entries(u.playerCurses)) {
    if (entry.until <= now) continue;
    const scale = entry.scale * curseScale;
    if (id === 'pob-enfeeble') {
      const less = Math.min(.9,
        -playerCurseValue(id, 'enfeeble_damage_+%_final', entry.level) * scale / 100);
      result.damagePct = (result.damagePct || 0) - less;
      result.playerEnfeebled = less;
    } else if (id === 'mechanic-curse-chains') {
      const less = Math.min(.75,
        -playerCurseValue(id, 'temporal_chains_action_speed_+%_final', entry.level) *
        scale / 100);
      result.actionSpeedPct = (result.actionSpeedPct || 0) - less;
    } else if (id === 'pob-vulnerability') {
      result.physicalDamageTakenPct = (result.physicalDamageTakenPct || 0) +
        playerCurseValue(id, 'physical_damage_taken_+%', entry.level) * scale / 100;
    } else if (id === 'mechanic-curse-frailty') {
      const down = -playerCurseValue(id, 'base_resist_all_elements_%', entry.level) *
        scale / 100;
      result.fireResistance = (result.fireResistance || 0) - down;
      result.coldResistance = (result.coldResistance || 0) - down;
      result.lightningResistance = (result.lightningResistance || 0) - down;
    } else if (id === 'pob-flammability') {
      result.fireResistance = (result.fireResistance || 0) +
        playerCurseValue(id, 'base_fire_damage_resistance_%', entry.level) * scale / 100;
    } else if (id === 'pob-frostbite') {
      result.coldResistance = (result.coldResistance || 0) +
        playerCurseValue(id, 'base_cold_damage_resistance_%', entry.level) * scale / 100;
    } else if (id === 'pob-conductivity') {
      result.lightningResistance = (result.lightningResistance || 0) +
        playerCurseValue(id, 'base_lightning_damage_resistance_%', entry.level) * scale / 100;
    } else if (id === 'mechanic-curse-abyss') {
      result.chaosResistance = (result.chaosResistance || 0) +
        playerCurseValue(id, 'base_chaos_damage_resistance_%', entry.level) * scale / 100;
    } else if (id === 'pob-punishment') {
      result.playerPunished = playerCurseValue(id,
        'damage_taken_+%_on_low_life', entry.level) * scale / 100;
    }
  }
  // Coward's Chains / Legacy: permanently cursed with Vulnerability,
  // folded at the curse gem's level-1 value like other player curses
  // (reduced curse effect on you applies; curse immunity removes it).
  if (result.selfCurseVulnerability && !result.curseImmune) {
    result.physicalDamageTakenPct = (result.physicalDamageTakenPct || 0) +
      playerCurseValue('pob-vulnerability', 'physical_damage_taken_+%') *
      curseScale / 100;
    result.selfCursedVulnerability = 1;
  }
  result.playerCurseCount = playerCurseCount(s) +
    (result.selfCursedVulnerability ? 1 : 0);
  // Self-Flagellation (jewel channel): damage per curse on you.
  if (result.damagePerPlayerCursePct)
    result.damagePct = (result.damagePct || 0) +
      result.damagePerPlayerCursePct * result.playerCurseCount;

  // --- Block / evade / suppress / ward ---
  if (has(s, LINES.blockLucky)) result.blockLucky = 1;
  if (has(s, LINES.blockUnlucky)) result.blockLucky = -1;
  if (has(s, LINES.spellBlockUnlucky)) result.spellBlockLucky = -1;
  if (has(s, LINES.cannotBlock)) { result.block = 0; result.spellBlock = 0;
    result.cannotBlock = 1; }
  if (has(s, LINES.cannotEvade)) result.cannotEvade = 1;
  result.blockedDamageTakenPct = sumRolled(s, LINES.blockedDamageTaken) / 100;
  if (result.blockedDamageTakenPct)
    result.blockEffect = Math.max(result.blockEffect || 0, result.blockedDamageTakenPct);
  if (has(s, LINES.blockedNoBypassEs)) result.blockedNoBypassEs = 1;
  if (has(s, LINES.unblockedBypassEs)) result.unblockedBypassEs = 1;
  result.fleeOnBlockChance = sumRolled(s, LINES.fleeOnBlock) / 100;
  if (tags.includes('引导'))
    result.suppression = (result.suppression || 0) +
      (sumRolled(s, LINES.suppressChannellingPct) ||
       sumRolled(s, LINES.suppressChannelling)) / 100;
  const cursed = playerCurseCount(s) > 0;
  if (!cursed) result.block = (result.block || 0) +
    sumRolled(s, LINES.blockNotCursed) / 100;
  if (cursed) result.spellBlock = (result.spellBlock || 0) +
    sumRolled(s, LINES.spellBlockCursed) / 100;
  // User decision 2026-12-27: consecrated-ground item bonuses always on.
  result.block = (result.block || 0) +
    sumRolled(s, LINES.blockConsecrated) / 100;
  result.wardRestorationPct = sumRolled(s, LINES.wardFaster) / 100 -
    sumRolled(s, LINES.wardSlower) / 100;
  if (has(s, LINES.esToWard)) result.esIncreasesToWard = 1;
  result.wardBypassPct = sumRolled(s, LINES.wardBypass) / 100;
  if (has(s, LINES.suppressNoStun)) result.suppressNoStun = 1;
  if (has(s, LINES.adrenalineWardBreak)) result.adrenalineOnWardBreak = 1;
  result.suppressBypassEsPct = sumRolled(s, LINES.suppressBypassEs) / 100;
  result.suppressRecoupEsPct = sumRolled(s, LINES.suppressRecoupEs) / 100;

  // --- Crit ---
  if (has(s, LINES.cannotLeechCrit)) result.cannotLeechFromCrits = 1;
  if (skill?.effects?.fork || result.forkAdditionalProjectileChance)
    result.critChancePct = (result.critChancePct || 0) +
      sumRolled(s, LINES.forkCrit) / 100;
  const cap = findLines(s, LINES.critChanceCap)[0];
  if (cap) result.critChanceCap = Number(cap.match[1]) / 100;
  if (result.avatarOfFire || result.physToFire >= 1)
    result.critChancePct = (result.critChancePct || 0) +
      sumRolled(s, LINES.avatarCrit) / 100;
  if (!(result.aegisPools?.physical > 0) && has(s, LINES.aegisCrit))
    result.critChancePct = (result.critChancePct || 0) +
      sumRolled(s, LINES.aegisCrit) / 100;
  if (tags.includes('近战'))
    result.critMulti = (result.critMulti || 0) +
      sumRolled(s, LINES.meleeCritMulti) / 100;
  if (has(s, LINES.cannotCritAttacks) && isAttack) result.noCrit = 1;
  const multiSet = findLines(s, LINES.critMultiSet)[0];
  if (multiSet) result.critMultiSet = Number(multiSet.match[1]) / 100;
  result.critChanceLessPct = sumRolled(s, LINES.critChanceLess) / 100;
  if (has(s, LINES.critCulling)) result.critCullingStrike = .1;
  if (has(s, LINES.lightningLuckyNonCrit)) result.lightningLuckyNonCrit = 1;
  result.rarityCritKillPct = sumRolled(s, LINES.rarityCritKill) / 100;
  if (has(s, LINES.unnerveCrit)) result.unnerveOnCrit = 1;
  // Bound Fate's "Hits against you are always Critical Strikes" is one
  // rotation phase, folded in uniqueSystemsFinalStats (B13a).
  if (u.nextAttackCritUntil > now) result.nextAttackAlwaysCrit = 1;

  // --- Special states ---
  const stolen = stolenEffects(s);
  if (u.stolen.some(entry => entry.until > now)) {
    result.damagePct = (result.damagePct || 0) + stolen.damagePct;
    result.attackSpeed = (result.attackSpeed || 0) + stolen.speedPct;
    result.castSpeed = (result.castSpeed || 0) + stolen.speedPct;
    result.movementSpeed = (result.movementSpeed || 0) + stolen.speedPct;
    result.lifeRegenPct = (result.lifeRegenPct || 0) + stolen.regenPct;
    result.lifeLeech = (result.lifeLeech || 0) + stolen.leech;
    result.critChance = (result.critChance || 0) + stolen.critChance;
    result.block = (result.block || 0) + stolen.block;
    result.physicalReduction = (result.physicalReduction || 0) +
      stolen.physicalReduction;
    result.evasionRatingPct = (result.evasionRatingPct || 0) +
      stolen.evasionPct;
    result.additionalProjectiles = (result.additionalProjectiles || 0) +
      stolen.projectiles;
    result.fireResistance = (result.fireResistance || 0) + stolen.resist.fire;
    result.coldResistance = (result.coldResistance || 0) + stolen.resist.cold;
    result.lightningResistance = (result.lightningResistance || 0) +
      stolen.resist.lightning;
    result.chaosResistance = (result.chaosResistance || 0) + stolen.resist.chaos;
    if (stolen.stunImmune) result.cannotBeStunned = 1;
    if (stolen.hexproof) result.curseImmune = 1;
    if (stolen.reflect) result.stolenReflectPct = stolen.reflect;
    if (stolen.berserk && s.playerHp <= (result.fullLife || s.playerHp) * .5)
      result.damagePct = (result.damagePct || 0) + .3;
    result.stolenModCount = u.stolen
      .filter(entry => entry.until > now)
      .reduce((n, entry) => n + entry.mods.length, 0);
  }
  if (s.enemy?.rarity === 'rare' || s.enemy?.isBoss)
    result.damagePct = (result.damagePct || 0) +
      sumRolled(s, LINES.damageVsRare) / 100;
  if (s.enemy?.rarity === 'magic')
    result.damagePct = (result.damagePct || 0) +
      sumRolled(s, LINES.damageVsMagic) / 100;
  // Doppelganger Guise: Insane while Unhinge buff is up, Sane otherwise.
  const insane = (s.uniqueSkillState?.buffs?.['Unhinge'] || 0) > now;
  if (has(s, LINES.insaneCrit) || has(s, LINES.saneLessTaken)) {
    result.insane = insane ? 1 : 0;
    if (insane) {
      result.critMorePct = (result.critMorePct || 0) +
        sumRolled(s, LINES.insaneCrit) / 100;
      if (has(s, LINES.insaneDestroy)) result.destroyOnKill = 1;
    } else {
      result.saneLessPhysChaosPct = sumRolled(s, LINES.saneLessTaken) / 100;
    }
  }
  // Annihilation's Approach: Flame-Touched while Approaching Flames is up.
  const flameTouched = (s.uniqueSkillState?.buffs?.['Approaching Flames'] || 0) > now;
  if (flameTouched && has(s, LINES.flameTouchedDegen)) {
    result.flameTouched = 1;
    if (!u.flameTouchedWas && has(s, LINES.adrenalineFlame))
      result.flameTouchedAdrenaline = 1;
  }
  u.flameTouchedWas = flameTouched;
  if (has(s, LINES.scornflux) && s.arcaneSurgeUntil > now)
    result.movementSpeed = (result.movementSpeed || 0) +
      .1 * (1 + (result.arcaneSurgeEffectPct || 0));
  if (has(s, LINES.willowgiftFortify)) result.fortifyNoInherentLess = 1;
  // Fragile Regrowth (jewel): regen per stack.
  if (u.fragileStacks > 0 && result.fragileRegrowthRegenPct)
    result.lifeRegenPct = (result.lifeRegenPct || 0) +
      result.fragileRegrowthRegenPct * u.fragileStacks;
  if (anyFlask && isAttack)
    result.elementalPct = (result.elementalPct || 0) +
      sumRolled(s, LINES.prismweave) / 100;
  if (has(s, LINES.devourerCharges)) result.minionChargesAsYours = 1;
  if (has(s, LINES.manaRecoveryAsLife)) result.manaFlaskRecoveryAsLife = 1;
  // The Gull: lesser shrine buff (half the regular shrine values),
  // rotating through the pool while the triggered buff is up.
  if ((s.uniqueSkillState?.buffs?.['Create Lesser Shrine'] || 0) > now) {
    const pool = ['acceleration', 'brutal', 'diamond', 'divine',
      'massive', 'resistance'];
    const kind = pool[Math.floor(now / 10) % pool.length];
    result.lesserShrineKind = kind;
    if (kind === 'acceleration') result.actionSpeedPct = (result.actionSpeedPct || 0) + .25;
    if (kind === 'brutal') result.damagePct = (result.damagePct || 0) + .25;
    if (kind === 'diamond') result.critChance = (result.critChance || 0) + .5;
    if (kind === 'divine') result.hpPct = (result.hpPct || 0) + .25;
    if (kind === 'massive') { result.hpPct = (result.hpPct || 0) + .2;
      result.areaOfEffectPct = (result.areaOfEffectPct || 0) + .2; }
    if (kind === 'resistance') result.resistance = (result.resistance || 0) + .1;
  }
  // --- 2026-12-27 spatial / enemy-source / flask-focus / misc batch ---
  // Pack abstraction weights (documented in the清单): pierce/chain/
  // fork/split target = .2 pack extra each (same as support chain/fork
  // weights), full splash to surrounding = .5, shares scale linearly.
  // Bosses are single: packExtra never applies to them (reconcilePack),
  // return/flee/focus etc. settle on the single target directly.
  {
    let packExtra = 0;
    const units = (s.allies?.units || []).filter(u => u.hp > 0);
    const phasing = Boolean(result.phasing || s.phasingUntil > now);
    // Balefire: beam length only extends pack coverage for Scorching Ray.
    result.scorchingRayBeamLengthPct = sumRolled(s, LINES.balefireBeam) / 100;
    if (result.scorchingRayBeamLengthPct && skill?.id === 'pob-scorching-ray')
      packExtra += result.scorchingRayBeamLengthPct * .5;
    // Reach of the Council: four firing-point rows, 1/4 of arrows each.
    if (has(s, LINES.reachPierce)) packExtra += .2 / 4;
    if (has(s, LINES.reachFork)) packExtra += .2 / 4;
    if (has(s, LINES.reachReturn))
      result.projectileReturnChance = (result.projectileReturnChance || 0) + .25;
    packExtra += sumRolled(s, LINES.reachChain) * .2 / 4;
    // Ailment spread to the pack: while the main enemy carries the
    // ailment, pack members share it (shock: extra pack damage equal
    // to half the shock magnitude; freeze: frozen members clear at
    // .25 pack extra).
    if (has(s, LINES.shockSpread) && s.enemy?.shockTime > 0)
      packExtra += (s.enemy.shock || 0) * .5;
    if (has(s, LINES.freezeSpread) && s.enemy?.frozen > 0)
      packExtra += .25;
    result.shockSpread = has(s, LINES.shockSpread) ? 1 : 0;
    result.freezeSpread = has(s, LINES.freezeSpread) ? 1 : 0;
    // Splash fragments complete their main lines: SRS fire-only splash
    // (full), animated/manifested splash (50% less line already on the
    // item), Meginord melee-strike splash (full, strike skills only).
    if (has(s, LINES.srsSplashFragment) &&
        units.some(u => /raging-spirit/.test(u.family || '')))
      packExtra += .5;
    if (has(s, LINES.chainsSplashFragment) &&
        units.some(u => /animate|manifested|dancing/.test(u.family || '')))
      packExtra += .25;
    if (has(s, LINES.meginordSplash) && tags.includes('打击') &&
        tags.includes('近战'))
      packExtra += .5;
    if (has(s, LINES.warriorLegacy) && tags.includes('打击'))
      packExtra += .5;
    if (has(s, LINES.astralNova) && tags.includes('新星'))
      packExtra += .25;
    // Phasing projectile topology.
    if (phasing) {
      packExtra += sumRolled(s, LINES.voidwalkerPierce) * .2;
      packExtra += sumRolled(s, LINES.replicaVoidwalkerChain) * .2;
      result.avoidProjectilesWhilePhasingChance =
        sumRolled(s, LINES.voidwalkerAvoid) / 100;
    }
    result.packExtraMultiplier = (result.packExtraMultiplier || 0) + packExtra;
    // Single-target / state channels.
    if (has(s, LINES.fledglingClose)) result.projectileCloseRangeNoCollide = 1;
    if (has(s, LINES.lightRadiusEs)) result.lightRadiusFromEs = 1;
    result.impaleReflectChance = sumRolled(s, LINES.impaleReflect) / 100;
    result.sapInChillingAreaChance = sumRolled(s, LINES.algorSap) / 100;
    if (has(s, LINES.vineNearby)) result.vineNearbyStationary = 1;
    if (has(s, LINES.vinePoison)) result.poisonAllDamageVsVined = 1;
    result.fleeOnHitChance = sumRolled(s, LINES.fleeOnHit) / 100;
    if (has(s, LINES.whispers)) result.minionWhispersOnCrit = 1;
    if (has(s, LINES.minionsAggressive)) result.minionsAggressive = 1;
    // Enemy-source taken modifiers (defense.mjs settles by source tag).
    result.ghostDamageTakenPct = sumRolled(s, LINES.ghostDamageTaken) / 100;
    result.flatPhysicalTakenFromProjectiles =
      sumRolled(s, LINES.flatProjTaken) +
      findLines(s, LINES.flatProjTakenRolled)
        .reduce((sum, e) => sum + Math.abs(rolled(e)), 0);
    result.armourVsProjectilesPct =
      sumRolled(s, LINES.armourVsProjectiles) / 100;
    result.flatPhysicalTakenFromAnimals =
      findLines(s, LINES.flatAnimalTaken)
        .reduce((sum, e) => sum + Math.abs(rolled(e)), 0);
    result.markedTargetDamageSharePct = sumRolled(s, LINES.markedShare) / 100;
    // Offering / flask / focus.
    if (has(s, LINES.offeringEachType)) result.offeringEachType = 1;
    result.minionFlaskChargesLessPct =
      sumRolled(s, LINES.minionFlaskChargesLess) / 100;
    if (has(s, LINES.hyperboreusChill)) result.focusChillNearby = 1;
    if (has(s, LINES.focusCritLucky)) result.focusCritLucky = 1;
    if (result.focusChillNearby || result.focusCritLucky ||
        result.focusCooldownRecoveryPct)
      result.hasFocusSkill = 1;
    result.focused = s.focusedUntil > now ? 1 : 0;
    if (result.focused && result.focusCritLucky) result.critLucky = 1;
    // Misc.
    if (has(s, LINES.brinerotSurge)) result.warcryArcaneSurge = 1;
    result.allyRecoverOnDeathPct = sumRolled(s, LINES.maligaroRecover) / 100;
    if (has(s, LINES.furyValveA) && has(s, LINES.furyValveB))
      result.furyValveSplit = 1;
  }
  result.uniqueSystemsSignature = uniqueSystemsSignature(s);
  return result;
}

// Late fold: after passives/jewels/flasks/auras, before life/damage
// aggregation completes. Scourge/Rigwald read the finished minion pools;
// Circle of X reads active heralds; Enmity/Eternal Damnation read
// uncapped resistances.
export function uniqueSystemsLateStats(s, skill, result, phase = 'early') {
  const scourge = findLines(s, LINES.scourgeMinionDamageYou)[0];
  if (scourge)
    result.damagePct = (result.damagePct || 0) +
      (result.minionPct || 0) * rolled(scourge) / 100;
  const rigwald = findLines(s, LINES.rigwaldMinionLifeYou)[0];
  if (rigwald)
    result.hpPct = (result.hpPct || 0) +
      (result.minionLifePct || 0) * rolled(rigwald) / 100;
  const baron = has(s, LINES.baronStrength);
  if (baron) {
    // Minions gain half your Strength: strength grants minions life and
    // melee physical damage at the player rates (5 life / 10 strength
    // scaled to the minion life pool, 2% melee physical per 10).
    const shared = (result.strength || 0) / 2;
    result.minionStrengthShared = shared;
    result.minionPct = (result.minionPct || 0) + shared * .002;
    result.minionLifeFlat = (result.minionLifeFlat || 0) + shared / 2;
  }
  if (has(s, LINES.formlessMinionLife)) {
    const uncappedFire = (result.resistance || 0) +
      (result.fireLightningRes || 0) + (result.fireResistance || 0);
    const cap = (result.resistCap ?? .75) + (result.maxFireResistance || 0);
    result.minionLifePct = (result.minionLifePct || 0) +
      Math.max(0, uncappedFire - cap);
  }
  if (has(s, LINES.minionResYours)) {
    const share = sumRolled(s, LINES.minionResYours) / 100;
    result.minionResistance = (result.minionResistance || 0) +
      share * Math.max(result.fireResistance || 0,
        result.coldResistance || 0, result.lightningResistance || 0);
    result.minionChaosResistance = (result.minionChaosResistance || 0) +
      share * (result.chaosResistance || 0);
  }
  // ES increases apply to Ward instead (Faithguard): move the increased
  // ES pool into wardPct before barrierMax is computed from it. The
  // engine calls this before energyShield scaling.
  if (result.esIncreasesToWard) {
    result.wardPct = (result.wardPct || 0) + (result.energyShieldPct || 0);
    result.energyShieldPct = 0;
    result.ward = (result.ward || 0) + (result.energyShield || 0);
    result.energyShield = 0;
  }
  // --- B13a restrictions / conversions (early only: the engine calls
  // this fold twice, and these are additive cancellations/conversions
  // that must not run again on the late pass) ---
  if (phase === 'early') {
    // Mask of the Stitched Demon / The Brass Dome: cancel the inherent
    // attribute bonuses exactly where the engine is about to add them
    // (maxHp += floor(str/2); maxMana from floor(int/2) inside its
    // formula, cancelled via bonusMana).
    if (result.strengthNoLifeBonus)
      result.maxHp -= Math.floor((result.strength || 0) / 2);
    if (result.intelligenceNoManaBonus)
      result.bonusMana = (result.bonusMana || 0) -
        Math.floor((result.intelligence || 0) / 2);
    // Crown of the Inward Eye transfigurations: increases to the named
    // pool also apply to damage at 30% of their value.
    if (result.transfigurationSoul)
      result.spellDamagePct = (result.spellDamagePct || 0) +
        .3 * (result.energyShieldPct || 0);
    if (result.transfigurationBody)
      result.attackPct = (result.attackPct || 0) + .3 * (result.hpPct || 0);
    if (result.transfigurationMind)
      result.spellDamagePct = (result.spellDamagePct || 0) +
        .3 * (result.manaPct || 0);
    // Legacy of Fury: nearby enemies are Scorched (base scorch magnitude
    // -10% elemental resistance, scaled by scorch effect, capped -30%).
    if (result.nearbyEnemiesScorched)
      result.enemyResistDown = (result.enemyResistDown || 0) +
        Math.min(.3, .1 * (1 + (result.scorchEffectPct || 0)));
    // Defences set to zero before their scaling multiplies run.
    if (result.defencesZero) {
      result.armor = 0; result.evasionRating = 0; result.energyShield = 0;
    }
    if (result.armourAndEsZero) { result.armor = 0; result.energyShield = 0; }
    // Xoph's Inception: arrows deal added fire for each pierce. In the
    // pack model an arrow pierces through pack members up to its pierce
    // count; burning enemies are always pierced (adjacent line), so a
    // burning pack lets the arrow pierce every other member.
    if (result.xophPierceFireMin && skill?.tags?.includes('攻击')
        && s.equipment?.weapon?.weaponType === 'bow' && s.enemy?.hp > 0) {
      const burning = s.enemy.ailments?.some(a =>
        a.kind === 'ignite' && a.remaining > 0);
      const capacity = burning ? Infinity
        : (result.additionalPierce || 0);
      const pierces = Math.min(Math.max(0, (s.enemy.packSize || 1) - 1),
        capacity);
      if (pierces > 0) {
        result.attackFireMin = (result.attackFireMin || 0)
          + result.xophPierceFireMin * pierces;
        result.attackFireMax = (result.attackFireMax || 0)
          + result.xophPierceFireMax * pierces;
        result.xophPierces = pierces;
      }
    }
    return result;
  }
  // --- B13a late fold (after applyAuras) ---
  // Midnight Bargain: reserves a share of life/mana on top of auras.
  if (result.reservesLifePct)
    result.lifeReservedPct = Math.min(.95,
      (result.lifeReservedPct || 0) + result.reservesLifePct);
  if (result.reservesManaPct && result.maxMana)
    result.manaCap = Math.max(0, (result.manaCap || 0) -
      Math.ceil(result.maxMana * result.reservesManaPct - 1e-9));
  // Ichimonji: your aura buffs do not affect allies (allyAura pool is
  // what minions read); allies' aura buffs have no channel to the
  // player in this model, so that half is vacuously satisfied.
  if (result.yourAuraBuffsDoNotAffectAllies && result.allyAura)
    for (const key of Object.keys(result.allyAura)) result.allyAura[key] = 0;
  if (result.defencesZero) {
    result.armor = 0; result.evasionRating = 0; result.energyShield = 0;
  }
  if (result.armourAndEsZero) { result.armor = 0; result.energyShield = 0; }
  const heralds = result.activeHeralds || [];
  if (heralds.includes('pob-herald-of-thunder')) {
    result.lightningPct = (result.lightningPct || 0) +
      sumRolled(s, LINES.heraldThunderDamage) / 100;
    result.lightningResistance = (result.lightningResistance || 0) +
      sumRolled(s, LINES.heraldThunderLightningResist) / 100;
  }
  if (heralds.includes('pob-herald-of-ice'))
    result.coldResistance = (result.coldResistance || 0) +
      sumRolled(s, LINES.heraldIceColdResist) / 100;
  if (heralds.includes('pob-herald-of-purity'))
    result.physicalReduction = (result.physicalReduction || 0) +
      sumRolled(s, LINES.heraldPurityPhys) / 100;
  if (heralds.includes('pob-herald-of-agony'))
    result.chaosResistance = (result.chaosResistance || 0) +
      sumRolled(s, LINES.heraldAgonyChaosResist) / 100;
  if (has(s, LINES.enmityPenetrate)) {
    const uncappedFire = (result.resistance || 0) +
      (result.fireLightningRes || 0) + (result.fireResistance || 0);
    const cap = (result.resistCap ?? .75) + (result.maxFireResistance || 0);
    result.firePenetration = (result.firePenetration || 0) +
      Math.min(2, Math.max(0, uncappedFire - cap));
  }
  if (has(s, LINES.eternalDamnation))
    result.elementalHitTakenLessPct = 1 -
      (1 - (result.elementalHitTakenLessPct || 0)) *
      (1 - Math.max(0, Math.min(1, result.chaosResistance || 0)) / 2);
  if (heralds.includes('pob-herald-of-ash'))
    result.fireResistance = (result.fireResistance || 0) +
      sumRolled(s, LINES.heraldAshFireResist) / 100;
  // B13b late folds.
  if ((result.strength || 0) > (result.intelligence || 0))
    result.dexterity = Math.round((result.dexterity || 0) *
      (1 + sumRolled(s, LINES.fractalDex) / 100));
  {
    const within = findLines(s, LINES.scalesJustice)[0];
    if (within && Math.abs((result.fullLife || result.maxHp || 0) -
        (result.maxMana || 0)) <= Number(within.match[1]))
      result.igniteAvoidance = 1;
    const withinShock = findLines(s, LINES.scalesJusticeShock)[0];
    if (withinShock && Math.abs((result.fullLife || result.maxHp || 0) -
        (result.maxMana || 0)) <= Number(withinShock.match[1]))
      result.shockAvoidance = 1;
  }
  // Everlasting Sacrifice buff window: +5% to all maximum resistances.
  if (s.everlastingSacrificeUntil > s.elapsed) {
    result.maxFireResistance = (result.maxFireResistance || 0) + .05;
    result.maxColdResistance = (result.maxColdResistance || 0) + .05;
    result.maxLightningResistance =
      (result.maxLightningResistance || 0) + .05;
    result.maxChaosResistance = (result.maxChaosResistance || 0) + .05;
  }
  if (result.divineFlesh) {
    result.maxChaosResistance = (result.maxChaosResistance || 0) + .05;
    for (const type of ['fire', 'cold', 'lightning'])
      result[type + 'TakenAsChaos'] =
        (result[type + 'TakenAsChaos'] || 0) + .5;
  }
  if (result.corruptedSoul) {
    result.barrierMax = (result.barrierMax || 0) +
      Math.round((result.fullLife || result.maxHp || 0) * .2);
    result.nonChaosBypassEsPct =
      Math.max(result.nonChaosBypassEsPct || 0, .5);
  }
  if (skill?.tags?.includes('攻击'))
    for (const entry of findLines(s, LINES.mindCouncilLightning)) {
      const amount = (result.maxMana || 0) * Number(entry.match[1]) / 100;
      result.lightningMin = (result.lightningMin || 0) + amount;
      result.lightningMax = (result.lightningMax || 0) + amount;
    }
  if (skill?.tags?.includes('法术'))
    for (const entry of findLines(s, LINES.burdenShadows)) {
      const amount = (result.fullLife || result.maxHp || 0) *
        rolled(entry) / 100;
      result.chaosMin = (result.chaosMin || 0) + amount;
      result.chaosMax = (result.chaosMax || 0) + amount;
    }
  if (!(s.physicalAegis > 0)) {
    const speed = sumRolled(s, LINES.ghastlyAegis) / 100;
    if (speed) { result.attackSpeed += speed; result.castSpeed += speed; }
  }
  {
    const per = sumRolled(s, LINES.bloodseekerCap) / 100;
    if (per) result.lifeLeechCapPct = (result.lifeLeechCapPct || 0) +
      per * Math.floor((result.lifeReservedPct || 0) / .05);
  }
  if (result.cannotPenetrate) {
    result.elementalPenetration = 0;
    result.firePenetration = 0; result.coldPenetration = 0;
    result.lightningPenetration = 0; result.chaosPenetration = 0;
    result.ignoreFireResistance = 0; result.ignoreColdResistance = 0;
    result.ignoreLightningResistance = 0; result.ignoreChaosResistance = 0;
  }
  return result;
}

// Final fold: after block/resistance/crit aggregation in the engine.
export function uniqueSystemsFinalStats(s, skill, result) {
  const lucky = (p, sign) => sign > 0 ? 1 - (1 - p) * (1 - p)
    : sign < 0 ? p * p : p;
  if (result.blockLucky) result.block = Math.min(Math.min(.9, .75 + (result.maxBlock || 0)), lucky(result.block || 0, result.blockLucky));
  if (result.spellBlockLucky)
    result.spellBlock = Math.min(Math.min(.9, .75 + (result.maxSpellBlock || 0)), lucky(result.spellBlock || 0, result.spellBlockLucky));
  // Projectile-attack block (explicit suffix): additional chance only
  // against projectile attacks, capped by the attack block cap
  // (Versatile Combatant lowers that cap, as in the engine fold).
  const projectileBlockCap = Math.min(.9,
    .75 + (result.maxBlock || 0) - (result.versatileCombatant ? .25 : 0));
  result.projectileBlockChance = Math.min(projectileBlockCap,
    (result.block || 0) + (result.projectileBlock || 0) * (result.glancingBlows ? 2 : 1));
  if (result.blockLucky)
    result.projectileBlockChance = Math.min(projectileBlockCap,
      lucky(result.projectileBlockChance, result.blockLucky));
  if (result.cannotBlock) { result.block = 0; result.spellBlock = 0; result.projectileBlockChance = 0; }
  if (result.cannotEvade) result.evasion = 0;
  // Resistance setting overrides the capped values.
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const set = result[type + 'ResistanceSet'];
    if (set !== undefined) result[type + 'Resistance'] = set;
  }
  if (result.maxResistanceSet !== undefined) {
    const cap = result.maxResistanceSet;
    for (const type of ['fire', 'cold', 'lightning', 'chaos'])
      result[type + 'Resistance'] = Math.min(result[type + 'Resistance'] || 0, cap);
    result.maxFireResistance = cap - .75;
    result.maxColdResistance = cap - .75;
    result.maxLightningResistance = cap - .75;
    result.maxChaosResistance = cap - .75;
  }
  if (result.lightningResistNoEffect) result.lightningResistanceTaken = 0;
  if (result.reducedElementalResistPct && result.uncappedResistances) {
    // Annihilating Light: reduced resistances can go below zero.
    for (const type of ['fire', 'cold', 'lightning'])
      if (result.uncappedResistances[type] < 0)
        result[type + 'Resistance'] = result.uncappedResistances[type];
  }
  // Fury Valve: modifiers to number of Projectiles instead apply to
  // the number of targets Projectiles Split towards. The projectile
  // count (including arrows and socketed extra projectiles) is removed
  // from the single-target hit count and converted to split targets at
  // the .2 pack weight per target.
  if (result.furyValveSplit) {
    // socketedExtraProjectiles is already folded into
    // additionalProjectiles by calculateStats before this final fold.
    const converted = Math.max(0, result.additionalProjectiles || 0) +
      Math.max(0, result.additionalArrows || 0);
    result.splitTargets = (result.splitTargets || 0) + converted;
    result.packExtraMultiplier =
      (result.packExtraMultiplier || 0) + converted * .2;
    result.additionalProjectiles = 0;
    result.additionalArrows = 0;
    result.socketedExtraProjectiles = 0;
  }
  // Crit setting / caps / less / more.
  if (result.critMultiSet !== undefined) result.critMulti = result.critMultiSet;
  if (result.critChanceLessPct)
    result.critChance *= 1 - result.critChanceLessPct;
  if (result.critMorePct) result.critChance *= 1 + result.critMorePct;
  if (result.critChanceCap !== undefined)
    result.critChance = Math.min(result.critChance, result.critChanceCap);
  if (result.noCrit) result.critChance = 0;
  // --- B13a final restrictions ---
  if (result.physicalReductionZero) {
    result.physicalReduction = 0;
    result.armor = 0; // armour's reduction is part of the zeroed stat
  }
  if (result.defencesZero || result.armourAndEsZero) {
    result.armor = 0;
    if (result.defencesZero) result.evasion = 0;
    result.barrierMax = 0;
  }
  if (result.cannotKnockEnemiesBack) {
    result.knockback = 0; result.knockbackChance = 0;
    result.knockbackDistancePct = 0; result.knockbackOnStaffCrit = 0;
  }
  if (result.cannotBeKnockedBack) result.knockbackImmune = 1;
  // Unlight Extant: wither only lands on full-life targets.
  if (result.witherOnlyOnFullLife &&
      !(s.enemy?.hp > 0 && s.enemy.hp >= s.enemy.maxHp)) {
    result.witherChance = 0; result.witherOnHitChance = 0;
  }
  // Snakepit: spell projectiles cannot pierce (support-gem pierce is
  // settled in the segment channel and is not covered here).
  if (result.spellProjectilesCannotPierce && skill?.tags?.includes('法术')) {
    result.additionalPierce = 0; result.pierce = 0;
  }
  // Hand of Heresy: crit bonus only against excommunicated enemies.
  if (result.excommunicatedCritChance && skill?.tags?.includes('近战') &&
      s.enemy?.excommunicatedUntil > s.elapsed)
    result.critChance += result.excommunicatedCritChance;
  // Gruthkul's Pelt: spells are disabled (main spell skill deals
  // nothing; persistent spell auras are not unwound here).
  if (result.spellsDisabled && skill?.tags?.includes('法术')) {
    result.skillMultiplier = 0;
    result.nativeDotRate = 0;
  }
  // B13b final folds.
  if (result.attackSpeedLessPct)
    result.attackSpeed = (1 + (result.attackSpeed || 0)) *
      (1 - result.attackSpeedLessPct) - 1;
  if (result.burningLessPct)
    result.burningMoreFactor = (result.burningMoreFactor || 1) *
      (1 - result.burningLessPct);
  if (result.castSpeedAppliesToAttackSpeed)
    result.attackSpeed = (result.attackSpeed || 0) + (result.castSpeed || 0);
  if (result.movementSpeedSet !== undefined)
    result.movementSpeed = result.movementSpeedSet;
  if (result.noIntelligence) result.intelligence = 0;
  if (result.stunThresholdManaPct)
    result.stunThresholdPct = (result.stunThresholdPct || 0) +
      (result.maxMana || 0) * result.stunThresholdManaPct /
      Math.max(1, result.fullLife || result.maxHp || 1);
  if (result.stunThresholdEs)
    result.stunThresholdPct = (result.stunThresholdPct || 0) +
      (result.barrierMax || 0) / Math.max(1, result.fullLife || result.maxHp || 1);
  // Bound Fate: one of six phases every rotation period, in order.
  if (result.boundFateRotation) {
    const phase = Math.floor(s.elapsed / result.boundFateRotation) % 6;
    result.boundFatePhase = phase;
    if (phase === 0) result.critChance = 1;
    else if (phase === 1) result.enemyAlwaysCrit = 1;
    else if (phase === 2) result.avoidAllHitChance = 1;
    else if (phase === 3) result.evasion = 0;
    else if (phase === 4) result.hitLuckyFlask = 1;
    else if (phase === 5) result.enemyHitLucky = 1;
  }
  return result;
}

export function uniqueSystemsSignature(s) {
  const u = s.uniqueSystems || newUniqueSystems();
  const now = s.elapsed;
  return JSON.stringify([
    u.stolen.filter(e => e.until > now).map(e => e.mods.join('+')).join('|'),
    Object.entries(u.playerCurses).filter(([, e]) => e.until > now)
      .map(([id]) => id).join('|'),
    u.curseImmuneUntil > now, u.nextAttackCritUntil > now,
    u.fragileStacks, u.saneRegenUntil > now,
    (s.uniqueSkillState?.buffs?.['Unhinge'] || 0) > now,
    (s.uniqueSkillState?.buffs?.['Approaching Flames'] || 0) > now,
    s.enemy?.tricksterZeroUntil > now,
    (s.allies?.units || []).filter(unit => unit.hp > 0).length,
    s.manaFlask?.remaining > 0,
    Math.floor(now / 5) % 6, // Bound Fate rotation phase
    s.enemy?.excommunicatedUntil > now,
    s.enemy?.hp >= s.enemy?.maxHp, // wither-only-on-full-life gate
    s.focusedUntil > now, s.enemy?.shockTime > 0, s.enemy?.frozen > 0,
    s.everlastingSacrificeUntil > now,
  ]);
}

// ---------------------------------------------------------------------------
// Events. ctx carries engine helpers: rng, healFlat, healPct, applyCurse
// (curse-gem channel), spawnTotemCurse etc. All optional.
// ---------------------------------------------------------------------------
function stealFrom(s, enemy, ctx) {
  const mods = (enemy.monsterMods || []).slice();
  if (!mods.length) return 0;
  const u = uniqueSystems(s);
  u.stolen.push({mods, until: s.elapsed + 60});
  if (u.stolen.length > 40) u.stolen.splice(0, u.stolen.length - 40);
  // Linked minion steals too (Hallowed Monarch).
  if (has(s, LINES.stealLinkedMinion)) {
    const linked = (s.allies?.units || []).filter(unit => unit.hp > 0 &&
      unit.linkedUntil > s.elapsed);
    const pool = linked.length ? linked
      : (s.allies?.units || []).filter(unit => unit.hp > 0);
    if (pool.length) {
      const unit = pool[Math.floor((ctx?.rng?.() ?? Math.random()) * pool.length)];
      unit.stolenMods = [...(unit.stolenMods || []),
        {mods, until: s.elapsed + 60}];
    }
  }
  return mods.length;
}
export function uniqueSystemsOnKill(s, stats, enemy, ctx = {}) {
  const u = uniqueSystems(s);
  const rng = ctx.rng || (() => Math.random());
  if (enemy.rarity === 'rare' || enemy.isBoss) {
    if (has(s, LINES.stealRare) || has(s, LINES.stealLinkedMinion))
      stealFrom(s, enemy, ctx);
  } else if (enemy.rarity === 'magic') {
    for (const e of findLines(s, LINES.stealMagic))
      if (rng() < rolled(e) / 100) stealFrom(s, enemy, ctx);
  }
  if (has(s, LINES.blightedSpore) && (enemy.rarity === 'rare' || enemy.isBoss)) {
    // Blighted Spore: a stationary spore that deals chaos damage over
    // time to the next enemy (single-target: applied to current enemy).
    if (s.enemy && s.enemy !== enemy && s.enemy.hp > 0) {
      s.enemy.ailments ??= [];
      s.enemy.ailments.push({kind: 'blighted-spore', rate: 1500,
        remaining: 4, damageType: 'chaos', repeatPolicy: 'stacking'});
    } else u.pendingSpore = true;
  }
  // Curses not removed from dying enemies / hex transfer: carry the
  // dead enemy's hexes to the next enemy.
  if (has(s, LINES.curseNotRemovedDying) || has(s, LINES.hexTransfer)) {
    const carried = Object.keys(enemy.curseGems || {})
      .filter(id => Object.values(HEX_IDS).includes(id) &&
        enemy.curseGems[id].until > s.elapsed);
    if (carried.length) u.pendingCurseCarry = carried;
  }
  // Mercenary's Lot: the mark transfers to the next enemy with its
  // remaining duration.
  if (stats?.markTransfersOnDeath) {
    const marks = Object.entries(enemy.curseGems || {})
      .filter(([id, entry]) => id.endsWith('-mark') &&
        entry.until > s.elapsed)
      .map(([id, entry]) => [id, {...entry,
        remaining: entry.until - s.elapsed}]);
    if (marks.length) u.pendingMarkCarry = marks;
  }
  // Witchbane: killing an enemy cursed by a non-aura curse grants curse
  // immunity for the curse's remaining duration.
  if (stats?.witchbaneCurseImmunity) {
    const remaining = Math.max(0, ...Object.values(enemy.curseGems || {})
      .filter(entry => entry.until > s.elapsed && !entry.aura)
      .map(entry => entry.until - s.elapsed));
    if (remaining > 0) u.curseImmuneUntil = s.elapsed + remaining;
  }
  // Malicious Intent: chance for Unholy Might on melee kill.
  if (stats?.unholyMightOnMeleeKillChance &&
      ctx.skill?.tags?.includes('近战') &&
      rng() < stats.unholyMightOnMeleeKillChance)
    s.unholyMightUntil = Math.max(s.unholyMightUntil || 0, s.elapsed + 4);
  // Corruption implicit: chance for Unholy Might on any kill.
  if (stats?.unholyMightOnKillChance &&
      rng() < stats.unholyMightOnKillChance)
    s.unholyMightUntil = Math.max(s.unholyMightUntil || 0, s.elapsed + 4);
  // Vaal soul jewels: chance for an extra soul on kill / shatter.
  if (stats?.vaalSoulsOnKillChance && ctx.grantVaalSoul &&
      rng() < stats.vaalSoulsOnKillChance) ctx.grantVaalSoul(1);
  if (stats?.vaalSoulsOnShatterChance && enemy.shattered && ctx.grantVaalSoul &&
      rng() < stats.vaalSoulsOnShatterChance) ctx.grantVaalSoul(1);
}
export function uniqueSystemsOnEnemySpawn(s, stats) {
  const u = uniqueSystems(s);
  if (u.pendingCurseCarry?.length) {
    for (const id of u.pendingCurseCarry)
      applyUniqueCurse(s, stats, id, {ignoreLimit: true});
    u.pendingCurseCarry = null;
  }
  if (u.pendingMarkCarry?.length && s.enemy?.hp > 0) {
    s.enemy.curseGems ??= {};
    for (const [id, entry] of u.pendingMarkCarry) {
      const {remaining, ...rest} = entry;
      s.enemy.curseGems[id] = {...rest, appliedAt: s.elapsed,
        until: s.elapsed + remaining};
    }
    u.pendingMarkCarry = null;
  }
  if (u.pendingSpore && s.enemy?.hp > 0) {
    u.pendingSpore = false;
    s.enemy.ailments ??= [];
    s.enemy.ailments.push({kind: 'blighted-spore', rate: 1500,
      remaining: 4, damageType: 'chaos', repeatPolicy: 'stacking'});
  }
}
export function uniqueSystemsOnHit(s, stats, hit, ctx = {}) {
  const rng = ctx.rng || (() => Math.random());
  const e = s.enemy;
  if (!e || e.hp <= 0) return;
  // Blackheart / Voidheart: chance to Cause Monsters to Flee. Bosses
  // are immune; fleeing pauses the attack timer, increases distance,
  // and halves the monster's damage (user-approved mapping).
  if (stats?.fleeOnHitChance && !e.isBoss && rng() < stats.fleeOnHitChance)
    e.fleeUntil = Math.max(e.fleeUntil || 0, s.elapsed + 2);
  // Hand of Heresy: melee hits excommunicate for the stated seconds.
  if (stats?.excommunicateOnMeleeHitSeconds &&
      stats.skillTags?.includes('近战'))
    e.excommunicatedUntil = Math.max(e.excommunicatedUntil || 0,
      s.elapsed + stats.excommunicateOnMeleeHitSeconds);
  for (const entry of findLines(s, LINES.curseOnHit))
    applyUniqueCurse(s, stats, entry.match[1]);
  // Corruption implicits "Curse Enemies with X on Hit" settle through
  // the same item-curse channel (level 1, like unique lines).
  for (const item of Object.values(mirroredEquipment(s))) {
    for (const mod of item?.corruptionMods ?? []) {
      for (const text of CORRUPTION_LINES.get(mod.id) ?? []) {
        const m = text.match(LINES.curseOnHit);
        if (m) applyUniqueCurse(s, stats, m[1]);
      }
    }
  }
  // Explicit curse-on-hit mods (3.19 influence/Breach forms) arrive as
  // stats keys from pob-mods: curseOnHitEffect:<Name> is a deterministic
  // source's increased effect; the Breach form carries
  // curseOnHitChance:<Name> + curseOnHitChanceEffect:<Name> and rolls
  // per hit. Both kinds can coexist for one curse: the deterministic
  // source always applies, a successful chance roll only raises the
  // effect to its own value when that is stronger.
  const curseOnHitNames = new Set();
  for (const key of Object.keys(stats || {})) {
    const match = key.match(/^curseOnHit(?:Chance)?Effect:(.+)$/);
    if (match) curseOnHitNames.add(match[1]);
  }
  for (const name of curseOnHitNames) {
    const deterministic = stats[`curseOnHitEffect:${name}`];
    const chance = stats[`curseOnHitChance:${name}`];
    const chanceEffect = chance !== undefined && rng() < chance
      ? stats[`curseOnHitChanceEffect:${name}`] || 0 : null;
    if (deterministic === undefined && chanceEffect === null) continue;
    applyUniqueCurse(s, stats, name,
      {effectPct: Math.max(deterministic || 0, chanceEffect || 0)});
  }
  for (const entry of findLines(s, LINES.curseOnHitChance)) {
    const already = Object.values(e.curseGems || {})
      .some(cur => cur.until > s.elapsed);
    if (!already && rng() < rolled(entry, 1, 0) / 100)
      applyUniqueCurse(s, stats, entry.match[2]);
  }
  // Mark of Submission / socketed hex on hit: apply socketed curse gems.
  if (has(s, LINES.curseSocketedOnHit) && ctx.applySocketedCurses)
    ctx.applySocketedCurses();
  if (hit.critical) {
    if (stats?.unnerveOnCrit) e.unnerveUntil = Math.max(e.unnerveUntil || 0,
      s.elapsed + 4);
    const loseEs = sumRolled(s, LINES.loseEsCrit) / 100;
    if (loseEs) s.playerEs = Math.max(0,
      (s.playerEs || 0) - (stats.energyShield || 0) * loseEs);
    const loseLife = sumRolled(s, LINES.loseLifeCrit) / 100;
    if (loseLife && ctx.selfDamage) ctx.selfDamage(stats.fullLife * loseLife);
    if (has(s, LINES.madnessCrit) && ctx.dominantEater) {
      e.malignantMadnessUntil = s.elapsed + 4;
      e.malignantMadnessStacks = (e.malignantMadnessStacks || 0) + 1;
    }
  }
  if (stats?.spinehailArrows && ctx.sacrificeMinion) ctx.sacrificeMinion();
  // Survival Skills: flask charges on hitting a non-unique enemy.
  const u = uniqueSystems(s);
  if (stats?.flaskChargesOnHitNonUnique && !e.isBoss &&
      s.elapsed - u.survivalFlaskHitAt >= 1) {
    u.survivalFlaskHitAt = s.elapsed;
    for (const slot of s.flasks || []) if (slot?.flask)
      slot.charges = Math.min(slot.flask.maxCharges ?? 60,
        (slot.charges || 0) + stats.flaskChargesOnHitNonUnique);
  }
  if (stats?.wardFlaskChargeOnHit) { /* handled by flask channel keys */ }
}
export function uniqueSystemsOnBlock(s, stats, block, ctx = {}) {
  const rng = ctx.rng || (() => Math.random());
  const e = s.enemy;
  if (e?.hp > 0) {
    for (const entry of findLines(s, LINES.curseOnBlock))
      applyUniqueCurse(s, stats, entry.match[1]);
    for (const entry of findLines(s, LINES.curseOnBlockKind)) {
      const kind = entry.match[2];
      const matches = kind === 'Melee' ? block.melee
        : kind === 'Spell' ? block.spell : block.projectile;
      if (matches) applyUniqueCurse(s, stats, entry.match[1],
        {ignoreLimit: true});
    }
  }
  if (stats?.fleeOnBlockChance && rng() < stats.fleeOnBlockChance && e) {
    // Single target: the monster flees instead of attacking for 2s.
    e.fleeUntil = s.elapsed + 2;
    e.nextAttackAt = Math.max(e.nextAttackAt || 0, s.elapsed + 2);
  }
}
export function uniqueSystemsOnHitTaken(s, stats, taken, ctx = {}) {
  const u = uniqueSystems(s);
  const rng = ctx.rng || (() => Math.random());
  if (taken.critical) {
    const vines = sumRolled(s, LINES.vinesCritTaken);
    if (vines) s.graspingVines = Math.min(10, (s.graspingVines || 0) + vines);
    if (has(s, LINES.nextAttackCrit)) u.nextAttackCritUntil = s.elapsed + 4;
  }
  // Ylfeban's Trickery: random hex on the enemy that hit you.
  if (has(s, LINES.curseHitYouRandom) && s.enemy?.hp > 0) {
    const name = HEX_NAMES[Math.floor(rng() * HEX_NAMES.length)];
    applyUniqueCurse(s, stats, name, {ignoreLimit: true});
  }
  // Doppelganger Sane: regenerate life over one second when hit.
  if (!stats?.insane && has(s, LINES.saneRegen)) {
    u.saneRegenUntil = s.elapsed + 1;
    u.saneRegenRate = sumRolled(s, LINES.saneRegen) / 100;
  }
  // Fragile Bloom: lose all stacks when hit.
  if (stats?.fragileRegrowthLoseAllOnHit) u.fragileStacks = 0;
  // Replica Fragile Bloom: gain up to maximum when hit.
  if (stats?.fragileRegrowthGainMaxOnHit)
    u.fragileStacks = stats.fragileRegrowthMax || 5;
  // Replica Reckless Defence: chance to be frozen/shocked/ignited.
  if (stats?.selfAilmentOnHitChance && rng() < stats.selfAilmentOnHitChance) {
    s.playerAilments ??= {};
    const kind = ['freeze', 'shock', 'ignite'][Math.floor(rng() * 3)];
    if (kind === 'ignite') s.playerAilments.ignite = Math.max(
      s.playerAilments.ignite || 0, taken.damage * .1);
    else s.playerAilments[kind + 'Until'] = s.elapsed + 2;
  }
  // Trickster's Smile: elemental hit zeroes that resistance for 4s.
  if (stats?.tricksterSmile && taken.elementalDamage > 0 && s.enemy)
    s.enemy.tricksterZeroUntil = s.elapsed + 4;
  // Chains of Emancipation: enemy hits curse you with Temporal Chains.
  if (stats?.curseSelfTemporalChains)
    applyCurseToPlayer(s, stats, 'Temporal Chains', 8);
  // Bloodnotch: recover life from stunning hits.
  if (stats?.bloodnotchRecoverPct && taken.stunning && ctx.healFlat)
    ctx.healFlat(taken.damage * stats.bloodnotchRecoverPct);
}
export function uniqueSystemsOnSkillUse(s, stats, skill, ctx = {}) {
  const u = uniqueSystems(s);
  // Echoes of Creation: take 15% of life as physical damage for each
  // warcry exerting the attack. exertWarcry recorded the distinct cry
  // list for this attack; settle once here and clear it, so the
  // last exert being consumed does not erase the sacrifice and no
  // second system fires it again.
  const exertWarcries = s.pendingExertWarcries;
  delete s.pendingExertWarcries;
  if (stats?.warcryExertSacrificePct && skill?.tags?.includes('攻击') &&
      exertWarcries?.length && ctx.selfDamage)
    ctx.selfDamage(stats.fullLife * stats.warcryExertSacrificePct
      * exertWarcries.length
      * (1 - Math.min(.9, stats.reduction || 0)));
  if (stats?.nextAttackAlwaysCrit && skill?.tags?.includes('攻击') &&
      !skill?.tags?.includes('引导'))
    u.nextAttackCritUntil = 0;
  // Soul Mantle is handled at totem death; Shackles at curse cast.
}
export function uniqueSystemsOnTotemDeath(s, stats, ctx = {}) {
  if (!has(s, LINES.soulMantle)) return;
  const rng = ctx.rng || (() => Math.random());
  const name = HEX_NAMES[Math.floor(rng() * HEX_NAMES.length)];
  applyCurseToPlayer(s, stats, name, 8);
}
export function uniqueSystemsTick(s, stats, dt, ctx = {}) {
  const u = uniqueSystems(s);
  const now = s.elapsed;
  u.stolen = u.stolen.filter(entry => entry.until > now);
  const hadTemporalChains = Boolean(u.playerCurses['mechanic-curse-chains']);
  for (const [id, entry] of Object.entries(u.playerCurses)) {
    if (stats?.debuffExpireFasterPct && entry.until > now)
      entry.until -= dt * Math.max(0, stats.debuffExpireFasterPct);
    if (entry.until <= now) delete u.playerCurses[id];
  }
  if (hadTemporalChains && !u.playerCurses['mechanic-curse-chains'] &&
      stats?.curseSelfTemporalChains && s.rage)
    s.rage.value = stats.rageCap || 50;
  // Fated End: hex effect grows toward the cap over its duration.
  // The Felbog Fang: your curses have increased effect once half of
  // their duration has expired (applied once per curse application).
  const e = s.enemy;
  if (e?.curseGems) for (const entry of Object.values(e.curseGems)) {
    const progress = Math.min(1,
      (now - entry.appliedAt) / Math.max(.01, entry.duration));
    if (stats?.felbogCurseEffectPct && !entry.felbogApplied
        && progress >= (stats.felbogCurseThresholdPct ?? .5)) {
      entry.felbogApplied = true;
      entry.felbogFactor = 1 + stats.felbogCurseEffectPct;
      if (!entry.fatedEnd) entry.scale *= entry.felbogFactor;
    }
    if (!entry.fatedEnd) continue;
    entry.scale = entry.baseScale * (e.isBoss ? .5 : 1) *
      (1 + (entry.fatedEnd - 1) * progress) * (entry.felbogFactor || 1);
  }
  // Everlasting Sacrifice (Mahuxotl's Machination): when you reach
  // full energy shield, sacrifice all of it for +5% to all maximum
  // resistances for 4 seconds. Reaching full is a transition: being
  // already full when the keystone is gained does not trigger it.
  if (stats?.everlastingSacrifice && stats.barrierMax > 0) {
    const full = s.barrier >= stats.barrierMax;
    if (full && !u.everlastingWasFull) {
      s.barrier = 0;
      s.everlastingSacrificeUntil = now + 4;
    }
    u.everlastingWasFull = s.barrier >= stats.barrierMax;
  } else u.everlastingWasFull = false;
  // Coiling Whisper: at 90% of hex duration, eat souls per enemy power.
  if (e?.curseGems && has(s, LINES.coilingSoul)) for (const entry of
      Object.values(e.curseGems)) {
    if (entry.coilingEaten) continue;
    if (now - entry.appliedAt >= entry.duration * .9) {
      entry.coilingEaten = true;
      const power = monsterModEffects(e).power || 1;
      if (ctx.eatSouls) ctx.eatSouls(power);
    }
  }
  // Sane regeneration.
  if (u.saneRegenUntil > now && ctx.healFlat)
    ctx.healFlat(stats.fullLife * u.saneRegenRate * dt);
  // Annihilation's Approach: Adrenaline while Flame-Touched.
  if (stats?.flameTouched && !u.flameAdrenalineGranted) {
    u.flameAdrenalineGranted = true;
    s.adrenalineUntil = Math.max(s.adrenalineUntil || 0, now + 5);
  }
  if (!stats?.flameTouched && u.flameAdrenalineGranted) {
    u.flameAdrenalineGranted = false;
    if (s.adrenalineUntil > now) s.adrenalineUntil = now;
  }
  if (stats?.flameTouched && ctx.selfDamageFire)
    ctx.selfDamageFire(sumRolled(s, LINES.flameTouchedDegen) * dt);
  // Per-second channels.
  u.secondAcc += dt;
  while (u.secondAcc >= 1) {
    u.secondAcc -= 1;
    if (s.charges?.enabled) {
      if (stats?.loseEndurancePerSecond) loseOneCharge(s.charges, 'endurance');
      if (stats?.loseFrenzyPerSecond) loseOneCharge(s.charges, 'frenzy');
      if (stats?.losePowerPerSecond) loseOneCharge(s.charges, 'power');
    }
    // Fragile Regrowth stacks over time.
    if (stats?.fragileRegrowthPerSecond)
      u.fragileStacks = Math.max(0, Math.min(
        stats.fragileRegrowthMax || 10,
        u.fragileStacks + stats.fragileRegrowthPerSecond));
    if (stats?.fragileRegrowthLosePerSecond)
      u.fragileStacks = Math.max(0,
        u.fragileStacks - stats.fragileRegrowthLosePerSecond);
  }
  // Dancing Dervish/Duo: manifested minions die when Rampage ends.
  if (has(s, LINES.dancingDieRampage) &&
      !(s.uniqueStates?.rampageTimer > 0) && s.allies?.units)
    for (const unit of s.allies.units)
      if (/dancing|manifest/.test(unit.family || '')) unit.hp = 0;
  // Apex/Nadir Mode: intensity gains/loses every 0.5s while the spell
  // has gained intensity recently (stacks present).
  u.intensityAcc = (u.intensityAcc || 0) + dt;
  while (u.intensityAcc >= .5) {
    u.intensityAcc -= .5;
    if (stats?.intensityGainPerHalfSecond && (s.intensityStacks || 0) > 0)
      s.intensityStacks = Math.min(3 + (stats.maxIntensityBonus || 0),
        s.intensityStacks + 1);
    if (stats?.intensityLosePerHalfSecond && (s.intensityStacks || 0) > 0)
      s.intensityStacks--;
  }
  // Mageblood keeps the chosen flasks' effects up.
  for (const slot of magebloodSlots(s))
    slot.activeUntil = Math.max(slot.activeUntil || 0, now + 60);
}
