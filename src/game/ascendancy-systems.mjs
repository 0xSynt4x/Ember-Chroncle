// Ascendancy subsystems and conditional settlement (3.19 定版).
//
// ascSystemStats(s, flags) is called by the engine early in panel
// calculation with the merged ascendancy flags; it returns the stats
// that only apply under their original condition (recently, charges,
// flask effect, enemy state, allocated-node conditions, ...). Event
// pieces settle in tickAscSystems / ascOnSkillUse / ascOnHit /
// ascOnPlayerHit. Values that only exist on the finished panel
// (full-life/ES fractions, accuracy, block chance, damage-type
// shares, aura activity, skill tags) are captured into s.ascSys by
// tickAscSystems from the previous panel; before the first tick they
// default to the full-resource / no-bonus reading.
//
// Post-3.19 subsystems (gale force/tailwind, barkskin, fanatic
// charges, unbound avatar, shrine buffs, banner/valour, hallowing
// flame, sentinel of radiance, mirage archers, tinctures, master
// distiller) remain for unique/cluster lines sharing the flag table
// in ascendancy-effects.mjs. Numbers come from the PoB node text and
// vendor PathOfBuilding data; pieces with no sourced number or no
// engine channel stay not effective and labelled in the data instead
// of being approximated (repo AGENTS.md).
import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {grantSkillCharge, grantChargesToMax} from '../combat/charges.mjs';
import {liveWarcryEffects} from '../skills/active-effects.mjs';
import {clusterForGroup} from '../core/mastery.mjs';
import {baseDefinition} from '../items/item-bases.mjs';
import {passiveCombatCondition} from '../data/pob-passive-effects.mjs';
import {POB_PERSISTENT_AURA_GEMS} from '../skills/pob-persistent-effect-rules.mjs';
import {TREE_NODES} from '../core/talent-tree.mjs';

const treeNodeById = new Map(TREE_NODES.map(n => [n.id, n]));
// Allocated Notable Passive Skills for Primal Aegis: tree notables
// plus ascendancy notables (both are Notable Passive Skills in the
// original wording).
export function allocatedNotableCount(s) {
  let count = 0;
  for (const id of s.allocated || [])
    if (treeNodeById.get(id)?.kind === 'notable') count++;
  for (const node of allocatedAscNodes(s)) if (node.notable) count++;
  return count;
}

const AURA_IDS = new Set(POB_PERSISTENT_AURA_GEMS.map(gem => gem.id));
const ASC_POB_NAME = {juggernaut: 'Juggernaut', berserker: 'Berserker',
  chieftain: 'Chieftain', deadeye: 'Deadeye', raider: 'Raider',
  pathfinder: 'Pathfinder', elementalist: 'Elementalist',
  occultist: 'Occultist', necromancer: 'Necromancer', slayer: 'Slayer',
  gladiator: 'Gladiator', champion: 'Champion', inquisitor: 'Inquisitor',
  hierophant: 'Hierophant', guardian: 'Guardian', assassin: 'Assassin',
  saboteur: 'Saboteur', trickster: 'Trickster', ascendant: 'Ascendant',
  wanderer: 'Ascendant', fateweaver: 'Ascendant'};

export function newAscSys() {
  return {gale: 0, bark: 0, barkTimer: 0, barkLastAttackHitAt: null,
    fanatic: 0, fanaticTimer: 0, fanaticUntil: 0,
    unboundFury: 0, unboundUntil: 0, unboundLastGain: {},
    shrine: null, shrineUntil: 0, shrineTimer: 0,
    valour: 0, bannerValour: 0, bannerUntil: 0, hallow: 0, hallowBuffUntil: 0,
    mirageUntil: 0, sentinelHp: 0, sentinelSummoned: 0,
    defiance: 0, defianceUntil: 0, defianceLastGain: -99,
    distiller: {}, tinctureUntil: 0, tinctureBurn: 0,
    // 3.19 conditional systems.
    challenger: 0, challengerUntil: 0, blitz: 0, blitzUntil: 0,
    convergenceUntil: 0, convergenceReadyAt: 0,
    spellCastTimes: [], trapMineEvents: [], corpseConsumeEvents: [],
    lastTrapMineCount: null, lastCorpsesConsumed: null,
    lastFlaskUseAt: null, lastCritAt: null, lastNonCritAt: null,
    lastKillAt: null, lastWarcryAt: null, cleanseTimer: 0,
    witherTimer: 0, enduranceTimer: 0, frenzyTimer: 0,
    consumeRegenUntil: 0, panel: {},
    // 45-line batch: Primal Aegis pool, Bone Armour buff/cooldown,
    // Tawhoa's Chosen cooldown.
    primalAegis: null, boneArmourUntil: 0, boneArmourLeft: 0,
    boneArmourReadyAt: 0, tawhoaReadyAt: 0};
}
// Same seeded generator as core/systems random(), duplicated to avoid
// importing the whole core into this module; rolls advance s.seed so
// ascendancy procs stay deterministic with the rest of the game.
function roll(s) {
  let x = (s.seed | 0) || 1;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  s.seed = x >>> 0 || 1;
  return (s.seed >>> 0) / 4294967296;
}
const recent = (s, key, seconds = 4) =>
  s.recent?.[key] != null && s.elapsed - s.recent[key] < seconds;
const chargeCount = (s, type) =>
  s.charges?.enabled ? s.charges.stacks[type]?.length || 0 : 0;
const chargeAtMax = (s, type) => s.charges?.enabled &&
  chargeCount(s, type) >= (s.charges.cap[type] || 3) && chargeCount(s, type) > 0;
const flaskActive = s => s.flaskHealing > 0 || s.manaFlask?.remaining > 0 ||
  (s.flasks || []).some(slot => slot?.flask && slot.flask.kind !== 'tincture' &&
    slot.activeUntil > s.elapsed);
const aliveUnits = s => (s.allies?.units || []).filter(u => u.hp > 0);
const totemCount = s =>
  (s.deployments?.instances || [])
    .filter(d => d.kind === 'totem' && d.status === 'active')
    .reduce((n, d) => n + (d.count || 1), 0) +
  aliveUnits(s).filter(u => u.kind === 'totem').length;
const deploymentCount = (s, kind) =>
  (s.deployments?.instances || [])
    .filter(d => d.kind === kind && d.status === 'active')
    .reduce((n, d) => n + (d.count || 1), 0);
const enemyAilment = (e, kind) =>
  e?.ailments?.some(a => a.kind === kind && a.remaining > 0);
const enemyCursed = (s, e) => !!e && e.hp > 0 &&
  Object.values(e.curseGems || {}).some(entry => entry.until > s.elapsed);
const enemyMarked = (s, e) => !!e && e.hp > 0 &&
  Object.entries(e.curseGems || {}).some(([id, entry]) =>
    id.includes('mark') && entry.until > s.elapsed);
const leeching = (s, pool) => pool
  ? s.leech?.[pool]?.some(i => i.remaining > 1e-9 && i.rate > 1e-9 && i.time > 1e-9)
  : ['life', 'mana', 'energyShield'].some(p => leeching(s, p));
function masteryTypeCount(s) {
  const types = new Set();
  for (const group of Object.keys(s.masteries || {})) {
    const type = clusterForGroup(group)?.type;
    if (type) types.add(type);
  }
  return types.size;
}
function allocatedAscNodes(s) {
  const tree = ASCENDANCY_TREES[ASC_POB_NAME[s.ascendancy]] || [];
  return (s.ascAllocated || [])
    .map(id => tree.find(n => n.id === id)).filter(Boolean);
}
// Node conditions from the translator (per-charge / skill tags /
// weapon / recently / combat state). The engine merges only
// node.stats for ascendancy nodes, so conditions settle here.
function ascConditionStats(s, a) {
  const out = {};
  const add = (k, v) => { out[k] = (out[k] || 0) + v; };
  for (const node of allocatedAscNodes(s)) {
    for (const mod of node.conditions || []) {
      if (mod.tags && !(a.panel.skillTags || []).length) continue;
      if (mod.tags && !mod.tags.every(t => a.panel.skillTags.includes(t))) continue;
      if (mod.twoHanded !== undefined) {
        const weapon = s.equipment?.weapon;
        const twoHanded = weapon ? !!baseDefinition(weapon)?.twoHanded : false;
        if (twoHanded !== mod.twoHanded) continue;
      }
      if (mod.recent && !recent(s, mod.recent, mod.recentSeconds ?? 4)) continue;
      if (mod.combat) {
        let active = false;
        try { active = passiveCombatCondition(mod.combat, s, a.panel.stats); }
        catch { active = false; }
        if (!active) continue;
      }
      let stacks = 1;
      if (mod.perCharge) {
        stacks = chargeCount(s, mod.perCharge);
        if (!stacks) continue;
      }
      for (const [k, v] of Object.entries(mod.stats || {})) add(k, v * stacks);
    }
  }
  return out;
}

