import {MINION_ACTION_DATA} from '../data/minion-action-data.mjs';
import {applyMinionWither, markPower} from '../skills/marks.mjs';
import {AILMENT_RULES} from './ailment-rules.mjs';
import {strike} from './defense.mjs';

export const inspiringStat = 'active_skill_additive_minion_damage_modifiers_apply_to_all_damage_at_%_value';

// SkillStatMap.lua and CalcOffence.lua convert Damage INC, including reductions.
// calculateStats already adds minionPct to each minion-tagged main hit below this hook.
export function applyInspiringDamage(stats, sourceStats, linkedIncrease = 0) {
  const coefficient = (sourceStats[inspiringStat] ?? 0) / 100;
  const increase = stats.minionPct ?? 0;
  stats.minionDamageAppliedToPlayer = coefficient * (increase + linkedIncrease);
  stats.damagePct += stats.minionDamageAppliedToPlayer - increase;
}

// TriggeredSupportHiveborn in Skills/sup_int.lua and Covered in Frost in
// ConfigOptions.lua / CalcPerform.lua. The secondary skill has no duration
// for this debuff. Use the encounter's four-second on-hit window, refreshed
// by another successful hit. The summon's ten-second lifetime is independent.
export const hivebornFrost = Object.freeze({chance:.2, coldTaken:.2, critMultiplier:.5, duration:4});

export function applyHivebornFrost(state, unit, random) {
  if (unit.conditions?.grantedEffect !== 'TriggeredSupportHiveborn' || unit.actor !== 'Hiveborn' ||
      !state.enemy || state.enemy.hp <= 0 || random() >= hivebornFrost.chance) return false;
  state.enemy.minionFrostUntil = state.elapsed + hivebornFrost.duration;
  return true;
}

export function minionEnemyCritChance(state, baseChance) {
  return state.enemy?.minionFrostUntil > state.elapsed ? baseChance * hivebornFrost.critMultiplier : baseChance;
}

// The engine reuses the same stats object across ticks and replaces it when
// a condition changes. Keep the unmodified map chance on that snapshot only.
export function syncMinionEnemyCrit(state, stats) {
  const enemy = state.enemy;
  if (enemy?.minionFrostUntil > state.elapsed) {
    stats.minionBaseEnemyCritChance ??= stats.enemyCritChance ?? 0;
    stats.enemyCritChance = minionEnemyCritChance(state, stats.minionBaseEnemyCritChance);
  } else {
    if (stats.minionBaseEnemyCritChance !== undefined) {
      stats.enemyCritChance = stats.minionBaseEnemyCritChance;
      delete stats.minionBaseEnemyCritChance;
    }
    if (enemy?.minionFrostUntil !== undefined) delete enemy.minionFrostUntil;
  }
}

const sandstormId = 'SandstormChaosElementalSummonedEmpowered';
const sandstorm = MINION_ACTION_DATA[sandstormId].constantStats;
const wither = AILMENT_RULES.wither;
const isSandstorm = effect => effect.kind === 'native-dot' && effect.sourceActionId === sandstormId &&
  effect.damageType === 'chaos' && effect.remaining > 0;

// CalcPerform.lua floors the increased Withered effect to whole percentage points.
export function sandstormWitherPct(increasedEffect) {
  return Math.floor(sandstorm['chaos_damage_taken_+%'] * (1 + increasedEffect / 100));
}

// The single encounter enters the aura once per cast. Its existing native DoT
// owns the window, so overlapping areas, expiry and saving use the same clock.
export function applySandstormWither(enemy, unit, action, effect, random) {
  if (!isSandstorm(effect) || !action.sourceStats?.sandstorm_applies_withered_to_enemies_within) return;
  effect.witherPct = sandstormWitherPct(unit.minionWitheredEffectPct ?? 0);
  effect.baseRate = effect.rate;
  applyMinionWither(enemy, 1, random);
}

