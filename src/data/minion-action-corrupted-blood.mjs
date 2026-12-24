import {minionActionSourceStatsAtLevel} from './minion-action-dots.mjs';

export const MINION_CORRUPTED_BLOOD_DAMAGE_STACK_LIMIT = 10;

/** Convert PoB's per-minute, per-stack value from an action's average hit. */
export function minionActionCorruptedBloodPayload(unit, action, r, averageHitDamage) {
  if (!unit || !action || !r || !Number.isFinite(averageHitDamage) || averageHitDamage <= 0) return null;

  const sourceStats = minionActionSourceStatsAtLevel(action, unit.actorLevel);
  const damagePct = sourceStats['corrupted_blood_on_hit_%_average_damage_to_deal_per_minute_per_stack'];
  const durationMs = sourceStats.corrupted_blood_on_hit_duration;
  const stacks = sourceStats.corrupted_blood_on_hit_num_stacks;
  if (!Number.isFinite(damagePct) || damagePct <= 0 || !Number.isFinite(durationMs) || durationMs <= 0 ||
      !Number.isFinite(stacks) || stacks <= 0) return null;

  const duration = durationMs / 1000 * (r.minionActionSupport?.duration ?? 1);
  const rate = averageHitDamage * damagePct / 100 / 60;
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(rate) || rate <= 0) return null;

  return {
    kind:'corrupted-blood', damageType:'physical', rate, duration,
    stacks:Math.max(1, Math.floor(stacks)), sourceActionId:action.id,
  };
}

/** Keep the ten highest-damage stacks; a new application refreshes every active stack. */
export function applyMinionCorruptedBlood(target, payload, sourceUnitId) {
  if (!target || !payload || payload.kind !== 'corrupted-blood' || payload.damageType !== 'physical' ||
      !Number.isSafeInteger(sourceUnitId) || sourceUnitId < 1) return 0;

  target.ailments ??= [];
  const current = target.ailments.filter(effect => effect.kind === 'corrupted-blood');
  const refreshed = current.map(effect => ({...effect, remaining:payload.duration}));
  const added = Array.from({length:payload.stacks}, () => ({
    kind:'corrupted-blood', damageType:'physical', rate:payload.rate, remaining:payload.duration,
    sourceActionId:payload.sourceActionId, sourceUnitId,
  }));
  const retained = [...added, ...refreshed]
    .sort((left, right) => right.rate - left.rate)
    .slice(0, MINION_CORRUPTED_BLOOD_DAMAGE_STACK_LIMIT);

  target.ailments = target.ailments.filter(effect => effect.kind !== 'corrupted-blood').concat(retained);
  return Math.min(payload.stacks, retained.length);
}
