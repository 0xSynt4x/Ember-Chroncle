import { baseDefinition } from './item-bases.mjs';
import { pobMod, pobModStats } from './pob-mods.mjs';
import { pobUniqueDefinition, pobUniqueStats, mirroredEquipment } from './pob-uniques.mjs';
import { corruptionLines } from './corruption.mjs';
import { applyEldritchDefences, eldritchStats, hasEldritch } from './pob-eldritch.mjs';
import { qualityEnchantById } from '../game/league-panels.mjs';
import {mergeStatValue} from '../core/util.mjs';

// PoB Item.lua applies these implicit modifiers only to the weapon's own hits.
const weaponImplicitStats = {
  localAttackSpeed: 'localAttackSpeed', localCritChancePct: 'localCritChancePct',
  accuracy: 'accuracy', lifeOnHit: 'lifeOnHit', bonusManaHit: 'attackManaOnHit',
  bleedChance: 'bleedChance', physicalLifeLeech: 'physicalLifeLeech',
};

function add(target, key, value) {
  if (key === 'cullingStrike') target[key] = Math.max(target[key] || 0, value);
  else mergeStatValue(target, key, value);
}

export function canDualWield(main, offhand) {
  const a = baseDefinition(main), b = baseDefinition(offhand);
  // Oni-Goroshi / Goddess swords use both hand slots despite their
  // one-handed base, so nothing can pair with them.
  const usesBothHands = item =>
    Boolean(pobUniqueStats(item, null, true).global.usesBothHandSlots);
  return Boolean(a?.weaponType && b?.weaponType && !a.twoHanded && !b.twoHanded &&
    !usesBothHands(main) && !usesBothHands(offhand) &&
    (a.weaponType === 'wand') === (b.weaponType === 'wand'));
}

