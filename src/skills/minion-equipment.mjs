import {baseDefinition} from '../items/item-bases.mjs';
import {canDualWield, gearStats} from '../items/equipment-stats.mjs';
import {equipmentRequirements, resolvedEquipmentStats} from '../items/equipment-requirements.mjs';

const GUARDIAN_SLOTS = ['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots'];
const DAMAGE_TYPES = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const EQUIPMENT_FAMILIES = ['animate-weapon', 'animate-guardian', 'blink-arrow', 'mirror-arrow', 'holy-strike'];

function itemFitsLevel(s, item, spec) {
  const maximum = spec.sourceStats?.animate_item_maximum_level_requirement;
  if (!Number.isFinite(maximum)) return true;
  const requirement = equipmentRequirements(s, item, {
    globalAttributeRequirementsPct: 0,
    strength: 0,
    dexterity: 0,
    intelligence: 0,
  });
  return requirement.required.level <= maximum;
}

function weaponTypeAllowed(base, spec) {
  if (!base?.weaponType) return false;
  if (['blink-arrow', 'mirror-arrow'].includes(spec.family)) return base.weaponType === 'bow';
  if (spec.family === 'holy-strike') return ['mace', 'sceptre', 'staff'].includes(base.weaponType);
  if (spec.variant === 'ranged-arms') return ['bow', 'wand'].includes(base.weaponType);
  return !['bow', 'wand'].includes(base.weaponType);
}

function activeEquipmentFor(s, stats) {
  const inactive = (stats === undefined ? resolvedEquipmentStats(s)?.inactiveEquipment : stats.inactiveEquipment) || {};
  return Object.fromEntries(Object.entries(s.equipment || {}).filter(([slot, item]) =>
    item && inactive[slot]?.itemId !== item.id));
}

function eligibleAnimateWeapon(s, spec, equipment) {
  const item = s.equipment?.weapon;
  const base = baseDefinition(item);
  if (!equipment.weapon || equipment.weapon.id !== item?.id) return null;
  if (!item || typeof item.id !== 'string' || !weaponTypeAllowed(base, spec)) return null;
  const animatesItem = spec.family === 'animate-weapon' && spec.variant !== 'self-reflection';
  if (animatesItem && (!itemFitsLevel(s, item, spec) || item.sockets?.colors?.length === 6)) return null;
  return {item, base};
}

function weaponStats(item, state, spec, includeGemDamage = false) {
  const stats = gearStats(item, state, true);
  if (!stats.weapon || !(stats.speed > 0)) return null;
  const damage = {physical: stats.weapon.damage};
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const label = type[0].toUpperCase() + type.slice(1);
    damage[type] = ((stats.weapon['attack' + label + 'Min'] || 0) +
      (stats.weapon['attack' + label + 'Max'] || 0)) / 2;
  }
  if (includeGemDamage) {
    const source = spec.sourceStats || {};
    damage.physical += ((source.attack_minimum_added_physical_damage || 0) +
      (source.attack_maximum_added_physical_damage || 0)) / 2;
  }
  const total = Object.values(damage).reduce((sum, value) => sum + Math.max(0, value), 0);
  const global = {...stats.global};
  if (stats.weapon.hitsCantBeEvaded) global.hitsCantBeEvaded = stats.weapon.hitsCantBeEvaded;
  const damageParts = Object.fromEntries(DAMAGE_TYPES.map(type =>
    [type, total ? Math.max(0, damage[type] || 0) / total : 0]));
  return {
    damage: total,
    damageParts,
    interval: 1 / stats.speed,
    accuracy: stats.weapon.accuracy || 0,
    critChance: stats.crit,
    critMulti: 1.3 + (global.critMulti || 0),
    global,
  };
}

function guardianItems(s, spec, equipment) {
  const mainItem = equipment.weapon;
  const mainBase = baseDefinition(mainItem);
  const mainMelee = mainBase?.weaponType && !['bow', 'wand'].includes(mainBase.weaponType);
  const selected = [];
  for (const slot of GUARDIAN_SLOTS) {
    const item = equipment[slot];
    const base = baseDefinition(item);
    if (!item || typeof item.id !== 'string' || !base || !itemFitsLevel(s, item, spec)) continue;
    if (slot === 'weapon') {
      if (mainMelee) selected.push({slot, item});
      continue;
    }
    if (slot === 'offhand') {
      if (base.type === 'Shield' && !(mainMelee && mainBase.twoHanded)) selected.push({slot, item});
      else if (mainMelee && !mainBase.twoHanded && base.weaponType &&
        !['bow', 'wand'].includes(base.weaponType) && canDualWield(mainItem, item)) {
        selected.push({slot, item});
      }
      continue;
    }
    if (base.slot === slot) selected.push({slot, item});
  }
  return selected;
}

function sumGlobalItems(items, state) {
  const global = {};
  const weaponRecords = [];
  for (const {slot, item} of items) {
    const stats = gearStats(item, state, true);
    for (const [key, value] of Object.entries(stats.global)) {
      global[key] = key === 'cullingStrike' ? Math.max(global[key] || 0, value) :
        (global[key] || 0) + value;
    }
    if (stats.weapon) weaponRecords.push({slot, item, stats});
  }
  return {global, weaponRecords};
}