// markPower already includes the project's ordinary Wither stacks. Correct just
// the difference while the strongest active aura supplies its PoB per-stack value.
function auraWitherScale(enemy, offset = 0) {
  const ordinary = markPower(enemy, 'wither');
  if (!ordinary) return 1;
  let pct = 0;
  for (const effect of enemy.ailments ?? []) {
    if (isSandstorm(effect) && effect.remaining > offset) pct = Math.max(pct, effect.witherPct);
  }
  if (!pct) return 1;
  const stacks = ordinary / wither.strength;
  return (1 + stacks * pct / 100) / (1 + ordinary);
}

export function sustainSandstormWither(enemy, dt) {
  const areas = enemy.ailments?.filter(isSandstorm);
  if (!areas?.length) return;
  // ageMarks runs after the ally step. Offset its decay once for the covered
  // fraction of this tick, regardless of how many areas overlap.
  const covered = Math.min(dt, Math.max(...areas.map(area => area.remaining)));
  const pause = covered * -sandstorm['wither_expire_speed_+%'] / 100;
  for (const mark of [enemy.minionWither, ...(enemy.marks ?? [])]) {
    if (mark?.kind === 'wither') mark.remaining = Math.min(wither.duration, mark.remaining + pause);
  }
  const scale = auraWitherScale(enemy);
  for (const area of areas) area.rate = area.baseRate * scale;
}

// The shared strike routine applies generic and elemental damage taken and
// markPower. Adjust only the corresponding typed amount before mitigation.
export function strikeWithMinionEffects(state, enemy, amount, parts, kind, stats, breakdown,
  ignoreArmour = false, offset = 0, dotType, attack = false) {
  const coldTaken = enemy.minionFrostUntil > state.elapsed + offset ? hivebornFrost.coldTaken : 0;
  const chaosScale = kind === 'native-dot' ? 1 : auraWitherScale(enemy, offset);
  if (coldTaken || chaosScale !== 1) {
    let coldScale = 1;
    if (coldTaken) {
      const totems = state.allies.units.filter(unit => unit.kind === 'totem' && unit.hp > 0).length;
      const otherTaken = (enemy.shockTime > 0 ? enemy.shock : 0) + (stats.enemyElementalDamageTakenPct ?? 0) +
        (stats.mineDamageTakenPct ?? 0) + totems * (stats.enemyDamageTakenPctPerTotem ?? 0);
      coldScale += coldTaken / (1 + otherTaken);
    }
    if (kind) {
      if (dotType === 'cold') amount *= coldScale;
      if (dotType === 'chaos' || kind === 'poison') amount *= chaosScale;
    } else if (parts?.cold || parts?.chaos) {
      const total = Object.values(parts).reduce((sum, value) => sum + value, 0);
      const cold = parts.cold ?? 0;
      const chaos = parts.chaos ?? 0;
      if (total > 0) amount *= 1 + (cold * (coldScale - 1) + chaos * (chaosScale - 1)) / total;
      parts = {...parts, cold:cold * coldScale, chaos:chaos * chaosScale};
    }
  }
  return strike(state, enemy, amount, parts, kind, stats, breakdown, ignoreArmour, offset, dotType, attack);
}

export function validateMinionEnemyEffects(state) {
  const enemy = state.enemy;
  if (!enemy) return;
  const until = enemy.minionFrostUntil;
  if (until !== undefined && (!Number.isFinite(until) || until < 0 || until > state.elapsed + hivebornFrost.duration)) {
    throw Error('寒霜覆盖计时无效。');
  }
  if (!Array.isArray(enemy.ailments)) return;
  for (const effect of enemy.ailments) {
    if (!effect || !isSandstorm(effect)) continue;
    if (!Number.isSafeInteger(effect.sourceUnitId) || effect.sourceUnitId < 1 ||
        !Number.isFinite(effect.baseRate) || effect.baseRate <= 0 || effect.baseRate > 1e9 ||
        !Number.isSafeInteger(effect.witherPct) || effect.witherPct < sandstormWitherPct(0) ||
        effect.witherPct > sandstormWitherPct(100)) throw Error('强化沙尘暴枯萎记录无效。');
  }
}
