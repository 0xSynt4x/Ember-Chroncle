import {socketRules} from '../items/unique-sockets.mjs';
import {pobUniqueDefinition} from '../items/pob-uniques.mjs';
import {uniqueJewelSocketError} from './unique-jewels.mjs';

// Abyssal socket system (user decision 2026-12-26, modern values).
//
// Data model: item.abyssJewels is an array of jewel ids (or null) whose
// length equals the item's abyssal socket count, implicit socket included
// (see syncAbyssJewels in unique-sockets.mjs). The jewel itself always
// lives in s.jewelBag; equipment only holds the reference, mirroring tree
// jewel sockets. Consequences, by construction:
// - equip/unequip/stash: the jewel travels with the item and only affects
//   the panel while the item is equipped (and meets its requirements).
// - sell/salvage/bulk-sell/destroy: the reference dies with the item, the
//   jewel stays in the jewel bag. A jewel can never be lost with gear.
// - corruption replacing the implicit (Darkness Enthroned) or an Ancient
//   Orb changing the unique: excess references are dropped by
//   syncAbyssJewels and those jewels are simply back in the bag.
// - a jewel socketed in gear cannot be socketed in the tree (or crafted)
//   until removed, and vice versa.
//
// Trigger skill definitions are the level-20 values from PoB vendor data
// (PathOfBuilding-v2.67.2 src/Data/Skills/other.lua), with effectiveness
// interpolation resolved by Modules/CalcTools.lua:
//   eff = (3.885209 + 0.360246*(actorLevel-1)) * baseEffectiveness
//         * (1+incrementalEffectiveness)^(actorLevel-1)
// Spirit Burst: actorLevel 70, base 1.875, incremental 0.04, raw 0.8-1.2
//   -> 645-968 physical, crit 6%, added damage effectiveness 120%,
//      1 + 6 additional projectiles in a nova (one hits a single target).
// Shade Form: 3s physical immunity, 20% on using a skill socketed in the
//   Shroud, 40s cooldown that does not recover during the buff.
// Death Walk: corpses explode for 5% of corpse life as fire damage.
export const SPIRIT_BURST = Object.freeze({
  level: 20, min: 645, max: 968, critChance: .06,
  addedEffectiveness: 1.2, projectiles: 7,
});
export const SHADE_FORM = Object.freeze({
  level: 20, chance: .2, duration: 3, cooldown: 40,
});
export const DEATH_WALK = Object.freeze({level: 20, corpseLifePct: .05});

export const ABYSS_EYE_NAMES = {
  murderous: '凶残眼', searching: '探寻眼', hypnotic: '催眠眼', ghastly: '阴森眼',
};

export function abyssSocketCount(item) {
  return socketRules(item).abyssal ?? 0;
}

// Rolled value of the unique line matching `pattern`, or undefined.
export function uniqueLineValue(item, pattern) {
  const def = pobUniqueDefinition(item);
  if (!def) return undefined;
  const index = def.lines.findIndex(line => pattern.test(line.text));
  if (index < 0) return undefined;
  return item.uniqueValues?.[index]?.[0];
}
export function hasUniqueLine(item, pattern) {
  return pobUniqueDefinition(item)?.lines.some(line => pattern.test(line.text)) ?? false;
}

// Items currently worn that carry abyssal sockets. During getStats the
// equipment object only contains requirement-met items (resolveEquipment),
// so inactive gear contributes nothing, as in the original.
export function equippedAbyssItems(s) {
  return Object.values(s?.equipment ?? {})
    .filter(item => item && abyssSocketCount(item) > 0);
}

// Abyss jewels socketed in one item, in socket order (nulls skipped).
export function socketedAbyssJewels(s, item) {
  const bag = new Map((s?.jewelBag ?? []).map(jewel => [jewel.id, jewel]));
  return (item?.abyssJewels ?? []).map(id => id ? bag.get(id) ?? null : null);
}

