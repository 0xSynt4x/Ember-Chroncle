import {POB_PERSISTENT_AURA_GEMS, POB_PERSISTENT_EFFECT_GEMS, resolvePersistentDeployment, resolvePobPersistentAuraGem} from './pob-persistent-effect-rules.mjs';
import {gemRequirementReason, resolveGemLevel, gemSupportManaMultiplier} from './gem-levels.mjs';
import {canSupport} from './skill-data.mjs';
import {equippedGemGroups} from './gem-loadout.mjs';
import {gemRuntimeFor} from './gem-runtime.mjs';
import {baseDefinition} from '../items/item-bases.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {LINKED_RESERVATION_GEMS,linkedReservationPct,blessingForGroup,divineBlessingCost,reservationSupportForGroup} from './reservation-links.mjs';
import {paymentPool,paySkillCost} from '../combat/survival.mjs';
import {itemSocketedLines} from './unique-socketed.mjs';
import {isBannerId} from './trap-mine-banner.mjs';
import {vaalBaseSkillId} from './vaal-base.mjs';
import {gemDefinition} from './gem-instances.mjs';

const persistentAuraIds = new Set(POB_PERSISTENT_AURA_GEMS.map(gem => gem.id));
// Enemy-side auras (Pride, Flesh and Stone) do not buff the player or
// allies; their values land on the enemy instead.
const enemyAuraIds = new Set(['pob-pride', 'pob-flesh-and-stone']);
// Aura values allies actually receive (consumed in allies.mjs). Fields
// outside this set (clarity mana regen, discipline energy shield,
// malevolence duration) have no ally model and stay player-only.
const allyAuraStatFields = new Set([
  'damagePct', 'regen', 'resistance', 'resistCap',
  'armor', 'armorMorePct', 'evasionRating', 'evasionMorePct',
  'attackSpeed', 'castSpeed', 'movementSpeed', 'accuracy',
  'critChancePct', 'spellCritChancePct', 'spellMorePct',
  'fireResistance', 'coldResistance', 'lightningResistance',
  'maxFireResistance', 'maxColdResistance', 'maxLightningResistance',
  'extraPhysCold', 'coldMorePct', 'dotMorePct',
  'fireMin', 'fireMax', 'attackLightningMin', 'attackLightningMax',
  'spellLightningMorePct',
]);
// Aura/herald effect scaling truncates integer stats toward zero, as in
// the original: flat values to whole points, percentage values to whole
// percentage points (e.g. max resistance 5% at 150% effect is 7%).
const flatIntegerFields = new Set([
  'armor', 'evasionRating', 'energyShield', 'accuracy', 'regen',
  'bonusManaRegen', 'fireMin', 'fireMax', 'attackColdMin', 'attackColdMax',
  'spellColdMin', 'spellColdMax', 'attackLightningMin', 'attackLightningMax',
  'spellLightningMin', 'spellLightningMax',
]);
const percentIntegerFields = new Set([
  'attackSpeed', 'castSpeed', 'movementSpeed', 'resistance',
  'fireResistance', 'coldResistance', 'lightningResistance',
  'maxFireResistance', 'maxColdResistance', 'maxLightningResistance',
  'critChancePct', 'spellCritChancePct', 'extraPhysFire', 'extraPhysCold',
  'armorMorePct', 'evasionMorePct', 'coldMorePct', 'spellMorePct',
  'spellLightningMorePct', 'spellFireMorePct', 'dotMorePct',
  'skillDurationPct', 'energyShieldRechargePct', 'firePct', 'coldPct',
  'lightningPct', 'enemyPhysicalDamageTakenPct',
  'enemyPhysicalDamageTakenMaxPct', 'bloodPhysicalHitTaken',
  'sandAttackHitTaken',
]);
function truncateAuraValue(key, value) {
  if (flatIntegerFields.has(key)) return Math.trunc(value + 1e-9);
  if (percentIntegerFields.has(key))
    return Math.trunc(value * 100 + Math.sign(value) * 1e-9) / 100;
  return value;
}

function equipmentRequirementReason(state, requirement) {
  if (requirement === 'staff' && state.equipment?.weapon?.weaponType !== 'staff') return '需要装备长杖';
  if (requirement === 'shield' && baseDefinition(state.equipment?.offhand)?.type !== 'Shield') return '需要装备盾牌';
  return '';
}

