import { baseDefinition } from './item-bases.mjs';
import { pobModStats } from './pob-mods.mjs';
import { pobUniqueDefinition, pobUniqueStats } from './pob-uniques.mjs';
import { catalyzed } from './catalyst.mjs';
import { corruptionLines } from './corruption.mjs';
import { applyEldritchDefences, eldritchStats, hasEldritch } from './pob-eldritch.mjs';

// PoB Item.lua applies these implicit modifiers only to the weapon's own hits.
const weaponImplicitStats = {
  localAttackSpeed: 'localAttackSpeed', localCritChancePct: 'localCritChancePct',
  accuracy: 'accuracy', lifeOnHit: 'lifeOnHit', bonusManaHit: 'attackManaOnHit',
  bleedChance: 'bleedChance', physicalLifeLeech: 'physicalLifeLeech',
};

function add(target, key, value) {
  const current = target[key] || 0;
  target[key] = key === 'cullingStrike' ? Math.max(current, value) : current + value;
}

export function canDualWield(main, offhand) {
  const a = baseDefinition(main), b = baseDefinition(offhand);
  return Boolean(a?.weaponType && b?.weaponType && !a.twoHanded && !b.twoHanded &&
    (a.weaponType === 'wand') === (b.weaponType === 'wand'));
}

// Resolve local modifiers on one item before combining global increases. In
// particular, quality and local armour never scale the other armour slots.
const gearCache = new WeakMap();
export function gearStats(item, s, isAttack) {
  // Non-unique gear stats depend only on the item itself; cache by identity
  // plus a mutation signature (quality/enchant/affix values).
  if (item && !item.uniqueId && !hasEldritch(item) && !item.corruptionMods?.length && !item.catalyst) {
    const sig = [isAttack ? 1 : 0, item.quality || 0, item.enchant || 0,
      ...(item.prefixes || []).flatMap(a => a.values || []),
      ...(item.suffixes || []).flatMap(a => a.values || []),
      ...(item.implicits || []).map(a => a.value),
      item.corruptionMods?.length || 0].join(',');
    const hit = gearCache.get(item);
    if (hit?.sig === sig) return hit.result;
    const result = gearStatsUncached(item, s, isAttack);
    gearCache.set(item, {sig, result});
    return result;
  }
  return gearStatsUncached(item, s, isAttack);
}
function gearStatsUncached(item, s, isAttack) {
  const {local, global} = pobUniqueStats(item, s, isAttack);
  const base = baseDefinition(item);
  if (!item.uniqueId && !item.corruptionMods?.length) {
    if (hasEldritch(item)) {
      for (const [key, value] of Object.entries(eldritchStats(item, s, isAttack))) add(global, key, value);
    } else {
      for (const mod of item.implicits) {
        const localStat = base?.weaponType && weaponImplicitStats[mod.stat];
        add(localStat ? local : global, localStat || mod.stat, mod.value);
      }
    }
  }
  if (item.enchant) add(global, item.slot === 'weapon' ? 'damagePct' : 'hpPct', item.enchant);
  if (item.corruptionMods) {
    for (const mod of corruptionLines(item)) {
      if (mod.stat) add(mod.scope === 'local' ? local : global, mod.stat, mod.value);
    }
  }
  for (const mod of [...item.prefixes, ...item.suffixes]) {
    const effects = pobModStats(mod);
    for (const [scope, target] of [['local',local], ['global',global]]) {
      for (const [key, value] of Object.entries(effects[scope])) {
        add(target, key, catalyzed(item.catalyst, key, value));
      }
    }
  }
  const quality = 1 + item.quality / 100;
  const baseOverrides = pobUniqueDefinition(item)?.baseOverrides;
  const shield = base?.type === 'Shield' ? {armor:0, evasionRating:0, energyShield:0, block:0} : null;
  for (const key of ['armor', 'evasionRating', 'energyShield', 'ward']) {
    const flat = (baseOverrides?.[key] ?? item.base[key] ?? 0) * item.defenseRoll + (local[key] || 0);
    if (!flat) continue;
    const value = flat * quality * (1 + (local[key + 'Pct'] || 0));
    add(global, key, value);
    if (shield && key !== 'ward') shield[key] = value;
  }
  if (item.base.movementSpeed) add(global, 'movementSpeed', item.base.movementSpeed);
  if (item.base.block || local.block) {
    const block = ((item.base.block || 0) + (local.block || 0)) * (1 + (local.blockPct || 0));
    add(global, 'block', block);
    if (shield) shield.block = block;
  }
  if (shield) return {global, shield};
  if (!base?.weaponType) return {global};
  const physicalScale = quality * (1 + (local.physicalPct || 0));
  const physical = (item.base.damage + ((local.attackMin || 0) + (local.attackMax || 0)) / 2) * physicalScale;
  const width = (base.properties.physical_damage_max || 0) - (base.properties.physical_damage_min || 0);
  const physicalSpread = (width + (local.attackMax || 0) - (local.attackMin || 0)) * physicalScale / 2;
  const weapon = {damage:physical, physicalSpread, accuracy:local.accuracy || 0};
  for (const element of ['Fire','Cold','Lightning','Chaos']) {
    for (const end of ['Min','Max','Penetration']) {
      const key = `attack${element}${end}`;
      if (local[key]) weapon[key] = local[key];
    }
  }
  // Preserve per-attribute attack damage on the weapon until PoB's post-
  // attribute pass can scale it using the character's final attributes.
  for (const [element,attribute] of [['Fire','Strength'],['Cold','Dexterity'],['Lightning','Intelligence']]) {
    for (const end of ['Min','Max']) {
      const key = `attack${element}${end}Per${attribute}`;
      if (local[key]) weapon[key] = local[key];
    }
  }
  for (const key of ['lifeOnHit','attackManaOnHit','impaleChance','bleedChance','poisonChance','physicalLifeLeech','physicalManaLeech','hitsCantBeEvaded','weaponCullBleeding']) {
    if (local[key]) weapon[key] = local[key];
  }
  return {global, weapon,
    speed:base.properties.attack_rate * (1 + (local.localAttackSpeed || 0)),
    crit:base.properties.critical_strike_chance / 10000 * (1 + (local.localCritChancePct || 0))};
}