// Regular shrine buffs (PoB CalcPerform.lua shrine section). Sub-effects
// with no engine channel are omitted: Brutal stun/knockback, Echoing
// repeat, Gloom explode, Greater nova/skeletons, Resonating
// charge-on-hit/kill chances. Diamond is a crit-chance override in PoB;
// critChance +1 is the closest channel and the engine caps crit chance
// below 100%, so it is not exact.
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
// Radiance: minion level = player level up to 85, life multiplier 12.
const ALLY_LIFE = [15,16,18,20,22,24,27,29,32,35,38,41,44,48,52,56,60,65,70,75,81,87,93,99,106,114,121,130,138,148,158,168,179,190,203,215,229,244,259,275,292,310,328,348,369,392,415,440,465,493,522,552,584,618,653,691,730,772,816,862,910,961,1015,1072,1131,1194,1260,1329,1402,1478,1559,1644,1733,1827,1926,2029,2138,2253,2373,2500,2633,2773,2919,3074,3236];
export function sentinelBaseLife(level) {
  const lv = Math.min(85, Math.max(1, Math.floor(level) || 1));
  return Math.floor(ALLY_LIFE[lv - 1] * 12);
}

export function ascSystemStats(s, flags) {
  const a = s.ascSys || newAscSys();
  const p = a.panel || {};
  const out = {};
  const now = s.elapsed;
  const add = (k, v) => { if (v) out[k] = (out[k] || 0) + v; };
  const e = s.enemy?.hp > 0 ? s.enemy : null;
  const rareOrUnique = e ? (e.rareCount || 0) + (e.isBoss ? 1 : 0) : 0;
  const allies = aliveUnits(s).filter(u => u.kind !== 'totem');
  const minions = allies.length;
  const golems = allies.filter(u => u.kind === 'golem').length;
  const totems = totemCount(s);
  const corpses = s.allies?.corpses || 0;
  const traps = deploymentCount(s, 'trap');
  const mines = deploymentCount(s, 'mine');
  const rage = s.rage?.value || 0;
  const lifeFrac = p.lifeFrac ?? 1;
  const esFrac = p.esFrac ?? 1;
  const onFlask = flaskActive(s);
  const phasing = (s.phasingUntil || 0) > now || !!flags.phasing;
  const arcane = (s.arcaneSurgeUntil || 0) > now;
  const elusive = (s.elusiveUntil || 0) > now;
  const fortified = (s.fortifyTimer || 0) > 0;

  // --- node conditions (per-charge / tags / recent / combat) ---
  for (const [k, v] of Object.entries(ascConditionStats(s, a))) add(k, v);

  // --- conditional damage ---
  if (flags.moreDamageVsUniquePct && e?.isBoss)
    add('moreDamagePct', flags.moreDamageVsUniquePct);
  if (flags.rampDamageVsRarePct && e && (e.isBoss || e.rarity === 'rare'))
    add('moreDamagePct', Math.min(flags.rampDamageVsRarePct,
      Math.floor(Math.max(0, now - (e.startedAt ?? now)) / 2) / 100));
  if (flags.moreDamageAtMostOneRarePct && rareOrUnique <= 1)
    add('moreDamagePct', flags.moreDamageAtMostOneRarePct);
  if (flags.moreDamageLostEndurancePct &&
      now - (a.lastEnduranceLossAt ?? -99) < 8)
    add('moreDamagePct', flags.moreDamageLostEndurancePct);
  if (flags.moreDamageMaxFrenzyPct && chargeAtMax(s, 'frenzy'))
    add('moreDamagePct', flags.moreDamageMaxFrenzyPct);
  if (flags.moreDamagePerMasteryTypePct)
    add('moreDamagePct', flags.moreDamagePerMasteryTypePct * masteryTypeCount(s));
  if (flags.moreAttackPerSpellCastPct) {
    const casts = (a.spellCastTimes || []).filter(t => now - t < 8).length;
    add('moreDamagePct', Math.min(flags.moreAttackPerSpellCastCapPct || Infinity,
      flags.moreAttackPerSpellCastPct * casts));
  }
  if (flags.moreDamageWithAllyPct && allies.length >= 1)
    add('moreDamagePct', flags.moreDamageWithAllyPct);
  if (flags.moreDamageWithCorpsePct && corpses >= 1)
    add('moreDamagePct', flags.moreDamageWithCorpsePct);
  if (flags.moreDamagePerTotemPct)
    add('moreDamagePct', flags.moreDamagePerTotemPct * totems);
  // Final-repeat more damage is settled by the engine repeat channel
  // (finalRepeatMorePct / support repeats); do not add it again here.
  if (flags.damagePerTrapPct)
    add('damagePct', flags.damagePerTrapPct * traps);
  if (flags.attackPctPerFrenzy)
    add('attackPct', flags.attackPctPerFrenzy * chargeCount(s, 'frenzy'));
  // Convergence: 30% more Elemental Damage for 8 seconds after hitting
  // a Unique enemy (PoB CalcPerform.lua). Weighted by the panel's
  // elemental share so non-elemental damage is not inflated.
  const convergence = a.convergenceUntil > now;
  if (flags.convergenceOnUniqueHit && convergence)
    add('moreDamagePct', .3 * (p.elementalShare ?? 1));
  if (flags.areaWithoutConvergencePct && !convergence)
    add('areaOfEffectPct', flags.areaWithoutConvergencePct);
  if (flags.addedPhysIfCritRecentlyMin && recent(s, 'crit')) {
    add('attackMin', flags.addedPhysIfCritRecentlyMin);
    add('attackMax', flags.addedPhysIfCritRecentlyMax);
  }
  if (flags.periodicExtraPhysFirePct && now % 10 < 4)
    add('extraPhysFire', flags.periodicExtraPhysFirePct);
  if (flags.heartstopper) {
    // Every 10 seconds: 40% less damage from hits for 5s, then 40%
    // less damage over time for 5s. The pack model has one incoming
    // hit channel; the DoT half lands in damageTakenFromDotPct.
    if (now % 10 < 5) add('lessDamageTaken', .4);
    else add('damageTakenFromDotPct', -.4);
  }

  // --- conditional defence ---
  if (flags.lessPhysTakenMaxEndurancePct && chargeAtMax(s, 'endurance'))
    add('physicalReduction', flags.lessPhysTakenMaxEndurancePct);
  if (flags.lessElementalTakenMaxEndurancePct && chargeAtMax(s, 'endurance')) {
    add('fireResistance', flags.lessElementalTakenMaxEndurancePct);
    add('coldResistance', flags.lessElementalTakenMaxEndurancePct);
    add('lightningResistance', flags.lessElementalTakenMaxEndurancePct);
  }
  if (flags.physicalReductionPerEndurance)
    add('physicalReduction',
      flags.physicalReductionPerEndurance * chargeCount(s, 'endurance'));
  if (flags.chaosResistancePerEndurance)
    add('chaosResistance',
      flags.chaosResistancePerEndurance * chargeCount(s, 'endurance'));
  if (flags.physicalReductionPerMinion)
    add('physicalReduction', Math.min(flags.physicalReductionPerMinionCap || 1,
      flags.physicalReductionPerMinion * minions));
  if (flags.lessDamageTakenWithCorpsePct && corpses >= 1)
    add('lessDamageTaken', flags.lessDamageTakenWithCorpsePct);
  if (flags.lessDamageTakenWithTotemPct && totems >= 1)
    add('lessDamageTaken', flags.lessDamageTakenWithTotemPct);
  if (flags.lessDamageTakenLeechingPct && leeching(s))
    add('lessDamageTaken', flags.lessDamageTakenLeechingPct);
  if (flags.lessDamageTakenTauntedRecentlyPct && e?.tauntUntil > now)
    add('lessDamageTaken', flags.lessDamageTakenTauntedRecentlyPct);
  if (flags.tauntedLessDamagePct && e?.tauntUntil > now)
    add('lessDamageTaken', flags.tauntedLessDamagePct);
  if (flags.nearbyEnemyLessElementalPct)
    add('elementalHitTakenLessPct', flags.nearbyEnemyLessElementalPct);
  if (flags.lessDotFromHinderedPct && e?.hinderedUntil > now)
    add('damageTakenFromDotPct', -flags.lessDotFromHinderedPct);
  if (flags.enemyDamageTakenWithTotemPct && totems >= 1)
    add('enemyDamageTakenPct', flags.enemyDamageTakenWithTotemPct);
  if (flags.enemyPhysTakenMaimedPct && e?.maimUntil > now)
    add('enemyDamageTakenPct', flags.enemyPhysTakenMaimedPct);
  if (flags.maledictionOnCurse && enemyCursed(s, e)) {
    add('enemyDamageTakenPct', .1);
    add('lessDamageTaken', .1);
  }
  if (flags.enemyResistDownPhasing && phasing)
    add('enemyResistDown', flags.enemyResistDownPhasing);
  if (flags.exposureExtraResistDown && recent(s, 'exposure', 4))
    add('enemyResistDown', flags.exposureExtraResistDown);
  if (flags.periodicBlockPct && now % 5 < 2)
    add('block', flags.periodicBlockPct);
  if (flags.blockAttackedRecentlyPct && recent(s, 'hitEnemy'))
    add('block', flags.blockAttackedRecentlyPct);
  if (flags.spellBlockCastRecentlyPct && recent(s, 'castSpell'))
    add('spellBlock', flags.spellBlockCastRecentlyPct);
  if (flags.suppressedPreventedFullEsPct && esFrac >= 1)
    add('suppressedDamagePrevented', flags.suppressedPreventedFullEsPct);
  if (flags.elementalAilmentAvoidancePhasing && phasing)
    add('elementalAilmentAvoidance', flags.elementalAilmentAvoidancePhasing);
  if (flags.hitDamageUnlucky) add('moreDamagePct', -.1);
  // Stun immunity under its original condition.
  if ((flags.stunImmuneAtRage && rage >= flags.stunImmuneAtRage) ||
      (flags.stunImmuneLeeching && leeching(s)) ||
      (flags.stunImmuneWithEs && (s.barrier || 0) > 0) ||
      (flags.stunImmuneFortified && fortified) ||
      (flags.stunImmuneBlockedRecently && recent(s, 'block', 10)))
    out.stunImmune = 1;
  if (flags.bleedImmuneLeeching && leeching(s)) out.bleedImmune = 1;

  // --- onslaught / phasing / speed conditionals ---
  const onslaughtAsc = !!flags.onslaughtPermanent ||
    (flags.onslaughtFullFrenzy && chargeAtMax(s, 'frenzy')) ||
    (flags.onslaughtWithFiveAllies && allies.length >= 5);
  if (onslaughtAsc && !p.onslaughtActive) {
    // Onslaught: 20% increased attack/cast/movement speed, scaled by
    // increased Onslaught effect. Skipped when the panel already has
    // Onslaught from another source (it does not stack).
    const speed = .2 * (1 + (flags.onslaughtEffectPct || 0));
    add('attackSpeed', speed); add('castSpeed', speed);
    add('movementSpeed', speed);
    out.onslaughtAsc = 1;
  }
  if (flags.evadeMoreOnslaughtPct &&
      (onslaughtAsc || (s.onslaughtUntil || 0) > now || p.onslaughtActive))
    add('evasion', flags.evadeMoreOnslaughtPct * (p.evasion || 0));
  if (flags.movementSpeedFlaskPct && onFlask)
    add('movementSpeed', flags.movementSpeedFlaskPct);
  if (flags.attackSpeedFlaskPct && onFlask)
    add('attackSpeed', flags.attackSpeedFlaskPct);
  if (flags.movementSpeedOnKillPct && recent(s, 'kill', 20))
    add('movementSpeed', flags.movementSpeedOnKillPct);
  if (flags.attackSpeedFortifiedPct && fortified)
    add('attackSpeed', flags.attackSpeedFortifiedPct);
  if (flags.attackDamageFortifiedPct && fortified)
    add('attackPct', flags.attackDamageFortifiedPct);
  if (flags.armourEvasionFortifiedFlat && fortified) {
    add('armor', flags.armourEvasionFortifiedFlat);
    add('evasionRating', flags.armourEvasionFortifiedFlat);
  }
  if (flags.attackSpeedLeechingPct && leeching(s))
    add('attackSpeed', flags.attackSpeedLeechingPct);
  if (flags.speedLeechingEsPct && leeching(s, 'energyShield')) {
    add('attackSpeed', flags.speedLeechingEsPct);
    add('castSpeed', flags.speedLeechingEsPct);
  }
  if (flags.speedPerCorpseConsumedPct) {
    const consumed = (a.corpseConsumeEvents || [])
      .filter(t => now - t < 4).length;
    const speed = Math.min(flags.speedPerCorpseConsumedCapPct || Infinity,
      flags.speedPerCorpseConsumedPct * consumed);
    add('attackSpeed', speed); add('castSpeed', speed);
  }
  if (flags.attackSpeedPerRagePct)
    add('attackSpeed', flags.attackSpeedPerRagePct * rage);
  // Rite of Ruin tripled inherent Rage effects settle in
  // combat/rage.mjs applyRageStats (3.19 increased damage/speed).
  if (flags.lifeLossPerRagePct && rage &&
      now - Math.max(s.rage?.lastGain ?? -99, s.recent?.hitTaken ?? -99) > 4)
    add('lifeLossPctPerSecond', flags.lifeLossPerRagePct * rage);
  // Blitz / Challenger charges (duration 10s / 10s in the original;
  // refreshed on gain, capped by the node's maximum).
  if (flags.blitzMax && a.blitzUntil > now && a.blitz > 0) {
    const stacks = Math.min(flags.blitzMax, a.blitz);
    add('attackSpeed', (flags.attackSpeedMorePerBlitzPct || 0) * stacks);
    add('critChancePct', -(flags.critChanceReducedPerBlitzPct || 0) * stacks);
  }
  if (flags.challengerMax && a.challengerUntil > now && a.challenger > 0) {
    const speed = (flags.speedMorePerChallengerPct || 0) *
      Math.min(flags.challengerMax, a.challenger);
    add('attackSpeed', speed); add('movementSpeed', speed);
  }
  // Defy Pain: armour and leech cap per Defiance stack.
  if (a.defianceUntil > now && a.defiance > 0) {
    if (flags.armorPctPerDefiance)
      add('armorPct', flags.armorPctPerDefiance * a.defiance);
    if (flags.lifeLeechCapDefiancePct)
      add('lifeLeechCapPct', flags.lifeLeechCapDefiancePct);
    out.defianceStacks = a.defiance;
  }

  // --- recovery conditionals ---
  if (flags.leechIfKilledRecentlyPct && recent(s, 'kill')) {
    add('lifeLeech', flags.leechIfKilledRecentlyPct);
    add('manaLeech', flags.leechIfKilledRecentlyPct);
  }
  if (flags.spellLifeLeechArcanePct && arcane)
    add('lifeLeech', flags.spellLifeLeechArcanePct);
  // Tukohama totem leech settles on the totems' own damage (engine
  // deployment pulse + allies pack totems), not as player life leech.
  if (flags.minionDamageLeechPct && minions >= 1)
    add('lifeLeech', flags.minionDamageLeechPct);
  if (flags.periodicLifeRegenPct && now % 4 < 1)
    add('lifeRegenPct', flags.periodicLifeRegenPct);
  if (flags.esRegenPerCorpsePct)
    add('esRegenPct', Math.min(.02, flags.esRegenPerCorpsePct * corpses));
  if (flags.manaRegenPerCorpseFlat)
    add('manaRegenFlat', Math.min(50, flags.manaRegenPerCorpseFlat * corpses));
  if (a.consumeRegenUntil > now) {
    if (flags.esRegenOnConsumeCorpsePct)
      add('esRegenPct', flags.esRegenOnConsumeCorpsePct / 2);
    if (flags.manaRegenOnConsumeCorpsePct)
      add('manaRegenPctOfMax', flags.manaRegenOnConsumeCorpsePct / 2);
  }
  if (flags.lifeRegenPerTrapMinePct) {
    const events = (a.trapMineEvents || []).filter(t => now - t < 4).length;
    add('lifeRegenPct', Math.min(flags.lifeRegenPerTrapMineCapPct || 1,
      flags.lifeRegenPerTrapMinePct * events));
  }
  if (flags.esRegenPerKillRecentlyPct) {
    const kills = (s.recentKills || []).filter(t => now - t < 4).length;
    add('esRegenPct', Math.min(flags.esRegenPerKillRecentlyCapPct || 1,
      flags.esRegenPerKillRecentlyPct * kills));
  }
  if (flags.lifeRegenPerTotemPct)
    add('lifeRegenPct', flags.lifeRegenPerTotemPct * totems);
  if (flags.manaRegenPerTotemPct)
    add('manaRegenPctOfMax', flags.manaRegenPerTotemPct * totems);
  if (flags.lifeRecoveryRateFireHitPct && recent(s, 'fireHitTaken'))
    add('lifeRecoveryRatePct', flags.lifeRecoveryRateFireHitPct);
  if (flags.recoveryRatePerMinionPct) {
    const rate = Math.min(flags.recoveryRatePerMinionCapPct || 1,
      flags.recoveryRatePerMinionPct * minions);
    add('lifeRecoveryRatePct', rate);
    add('energyShieldRecoveryRatePct', rate);
  }
  if (flags.manaRegenExposureRecentlyPct && recent(s, 'exposure'))
    add('manaRegenPctOfMax', flags.manaRegenExposureRecentlyPct);

  // --- area / accuracy / armour conversions ---
  if (flags.areaWithTotemPct && totems >= 1)
    add('areaOfEffectPct', flags.areaWithTotemPct);
  if (flags.areaConsumedCorpsePct && recent(s, 'consumeCorpse')) {
    add('areaOfEffectPct', flags.areaConsumedCorpsePct);
  }
  if (flags.areaArcaneSurgePct && arcane)
    add('areaOfEffectPct', flags.areaArcaneSurgePct);
  if (flags.areaPerMinePct)
    add('areaOfEffectPct', flags.areaPerMinePct * mines);
  if (flags.areaPerKillRecentlyPct) {
    const kills = (s.recentKills || []).filter(t => now - t < 4).length;
    add('areaOfEffectPct', Math.min(flags.areaPerKillRecentlyCapPct || 1,
      flags.areaPerKillRecentlyPct * kills));
  }
  if (flags.areaPerUnreservedManaCapPct)
    add('areaOfEffectPct', Math.min(flags.areaPerUnreservedManaCapPct,
      Math.floor((p.unreservedMana || 0) / 50) / 100));
  if (flags.attackSpeedPerAccuracy)
    add('attackSpeed', Math.floor((p.accuracy || 0) / 150) / 100);
  if (flags.accuracyFromStrength)
    add('accuracy', flags.accuracyFromStrength * (p.strength || 0));
  if (flags.accuracyMorePerFrenzyPct)
    add('accuracyPct', flags.accuracyMorePerFrenzyPct * chargeCount(s, 'frenzy'));
  if (flags.armourEvasionPerBlockChance) {
    const flat = flags.armourEvasionPerBlockChance * (p.block || 0) * 100;
    add('armor', flat); add('evasionRating', flat);
  }
  if (flags.bodyArmourDoubled && s.equipment?.chest?.stats?.armor)
    add('armor', s.equipment.chest.stats.armor);
  if (flags.armourAppliesElementalPct) {
    // X% of armour applies to that damage type: armour reduction
    // fraction at X% of the armour value (engine reduction formula).
    const frac = pct => {
      const armour = (p.armor || 0) * pct;
      return armour / (armour + 180 + s.level * 12);
    };
    if (flags.armourAppliesElementalPct)
      add('elementalHitTakenLessPct', frac(flags.armourAppliesElementalPct));
  }
  if (flags.armourFromReservedLifePct)
    add('armor', flags.armourFromReservedLifePct * (p.reservedLife || 0));
  if (flags.armourFromReservedManaPct)
    add('armor', flags.armourFromReservedManaPct * (p.reservedMana || 0));
  if (flags.esFromReservedManaPct)
    add('energyShield', flags.esFromReservedManaPct * (p.reservedMana || 0));
  if (flags.esFromManaPct)
    add('energyShield', flags.esFromManaPct * (p.maxMana || 0));
  if (flags.esFromSpellBlock)
    add('energyShieldPct', p.spellBlock || 0);
  // Escape Artist: the engine conversion hardcodes the post-3.19
  // ratios (4 evasion per helmet ES, 1 ES per 8 chest evasion); top
  // up to this node's parsed ratio.
  if (flags.tricksterHelmetEvasion && s.equipment?.helmet?.stats?.energyShield)
    add('evasionRating', (flags.tricksterHelmetEvasion - 4) *
      s.equipment.helmet.stats.energyShield);
  if (flags.tricksterChestEs && s.equipment?.chest?.stats?.evasionRating)
    add('energyShield', (flags.tricksterChestEs - 1 / 8) *
      s.equipment.chest.stats.evasionRating);
  if (flags.maxFireResAppliesOthers) {
    add('maxColdResistance', p.maxFireResistanceBonus || 0);
    add('maxLightningResistance', p.maxFireResistanceBonus || 0);
  }
  if (flags.fireResAppliesOthersHalf) {
    add('coldResistance', (p.fireResistanceBonus || 0) / 2);
    add('lightningResistance', (p.fireResistanceBonus || 0) / 2);
  }
  if (flags.transfigurationOfMind)
    add('damagePct', .3 * (p.manaPctPool || 0));

  // --- crit conditionals ---
  if (flags.critMultiVsBurning && enemyAilment(e, 'ignite'))
    add('critMulti', flags.critMultiVsBurning);
  if (flags.critMultiVsFullLife && e && e.hp >= e.maxHp)
    add('critMulti', flags.critMultiVsFullLife);
  if (flags.critMultiVsNotLowLife && e && e.hp > e.maxHp * .5)
    add('critMulti', flags.critMultiVsNotLowLife);
  if (flags.critMultiVsLowLife && e && e.hp <= e.maxHp * .5)
    add('critMulti', flags.critMultiVsLowLife);
  if (flags.critMultiPerNearbyEnemy)
    add('critMulti', Math.min(flags.critMultiPerNearbyCap || 1,
      flags.critMultiPerNearbyEnemy * Math.max(0, (e?.packSize || 1) - 1)));
  if (flags.critChanceMoreVsFullLife && e && e.hp >= e.maxHp)
    add('critChancePct', 1 + (p.critChancePctPool || 0));
  if (flags.critChanceMoreVsLowLife && e && e.hp <= e.maxHp * .5)
    add('critChancePct', 1 + (p.critChancePctPool || 0));
  if (flags.critChanceMaxPower && chargeAtMax(s, 'power'))
    add('critChance', flags.critChanceMaxPower);
  if (flags.critChancePerPoison && e) {
    const poisons = (e.ailments || [])
      .filter(x => x.kind === 'poison' && x.remaining > 0).length;
    add('critChance', Math.min(flags.critChancePerPoisonCap || 1,
      flags.critChancePerPoison * poisons));
  }
  if (flags.critChancePctPerAttr)
    add('critChancePct', flags.critChancePctPerAttr *
      Math.min(p.strength || 0, p.intelligence || 0));
  if (flags.baseAttackCritChance && p.weaponBaseCrit != null)
    add('critChance', Math.max(0, flags.baseAttackCritChance - p.weaponBaseCrit));
  if (flags.spellCritFromWeapon && p.weaponBaseCrit != null &&
      (p.skillTags || []).includes('法术'))
    add('critChance', flags.spellCritFromWeapon ? p.weaponBaseCrit - .05 : 0);
  if (flags.penetrationVsChilledPct && e?.chillTime > 0)
    add('elementalPenetration', flags.penetrationVsChilledPct);

  // --- ailment infliction conditionals ---
  if (flags.shockMinEffect) {
    // Engine shock effect = 10% * (1 + non-damaging pool + shock
    // effect pool), capped at 50%; top the pool up to the minimum.
    const pool = (p.nonDamagingPool || 0) + (p.shockEffectPool || 0);
    add('shockEffectPct', Math.max(0, flags.shockMinEffect * 10 - 1 - pool));
  }
  if (flags.chillMinEffect) {
    const pool = (p.nonDamagingPool || 0) + (p.chillEffectPool || 0);
    add('chillEffectPct', Math.max(0, flags.chillMinEffect * 10 - 1 - pool));
  }
  if (flags.nonDamagingAilmentMoreEffect)
    add('nonDamagingAilmentEffect', 1 + (p.nonDamagingPool || 0));
  if (flags.lightningAilmentMoreIfHighestPct && p.highestDamageType === 'lightning')
    add('shockEffectPct', flags.lightningAilmentMoreIfHighestPct *
      (1 + (p.nonDamagingPool || 0) + (p.shockEffectPool || 0)));
  if (flags.coldAilmentMoreIfHighestPct && p.highestDamageType === 'cold')
    add('chillEffectPct', flags.coldAilmentMoreIfHighestPct *
      (1 + (p.nonDamagingPool || 0) + (p.chillEffectPool || 0)));
  if (flags.igniteMoreIfHighestPct && p.highestDamageType === 'fire')
    add('ignitePct', flags.igniteMoreIfHighestPct * (1 + (p.ignitePool || 0)));
  if (flags.lessFromChillEffectHalf && e?.chillTime > 0)
    add('lessDamageTaken', (e.chill || 0) / 2);
  if (flags.ignitedEnemyPhysToFire && enemyAilment(e, 'ignite'))
    // 40% of enemy physical damage converted to fire: the gain is the
    // resistance-vs-armour mitigation difference on that share.
    add('lessDamageTaken', Math.max(0, .4 *
      ((p.fireResistance || 0) - (p.physicalReduction || 0))));
  if (flags.poisonDurationPerPoisonPct && e) {
    const poisons = (e.ailments || [])
      .filter(x => x.kind === 'poison' && x.remaining > 0).length;
    add('poisonDurationPct', Math.min(1,
      flags.poisonDurationPerPoisonPct * poisons));
  }

  // --- allies / minions / auras ---
  if (flags.allySpeedPct && allies.length) {
    add('minionAttackSpeed', flags.allySpeedPct);
    add('minionCastSpeed', flags.allySpeedPct);
    add('minionMovementSpeed', flags.allySpeedPct);
  }
  if (flags.golemBuffEffectPerGolemPct)
    add('golemBuffEffectPct', flags.golemBuffEffectPerGolemPct * golems);
  if (flags.minionLifeMorePct)
    add('minionLifePct', flags.minionLifeMorePct * (1 + (p.minionLifePool || 0)));
  if (flags.minionDamageMorePct)
    add('minionPct', flags.minionDamageMorePct * (1 + (p.minionPctPool || 0)));
  if (flags.minionUnholyMight)
    add('minionPct', .3 * (1 + (p.minionPctPool || 0)));
  if (p.auraActive) {
    if (flags.auraGrantSpeedPct) {
      add('attackSpeed', flags.auraGrantSpeedPct);
      add('castSpeed', flags.auraGrantSpeedPct);
      add('minionAttackSpeed', flags.auraGrantSpeedPct);
      add('minionCastSpeed', flags.auraGrantSpeedPct);
    }
    if (flags.auraGrantPhysReductionPct)
      add('physicalReduction', flags.auraGrantPhysReductionPct);
    if (flags.auraGrantLifeRegenPct)
      add('lifeRegenPct', flags.auraGrantLifeRegenPct);
  }
  // Offerings also affect you, scaled by the reduced-effect line.
  if (flags.offeringAffectsYou) {
    const scale = 1 - (flags.offeringEffectOnYouLessPct || 0);
    const offerings = s.allies?.offerings
      ? Object.values(s.allies.offerings).filter(o => o && o.expiresAt > now)
      : (s.allies?.offering?.expiresAt > now ? [s.allies.offering] : []);
    for (const offering of offerings) {
      if (offering.skillId === 'flesh-offering' || offering.kind === 'flesh') {
        add('attackSpeed', (offering.attackSpeedPct || 0) / 100 * scale);
        add('castSpeed', (offering.castSpeedPct || 0) / 100 * scale);
        add('movementSpeed', (offering.movementSpeedPct || 0) / 100 * scale);
      } else if (offering.skillId === 'spirit-offering' || offering.kind === 'spirit') {
        add('critChancePct', (offering.criticalStrikeChancePct || 0) / 100 * scale);
        add('critMulti', (offering.criticalStrikeMultiplier || 0) / 100 * scale);
      } else if (offering.skillId === 'bone-offering' || offering.kind === 'bone') {
        add('block', (offering.blockChancePct || 0) / 100 * scale);
        add('spellBlock', (offering.spellBlockChancePct || 0) / 100 * scale);
      }
    }
  }
  if (flags.markEffectPerMaxPowerPct)
    add('markEffectPct', flags.markEffectPerMaxPowerPct *
      ((s.charges?.cap?.power || 3)));
  if (flags.lessFromUnmarkedPct && enemyMarked(s, e) && (e.packSize || 1) > 1)
    add('lessDamageTaken',
      flags.lessFromUnmarkedPct * ((e.packSize - 1) / e.packSize));
  if (flags.tauntedCantEvade && e?.tauntUntil > now)
    out.hitsCantBeEvaded = 1;
  if (flags.armourImpaledRecentlyFlat && recent(s, 'impale'))
    add('armor', flags.armourImpaledRecentlyFlat);
  if (flags.addedPhysPerImpaleMin && e?.impales?.length) {
    add('attackMin', flags.addedPhysPerImpaleMin * e.impales.length);
    add('attackMax', flags.addedPhysPerImpaleMax * e.impales.length);
  }
  if (flags.mineThrowSpeedDetonatedPct && recent(s, 'mineDetonate'))
    add('mineThrowSpeed', flags.mineThrowSpeedDetonatedPct);
  if (flags.mineHinder && mines >= 1)
    add('enemySlowPct', .4);
  if (flags.enemyCritMultiDown) {
    // Enemy crit multiplier = 1 + enemyCritExtra*(1-reducedExtra);
    // -30% multiplier points subtract .30 from the extra share.
    const extra = p.enemyCritExtra ?? .3;
    if (extra > 0)
      add('reducedExtraCritDamageTaken', Math.min(1, flags.enemyCritMultiDown / extra));
  }
  if (flags.poisonMoreFlaskChance && onFlask) {
    add('poisonMoreChance', flags.poisonMoreFlaskChance);
    add('poisonMorePct', 1);
  }
  if (flags.trapCostLessPct &&
      (p.trapMode || (p.skillTags || []).includes('陷阱')))
    add('manaDiscount', flags.trapCostLessPct);
  if (a.warcrySacrificedUntil > now &&
      (p.skillTags || []).includes('攻击'))
    add('moreDamagePct', .5);
  if (flags.attackDamageLuckyBlocked && recent(s, 'block', 20))
    out.hitLuckyFlask = 1;
  if (flags.ignorePhysReductionBlocked && recent(s, 'block', 20))
    out.ignorePhysicalReductionChance = 1;
  if (flags.dualWieldBonusDoubled && p.dualWielding) {
    add('attackSpeed', .1);
    add('block', .15);
  }
  if (flags.blockFromShieldHalf && p.shieldBlock)
    add('block', p.shieldBlock / 2);
  if (flags.fortificationFloor && !fortified) {
    // Fortitude: you have 20 Fortification permanently. The stack
    // count itself settles in tick; the damage reduction is 1% less
    // per stack in the engine hit path.
    out.fortificationFloor = flags.fortificationFloor;
  }

  // Charge-granting ascendancy procs need the charge system enabled
  // even when no other source registers it.
  if (flags.frenzyChargeOnRareHitChance || flags.randomChargeOnHitChance ||
      flags.powerChargeOnNonCritChance ||
      flags.enduranceChargePerSecondWarcry ||
      flags.enduranceChargeOnStunChance ||
      flags.frenzyChargeOnKillMainHandChance ||
      flags.enduranceChargeOnKillOffHandChance)
    out.chargeSource = 1;
  // --- 45-line batch conditionals ---
  // Unwavering Crusade: nearby allies' area folds into the pack
  // multiplier through the area channel (scoped-area decision).
  if (flags.allyAreaOfEffectPct && allies.length >= 1)
    add('areaOfEffectPct', flags.allyAreaOfEffectPct);
  // Illuminated Devotion: non-damaging ailments on you have reduced
  // effect while Arcane Surge is up (chill/shock taken channels).
  if (flags.arcaneNonDamagingAilmentLessPct && arcane) {
    add('chillEffectTakenPct', -flags.arcaneNonDamagingAilmentLessPct);
    add('shockEffectTakenPct', -flags.arcaneNonDamagingAilmentLessPct);
  }
  // Mistwalker: no extra crit damage while Elusive.
  if (flags.elusiveNoExtraCritDamage && elusive)
    add('reducedExtraCritDamageTaken', 1);
  // Unstoppable / One Step Ahead: action speed floor. The panel
  // action-speed pool is topped up to the floor here; the chill
  // multiplier on the action timer is floored in the engine.
  if (flags.actionSpeedFloor) {
    const floor = Math.min(1.08, flags.actionSpeedFloor);
    out.actionSpeedFloor = floor;
    add('actionSpeedPct', Math.max(0, floor - 1 - (flags.actionSpeedPct || 0)));
  }
  if (flags.movementSpeedFloor) out.movementSpeedFloor = 1;
  // Bastion of Elements: Primal Aegis pool cap from allocated
  // notables; absorption settles in defense.incomingParts.
  if (flags.primalAegisPerNotable)
    out.primalAegisCap = flags.primalAegisPerNotable * allocatedNotableCount(s);
  // Bone Armour buff: immune to bleeding while it is up.
  if (flags.boneArmour && a.boneArmourUntil > now) out.bleedImmune = 1;
  // Inspirational: placed-banner regeneration per Stage (Valour
  // consumed), for you and allies.
  if (flags.bannerRegenPerStagePct && s.placedBanner?.until > now) {
    const regen = flags.bannerRegenPerStagePct * (s.placedBanner.valour || 0);
    add('lifeRegenPct', regen);
    add('minionRegenPct', regen);
  }
  // --- post-3.19 subsystems (unique/cluster lines) ---
  if (flags.tailwind || flags.galeForce) {
    out.actionSpeedPct = Math.floor(8 * (1 + (flags.tailwindPerGale || 0) * a.gale)) / 100;
    if (flags.galeLessPerStack)
      out.lessDamageTaken = Math.min(.4, flags.galeLessPerStack * a.gale);
  }
  if (flags.barkskin && flags.barkSuppressPerMissing)
    out.suppressedDamagePrevented =
      flags.barkSuppressPerMissing * Math.max(0, 10 - a.bark);
  if (flags.fanaticism && a.fanaticUntil > now) {
    out.castSpeed = .75; out.areaOfEffectPct = .75; out.manaDiscount = .75;
  }
  if (flags.unboundAvatar && a.unboundUntil > now) {
    add('moreDamagePct', flags.unboundMoreElemental || 0);
    if (flags.unboundAilments) {
      out.freezeChance = 1; out.shockChance = 1; out.igniteChance = 1;
    }
  }
  if (flags.shrine && a.shrine && a.shrineUntil > now) {
    const scale = 1 + (flags.shrineEffectPct || 0);
    for (const [k, v] of Object.entries(a.shrine.stats))
      out[k] = (out[k] || 0) + v * scale;
  }
  if (flags.banner && a.bannerUntil > now)
    add('lifeRegenPct', (flags.bannerRegenPerValour || 0) * a.bannerValour);
  if (flags.hallowingFlame && a.hallowBuffUntil > now) {
    const amount = hallowingFlameExtra(s, flags.hallowMagnitudePct || 0);
    add('extraPhysFire', amount);
    out.hallowExtraPhysFireApplied = amount;
  }
  if (a.distiller?.diamond && flags.distillerCritPct)
    out.critChancePct = flags.distillerCritPct;
  if (a.distiller?.bismuth && flags.distillerPenetration)
    out.elementalPenetration = flags.distillerPenetration;
  if (a.distiller?.amethyst && flags.distillerExtraChaos)
    add('extraPhysChaos', flags.distillerExtraChaos);
  return out;
}