export function persistentSkillRuntime(state, stats) {
  const definitionsById = new Map(POB_PERSISTENT_EFFECT_GEMS.map(gem => [gem.id, gem]));
  return equippedGemGroups(state).flatMap(group => [
    ...group.persistent,
    // Vaal aura gems also grant the normal aura (original): reserve it
    // alongside the Vaal buff cast, same level/quality/supports.
    ...group.active.flatMap(member => {
      const baseId = member.instance && vaalBaseSkillId(member.instance.definitionId);
      const baseDefinition = baseId && definitionsById.has(baseId)
        ? gemDefinition(baseId) : null;
      return baseDefinition
        ? [{...member, definition:baseDefinition, vaalBase:true,
            vaalDefinitionId:member.instance.definitionId}]
        : [];
    }),
  ].flatMap(member => {
    const {definition, instance, qualityBonus} = member;
    const adapter = definition && definitionsById.get(definition.id);
    if (!instance || !definition || !adapter) return [];

    const runtime = gemRuntimeFor(state, instance.id);
    const level = resolveGemLevel(definition.id, instance.level + (member.levelBonus || 0), stats, true).level;
    const status = {
      id:definition.id,
      instanceId:instance.id,
      enabled:runtime.reservationPool !== 'none',
      active:false,
      pool:runtime.reservationPool,
      level,
      quality:instance.quality + qualityBonus,
      equipmentSlot:group.equipmentSlot,
      socketIndex:member.socketIndex,
      linkGroupId:group.id,
      vaalBase:member.vaalBase || false,
      vaalDefinitionId:member.vaalDefinitionId || null,
      description:adapter.description,
      unsupportedMechanics:adapter.unsupportedMechanics,
      sourceMissingMechanics:adapter.sourceMissingMechanics,
      unsupportedQualityMechanics:adapter.unsupportedQualityMechanics,
    };
    if (!status.enabled) return [{...status, pauseReason:'已停用'}];
    // Level bonuses raise the effect level only; requirements always
    // read the gem's own trained level (2026-12-30 boundary).
    const pauseReason = stats.inactiveEquipment?.[group.equipmentSlot]?.reason ||
      gemRequirementReason(state, definition.id, stats, instance.level) ||
      equipmentRequirementReason(state, adapter.equipmentRequirement);
    if (pauseReason) return [{...status, pauseReason}];

    let resolved = resolvePobPersistentAuraGem(definition.id, level, status.quality);
    // Spellslinger/Autoexertion reserve per linked skill (original formula
    // in reservation-links.mjs); Automation reserves nothing.
    if (LINKED_RESERVATION_GEMS[definition.id]) {
      const kind = LINKED_RESERVATION_GEMS[definition.id].kind;
      const pct = linkedReservationPct(group, definition.id, stats, member =>
        kind === 'warcry'
          ? (member.definition?.tags ?? []).some(t => t === 'warcry' || t === '战吼')
            || (member.definition?.skillTypes ?? []).includes('Warcry')
          : (member.definition?.tags ?? []).includes('法术')
            && !(member.definition?.roles ?? []).includes('persistent'));
      resolved = {...resolved, reservation: Object.freeze({...resolved.reservation,
        manaPct: pct / 100, manaPercentPresent: true, manaFlat: null})};
      status.linkedReservationPct = pct;
    }
    // Blessing supports convert the aura reservation (divine: one-time
    // cost + duration; eternal: free, disables other mana reservations;
    // guardian: free, needs a living guardian minion).
    const blessing = blessingForGroup(group, definition, stats);
    if (blessing) {
      status.blessing = {...blessing,
        cost: blessing.type === 'divine'
          ? divineBlessingCost(blessing, resolved.reservation, stats) : 0};
      resolved = {...resolved, reservation: Object.freeze({...resolved.reservation,
        manaPct: 0, manaPercentPresent: true, manaFlat: null,
        lifePct: 0, lifePercentPresent: false, lifeFlat: null})};
    }
    // Arrogance reserves life instead of mana; Generosity removes the
    // aura from the player and boosts it on allies (applied in
    // applyAuras). The reservation multiplier (Arrogance 201% at lv20)
    // flows through the generic support-multiplier path below.
    const reservationSupport = reservationSupportForGroup(group, definition, stats);
    if (reservationSupport.arrogance) status.arrogance = reservationSupport.arrogance;
    if (reservationSupport.generosity) status.generosity = reservationSupport.generosity;
    // Socketed-gem lines on the item itself: Prism Guardian reserves
    // life, Essence Worm reserves nothing, reservation efficiency
    // lines (Devouring Diadem, Victario's, Vivinsect) scope to gems
    // socketed in that item.
    const socketedLines = itemSocketedLines(state.equipment?.[group.equipmentSlot]);
    if (socketedLines?.noReservation) {
      resolved = {...resolved, reservation: Object.freeze({...resolved.reservation,
        manaPct: 0, manaPercentPresent: true, manaFlat: null,
        lifePct: 0, lifePercentPresent: false, lifeFlat: null})};
    }
    // Inspirational: banner skills have no reservation. (The valour
    // banner system currently reserves nothing either; this keeps
    // the line true if a banner reservation is ever wired.)
    if (stats.bannerNoReservation && isBannerId(definition.id)) {
      resolved = {...resolved, reservation: Object.freeze({...resolved.reservation,
        manaPct: 0, manaPercentPresent: true, manaFlat: null,
        lifePct: 0, lifePercentPresent: false, lifeFlat: null})};
    }
    status.socketedEfficiency = socketedLines?.reservationEfficiency || 0;
    // Blood Magic reserves life instead of mana.
    const pool = (status.arrogance || stats.bloodMagic || socketedLines?.reservationLife) && runtime.reservationPool !== 'none' && !blessing
      ? 'life' : runtime.reservationPool;
    // Linked supports scale reservation by their mana multiplier
    // (Enlighten 92% at lv3, Increased Duration 140%, Generosity 100%...),
    // as in the original. Unmodifiable reservations ignore it.
    let reservationMultiplier = 1;
    for (const support of group.supports) {
      if (!support.instance || !canSupport(support.definition, definition)) continue;
      const supportLevel = resolveGemLevel(support.definition.id,
        support.instance.level, stats, true).level;
      reservationMultiplier *= gemSupportManaMultiplier(support.definition.id, supportLevel);
    }
    if (reservationMultiplier !== 1 && !resolved.reservation.manaPctUnmodifiable && !status.blessing && !LINKED_RESERVATION_GEMS[definition.id]) {
      const r = resolved.reservation;
      resolved = {...resolved, reservation: Object.freeze({...r,
        manaPct: r.manaPct * reservationMultiplier,
        lifePct: r.lifePct * reservationMultiplier,
        manaFlat: r.manaFlat === null ? null : r.manaFlat * reservationMultiplier,
        lifeFlat: r.lifeFlat === null ? null : r.lifeFlat * reservationMultiplier})};
    }
    if (adapter.mine) status.mine = resolvePersistentDeployment(definition.id, level, status.quality);
    if (adapter.stance) {
      const base = GEM_LEVEL_DATA[definition.id].levelRows[level - 1].cooldown;
      status.stanceCooldown = base / Math.max(.01, 1 + resolved.stats.stanceCooldownRecovery
        + (stats.stanceCooldownRecoveryPct || 0) + (stats.globalCooldownRecovery || 0));
    }
    // Maim Support linked to Flesh and Stone: maimed enemies take an
    // additional 10% increased physical damage (support constant),
    // scaled by the support's maim-effect quality.
    if (definition.id === 'pob-flesh-and-stone') {
      const maim = group.supports.find(support => support.instance
        && support.definition?.id === 'pob-support-maim');
      if (maim) {
        const maimQuality = maim.instance.quality + (maim.qualityBonus || 0);
        resolved = {...resolved, stats: Object.freeze({...resolved.stats,
          bloodPhysicalHitTaken: (resolved.stats.bloodPhysicalHitTaken || 0)
            + .10 * (1 + maimQuality / 100)})};
        status.maimSupport = true;
      }
    }
    return [{...status, ...resolved, id:definition.id, instanceId:instance.id, pool,
      vaalBase:status.vaalBase, vaalDefinitionId:status.vaalDefinitionId,
      socketedEfficiency:status.socketedEfficiency,
      blessing:status.blessing, linkedReservationPct:status.linkedReservationPct,
      arrogance:status.arrogance, generosity:status.generosity,
      maimSupport:status.maimSupport,
      equipmentSlot:group.equipmentSlot, socketIndex:member.socketIndex, linkGroupId:group.id}];
  }));
}

