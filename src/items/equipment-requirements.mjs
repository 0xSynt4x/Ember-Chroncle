import {baseDefinition} from './item-bases.mjs';
import {pobMod, pobModStats} from './pob-mods.mjs';
import {pobUniqueDefinition, pobUniqueStats} from './pob-uniques.mjs';

// Path of Building 3.29, TreeData/3_29/tree.lua, classes[].base_{str,dex,int}.
export const CLASS_ATTRIBUTES = {
  scion:   {strength:20, dexterity:20, intelligence:20},
  warrior: {strength:32, dexterity:14, intelligence:14},
  ranger:  {strength:14, dexterity:32, intelligence:14},
  witch:   {strength:14, dexterity:14, intelligence:32},
  duelist: {strength:23, dexterity:23, intelligence:14},
  templar: {strength:23, dexterity:14, intelligence:23},
  shadow:  {strength:14, dexterity:23, intelligence:23},
};

const labels = {level:'等级', strength:'力量', dexterity:'敏捷', intelligence:'智慧'};
let statsResolver;

export function setEquipmentStatsResolver(resolve) {
  statsResolver = resolve;
}

let resolvingStats = false;
export function resolvedEquipmentStats(s) {
  // Re-entrancy guard: resolving equipment evaluates unique lines, and
  // empty-socket conditions ask socketInfo for stats again. Without this
  // the cycle getStats -> resolveEquipment -> pobUniqueStats ->
  // emptySockets -> socketInfo -> getStats recurses until stack overflow
  // (The Untouched Soul). Inner callers fall back to raw equipment.
  if (s.equipmentResolved || resolvingStats) return null;
  if (!statsResolver) return null;
  resolvingStats = true;
  try { return statsResolver(s) ?? null; }
  finally { resolvingStats = false; }
}

// Initial equip passes stats with the destination slot empty. Worn equipment
// uses final attributes, as in PoB CalcPerform.lua's requirements breakdown.
export function equipmentRequirements(s, item, stats) {
  const base = baseDefinition(item);
  if (!base) throw Error('装备基底无效。');
  const {str, dex, int} = base.requirements;
  const definition = pobUniqueDefinition(item);
  let level = definition?.level ?? base.requirements.level;
  const unique = pobUniqueStats(item, s);
  // Text-mapped unique lines land in global; mapped local lines in local.
  let reduction = (unique.local.requirementsReduction || 0) +
    (unique.global.requirementsReduction || 0);
  // PoB Classes/Item.lua computes the level floor from the highest rolled modifier.
  for (const affix of [...item.prefixes, ...item.suffixes]) {
    const mod = pobMod(affix.id);
    if (mod) level = Math.max(level, Math.floor(mod.level * .8));
    reduction += pobModStats(affix).local.requirementsReduction || 0;
  }
  const multiplier = Math.max(0, 1 + (stats.globalAttributeRequirementsPct || 0));
  const ignore = unique.local.ignoreAttributeRequirements ||
    unique.global.ignoreAttributeRequirements;
  const reduced = value => ignore ? 0 :
    Math.floor(Math.max(0, Math.floor(value * (1 - reduction) + 1e-9)) * multiplier);
  const overrides = definition?.attributeRequirementOverrides ?? {};
  // "+N <Attribute> Requirement" adds to the base, then
  // "X% increased <Attribute> Requirement" scales the sum (Mjölner,
  // The Supreme Truth, Queen's Decree, Agnerod staves).
  const withUnique = (base, attribute) => {
    const flat = unique.global[`requirement${attribute}Flat`] || 0;
    const pct = (unique.global[`requirement${attribute}Pct`] || 0) +
      (unique.global.requirementAttributePct || 0);
    return (base + flat) * (1 + pct);
  };
  const required = {level,
    strength:reduced(overrides.strength ?? withUnique(str, 'Strength')),
    dexterity:reduced(overrides.dexterity ?? withUnique(dex, 'Dexterity')),
    intelligence:reduced(overrides.intelligence ?? withUnique(int, 'Intelligence'))};
  const available = {level:s.level, strength:stats.strength, dexterity:stats.dexterity, intelligence:stats.intelligence};
  const missing = {};
  const gaps = [];
  for (const [key, label] of Object.entries(labels)) {
    missing[key] = Math.max(0, required[key] - available[key]);
    if (missing[key]) gaps.push(`${label} ${required[key]}（还差 ${missing[key]}）`);
  }
  const ok = gaps.length === 0;
  return {required, available, missing, ok, message:ok ? '已满足穿戴需求。' : `穿戴需要${gaps.join('、')}。`};
}

// Activate items from a no-equipment baseline. An item must meet its
// requirements before its own modifiers can contribute, so self-supporting
// items and circular attribute dependencies cannot activate themselves.
// B13a equipment restrictions: the holder stays active and the piece
// it forbids never activates (Bringer of Rain vs chest armour, Thief's
// Torment vs the other ring, both-hand-slot weapons vs the offhand,
// Midnight Bargain vs Chaos Inoculation). Returns slot -> {holder,
// reason}; holder is null when the restriction is against the build
// itself (Chaos Inoculation talent).
export function equipmentRestrictionConflicts(s, baselineStats) {
  const conflicts = new Map();
  const flags = item => item ? pobUniqueStats(item, s).global : {};
  for (const [slot, item] of Object.entries(s.equipment)) {
    if (!item) continue;
    const global = flags(item);
    if (global.cannotUseChestArmour && s.equipment.body)
      conflicts.set('body', {holder: slot,
        reason: '已装备的传奇不允许使用胸甲，胸甲未启用。'});
    if (global.cannotUseOtherRings) {
      const other = slot === 'ring1' ? 'ring2' : 'ring1';
      if (s.equipment[other]) conflicts.set(other, {holder: slot,
        reason: '已装备的传奇不允许使用其他戒指，该戒指未启用。'});
    }
    if (global.usesBothHandSlots) {
      if (slot === 'weapon' && s.equipment.offhand)
        conflicts.set('offhand', {holder: slot,
          reason: '主手武器占用双手，副手未启用。'});
      if (slot === 'offhand')
        conflicts.set('offhand', {holder: slot,
          reason: '占用双手的武器只能放在主手，副手未启用。'});
    }
    if (global.cannotUseWithChaosInoculation &&
        baselineStats?.chaosInoculation)
      conflicts.set(slot, {holder: null,
        reason: '该传奇不能与空壳（Chaos Inoculation）并用，未启用。'});
  }
  return conflicts;
}

