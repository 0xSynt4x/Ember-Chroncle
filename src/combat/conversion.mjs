import {capitalize as cap} from '../core/util.mjs';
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
export function resolveConversions({ parts = {}, conversions = [], gained = [], extraElementChaos = 0, extraNonChaosChaos = 0 } = {}) {
  let packets = TYPES.filter(type => nonnegative(parts[type]) > 0)
    .map(type => ({ path: [type], amount: nonnegative(parts[type]) }));
  const steps = [];
  // Capture each packet on entry. A remainder after a partial conversion is
  // still in the same stage, so only the newly converted portion enters again.
  const entries = extraElementChaos > 0 ? [...packets] : null;

  // Conversion resolves by stage (physical -> lightning -> cold -> fire
  // -> chaos, PoB CalcOffence dmgTypeList), not by the order sources
  // happened to list their edges: a physical->cold edge from a unique
  // must still feed a cold->fire support listed earlier. Stable sort
  // keeps same-stage source order (skill shares first) intact.
  const ordered = [...conversions].sort((a, b) =>
    (FLOW_RANK[a?.from] ?? 99) - (FLOW_RANK[b?.from] ?? 99));
  for (const edge of ordered) {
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
        const converted = { path: [...packet.path, edge.to], amount,
          ...(edge.source?.startsWith('randomConversion:') ? {source: edge.source} : {}) };
        next.push(converted);
        entries?.push(converted);
        moved += amount;
      }
      if (packet.amount - amount > 0) next.push({ path: packet.path, amount: packet.amount - amount });
    }
    packets = next;
    steps.push({ kind: 'convert', from: edge.from, to: edge.to, amount: moved, source: edge.source || null });
  }

  // Each gain copies the amount that entered its source stage: packets
  // whose conversion path passes through the source type, excluding other
  // gained copies (gains never feed gains). Copies are terminal here and
  // cannot accidentally be converted by a later edge.
  for (const gain of gained) {
    if (!validEdge(gain || {})) continue;
    const fraction = Math.max(0, Number(gain.amount) || 0);
    if (!fraction) continue;
    const sourceAmount = packets
      .filter(packet => !packet.gain && packet.path.includes(gain.from))
      .reduce((sum, packet) => sum + packet.amount, 0);
    const amount = sourceAmount * fraction;
    if (amount > 0) {
      const copy = { path: [gain.from, gain.to], amount, gain:true };
      if (gain.source === 'voidforge' || gain.source?.startsWith('randomGain:'))
        copy.source = gain.source;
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

  // "Gain X% of Non-Chaos Damage as extra Chaos Damage"
  // (Disintegrator): snapshot the settled packets so converted and
  // gained portions count exactly once, then copy every non-chaos
  // packet (physical included) into chaos.
  if (extraNonChaosChaos > 0) {
    for (const packet of [...packets]) {
      const from = packet.path.at(-1);
      if (from === 'chaos') continue;
      const amount = packet.amount * extraNonChaosChaos;
      if (!(amount > 0)) continue;
      packets.push({ path: [...packet.path, 'chaos'], amount, gain:true });
      steps.push({ kind: 'gain', from, to: 'chaos', amount, source: 'unique:extraNonChaosChaos' });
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
// "Deal no X Damage" restrictions (Starforge, Cold Iron Point, Echoforge,
// Steelworm, Dyadian Dawn, Replica Alberon's Warpath, ...). Keys:
// dealNo<Type>, dealNoElemental, dealNoNon<Type>, dealNoAllDamage.
export function allowsDamage(result, type) {
  if (result.dealNoAllDamage) return false;
  if (result.voraciousFlame && type !== 'fire') return false;
  if (result.roilingTempest && type !== 'lightning') return false;
  if (result.avatarOfFire && type !== 'fire') return false;
  if (result.bitterFrost && type !== 'cold') return false;
  if (result.dealNoNonElemental && !ELEMENTS.includes(type)) return false;
  if (result.dealNoElemental && ELEMENTS.includes(type)) return false;
  if (result['dealNo' + cap(type)]) return false;
  for (const other of TYPES)
    if (other !== type && result['dealNoNon' + cap(other)]) return false;
  return true;
}

// Ailment eligibility by damage type. Native types: ignite<-fire,
// chill/freeze<-cold, shock<-lightning, poison<-physical/chaos,
// bleed<-physical. Unique lines widen it ("Your Chaos Damage can Shock"
// -> chaosDamageCanShock, "All Damage can Freeze" -> allDamageCanFreeze,
// "Your Elemental Damage can Shock" -> elementalDamageCanShock) or narrow
// it ("Your Fire Damage can Shock but not Ignite" -> fireDamageCannotIgnite,
// "Cannot inflict Ignite" -> cannotIgnite). Returns the list of damage
// types whose packets may inflict the ailment.
const AILMENT_NATIVE = {
  ignite: ['fire'], chill: ['cold'], freeze: ['cold'], shock: ['lightning'],
  poison: ['physical', 'chaos'], bleed: ['physical'],
  scorch: ['fire'], brittle: ['cold'], sap: ['lightning'],
};
export function ailmentDamageTypes(result, ailment) {
  const name = cap(ailment);
  if (result['cannot' + name]) return [];
  const types = new Set(AILMENT_NATIVE[ailment] || []);
  for (const type of TYPES) {
    if (result[type + 'DamageCan' + name]) types.add(type);
    if (ELEMENTS.includes(type) && result['elementalDamageCan' + name]) types.add(type);
    if (result['allDamageCan' + name]) types.add(type);
  }
  for (const type of [...types])
    if (result[type + 'DamageCannot' + name]) types.delete(type);
  return TYPES.filter(type => types.has(type) && allowsDamage(result, type));
}
export const ailmentEligibleAmount = (result, ailment, parts = {}) =>
  ailmentDamageTypes(result, ailment)
    .reduce((sum, type) => sum + nonnegative(parts[type]), 0);

export function hitConversionModifiers(support, result) {
  const supports = [];
  const addConversion = (from, to, amount, source) => {
    if (!(nonnegative(amount) > 0) || !validEdge({from, to})) return;
    const existing = supports.find(edge => edge.from === from && edge.to === to
      && !edge.source?.startsWith('randomConversion:'));
    // Same-direction conversion sources add together, capped at 100%
    // (Vulconus + Avatar of Fire converts all physical to fire, not 75%).
    if (existing) existing.amount = Math.min(1, existing.amount + amount);
    else supports.push({from, to, amount: Math.min(1, amount), source});
  };
  if (support.physicalToLightning) addConversion('physical', 'lightning', support.physicalToLightning, 'support:physicalToLightning');
  for (const [key, from, to] of [
    ['physToLightning', 'physical', 'lightning'], ['physToCold', 'physical', 'cold'],
    ['physToFire', 'physical', 'fire'], ['physToChaos', 'physical', 'chaos'],
    ['lightningToCold', 'lightning', 'cold'], ['coldToFire', 'cold', 'fire'],
  ]) addConversion(from, to, result[key], `talent:${key}`);
  if (support.coldToFire) addConversion('cold', 'fire', support.coldToFire, 'support:coldToFire');
  // Generic unique conversion keys: convert<From>To<To> for every
  // forward pair (Voltaxic Rift convertLightningToChaos, ...).
  for (const from of TYPES) for (const to of TYPES) {
    const key = `convert${cap(from)}To${cap(to)}`;
    addConversion(from, to, result[key], `unique:${key}`);
  }
  // Random-element conversion (Story/Fate of the Vaal, The Winds of Fate):
  // the panel carries the expected thirds; the hit-time roll in
  // rollRandomElementParts replaces them with the rolled element.
  for (const from of TYPES) {
    const total = Math.min(1, nonnegative(result[`convert${cap(from)}ToRandomElement`]));
    if (!(total > 0)) continue;
    let remaining = 1;
    for (const to of ELEMENTS) {
      if (!validEdge({from, to})) continue;
      const share = total / ELEMENTS.filter(el => validEdge({from, to: el})).length;
      supports.push({from, to, amount: remaining > 0 ? share / remaining : 0,
        source: 'randomConversion:fire,cold,lightning'});
      remaining -= share;
    }
  }
  // Avatar of Fire converts half of physical, cold and lightning to fire.
  if (result.avatarOfFire) {
    addConversion('physical', 'fire', .5, 'keystone:avatarOfFire');
    addConversion('lightning', 'fire', .5, 'keystone:avatarOfFire');
    addConversion('cold', 'fire', .5, 'keystone:avatarOfFire');
  }
  // Element-to-chaos is deliberately last, after support/talent cold-to-fire.
  for (const from of ELEMENTS) {
    const fireShare = from === 'fire' ? nonnegative(result.fireToChaos) : 0;
    addConversion(from, 'chaos',
      nonnegative(result.elementToChaos) + fireShare,
      fireShare ? 'talent:fireToChaos' : 'talent:elementToChaos');
  }

  const gained = [];
  const addGain = (from, to, amount, source) => {
    if (nonnegative(amount) > 0 && validEdge({from, to}))
      gained.push({from, to, amount, source});
  };
  if (support.physicalToFire) addGain('physical', 'fire', support.physicalToFire, 'support:physicalToFire');
  for (const to of ['fire', 'cold', 'lightning', 'chaos']) {
    const key = `extraPhys${cap(to)}`;
    addGain('physical', to, result[key], `talent:${key}`);
  }
  // Snowstorm: gain lightning damage as extra cold (conditional on the
  // enemy being chilled; the condition is resolved before stats reach here).
  addGain('lightning', 'cold', result.extraLightningCold, 'talent:extraLightningCold');
  // Generic unique gain keys: extra<From>As<To> (Natural Hierarchy,
  // Heatshiver folds, Chalice conditionals, ...), plus random-element
  // variants split into expected shares for the panel.
  for (const from of TYPES) {
    for (const to of TYPES)
      addGain(from, to, result[`extra${cap(from)}As${cap(to)}`],
        `unique:extra${cap(from)}As${cap(to)}`);
    const random = nonnegative(result[`extra${cap(from)}AsRandomElement`]);
    if (random > 0)
      for (const to of ELEMENTS)
        addGain(from, to, random / 3, 'randomGain:fire,cold,lightning');
    const coldOrLightning = nonnegative(result[`extra${cap(from)}AsColdOrLightning`]);
    if (coldOrLightning > 0)
      for (const to of ['cold', 'lightning'])
        addGain(from, to, coldOrLightning / 2, 'randomGain:cold,lightning');
  }
  // Voidforge gain edges for the PoB-active segment path: convertHit
  // (panel path) records the fraction of the physical packet that
  // equals 700%/3 of weapon physical damage on the stats object, and
  // segment building reuses it against its own physical packet.
  if (nonnegative(result.voidforgeGainFraction) > 0)
    for (const to of ELEMENTS)
      gained.push({ from: 'physical', to, amount: result.voidforgeGainFraction, source: 'voidforge' });
  return {conversions:supports, gained,
    extraNonChaosChaos: nonnegative(result.extraNonChaosChaos)};
}

// Hit-time roll for random-element gain/conversion packets. The panel
// damageParts carry each option's expected share (tagged packets are
// summed into result.randomElementParts by convertHit's caller); a real
// hit rolls one option per group and takes its full scaled value.
export function rollRandomElementParts(stats, rng = Math.random) {
  const groups = stats.randomElementParts;
  if (!groups?.length) return null;
  const parts = {...stats.damageParts};
  for (const group of groups) {
    const options = Object.keys(group);
    if (!options.length) continue;
    const rolled = options[Math.min(options.length - 1,
      Math.floor(rng() * options.length))];
    for (const option of options)
      parts[option] = Math.max(0, (parts[option] || 0) - group[option] / options.length);
    parts[rolled] = (parts[rolled] || 0) + group[rolled];
  }
  const panelTotal = Object.values(stats.damageParts).reduce((a, v) => a + v, 0);
  const hitTotal = Object.values(parts).reduce((a, v) => a + v, 0);
  return {parts, factor: panelTotal > 0 ? hitTotal / panelTotal : 1};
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
  // Voidforge: gain 700% of weapon physical damage as extra damage of
  // a random element. The panel carries the expected split (one third
  // in each element, tagged source 'voidforge'); the hit-time roll in
  // elder-shaper.mjs replaces the split with the rolled element's
  // full value. The gain base is weapon physical only, expressed as
  // a fraction of the physical packet the gain channel copies.
  if (result.voidforgeWeaponPhysical > 0 && base.physical > 0
    && !gained.some(gain => gain.source === 'voidforge')) {
    const fraction = 7 * result.voidforgeWeaponPhysical / 3 / base.physical;
    result.voidforgeGainFraction = fraction;
    for (const to of ELEMENTS)
      gained.push({ from: 'physical', to, amount: fraction, source: 'voidforge' });
  }
  // "Gain X% of Weapon Physical Damage as Extra ..." (Doomfletch,
  // Starcaller): the gain base is the weapon's own physical damage, not
  // the whole physical packet with added damage. Expressed as a fraction
  // of the physical packet, like Voidforge above.
  const weaponPhysical = nonnegative(result.weaponHands?.[0]?.damage);
  if (weaponPhysical > 0 && base.physical > 0) {
    for (const to of [...ELEMENTS, 'chaos']) {
      const value = nonnegative(result[`weaponPhysAsExtra${cap(to)}`]);
      if (value > 0) gained.push({from: 'physical', to,
        amount: value * weaponPhysical / base.physical,
        source: `unique:weaponPhysAsExtra${cap(to)}`});
    }
    const random = nonnegative(result.weaponPhysAsExtraRandomElement);
    if (random > 0)
      for (const to of ELEMENTS)
        gained.push({from: 'physical', to,
          amount: random / 3 * weaponPhysical / base.physical,
          source: 'randomGain:fire,cold,lightning'});
  }
  const resolved = resolveConversions({ parts: base, conversions, gained, extraElementChaos:result.extraElementChaos, extraNonChaosChaos:result.extraNonChaosChaos });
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

  const scaled = scaleHitPackets(resolved, skill, support, result, globalIncrease);
  // Random-element groups for the hit-time roll: full scaled value per
  // option (panel packets carry 1/n of it). Conversion and gain groups
  // roll independently.
  const groups = new Map();
  for (const packet of scaled.packets) {
    if (!packet.source?.startsWith('random')) continue;
    const options = packet.source.split(':')[1].split(',');
    const key = packet.source;
    if (!groups.has(key)) groups.set(key, Object.fromEntries(options.map(o => [o, 0])));
    groups.get(key)[packet.path.at(-1)] += packet.amount * options.length;
  }
  if (groups.size) result.randomElementParts = [...groups.values()];
  else delete result.randomElementParts;
  return scaled;
}

// Both direct hits and already-converted PoB segments use the same path-based
// modifiers. A converted packet retains increases from every type it visited.
export function scaleHitPackets(resolved, skill, support, result, globalIncrease) {
  // Preserve the final typed hit bases for ailment calculations. These retain
  // conversion/gain paths, but do not include any hit increases or More values.
  const spellNoDamage = result.spellDealNoDamage
    && (skill.tags || []).includes('法术') && !(skill.tags || []).includes('召唤');
  const basePackets = resolved.packets
    .filter(packet => !spellNoDamage && allowsDamage(result, packet.path.at(-1)))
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

// Perfect Agony (3.19): modifiers to Critical Strike Multiplier also
// apply to the Damage over Time Multiplier for Ailments from Critical
// Strikes at 50% of their value. The modifier total is the multiplier
// above the 150% base (critMulti is clamped to [1.5, 4] in getStats).
export function perfectAgonyDotBonus(result) {
  if (!result.perfectAgony) return 0;
  const critMulti = Math.max(1.5, Math.min(4, Number(result.critMulti) || 1.5));
  return .5 * (critMulti - 1.5);
}

export function dotMultiplier(result, type, kind, fromCrit = false) {
  const typed = signed(result[`${type}DotMultiplier`]);
  const ailment = kind ? signed(result[`${kind}DotMultiplier`]) + signed(result.ailmentDotMultiplier) : 0;
  const agony = kind && fromCrit ? perfectAgonyDotBonus(result) : 0;
  return Math.max(0, 1 + signed(result.dotMultiplier) + typed + ailment + agony);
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
  // Ailment bases sum the packets eligible to inflict each ailment:
  // native types plus unique widenings (cold damage igniting with
  // Hrimburn, lightning damage poisoning with Volkuur's Guidance, ...),
  // minus narrowings (The Three Dragons). Packet amounts are the
  // unmodified hit bases, as before.
  const byType = Object.fromEntries(TYPES.map(type => [type, 0]));
  for (const packet of packets) {
    const type = Array.isArray(packet?.path) ? packet.path.at(-1) : packet?.type;
    if (type in byType) byType[type] += nonnegative(packet?.amount);
  }
  const eligible = ailment => ailmentDamageTypes(result, ailment)
    .reduce((sum, type) => sum + byType[type], 0);
  const physical = byType.physical;

  const increased = support.increased || {};
  const commonIncrease = signed(genericIncrease) + signed(increased.all) + signed(result.dotPct) + signed(increased.dot) + signed(result.ailmentDamagePct);
  const commonMore = multiplierOf(support.dotMore) * multiplierOf(support.ailmentMore);
  const more = support.more || {};
  const rate = (base, increase, typedMore, kindMore = 1) =>
    base * Math.max(0, 1 + commonIncrease + increase) * commonMore * typedMore * multiplierOf(kindMore) *
      (isMeleeAttack ? multiplierOf(support.meleeAilmentMore) : 1);

  const poisonPhysicalMore = isMeleeAttack ? multiplierOf(support.poisonPhysicalMore) : 1;
  const poison = support.brutality ? 0 : rate(
    .3 * eligible('poison'),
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
    .7 * eligible('bleed'),
    signed(increased.physical) + signed(result.physicalPct) + signed(result.bleedPct) + signed(increased.bleed),
    bleedPhysicalTypeMore * dotMultiplier(result, 'physical', 'bleed'),
    support.bleedMore,
  ) : 0;

  const ignite = support.brutality || support.voidManip || support.elementalFocus ? 0 : rate(
    .9 * eligible('ignite'),
    signed(increased.fire) + signed(increased.elemental) + signed(result.firePct) + signed(result.elementalDamagePct) + signed(result.ignitePct),
    multiplierOf(more.fire) * multiplierOf(more.elemental) * dotMultiplier(result, 'fire', 'ignite'),
    support.igniteMore,
  );

  return {
    poison,
    bleed,
    ignite: ignite * (result.voraciousFlame ? .75 : 1),
  };
}