function manaReservation(reservation, stats, extraEfficiency = 0) {
  const base = reservation.manaPercentPresent
    ? stats.maxMana * reservation.manaPct
    : reservation.manaFlat;
  const efficiency = reservation.manaPctUnmodifiable ? 1
    : 1 + (stats.manaReservationEfficiency || 0) + extraEfficiency;
  return Math.max(0, Math.ceil(base / efficiency - 1e-9));
}

// Named-aura reservation efficiency passives (cluster notables such as
// "Hatred has 50% increased Mana Reservation Efficiency"): each aura has
// its own scoped stat channel, applied only to that aura.
const NAMED_AURA_RESERVATION_EFFICIENCY = {
  'pob-anger': 'angerReservationEfficiency',
  'pob-determination': 'determinationReservationEfficiency',
  'pob-discipline': 'disciplineReservationEfficiency',
  'pob-grace': 'graceReservationEfficiency',
  'pob-haste': 'hasteReservationEfficiency',
  'pob-hatred': 'hatredReservationEfficiency',
  'pob-malevolence': 'malevolenceReservationEfficiency',
  'pob-pride': 'prideReservationEfficiency',
  'pob-purity-of-fire': 'purityOfFireReservationEfficiency',
  'pob-purity-of-ice': 'purityOfIceReservationEfficiency',
  'pob-purity-of-lightning': 'purityOfLightningReservationEfficiency',
  'pob-wrath': 'wrathReservationEfficiency',
  'pob-zealotry': 'zealotryReservationEfficiency',
  'pob-precision': 'precisionReservationEfficiency',
  'pob-vitality': 'vitalityReservationEfficiency',
  'pob-clarity': 'clarityReservationEfficiency',
  'pob-purity-of-elements': 'purityOfElementsReservationEfficiency',
  'pob-herald-of-thunder': 'heraldThunderReservationEfficiency',
};

// Named-aura increased effect (corruption implicits such as
// "Wrath has (20-30)% increased Aura Effect"): scoped to that aura only,
// joining the same increased-effect sum as auraEffectPct.
const NAMED_AURA_EFFECT = {
  'pob-anger': 'angerAuraEffectPct',
  'pob-determination': 'determinationAuraEffectPct',
  'pob-discipline': 'disciplineAuraEffectPct',
  'pob-grace': 'graceAuraEffectPct',
  'pob-haste': 'hasteAuraEffectPct',
  'pob-hatred': 'hatredAuraEffectPct',
  'pob-malevolence': 'malevolenceAuraEffectPct',
  'pob-pride': 'prideAuraEffectPct',
  'pob-purity-of-fire': 'purityOfFireAuraEffectPct',
  'pob-purity-of-ice': 'purityOfIceAuraEffectPct',
  'pob-purity-of-lightning': 'purityOfLightningAuraEffectPct',
  'pob-purity-of-elements': 'purityOfElementsAuraEffectPct',
  'pob-wrath': 'wrathAuraEffectPct',
  'pob-zealotry': 'zealotryAuraEffectPct',
  'pob-vitality': 'vitalityAuraEffectPct',
  'pob-clarity': 'clarityAuraEffectPct',
};