export function tickAscSystems(s, stats, dt, random) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys, now = s.elapsed;
  a.panel ??= {};
  // Capture finished-panel values for conditional settlement.
  if (stats && dt >= 0) {
    const parts = stats.damageParts || {};
    const total = Object.values(parts).reduce((n, v) => n + (v || 0), 0);
    a.panel = {
      // Only the fields passiveCombatCondition reads; storing the whole
      // stats object embeds cache signatures that go stale between
      // stepped and fast-forwarded simulation (replay divergence).
      stats: {fullLife: stats.fullLife, barrierMax: stats.barrierMax,
        chaosImmune: stats.chaosImmune},
      skillTags: stats.skillTags || a.panel.skillTags || [],
      lifeFrac: stats.fullLife ? s.playerHp / stats.fullLife : 1,
      esFrac: stats.barrierMax ? (s.barrier || 0) / stats.barrierMax : 1,
      accuracy: stats.accuracy || 0,
      strength: stats.strength || 0,
      intelligence: stats.intelligence || 0,
      block: stats.block || 0,
      spellBlock: stats.spellBlock || 0,
      evasion: stats.evasion || 0,
      critChance: stats.critChance || 0,
      critChancePctPool: stats.critChancePct || 0,
      nonDamagingPool: stats.nonDamagingAilmentEffect || 0,
      shockEffectPool: stats.shockEffectPct || 0,
      chillEffectPool: stats.chillEffectPct || 0,
      ignitePool: stats.ignitePct || 0,
      minionLifePool: stats.minionLifePct || 0,
      minionPctPool: stats.minionPct || 0,
      manaPctPool: stats.manaPct || 0,
      maxMana: stats.maxMana || 0,
      unreservedMana: stats.manaCap || 0,
      reservedMana: Math.max(0, (stats.maxMana || 0) - (stats.manaCap || 0)),
      reservedLife: Math.max(0, (stats.fullLife || 0) - (stats.maxHp || 0)),
      maxFireResistanceBonus: stats.maxFireResistance || 0,
      fireResistanceBonus: (stats.fireResistance || 0) - (stats.resistance || 0),
      supportRepeats: stats.supportRepeats || 1,
      dualWielding: !!stats.dualWielding,
      shieldBlock: stats.shieldBlockChance || 0,
      weaponBaseCrit: s.equipment?.weapon
        ? (baseDefinition(s.equipment.weapon)?.properties
            ?.critical_strike_chance || 0) / 10000 : null,
      elementalShare: total > 0
        ? ((parts.fire || 0) + (parts.cold || 0) + (parts.lightning || 0)) / total
        : 1,
      highestDamageType: total > 0
        ? Object.entries(parts).sort((x, y) => y[1] - x[1])[0]?.[0] : null,
      auraActive: Object.values(stats.persistentSkillStatus || {})
        .some(st => st.active && AURA_IDS.has(st.id)),
      onslaughtActive: !!stats.onslaughtActive,
      fireResistance: stats.fireResistance || 0,
      physicalReduction: stats.reduction || 0,
      armor: stats.armor || 0,
      trapMode: !!stats.trapMode,
      enemyCritExtra: stats.enemyCritExtra ?? .3,
    };
  }
  // Barkskin: gain 1 Bark each second if not hit by an attack recently.
  if (stats.barkskin) {
    if (a.barkLastAttackHitAt == null || now - a.barkLastAttackHitAt >= 4) {
      a.barkTimer += dt;
      while (a.barkTimer >= 1) {
        a.barkTimer -= 1; a.bark = Math.min(10, a.bark + 1);
      }
    } else a.barkTimer = 0;
  }
  // Harmony of Purpose shrine cycle (buff replaced every 10 seconds;
  // PoB data gives no separate duration).
  if (stats.shrine) {
    a.shrineTimer += dt;
    if (a.shrineTimer >= 10) {
      a.shrineTimer = 0;
      a.shrine = SHRINES[Math.floor(random(s) * SHRINES.length)];
      a.shrineUntil = now + 10;
    }
  }
  // Instruments of Zeal fanatic charges.
  if (stats.fanaticism && stats.fanaticGainPerSecond && s.recent?.hitEnemy != null &&
      now - s.recent.hitEnemy < 1) {
    a.fanaticTimer += dt;
    if (a.fanaticTimer >= 1) {
      a.fanaticTimer = 0;
      a.fanatic += 1;
      if (a.fanatic >= 1 + (stats.fanaticMaxBonus || 0)) {
        if (stats.fanaticLoseOnMax) a.fanatic = 0;
        else a.fanatic = 1 + (stats.fanaticMaxBonus || 0);
        a.fanaticUntil = now + (stats.fanaticDuration || 5);
      }
    }
  }
  if (stats.banner)
    a.valour = Math.min(50 + (stats.maxValourBonus || 0), a.valour);
  if (stats.sentinel && !a.sentinelSummoned) {
    a.sentinelSummoned = 1;
    a.sentinelHp = sentinelBaseLife(s.level);
  }
  // Fortitude floor: keep Fortification at the granted stacks.
  if (stats.fortificationFloor) {
    s.fortifyStacks = Math.max(s.fortifyStacks || 0, stats.fortificationFloor);
    s.fortifyTimer = Math.max(s.fortifyTimer || 0, 1);
  }
  // Trap/mine trigger events from deployment count drops (Pyromaniac
  // regeneration per trap triggered / mine detonated recently).
  {
    const count = deploymentCount(s, 'trap') + deploymentCount(s, 'mine');
    if (a.lastTrapMineCount != null && count < a.lastTrapMineCount)
      for (let i = 0; i < a.lastTrapMineCount - count; i++)
        a.trapMineEvents.push(now);
    a.lastTrapMineCount = count;
    a.trapMineEvents = a.trapMineEvents.filter(t => now - t < 4);
  }
  // Corpse consumption events (Corpse Pact / Essence Glutton).
  {
    const consumed = s.allies?.corpsesConsumed || 0;
    if (a.lastCorpsesConsumed != null && consumed > a.lastCorpsesConsumed) {
      for (let i = 0; i < consumed - a.lastCorpsesConsumed; i++)
        a.corpseConsumeEvents.push(now);
      a.consumeRegenUntil = now + 2;
      s.recent.consumeCorpse = now;
    }
    a.lastCorpsesConsumed = consumed;
    a.corpseConsumeEvents = a.corpseConsumeEvents.filter(t => now - t < 4);
  }
  // Recover life on flask use (Master Surgeon / Ascendant Pathfinder).
  if (stats.recoverLifeOnFlaskUsePct) {
    const uses = Object.entries(s.recent || {})
      .filter(([k]) => k.startsWith('flask_')).map(([, v]) => v);
    const latest = uses.length ? Math.max(...uses) : null;
    if (latest != null && a.lastFlaskUseAt != null && latest > a.lastFlaskUseAt)
      s.playerHp = Math.min(stats.maxHp,
        s.playerHp + stats.fullLife * stats.recoverLifeOnFlaskUsePct);
    if (latest != null) a.lastFlaskUseAt = latest;
  }
  // First to Strike, Last to Fall: Adrenaline on reaching low life.
  if (stats.adrenalineOnLowLife && a.panel.lifeFrac <= .5 &&
      s.playerHp > 0) {
    s.uniqueStates ??= {};
    if (!((s.uniqueStates.adrenalineUntil || 0) > now)) {
      s.uniqueStates.adrenalineUntil = now + 20;
      if (stats.recoverLifeOnAdrenalinePct)
        s.playerHp = Math.min(stats.maxHp,
          s.playerHp + stats.fullLife * stats.recoverLifeOnAdrenalinePct);
      if (stats.cleanseOnAdrenaline && s.playerAilments)
        s.playerAilments = {ignite: 0, chill: 0, shock: 0, freeze: 0, bleeds: []};
    }
  }
  // Time of Need periodic cleanse.
  if (stats.ailmentCleansePeriodic) {
    a.cleanseTimer += dt;
    if (a.cleanseTimer >= 4) {
      a.cleanseTimer = 0;
      if (s.playerAilments)
        s.playerAilments = {ignite: 0, chill: 0, shock: 0, freeze: 0, bleeds: []};
    }
  }
  // Withering Presence: inflict Withered every second.
  if (stats.witherPerSecond && s.enemy?.hp > 0) {
    a.witherTimer += dt;
    if (a.witherTimer >= 1) {
      a.witherTimer = 0;
      const e = s.enemy;
      e.playerWither = {stacks: Math.min(15, (e.playerWither?.stacks || 0) + 1),
        remaining: 15};
    }
  }
  // Endurance charge per second while warcry recently used (Valako).
  if (stats.enduranceChargePerSecondWarcry && recent(s, 'warcry')) {
    a.enduranceTimer += dt;
    if (a.enduranceTimer >= 1) {
      a.enduranceTimer = 0;
      grantSkillCharge(s.charges, 'endurance', () => roll(s));
    }
  }
  // Blitz on crit / power charge on non-crit: the engine stamps
  // recent.crit / recent.nonCrit after ascOnHit, so these settle on
  // the tick when the stamp changes (at most once per tick).
  if (stats.blitzMax && stats.blitzOnCrit && s.recent?.crit != null &&
      a.lastCritAt !== s.recent.crit) {
    a.lastCritAt = s.recent.crit;
    a.blitz = Math.min(stats.blitzMax, (a.blitzUntil > now ? a.blitz : 0) + 1);
    a.blitzUntil = now + 10;
  }
  if (stats.powerChargeOnNonCritChance && s.recent?.nonCrit != null &&
      a.lastNonCritAt !== s.recent.nonCrit) {
    a.lastNonCritAt = s.recent.nonCrit;
    if (roll(s) < stats.powerChargeOnNonCritChance)
      grantSkillCharge(s.charges, 'power', () => roll(s));
  }
  // Challenger charge on kill in Sand Stance; recover-on-kill per
  // mastery type (Polymath); flask charges from ailmented kills.
  if (s.recent?.kill != null && a.lastKillAt !== s.recent.kill) {
    const first = a.lastKillAt == null;
    a.lastKillAt = s.recent.kill;
    if (!first) {
      if (stats.challengerOnKillSand && s.stance === 'sand') {
        a.challenger = Math.min(stats.challengerMax || 10,
          (a.challengerUntil > now ? a.challenger : 0) + 1);
        a.challengerUntil = now + 10;
      }
      const types = masteryTypeCount(s);
      if (types > 0) {
        if (stats.recoverLifeOnKillPerMasteryType)
          s.playerHp = Math.min(stats.maxHp, s.playerHp +
            stats.fullLife * stats.recoverLifeOnKillPerMasteryType * types);
        if (stats.recoverEsOnKillPerMasteryType)
          s.barrier = Math.min(stats.barrierMax, (s.barrier || 0) +
            stats.barrierMax * stats.recoverEsOnKillPerMasteryType * types);
        if (stats.recoverManaOnKillPerMasteryType)
          s.mana = Math.min(stats.manaCap, (s.mana || 0) +
            stats.maxMana * stats.recoverManaOnKillPerMasteryType * types);
      }
    }
  }
  // War Bringer rage grant/sacrifice on gem warcry casts.
  if (stats.warcryRageGrant || stats.warcryRageSacrifice) {
    const lastCastAt = Math.max(-1,
      ...liveWarcryEffects(s).map(effect => effect.at));
    if (a.lastWarcryAt != null && lastCastAt > a.lastWarcryAt && s.rage) {
      const power = s.enemy?.isBoss ? 20 : 10;
      if (stats.warcryRageGrant && s.rage.value < 25)
        s.rage.value = Math.min(stats.rageCap || 50,
          s.rage.value + Math.floor(power / 5) * 10);
      if (stats.warcryRageSacrifice && s.rage.value >= 25) {
        s.rage.value -= 10;
        a.warcrySacrificedUntil = now + 4;
      }
      s.recent.warcry = now;
    }
    a.lastWarcryAt = lastCastAt;
  }
  if (stats.enduranceChargeOnStunChance && s.recent?.stunEnemy != null &&
      a.lastStunAt !== s.recent.stunEnemy) {
    a.lastStunAt = s.recent.stunEnemy;
    if (roll(s) < stats.enduranceChargeOnStunChance)
      grantSkillCharge(s.charges, 'endurance', () => roll(s));
  }
  // Frigid Wake: every 4 seconds freeze nearby chilled enemies
  // (unique: 33% chance; non-unique: always) for 0.6 seconds.
  if ((stats.freezeChilledPeriodic || stats.freezeChilledUniquePeriodic) &&
      s.enemy?.hp > 0 && s.enemy.chillTime > 0) {
    a.freezeTimer = (a.freezeTimer || 0) + dt;
    if (a.freezeTimer >= 4) {
      a.freezeTimer = 0;
      const unique = !!s.enemy.isBoss;
      if (unique ? (stats.freezeChilledUniquePeriodic && roll(s) < .33)
                 : stats.freezeChilledPeriodic)
        s.enemy.frozen = Math.max(s.enemy.frozen || 0, .6);
    }
  } else if (a.freezeTimer) a.freezeTimer = 0;
  // Bone Armour (Necromancer, level 20 granted skill; numbers from
  // the PoE wiki history page, not in repo data): 3s duration, 3s
  // cooldown that does not recover during the effect, buff takes
  // 70% of hit damage up to 2209 for you and each minion, bleed
  // immunity while up, 16 mana. Idle model auto-casts when ready
  // and an enemy is present, like other granted guard skills.
  if (stats.boneArmour && s.enemy?.hp > 0 && s.playerHp > 0 &&
      now >= (a.boneArmourReadyAt || 0) && (s.mana || 0) >= 16) {
    s.mana -= 16;
    const duration = 3 * (1 + (stats.skillDurationPct || 0));
    a.boneArmourUntil = now + duration;
    a.boneArmourLeft = 2209;
    a.boneArmourReadyAt = now + duration +
      3 / Math.max(.01, 1 + (stats.globalCooldownRecovery || 0));
    for (const unit of aliveUnits(s))
      if (unit.kind !== 'totem') unit.boneArmourLeft = 2209;
  }
  // Primal Aegis recharge: depleted pool refills after 10 seconds
  // (aegis recharge delay in the unique-skill data).
  if (stats.primalAegisCap > 0) {
    a.primalAegis ??= {value: stats.primalAegisCap, rechargeAt: 0};
    if (a.primalAegis.value < stats.primalAegisCap &&
        now >= (a.primalAegis.rechargeAt || 0) &&
        a.primalAegis.value <= 0)
      a.primalAegis.value = stats.primalAegisCap;
    else if (a.primalAegis.value > stats.primalAegisCap)
      a.primalAegis.value = stats.primalAegisCap;
  }
  // Endurance charge loss stamp (Valako more damage after losing one).
  {
    const count = chargeCount(s, 'endurance');
    if (a.lastEnduranceCount != null && count < a.lastEnduranceCount)
      a.lastEnduranceLossAt = now;
    a.lastEnduranceCount = count;
  }
}

