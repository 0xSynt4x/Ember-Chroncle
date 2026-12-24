// CalcOffence.lua calculates the linked multiplier once before any flat,
// resource-specific or generic modifiers. Reductions round toward the base.
const floor = value => Math.floor(value + 1e-9);
const stage = (base, factor) => Math.max(0, factor < 1 ? Math.ceil(base * factor - 1e-9) : floor(base * factor));
const multiplierFor = bonuses => floor((bonuses.cost?.multiplier ?? 1) * 10000) / 10000;

function modifiedCost(amount, increased, resourceMore, cost, efficiency, whole = true) {
  const increasedCost = stage(amount, 1 + (cost.increased ?? 0) + increased);
  const resourceCost = stage(increasedCost, resourceMore);
  const result = stage(resourceCost, cost.more ?? 1);
  if (!result) return 0;
  if (efficiency <= -1) return Infinity;
  const adjusted = result / (1 + efficiency);
  return whole ? Math.round(adjusted) : adjusted;
}

/** base is a mana amount or the active row's sourceFields. Percentages on
 * sourceFields are whole percentages. Context efficiencies are fractions. */
export function pobSupportCostInfo(base, bonuses, context = {}) {
  const fields = typeof base === 'number' ? {cost: {Mana: base}} : base;
  const cost = bonuses.cost ?? {};
  const multiplier = multiplierFor(bonuses);
  const manaBase = fields.cost?.Mana ?? 0;
  const lifeBase = fields.cost?.Life ?? 0;
  const unreserved = context.unreservedMana ?? Math.max(0, (context.maxMana ?? 0) - (context.reservedMana ?? 0));
  const mana = manaBase + (cost.unreservedManaPct ?? 0) * unreserved
    + (cost.reservedManaPct ?? 0) * (context.reservedMana ?? 0);
  const convertsReservation = Boolean(bonuses.aura?.durationMs || bonuses.totem?.enabled || bonuses.trap?.enabled);
  const reservedPercent = (context.maxMana ?? 0) * (cost.manaReservationPercent ?? fields.manaReservationPercent ?? 0) / 100;
  const convert = convertsReservation && !cost.payLife;
  const converted = convert ? (fields.manaReservationFlat ?? 0) + floor(reservedPercent) : 0;
  const correction = convert ? Math.round(reservedPercent * multiplier) - floor(reservedPercent * multiplier) : 0;
  const linkedMana = floor((mana + converted) * multiplier) + (cost.flatAfterMultiplier ?? 0) + correction;
  const linkedLife = floor(lifeBase * multiplier) + (cost.payLife ? linkedMana : 0);
  const manaStage = (value, whole) => modifiedCost(value, 0, cost.manaMore ?? 1, cost, context.manaCostEfficiency ?? 0, whole);
  const lifeStage = (value, whole) => modifiedCost(value, cost.lifeIncreased ?? 0, 1, cost, context.lifeCostEfficiency ?? 0, whole);
  const resources = fields.cost ?? {};
  const manaPercent = cost.free || cost.payLife ? 0 : manaStage(floor((resources.ManaPercent ?? 0) * multiplier), false);
  const baseLifePercent = (resources.LifePercent ?? 0) + (cost.payLife ? resources.ManaPercent ?? 0 : 0);
  const lifePercent = cost.free ? 0 : lifeStage(floor(baseLifePercent * multiplier), false);
  const manaCost = cost.free || cost.payLife ? 0 : manaStage(linkedMana) + floor(manaPercent * (context.maxMana ?? 0) / 100);
  const lifeCost = cost.free ? 0 : lifeStage(linkedLife) + floor(lifePercent * (context.maxLife ?? 0) / 100);
  const energyShieldCost = cost.free ? 0 : modifiedCost(floor((resources.ES ?? 0) * multiplier), 0, 1, cost, context.energyShieldCostEfficiency ?? 0);
  const soulCost = cost.free ? 0 : resources.Soul ?? 0;
  // Costs.lua divides per-minute resources by 60. Keep rates separate from
  // the upfront debit so the scheduler can integrate with its actual delta.
  const rate = (base, factor, increased, efficiency) => {
    if (cost.free || !base) return 0;
    const perSecond = Math.round(base / 60 * 100) / 100;
    return modifiedCost(floor(perSecond * multiplier), increased, factor, cost, efficiency, false);
  };
  const manaRate = amount => rate(amount, cost.manaMore ?? 1, 0, context.manaCostEfficiency ?? 0);
  const lifeRate = amount => rate(amount, 1, cost.lifeIncreased ?? 0, context.lifeCostEfficiency ?? 0);
  const manaPerSecond = cost.payLife ? 0 : manaRate(resources.ManaPerMinute)
    + manaRate(resources.ManaPercentPerMinute) * (context.maxMana ?? 0) / 100;
  const lifePerSecond = lifeRate((resources.LifePerMinute ?? 0) + (cost.payLife ? resources.ManaPerMinute ?? 0 : 0))
    + lifeRate((resources.LifePercentPerMinute ?? 0) + (cost.payLife ? resources.ManaPercentPerMinute ?? 0 : 0)) * (context.maxLife ?? 0) / 100;
  const currentLife = context.life ?? 0;
  const lifeSacrifice = cost.sacrificeAllButOne ? Math.max(0, currentLife - lifeCost - 1)
    : floor(Math.max(0, currentLife - lifeCost) * (cost.sacrificeLifePct ?? 0));
  const energyShieldSacrifice = cost.sacrificeAllButOne ? Math.max(0, (context.energyShield ?? 0) - energyShieldCost - 1) : 0;
  return {
    base: manaBase, multiplier, cost: manaCost, manaCost, lifeCost, lifeSacrifice, energyShieldSacrifice,
    energyShieldCost, soulCost, manaPercent, lifePercent, manaPerSecond, lifePerSecond,
    addedChaos: floor(lifeSacrifice * (bonuses.sacrificeAsChaos ?? 0)),
    canPay: (context.mana === undefined || context.mana >= manaCost)
      && (context.life === undefined || !lifeCost && !lifeSacrifice || context.life > lifeCost + lifeSacrifice)
      && (context.energyShield === undefined || context.energyShield >= energyShieldCost + energyShieldSacrifice)
      && (context.souls === undefined || context.souls >= soulCost),
  };
}