// Tag-scoped reservation efficiency passives (herald/stance/mine skills).
function scopedReservationEfficiency(id, selected, stats) {
  const tags = GEM_LEVEL_DATA[id]?.tags || [];
  let extra = 0;
  if (tags.includes('herald')) extra += stats.heraldReservationEfficiency || 0;
  if (tags.includes('stance')) extra += stats.stanceReservationEfficiency || 0;
  if (selected.mine) extra += stats.mineReservationEfficiency || 0;
  const named = NAMED_AURA_RESERVATION_EFFICIENCY[id];
  if (named) extra += stats[named] || 0;
  return extra;
}

function lifeReservation(reservation, stats) {
  const hasNativeLifeReservation = reservation.lifePercentPresent || reservation.lifeFlat !== null;
  const percentPresent = hasNativeLifeReservation
    ? reservation.lifePercentPresent
    : reservation.manaPercentPresent;
  const percentage = hasNativeLifeReservation ? reservation.lifePct : reservation.manaPct;
  const flat = hasNativeLifeReservation ? reservation.lifeFlat : reservation.manaFlat;
  const base = percentPresent ? stats.maxHp * percentage : flat;
  const efficiency = 1 + (stats.lifeReservationEfficiency || 0);
  return Math.max(0, Math.ceil(base / efficiency - 1e-9));
}

export function armedMineSignature(state) {
  let signature = '';
  for (const instance of state.deployments?.instances ?? []) {
    if (instance.kind === 'mine' && instance.detonation === 'armed') signature += instance.id + '/' + instance.count + ',';
  }
  return signature;
}

function applyMineAura(stats, mine, count) {
  // Skills/act_int.lua limits SelfCritChance and DamageTaken per active mine stack.
  // Demolitions Specialist: 150% increased effect of auras from
  // mines joins the same increased-effect pool.
  const effect = 1 + (stats.auraEffectPct || 0) + (mine.mineAuraEffect || 0)
    + (stats.mineAuraEffectPct || 0);
  if (mine.enemyCritChancePct) {
    stats.mineCritChancePct = Math.min(5, stats.mineCritChancePct + mine.enemyCritChancePct * effect * count);
  }
  if (mine.enemyDamageTakenPct) {
    stats.mineDamageTakenPct = Math.min(1.5, stats.mineDamageTakenPct + mine.enemyDamageTakenPct * effect * count);
  }
  // Stored negative; strongest exposure (most negative) wins.
  if (mine.fireExposure) stats.mineFireExposure = Math.min(stats.mineFireExposure, -mine.fireExposure * effect);
  // Pyroclast added fire taken: per armed mine, capped (raw level-row
  // units; the engine scales to game damage magnitude).
  if (mine.addedFireTakenMax) {
    const perMine = (mine.addedFireTakenMin + mine.addedFireTakenMax) / 2;
    const cap = (mine.addedFireTakenLimitMin + mine.addedFireTakenLimitMax) / 2;
    stats.mineAddedFireTakenRaw = Math.min(cap,
      (stats.mineAddedFireTakenRaw || 0) + perMine * effect * count);
  }
}