function guardianWeaponProxy(weaponRecords, state, spec, global) {
  if (!weaponRecords.length) {
    return {damage: 4, damageParts: {physical: 1, fire: 0, cold: 0, lightning: 0, chaos: 0},
      interval: 1, accuracy: 0, critChance: .05, critMulti: 1.3 + (global.critMulti || 0)};
  }
  const hands = weaponRecords.map(({item}) => weaponStats(item, state, spec)).filter(Boolean);
  if (!hands.length) return {damage: 0, damageParts: {physical: 1, fire: 0, cold: 0, lightning: 0, chaos: 0},
    interval: 1, accuracy: 0, critChance: 0, critMulti: 1.3 + (global.critMulti || 0)};
  const damage = hands.reduce((sum, hand) => sum + hand.damage, 0) / hands.length;
  const parts = Object.fromEntries(DAMAGE_TYPES.map(type => [type,
    hands.reduce((sum, hand) => sum + hand.damage * hand.damageParts[type], 0) / hands.length]));
  const totalParts = Object.values(parts).reduce((sum, value) => sum + value, 0);
  const damageParts = Object.fromEntries(DAMAGE_TYPES.map(type =>
    [type, totalParts ? parts[type] / totalParts : 0]));
  const rate = hands.length === 2 ? 2 / (hands[0].interval + hands[1].interval) * 1.1 : 1 / hands[0].interval;
  return {
    damage,
    damageParts,
    interval: 1 / rate,
    accuracy: hands.reduce((sum, hand) => sum + hand.accuracy, 0) / hands.length,
    critChance: hands.reduce((sum, hand) => sum + hand.critChance, 0) / hands.length,
    critMulti: 1.3 + (global.critMulti || 0),
    attackSpeed: global.attackSpeed || 0,
  };
}

function guardianDefenses(global) {
  const resistances = {
    fire: (global.resistance || 0) + (global.fireResistance || 0) + (global.fireLightningRes || 0),
    cold: (global.resistance || 0) + (global.coldResistance || 0),
    lightning: (global.resistance || 0) + (global.lightningResistance || 0) + (global.fireLightningRes || 0),
    chaos: global.chaosResistance || 0,
  };
  return {
    life: global.maxHp || 0,
    hpPct: global.hpPct || 0,
    armor: (global.armor || 0) * (1 + (global.armorPct || 0)),
    energyShield: (global.energyShield || 0) * (1 + (global.energyShieldPct || 0)),
    resistances,
    maximumResistances: {
      fire: global.maxFireResistance || 0,
      cold: global.maxColdResistance || 0,
      lightning: global.maxLightningResistance || 0,
      chaos: global.maxChaosResistance || 0,
    },
    block: global.block || 0,
    spellBlock: global.spellBlock || 0,
  };
}

function animatedWeaponEquipment(s, spec, equipment) {
  const source = eligibleAnimateWeapon(s, spec, equipment);
  if (!source) return null;
  const stats = weaponStats(source.item, s, spec, spec.family === 'animate-weapon');
  if (!stats) return null;
  return {
    items: [{slot: 'weapon', id: source.item.id, baseId: source.base.id, baseName: source.base.name, weaponType: source.base.weaponType}],
    ...stats,
    life: 0,
    hpPct: 0,
    armor: 0,
    energyShield: 0,
    resistances: {fire: 0, cold: 0, lightning: 0, chaos: 0},
    maximumResistances: {fire: 0, cold: 0, lightning: 0, chaos: 0},
    block: 0,
    spellBlock: 0,
  };
}

function animatedGuardianEquipment(s, spec, equipment) {
  const items = guardianItems(s, spec, equipment);
  if (!items.length) return null;
  const {global, weaponRecords} = sumGlobalItems(items, s);
  const weapon = guardianWeaponProxy(weaponRecords, s, spec, global);
  const defenses = guardianDefenses(global);
  if (weaponRecords.length === 2) defenses.block += .15;
  return {
    items: items.map(({slot, item}) => {
      const base = baseDefinition(item);
      return {slot, id: item.id, baseId: base.id, baseName: base.name, weaponType: base.weaponType || null};
    }),
    ...weapon,
    interval: weapon.interval / (1 + (weapon.attackSpeed || 0)),
    ...defenses,
    global,
  };
}

// The Iron Mass: skeleton warriors/soldiers wield your main-hand
// weapon -- same snapshot channel as Animate Weapon, built from the
// equipped weapon itself.
export function wieldedWeaponSnapshot(s) {
  const item = s.equipment?.weapon;
  const base = baseDefinition(item);
  if (!item || !base?.weaponType) return null;
  const stats = weaponStats(item, s, {family: 'summon-skeletons'});
  if (!stats) return null;
  return {
    items: [{slot: 'weapon', id: item.id, baseId: base.id,
      baseName: base.name, weaponType: base.weaponType}],
    ...stats, life: 0, hpPct: 0, armor: 0, energyShield: 0,
    resistances: {fire: 0, cold: 0, lightning: 0, chaos: 0},
    maximumResistances: {fire: 0, cold: 0, lightning: 0, chaos: 0},
    block: 0, spellBlock: 0,
  };
}

export function minionEquipmentFor(s, spec, stats) {
  if (!spec || !EQUIPMENT_FAMILIES.includes(spec.family)) return null;
  const equipment = activeEquipmentFor(s, stats);
  if (spec.family === 'animate-guardian') return animatedGuardianEquipment(s, spec, equipment);
  return animatedWeaponEquipment(s, spec, equipment);
}
