// PoE1 crafting bench: deterministic crafted modifiers for a currency cost,
// multimod (up to 3 crafted), meta crafts (prefix/suffix lock, cannot roll
// attack/caster). Recipe pool is the PoB ModMaster table already registered
// as bench mods in pob-mods; this module adds costs, limits and lock rules.
import {pobSpecialModsForItem, makePobMod, pobMod, pobModText} from './pob-mods.mjs';
import {affixes, usedAffixGroups} from './source-mods.mjs';
import {random} from '../core/systems.mjs';

export const META_GROUPS = {
  ItemGenerationCannotChangePrefixes: {kind:'lock-prefixes', name:'前缀无法变更', cost:{divine:2}},
  ItemGenerationCannotChangeSuffixes: {kind:'lock-suffixes', name:'后缀无法变更', cost:{divine:2}},
  ItemGenerationCanHaveMultipleCraftedMods: {kind:'multimod', name:'可拥有最多 3 条工艺词缀', cost:{divine:2}},
  ItemGenerationCannotRollAttackAffixes: {kind:'no-attack', name:'无法骰出攻击词缀', cost:{divine:1}},
  ItemGenerationCannotRollCasterAffixes: {kind:'no-caster', name:'无法骰出法术词缀', cost:{divine:1}},
};
export const REMOVE_CRAFTED_COST = {scour:1};

// Bench prices in PoE scale with recipe rank; ModMaster carries no cost
// column, so rank is taken from the recipe level requirement.
export function benchCost(mod) {
  const meta = META_GROUPS[mod.group];
  if (meta) return {...meta.cost};
  if (mod.level <= 24) return {alteration:2};
  if (mod.level <= 50) return {chaos:1};
  if (mod.level <= 68) return {chaos:2};
  if (mod.level <= 75) return {regal:2};
  return {exalt:1};
}

export const craftedAffixes = item => affixes(item).filter(a => a.crafted);
export const hasMultimod = item =>
  craftedAffixes(item).some(a => META_GROUPS[a.group]?.kind === 'multimod');
export const craftedLimit = item => hasMultimod(item) ? 3 : 1;
// Side protected by a lock meta craft, or null. The lock affix itself sits
// on the opposite side and is consumed by rerolls like any crafted mod.
export function lockedSide(item) {
  for (const a of craftedAffixes(item)) {
    const kind = META_GROUPS[a.group]?.kind;
    if (kind === 'lock-prefixes') return 'prefixes';
    if (kind === 'lock-suffixes') return 'suffixes';
  }
  return null;
}
export const isMetaAffix = a => Boolean(META_GROUPS[a.group]);

const sideCap = item => item.rarity === 'magic' ? 1 : 3;

export function benchError(s, item, mod) {
  if (!item || !['magic','rare'].includes(item.rarity) || item.corrupted || item.mirrored)
    return '工艺台需要未腐化的魔法或稀有装备。';
  if (!mod) return '该配方不适用于这件装备。';
  if (item[mod.side].length >= sideCap(item))
    return mod.side === 'prefixes' ? '前缀已满。' : '后缀已满。';
  const crafted = craftedAffixes(item);
  const limit = META_GROUPS[mod.group]?.kind === 'multimod' ? 3 : craftedLimit(item);
  if (crafted.length >= limit)
    return limit === 3 ? '工艺词缀已达 3 条上限。' : '已有工艺词缀，先移除或使用多重工艺。';
  const cost = benchCost(mod);
  for (const [id, n] of Object.entries(cost))
    if ((s.currency[id] || 0) < n) return '通货不足。';
  return null;
}

// Every recipe applicable to the base/ilvl, with cost and block reason, so
// the bench UI can show the full list like the original.
export function benchRecipes(s, item) {
  if (!item || !['magic','rare'].includes(item.rarity)) return [];
  const used = usedAffixGroups(affixes(item));
  return pobSpecialModsForItem(item, 'bench', undefined, used)
    .map(mod => ({
      mod, cost: benchCost(mod), meta: META_GROUPS[mod.group] || null,
      text: META_GROUPS[mod.group]?.name ||
        mod.effects.map(e => e.stats ? e.label : e.text).join(' · ') +
        (mod.ranges.length ? ` ${mod.ranges.map(r => r.min === r.max ? r.min : `${r.min}–${r.max}`).join(' / ')}` : ''),
      blocked: benchError(s, item, mod),
    }))
    .sort((a, b) => (a.meta ? 1 : 0) - (b.meta ? 1 : 0) ||
      a.mod.side.localeCompare(b.mod.side) || b.mod.level - a.mod.level);
}

function pay(s, cost) {
  for (const [id, n] of Object.entries(cost)) s.currency[id] -= n;
}

export function applyBenchCraft(s, item, modId) {
  const used = usedAffixGroups(affixes(item));
  const mod = pobSpecialModsForItem(item, 'bench', undefined, used).find(m => m.id === modId);
  const error = benchError(s, item, mod);
  if (error) return {ok:false, message:error};
  const affix = makePobMod(item, mod.id, () => random(s));
  if (!affix) return {ok:false, message:'该配方不适用于这件装备。'};
  pay(s, benchCost(mod));
  item[mod.side].push(affix);
  item.drop = false;
  const name = META_GROUPS[mod.group]?.name || pobModText(affix);
  return {ok:true, message:`工艺完成：${name}。`};
}

export function removeCraftedMods(s, item) {
  if (!item || item.corrupted || item.mirrored) return {ok:false, message:'工艺台需要未腐化的装备。'};
  const crafted = craftedAffixes(item).filter(a => !a.fractured);
  if (!crafted.length) return {ok:false, message:'没有可移除的工艺词缀。'};
  for (const [id, n] of Object.entries(REMOVE_CRAFTED_COST))
    if ((s.currency[id] || 0) < n) return {ok:false, message:'通货不足。'};
  pay(s, REMOVE_CRAFTED_COST);
  item.prefixes = item.prefixes.filter(a => !crafted.includes(a));
  item.suffixes = item.suffixes.filter(a => !crafted.includes(a));
  return {ok:true, message:`已移除 ${crafted.length} 条工艺词缀。`};
}

export {pobMod};
