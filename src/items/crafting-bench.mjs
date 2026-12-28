// PoE1 crafting bench (3.19 rules): deterministic crafted modifiers for a
// currency cost, multimod (up to 3 crafted), meta crafts (prefix/suffix
// lock, cannot roll attack/caster). Recipe pool is the PoB ModMaster table
// already registered as bench mods in pob-mods; this module adds recipe
// unlocks, costs, limits and lock rules.
//
// All recipes are open (user decision 2026-12-28: 工艺配方直接全开，
// 地点/元工艺/揭露配方全部可用，不做解锁门槛). benchRecipeSource keeps
// the original source classification for reference only; the unveil flow
// still records grants into s.benchUnlocks, but nothing gates on it.
// The one exception is version filtering: 3.20+ recipe forms listed in
// version-exclusions are removed from the pool (already-crafted affixes
// on saved items are untouched).
//
// Costs: meta crafts, starting recipes and the well-known special crafts
// carry their exact 3.19 prices (3.19 moved the locks and multimod from
// 2 Exalted to 2 Divine; cannot-roll attack/caster stayed 1 Exalted).
// PoB's ModMaster table has no cost column, so the remaining recipes use
// the original rank bands from the wiki bench tables (low ranks pay
// transmute/alteration/augmentation, mid ranks alchemy, high ranks
// chaos, Jun ranks 1/3/8 chaos) keyed by recipe level requirement.
//
// A recipe whose modifier lines are not all mapped to a settled stat
// (mod.mapped false, meta crafts excepted) is 未结算: it is listed for
// honesty but can never be crafted, so nobody pays for a dead modifier.
import {pobSpecialModsForItem, makePobMod, pobMod, pobModText} from './pob-mods.mjs';
import {affixes, usedAffixGroups} from './source-mods.mjs';
import {random} from '../core/systems.mjs';
import {post319BenchRecipeVersion} from '../data/version-exclusions.mjs';

export const META_GROUPS = {
  ItemGenerationCannotChangePrefixes: {kind:'lock-prefixes', name:'前缀无法变更', cost:{divine:2}},
  ItemGenerationCannotChangeSuffixes: {kind:'lock-suffixes', name:'后缀无法变更', cost:{divine:2}},
  ItemGenerationCanHaveMultipleCraftedMods: {kind:'multimod', name:'可拥有最多 3 条工艺词缀', cost:{divine:2}},
  ItemGenerationCannotRollAttackAffixes: {kind:'no-attack', name:'无法骰出攻击词缀', cost:{exalt:1}},
  ItemGenerationCannotRollCasterAffixes: {kind:'no-caster', name:'无法骰出法术词缀', cost:{exalt:1}},
};
export const REMOVE_CRAFTED_COST = {scour:1};

// Rank-1 life / resistances / attributes / mana start unlocked in PoE.
const STARTING_RECIPES = new Set([
  'bench:1', 'bench:2', 'bench:3', 'bench:4', 'bench:5', 'bench:6', 'bench:7',
  'bench:47', 'bench:51', 'bench:55',
]);

export function benchRecipeSource(mod) {
  if (!mod) return null;
  if (STARTING_RECIPES.has(mod.id)) return {kind:'default', label:'初始解锁'};
  if (META_GROUPS[mod.group]) return {kind:'prophecy', label:'原版：苍白议会预言链（本游戏无预言玩法）'};
  if (mod.tags?.includes('unveiled_mod')) return {kind:'unveil', label:'揭露同组隐匿词缀解锁'};
  return {kind:'location', label:'原版：剧情区域/地图配方物件（本游戏无对应区域）'};
}

export const isBenchRecipeExcluded = mod =>
  Boolean(mod && post319BenchRecipeVersion(mod.id));
// All-open: every non-excluded recipe is usable, whatever its source.
export const isBenchRecipeUnlocked = (s, mod) =>
  Boolean(mod) && !isBenchRecipeExcluded(mod);

// Grant one recipe. Returns true when it was newly unlocked. This is the
// only write path for s.benchUnlocks; unveil and any future approved
// source go through here so save validation stays simple.
export function unlockBenchRecipe(s, modId) {
  const mod = pobMod(modId);
  if (!mod || mod.source !== 'bench' || isBenchRecipeExcluded(mod)) return false;
  if (!Array.isArray(s.benchUnlocks)) s.benchUnlocks = [];
  if (STARTING_RECIPES.has(modId) || s.benchUnlocks.includes(modId)) return false;
  s.benchUnlocks.push(modId);
  return true;
}

// Jun bench recipes whose veiled counterpart carries a different group
// (hybrid veiled mods unlock the plain bench craft in the original).
const UNVEIL_GROUP_ALIASES = {
  MinimumEnduranceChargesAndOnKillChance: 'MinimumEnduranceCharges',
  MinimumFrenzyChargesAndOnKillChance: 'MinimumFrenzyCharges',
  MinimumPowerChargesAndOnKillChance: 'MinimumPowerCharges',
  MaximumMinionCountAndMinionLife: 'MaximumMinionCount',
  LuckyCriticalsDuringFocusCDR: 'LuckyCriticalsDuringFocus',
  ShockNearbyEnemiesOnFocusCDR: 'ShockNearbyEnemiesOnFocus',
  ImmuneToStatusAilmentsWhileFocusedCDR: 'ImmuneToStatusAilmentsWhileFocused',
  TriggerSocketedSpellWhenYouFocusCDR: 'TriggerSocketedSpellWhenYouFocus',
  MinionsRecoverMaximumLifeWhenYouFocusCDR: 'MinionsRecoverMaximumLifeWhenYouFocus',
  LocalIncreaseSocketedSupportGemLevelAndQuality: 'LocalIncreaseSocketedSupportGemLevel',
  AvoidFreezeAndChill: 'AvoidFreeze',
};

