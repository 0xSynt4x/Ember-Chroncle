// Veiled modifiers and unveiling (PoE 3.19 rules).
//
// An unrevealed veiled modifier is unknown and contributes nothing until it
// is unveiled (see isUnrevealedVeiled in affix-groups.mjs). Unveiling presents
// up to three random veiled modifiers for the item's base, item level and
// the veiled modifier's side, drawn by their original spawn weights
// (Path of Building ModVeiled.lua, via pobSpecialModsForItem) without
// replacement and excluding modifier groups already on the item, so a
// crafted modifier placed first blocks its group from the offer. The
// player picks one; it becomes a normal (non-crafted) modifier and
// unlocks the corresponding crafting bench recipe for all tiers
// (3.16: one unveiling unlocks every tier of that recipe).
//
// The draw is seeded by affix.unveilSeed, rolled when the veiled modifier
// is created (currency-crafting.mjs), so inspecting the offer is pure:
// it never advances the combat RNG, is stable across renders and reloads,
// and still reacts to blocking because the pool is rebuilt from the
// item's current affixes on every offer.
import {pobMod,pobModGroups,pobSpecialModsForItem,transferPobRoll,validatePobMod} from './pob-mods.mjs';
import {affixes,usedAffixGroups} from './source-mods.mjs';
import {unlockBenchRecipesForUnveil,isBenchRecipeUnlocked as benchRecipeUnlocked} from './crafting-bench.mjs';

// --- Crafting bench unlock interface -------------------------------------
// Unlock state lives on the game state as `s.benchUnlocks`: an array of
// bench recipe ids ('bench:<n>'), owned by crafting-bench.mjs. Unveiling
// grants every Jun rank of the unveiled group through
// unlockBenchRecipesForUnveil; recordBenchUnlock is the unveil-side entry
// point and returns the bench group when newly unlocked.
const BENCH_GROUP_ALIASES = {
  // Veiled groups whose bench counterpart carries a different group name.
  MinimumEnduranceChargesAndOnKillChance: 'MinimumEnduranceCharges',
  MinimumPowerChargesAndOnKillChance: 'MinimumPowerCharges',
  MinimumFrenzyChargesAndOnKillChance: 'MinimumFrenzyCharges',
  ShockNearbyEnemiesOnFocusCDR: 'ShockNearbyEnemiesOnFocus',
  MaximumMinionCountAndMinionLife: 'MaximumMinionCount',
  TriggerSocketedSpellWhenYouFocusCDR: 'TriggerSocketedSpellWhenYouFocus',
  ImmuneToStatusAilmentsWhileFocusedCDR: 'ImmuneToStatusAilmentsWhileFocused',
  MinionsRecoverMaximumLifeWhenYouFocusCDR: 'MinionsRecoverMaximumLifeWhenYouFocus',
  LuckyCriticalsDuringFocusCDR: 'LuckyCriticalsDuringFocus',
  // 3.19 whole-batch veiled weights put these stronger veiled forms
  // back in the unveil pool; each unlocks its bench counterpart group.
  // (ManaAndManaCostPercent needs no alias: bench rows reverted to
  // that group name in the 3.19 alignment.)
  TriggerSocketedSpellOnSkillUseFourSeconds: 'TriggerSocketedSpellOnSkillUse',
  ChanceToSuppressSpellsOld: 'ChanceToSuppressSpells',
  AvoidFreezeAndChill: 'AvoidFreeze',
  LocalIncreaseSocketedSupportGemLevelAndQuality:
    'LocalIncreaseSocketedSupportGemLevel',
};
export const benchGroupForVeiledGroup = group =>
  BENCH_GROUP_ALIASES[group] || group;
export function benchGroupForVeiledMod(affixOrId) {
  const group = typeof affixOrId === 'string'
    ? pobMod(affixOrId)?.group : affixOrId?.group;
  return group ? benchGroupForVeiledGroup(group) : null;
}
let veiledBenchGroups;
export function isVeiledBenchGroup(group) {
  veiledBenchGroups ??= new Set(pobModGroups('veiled').map(benchGroupForVeiledGroup));
  return veiledBenchGroups.has(group);
}
export const isBenchRecipeUnlocked = benchRecipeUnlocked;
// Record the bench recipes unlocked by unveiling `chosen`. Returns the
// bench group when newly unlocked, or null when already unlocked.
export function recordBenchUnlock(s, chosen) {
  const group = benchGroupForVeiledMod(chosen);
  if (!group) return null;
  return unlockBenchRecipesForUnveil(s, chosen).length ? group : null;
}

// --- Unveil offer ---------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Veiled modifiers created before unveilSeed existed (or handcrafted in
// tests) fall back to a seed derived from the affix itself, never the
// equipment id.
function offerSeed(current) {
  if (Number.isInteger(current.unveilSeed)) return current.unveilSeed >>> 0;
  return [...current.id].reduce((h, c) => (31 * h + c.charCodeAt(0)) >>> 0,
    Math.round((current.values?.[0] || 0) * 1000) >>> 0);
}
function drawChoices(item, current, pool) {
  const rng = mulberry32(offerSeed(current));
  const remaining = [...pool];
  const drawn = [];
  while (drawn.length < 3 && remaining.length) {
    let roll = rng() * remaining.reduce((sum, d) => sum + d.weight, 0);
    const def = remaining.find(d => (roll -= d.weight) < 0) || remaining.at(-1);
    drawn.push(def);
    // Without replacement, and one option per modifier group.
    for (let i = remaining.length - 1; i >= 0; i--)
      if (remaining[i].group === def.group) remaining.splice(i, 1);
  }
  return drawn.map(d => transferPobRoll(item, d.id, current)).filter(Boolean);
}
export function unveilOffer(s,item){
  const current=item&&affixes(item).find(a=>a.artisan==='veiled');
  const reason=!current?'先使用隐匿混沌石或隐匿崇高石获得隐匿词缀。':current.unveiled?'这条词缀已揭露。':
    current.fractured||item.mirrored||item.corrupted||item.rarity!=='rare'?'仅限未腐化的非镜像稀有装备，且隐匿词缀不能分裂。':'';
  if(reason)return {reason,current,choices:[]};
  const side=item.prefixes.includes(current)?'prefixes':'suffixes';
  const used=usedAffixGroups(affixes(item).filter(a=>a!==current));
  const pool=pobSpecialModsForItem(item,'veiled',side,used);
  try { validatePobMod(item,side,current); }
  catch { return {reason:'隐匿词缀与当前基底或物等不符。',current,choices:[]}; }
  if(!pool.length)return {reason:'当前部位、物等和现有词缀没有可揭露的隐匿词缀。',current,choices:[]};
  const choices=drawChoices(item,current,pool);
  return {reason,current,choices,side};
}
export function unveil(s,item,mod){
  const {reason,current,choices,side}=unveilOffer(s,item);
  const chosen=choices.find(a=>a.id===mod);
  if(!chosen)return {ok:false,message:reason||'请选择本件装备的揭露候选。'};
  item[side][item[side].indexOf(current)]={...chosen,unveiled:true};
  item.drop=false;
  const unlockedGroup=recordBenchUnlock(s,chosen);
  return {ok:true,unlockedGroup,
    message:`已揭露「${chosen.name}」T${chosen.tier}。${unlockedGroup?'对应工艺配方已全开。':''}`};
}