export function resolveEquipment(s, calculateStats) {
  const equipment = Object.fromEntries(Object.keys(s.equipment).map(slot => [slot, null]));
  // Reservation panels lazily initialize flat gem runtime rows. Keep
  // that bookkeeping local too, once per resolution rather than once
  // per equipment subset. No trial advances those runtime timers.
  const gemRuntime = s.gemRuntime ? Object.fromEntries(
    Object.entries(s.gemRuntime).map(([id, runtime]) => [id,
      runtime && typeof runtime === 'object' ? {...runtime} : runtime])) : s.gemRuntime;
  // Calculating a panel normalizes the corpse counters for its worn
  // set. Every trial must start from the live counts in private shallow
  // containers: an empty baseline must not clear the real pool, nor
  // erase the counts seen by the next (Desecrate-equipped) trial.
  const trialStateFor = worn => {
    const trial = {...s, equipment:worn, gemRuntime,
      allies:s.allies ? {...s.allies} : s.allies,
      enemy:s.enemy ? {...s.enemy} : s.enemy,
      uniqueSystems:s.uniqueSystems ? {...s.uniqueSystems} : s.uniqueSystems};
    Object.defineProperty(trial, 'equipmentResolved', {value:true});
    return trial;
  };
  const state = trialStateFor(equipment);
  // Trial panels repeat within one resolve: multi-pass activation
  // retries the same equipment subsets, and the final panel is the
  // last full-set trial. Nothing else in the state changes during
  // the resolve, so caching by worn-set is exact.
  const wornKey = worn => Object.entries(worn)
    .map(([slot, item]) => item ? slot + ':' + item.id : '').join('|');
  const panelCache = new Map();
  const panelFor = worn => {
    const key = wornKey(worn);
    if (!panelCache.has(key)) {
      panelCache.set(key, calculateStats(trialStateFor(worn)));
    }
    return panelCache.get(key);
  };
  const requirementCache = new Map();
  const requirementStates = new Map();
  const requirementsFor = (worn, item, panel) => {
    const equipmentKey = wornKey(worn);
    const key = equipmentKey + '#' + item.id + '#' + panel.strength + ',' +
      panel.dexterity + ',' + panel.intelligence + ',' +
      (panel.globalAttributeRequirementsPct || 0);
    if (!requirementCache.has(key)) {
      // All items tested against one worn set read the same context.
      // Snapshot the table because the activation accumulator grows
      // in place; then reuse one context instead of spreading the
      // whole character for every pair of worn/candidate items.
      if (!requirementStates.has(equipmentKey))
        requirementStates.set(equipmentKey, trialStateFor({...worn}));
      requirementCache.set(key,
        equipmentRequirements(requirementStates.get(equipmentKey), item, panel));
    }
    return requirementCache.get(key);
  };
  let stats = panelFor(equipment);
  const candidates = Object.entries(s.equipment).filter(([, item]) => item);
  const conflicts = equipmentRestrictionConflicts(s, stats);
  const blocked = slot => {
    const conflict = conflicts.get(slot);
    // A restricted piece is only blocked while its holder can itself
    // activate; if the holder never activates, the piece may.
    return conflict && (conflict.holder === null ||
      equipment[conflict.holder] || !attempted.has(conflict.holder));
  };
  const attempted = new Set();
  const attempt = () => {
    let activated;
    do {
      activated = false;
      for (const [slot, item] of candidates) {
        if (equipment[slot] || blocked(slot) ||
            !requirementsFor(equipment, item, stats).ok) continue;

        const trialEquipment = {...equipment, [slot]:item};
        const trialStats = panelFor(trialEquipment);
        const allMeetRequirements = Object.entries(trialEquipment).every(([, worn]) =>
          !worn || requirementsFor(trialEquipment, worn, trialStats).ok);
        if (!allMeetRequirements) continue;

        equipment[slot] = item;
        stats = trialStats;
        activated = true;
      }
    } while (activated);
  };
  attempt();
  // Holders that never activated release their restricted pieces.
  for (const [slot] of candidates) attempted.add(slot);
  attempt();

  stats = panelFor(equipment);
  const inactiveEquipment = {};
  for (const [slot, item] of Object.entries(s.equipment)) {
    if (!item || equipment[slot]) continue;
    const {required, available, message} = equipmentRequirements(state, item, stats);
    const conflict = conflicts.get(slot);
    const reason = conflict && (conflict.holder === null ||
      equipment[conflict.holder]) ? conflict.reason : message;
    inactiveEquipment[slot] = {itemId:item.id, reason, required, available};
  }
  return Object.keys(inactiveEquipment).length
    ? calculateStats(trialStateFor(equipment), inactiveEquipment) : stats;
}