// Resolve local modifiers on one item before combining global increases. In
// particular, quality and local armour never scale the other armour slots.
const gearCache = new WeakMap();
export function gearStats(item, s, isAttack) {
  // Non-unique gear stats depend only on the item itself; cache by identity
  // plus a mutation signature (quality/enchant/affix values).
  if (item && !item.uniqueId && !hasEldritch(item) && !item.corruptionMods?.length) {
    const sig = [isAttack ? 1 : 0, item.quality || 0, item.enchant || 0,
      item.baseId || '', item.slot || '', item.rarity || '',
      item.defenseRoll ?? 1, item.base?.armor || 0, item.base?.evasionRating || 0,
      item.base?.energyShield || 0, item.base?.ward || 0, item.base?.block || 0,
      item.base?.damage || 0, item.base?.movementSpeed || 0, item.base?.type || '',
      ...(item.prefixes || []).flatMap(a => [a.id, a.unveiled ? 1 : 0, ...(a.values || [])]),
      ...(item.suffixes || []).flatMap(a => [a.id, a.unveiled ? 1 : 0, ...(a.values || [])]),
      ...(item.implicits || []).flatMap(a => [a.id || a.stat || '', a.value]),
      item.corruptionMods?.length || 0, item.anointment?.recipeId || '',
      item.catalyst ? `${item.catalyst.id}:${item.catalyst.quality}` : '',
      item.qualityEnchant?.type || ''].join(',');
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
  // "Implicit Modifier magnitudes are doubled / X% increased" (Nebulis,
  // The Grey Spire, String of Servitude, Stasis Prison): scale this item's
  // own implicit lines by the extra magnitude. pobUniqueStats already added
  // the base implicit values, so add only the increment. Conditional or
  // scaling implicit lines are left unscaled rather than guessed.
  const implicitPct = global.implicitEffectPct || 0;
  if (implicitPct && item.uniqueId && !item.corruptionMods?.length) {
    const definition = pobUniqueDefinition(item);
    for (const [i, line] of (definition?.lines || []).entries()) {
      if (!line.implicit || !line.mapped || line.socketRule || line.attribute ||
        line.life || line.blockOverride || line.condition || line.recent ||
        line.charge || line.attackOnly || !line.keys?.length) continue;
      const values = (line.numbers || []).map(number =>
        number.value ?? number.factor * (item.uniqueValues?.[i]?.[number.index] ?? 0));
      const target = line.local ? local : global;
      for (const [j, key] of line.keys.entries()) {
        const value = values[line.paired ? j % 2 : j] ?? values[0];
        if (value) add(target, key, value * line.scale * implicitPct);
      }
    }
  }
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
      // Corruption implicits replace the base implicit, so implicit
      // magnitude modifiers scale them instead.
      if (mod.stat) add(mod.scope === 'local' ? local : global, mod.stat,
        mod.value * (1 + implicitPct));
    }
  }
  for (const mod of [...item.prefixes, ...item.suffixes]) {
    const effects = pobModStats(mod);
    // Catalyst quality scales affixes carrying the catalyst tag.
    const scale = item.catalyst && (pobMod(mod.id)?.tags || []).includes(item.catalyst.tag)
      ? 1 + item.catalyst.quality / 100 : 1;
    for (const [scope, target] of [['local',local], ['global',global]]) {
      for (const [key, value] of Object.entries(effects[scope])) {
        add(target, key, value * scale);
      }
    }
  }
  // Anointment grants the notable's stats while worn.
  if (item.anointment?.stats)
    for (const [key, value] of Object.entries(item.anointment.stats))
      if (typeof value === 'number') add(global, key, value);
  // Harvest quality enchant (full original 14): quality no longer
  // increases defences/physical damage, it grants the enchant channel.
  const qEnchant = item.qualityEnchant?.type
    ? qualityEnchantById(item.qualityEnchant.type) : null;
  if (qEnchant && item.quality > 0)
    add(global, qEnchant.stat,
      Math.floor(item.quality / qEnchant.per) * qEnchant.value);
  const quality = qEnchant ? 1 : 1 + item.quality / 100;
  const baseOverrides = pobUniqueDefinition(item)?.baseOverrides;
  const shield = base?.type === 'Shield' ? {armor:0, evasionRating:0, energyShield:0, block:0} : null;
  // Official tooltip properties: final values after quality and local
  // modifiers, with a flag for values the item itself modified (shown
  // blue in the original; unmodified values stay white).
  const properties = {quality:item.quality || 0, defence:{}};
  for (const key of ['armor', 'evasionRating', 'energyShield', 'ward']) {
    const baseValue = baseOverrides?.[key] ?? item.base[key] ?? 0;
    const flat = baseValue * item.defenseRoll + (local[key] || 0);
    if (!flat) continue;
    const value = flat * quality * (1 + (local[key + 'Pct'] || 0));
    properties.defence[key] = {value, modified:Math.abs(value - baseValue) > 1e-9};
    add(global, key, value);
    if (shield && key !== 'ward') shield[key] = value;
  }
  if (item.base.movementSpeed) {
    add(global, 'movementSpeed', item.base.movementSpeed);
    properties.movementSpeed = item.base.movementSpeed;
  }
  if (item.base.block || local.block) {
    const block = ((item.base.block || 0) + (local.block || 0)) * (1 + (local.blockPct || 0));
    properties.block = {value:block, modified:Math.abs(block - (item.base.block || 0)) > 1e-9};
    add(global, 'block', block);
    if (shield) shield.block = block;
  }
  if (shield) return {global, shield, properties};
  if (!base?.weaponType) return {global, properties};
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
  const speed = base.properties.attack_rate * (1 + (local.localAttackSpeed || 0));
  const crit = base.properties.critical_strike_chance / 10000 * (1 + (local.localCritChancePct || 0));
  const physicalMin = physical - physicalSpread, physicalMax = physical + physicalSpread;
  properties.weapon = {
    physicalMin, physicalMax,
    physicalModified:Math.abs(physicalMin - base.properties.physical_damage_min) > 1e-9 ||
      Math.abs(physicalMax - base.properties.physical_damage_max) > 1e-9,
    elemental:Object.fromEntries(['Fire','Cold','Lightning','Chaos']
      .filter(element => weapon[`attack${element}Min`] || weapon[`attack${element}Max`])
      .map(element => [element, [weapon[`attack${element}Min`] || 0, weapon[`attack${element}Max`] || 0]])),
    crit, critModified:Math.abs(crit - base.properties.critical_strike_chance / 10000) > 1e-12,
    speed, speedModified:Math.abs(speed - base.properties.attack_rate) > 1e-12,
    range:base.properties.range ? base.properties.range / 10 : 0,
  };
  return {global, weapon, speed, crit, properties};
}

