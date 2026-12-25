const TYPES = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const ELEMENTS = ['fire', 'cold', 'lightning'];
const FLOW_ORDER = ['physical', 'lightning', 'cold', 'fire', 'chaos'];
const FLOW_RANK = Object.fromEntries(FLOW_ORDER.map((type, index) => [type, index]));
const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
const nonnegative = value => Math.max(0, Number(value) || 0);
const signed = value => Number.isFinite(Number(value)) ? Number(value) : 0;

function validEdge({ from, to }) {
  return TYPES.includes(from) && TYPES.includes(to) && from !== to && FLOW_RANK[to] > FLOW_RANK[from];
}

/**
 * Resolve unmodified damage packets. Conversion edges are directed along
 * physical -> lightning -> cold -> fire -> chaos; backward edges are ignored.
 * Amount is a fraction of the eligible source packet at the time the edge runs.
 */
export function resolveConversions({ parts = {}, conversions = [], gained = [], extraElementChaos = 0 } = {}) {
  let packets = TYPES.filter(type => nonnegative(parts[type]) > 0)
    .map(type => ({ path: [type], amount: nonnegative(parts[type]) }));
  const steps = [];
  // Capture each packet on entry. A remainder after a partial conversion is
  // still in the same stage, so only the newly converted portion enters again.
  const entries = extraElementChaos > 0 ? [...packets] : null;

  for (const edge of conversions) {
    if (!validEdge(edge || {})) continue;
    const fraction = clamp01(edge.amount);
    if (!fraction) continue;
    const next = [];
    let moved = 0;
    for (const packet of packets) {
      if (packet.path.at(-1) !== edge.from) {
        next.push(packet);
        continue;
      }
      const amount = packet.amount * fraction;
      if (amount > 0) {
        const converted = { path: [...packet.path, edge.to], amount };
        next.push(converted);
        entries?.push(converted);
        moved += amount;
      }
      if (packet.amount - amount > 0) next.push({ path: packet.path, amount: packet.amount - amount });
    }
    packets = next;
    steps.push({ kind: 'convert', from: edge.from, to: edge.to, amount: moved, source: edge.source || null });
  }

  // Each gain copies its original source; copies are terminal here and cannot
  // accidentally be converted by a later edge.
  for (const gain of gained) {
    if (!validEdge(gain || {})) continue;
    const fraction = Math.max(0, Number(gain.amount) || 0);
    if (!fraction) continue;
    const sourceAmount = nonnegative(parts[gain.from]);
    const amount = sourceAmount * fraction;
    if (amount > 0) {
      const copy = { path: [gain.from, gain.to], amount, gain:true };
      packets.push(copy);
      entries?.push(copy);
    }
    steps.push({ kind: 'gain', from: gain.from, to: gain.to, amount, source: gain.source || null });
  }

  if (entries) {
    for (const packet of entries) {
      const from = packet.path.at(-1);
      if (!ELEMENTS.includes(from)) continue;
      const amount = packet.amount * extraElementChaos;
      packets.push({ path: [...packet.path, 'chaos'], amount, gain:true });
      steps.push({ kind: 'gain', from, to: 'chaos', amount, source: 'talent:extraElementChaos' });
    }
  }

  const totals = Object.fromEntries(TYPES.map(type => [type, 0]));
  const sources = Object.fromEntries(TYPES.map(type => [type, {}]));
  for (const packet of packets) {
    const type = packet.path.at(-1), origin = packet.path[0];
    totals[type] += packet.amount;
    sources[type][origin] = (sources[type][origin] || 0) + packet.amount;
  }
  return { parts: totals, sources, steps, packets };
}

/**
 * Build edges while preserving legacy parallel skill shares: skill fractions
 * are shares of original physical, then support conversion acts on the rest.
 */
export function conversionPlan({ skill = {}, wholeSpellTo = null, supports = [] } = {}) {
  const edges = [];
  let remaining = 1;
  const skillTotal = Math.min(1, Object.values(skill).reduce((sum, value) => sum + nonnegative(value), 0));
  if (skillTotal > 0) {
    for (const [to, raw] of Object.entries(skill)) {
      const share = skillTotal * nonnegative(raw) / Object.values(skill).reduce((sum, value) => sum + nonnegative(value), 0);
      const amount = remaining > 0 ? share / remaining : 0;
      edges.push({ from: 'physical', to, amount, source: 'skill' });
      remaining -= share;
    }
  }
  if (wholeSpellTo && remaining > 0) {
    edges.push({ from: 'physical', to: wholeSpellTo, amount: 1, source: 'whole-spell' });
    remaining = 0;
  }
  for (const edge of supports) {
    const item = { ...edge, source: edge.source || 'support' };
    if (item.from === 'physical' && remaining < 1) item.amount = remaining > 0 ? clamp01(item.amount) : 0;
    edges.push(item);
    if (item.from === 'physical') remaining *= 1 - clamp01(item.amount);
  }
  return edges;
}