/** CalcPerform.lua rounds flat reservation and hundredths of a percent
 * independently before multiplying by active mine count. */
export function pobSupportReservation(fields, bonuses, context = {}) {
  const cost = bonuses.cost ?? {};
  const multiplier = multiplierFor(bonuses);
  const mineCount = cost.mineReservation ? (context.mineCount ?? 1) : 1;
  const disabled = cost.noReservation || bonuses.aura?.durationMs || bonuses.totem?.enabled || bonuses.trap?.enabled;
  let manaFlat = cost.mineReservation ? fields.cost?.Mana ?? 0 : fields.manaReservationFlat ?? 0;
  let lifeFlat = cost.mineReservation ? fields.cost?.Life ?? 0 : fields.lifeReservationFlat ?? 0;
  let manaPercent = cost.manaReservationPercent ?? fields.manaReservationPercent ?? 0;
  let lifePercent = fields.lifeReservationPercent ?? 0;
  if (cost.reserveLife) {
    lifeFlat += manaFlat;
    lifePercent += manaPercent;
    manaPercent = 0;
    manaFlat = 0;
  }
  function reserve(amount, efficiency, scale = 1) {
    if (disabled || !amount || !mineCount) return 0;
    if (efficiency <= -1) return Infinity;
    return Math.round(floor(amount * scale * multiplier) / (1 + efficiency)) * mineCount / scale;
  }
  return {
    manaFlat: reserve(manaFlat, context.manaReservationEfficiency ?? 0),
    lifeFlat: reserve(lifeFlat, context.lifeReservationEfficiency ?? 0),
    manaPercent: reserve(manaPercent, context.manaReservationEfficiency ?? 0, 100),
    lifePercent: reserve(lifePercent, context.lifeReservationEfficiency ?? 0, 100),
  };
}