export function ascOnSkillUse(s, stats) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  if (stats.galeForce) a.gale = Math.min(10, a.gale + 1);
  // Instruments of Virtue: stamp non-instant spell casts. The engine
  // calls this on hit; spell identity comes from the captured tags.
  if (stats.moreAttackPerSpellCastPct &&
      (a.panel?.skillTags || []).includes('法术')) {
    a.spellCastTimes = [...(a.spellCastTimes || [])
      .filter(t => s.elapsed - t < 8), s.elapsed];
  }
  if (stats.flaskDistiller) {
    a.distiller = {};
    for (const type of ['diamond', 'bismuth', 'amethyst']) {
      const slot = (s.flasks || [])
        .find(x => x.flask?.baseId === type && x.charges >= 3);
      if (slot) { slot.charges -= 3; a.distiller[type] = 1; }
    }
  }
}
export function inflictHallowingFlame(s, stats) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  a.hallow = Math.min(1 + (stats.hallowingLimit || 0), a.hallow + 1);
  a.hallowBuffUntil = s.elapsed + 6;
}
export function hallowingFlameExtra(s, magnitudePct) {
  const a = s.ascSys || newAscSys();
  if (!(a.hallowBuffUntil > s.elapsed)) return 0;
  return .25 * a.hallow * (1 + magnitudePct);
}

