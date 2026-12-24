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

export function resolvedEquipmentStats(s) {
  return s.equipmentResolved ? null : statsResolver?.(s) ?? null;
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
  let reduction = unique.local.requirementsReduction || 0;
  // PoB Classes/Item.lua computes the level floor from the highest rolled modifier.
  for (const affix of [...item.prefixes, ...item.suffixes]) {
    const mod = pobMod(affix.id);
    if (mod) level = Math.max(level, Math.floor(mod.level * .8));
    reduction += pobModStats(affix).local.requirementsReduction || 0;
  }
  const multiplier = Math.max(0, 1 + (stats.globalAttributeRequirementsPct || 0));
  const reduced = value => unique.local.ignoreAttributeRequirements ? 0 :
    Math.floor(Math.max(0, Math.floor(value * (1 - reduction) + 1e-9)) * multiplier);
  const overrides = definition?.attributeRequirementOverrides ?? {};
  const required = {level, strength:reduced(overrides.strength ?? str), dexterity:reduced(overrides.dexterity ?? dex), intelligence:reduced(overrides.intelligence ?? int)};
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
export function resolveEquipment(s, calculateStats) {
  const equipment = Object.fromEntries(Object.keys(s.equipment).map(slot => [slot, null]));
  const state = {...s, equipment};
  Object.defineProperty(state, 'equipmentResolved', {value:true});
  let stats = calculateStats(state);
  const candidates = Object.entries(s.equipment).filter(([, item]) => item);
  let activated;
  do {
    activated = false;
    for (const [slot, item] of candidates) {
      if (equipment[slot] || !equipmentRequirements(state, item, stats).ok) continue;

      const trialEquipment = {...equipment, [slot]:item};
      const trialState = {...state, equipment:trialEquipment};
      Object.defineProperty(trialState, 'equipmentResolved', {value:true});
      const trialStats = calculateStats(trialState);
      const allMeetRequirements = Object.entries(trialEquipment).every(([, worn]) =>
        !worn || equipmentRequirements(trialState, worn, trialStats).ok);
      if (!allMeetRequirements) continue;

      equipment[slot] = item;
      stats = trialStats;
      activated = true;
    }
  } while (activated);

  stats = calculateStats(state);
  const inactiveEquipment = {};
  for (const [slot, item] of Object.entries(s.equipment)) {
    if (!item || equipment[slot]) continue;
    const {required, available, message} = equipmentRequirements(state, item, stats);
    inactiveEquipment[slot] = {itemId:item.id, reason:message, required, available};
  }
  return Object.keys(inactiveEquipment).length ? calculateStats(state, inactiveEquipment) : stats;
}
