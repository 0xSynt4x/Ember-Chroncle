// Original ascendancy subsystems: gale force/tailwind, barkskin, fanatic
// charges, unbound avatar, shrine buffs, banner/valour, hallowing flame,
// sentinel of radiance, mirage archers, tinctures, master distiller.
// Numbers are taken from the PoB node text in src/data/ascendancy-data.mjs
// and the vendor PathOfBuilding data (CalcPerform.lua buff definitions,
// Data/Skills/other.lua granted skills, Data/Minions.lua, Data/Misc.lua).
// Where PoB data has no number, or the engine has no stat channel for the
// effect, the piece is left not effective and marked NOT-EFFECTIVE below
// instead of approximating it (repo AGENTS.md). State lives on s.ascSys.
export function newAscSys() {
  return {gale: 0, bark: 0, barkTimer: 0, barkLastAttackHitAt: null,
    fanatic: 0, fanaticTimer: 0, fanaticUntil: 0,
    unboundFury: 0, unboundUntil: 0, unboundLastGain: {},
    shrine: null, shrineUntil: 0, shrineTimer: 0,
    valour: 0, bannerValour: 0, bannerUntil: 0, hallow: 0, hallowBuffUntil: 0,
    mirageUntil: 0, sentinelHp: 0, sentinelSummoned: 0,
    defiance: 0, defianceUntil: 0, defianceLastGain: -99,
    distiller: {}, tinctureUntil: 0, tinctureBurn: 0};
}
// Regular shrine buffs (PoB CalcPerform.lua shrine section; Harmony of
// Purpose grants Condition:CanHaveRegularShrines). Sub-effects with no
// engine channel are omitted and listed in the audit report: Brutal
// stun/knockback, Echoing repeat, Gloom explode, Greater nova/skeletons,
// Resonating charge-on-hit/kill chances. Diamond is a crit-chance override
// in PoB; critChance +1 is the closest channel and the engine caps crit
// chance below 100%, so it is not exact. Echoing 100% more speed lands in
// the increased-speed pool (no more-speed channel).
const SHRINES = [
  {id: 'acceleration', name: '加速神龛', stats: {actionSpeedPct: .5, projectileSpeedPct: .8}},
  {id: 'brutal', name: '残暴神龛', stats: {damagePct: .5}},
  {id: 'diamond', name: '钻石神龛', stats: {critChance: 1}},
  {id: 'divine', name: '神圣神龛', stats: {lessDamageTaken: 1}},
  {id: 'echoing', name: '回响神龛', stats: {attackSpeed: 1, castSpeed: 1}},
  {id: 'gloom', name: '阴郁神龛', stats: {extraElementChaos: .1}},
  {id: 'greaterFreezing', name: '强效冰冻神龛', stats: {extraPhysCold: .3}},
  {id: 'greaterShocking', name: '强效电击神龛', stats: {extraPhysLightning: .3}},
  {id: 'greaterSkeletal', name: '强效骸骨神龛', stats: {extraPhysChaos: .3}},
  {id: 'impenetrable', name: '坚不可摧神龛', stats: {armorPct: 1, evasionRatingPct: 1, energyShieldPct: 1}},
  {id: 'massive', name: '巨大神龛', stats: {hpPct: .4, areaOfEffectPct: .4}},
  {id: 'replenishing', name: '补充神龛', stats: {lifeRegenPct: .067, manaRegenPct: 2}},
  {id: 'resistance', name: '抗性神龛', stats: {resistance: .5, maxFireResistance: .1, maxColdResistance: .1, maxLightningResistance: .1, maxChaosResistance: .1}},
  {id: 'resonating', name: '共鸣神龛', stats: {maxPowerCharges: 1, maxFrenzyCharges: 1, maxEnduranceCharges: 1}},
];
// PoB Data/Misc.lua monsterAllyLifeTable, levels 1..85. Sentinel of
// Radiance: minion level = player level up to 85 (other.lua constantStats),
// GuardianSentinel life multiplier 12 (Data/Minions.lua), base life =
// floor(table[level] * 12) (CalcPerform.lua initMinionModDB).
const ALLY_LIFE = [15,16,18,20,22,24,27,29,32,35,38,41,44,48,52,56,60,65,70,75,81,87,93,99,106,114,121,130,138,148,158,168,179,190,203,215,229,244,259,275,292,310,328,348,369,392,415,440,465,493,522,552,584,618,653,691,730,772,816,862,910,961,1015,1072,1131,1194,1260,1329,1402,1478,1559,1644,1733,1827,1926,2029,2138,2253,2373,2500,2633,2773,2919,3074,3236];
export function sentinelBaseLife(level) {
  const lv = Math.min(85, Math.max(1, Math.floor(level) || 1));
  return Math.floor(ALLY_LIFE[lv - 1] * 12);
}
export function ascSystemStats(s, flags) {
  const a = s.ascSys || newAscSys();
  const out = {};
  const now = s.elapsed;
  // Tailwind: 8% increased Action Speed, scaled by increased Tailwind
  // effect (10% per Gale Force from Gathering Winds), floored like PoB.
  if (flags.tailwind || flags.galeForce) {
    out.actionSpeedPct = Math.floor(8 * (1 + (flags.tailwindPerGale || 0) * a.gale)) / 100;
    if (flags.galeLessPerStack) out.lessDamageTaken = Math.min(.4, flags.galeLessPerStack * a.gale);
  }
  // Barkskin base effects (-30 physical attack damage taken per Bark,
  // 2% more evade chance per missing Bark; Lesson of the Seasons -25
  // spell damage taken per Bark) have no flat-damage-taken / more-evade
  // channel: NOT-EFFECTIVE. Only the suppression piece is expressible.
  if (flags.barkskin && flags.barkSuppressPerMissing)
    out.suppressedDamagePrevented = flags.barkSuppressPerMissing * Math.max(0, 10 - a.bark);
  // Fanaticism (CalcPerform.lua): 75% more cast speed, 75% less cost,
  // 75% increased area of effect. Cast speed lands in the increased pool
  // and cost in the reduced pool (no more/less channels for either).
  if (flags.fanaticism && a.fanaticUntil > now) {
    out.castSpeed = .75; out.areaOfEffectPct = .75; out.manaDiscount = .75;
  }
  // Unbound: 100% more Elemental Damage (node text via flag). The engine
  // has no elemental-only more channel, so this lands in the general
  // more-damage pool and also covers non-elemental damage: not exact.
  if (flags.unboundAvatar && a.unboundUntil > now) {
    out.moreDamagePct = (out.moreDamagePct || 0) + (flags.unboundMoreElemental || 0);
    if (flags.unboundAilments) { out.freezeChance = 1; out.shockChance = 1; out.igniteChance = 1; }
  }
  if (flags.shrine && a.shrine && a.shrineUntil > now) {
    const scale = 1 + (flags.shrineEffectPct || 0);
    for (const [k, v] of Object.entries(a.shrine.stats)) out[k] = (out[k] || 0) + v * scale;
  }
  // Inspirational: regenerate 0.1% of Life per second per Valour
  // consumed (magnitude parsed into bannerRegenPerValour; Valour
  // gain/placement settle in the engine, mirrored into a.bannerValour).
  if (flags.banner && a.bannerUntil > now)
    out.lifeRegenPct = (flags.bannerRegenPerValour || 0) * a.bannerValour;
  // Hallowing Flame: hits against the affected enemy gain 25% of Physical
  // Damage as Extra Fire Damage per stack, scaled by magnitude
  // (CalcPerform.lua). The Marshal of Divinity extra-lightning-per-flame-
  // removed-by-ally piece has no ally-hit hook: NOT-EFFECTIVE.
  // Cluster sources (Holy Word / Fiery Aegis) merge after this pass, so
  // the engine tops this up to the full magnitude after block capping;
  // hallowExtraPhysFireApplied records what was already added here.
  if (flags.hallowingFlame && a.hallowBuffUntil > now) {
    const amount = hallowingFlameExtra(s, flags.hallowMagnitudePct || 0);
    out.extraPhysFire = (out.extraPhysFire || 0) + amount;
    out.hallowExtraPhysFireApplied = amount;
  }
  // Mirage Archers and Tinctures are real systems now (skills/
  // mirage-archer.mjs, items/tinctures.mjs); the ascendancy flags
  // (mirageLimit/mirageDurationPct, tinctureLimit/tinctureRanged/
  // tinctureLinger*/tinctureManaBurnLess) are consumed there.
  // Master Distiller bonuses for the skill use that consumed the charges.
  // The engine calls ascOnSkillUse after the hit, so the bonus applies to
  // the following skill use and is cleared there (see ascOnSkillUse).
  if (a.distiller?.diamond && flags.distillerCritPct) out.critChancePct = flags.distillerCritPct;
  if (a.distiller?.bismuth && flags.distillerPenetration) out.elementalPenetration = flags.distillerPenetration;
  if (a.distiller?.amethyst && flags.distillerExtraChaos) out.extraPhysChaos = (out.extraPhysChaos || 0) + flags.distillerExtraChaos;
  // Mistress of Sacrifice / Ascendant: offerings also affect you, scaled
  // by the reduced-effect line on the same node.
  if (flags.offeringAffectsYou) {
    const scale = 1 - (flags.offeringEffectOnYouLessPct || 0);
    out.attackSpeed = (out.attackSpeed || 0) + .1 * scale;
    out.castSpeed = (out.castSpeed || 0) + .1 * scale;
  }
  if (flags.defianceMax && a.defianceUntil > now) out.defianceStacks = a.defiance;
  return out;
}
export function tickAscSystems(s, stats, dt, random) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys, now = s.elapsed;
  // Barkskin (skill_stat_descriptions): gain 1 Bark each second if you
  // haven't been Hit by an Enemy Attack Recently (4s), maximum 10.
  if (stats.barkskin) {
    if (a.barkLastAttackHitAt == null || now - a.barkLastAttackHitAt >= 4) {
      a.barkTimer += dt;
      while (a.barkTimer >= 1) { a.barkTimer -= 1; a.bark = Math.min(10, a.bark + 1); }
    } else a.barkTimer = 0;
  }
  // Harmony of Purpose: gain a random Shrine buff every 10 seconds. PoB
  // data gives no buff duration; the buff is replaced on the same 10s
  // cycle (annotated, pending a sourced duration).
  if (stats.shrine) {
    a.shrineTimer += dt;
    if (a.shrineTimer >= 10) {
      a.shrineTimer = 0;
      a.shrine = SHRINES[Math.floor(random(s) * SHRINES.length)];
      a.shrineUntil = now + 10;
    }
  }
  // Instruments of Zeal: gain 1 Fanatic Charge every second if you've
  // Attacked in the past second (hitEnemy is the engine's proxy; it also
  // counts spell hits), lose all and gain Fanaticism for 5 seconds on
  // reaching maximum. The node grants +3 to maximum; the base maximum is
  // not in PoB data, so 1 + bonus is kept annotated.
  if (stats.fanaticism && s.recent?.hitEnemy != null && now - s.recent.hitEnemy < 1) {
    a.fanaticTimer += dt;
    if (a.fanaticTimer >= 1) {
      a.fanaticTimer = 0;
      a.fanatic += 1;
      if (a.fanatic >= 1 + (stats.fanaticMaxBonus || 0)) {
        a.fanatic = 0;
        a.fanaticUntil = now + (stats.fanaticDuration || 5);
      }
    }
  }
  // Banners wired 2026-12-27: Valour gain/placement live in the
  // engine (s.valour / s.placedBanner) and mirror into a.valour /
  // a.bannerValour / a.bannerUntil for Inspirational.
  if (stats.banner) a.valour = Math.min(50 + (stats.maxValourBonus || 0), a.valour);
  // Sentinel of Radiance is a permanent summon (infinite duration). It is
  // summoned once at full life; if it dies there is no recast hook, so it
  // stays dead instead of refilling: NOT-EFFECTIVE after death. Its melee
  // attacks and burning aura (20% of its life per second) are not modeled.
  if (stats.sentinel && !a.sentinelSummoned) {
    a.sentinelSummoned = 1;
    a.sentinelHp = sentinelBaseLife(s.level);
  }
}
export function ascOnSkillUse(s, stats) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  // Gathering Winds: gain 1 Gale Force when you use a Skill, base maximum
  // 10 (ConfigOptions.lua). The engine calls this on hit, not on use.
  if (stats.galeForce) a.gale = Math.min(10, a.gale + 1);
  // Master Distiller: consuming 3 Charges from a Flask of each of the
  // Diamond/Bismuth/Amethyst types, if possible. Previous bonus is spent
  // by this use; channelling skills cannot be told apart here.
  if (stats.flaskDistiller) {
    a.distiller = {};
    for (const type of ['diamond', 'bismuth', 'amethyst']) {
      const slot = (s.flasks || []).find(x => x.flask?.baseId === type && x.charges >= 3);
      if (slot) { slot.charges -= 3; a.distiller[type] = 1; }
    }
  }
}
// Inflict one Hallowing Flame stack: base limit 1 plus node bonus,
// 6 second duration (sup_str.lua hallowing_flame_duration_ms). Shared by
// Marshal of Divinity (melee hit) and Holy Word (warcry use).
export function inflictHallowingFlame(s, stats) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  a.hallow = Math.min(1 + (stats.hallowingLimit || 0), a.hallow + 1);
  a.hallowBuffUntil = s.elapsed + 6;
}