const amountOf = range => range ? (nonnegative(range.min) + nonnegative(range.max)) / 2 : 0;
export const igniteBaseDuration = result => result.voraciousFlame ? 1 : 4;
export const allowsDamage = (result, type) => (!result.voraciousFlame || type === 'fire') && (!result.roilingTempest || type === 'lightning')
  && (!result.avatarOfFire || type === 'fire') && (!result.bitterFrost || type === 'cold');

export function hitConversionModifiers(support, result) {
  const supports = [];
  if (support.physicalToLightning) supports.push({ from: 'physical', to: 'lightning', amount: clamp01(support.physicalToLightning) });
  for (const [key, from, to] of [
    ['physToLightning', 'physical', 'lightning'], ['physToCold', 'physical', 'cold'],
    ['physToFire', 'physical', 'fire'], ['physToChaos', 'physical', 'chaos'],
    ['lightningToCold', 'lightning', 'cold'],
  ]) if (nonnegative(result[key]) > 0) supports.push({ from, to, amount: result[key], source: `talent:${key}` });
  if (support.coldToFire) supports.push({ from: 'cold', to: 'fire', amount: support.coldToFire });
  if (nonnegative(result.coldToFire) > 0) supports.push({ from: 'cold', to: 'fire', amount: result.coldToFire, source: 'talent:coldToFire' });
  // Avatar of Fire converts half of physical, cold and lightning to fire.
  if (result.avatarOfFire) {
    supports.push({ from: 'physical', to: 'fire', amount: .5, source: 'keystone:avatarOfFire' });
    supports.push({ from: 'lightning', to: 'fire', amount: .5, source: 'keystone:avatarOfFire' });
    supports.push({ from: 'cold', to: 'fire', amount: .5, source: 'keystone:avatarOfFire' });
  }
  // Element-to-chaos is deliberately last, after support/talent cold-to-fire.
  for (const from of ELEMENTS) {
    const fireShare = from === 'fire' ? nonnegative(result.fireToChaos) : 0;
    const amount = nonnegative(result.elementToChaos) + fireShare;
    if (amount > 0) supports.push({ from, to: 'chaos', amount, source: fireShare ? 'talent:fireToChaos' : 'talent:elementToChaos' });
  }

  const gained = [];
  if (support.physicalToFire) gained.push({ from: 'physical', to: 'fire', amount: support.physicalToFire, source: 'support:physicalToFire' });
  for (const to of ['fire', 'cold', 'lightning', 'chaos']) {
    const key = `extraPhys${to[0].toUpperCase()}${to.slice(1)}`;
    if (nonnegative(result[key]) > 0) gained.push({ from: 'physical', to, amount: result[key], source: `talent:${key}` });
  }
  // Snowstorm: gain lightning damage as extra cold (conditional on the
  // enemy being chilled; the condition is resolved before stats reach here).
  if (nonnegative(result.extraLightningCold) > 0)
    gained.push({ from: 'lightning', to: 'cold', amount: result.extraLightningCold, source: 'talent:extraLightningCold' });
  return {conversions:supports, gained};
}

/**
 * Calculate a hit's typed damage, including legacy supports and optional
 * conversion/gain talent fields. `globalIncrease` is the engine's already
 * aggregated 1 + increased-damage multiplier.
 */