// Interface for the unveil flow: after a veiled affix is unveiled, call
// this with the unveiled affix. Every Jun bench rank of that group
// unlocks (one unveil unlocks the recipe in 3.19). Returns the newly
// unlocked bench recipe ids so the caller can report them.
export function unlockBenchRecipesForUnveil(s, affix) {
  if (!affix?.group) return [];
  const group = UNVEIL_GROUP_ALIASES[affix.group] || affix.group;
  const unlocked = [];
  // Bench ids are sequential in the ModMaster table; scan the registry
  // rather than keeping a second index that could drift.
  for (let n = 1; ; n++) {
    const mod = pobMod(`bench:${n}`);
    if (!mod) break;
    if (mod.group === group && mod.tags?.includes('unveiled_mod') &&
        unlockBenchRecipe(s, mod.id)) unlocked.push(mod.id);
  }
  return unlocked;
}

// Exact 3.19 prices for starting and special crafts, by bench id.
const EXACT_COSTS = {
  'bench:1': {alteration:1},
  'bench:2': {transmute:1}, 'bench:3': {transmute:1}, 'bench:4': {transmute:1},
  'bench:5': {augment:1}, 'bench:6': {augment:1}, 'bench:7': {augment:1},
  'bench:47': {augment:3}, 'bench:51': {augment:3}, 'bench:55': {augment:3},
  'bench:35': {augment:3}, 'bench:36': {chaos:2}, 'bench:37': {chaos:4},
  'bench:38': {transmute:6}, 'bench:39': {alchemy:2},
  'bench:40': {alchemy:4}, 'bench:41': {chaos:4},
  'bench:8': {alchemy:1}, 'bench:10': {alchemy:1}, 'bench:12': {alchemy:1},
  'bench:9': {chaos:3}, 'bench:11': {chaos:3}, 'bench:13': {chaos:3},
  'bench:23': {alteration:6}, 'bench:24': {chaos:1},
  'bench:304': {chaos:3},
  'bench:471': {exalt:4}, 'bench:472': {exalt:4}, 'bench:473': {exalt:4},
  'bench:612': {chaos:8}, 'bench:613': {exalt:4},
  'bench:622': {gemcutter:8}, 'bench:623': {exalt:4},
  'bench:628': {exalt:4},
  // 补回的 3.19 配方（bench-319-restored.mjs）：药剂充能腰带
  // Rank1 3 玻璃弹珠 / Rank2 3 混沌石；专注异常持续
  // 4 改造 / 4 点金 / 4 混沌；守卫死亡掉落 1 混沌石。
  // Gravicius/Korell 旧招牌费用未查到确切价，走 Jun 分档。
  'bench:733': {bauble:3}, 'bench:734': {chaos:3},
  'bench:739': {alteration:4}, 'bench:740': {alchemy:4},
  'bench:741': {chaos:4}, 'bench:743': {chaos:1},
};

export function benchCost(mod) {
  const meta = META_GROUPS[mod.group];
  if (meta) return {...meta.cost};
  if (EXACT_COSTS[mod.id]) return {...EXACT_COSTS[mod.id]};
  // Gain-as-extra-chaos crafts pay Vaal Orbs in the original.
  if (/AddedAsChaos$/.test(mod.group)) return {vaal: mod.level >= 81 ? 8 : 6};
  if (mod.tags?.includes('unveiled_mod')) {
    if (mod.level <= 60) return {chaos:1};
    if (mod.level <= 72) return {chaos:3};
    if (mod.level <= 75) return {chaos:4};
    return {chaos:8};
  }
  if (mod.level <= 20) return {alteration:4};
  if (mod.level <= 25) return {transmute:8};
  if (mod.level <= 30) return {alchemy:2};
  if (mod.level <= 40) return {alchemy:3};
  if (mod.level <= 50) return {chaos:2};
  if (mod.level <= 60) return {chaos:3};
  if (mod.level <= 68) return {chaos:4};
  if (mod.level <= 72) return {chaos:4};
  if (mod.level <= 75) return {chaos:6};
  return {chaos:8};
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
// Meta crafts settle through lock/multimod rules, not stat mapping.
export const isBenchRecipeMapped = mod => Boolean(mod && (mod.mapped || META_GROUPS[mod.group]));

const sideCap = item => item.rarity === 'magic' ? 1 : 3;

export function benchError(s, item, mod) {
  if (!item || !['magic','rare'].includes(item.rarity) || item.corrupted || item.mirrored)
    return '工艺台需要未腐化的魔法或稀有装备。';
  if (!mod) return '该配方不适用于这件装备。';
  if (isBenchRecipeExcluded(mod)) return '该配方为 3.20+ 形态，已剔除。';
  if (!isBenchRecipeMapped(mod)) return '未结算，不可打造。';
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

// Every recipe applicable to the base/ilvl, with cost, unlock source and
// block reason, so the bench UI can show the full list like the original.
export function benchRecipes(s, item) {
  if (!item || !['magic','rare'].includes(item.rarity)) return [];
  const used = usedAffixGroups(affixes(item));
  return pobSpecialModsForItem(item, 'bench', undefined, used)
    .filter(mod => !isBenchRecipeExcluded(mod))
    .map(mod => ({
      mod, cost: benchCost(mod), meta: META_GROUPS[mod.group] || null,
      source: benchRecipeSource(mod),
      unlocked: isBenchRecipeUnlocked(s, mod),
      unmapped: !isBenchRecipeMapped(mod),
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
