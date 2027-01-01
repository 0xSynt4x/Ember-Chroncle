import { baseDefinition } from './item-bases.mjs';
import { pobMod, pobModStats } from './pob-mods.mjs';
import { pobUniqueDefinition, pobUniqueStats, mirroredEquipment } from './pob-uniques.mjs';
import { corruptionLines, CORRUPT_MODS } from './corruption.mjs';
import { applyEldritchDefences, eldritchStats, hasEldritch } from './pob-eldritch.mjs';
import { qualityEnchantById, catalystTags, catalystEnhancedValue } from '../game/league-panels.mjs';
import {mergeStatValue} from '../core/util.mjs';

// PoB Item.lua applies these implicit modifiers only to the weapon's own hits.
const weaponImplicitStats = {
  localAttackSpeed: 'localAttackSpeed', localCritChancePct: 'localCritChancePct',
  accuracy: 'accuracy', lifeOnHit: 'lifeOnHit', bonusManaHit: 'attackManaOnHit',
  bleedChance: 'bleedChance', physicalLifeLeech: 'physicalLifeLeech',
};

function add(target, key, value) {
  // Curse-on-hit sources do not stack: each hit applies the curse once,
  // so the strongest source's effect (and chance) wins, like culling.
  if (key === 'cullingStrike' || key.startsWith('curseOnHit'))
    target[key] = Math.max(target[key] || 0, value);
  else mergeStatValue(target, key, value);
}

// Catalyst quality (rings/amulets only, see league-panels) enhances
// every modifier carrying the catalyst's tags: explicit affixes,
// base implicits, corruption implicits and unique lines alike, with
// the bonus floored in raw display units. Settlement and the hover
// card share these helpers so the shown value is the settled value.
// Explicit/corruption mods carry real PoB tags; base implicits and
// unique lines do not, so their tags are inferred from the stat key.
const CATALYST_STAT_TAGS = {
  maxHp:['life'], hpPct:['life'], regen:['life'], lifeRegenPct:['life'],
  lifeOnHit:['life','attack'], lifeOnKill:['life'], lifeOnBlock:['life'],
  physicalLifeLeech:['life','physical','attack'],
  bonusMana:['mana'], manaPct:['mana'], manaRegenPct:['mana'],
  bonusManaRegen:['mana'], manaOnKill:['mana'], manaOnBlock:['mana'],
  attackManaOnHit:['mana','attack'], physicalManaLeech:['mana','physical','attack'],
  manaReservationEfficiency:['mana'],
  strength:['attribute'], dexterity:['attribute'], intelligence:['attribute'],
  allAttributes:['attribute'], strengthPct:['attribute'],
  dexterityPct:['attribute'], intelligencePct:['attribute'],
  fireResistance:['resistance','elemental','fire'],
  coldResistance:['resistance','elemental','cold'],
  lightningResistance:['resistance','elemental','lightning'],
  chaosResistance:['resistance','chaos'], resistance:['resistance'],
  fireLightningRes:['resistance'], fireColdRes:['resistance'],
  coldLightningRes:['resistance'], minionResistance:['resistance'],
  maxFireResistance:['resistance'], maxColdResistance:['resistance'],
  maxLightningResistance:['resistance'], maxChaosResistance:['resistance'],
  armor:['defences'], evasionRating:['defences'], energyShield:['defences'],
  ward:['defences'], armorPct:['defences'], evasionRatingPct:['defences'],
  energyShieldPct:['defences'], wardPct:['defences'],
  energyShieldRechargePct:['defences'], block:['defences'],
  attackMin:['attack','physical_damage','physical'],
  attackMax:['attack','physical_damage','physical'],
  accuracy:['attack'], meleePct:['attack'], projectilePct:['attack'],
  attackSpeed:['attack','speed'], castSpeed:['caster','speed'],
  movementSpeed:['speed'], projectileSpeedPct:['speed'],
  spellDamagePct:['caster','caster_damage'],
  spellCritChancePct:['caster','critical'],
  critChancePct:['critical'], critMulti:['critical'],
  elementalDamagePct:['elemental_damage','elemental'],
  firePct:['elemental_damage','elemental','fire'],
  coldPct:['elemental_damage','elemental','cold'],
  lightningPct:['elemental_damage','elemental','lightning'],
  attackFireMin:['attack','elemental_damage','fire'],
  attackFireMax:['attack','elemental_damage','fire'],
  attackColdMin:['attack','elemental_damage','cold'],
  attackColdMax:['attack','elemental_damage','cold'],
  attackLightningMin:['attack','elemental_damage','lightning'],
  attackLightningMax:['attack','elemental_damage','lightning'],
  fireMin:['elemental_damage','fire'], fireMax:['elemental_damage','fire'],
  coldMin:['elemental_damage','cold'], coldMax:['elemental_damage','cold'],
  lightningMin:['elemental_damage','lightning'],
  lightningMax:['elemental_damage','lightning'],
  chaosPct:['chaos_damage','chaos'],
  attackChaosMin:['attack','chaos_damage'], attackChaosMax:['attack','chaos_damage'],
  chaosMin:['chaos_damage'], chaosMax:['chaos_damage'],
  physicalPct:['physical_damage','physical'],
};
const statTagsMatch = (keys, tags) =>
  (keys || []).some(key => (CATALYST_STAT_TAGS[key] || []).some(tag => tags.includes(tag)));