export function convertHit({ physicalBase = 0, fireBase = 0, coldBase = 0, lightningBase = 0, chaosBase = 0, spellPhysicalBase = 0, skill = {}, support = {}, result = {}, globalIncrease = 1, lightningSpread = 0, physicalSpread = 0 } = {}) {
  const physical = nonnegative(physicalBase), fire = nonnegative(fireBase);
  const effects = skill.effects || {};
  const primary = (skill.tags || []).find(tag => ['火焰', '冰霜', '闪电', '混沌'].includes(tag));
  const wholeSpellTo = (skill.tags || []).includes('法术') && primary && !Object.keys(effects.convert || {}).length
    ? ({ 火焰: 'fire', 冰霜: 'cold', 闪电: 'lightning', 混沌: 'chaos' })[primary]
    : null;
  const skillShares = effects.convert || {};
  const skillEdges = Object.fromEntries(Object.entries(skillShares).map(([type, value]) => [type, value]));
  const {conversions:supports, gained} = hitConversionModifiers(support, result);
  const conversions = conversionPlan({ skill: skillEdges, wholeSpellTo, supports });
  // The engine stores the spell's native base in the weapon channel. An elemental
  // spell isn't converted physical damage, so it must not inherit melee physical bonuses.
  const base = { physical: physical + amountOf(support.addedPhysical), fire: fire + amountOf(support.addedFire), cold: coldBase + amountOf(support.addedCold), lightning: lightningBase + amountOf(support.addedLightning), chaos: amountOf(support.addedChaos) };
  if(wholeSpellTo){base[wholeSpellTo]+=physical;base.physical=0;}
  base.physical += spellPhysicalBase;
  base.chaos += chaosBase;
  if (effects.addedLightning) base.lightning += physical * .5;
  const resolved = resolveConversions({ parts: base, conversions, gained, extraElementChaos:result.extraElementChaos });
  if (result.roilingTempest) {
    // Preserve the original endpoints through conversion. A spread is half
    // the distance from minimum to maximum before the keystone is applied.
    const extra = support.addedLightning;
    const spreads = {
      physical:physicalSpread,
      lightning:lightningSpread + ((extra?.max || 0) - (extra?.min || 0)) / 2 +
        (wholeSpellTo === 'lightning' ? physicalSpread : 0),
    };
    for (const packet of resolved.packets) {
      if (packet.path.at(-1) !== 'lightning') continue;
      const origin = packet.path[0];
      const fraction = base[origin] ? Math.min(1, (spreads[origin] || 0) / base[origin]) : 0;
      packet.minimum = packet.amount * (1 - fraction) * .5;
      packet.maximum = packet.amount * (1 + fraction) * 1.25;
      packet.amount = (packet.minimum + packet.maximum) / 2;
    }
  }

  return scaleHitPackets(resolved, skill, support, result, globalIncrease);
}

// Both direct hits and already-converted PoB segments use the same path-based
// modifiers. A converted packet retains increases from every type it visited.
export function scaleHitPackets(resolved, skill, support, result, globalIncrease) {
  // Preserve the final typed hit bases for ailment calculations. These retain
  // conversion/gain paths, but do not include any hit increases or More values.
  const basePackets = resolved.packets.filter(packet => allowsDamage(result, packet.path.at(-1)))
    .map(packet => ({ ...packet, path: [...packet.path] }));

  const isSpell = (skill.tags || []).includes('法术'), isMelee = (skill.tags || []).includes('近战');
  const more = support.more || {}, moreTyped = support.moreTyped || {};
  const roundMultiplier = (type, path) => {
    const seen = new Set(path);
    let multiplier = 1;
    if ((skill.tags || []).includes('投射物')) multiplier *= support.projectileMore || 1;
    if (isSpell) multiplier *= more.spell || 1;
    if (isMelee) multiplier *= more.melee || 1;
    if (seen.has('fire') || seen.has('cold') || seen.has('lightning')) multiplier *= more.elemental || 1;
    for (const partType of seen) multiplier *= more[partType] ?? 1;
    multiplier *= moreTyped[type] ?? 1;
    return multiplier;
  };
  const increaseFor = (type, path) => {
    const seen = new Set(path), inc = support.increased || {};
    let amount = Number(globalIncrease) || 0;
    for (const partType of seen) amount += signed(inc[partType]) + signed(result[`${partType}Pct`]);
    if (seen.has('physical') && skill.tags?.includes('攻击')) amount += signed(result.physicalAttackPct);
    if (ELEMENTS.some(element => seen.has(element))) {
      amount += signed(result.elementalDamagePct) + signed(inc.elemental);
      if (skill.tags?.includes('攻击')) amount += signed(result.elementalAttackPct);
    }
    return amount;
  };

  const finalParts = Object.fromEntries(TYPES.map(type => [type, 0]));
  const finalPackets = [];
  for (const packet of basePackets) {
    const type = packet.path.at(-1);
    if ((support.brutality && (type !== 'physical')) || (support.voidManip && ELEMENTS.includes(type))) continue;
    const scale = increaseFor(type, packet.path) * roundMultiplier(type, packet.path);
    const adjusted = Math.max(0, packet.amount * scale);
    if (!(adjusted > 0)) continue;
    finalParts[type] += adjusted;
    const range = packet.minimum === undefined ? {} : {minimum:packet.minimum * scale, maximum:packet.maximum * scale};
    finalPackets.push({ ...packet, ...range, path: [...packet.path], amount: adjusted });
  }
  const steps = [...resolved.steps, ...finalPackets.map(packet => ({ kind: 'damage', type: packet.path.at(-1), path: packet.path, amount: packet.amount }))];
  return { parts: finalParts, steps, packets: finalPackets, basePackets };
}

