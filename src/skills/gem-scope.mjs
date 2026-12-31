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

// Trap/mine/banner systems implemented 2026-12-27 (user decision after
// the pack abstraction): the whole class is in scope again. Smoke Mine
// stays discarded with the movement class, transfigured trap/mine
// variants stay completion-deferred (and out of every acquisition pool
// via the alt rule), and post-3.19 members (Bloodsoaked Banner, Locus
// Mine, Invention) stay out of acquisition via version-exclusions.
// The generated catalogs still carry the old discarded/deferred
// phaseStatus for these rows, so runtime gates resolve phase through
// effectiveGemPhaseStatus below instead of the raw catalog value.
export const WIRED_GEM_IDS = new Set([
  // Trap actives (incl. Vaal and transfigured variants).
  'pob-bear-trap', 'pob-bear-trap-alt-x', 'pob-blade-trap',
  'pob-blade-trap-alt-x', 'pob-blade-trap-alt-y', 'pob-conversion-trap',
  'pob-explosive-trap', 'pob-explosive-trap-alt-x',
  'pob-explosive-trap-alt-y', 'pob-fire-trap', 'pob-fire-trap-alt-x',
  'pob-flamethrower-trap', 'pob-flamethrower-trap-alt-x', 'pob-ice-trap',
  'pob-ice-trap-alt-x', 'pob-lightning-spire-trap',
  'pob-lightning-spire-trap-alt-x', 'pob-lightning-spire-trap-alt-y',
  'pob-lightning-trap', 'pob-lightning-trap-alt-x',
  'pob-seismic-trap', 'pob-seismic-trap-alt-x', 'pob-siphoning-trap',
  'pob-siphoning-trap-alt-x', 'pob-vaal-lightning-trap',
  'pob-spectral-helix-alt-y', 'pob-spectral-throw-alt-y',
  // Mine actives and the detonate gem.
  'pob-gem-detonate-mines', 'pob-icicle-mine', 'pob-icicle-mine-alt-x',
  'pob-icicle-mine-alt-y', 'pob-pyroclast-mine',
  'pob-pyroclast-mine-alt-x', 'pob-stormblast-mine',
  // Banner actives.
  'pob-war-banner', 'pob-dread-banner', 'pob-defiance-banner',
  // Trap/mine/banner supports (definition ids and the mechanic-rune
  // runtime ids the support catalog uses for Trap/Blastchain Mine).
  'pob-support-trap', 'mechanic-rune-trap',
  'pob-support-blastchain-mine', 'mechanic-rune-mine',
  'pob-support-multiple-traps', 'pob-support-cluster-traps',
  'pob-support-trap-and-mine-damage', 'pob-support-minefield',
  'pob-support-advanced-traps', 'pob-support-charged-traps',
  'pob-support-charged-mines', 'pob-support-high-impact-mine',
  'pob-support-swift-assembly', 'pob-support-locus-mine',
  'pob-support-invention', 'pob-support-bloodsoaked-banner',
  // Corpse skills wired 2026-12-31 (user decision: Desecrate-gated
  // corpses): General's Cry warriors and Devouring Totem consumption
  // settle on the Desecrate-gated corpse pool (combat/corpses.mjs).
  'pob-generals-cry', 'pob-devouring-totem',
]);

export const isWiredGemId = id => WIRED_GEM_IDS.has(id);

/** Phase status with the wired trap/mine/banner override applied. */
export function effectiveGemPhaseStatus(definition) {
  if (!definition) return undefined;
  return WIRED_GEM_IDS.has(definition.id) ? 'in-scope' : definition.phaseStatus;
}