export function applyAuras(state, stats, minion, persistentSkills = []) {
  const damageGrantedPerAura = stats.auraDamagePct || 0;
  // Life reservation efficiency comes only from real sources (passives,
  // gear); there is no intelligence formula in the original.
  stats.lifeReservationEfficiency = stats.lifeReservationEfficiencyBonus || 0;
  // Eternal Blessing: while its aura is up, non-blessing skills that
  // reserve mana are disabled (original), including summon/herald
  // reservations settled below. One blessing at a time.
  const eternalBlessing = persistentSkills.some(selected =>
    selected.blessing?.type === 'eternal' && !selected.pauseReason);
  stats.eternalBlessingActive = eternalBlessing;
  stats.allyAuraCoverage = stats.supremeEgo ? 0 : Math.min(1, .5 * (1 + (stats.auraAreaPct || 0)));
  stats.allyAura = {};
  stats.skillAuraDamagePct = 0;
  stats.auraReservations = {};
  stats.persistentSkillStatus = {};
  stats.armedMineSignature = armedMineSignature(state);
  stats.mineCritChancePct = 0;
  stats.mineDamageTakenPct = 0;
  stats.mineFireExposure = 0;
  stats.mineAddedFireTakenRaw = 0;
  stats.heraldPurityPhysicalMore = 0;
  stats.stance = 'blood';
  stats.lifeReservedPct = 0;
  stats.resistCap = .75;
  stats.suspendedPersistentSkills = [];
  stats.auraHeraldCount = 0;
  stats.minionReservationActive = minion?.available !== false;

  const eternalUp = persistentSkills.some(selected =>
    selected.blessing?.type === 'eternal' && !selected.pauseReason);
  if (eternalUp && minion && (minion.manaPercent || minion.lifePercent)) {
    stats.minionReservationActive = false;
    stats.suspendedMinionReservation = true;
  }
  if (minion && (minion.manaPercent || minion.lifePercent) && !eternalUp) {
    const lifeEfficiency = 1 + stats.lifeReservationEfficiency;
    const manaEfficiency = 1 + (stats.manaReservationEfficiency || 0);
    const auraMore = stats.supremeEgo && minion.aura ? 1.4 : 1;
    // Blood Magic reserves life instead of mana.
    const mana = stats.bloodMagic ? 0
      : Math.ceil(stats.maxMana * minion.manaPercent / 100 * auraMore / manaEfficiency - 1e-9);
    const life = minion.lifePercent || stats.bloodMagic
      ? Math.ceil((minion.lifePercent || minion.manaPercent * auraMore) / lifeEfficiency - 1e-9) / 100
      : 0;
    const eternalDisabled = eternalBlessing && mana > 0;
    const active = !eternalDisabled && stats.minionReservationActive && stats.manaCap >= mana &&
      (!life || !stats.chaosInoculation && life <= .900001);
    const more = stats.supremeEgo && minion.aura && stats.maxMana
      ? Math.floor(mana * 50 / stats.maxMana) / 100
      : 0;

    stats.minionReservation = {...minion, mana, life, active,
      ...(eternalDisabled ? {pauseReason:'永恒祝福期间非祝福保留技能停用'} : {})};
    if (minion.aura) stats.minionReservation.more = more;
    stats.minionAuraEffect = (1 + (stats.auraEffectPct || 0)) * (1 + more);
    if (!active) stats.suspendedMinionReservation = true;
    stats.minionReservationActive = active;
    if (active) {
      stats.manaCap -= mana;
      stats.lifeReservedPct += life;
    }
  }

  // "Auras from your Skills have X% increased Effect on you" (plus the
  // per-herald variant, capped): player-side only, never the ally share.
  // Heralds affecting you are the enabled, unpaused herald skills.
  const heraldsAffectingYou = persistentSkills.filter(selected =>
    !selected.pauseReason && selected.enabled !== false &&
    (GEM_LEVEL_DATA[selected.id]?.tags || []).includes('herald')).length;
  const auraEffectOnYou = (stats.auraEffectOnYouPct || 0) + Math.min(
    stats.auraEffectOnYouPerHeraldCapPct || 0,
    (stats.auraEffectOnYouPerHeraldPct || 0) * heraldsAffectingYou);
  stats.auraEffectOnYou = auraEffectOnYou;
  const activeDefinitions = new Set();
  stats.blessingActive = Boolean(state.blessingUntil > state.elapsed);
  let blessingUsed = false;
  // Supreme Ego: only one permanent aura from your skills can affect
  // you. A reserving aura minion (Skitterbots, Herald of Agony) counts
  // as that aura; enemy-side auras and Generosity auras do not.
  let supremeAuraUsed = Boolean(stats.supremeEgo && minion?.aura
    && stats.minionReservationActive);
  for (const selected of persistentSkills) {
    const {id, instanceId, pool, level} = selected;
    const status = {id, instanceId, enabled:selected.enabled !== false, active:false, pool, level,
      vaalBase:selected.vaalBase || false, vaalDefinitionId:selected.vaalDefinitionId || null};
    if (selected.pauseReason) {
      status.pauseReason = selected.pauseReason;
      if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }
    // Lone Messenger: aura skills disabled, only one herald.
    const selectedIsHerald = (GEM_LEVEL_DATA[id]?.tags || []).includes('herald');
    if (stats.auraSkillsDisabled && persistentAuraIds.has(id) && !selectedIsHerald) {
      status.pauseReason = '孤独信使：光环技能被禁用';
      if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }
    if (stats.loneMessenger && selectedIsHerald && (stats.heraldCount || 0) >= 1) {
      status.pauseReason = '孤独信使：只能拥有一个捷';
      if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }
    if (!selected.mine && activeDefinitions.has(id)) {
      status.pauseReason = '同名光环已由较早的有效孔位启用';
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }
    if (selected.blessing && stats.blessingSkillsDisabled) {
      status.pauseReason = '祝福技能被禁用';
      if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }
    if (selected.blessing) {
      if (blessingUsed) {
        status.pauseReason = '只能同时受益于一个祝福光环';
        status.blessing = selected.blessing;
        if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
        stats.persistentSkillStatus[instanceId] = status;
        continue;
      }
      blessingUsed = true;
      status.blessing = selected.blessing;
      if (selected.blessing.type === 'divine'
        && !(state.blessingInstanceId === instanceId && state.blessingUntil > state.elapsed)) {
        status.pauseReason = '神圣祝福尚未施放';
        if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
        stats.persistentSkillStatus[instanceId] = status;
        continue;
      }
      if (selected.blessing.type === 'guardian'
        && !(state.allies?.units ?? []).some(unit => unit.hp > 0
          && selected.blessing.guardianFamilies?.includes(unit.family))) {
        status.pauseReason = '守护者祝福需要存活的守护者召唤生物';
        if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
        stats.persistentSkillStatus[instanceId] = status;
        continue;
      }
    } else if (eternalBlessing && pool !== 'life'
      && (selected.reservation.manaPct > 0 || selected.reservation.manaFlat > 0)) {
      status.pauseReason = '永恒祝福期间非祝福保留技能停用';
      if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }

    const isAuraSkill = persistentAuraIds.has(id);
    const countsForSupreme = isAuraSkill && !enemyAuraIds.has(id)
      && !selected.generosity;
    if (stats.supremeEgo && countsForSupreme && supremeAuraUsed) {
      status.pauseReason = '至高自我：只能同时受益于一个光环';
      stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    }
    const noReservation = (stats.noReservationSkillIds || []).includes(id);
    const herald45 = stats.heraldReservation45 && selectedIsHerald && pool !== 'life';
    const unitCost = noReservation ? 0
      : herald45 ? Math.ceil(stats.maxMana * .45 /
          (1 + (stats.manaReservationEfficiency || 0) +
            scopedReservationEfficiency(id, selected, stats)) - 1e-9)
      : pool === 'life'
      ? lifeReservation(selected.reservation, stats)
      : manaReservation(selected.reservation, stats,
          scopedReservationEfficiency(id, selected, stats) +
          (selected.socketedEfficiency || 0));
    let cost = unitCost;
    if (selected.mine) {
      const armed = state.deployments.instances.filter(instance => instance.sourceId === instanceId && instance.detonation === 'armed');
      const count = armed.reduce((total, instance) => total + instance.count, 0);
      cost = unitCost * count;
      status.mine = selected.mine;
      status.mineCount = count;
      status.costPerMine = unitCost;
    }
    if (pool === 'life') {
      const lifeShare = cost / Math.max(1, stats.maxHp);
      if (stats.chaosInoculation || stats.lifeReservedPct + lifeShare > .900001) {
        status.pauseReason = '生命保留预算不足';
        if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
        stats.persistentSkillStatus[instanceId] = status;
        continue;
      }
      stats.lifeReservedPct += lifeShare;
    } else if (stats.manaCap < cost) {
      status.pauseReason = '魔力保留预算不足';
      if (!selected.vaalBase) stats.suspendedPersistentSkills.push(instanceId);
      stats.persistentSkillStatus[instanceId] = status;
      continue;
    } else {
      stats.manaCap -= cost;
    }

    if (stats.supremeEgo && countsForSupreme) supremeAuraUsed = true;
    const more = pool === 'mana' && !selected.reservation.manaPctUnmodifiable && stats.supremeEgo && stats.maxMana
      ? Math.floor(cost * 50 / stats.maxMana) / 100
      : 0;
    const isAura = isAuraSkill;
    // Arrogance aura effect only scales aura skills, not other
    // reservation skills it can support.
    const isHerald = (GEM_LEVEL_DATA[id]?.tags || []).includes('herald');
    if (isHerald) {
      stats.heraldCount = (stats.heraldCount || 0) + 1;
      (stats.activeHeralds ??= []).push(id);
      // Herald of Thunder storm: secondary lightning damage by gem
      // level, 6s duration, bolt every 0.25s (constantStats).
      if (id === 'pob-herald-of-thunder') {
        const row = GEM_LEVEL_DATA[id]?.levelRows?.[level - 1]?.statValues;
        stats.heraldThunderStorm = {
          min: row?.secondary_minimum_base_lightning_damage || 0,
          max: row?.secondary_maximum_base_lightning_damage || 0,
          level,
        };
      }
    }
    const linkedTarget = (state.allies?.units ?? [])
      .some(unit => unit.hp > 0 && unit.linkedUntil > state.elapsed);
    // Aura effect scales aura skills only: heralds are buffs, not
    // auras, and take herald effect instead. Blessing/arrogance/named
    // aura effect likewise only join for aura skills.
    let effect = (1 + (isAura ? (stats.auraEffectPct || 0)
        + (selected.blessing?.auraEffectPct || 0)
        + (selected.arrogance?.auraEffectPct || 0)
        + (linkedTarget ? stats.linkedAuraEffectPct || 0 : 0)
        + (stats[NAMED_AURA_EFFECT[id]] || 0)
        + (id.startsWith('pob-vaal-') ? stats.vaalAuraEffectPct || 0 : 0) : 0)
      + (isHerald ? stats.heraldEffectPct || 0 : 0)
      + (id === 'pob-herald-of-thunder'
        ? stats.heraldThunderBuffEffectPct || 0 : 0)) * (1 + more);
    // Will of the Lords / Sundered Will: auras from skills of one
    // element gain effect, capped at 150% of their value.
    const auraTags = GEM_LEVEL_DATA[id]?.tags || [];
    if (isAura) for (const element of ['Chaos', 'Lightning', 'Cold', 'Physical', 'Fire']) {
      const pct = stats['auraFrom' + element + 'Pct'];
      if (pct && auraTags.includes(element.toLowerCase()))
        effect = Math.min(1.5, effect + pct);
    }
    // Generosity: the aura does not affect the player; allies get the
    // increased non-curse effect and the quality area bonus widens the
    // ally coverage for this aura.
    // Ichimonji: allies' Aura Buffs do not affect you. Guardian's
    // Blessing is an aura buff sourced from an ally guardian, so the
    // player share is suppressed exactly like Generosity (allies keep
    // theirs). Golem/Holy Relic buffs are not auras and still apply.
    const generosity = isAura && !enemyAuraIds.has(id) ? selected.generosity : null;
    const allyAuraBlocked = Boolean(stats.alliesAuraBuffsDoNotAffectYou
      && selected.blessing?.type === 'guardian');
    // Effect-on-you applies to aura buffs on the player only: herald
    // buffs are not auras, and enemy auras (Pride) do not buff you.
    // Ichimonji: increased Effect of Buffs on you multiplies the buff
    // values you receive (aura/herald buffs here; golem/Holy Relic buffs
    // in allies.mjs), never the ally share.
    const buffOnYou = 1 + (stats.buffEffectOnYouPct || 0);
    const playerEffect = (isAura && !enemyAuraIds.has(id) && !generosity
      ? effect + auraEffectOnYou * (1 + more)
      : isHerald ? effect * (1 + (stats.heraldBuffEffectMorePct || 0)) : effect)
      * buffOnYou;
    const allyCoverage = stats.linkedAuraOnly && !linkedTarget ? 0
      : generosity
      ? Math.min(1, .5 * (1 + (stats.auraAreaPct || 0) + generosity.areaPct))
      : stats.linkedAuraRange && linkedTarget ? 1 : stats.allyAuraCoverage;
    const allyEffect = (generosity ? 1 + generosity.nonCurseEffectPct : 1)
      * (1 + (stats.auraEffectOnMinionsPct || 0));
    if (id === 'herald-of-purity') {
      // Player-side buff: more physical damage by gem level row. The
      // sentinels' own minion physical more rides sourceStats instead.
      const row = GEM_LEVEL_DATA[id]?.levelRows?.[level - 1]?.statValues;
      stats.heraldPurityPhysicalMore =
        (row?.['herald_of_purity_physical_damage_+%_final'] || 0) / 100 * effect;
    }
    if (selected.mine && status.mineCount > 0) applyMineAura(stats, selected.mine, status.mineCount);
    if (selected.stanceCooldown) {
      stats.stance = state.stance;
      status.stance = state.stance;
      status.stanceCooldown = selected.stanceCooldown;
      // Flesh and Stone sand stance blinds nearby enemies (the model
      // treats the encounter as nearby); blood stance maims them.
      if (id === 'pob-flesh-and-stone' && state.stance === 'sand')
        stats.sandBlind = 1;
    }
    for (const [key, value] of Object.entries(selected.stats)) {
      if (key === 'stanceCooldownRecovery') continue;
      // Blood and Sand is a stance buff; Flesh and Stone's maim value
      // is an enemy aura value and scales with aura effect instead.
      const buff = (selected.stanceCooldown && id !== 'pob-flesh-and-stone')
        || id === 'pob-petrified-blood' || id === 'pob-arctic-armour';
      // Buff skills scale with buff effect on you; Arctic Armour also
      // scales with its own buff-effect line (The Snowblind Grace).
      // Duration/immunity fields are not buff magnitudes.
      const buffScale = buff ? buffOnYou * (id === 'pob-arctic-armour'
        && (key === 'arcticPhysicalHitTaken' || key === 'arcticFireHitTaken')
        ? 1 + (stats.arcticArmourBuffEffectPct || 0) : 1) : 1;
      // Flesh and Stone stance halves settle only in their stance:
      // blood maim in blood stance (defense.mjs also gates on stance),
      // sand less-attack-damage only in sand stance, scaled by aura
      // effect like the blood value. Sand blind is set above; the pack
      // model settles nearby (blind) and distant (less) members at once.
      if (key === 'sandAttackHitTaken' && state.stance !== 'sand') continue;
      const enemyField = key === 'bloodPhysicalHitTaken';
      const applied = truncateAuraValue(key, buff ? value * buffScale
        : enemyField ? value * (effect + (stats.auraEffectOnEnemiesPct || 0) * (1 + more))
        : key === 'sandAttackHitTaken' ? value * effect
        : value * playerEffect);
      const appliedAlly = truncateAuraValue(key, buff ? value : value * effect);
      if (key === 'lightningDamageFromMaxManaPct') {
        if (!generosity && !allyAuraBlocked) {
          const addedLightning = stats.maxMana * applied;
          stats.lightningMin = (stats.lightningMin || 0) + addedLightning;
          stats.lightningMax = (stats.lightningMax || 0) + addedLightning;
        }
        continue;
      }
      if (key === 'enemyPhysicalDamageTakenPct' || key === 'enemyPhysicalDamageTakenMaxPct') {
        // Enemy debuff aura (Pride): not a buff on you. "Increased
        // Effect of Non-Curse Auras from your Skills on Enemies" adds
        // to the increased-effect pool for enemy-side aura values only.
        stats[key] = truncateAuraValue(key,
          value * (effect + (stats.auraEffectOnEnemiesPct || 0) * (1 + more)));
        continue;
      }
      if (!generosity && !allyAuraBlocked) stats[key] = (stats[key] || 0) + applied;
      if (isAura && allyAuraStatFields.has(key) && allyCoverage > 0) {
        stats.allyAura[key] = (stats.allyAura[key] || 0)
          + appliedAlly * allyEffect * allyCoverage;
      }
      if (!generosity && !allyAuraBlocked && key === 'spellCritChancePct') stats.critChancePct += applied;
      if (!generosity && !allyAuraBlocked && key === 'bonusManaRegen') {
        stats.manaRegen += applied * (1 + (stats.manaRegenPct || 0)) * (stats.manaRecoveryMod || 1);
      }
    }
    if (isAura && !enemyAuraIds.has(id) && damageGrantedPerAura) {
      if (!generosity && !allyAuraBlocked) {
        const damageIncrease = damageGrantedPerAura * playerEffect;
        stats.skillAuraDamagePct += damageIncrease;
        stats.damagePct += damageIncrease;
      }
      if (allyCoverage > 0) {
        stats.allyAura.damagePct = (stats.allyAura.damagePct || 0)
          + damageGrantedPerAura * effect * allyEffect * allyCoverage;
      }
    }

    if ((isAura || isHerald) && !generosity) stats.auraHeraldCount++;
    activeDefinitions.add(id);
    stats.auraReservations[instanceId] = {cost, more, pool};
    stats.persistentSkillStatus[instanceId] = {
      ...status, ...selected.stats, active:true, reservation:{cost, more, pool}, effects:selected.stats,
      vaalBase:selected.vaalBase || false, vaalDefinitionId:selected.vaalDefinitionId || null,
      blessing:selected.blessing, linkedReservationPct:selected.linkedReservationPct,
      arrogance:selected.arrogance, generosity:selected.generosity,
      unsupportedMechanics:selected.unsupportedMechanics,
      sourceMissingMechanics:selected.sourceMissingMechanics,
      unsupportedQualityMechanics:selected.unsupportedQualityMechanics,
    };
  }
  applyBannerReservations(state, stats);
}