const multiplierOf = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 1;

export function dotMultiplier(result, type, kind) {
  // Perfect Agony: the ailment DoT multiplier equals the critical strike
  // multiplier (PoB CalcOffence DotMultiplier OVERRIDE), replacing every
  // other DoT multiplier source for ailments.
  if (kind && result.perfectAgony) return 1 + Math.max(1.5, Math.min(4, Number(result.critMulti) || 1.5));
  const typed = signed(result[`${type}DotMultiplier`]);
  const ailment = kind ? signed(result[`${kind}DotMultiplier`]) : 0;
  return Math.max(0, 1 + signed(result.dotMultiplier) + typed + ailment);
}

/**
 * Calculate per-second Poison, Bleed, and Ignite rates from raw final-type hit
 * packets. `genericIncrease` must contain only unqualified increased damage;
 * hit-only modifiers belong to the hit calculation and are intentionally not
 * read here. Skill power, gem scaling, support.damage, map less, and crit are
 * applied by the caller after these base rates are calculated.
 */
export function calculateAilmentRates({ packets = [], skill = {}, support = {}, result = {}, genericIncrease = 0 } = {}) {
  const tags = skill.tags || [];
  const isAttack = tags.includes('攻击');
  const isMeleeAttack = isAttack && tags.includes('近战');
  let physical = 0, fire = 0, chaos = 0;
  for (const packet of packets) {
    const type = Array.isArray(packet?.path) ? packet.path.at(-1) : packet?.type;
    const amount = nonnegative(packet?.amount);
    if (type === 'physical') physical += amount;
    else if (type === 'fire') fire += amount;
    else if (type === 'chaos') chaos += amount;
  }

  const increased = support.increased || {};
  const commonIncrease = signed(genericIncrease) + signed(increased.all) + signed(result.dotPct) + signed(increased.dot);
  const commonMore = multiplierOf(support.dotMore) * multiplierOf(support.ailmentMore);
  const more = support.more || {};
  const rate = (base, increase, typedMore, kindMore = 1) =>
    base * Math.max(0, 1 + commonIncrease + increase) * commonMore * typedMore * multiplierOf(kindMore) *
      (isMeleeAttack ? multiplierOf(support.meleeAilmentMore) : 1);

  const poisonPhysicalMore = isMeleeAttack ? multiplierOf(support.poisonPhysicalMore) : 1;
  const poison = support.brutality ? 0 : rate(
    .3 * (physical + chaos),
    signed(increased.chaos) + signed(result.chaosPct) + signed(result.poisonPct) + signed(increased.poison),
    multiplierOf(more.chaos) * poisonPhysicalMore * dotMultiplier(result, 'chaos', 'poison'),
    support.poisonMore,
  );

  // An explicit ailmentPhysicalMore contains only unqualified physical More
  // (e.g. Brutality). Otherwise, remove Melee Physical's duplicate contribution
  // from the aggregate hit physical More before applying its MeleeHit bonus.
  const bleedPhysicalMore = multiplierOf(support.bleedPhysicalMore);
  const physicalMoreWithoutMeleeAilment = support.ailmentPhysicalMore != null
    ? multiplierOf(support.ailmentPhysicalMore)
    : more.physical == null ? 1 : bleedPhysicalMore > 0 ? multiplierOf(more.physical) / bleedPhysicalMore : 0;
  const bleedPhysicalTypeMore = physicalMoreWithoutMeleeAilment * (isMeleeAttack ? bleedPhysicalMore : 1);
  const bleed = isAttack ? rate(
    .7 * physical,
    signed(increased.physical) + signed(result.physicalPct) + signed(result.bleedPct) + signed(increased.bleed),
    bleedPhysicalTypeMore * dotMultiplier(result, 'physical', 'bleed'),
    support.bleedMore,
  ) : 0;

  const ignite = support.brutality || support.voidManip || support.elementalFocus ? 0 : rate(
    .9 * fire,
    signed(increased.fire) + signed(increased.elemental) + signed(result.firePct) + signed(result.elementalDamagePct) + signed(result.ignitePct),
    multiplierOf(more.fire) * multiplierOf(more.elemental) * dotMultiplier(result, 'fire', 'ignite'),
    support.igniteMore,
  );

  return {
    poison:allowsDamage(result,'chaos') ? poison : 0,
    bleed:allowsDamage(result,'physical') ? bleed : 0,
    ignite:allowsDamage(result,'fire') ? ignite * (result.voraciousFlame ? .75 : 1) : 0,
  };
}
