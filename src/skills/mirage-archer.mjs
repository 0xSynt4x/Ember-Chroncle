// Mirage Archer support (original mechanics). Values from GEM_LEVEL_DATA
// rows for pob-support-mirage-archer (PoB Skills/sup_dex.lua):
// - summon a Mirage Archer on bow attack hit (summon_mirage_archer_on_hit)
// - base duration 4000ms (support_mirage_archer_base_duration)
// - Mirage Archer attack speed -60% final
//   (support_mirage_archer_attack_speed_+%_final)
// - damage -40% final at level 1 to -31% at level 20
//   (support_mirage_archer_damage_+%_final level rows)
// - mana multiplier 130% (level row manaMultiplier 30)
// - quality: 0.5% increased attack damage per point (qualityStats)
// Base limit is 1 Mirage Archer; Deadeye Occupying Force grants +2 and
// detaches them, small nodes grant increased duration. In this idle
// model attachment has no spatial meaning, so detached/attached behave
// the same; the limit and duration pieces are wired.
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

export const MIRAGE_ARCHER_ID = 'pob-support-mirage-archer';
const DATA = GEM_LEVEL_DATA[MIRAGE_ARCHER_ID];
export const MIRAGE_BASE_DURATION =
  (DATA?.constantStats?.['support_mirage_archer_base_duration'] ?? 4000) / 1000;
export const MIRAGE_ATTACK_SPEED_FINAL =
  DATA?.constantStats?.['support_mirage_archer_attack_speed_+%_final'] ?? -60;

export function mirageDamageMultiplier(level) {
  const rows = DATA?.levelRows ?? [];
  const row = rows[Math.max(1, Math.min(level || 1, rows.length || 1)) - 1];
  const pct = row?.statValues?.['support_mirage_archer_damage_+%_final'] ?? -40;
  return 1 + pct / 100;
}
export function mirageDuration(stats = {}) {
  return MIRAGE_BASE_DURATION *
    (1 + (stats.mirageDurationPct || 0) + (stats.skillDurationPct || 0))
    * (stats.skillDurationFactor ?? 1);
}
export function mirageLimit(stats = {}) {
  return 1 + Math.max(0, Math.trunc(stats.mirageLimit || 0));
}
// Attack interval scale from -60% final attack speed.
export const MIRAGE_INTERVAL_SCALE = 1 / (1 + MIRAGE_ATTACK_SPEED_FINAL / 100);
