// Single source of truth for skill-gem scope classification.
//
// Two independent statuses per source row:
// - phaseStatus: availability in the current game build. Runtime code
//   (isGemAvailable, pob-runtime-skills, damage source) keys off this.
// - completionStatus: whether the row counts toward the skill-gem
//   completion denominator. Coverage matrix/checker key off this.
//
// They differ for transfigured gems: already-built ones stay usable via the
// generic engines, but the whole class is deferred from completion scope
// (2026-12-25 decision: Vaal first, transfigured later). Movement gems are
// discarded outright: unavailable and out of the denominator.

// Movement skills whose PoB skillTypes omit the Movement marker; discarded
// with the rest of the class (2026-12-25 decision). The movement tag alone
// is not enough: Minion Speed and Stormbind of Teleportation carry it too.
export const DISCARDED_EFFECTS = new Map([
  ['VaalCyclone', 'movement-discarded'],
  ['VaalLightningWarpInstant', 'movement-discarded'],
]);

// Deferred by user decision (2026-12-25): Breach mechanics and the two
// Vaal supports are not being built for now.
export const DEFERRED_EFFECTS = new Map([
  ['VaalBreach', 'user-deferred-mechanic'],
  ['SupportVaalSacrifice', 'user-deferred-mechanic'],
  ['SupportVaalTemptation', 'user-deferred-mechanic'],
  ['GemDetonateMines', 'user-deferred-mechanic'],
  ['ConversionTrap', 'user-deferred-mechanic'],
  ['DevouringTotem', 'user-deferred-mechanic'],
  ['Convocation', 'user-deferred-mechanic'],
  ['FrozenLegion', 'user-deferred-mechanic'],
  ['GeneralsCry', 'user-deferred-mechanic'],
  ['EnergyBlade', 'user-deferred-mechanic'],
  ['WallOfForce', 'user-deferred-mechanic'],
  ['Automation', 'user-deferred-mechanic'],
  ['Autoexertion', 'user-deferred-mechanic'],
]);

export const USER_DEFERRED_EFFECTS = new Map([
  ['WarBanner', 'user-requested-deferment'],
  ['DreadBanner', 'user-requested-deferment'],
  ['DefianceBanner', 'user-requested-deferment'],
  ['TemporalRift', 'user-requested-deferment'],
]);

// Trigger, deployment and reservation supports are deferred as whole
// archetypes until the multi-enemy model lands; numeric-channel supports
// stay in scope and are wired in batches through the stat-rule engine.
export const DEFERRED_SUPPORT_ARCHETYPES = new Map([
  // trigger supports
  ['Hextouch', 'trigger-support-deferred'],
  ['Cast On Critical Strike', 'trigger-support-deferred'],
  ['Cast on Melee Kill', 'trigger-support-deferred'],
  ['Cast on Death', 'trigger-support-deferred'],
  ['Cast when Damage Taken', 'trigger-support-deferred'],
  ['Cast when Stunned', 'trigger-support-deferred'],
  ['Cast while Channelling', 'trigger-support-deferred'],
  ['Mark On Hit', 'trigger-support-deferred'],
  ['Manaforged Arrows', 'trigger-support-deferred'],
  ['Cast on Ward Break', 'trigger-support-deferred'],
  // deployment supports (Trap and Mine Damage stays: it is a numeric channel)
  ['Spell Totem', 'deployment-support-deferred'],
  ['Ballista Totem', 'deployment-support-deferred'],
  ['Multiple Traps', 'deployment-support-deferred'],
  ['Cluster Traps', 'deployment-support-deferred'],
  ['Minefield', 'deployment-support-deferred'],
  ['Advanced Traps', 'deployment-support-deferred'],
  ['Charged Traps', 'deployment-support-deferred'],
  ['Charged Mines', 'deployment-support-deferred'],
  ['Multiple Totems', 'deployment-support-deferred'],
  ['High-Impact Mine', 'deployment-support-deferred'],
  ['Focused Ballista', 'deployment-support-deferred'],
  ['Locus Mine', 'deployment-support-deferred'],
  // reservation supports
  ['Arrogance', 'reservation-support-deferred'],
  ['Generosity', 'reservation-support-deferred'],
  ['Blasphemy', 'reservation-support-deferred'],
  ['Divine Blessing', 'reservation-support-deferred'],
  ['Eternal Blessing', 'reservation-support-deferred'],
  ["Guardian's Blessing", 'reservation-support-deferred'],
  ['Eldritch Blasphemy', 'reservation-support-deferred'],
]);

