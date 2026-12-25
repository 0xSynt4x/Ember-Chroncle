// Linked-reservation originals: Spellslinger, Automation, Autoexertion and
// the Blessing supports. The repo's locked PoB snapshot does not carry the
// support-side rows for the three hybrid gems (their level rows are empty),
// so the per-level values below are transcribed from the workspace PoB
// v2.67.2 vendor data (src/Data/Skills/act_int.lua SupportSpellslinger /
// SupportAutomation, act_str.lua SupportAutoexertion). Blessing support
// values come from the repo GEM_LEVEL_DATA rows.
//
// Original formulas (PoE Wiki / PoB):
// - Spellslinger: each linked spell reserves 20% mana; other linked
//   supports scale that reservation by their cost multiplier, reservation
//   efficiency applies once (no double-dip on Spellslinger itself).
//   Triggered spells pay no mana. Cooldown 0.6s, supported spells have
//   (0-38)% increased cooldown recovery and deal (30-20)% less damage
//   with hits and ailments (level 1-20).
// - Automation: no reservation. Supported instant spells trigger off
//   cooldown, pay their cost with a 150% multiplier, and have
//   (24-5)% reduced cooldown recovery (level 1-20).
// - Autoexertion: each linked warcry reserves 20% mana (scaled like
//   Spellslinger), triggers off cooldown, base mana cost is overwritten
//   to 10, warcries grant no buffs/charges to you or allies (exert only),
//   (0-19)% increased cooldown recovery (level 1-20).
// - Divine Blessing: aura reservation becomes a one-time cost equal to
//   the reservation amount plus +(90-233) flat mana; aura lasts
//   (9.00-10.90)s with (10-29)% increased aura effect; one blessing only.
// - Eternal Blessing: aura has no reservation, (0-19)% increased aura
//   effect; while active, non-blessing mana-reserving skills are disabled;
//   one blessing only.
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {resolveGemLevel, gemSupportManaMultiplier} from './gem-levels.mjs';
import {canSupport} from './skill-data.mjs';

export const SPELLSLINGER_RESERVATION_PCT = 20;
export const AUTOEXERTION_RESERVATION_PCT = 20;
export const AUTOMATION_COST_MULTIPLIER = 1.5;
export const AUTOEXERTION_BASE_COST = 10;

const clampLevel = level => Math.max(1, Math.min(40, Math.floor(level) || 1));
// Vendor level rows are linear in gem level for these stats.
const linear = (level, at1, perLevel) => at1 + perLevel * (clampLevel(level) - 1);

export const spellslingerCooldownRecoveryPct = level => Math.min(68, linear(level, 0, 2));
export const spellslingerWandGainPct = (level, quality = 0) => linear(level, 60, 6) + quality;
export const spellslingerLessDamagePct = level => Math.max(13, linear(level, 30, -0.5));
export const automationCooldownRecoveryPct = level => linear(level, -24, 1);
export const autoexertionCooldownRecoveryPct = level => Math.min(34, linear(level, 0, 1));

export const LINKED_RESERVATION_GEMS = {
  'pob-spellslinger': {pct: SPELLSLINGER_RESERVATION_PCT, kind: 'spell'},
  'pob-autoexertion': {pct: AUTOEXERTION_RESERVATION_PCT, kind: 'warcry'},
};
export const BLESSING_SUPPORTS = {
  'pob-support-divine-blessing': 'divine',
  'pob-support-eternal-blessing': 'eternal',
};

function supportMultiplierFor(group, activeDefinition, stats, excludeIds = []) {
  let multiplier = 1;
  for (const support of group.supports) {
    if (!support.instance || excludeIds.includes(support.definition?.id)) continue;
    if (!canSupport(support.definition, activeDefinition)) continue;
    const level = resolveGemLevel(support.definition.id, support.instance.level, stats, true).level;
    multiplier *= gemSupportManaMultiplier(support.definition.id, level);
  }
  return multiplier;
}

// Total reservation percent for a Spellslinger/Autoexertion group: base
// percent per linked skill, each scaled by the supports that support it.
export function linkedReservationPct(group, gemId, stats, isLinked) {
  const rule = LINKED_RESERVATION_GEMS[gemId];
  if (!rule) return 0;
  let pct = 0;
  for (const member of group.active) {
    if (!member.instance || member.definition?.id === gemId) continue;
    if (!isLinked(member)) continue;
    pct += rule.pct * supportMultiplierFor(group, member.definition, stats);
  }
  return pct;
}

// Blessing support linked to a persistent aura group, with its level-row
// values from GEM_LEVEL_DATA. Returns null when none supports the aura.
export function blessingForGroup(group, auraDefinition, stats) {
  for (const support of group.supports) {
    const type = BLESSING_SUPPORTS[support.definition?.id];
    if (!type || !support.instance) continue;
    if (!canSupport(support.definition, auraDefinition)) continue;
    const level = resolveGemLevel(support.definition.id, support.instance.level, stats, true).level;
    const row = GEM_LEVEL_DATA[support.definition.id]?.levelRows?.[level - 1]?.statValues ?? {};
    return {
      type,
      supportId: support.definition.id,
      level,
      auraEffectPct: (row['aura_effect_+%'] ?? 0) / 100,
      duration: (row['support_aura_duration_base_buff_duration'] ?? 0) / 1000,
      flatCost: row['base_mana_cost_+'] ?? 0,
      // Other supports scale the blessing cost by their multiplier.
      costMultiplier: supportMultiplierFor(group, auraDefinition, stats, [support.definition.id]),
    };
  }
  return null;
}

// Divine Blessing one-time cost: reservation amount (percent of max mana
// or flat reservation) plus the support's flat cost, scaled by other
// support multipliers and mana-cost modifiers (it is a cost, not a
// reservation, so reservation efficiency does not apply).
export function divineBlessingCost(blessing, reservation, stats) {
  const base = reservation.manaPercentPresent
    ? stats.maxMana * reservation.manaPct
    : (reservation.manaFlat ?? 0);
  const raw = (base + blessing.flatCost) * blessing.costMultiplier;
  const reduction = stats?.manaDiscount || 0;
  const scaled = raw * (1 - reduction);
  const reduced = Math.max(0, reduction > 0 ? Math.ceil(scaled) : Math.floor(scaled));
  return Math.max(0, Math.round(reduced / (1 + (stats?.manaCostEfficiency || 0)))
    + (stats?.manaCostFlat || 0));
}