// Extra physical-as-fire fraction from live Hallowing Flame stacks at
// the given total increased magnitude.
export function hallowingFlameExtra(s, magnitudePct) {
  const a = s.ascSys || newAscSys();
  if (!(a.hallowBuffUntil > s.elapsed)) return 0;
  return .25 * a.hallow * (1 + magnitudePct);
}

export function ascOnHit(s, stats, enemy) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys, now = s.elapsed;
  // Marshal of Divinity: inflict Hallowing Flame on Melee Hit (melee
  // cannot be told apart here).
  if (stats.hallowingFlame && enemy) inflictHallowingFlame(s, stats);
  // Avatar of the Wilds: gain 1 Unbound Fury when you inflict an
  // Elemental Ailment with a Hit, no more than once every 0.2 seconds
  // for each type; cannot gain while Unbound. Maximum Fury is 100 and
  // Unbound lasts 10 seconds (other.lua Unbound Avatar constantStats).
  // Ailment presence on the enemy is the available proxy for inflicting.
  if (stats.unboundAvatar && enemy && a.unboundUntil <= now) {
    const types = [];
    if (enemy.ailments?.some(x => x.kind === 'ignite' && x.remaining > 0)) types.push('ignite');
    if (enemy.chillTime > 0) types.push('chill');
    if (enemy.frozen > 0) types.push('freeze');
    if (enemy.shockTime > 0) types.push('shock');
    a.unboundLastGain ??= {};
    for (const type of types) {
      if (now - (a.unboundLastGain[type] ?? -1) >= .2) {
        a.unboundLastGain[type] = now;
        a.unboundFury += 1;
      }
    }
    if (a.unboundFury >= 100) { a.unboundFury = 0; a.unboundUntil = now + 10; }
  }
}
export function ascOnPlayerHit(s, stats, spell) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  // Defy Pain: gain Defiance on losing life to a hit (10s, throttled
  // 0.3s); reaching the maximum (10) loses all Defiance.
  if (stats.defianceMax && s.elapsed - (a.defianceLastGain ?? -99) >= .3) {
    a.defianceLastGain = s.elapsed;
    a.defiance = (a.defianceUntil > s.elapsed ? a.defiance : 0) + 1;
    a.defianceUntil = s.elapsed + 10;
    if (a.defiance >= stats.defianceMax) { a.defiance = 0; a.defianceUntil = 0; }
  }
  // Wind Ward: lose all Gale Force when Hit.
  if (stats.galeLoseOnHit) a.gale = 0;
  if (stats.barkskin) {
    if (spell) {
      // Lesson of the Seasons: lose 1 Bark when Hit by Enemy Spell Damage.
      if (stats.barkLoseOnSpellHit) a.bark = Math.max(0, a.bark - 1);
    } else {
      // Barkskin: lose 1 Bark when Hit by an Enemy Attack.
      a.bark = Math.max(0, a.bark - 1);
      a.barkLastAttackHitAt = s.elapsed;
    }
  }
}