// Every abyss jewel affecting the character: tree/cluster sockets plus
// equipped gear. `treeJewelIds` are the ids jewelStats already resolved
// as unlocked; gear jewels come from equipped items only.
export function affectingAbyssJewels(s, treeJewelIds = []) {
  const bag = new Map((s?.jewelBag ?? []).map(jewel => [jewel.id, jewel]));
  const jewels = [];
  for (const id of treeJewelIds) {
    const jewel = bag.get(id);
    if (jewel?.kind === 'abyss') jewels.push(jewel);
  }
  for (const item of equippedAbyssItems(s)) {
    for (const jewel of socketedAbyssJewels(s, item)) if (jewel) jewels.push(jewel);
  }
  return jewels;
}

// Is this jewel referenced by any equipment abyssal socket (worn or not)?
export function jewelInAbyssSocket(s, jewelId) {
  const items = [...Object.values(s?.equipment ?? {}),
    ...(s?.inventory ?? []), ...(s?.stash ?? [])];
  return items.some(item => item?.abyssJewels?.includes(jewelId));
}

function findItem(s, itemId) {
  return [...Object.values(s?.equipment ?? {}),
    ...(s?.inventory ?? []), ...(s?.stash ?? [])]
    .find(item => item?.id === itemId) ?? null;
}

const SUBSUME = /Socketed Rare Abyssal Jewels will be Consumed/;

// Socket (jewelId) or unsocket (null) one abyssal socket of an item the
// player owns (equipped, bag or stash). Subsume the Source consumes rare
// abyss jewels instead: the jewel leaves the bag and one of its modifiers
// is retained in that socket (item.subsumedModifiers), scaled by the
// item's increased explicit modifier magnitudes in abyssStats.
export function setAbyssJewel(s, itemId, index, jewelId, rng = Math.random) {
  const item = findItem(s, itemId);
  if (!item) return {ok: false, message: '找不到这件装备。'};
  const count = abyssSocketCount(item);
  if (!count) return {ok: false, message: '这件装备没有深渊插槽。'};
  if (!Number.isInteger(index) || index < 0 || index >= count)
    return {ok: false, message: '深渊插槽无效。'};
  if (!Array.isArray(item.abyssJewels) || item.abyssJewels.length !== count)
    return {ok: false, message: '深渊插槽数据无效。'};
  if (jewelId === null || jewelId === undefined) {
    if (item.subsumedModifiers?.[index])
      return {ok: false, message: '被吞噬的珠宝词缀已保留在此孔中，无法卸下。'};
    if (!item.abyssJewels[index]) return {ok: false, message: '该深渊插槽没有珠宝。'};
    item.abyssJewels[index] = null;
    return {ok: true, message: '已卸下深渊珠宝，放回珠宝仓库。'};
  }
  const jewel = (s.jewelBag ?? []).find(entry => entry.id === jewelId);
  if (!jewel) return {ok: false, message: '珠宝仓库中没有这颗珠宝。'};
  if (jewel.kind !== 'abyss')
    return {ok: false, message: '深渊插槽只能镶嵌深渊珠宝。'};
  if (item.abyssJewels[index] === jewelId)
    return {ok: false, message: '这颗珠宝已镶在这里。'};
  if (item.subsumedModifiers?.[index])
    return {ok: false, message: '该孔已保留被吞噬的词缀。'};
  if (Object.values(s.jewels ?? {}).includes(jewelId))
    return {ok: false, message: '请先从天赋插槽取下这颗珠宝。'};
  if (jewelInAbyssSocket(s, jewelId))
    return {ok: false, message: '请先从其他装备的深渊插槽卸下这颗珠宝。'};
  const uniqueError = uniqueJewelSocketError(s, jewel, item.abyssJewels[index]);
  if (uniqueError) return {ok: false, message: uniqueError};
  if (hasUniqueLine(item, SUBSUME) && jewel.rarity === 'rare') {
    if (!jewel.affixes.length)
      return {ok: false, message: '这颗稀有深渊珠宝没有可保留的词缀。'};
    const affix = jewel.affixes[Math.min(jewel.affixes.length - 1,
      Math.floor(rng() * jewel.affixes.length))];
    s.jewelBag = s.jewelBag.filter(entry => entry.id !== jewelId);
    item.subsumedModifiers ??= Array.from({length: count}, () => null);
    item.subsumedModifiers[index] = structuredClone(affix);
    item.abyssJewels[index] = null;
    return {ok: true, message: '稀有深渊珠宝已被吞噬，一条词缀保留在此孔中。'};
  }
  item.abyssJewels[index] = jewelId;
  return {ok: true, message: '已镶嵌深渊珠宝。'};
}

