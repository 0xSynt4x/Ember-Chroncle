// Shared PoB gem source-row access (循环优化第 1 批抽公用):
// active-effects and vaal-buffs each carried an identical pct tuple
// builder and sourceValue reader over GEM_LEVEL_DATA.
import {GEM_LEVEL_DATA, DAMAGE_BASE, DAMAGE_INCREMENT} from '../data/gem-level-data.mjs';

// PoB type-3 stat effectiveness. Callers keep their own actor-level
// selection, defaults and rounding; steps is actorLevel - 1.
export const pobDamageEffectiveness = (steps, base, increment) =>
  (DAMAGE_BASE + DAMAGE_INCREMENT * steps) * base * (1 + increment) ** steps;

// effect: [sourceStat, source, targetStatsField, scale]
// source 'row' reads levelRows[level-1].statValues, 'const' constantStats.
export const pctEffect = (stat, field, source = 'row') =>
  [stat, source, field, 0.01];

// Effective levels include equipment bonuses. Training caps do not cap
// effect levels; use every imported row, then stop at the last source row.
export function gemLevelRow(id, level = 1) {
  const rows = GEM_LEVEL_DATA[id]?.levelRows;
  if (!rows?.length || !Number.isFinite(level)) return null;
  return rows[Math.max(0, Math.min(rows.length - 1, Math.trunc(level) - 1))];
}

export function gemSourceValue(id, stat, source, level) {
  const data = GEM_LEVEL_DATA[id];
  if (!data) return null;
  const value = source === 'const'
    ? data.constantStats?.[stat]
    : gemLevelRow(id, level)?.statValues?.[stat];
  return Number.isFinite(value) ? value : null;
}