// Explicit affix with catalyst-enhanced raw values (or the affix
// itself when the catalyst does not apply / tags do not match).
// Constant effects (e.g. +1 gem level) ignore values in pobModStats,
// and value-based +1 floors back to +1, matching the original.
export function catalystEnhancedAffix(item, affix) {
  const tags = catalystTags(item);
  if (!tags.length || !(pobMod(affix.id)?.tags || []).some(tag => tags.includes(tag)))
    return affix;
  const quality = item.catalyst.quality;
  return {...affix, values: affix.values.map(value => catalystEnhancedValue(value, quality))};
}

// Base implicits with catalyst-enhanced values. Implicit values are
// stored scaled (48% resistance as 0.48); enhancement floors in the
// raw display units, so unscale, enhance, rescale.
export function catalystEnhancedImplicits(item) {
  const tags = catalystTags(item);
  if (!tags.length || !item.implicits?.length) return item.implicits;
  const scales = new Map();
  for (const mod of baseDefinition(item)?.implicits || [])
    for (const stat of mod.stats) scales.set(`${mod.id}:${stat.id}`, stat.scale);
  const quality = item.catalyst.quality;
  return item.implicits.map(mod => {
    if (!statTagsMatch([mod.stat], tags)) return mod;
    const scale = scales.get(`${mod.id}:${mod.stat}`) ?? 1;
    const raw = mod.value / scale;
    return {...mod, value: catalystEnhancedValue(raw, quality) * scale};
  });
}

// Corruption implicits carry real tags; enhance their raw values so
// corruptionLines(clone) settles and displays the enhanced text.
export function catalystEnhancedCorruptionMods(item) {
  const tags = catalystTags(item);
  if (!tags.length || !item.corruptionMods?.length) return item.corruptionMods;
  const quality = item.catalyst.quality;
  return item.corruptionMods.map(mod => {
    const def = CORRUPT_MODS.find(entry => entry.id === mod.id);
    if (!(def?.tags || []).some(tag => tags.includes(tag))) return mod;
    return {...mod, values: mod.values.map(value => catalystEnhancedValue(value, quality))};
  });
}

// Unique jewellery: enhance the rolled values of mapped lines whose
// stat keys carry the catalyst tags, so pobUniqueStats(clone) and
// pobUniqueLines(clone) agree. Life-condition lines settle in a
// later engine phase from the equipped item itself, so they are left
// unenhanced in both settlement and display rather than diverging.
// Fixed-value lines (no roll) cannot ride the clone; they are
// reported by catalystFixedUniqueLines for a delta + text rewrite.
export function catalystEnhancedUniqueItem(item) {
  const tags = catalystTags(item);
  const def = tags.length && item.uniqueId ? pobUniqueDefinition(item) : null;
  if (!def || !item.uniqueValues) return item;
  const quality = item.catalyst.quality;
  let changed = false;
  const uniqueValues = item.uniqueValues.map((values, index) => {
    const line = def.lines[index];
    if (!line?.mapped || line.socketRule || line.life || !Array.isArray(values) ||
        !statTagsMatch(line.keys, tags)) return values;
    changed = true;
    return values.map(value => catalystEnhancedValue(value, quality));
  });
  return changed ? {...item, uniqueValues} : item;
}

