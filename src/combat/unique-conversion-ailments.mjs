import {pobUniqueDefinition, mirroredEquipment} from '../items/pob-uniques.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {enemyMarked} from '../skills/curse-gems.mjs';
import {empoweredAttackCount} from '../skills/active-effects.mjs';

// B7 fold: conversion/ailment unique lines that need live state the
// text-only channel (unique-effects.mjs) and the conditional context
// cannot see: socketed gem colours (Triad Grip, Doomsower), enemy
// chill/shock magnitude (Heatshiver), split-line pairs whose value and
// condition sit on adjacent definition lines (The Taming, Abhorrent
// Interrogation, The Wasp Nest), and gates on resolved stats/state
// (Avatar of Fire, Glorious Madness, warcry exerts, Cat's Stealth,
// player bleeding/ailments, marked enemy). Detection is by unique line
// text on equipped items, like elder-shaper.mjs / unique-states.mjs; the
// text channel cuts every line handled here (B7_IMPLEMENTED_LINES), so
// there is no double count. Called from calculateStats after
// uniqueSkillStats so result.avatarOfFire / result.gloriousMadness are
// already resolved.

const LINES = {
  heatshiverChill: /^Gain ([\d.]+)% of Cold Damage as Extra Fire Damage per 1% Chill Effect on Enemy$/,
  heatshiverFrozen: /^Gain ([\d.]+)% of Cold Damage as Extra Fire Damage against Frozen Enemies$/,
  heatshiverShock: /^Gain ([\d.]+)% of Lightning Damage as Extra Cold Damage per 2% Shock Effect on Enemy$/,
  doomsower: /^Attack Skills gain ([\d.]+)% of Physical Damage as Extra Fire Damage per Socketed Red Gem$/,
  triad: /^Minions convert ([\d.]+)% of Physical Damage to (Fire|Cold|Lightning|Chaos) Damage per (?:Socketed (Red|Green|Blue) Gem|Empty Socket)$/,
  vulconus: /^([\d.]+)% of Physical Damage Converted to Fire while you have Avatar of Fire$/,
  akoya: /^Non-Exerted Attacks deal no Damage$/,
  beacon: /^All Damage inflicts Poison while affected by Glorious Madness$/,
  farrulBleed: /^Attacks always inflict Bleeding while you have Cat's Stealth$/,
  farrulCrimsonDance: /^You have Crimson Dance while you have Cat's Stealth$/,
  venopunctureChill: /^You are Chilled while you are Bleeding$/,
  immortalFlesh: /^([\d.]+)% increased Armour while not Ignited, Frozen or Shocked$/,
  mercenaryLot: /^([\d.]+)% increased Damage with Hits and Ailments against Marked Enemy$/,
  threeStep: /^([\d.]+)% chance to Avoid Elemental Ailments while Phasing$/,
  tamingValue: /^\(([\d.-]+)\)% increased Elemental Damage with Hits and Ailments for$/,
  tamingCondition: /^each type of Elemental Ailment on Enemy$/,
  abhorrentValue: /^Enemies take ([\d.]+)% increased Elemental Damage from your Hits for$/,
  abhorrentCondition: /^each Withered you have inflicted on them$/,
  waspValue: /^Attacks with this Weapon deal ([\d.]+) to ([\d.]+) added Chaos Damage against$/,
  waspCondition: /^Enemies affected by at least ([\d.]+) Poisons$/,
};