// Banner mana reservation: banners are active skills, not persistent
// auras, so they never went through the reservation settlement above.
// Each equipped banner reserves its mana percentage (named-banner
// efficiency masteries apply); an unaffordable banner cannot be placed.
const BANNER_RESERVATION_EFFICIENCY = {
  'pob-defiance-banner': 'defianceBannerReservationEfficiency',
  'pob-dread-banner': 'dreadBannerReservationEfficiency',
  'pob-war-banner': 'warBannerReservationEfficiency',
};
function applyBannerReservations(state, stats) {
  stats.bannerReservations = {};
  if (stats.bloodMagic || stats.eternalBlessingActive) return;
  const seen = new Set();
  for (const group of equippedGemGroups(state)) {
    for (const member of group.active || []) {
      const id = member.definition?.id;
      if (!id || !BANNER_RESERVATION_EFFICIENCY[id] || seen.has(id)) continue;
      seen.add(id);
      const level = resolveGemLevel(id, member.instance?.level || 1, stats, true).level;
      const pct = GEM_LEVEL_DATA[id]?.manaReservationPercents?.[level - 1] ?? 10;
      const efficiency = 1 + (stats.manaReservationEfficiency || 0)
        + (stats[BANNER_RESERVATION_EFFICIENCY[id]] || 0)
        + (stats.bannerReservationEfficiency || 0);
      const cost = Math.max(0, Math.ceil(stats.maxMana * pct / 100 / efficiency - 1e-9));
      const active = stats.manaCap >= cost;
      if (active) stats.manaCap -= cost;
      stats.bannerReservations[id] = {cost, active};
    }
  }
}