export function ascOnHit(s, stats, enemy) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys, now = s.elapsed;
  if (stats.hallowingFlame && enemy) inflictHallowingFlame(s, stats);
  if (enemy?.hp > 0) {
    const rareOrUnique = enemy.isBoss || enemy.rarity === 'rare';
    if (stats.frenzyChargeOnRareHitChance && rareOrUnique &&
        roll(s) < stats.frenzyChargeOnRareHitChance)
      grantSkillCharge(s.charges, 'frenzy', () => roll(s));
    if (stats.randomChargeOnHitChance &&
        roll(s) < stats.randomChargeOnHitChance) {
      const types = ['power', 'frenzy', 'endurance'];
      grantSkillCharge(s.charges,
        types[Math.floor(roll(s) * 3)], () => roll(s));
    }
    if (stats.ashOnHitChance && rareOrUnique &&
        roll(s) < stats.ashOnHitChance)
      enemy.ashUntil = now + 10;
    if (stats.blindBleedingChance && enemyAilment(enemy, 'bleed') &&
        roll(s) < stats.blindBleedingChance)
      enemy.blindUntil = now + 4;
    if (stats.maimBleedingOnHit && enemyAilment(enemy, 'bleed'))
      enemy.maimUntil = now + 4;
    if (stats.convergenceOnUniqueHit && enemy.isBoss &&
        now >= (a.convergenceReadyAt || 0)) {
      a.convergenceUntil = now + 8;
      a.convergenceReadyAt = now + 8;
    }
    if (stats.challengerOnRareHitChance && rareOrUnique &&
        s.stance === 'blood' && roll(s) < stats.challengerOnRareHitChance) {
      a.challenger = Math.min(stats.challengerMax || 10,
        (a.challengerUntil > now ? a.challenger : 0) + 1);
      a.challengerUntil = now + 10;
    }
    if (stats.fortifyOnHitChance && roll(s) < stats.fortifyOnHitChance) {
      const gain = 1 + Math.floor(stats.fortifyGainPct || 0);
      s.fortifyStacks = Math.min(20 + Math.floor(stats.fortifyMaxBonus || 0),
        (s.fortifyStacks || 0) + gain);
      s.fortifyTimer = 6 * (1 + (stats.fortifyDurationPct || 0));
    }
    if (stats.allyIntimidateOnHit && aliveUnits(s).length)
      enemy.intimidateUntil = now + 4;
    if (stats.allyUnnerveOnHit && aliveUnits(s).length)
      enemy.unnerveUntil = now + 4;
    if (stats.corpseSpawnChillShock && recent(s, 'consumeCorpse')) {
      enemy.chill = Math.max(enemy.chill || 0, .1);
      enemy.chillTime = Math.max(enemy.chillTime || 0, 2);
      enemy.shock = Math.max(enemy.shock || 0, .1);
      enemy.shockTime = Math.max(enemy.shockTime || 0, 2);
    }
  }
  // Avatar of the Wilds unbound fury (post-3.19 subsystem).
  if (stats.unboundAvatar && enemy && a.unboundUntil <= now) {
    const types = [];
    if (enemyAilment(enemy, 'ignite')) types.push('ignite');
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
  // 0.3s); at 10 stacks take reflected physical damage equal to
  // maximum life, then lose all Defiance.
  if (stats.defianceGainOnHit &&
      s.elapsed - (a.defianceLastGain ?? -99) >= .3) {
    a.defianceLastGain = s.elapsed;
    a.defiance = (a.defianceUntil > s.elapsed ? a.defiance : 0) + 1;
    a.defianceUntil = s.elapsed + 10;
    if (a.defiance >= 10) {
      a.defiance = 0; a.defianceUntil = 0;
      if (stats.defianceReflectAtMax && stats.fullLife)
        s.playerHp = Math.max(1, s.playerHp - stats.fullLife *
          (1 - (stats.reduction || 0)));
    }
  }
  if (stats.defianceMax && s.elapsed - (a.defianceLastGain ?? -99) >= .3) {
    a.defianceLastGain = s.elapsed;
    a.defiance = (a.defianceUntil > s.elapsed ? a.defiance : 0) + 1;
    a.defianceUntil = s.elapsed + 10;
    if (a.defiance >= stats.defianceMax) { a.defiance = 0; a.defianceUntil = 0; }
  }
  if (stats.galeLoseOnHit) a.gale = 0;
  if (stats.barkskin) {
    if (spell) {
      if (stats.barkLoseOnSpellHit) a.bark = Math.max(0, a.bark - 1);
    } else {
      a.bark = Math.max(0, a.bark - 1);
      a.barkLastAttackHitAt = s.elapsed;
    }
  }
  // Endurance charge to maximum chance (Unflinching) settles when a
  // charge would be gained; the engine grants the base charge, this
  // tops it up with the node's chance on hit taken.
  if (stats.enduranceChargeMaxChance && s.charges?.enabled &&
      roll(s) < stats.enduranceChargeMaxChance)
    grantChargesToMax(s.charges, 'endurance', () => roll(s));
}