// PoB marks transfigured gems only through the AltX/AltY effect-id suffix;
// neither the name ("Arc of Surging") nor the tags contain "transfigured".
export const isTransfiguredEffect = effectId => /Alt[XY]$/.test(effectId ?? '');

export function classifyGemScope({effectId, name = '', tags = [], skillTypes = [], variantTypes = []}) {
  const isTransfigured = variantTypes.includes('transfigured')
    || isTransfiguredEffect(effectId)
    || tags.includes('transfigured')
    || /\bTransfigured\b/i.test(name);
  const isAwakened = variantTypes.includes('awakened')
    || tags.includes('awakened') || /\bAwakened\b/i.test(name);
  const isAlternateQuality = variantTypes.includes('alternate-quality')
    || /\b(?:Anomalous|Divergent|Phantasmal)\b/i.test(name);
  const isMovement = skillTypes.includes('Movement');

  const correctedVariantTypes = [...new Set([
    ...variantTypes.filter(type => type !== 'base'),
    ...(isTransfigured ? ['transfigured'] : []),
    ...(isAwakened ? ['awakened'] : []),
    ...(isAlternateQuality ? ['alternate-quality'] : []),
  ])];
  if (correctedVariantTypes.length === 0) correctedVariantTypes.push('base');

  const result = (phaseStatus, completionStatus, reason) => ({
    variantTypes: correctedVariantTypes,
    phaseStatus,
    phaseReason: reason,
    completionStatus,
    completionReason: reason,
    completionEligible: completionStatus === 'in-scope',
  });

  if (USER_DEFERRED_EFFECTS.has(effectId)) {
    return result('user-deferred', 'user-deferred', USER_DEFERRED_EFFECTS.get(effectId));
  }
  // Bodyswap of Sacrifice is an already-built transfigured gem whose idle
  // adaptation sacrifices a minion instead of moving the player, so it
  // stays usable like other built transfigured gems and is only deferred
  // out of the completion denominator, despite its Movement skill type.
  if (effectId === 'BodyswapAltX') return result('in-scope', 'deferred', 'transfigured-deferred');
  // Movement skills are discarded as a class (2026-12-25 decision),
  // including their transfigured and Vaal variants.
  if (isMovement || DISCARDED_EFFECTS.has(effectId)) return result('deferred', 'discarded', 'movement-discarded');
  if (DEFERRED_EFFECTS.has(effectId)) return result('deferred', 'deferred', DEFERRED_EFFECTS.get(effectId));
  if (isAwakened) return result('deferred', 'deferred', 'awakened');
  if (isAlternateQuality) return result('deferred', 'deferred', 'alternate-quality');
  if (variantTypes.includes('other-alternative')) {
    return result('deferred', 'deferred', 'other-alternative');
  }
  // Transfigured: usable when already built, out of the completion scope.
  if (isTransfigured) return result('in-scope', 'deferred', 'transfigured-deferred');
  if (tags.includes('link')) return result('deferred', 'deferred', 'link-deferred');
  if (tags.includes('pact')) return result('deferred', 'deferred', 'pact-deferred');
  if (effectId === 'Portal') return result('deferred', 'deferred', 'portal-deferred');
  const supportArchetype = DEFERRED_SUPPORT_ARCHETYPES.get(name);
  if (supportArchetype) return result('in-scope', 'deferred', supportArchetype);
  return result('in-scope', 'in-scope', 'current-phase');
}

export const COMPLETION_STATUSES = ['in-scope', 'deferred', 'user-deferred', 'discarded'];