// ---------------------------------------------------------------------------
// Spirit Charges (Lightpoacher / Hale Negator). There is no base maximum:
// the cap is +1 per abyss jewel affecting you from each such item worn.
// State: s.spiritCharges = {count, secondAcc}; s.shadeFormUntil /
// s.shadeFormReadyAt for Shade Form. All lazily created, save-validated
// in validateAbyssState (called from validateJewels).
// ---------------------------------------------------------------------------
export function spiritChargeState(s) {
  s.spiritCharges ??= {count: 0, secondAcc: 0};
  return s.spiritCharges;
}
export function gainSpiritCharge(s, cap, amount = 1) {
  const state = spiritChargeState(s);
  const before = state.count;
  state.count = Math.max(0, Math.min(Math.max(0, cap), state.count + amount));
  return state.count - before;
}
export function loseSpiritCharges(s, amount = Infinity) {
  const state = spiritChargeState(s);
  const lost = Math.min(state.count, amount);
  state.count -= lost;
  return lost;
}
export function clampSpiritCharges(s, cap) {
  const state = spiritChargeState(s);
  if (state.count > cap) state.count = Math.max(0, cap);
  return state.count;
}

export function validateAbyssState(s) {
  if (s.spiritCharges !== undefined) {
    const state = s.spiritCharges;
    if (!state || typeof state !== 'object' || Array.isArray(state)
      || !Number.isInteger(state.count) || state.count < 0 || state.count > 64
      || !Number.isFinite(state.secondAcc) || state.secondAcc < 0 || state.secondAcc >= 1)
      throw Error('灵魂充能数据无效。');
  }
  for (const key of ['shadeFormUntil', 'shadeFormReadyAt']) {
    if (s[key] !== undefined
      && (!Number.isFinite(s[key]) || s[key] < 0 || s[key] > (s.elapsed ?? 0) + 120))
      throw Error('影形态计时无效。');
  }
}

// Validate every abyssal socket reference in equipment/bag/stash against
// the jewel bag. Called from validateJewels with the bag map it built.
export function validateAbyssSockets(s, bag) {
  const used = new Set(Object.values(s.jewels ?? {}));
  const items = [...Object.values(s.equipment ?? {}),
    ...(s.inventory ?? []), ...(s.stash ?? [])].filter(Boolean);
  for (const item of items) {
    const count = abyssSocketCount(item);
    if (!count) {
      if (item.abyssJewels !== undefined || item.subsumedModifiers !== undefined)
        throw Error('深渊插槽数据无效。');
      continue;
    }
    if (!Array.isArray(item.abyssJewels) || item.abyssJewels.length !== count)
      throw Error('深渊插槽数据无效。');
    for (const id of item.abyssJewels) {
      if (id === null) continue;
      const jewel = bag.get(id);
      if (!jewel || jewel.kind !== 'abyss' || used.has(id))
        throw Error('深渊珠宝重复、不存在或不是深渊珠宝。');
      used.add(id);
    }
    if (item.subsumedModifiers !== undefined) {
      if (!hasUniqueLine(item, SUBSUME)
        || !Array.isArray(item.subsumedModifiers)
        || item.subsumedModifiers.length !== count
        || item.subsumedModifiers.some((mod, index) => mod
          && (item.abyssJewels[index] !== null || typeof mod.id !== 'string'
            || !['prefixes', 'suffixes'].includes(mod.side)
            || !Array.isArray(mod.values))))
        throw Error('被吞噬的深渊词缀无效。');
    }
  }
}
