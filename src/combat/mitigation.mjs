import {clamp} from '../core/util.mjs';
const TYPES = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const finite = value => Number.isFinite(value) ? value : 0;

/** Normalize the engine's five damage channels without mutating the caller. */
export function normalizeDamageParts(parts = {}) {
  return Object.fromEntries(TYPES.map(type => [type, Math.max(0, finite(parts[type]))]));
}

function channelValue(value, type) {
  return finite(typeof value === 'number' ? value : value?.[type]);
}

/**
 * Apply attacker/defender interactions to five-component damage.
 *
 * defenses: { resistance: {fire,cold,lightning,chaos,physical},
 *   physicalReduction, armor, monsterArmour, physicalReductionCap,
 *   overwhelm, resistCap }
 * penetration and exposure are resistance-point reductions (0.1 = 10%).
 * Penetration applies only to direct hits; exposure applies to both hits and DoTs.
 * Resistance is capped at resistCap BEFORE penetration is subtracted
 * (original order: exposure/curses eat overcap first, penetration then
 * treats the capped resistance as lower). Overwhelm subtracts from the
 * total physical damage reduction (armour + additional, after its cap)
 * on direct hits only.
 * Missing defenses are zero, preserving the engine's current raw damage behavior.
 */
export function mitigateDamage({
  damageParts = {}, defenses = {}, penetration = {}, exposure = {},
  mode = 'direct',
} = {}) {
  const direct = mode !== 'dot' && mode !== 'damageOverTime';
  const raw = normalizeDamageParts(damageParts);
  const resistance = defenses.resistance || {};
  const resistCap = defenses.resistCap ?? 1;
  const armorReduction = clamp(finite(defenses.physicalReduction), 0, 1);
  const armor = Math.max(0, finite(defenses.armor));
  const armorLevel = Math.max(0, finite(defenses.armorLevel));
  const parts = {};
  const reductions = {};

  for (const type of TYPES) {
    const amount = raw[type];
    let reduction;
    if (type === 'physical') {
      // Armour (player defenses.armor, monster defenses.monsterArmour)
      // uses the original formula armour/(armour+5*actual physical hit)
      // and stacks with additional physical damage reduction up to the
      // cap (monster 75%, player 90% or a mechanism cap such as
      // Imbalanced Guard 50%). Armour does not mitigate DoTs.
      const monsterArmour = Math.max(0, finite(defenses.monsterArmour));
      const armour = monsterArmour > 0 ? monsterArmour : armor;
      const armourFraction = direct && armour > 0 && amount > 0
        ? armour / (armour + 5 * amount) : 0;
      const cap = defenses.physicalReductionCap
        ?? (monsterArmour > 0 ? .75 : .9);
      reduction = clamp(armorReduction + armourFraction, 0, cap);
      // Overwhelm subtracts percentage points from the total physical
      // damage reduction on hits, floored at zero.
      if (direct && defenses.overwhelm)
        reduction = Math.max(0, reduction - Math.max(0, finite(defenses.overwhelm)));
    } else {
      const base = channelValue(resistance, type);
      const exposed = base - channelValue(exposure, type);
      const channelCap = typeof resistCap === 'number'
        ? finite(resistCap)
        : finite(resistCap?.[type] ?? 1);
      reduction = Math.min(exposed, channelCap)
        - (direct ? channelValue(penetration, type) : 0);
    }
    reductions[type] = reduction;
    parts[type] = amount * (1 - reduction);
  }

  const totalRaw = TYPES.reduce((sum, type) => sum + raw[type], 0);
  const total = TYPES.reduce((sum, type) => sum + parts[type], 0);
  return {
    parts,
    total,
    rawTotal: totalRaw,
    reduction: totalRaw > 0 ? 1 - total / totalRaw : 0,
    reductions,
    mode: direct ? 'direct' : 'dot',
  };
}

/** Convenience wrapper when the caller has one resistance value per channel. */
export function calculateMitigation(damageParts, options = {}) {
  return mitigateDamage({ ...options, damageParts });
}
