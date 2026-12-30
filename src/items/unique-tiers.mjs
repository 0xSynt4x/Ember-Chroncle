// 传奇档位抽取（plan 第 6 节）：先按社区份额抽档、档内等概率抽件；
// 限定池（部位/武器类型）内份额重新归一化，某档无合格件时份额顺延。
import {UNIQUE_TIERS, UNIQUE_TIER_OVERRIDES} from '../data/unique-tier-data.mjs';
import {LOOT_TUNING} from '../core/loot-tuning.mjs';

export function uniqueEnglishName(def) {
  if (!def) return '';
  if (def.english) return def.english;
  const id = String(def.id || '');
  return id.includes('/') ? id.split('/').pop() : id;
}

export function uniqueTier(def) {
  const name = uniqueEnglishName(def);
  if (name in UNIQUE_TIER_OVERRIDES) return UNIQUE_TIER_OVERRIDES[name];
  if (name in UNIQUE_TIERS) return UNIQUE_TIERS[name];
  return LOOT_TUNING.defaultTier;
}

// pool: 合格传奇定义数组；roll: ()=>[0,1)。返回选中的定义或 null。
const tierPoolCache = new WeakMap();
export function pickUniqueByTier(pool, roll) {
  if (!pool?.length) return null;
  // Frozen pools (the drop pools) cache their tier grouping; mutable
  // caller-built pools are regrouped every time. Tier order, share
  // summation order and roll count are unchanged either way.
  let grouped = Object.isFrozen(pool) ? tierPoolCache.get(pool) : null;
  if (!grouped) {
    const byTier = new Map();
    for (const def of pool) {
      const tier = uniqueTier(def);
      if (!byTier.has(tier)) byTier.set(tier, []);
      byTier.get(tier).push(def);
    }
    const tiers = [...byTier.keys()].sort((a, b) => b - a); // T5 -> T0
    grouped = {byTier, tiers,
      totalShare: tiers.reduce((sum, t) => sum + (LOOT_TUNING.tierShares[t] || 0), 0)};
    if (Object.isFrozen(pool)) tierPoolCache.set(pool, grouped);
  }
  const {byTier, tiers, totalShare} = grouped;
  let r = roll() * totalShare;
  for (const tier of tiers) {
    r -= LOOT_TUNING.tierShares[tier] || 0;
    if (r < 0) {
      const list = byTier.get(tier);
      return list[Math.min(list.length - 1, Math.floor(roll() * list.length))];
    }
  }
  const list = byTier.get(tiers[tiers.length - 1]);
  return list[Math.min(list.length - 1, Math.floor(roll() * list.length))];
}