// Unconditional fixed-value unique lines the catalyst enhances:
// {index, raw, enhanced, scale, local, keys} with raw/enhanced in
// display units (before the line's sign/scale are applied).
export function catalystFixedUniqueLines(item) {
  const tags = catalystTags(item);
  const def = tags.length && item.uniqueId ? pobUniqueDefinition(item) : null;
  if (!def) return [];
  const quality = item.catalyst.quality;
  const out = [];
  def.lines.forEach((line, index) => {
    if (!line.mapped || line.socketRule || line.life || line.condition ||
        line.recent || line.charge || line.attackOnly || line.attribute ||
        line.blockOverride || !line.keys?.length ||
        !statTagsMatch(line.keys, tags)) return;
    if (line.implicit && item.corruptionMods?.length) return;
    const fixed = (line.numbers || []).filter(number => number.value !== undefined);
    if (!fixed.length || fixed.length !== (line.numbers || []).length) return;
    const numbers = fixed.map(number => ({raw:number.value,
      enhanced:catalystEnhancedValue(number.value, quality)}));
    if (numbers.some(({raw, enhanced}) => enhanced !== raw))
      out.push({index, numbers, scale:line.scale ?? 1,
        local:Boolean(line.local), keys:line.keys, paired:Boolean(line.paired)});
  });
  return out;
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
  const {local, global} = pobUniqueStats(catalystEnhancedUniqueItem(item), s, isAttack);
  // Fixed-value unique lines the catalyst enhances (rolled lines ride
  // the enhanced clone above; these have no roll to enhance).
  for (const entry of catalystFixedUniqueLines(item)) {
    const target = entry.local ? local : global;
    entry.keys.forEach((key, j) => {
      const number = entry.numbers[entry.paired ? j % 2 : j] ?? entry.numbers[0];
      add(target, key, (number.enhanced - number.raw) * entry.scale);
    });
  }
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
      for (const mod of catalystEnhancedImplicits(item)) {
        const localStat = base?.weaponType && weaponImplicitStats[mod.stat];
        add(localStat ? local : global, localStat || mod.stat, mod.value);
      }
    }
  }
  if (item.enchant) add(global, item.slot === 'weapon' ? 'damagePct' : 'hpPct', item.enchant);
  if (item.corruptionMods) {
    for (const mod of corruptionLines(
        {...item, corruptionMods: catalystEnhancedCorruptionMods(item)})) {
      // Corruption implicits replace the base implicit, so implicit
      // magnitude modifiers scale them instead.
      if (mod.stat) add(mod.scope === 'local' ? local : global, mod.stat,
        mod.value * (1 + implicitPct));
    }
  }
  for (const mod of [...item.prefixes, ...item.suffixes]) {
    // Catalyst quality enhances affixes carrying the catalyst tags,
    // floored per raw value (see catalystEnhancedAffix).
    const effects = pobModStats(catalystEnhancedAffix(item, mod));
    for (const [scope, target] of [['local',local], ['global',global]]) {
      for (const [key, value] of Object.entries(effects[scope])) {
        add(target, key, value);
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
  // Quality adds with local increased modifiers, it does not multiply
  // them: flat * (1 + quality/100 + localPct). A quality enchant
  // replaces the defence/physical quality bonus entirely (factor 0).
  const qualityPct = qEnchant ? 0 : (item.quality || 0) / 100;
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
    const value = flat * (1 + qualityPct + (local[key + 'Pct'] || 0));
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
  const physicalScale = local.noPhysicalDamage ? 0 : 1 + qualityPct + (local.physicalPct || 0);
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
  // Battlemage reads the main-hand weapon specifically (3.19: "Gain
  // Added Spell Damage equal to the Damage of your Main Hand Weapon");
  // weapons[] follows equipment-object order, so pick by slot, never
  // by iteration order, and an off-hand-only weapon grants nothing.
  if (!isAttack) {
    const mainHand = weapons.find(hand => hand.item === s.equipment.weapon);
    if (mainHand) result.mainHandDamage = mainHand.weapon;
  }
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
