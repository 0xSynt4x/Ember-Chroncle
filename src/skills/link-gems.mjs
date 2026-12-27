// Original PoE Link gems (wired 2026-12-26, user decision): the player links
// to a minion or totem; with no spatial model the link holds while a linked
// ally is alive and mana covers the per-minute cost. Values come from
// GEM_LEVEL_DATA level rows / constant stats.
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {equippedGemGroups} from './gem-loadout.mjs';
import {resolveGemLevel} from './gem-levels.mjs';

export const LINK_GEMS = {
  'pob-soul-link': '灵魂连接',
  'pob-flame-link': '火焰连接',
  'pob-vampiric-link': '吸血连接',
  'pob-protective-link': '防护连接',
  'pob-intuitive-link': '直觉连接',
  'pob-destructive-link': '毁灭连接',
};
export const isLinkGem = id => Object.hasOwn(LINK_GEMS, id);

const rowValues = (id, level) =>
  GEM_LEVEL_DATA[id]?.sourceLevelRows?.[Math.min(level, 40) - 1]?.statValues ?? {};
const rowCost = (id, level) =>
  GEM_LEVEL_DATA[id]?.sourceLevelRows?.[Math.min(level, 40) - 1]?.sourceFields?.cost?.ManaPerMinute ?? 0;
const constants = id =>
  GEM_LEVEL_DATA[id]?.sourceSkillDefinition?.constantStats?.value ?? {};

export function equippedLinkGems(s, stats) {
  const out = [];
  for (const group of equippedGemGroups(s)) {
    const frigid = group.supports.find(m => m.definition?.id === 'pob-support-frigid-bond' && m.instance);
    for (const member of group.active) {
      const id = member.definition?.id;
      if (!isLinkGem(id) || !member.instance) continue;
      out.push({
        id,
        level: resolveGemLevel(id, member.instance.level, stats, true).level
          + Math.floor(stats?.linkGemLevelBonus || 0),
        frigidBond: frigid ? resolveGemLevel('pob-support-frigid-bond', frigid.instance.level, stats, true).level : 0,
      });
    }
  }
  return out;
}

// A link target exists while any minion unit is alive or a totem deployment
// is active (user decision: link to minions and totems).
export function linkTargetAlive(s) {
  if ((s.allies?.units ?? []).some(unit => unit.hp > 0)) return true;
  return (s.deployments?.instances ?? []).some(d => d.kind === 'totem' && d.status === 'active');
}

// Tick: establish/refresh links, drain mana per minute, drop links whose
// target died or mana ran out. One link per gem; multiple link gems may
// link simultaneously (original: one link per skill, targets may differ).
export function applyLinkGems(s, stats) {
  const gems = equippedLinkGems(s, stats);
  s.linkState ??= {};
  const now = s.elapsed;
  const dt = Math.max(0, now - (s.linkState._lastTick ?? now));
  s.linkState._lastTick = now;
  const alive = linkTargetAlive(s);
  for (const gem of gems) {
    const values = rowValues(gem.id, gem.level);
    const duration = (values.base_skill_effect_duration ?? 9900) / 1000
      * (1 + (stats?.linkDurationPct || 0)) * (stats?.skillDurationFactor ?? 1);
    const drainPerSecond = rowCost(gem.id, gem.level) / 60
      / (1 + (stats?.linkCostEfficiency || 0));
    const current = s.linkState[gem.id];
    if (!alive) { delete s.linkState[gem.id]; continue; }
    if (current && current.until > now) {
      const cost = drainPerSecond * dt;
      if ((s.mana ?? 0) < cost) { delete s.linkState[gem.id]; continue; }
      s.mana -= cost;
      current.until = Math.max(current.until, now + duration);
      current.level = gem.level;
      current.frigidBond = gem.frigidBond;
    } else if ((s.mana ?? 0) > 0) {
      s.linkState[gem.id] = {until: now + duration, startedAt: now, duration,
        level: gem.level, frigidBond: gem.frigidBond};
    }
  }
  for (const id of Object.keys(s.linkState)) {
    if (id.startsWith('_')) continue;
    if (!gems.some(g => g.id === id) || s.linkState[id].until <= now) delete s.linkState[id];
  }
  return s.linkState;
}

// Aggregated buffs from active links, for stat/ally consumers.
export function activeLinkCount(s) {
  return Object.entries(s.linkState ?? {})
    .filter(([id, state]) => !id.startsWith('_') && state.until > s.elapsed).length;
}

export function linkBuffs(s, stats) {
  const out = {
    allyDamageTakenLessPct: 0, esAbsorbHitPct: 0, allyAddedFireFromLifePct: 0,
    allyLeechRatePctPerMinute: 0, recoverLifeOnBlock: 0, allyCritMultiBonus: 0,
    intuitiveTrigger: false, frigidBondColdDotPerMinute: 0,
  };
  for (const [id, state] of Object.entries(s.linkState ?? {})) {
    if (id.startsWith('_') || state.until <= s.elapsed) continue;
    const values = rowValues(id, state.level);
    // Increased buff effect of links, plus the conditional passives:
    // recently linked, and links past half their duration.
    let effect = 1 + (stats?.linkBuffEffectPct || 0)
      + (stats?.linkBuffEffectRecentPct || 0);
    if (state.duration && s.elapsed - (state.startedAt ?? s.elapsed) >= state.duration / 2)
      effect += stats?.linkBuffEffectAfterHalfPct || 0;
    if (id === 'pob-soul-link') {
      out.allyDamageTakenLessPct += -(values['soul_link_grants_damage_taken_+%_final'] ?? 0) * effect;
      out.esAbsorbHitPct += (constants(id)['soul_link_grants_take_%_of_hit_damage_from_soul_link_source_energy_shield_before_you'] ?? 0) * effect;
    }
    if (id === 'pob-flame-link') out.allyAddedFireFromLifePct += (constants(id)['flame_link_added_fire_damage_from_life_%'] ?? 0) * effect;
    if (id === 'pob-vampiric-link') out.allyLeechRatePctPerMinute += (values['remora_link_grants_maximum_life_leech_rate_%_per_minute'] ?? 0) * effect;
    if (id === 'pob-protective-link') out.recoverLifeOnBlock += (values.bulwark_link_grants_recover_X_life_on_block ?? 0) * effect;
    if (id === 'pob-destructive-link') out.allyCritMultiBonus += (values['critical_link_grants_base_critical_strike_multiplier_+'] ?? 0) * effect;
    if (id === 'pob-intuitive-link') out.intuitiveTrigger = true;
    if (state.frigidBond) {
      out.frigidBondColdDotPerMinute += rowValues('pob-support-frigid-bond', state.frigidBond).base_cold_damage_to_deal_per_minute ?? 0;
    }
  }
  if (stats?.linkedTargetDamageTakenReducedPct && activeLinkCount(s) > 0)
    out.allyDamageTakenLessPct += stats.linkedTargetDamageTakenReducedPct * 100;
  return out;
}
