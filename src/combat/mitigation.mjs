const TYPES = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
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
 *   physicalReduction, armor, armorLevel, resistCap, chaosTakenAs? }
 * penetration and exposure are resistance-point reductions (0.1 = 10%).
 * Penetration applies only to direct hits; exposure applies to both hits and DoTs.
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
      // Existing engine reduction is already a fraction. Armor can also be
      // supplied directly for callers that have not precomputed that fraction.
      // Monster armour (defenses.monsterArmour) uses the original formula
      // armour/(armour+5*hit) and stacks with additional physical damage
      // reduction up to the monster 75% cap. Player armour keeps its precomputed
      // fraction path.
      const monsterArmour = Math.max(0, finite(defenses.monsterArmour));
      if (direct && monsterArmour > 0 && amount > 0) {
        reduction = clamp(armorReduction + monsterArmour / (monsterArmour + 5 * amount), 0, .75);
      } else {
        const armorFraction = direct && armor > 0 && amount > 0
          ? armor / (armor + 180 + armorLevel * 12 + amount * 10)
          : 0;
        reduction = clamp(Math.max(armorReduction, armorFraction), 0, .65);
      }
    } else {
      const base = channelValue(resistance, type);
      const exposed = base - channelValue(exposure, type);
      const penetrated = exposed - (direct ? channelValue(penetration, type) : 0);
      const channelCap = typeof resistCap === 'number'
        ? finite(resistCap)
        : finite(resistCap?.[type] ?? 1);
      reduction = clamp(penetrated, -.5, channelCap);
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