// Divine Blessing auto-cast (idle model): when the blessing aura expires,
// recast it if the one-time cost is payable; mana shortage leaves it down
// until affordable, exactly like a manual recast the player cannot pay.
export function tickBlessings(state, stats) {
  for (const status of Object.values(stats.persistentSkillStatus ?? {})) {
    const blessing = status.blessing;
    if (!blessing || blessing.type !== 'divine') continue;
    if (state.blessingInstanceId === status.instanceId && state.blessingUntil > state.elapsed) return false;
    // Original Divine Blessing has a 0.5s cast time: the recast occupies
    // the player (no attacks) and the aura starts when the cast finishes.
    if (state.blessingCastInstanceId === status.instanceId
      && (state.blessingCastUntil || 0) > state.elapsed) return false;
    if (state.blessingCastInstanceId === status.instanceId
      && state.blessingCastUntil) {
      state.blessingInstanceId = status.instanceId;
      state.blessingUntil = state.elapsed
        + blessing.duration * (1 + (stats.skillDurationPct || 0)
          + (stats.nonCurseAuraDurationPct || 0)
          + (blessing.durationIncreasedPct || 0)) * (stats.skillDurationFactor ?? 1);
      state.blessingCastUntil = 0;
      state.blessingCastInstanceId = null;
      return true;
    }
    const costStats = {...stats, manaCost: blessing.cost};
    const pool = paymentPool(state, costStats, false);
    if (!pool) return false;
    paySkillCost(state, costStats, pool);
    state.blessingCastInstanceId = status.instanceId;
    state.blessingCastUntil = state.elapsed
      + 0.5 / Math.max(.01, 1 + (stats.castSpeed || 0));
    return true;
  }
  return false;
}