function equipped(s) {
  return Object.entries(mirroredEquipment(s))
    .filter(([, item]) => item)
    .map(([slot, item]) => ({slot, item, def: pobUniqueDefinition(item)}))
    .filter(entry => entry.def);
}
function findLines(s, pattern) {
  const out = [];
  for (const {slot, item, def} of equipped(s)) {
    def.lines.forEach((line, index) => {
      const match = line.text.match(pattern);
      if (match) out.push({slot, item, def, index, match,
        values: item.uniqueValues?.[index] ?? []});
    });
  }
  return out;
}
const has = (s, pattern) => findLines(s, pattern).length > 0;
function rolled(entry, captureIndex = 1, valueIndex = 0) {
  const value = entry?.values?.[valueIndex];
  if (Number.isFinite(value)) return value;
  const capture = entry?.match?.[captureIndex] ?? '';
  const range = String(capture).match(/^(-?[\d.]+)-(-?[\d.]+)$/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  return Number(capture) || 0;
}
const sumRolled = (s, pattern) =>
  findLines(s, pattern).reduce((sum, entry) => sum + rolled(entry), 0);

// Socketed gem colours on one equipped item: counts by gem attribute
// colour plus empty sockets. Gem colour is the gem's own colour, not the
// socket's (Triad Grip / Doomsower wording).
function socketedGemColours(s, slot, item) {
  const counts = {red: 0, green: 0, blue: 0, socketed: 0};
  for (const group of equippedGemGroups(s)) {
    if (group.equipmentSlot !== slot) continue;
    for (const member of group.members) {
      if (!member.instance || !member.definition) continue;
      counts.socketed++;
      for (const colour of member.definition.attributeColors ?? [])
        if (colour in counts) counts[colour]++;
    }
  }
  counts.empty = Math.max(0, (item?.sockets?.colors?.length ?? 0) - counts.socketed);
  return counts;
}

export function uniqueConversionSignature(s) {
  const e = s?.enemy;
  const alive = e && e.hp > 0;
  const ailments = alive ? (e.ailments || []) : [];
  const u = s?.uniqueStates;
  return JSON.stringify([
    alive ? Math.round((e.chillTime > 0 ? e.chill || 0 : 0) * 100) : 0,
    alive ? Math.round((e.shockTime > 0 ? e.shock || 0 : 0) * 100) : 0,
    alive && e.frozen > 0 ? 1 : 0,
    Math.min(15, ailments.filter(a => a.kind === 'poison' && a.remaining > 0).length),
    alive && e.playerWither?.remaining > 0 ? e.playerWither.stacks : 0,
    ['ignite', 'chill', 'shock', 'freeze'].filter(k => ailments.some(a => a.kind === k && a.remaining > 0)).length
      + (alive && e.chillTime > 0 ? 1 : 0) + (alive && e.frozen > 0 ? 1 : 0)
      + (alive && e.shockTime > 0 ? 1 : 0)
      + (alive && e.scorchUntil > s.elapsed ? 1 : 0)
      + (alive && e.brittleUntil > s.elapsed ? 1 : 0)
      + (alive && e.sappedUntil > s.elapsed ? 1 : 0),
    alive && enemyMarked(s, e) ? 1 : 0,
    empoweredAttackCount(s) > 0 ? 1 : 0,
    u?.aspectKind === 'cat' ? u.aspectPhase : -1,
    (s?.playerAilments?.bleeds || []).some(b => b.remaining > 0) ? 1 : 0,
    ['ignite', 'freeze', 'shock'].map(k => s?.playerAilments?.[k] > 0 ? 1 : 0).join(''),
    (s?.phasingUntil || 0) > s?.elapsed ? 1 : 0,
    equipped(s).map(({slot, item}) =>
      [slot, item.uniqueId || item.baseId,
        (item.sockets?.colors || []).join('')].join(':')).join('|'),
    equippedGemGroups(s).map(group => group.members
      .map(member => member.instance?.definitionId || '').join(',')).join('|'),
  ]);
}

export function uniqueConversionStats(s, skill, result) {
  const tags = skill?.tags ?? [];
  const isAttack = tags.includes('攻击');
  const e = s?.enemy;
  const alive = e && e.hp > 0;

  // Heatshiver / Replica Heatshiver: gain scales with the enemy's
  // current chill/shock magnitude (fraction, e.g. 0.30 = 30% effect).
  if (alive && e.chillTime > 0)
    result.extraColdAsFire = (result.extraColdAsFire || 0)
      + sumRolled(s, LINES.heatshiverChill) / 100 * (e.chill || 0) * 100;
  if (alive && e.frozen > 0)
    result.extraColdAsFire = (result.extraColdAsFire || 0)
      + sumRolled(s, LINES.heatshiverFrozen) / 100;
  if (alive && e.shockTime > 0)
    result.extraLightningAsCold = (result.extraLightningAsCold || 0)
      + sumRolled(s, LINES.heatshiverShock) / 100 * (e.shock || 0) * 100 / 2;

  // Doomsower: extra fire per red gem socketed in the weapon.
  if (isAttack) {
    for (const entry of findLines(s, LINES.doomsower)) {
      const {red} = socketedGemColours(s, entry.slot, entry.item);
      result.extraPhysicalAsFire = (result.extraPhysicalAsFire || 0)
        + rolled(entry) / 100 * red;
    }
  }
  // Triad Grip: minion physical conversion per socketed gem colour /
  // empty socket on the gloves.
  for (const entry of findLines(s, LINES.triad)) {
    const counts = socketedGemColours(s, entry.slot, entry.item);
    const colour = entry.match[3]?.toLowerCase();
    const count = colour ? counts[colour] : counts.empty;
    const key = 'minionConvertPhysicalTo' + entry.match[2];
    result[key] = (result[key] || 0) + rolled(entry) / 100 * count;
  }

  // Vulconus: conversion only while Avatar of Fire is up (keystone or
  // granted); conversion.mjs merges it with the keystone's own 50%.
  if (result.avatarOfFire)
    result.physToFire = (result.physToFire || 0)
      + sumRolled(s, LINES.vulconus) / 100;

  // Akoya's Gaze: attacks that are not exerted deal no damage.
  if (isAttack && has(s, LINES.akoya) && !(empoweredAttackCount(s) > 0))
    result.dealNoAllDamage = 1;

  // Beacon of Madness: all damage inflicts poison under Glorious Madness
  // (resolved by uniqueSkillStats before this fold).
  if (result.gloriousMadness && has(s, LINES.beacon)) {
    result.allDamageCanPoison = 1;
    result.poisonChance = Math.max(result.poisonChance || 0, 1);
  }

  // Farrul's Pounce: attacks always bleed during Cat's Stealth (aspect
  // phase 0 is Stealth in unique-states.mjs).
  const u = s?.uniqueStates;
  if (isAttack && u?.aspectKind === 'cat' && u.aspectPhase === 0
      && has(s, LINES.farrulBleed))
    result.bleedChance = Math.max(result.bleedChance || 0, 1);
  // Farrul's Pounce: Crimson Dance during Cat's Stealth.
  if (u?.aspectKind === 'cat' && u.aspectPhase === 0
      && has(s, LINES.farrulCrimsonDance))
    result.crimsonDance = 1;

  // Venopuncture: chilled while bleeding (engine reads selfChilled as a
  // permanent chill while the gate holds; Icefang Orbit sets it too).
  if (has(s, LINES.venopunctureChill)
      && (s?.playerAilments?.bleeds || []).some(b => b.remaining > 0))
    result.selfChilled = 1;

  // Immortal Flesh: armour while free of ignite/freeze/shock.
  const player = s?.playerAilments || {};
  if (!(player.ignite > 0) && !(player.freeze > 0) && !(player.shock > 0))
    result.armorPct = (result.armorPct || 0)
      + sumRolled(s, LINES.immortalFlesh) / 100;

  // Three-step Assault: avoid elemental ailments while phasing.
  if (result.phasing || (s.phasingUntil || 0) > s.elapsed)
    result.elementalAvoidance = (result.elementalAvoidance || 0)
      + sumRolled(s, LINES.threeStep) / 100;

  // Mercenary's Lot: hit and ailment damage against the marked enemy
  // (defense.mjs markedHitAilmentDamagePct channel).
  if (alive && enemyMarked(s, e))
    result.markedHitAilmentDamagePct = (result.markedHitAilmentDamagePct || 0)
      + sumRolled(s, LINES.mercenaryLot) / 100;

  // Split-line pairs: value line immediately followed by its condition
  // line on the same item.
  for (const {item, def} of equipped(s)) {
    def.lines.forEach((line, index) => {
      const next = def.lines[index + 1];
      if (!next) return;
      const entry = {item, def, index,
        values: item.uniqueValues?.[index] ?? []};
      let match;
      if ((match = line.text.match(LINES.tamingValue))
          && LINES.tamingCondition.test(next.text)) {
        entry.match = match;
        const types = alive ? [
          (e.ailments || []).some(a => a.kind === 'ignite' && a.remaining > 0),
          e.chillTime > 0, e.frozen > 0, e.shockTime > 0,
          e.scorchUntil > s.elapsed, e.brittleUntil > s.elapsed,
          e.sappedUntil > s.elapsed,
        ].filter(Boolean).length : 0;
        result.elementalDamagePct = (result.elementalDamagePct || 0)
          + rolled(entry) / 100 * types;
      } else if ((match = line.text.match(LINES.abhorrentValue))
          && LINES.abhorrentCondition.test(next.text)) {
        entry.match = match;
        const stacks = alive && e.playerWither?.remaining > 0
          ? e.playerWither.stacks : 0;
        result.enemyElementalHitDamageTakenPct =
          (result.enemyElementalHitDamageTakenPct || 0)
          + rolled(entry) / 100 * stacks;
      } else if ((match = line.text.match(LINES.waspValue))
          && LINES.waspCondition.test(next.text)) {
        const needed = Number(next.text.match(LINES.waspCondition)[1]);
        const poisons = alive
          ? (e.ailments || []).filter(a => a.kind === 'poison' && a.remaining > 0).length
          : 0;
        if (isAttack && poisons >= needed) {
          result.attackChaosMin = (result.attackChaosMin || 0) + Number(match[1]);
          result.attackChaosMax = (result.attackChaosMax || 0) + Number(match[2]);
        }
      }
    });
  }

  result.uniqueConversionSignature = uniqueConversionSignature(s);
}
