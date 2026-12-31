// 装备生成形状（2026-12-31 回原版，见 plan/装备生成形状回原版计划.md
// 与 docs/边界.md「装备生成形状」节）。
//
// 已核实（PoE Wiki）：
// - 稀有自然生成 4/5/6 条比例 8:3:1（Rarity 页）。
// - 魔法最多 1 前 1 后、自然魔法可 1 或 2 条（Rarity 页）。
// - 物等：普通怪=区域等级、魔法怪 +1、稀有/传奇怪 +2
//   （Item level 页）。
// 未核实：魔法 1/2 条精确分布 Wiki/PoEDB 未公布，第二条几率
// 复用本作既有蜕变/改造逻辑的 60%，不新编系数，登记等拍板。
export const RARE_AFFIX_WEIGHTS = [8, 3, 1];
export const MAGIC_SECOND_AFFIX_CHANCE = .6;

export function rollRareAffixCount(rng) {
  let roll = rng() * 12;
  return [4, 5, 6].find((count, i) => (roll -= RARE_AFFIX_WEIGHTS[i]) < 0) || 6;
}

export function rollMagicAffixCount(rng) {
  return 1 + (rng() < MAGIC_SECOND_AFFIX_CHANCE ? 1 : 0);
}

// 怪物掉落物等：区域等级 + 怪物稀有度加成。extra 为自创终局
// （裂隙层数）保留加成，不属原版口径。
export function monsterItemLevel(areaLevel, kind, isBoss = false, extra = 0) {
  const bonus = isBoss || kind === 'rare' || kind === 'unique' ? 2
    : kind === 'magic' ? 1 : 0;
  return Math.max(1, Math.min(100, areaLevel + bonus + extra));
}