export function equipmentStats(s, result, isAttack, transferShield) {
  const weapons = [];
  let shield;
  const offhand = s.equipment.offhand;
  const quiver = baseDefinition(offhand)?.type === 'Quiver' ? offhand : null;
  const quiverBonus = 1 + (pobUniqueStats(s.equipment.weapon, s, isAttack).global.quiverBonusPct || 0);
  for (const item of Object.values(s.equipment)) {
    if (!item) continue;
    const stats = gearStats(item, s, isAttack);
    if (!item.corruptionMods?.length && hasEldritch(item)) result.hasEldritch = true;
    if (stats.shield) {
      if (transferShield) {
        result.minionShield = stats.global;
        continue;
      }
      shield = stats.shield;
    }
    for (const [key, value] of Object.entries(stats.global)) {
      if (key.startsWith('socketed') && item !== s.equipment[s.socketSlot]) continue;
      add(result, key, item === quiver && key !== 'quiverBonusPct' ? value * quiverBonus : value);
    }
    if (stats.weapon) weapons.push({...stats,item});
  }
  if (result.hasEldritch) applyEldritchDefences(result, s, gearStats);
  result.dualWielding = weapons.length === 2;
  result.weaponCullBleedingByHand = [s.equipment.weapon,offhand?.slot === 'weapon' ? offhand : null]
    .filter(Boolean)
    .map(item => weapons.find(hand => hand.item === item)?.weapon.weaponCullBleeding || 0);
  if (weapons.length && !isAttack) result.mainHandDamage = weapons[0].weapon;
  // Keep the individual, unscaled bases for alternating and merged-hand attacks.
  Object.defineProperty(result, 'weaponHands', {value:weapons.map(hand => hand.weapon)});
  if (shield) Object.defineProperty(result, 'equippedShield', {value:shield});
  if (result.dualWielding) result.block += .15;
  if (isAttack && weapons.length) {
    // Equal numbers of alternating swings, with the duration of each hand.
    result.critChance = 0;
    let duration = 0;
    const perAttributeKey = /Per(?:Strength|Dexterity|Intelligence)$/;
    const weaponsWithAttributeDamage = weapons
      .filter(hand => Object.keys(hand.weapon).some(key => perAttributeKey.test(key)))
      .map(hand => ({weight:1 / weapons.length, weapon:hand.weapon}));
    if (weaponsWithAttributeDamage.length) result.weaponAttributeDamage = weaponsWithAttributeDamage;
    for (const hand of weapons) {
      for (const [key, value] of Object.entries(hand.weapon)) {
        if (perAttributeKey.test(key) || key === 'weaponCullBleeding') continue;
        add(result, key, value / weapons.length);
      }
      result.critChance += hand.crit / weapons.length;
      duration += 1 / hand.speed;
    }
    result.weaponRate = weapons.length / duration * (result.dualWielding ? 1.1 : 1);
    if (result.dualWielding) result.offHandTimeShare = 1 / weapons[1].speed / duration;
  }
  return shield;
}