export function equipmentStats(s, result, isAttack, transferShield) {
  const weapons = [];
  let shield;
  const offhand = s.equipment.offhand;
  const quiver = baseDefinition(offhand)?.type === 'Quiver' ? offhand : null;
  const quiverBonus = 1 + (pobUniqueStats(s.equipment.weapon, s, isAttack).global.quiverBonusPct || 0);
  // Per-piece defence totals for gear-piece conversions (Prospero's
  // Protection, The Apostate, Ynda's Stand).
  const piece = {bodyArmor: 0, bodyEvasion: 0, shieldArmor: 0, armourEs: 0};
  for (const [slot, item] of Object.entries(mirroredEquipment(s))) {
    if (!item) continue;
    const stats = gearStats(item, s, isAttack);
    if (slot === 'body') {
      piece.bodyArmor = stats.global.armor || 0;
      piece.bodyEvasion = stats.global.evasionRating || 0;
    }
    if (stats.shield) piece.shieldArmor = stats.global.armor || 0;
    if (['helmet', 'body', 'gloves', 'boots', 'offhand'].includes(slot))
      piece.armourEs += stats.global.energyShield || 0;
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
  // B13a gear-piece conversions, settled on the pieces' own defence
  // totals (local quality/increases already inside gearStats).
  if (result.gainNoArmourFromBodyArmour) result.armor -= piece.bodyArmor;
  if (result.shieldArmourDoubled) result.armor += piece.shieldArmor;
  if (result.lifeInsteadOfEsFromArmour && piece.armourEs) {
    result.energyShield -= piece.armourEs;
    result.maxHp += piece.armourEs;
  }
  if (result.wardInsteadOfBodyDefencesPct) {
    const share = result.wardInsteadOfBodyDefencesPct;
    result.armor -= piece.bodyArmor * share;
    result.evasionRating -= piece.bodyEvasion * share;
    result.ward = (result.ward || 0) +
      (piece.bodyArmor + piece.bodyEvasion) * share;
  }
  // Wings of Entropy counts as dual wielding with a single weapon:
  // dual-wield block and attack-speed bonuses apply, but there is no
  // second hand to alternate with.
  result.countsAsDualWielding = result.countsAsDualWielding || 0;
  result.dualWielding = weapons.length === 2 ||
    Boolean(result.countsAsDualWielding && weapons.length === 1);
  result.weaponCullBleedingByHand = [s.equipment.weapon,offhand?.slot === 'weapon' ? offhand : null]
    .filter(Boolean)
    .map(item => weapons.find(hand => hand.item === item)?.weapon.weaponCullBleeding || 0);
  if (weapons.length && !isAttack) result.mainHandDamage = weapons[0].weapon;
  // Keep the individual, unscaled bases for alternating and merged-hand attacks.
  Object.defineProperty(result, 'weaponHands', {value:weapons.map(hand => hand.weapon)});
  if (shield) Object.defineProperty(result, 'equippedShield', {value:shield});
  result.bodyArmourEvasion = piece.bodyEvasion;
  if (result.dualWielding) result.block += .15;
  if (isAttack && weapons.length) {
    // Equal numbers of alternating swings, with the duration of each hand.
    result.critChance = 0;
    let duration = 0;
    const perAttributeKey = /Per(?:Strength|Dexterity|Intelligence)$/;
    const weaponsWithAttributeDamage = weapons
      .filter(hand => Object.keys(hand.weapon).some(key => perAttributeKey.test(key)))
      // Copy: applyPobModConditions deletes the per-attribute keys, and
      // hand.weapon may be the shared gearStats cache entry.
      .map(hand => ({weight:1 / weapons.length, weapon:{...hand.weapon}}));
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
    if (weapons.length === 2) result.offHandTimeShare = 1 / weapons[1].speed / duration;
  }
  return shield;
}