// Deferred by user decision (2026-12-25): Breach mechanics and the two
// Vaal supports are not being built for now.
export const DEFERRED_EFFECTS = new Map([
  ['VaalBreach', 'user-deferred-mechanic'],
  ['SupportVaalSacrifice', 'user-deferred-mechanic'],
  ['SupportVaalTemptation', 'user-deferred-mechanic'],
  ['Convocation', 'user-deferred-mechanic'],
  ['FrozenLegion', 'user-deferred-mechanic'],
  ['EnergyBlade', 'user-deferred-mechanic'],
  ['WallOfForce', 'user-deferred-mechanic'],
  // Automation/Autoexertion wired 2026-12-26 (user decision: original).
  ['BodyswapAltX', 'user-deferred-mechanic'],
  ['SupportVoidstorm', 'user-deferred-mechanic'],
]);

export const USER_DEFERRED_EFFECTS = new Map([
  ['TemporalRift', 'user-requested-deferment'],
]);

// Trigger, deployment and reservation supports were deferred as whole
// archetypes; all 19 are wired now and entered the completion denominator
// (user decision 2026-12-26, denominator 479 -> 498).
export const DEFERRED_SUPPORT_ARCHETYPES = new Map([]);

// PoB marks transfigured gems only through the AltX/AltY effect-id suffix;
// neither the name ("Arc of Surging") nor the tags contain "transfigured".
// Trap/mine/banner gems are in scope since 2026-12-27 (see WIRED_GEM_IDS
// above). Summon Skitterbots only carries the trap/mine tags because it
// interacts with traps/mines; it is a minion gem and stays.

// Retaliation skill gems discarded as a class (user decision 2026-12-26:
// remove them outright, keep only the older Cast when Stunned support).
// Defiled Forces is not in the current PoB snapshot; listed so a future
// regeneration cannot silently re-add it. Expert Retaliation support only
// supports retaliation skills, so it goes with the class (same precedent
// as trap/mine supports). CastWhenStunned stays in scope.
export const RETALIATION_DISCARDED_EFFECTS = new Set([
  'CrushingFist', 'Eviscerate', 'GlacialShieldSwipe', 'Swordstorm',
  'VengefulCry', 'DivineRetribution', 'DefiledForces',
  'SupportExpertRetaliation',
]);
export const RETALIATION_DISCARDED_IDS = new Set([
  'pob-crushing-fist', 'pob-eviscerate', 'pob-glacial-shield-swipe',
  'pob-swordstorm', 'pob-vengeful-cry', 'pob-divine-retribution',
  'pob-defiled-forces', 'pob-support-expert-retaliation',
]);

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
  if (DEFERRED_EFFECTS.has(effectId)) return result('deferred', 'deferred', DEFERRED_EFFECTS.get(effectId));
  // Movement skills are discarded as a class (2026-12-25 decision),
  // including their transfigured and Vaal variants.
  if (isMovement || DISCARDED_EFFECTS.has(effectId)) return result('deferred', 'discarded', 'movement-discarded');
  if (RETALIATION_DISCARDED_EFFECTS.has(effectId)) return result('deferred', 'discarded', 'retaliation-discarded');
  if (isAwakened) return result('deferred', 'deferred', 'awakened');
  if (isAlternateQuality) return result('deferred', 'deferred', 'alternate-quality');
  if (variantTypes.includes('other-alternative')) {
    return result('deferred', 'deferred', 'other-alternative');
  }
  // Transfigured: usable when already built, out of the completion scope.
  if (isTransfigured) return result('in-scope', 'deferred', 'transfigured-deferred');
  // Link wired 2026-12-26 (user decision: link to minions/totems).
  // Exceptional Pact actives stay deferred; the Pact support (Communion)
  // was already in scope.
  if (tags.includes('pact')) return result('deferred', 'deferred', 'pact-deferred');
  // Portal discarded 2026-12-26 (user decision: useless here).
  if (effectId === 'Portal') return result('deferred', 'discarded', 'portal-discarded');
  if (effectId === 'HolyStrike') return result('deferred', 'discarded', 'user-discarded');
  const supportArchetype = DEFERRED_SUPPORT_ARCHETYPES.get(name);
  if (supportArchetype) return result('in-scope', 'deferred', supportArchetype);
  return result('in-scope', 'in-scope', 'current-phase');
}

export const COMPLETION_STATUSES = ['in-scope', 'deferred', 'user-deferred', 'discarded'];
