// Original PoE curse gems (hexes + marks), 3.19 rules: socketed curse gems
// auto-cast on the current enemy. Values come from GEM_LEVEL_DATA level
// rows / constant stats. Hex limit is 1 (+additionalCurse), mark limit is
// 1. Hex effect has 33% less effect against Rare enemies and 66% less
// against Unique enemies (bosses/pinnacle included); marks are unaffected.
// Self-cast (and Bane-applied) hexes gain Doom: 10 per second up to a
// maximum of 30, each point of Doom adds 1% increased curse effect.
import {GEM_LEVEL_DATA,DAMAGE_BASE,DAMAGE_INCREMENT} from '../data/gem-level-data.mjs';
import {equippedGemGroups} from './gem-loadout.mjs';
import {resolveGemLevel,gemManaCost,gemSupportManaMultiplier} from './gem-levels.mjs';
import {canSupport} from './skill-data.mjs';
import {paymentPool,paySkillCost} from '../combat/survival.mjs';
import {monsterModEffects,hexRarityFactor,isRareOrUnique} from '../combat/monster-mods.mjs';
import {applyCurseToPlayer} from '../combat/unique-systems.mjs';
import {itemSocketedLines} from './unique-socketed.mjs';
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {POB_SUPPORT_SECONDARY} from './pob-support-link-rules.mjs';
const uniqueEnglishById = new Map(POB_UNIQUES.map(d => [d.id, d.english]));

// Any curse (hex or mark) active on the enemy.
export function enemyCursed(s, e) {
  if (!e || e.hp <= 0) return false;
  return Object.values(e.curseGems || {}).some(entry => entry.until > s.elapsed);
}

// A mark curse (战争/刺客/狙击者/猎手/炼金术士印记) active on the enemy;
// gates the original "marked enemy" passives.
export function enemyMarked(s, e) {
  if (!e || e.hp <= 0) return false;
  return Object.entries(e.curseGems || {}).some(([id, entry]) =>
    CURSE_GEMS[id]?.kind === 'mark' && entry.until > s.elapsed);
}

// Fraction of the longest-running active curse's duration already expired
// (Malediction gate). Marks persist in this model, so only finite hexes count.
export function curseExpiredFraction(s, e) {
  let fraction = 0;
  for (const entry of Object.values(e?.curseGems || {})) {
    if (!(entry.until > s.elapsed) || !Number.isFinite(entry.duration) || entry.duration <= 0) continue;
    const appliedAt = entry.appliedAt ?? entry.until - entry.duration;
    fraction = Math.max(fraction, (s.elapsed - appliedAt) / entry.duration);
  }
  return fraction;
}

export const CURSE_GEMS = {
  'mechanic-curse-frailty': {kind:'hex', name:'元素要害'},
  'mechanic-curse-chains': {kind:'hex', name:'时空锁链'},
  'mechanic-curse-abyss': {kind:'hex', name:'绝望'},
  'pob-punishment': {kind:'hex', name:'惩罚'},
  'pob-enfeeble': {kind:'hex', name:'衰弱'},
  'pob-flammability': {kind:'hex', name:'易燃'},
  'pob-frostbite': {kind:'hex', name:'冻伤'},
  'pob-conductivity': {kind:'hex', name:'导电'},
  'pob-vulnerability': {kind:'hex', name:'脆弱'},
  'pob-warlords-mark': {kind:'mark', name:'战争印记'},
  'pob-assassins-mark': {kind:'mark', name:'刺客印记'},
  'pob-snipers-mark': {kind:'mark', name:'狙击者印记'},
  'pob-poachers-mark': {kind:'mark', name:'猎手印记'},
  'pob-alchemists-mark': {kind:'mark', name:'炼金术士印记'},
};
export const isCurseGem = id => Object.hasOwn(CURSE_GEMS, id);

const rowValues = (id, level) =>
  GEM_LEVEL_DATA[id]?.sourceLevelRows?.[Math.min(level, 40) - 1]?.statValues ?? {};
const constants = id =>
  GEM_LEVEL_DATA[id]?.sourceSkillDefinition?.constantStats?.value ?? {};
const qualityStats = id =>
  GEM_LEVEL_DATA[id]?.sourceSkillDefinition?.qualityStats?.value ?? {};

export {hexRarityFactor, isRareOrUnique};

// Doom on a hex entry at time `now`. Doomsday hexes gain no Doom while
// the 1s hexed area lasts, then jump straight to maximum Doom.
export function doomAt(entry, now) {
  const state = entry?.doomState;
  if (!state) return 0;
  if (state.doomsdayUntil !== undefined)
    return now >= state.doomsdayUntil ? state.max : state.initial;
  const gained = state.initial
    + Math.max(0, now - (entry.appliedAt || 0)) * state.gainPerSec;
  return Math.min(state.max, gained);
}
// Highest-Doom hex currently on the enemy (Hexblast consumes it).
export function highestDoomHex(s, e) {
  let best = null;
  for (const [id, entry] of Object.entries(e?.curseGems || {})) {
    if (CURSE_GEMS[id]?.kind !== 'hex' || entry.until <= s.elapsed) continue;
    const doom = doomAt(entry, s.elapsed);
    if (!best || doom > best.doom) best = {id, entry, doom};
  }
  return best;
}
// Flat added-damage-taken rows (Poacher's/Despair) are stored as
// effectiveness-scaled endpoints; resolve both endpoints through the
// shared PoB damage-effectiveness formula (same as spell base damage).
function flatTakenRange(id, level, minKey, maxKey) {
  const data = GEM_LEVEL_DATA[id];
  const def = data?.sourceSkillDefinition;
  const actorLevel = data?.requirements?.[Math.min(level, 40) - 1] ?? level;
  const effectiveness = (DAMAGE_BASE + DAMAGE_INCREMENT * (actorLevel - 1))
    * (def?.baseEffectiveness?.value ?? 1)
    * (1 + (def?.incrementalEffectiveness?.value ?? 0)) ** (actorLevel - 1);
  const values = rowValues(id, level);
  const endpoint = key => Math.floor(effectiveness * (values[key] || 0) + 0.5);
  return {min: endpoint(minKey), max: endpoint(maxKey)};
}

// Socketed curse gems with their link mode: blasphemy (aura), hextouch /
// mark-on-hit (apply on hit), or plain self-cast.
export function equippedCurseGems(s, stats) {
  const out = [];
  for (const group of equippedGemGroups(s)) {
    const supportIds = group.supports.map(m => m.definition?.id);
    const baneMember = group.active.find(m => m.definition?.id === 'pob-bane' && m.instance);
    const doomMember = group.supports.find(m => m.definition?.id === 'pob-support-impending-doom' && m.instance);
    for (const member of group.active) {
      const id = member.definition?.id;
      if (!isCurseGem(id) || !member.instance) continue;
      const kind = CURSE_GEMS[id].kind;
      // Bane applies linked hexes itself (marks are not hexes and stay
      // self-cast). Blasphemy/hextouch links take precedence as before.
      // Profane Proxy: a hex socketed in the ring is applied by the
      // matching skitterbot's aura instead of being self-cast (left
      // ring = chilling, right ring = shocking).
      const profane = kind === 'hex'
        && ['ring1', 'ring2'].includes(group.equipmentSlot)
        && uniqueEnglishById.get(s.equipment?.[group.equipmentSlot]?.uniqueId)
          === 'Profane Proxy';
      const mode = profane ? (group.equipmentSlot === 'ring1'
          ? 'profane-left' : 'profane-right')
        : supportIds.some(x => x?.includes('blasphemy')) ? 'blasphemy'
        : supportIds.some(x => x === 'pob-support-hextouch' || x === 'pob-support-awakened-hextouch') ? 'hextouch'
        : supportIds.includes('pob-support-mark-on-hit') ? 'mark-on-hit'
        : baneMember && kind === 'hex' ? 'bane'
        : 'self-cast';
      const level = resolveGemLevel(id, member.instance.level + (member.levelBonus || 0), stats, true).level;
      const bane = mode === 'bane' ? {
        level: resolveGemLevel('pob-bane', baneMember.instance.level, stats, true).level,
        quality: baneMember.instance.quality + (baneMember.qualityBonus || 0),
        instanceId: baneMember.instance.id,
      } : null;
      // Impending Doom supports hexes that are neither triggered nor auras:
      // self-cast and Bane-applied hexes qualify, hextouch/blasphemy do not.
      const doom = doomMember && kind === 'hex' && (mode === 'self-cast' || mode === 'bane') ? {
        level: resolveGemLevel('pob-support-impending-doom', doomMember.instance.level, stats, true).level,
        quality: doomMember.instance.quality + (doomMember.qualityBonus || 0),
      } : null;
      const supportMember = mode === 'blasphemy'
        ? group.supports.find(m => m.instance && m.definition?.id?.includes('blasphemy'))
        : mode === 'hextouch'
          ? group.supports.find(m => m.instance && (m.definition?.id === 'pob-support-hextouch'
            || m.definition?.id === 'pob-support-awakened-hextouch'))
          : mode === 'mark-on-hit'
            ? group.supports.find(m => m.instance && m.definition?.id === 'pob-support-mark-on-hit')
            : null;
      const linkSupport = supportMember ? {
        id: supportMember.definition.id,
        level: resolveGemLevel(supportMember.definition.id,
          supportMember.instance.level + (supportMember.levelBonus || 0), stats, true).level,
        quality: supportMember.instance.quality + (supportMember.qualityBonus || 0),
      } : null;
      const blasphemyMember = mode === 'blasphemy' ? supportMember : null;
      const blasphemy = blasphemyMember ? {
        ...linkSupport,
        // Eldritch Blasphemy constantStats: enemies in the aura for
        // more than 5 seconds gain Malignant Madness.
        madnessSeconds: blasphemyMember.definition.id === 'pob-support-eldritch-blasphemy'
          ? constants(blasphemyMember.definition.id)
            ['support_blasphemy_enemies_gain_malignant_madness_if_in_aura_for_x_seconds'] ?? 5
          : null,
      } : null;
      const supportCosts = group.supports
        .filter(m => m.instance && canSupport(m.definition, member.definition))
        .map(m => ({id:m.definition.id,
          level:resolveGemLevel(m.definition.id, m.instance.level + (m.levelBonus || 0), stats, true).level}));
      // Trigger supports linked to this curse, with their own level and
      // quality: Hextouch (3.19 duration penalty + quality curse effect)
      // and Mark on Hit (level-row effect, quality, cooldown, multiplier).
      const triggerMember = mode === 'hextouch'
        ? group.supports.find(m => m.instance
          && (m.definition?.id === 'pob-support-hextouch'
            || m.definition?.id === 'pob-support-awakened-hextouch'))
        : mode === 'mark-on-hit'
        ? group.supports.find(m => m.instance
          && m.definition?.id === 'pob-support-mark-on-hit')
        : null;
      const triggerSupport = triggerMember ? {
        id: triggerMember.definition.id,
        level: resolveGemLevel(triggerMember.definition.id,
          triggerMember.instance.level + (triggerMember.levelBonus || 0), stats, true).level,
        quality: triggerMember.instance.quality + (triggerMember.qualityBonus || 0),
        instanceId: triggerMember.instance.id,
      } : null;
      // Increased Duration support linked to the curse joins the curse's
      // increased-duration pool (Bane-applied curses use Bane's duration
      // instead, and Blasphemy/profane curses are auras with no duration).
      const durationMember = ['self-cast', 'hextouch', 'mark-on-hit'].includes(mode)
        ? group.supports.find(m => m.instance
          && (m.definition?.id === 'pob-support-more-duration'
            || m.definition?.id === 'more-duration'))
        : null;
      const durationSupport = durationMember ? {
        level: resolveGemLevel(durationMember.definition.id,
          durationMember.instance.level + (durationMember.levelBonus || 0), stats, true).level,
        quality: durationMember.instance.quality + (durationMember.qualityBonus || 0),
      } : null;
      out.push({id, kind, mode, level, bane, doom, blasphemy, linkSupport, supportCosts,
        triggerSupport, durationSupport,
        equipmentSlot:group.equipmentSlot,
        quality:member.instance.quality + (member.qualityBonus || 0),
        instanceId:member.instance.id});
    }
  }
  return out;
}

// Self-cast curse/mark mana cost, mirroring gemCostInfo + getStats cost
// modifiers. Bane-linked hexes pay nothing here: only Bane's own cast
// (through the main skill path) is charged, per the original.
export function curseManaCost(gem, stats) {
  const base = gemManaCost(gem.id, gem.level);
  let multiplier = 1;
  for (const support of gem.supportCosts || []) {
    multiplier *= gemSupportManaMultiplier(support.id, support.level);
  }
  multiplier = Math.floor(multiplier * 1e4 + .0001) / 1e4;
  const gemCost = Math.floor(base * multiplier);
  const reduction = stats?.manaDiscount || 0;
  const scaled = gemCost * (1 - reduction);
  const reduced = Math.max(0, reduction > 0 ? Math.ceil(scaled) : Math.floor(scaled));
  const efficiency = (stats?.manaCostEfficiency || 0)
    + (gem.kind === 'mark' ? stats?.markCostEfficiency || 0 : 0);
  return Math.max(0, Math.round(reduced / (1 + efficiency))
    + (stats?.manaCostFlat || 0));
}

// Blasphemy turns the hex into an aura reserving mana: 35% (28% awakened,
// eldritch 35% at lv1 falling with level) from the support's level row,
// scaled by other linked
// support multipliers and reservation efficiency. Returns the set of curse
// ids whose reservation fits the remaining mana cap; deducts from
// stats.manaCap. Called from getStats after applyAuras.
export function applyBlasphemyReservations(s, stats) {
  const active = new Set();
  stats.blasphemyReservations = {};
  // Eternal Blessing disables non-blessing mana-reserving skills.
  if (stats.eternalBlessingActive && !stats.bloodMagic) {
    stats.blasphemyActive = active;
    return active;
  }
  for (const gem of equippedCurseGems(s, stats)) {
    if (gem.mode !== 'blasphemy' || !gem.blasphemy) continue;
    const pct = GEM_LEVEL_DATA[gem.blasphemy.id]
      ?.levelRows?.[gem.blasphemy.level - 1]?.manaReservationPercent ?? 35;
    let multiplier = 1;
    for (const support of gem.supportCosts || []) {
      if (support.id === gem.blasphemy.id) continue;
      multiplier *= gemSupportManaMultiplier(support.id, support.level);
    }
    const socketedLines = itemSocketedLines(s.equipment?.[gem.equipmentSlot]);
    const efficiency = 1 + (stats.manaReservationEfficiency || 0)
      + (stats.curseAuraReservationEfficiency || 0)
      + (socketedLines?.reservationEfficiency || 0)
      + (socketedLines?.curseReservationEfficiency || 0);
    const noReservation = (stats.noReservationSkillIds || []).includes(gem.id);
    const cost = noReservation ? 0
      : Math.ceil(stats.maxMana * pct / 100 * multiplier / efficiency - 1e-9);
    // Blood Magic / Waxen Incense: curse auras reserve life.
    if (stats.bloodMagic || stats.curseAuraLifeReserve) {
      const lifeShare = noReservation ? 0 : pct / 100 * multiplier / (1 + (stats.lifeReservationEfficiency || 0));
      if (stats.chaosInoculation || (stats.lifeReservedPct || 0) + lifeShare > .900001) continue;
      stats.lifeReservedPct = (stats.lifeReservedPct || 0) + lifeShare;
    } else {
      if (stats.manaCap < cost) continue;
      stats.manaCap -= cost;
    }
    stats.blasphemyReservations[gem.id] = cost;
    active.add(gem.id);
  }
  stats.blasphemyActive = active;
  return active;
}

export function curseLimits(stats) {
  // Anathema: curse limit equals maximum Power Charges.
  if (stats?.curseLimitSet !== undefined)
    return {hex: Math.max(0, stats.curseLimitSet), mark: 1};
  return {hex: Math.max(0, 1 + Math.floor(stats?.additionalCurse || 0)), mark: 1};
}

// Eldritch implicit "increased <curse> Curse Effect" stats, keyed by the
// curse gem they strengthen.
const SPECIFIC_CURSE_EFFECT = {
  'mechanic-curse-frailty': 'frailtyCurseEffectPct',
  'mechanic-curse-chains': 'chainsCurseEffectPct',
  'mechanic-curse-abyss': 'abyssCurseEffectPct',
  'pob-flammability': 'FlammabilityCurseEffectPct',
  'pob-conductivity': 'ConductivityCurseEffectPct',
  'pob-enfeeble': 'EnfeebleCurseEffectPct',
  'pob-frostbite': 'FrostbiteCurseEffectPct',
  'pob-punishment': 'PunishmentCurseEffectPct',
  'pob-vulnerability': 'VulnerabilityCurseEffectPct',
};
function curseIncreased(gem, stats, enemy) {
  let increased = (stats?.curseEffectPct || 0)
    + (stats?.[SPECIFIC_CURSE_EFFECT[gem.id]] || 0)
    + (gem.kind === 'mark' ? stats?.markEffectPct || 0 : 0)
    + (enemy?.chillTime > 0 ? stats?.curseEffectChillingAreaPct || 0 : 0);
  return increased;
}
// Increased curse effect pool for one application. Gem/support quality
// "increased effect" and Mark On Hit's reduced effect all add into this
// pool (3.19 wording); less-effect modifiers multiply separately below.
function curseIncreasedPool(gem, stats, enemy) {
  let inc = curseIncreased(gem, stats, enemy);
  const q = qualityStats(gem.id);
  inc += ((q['curse_effect_+%'] || q['mark_skills_curse_effect_+%'] || 0)
    * gem.quality) / 100;
  if (gem.mode === 'bane')
    inc += (gem.bane?.quality || 0) / 100; // +1% per Bane quality point
  if (gem.mode === 'blasphemy' && gem.linkSupport)
    inc += ((qualityStats(gem.linkSupport.id)['curse_effect_+%'] ?? 0.5)
      * gem.linkSupport.quality) / 100;
  if (gem.mode === 'hextouch' && gem.linkSupport)
    inc += 0.5 * gem.linkSupport.quality / 100; // 3.19 quality: curse effect
  if (gem.mode === 'mark-on-hit' && gem.linkSupport) {
    // (30-21)% reduced effect by support level, +0.25%/quality point:
    // both are increased-pool terms, not a less multiplier.
    const row = rowValues('pob-support-mark-on-hit', gem.linkSupport.level);
    inc += ((row['mark_skills_curse_effect_+%'] ?? -30)
      + 0.25 * gem.linkSupport.quality) / 100;
  }
  return inc;
}
function effectScale(gem, stats, enemy) {
  const inc = curseIncreasedPool(gem, stats, enemy);
  let scale = 1 + inc;
  // Bane: applied curses have 25% less effect. Plain Blasphemy has no
  // less penalty in 3.19 (added in 3.20); Eldritch Blasphemy keeps its
  // own 25% less.
  if (gem.mode === 'bane') scale *= 0.75;
  if (gem.mode === 'blasphemy'
    && gem.blasphemy?.id === 'pob-support-eldritch-blasphemy') scale *= 0.75;
  if (stats?.curseEffectLessPct)
    scale *= 1 - Math.min(0.9, stats.curseEffectLessPct);
  if (gem.kind === 'hex') scale *= hexRarityFactor(enemy);
  return {scale, inc};
}

function durationOf(gem, stats, baneCurseCount = 0) {
  if (gem.mode === 'bane') {
    // Curses applied by Bane last for Bane's duration: base 2s, +100% per
    // curse applied (constantStats), scaled by skill duration modifiers.
    const c = constants('pob-bane');
    return (c.base_skill_effect_duration / 1000)
      * (1 + (c['dark_ritual_skill_effect_duration_+%_per_curse_applied'] || 0)
        * baneCurseCount / 100)
      * (1 + (stats?.skillDurationPct || 0)) * (stats?.skillDurationFactor ?? 1);
  }
  const base = rowValues(gem.id, gem.level).base_skill_effect_duration
    ?? constants(gem.id).base_skill_effect_duration;
  // Marks carry no duration row in PoB data; they persist on the enemy
  // until replaced or the enemy dies.
  if (!base) return Infinity;
  const q = qualityStats(gem.id)['base_curse_duration_+%'] || 0;
  // Increased Duration support joins the pool; Hextouch (3.19)
  // reduced curse duration also joins the increased-duration pool.
  const supportDuration = gem.durationSupport
    ? ((rowValues('pob-support-more-duration', gem.durationSupport.level)
        ['skill_effect_duration_+%'] || 0)
      + Math.trunc((qualityStats('pob-support-more-duration')['skill_effect_duration_+%'] || 0)
        * gem.durationSupport.quality)) / 100
    : 0;
  let reduced = 0;
  if (gem.mode === 'hextouch' && gem.linkSupport) {
    reduced = gem.linkSupport.id === 'pob-support-awakened-hextouch'
      ? Math.max(0, 10 - 2 * (gem.linkSupport.level - 1))
      : Math.max(0, 50 - 2 * (gem.linkSupport.level - 1));
  }
  return (base / 1000)
    * Math.max(0.01, 1 + (stats?.curseDurationPct || 0)
      + q * gem.quality / 100 + supportDuration - reduced / 100)
    * (stats?.skillDurationFactor ?? 1);
  // Hextouch (3.19): curses applied by supported skills have
  // (50-12)% less Duration by support level, a final multiplier after
  // the increased pool. Awakened Hextouch has no duration penalty.
  if (gem.mode === 'hextouch' && gem.triggerSupport?.id === 'pob-support-hextouch') {
    const less = POB_SUPPORT_SECONDARY.SupportHextouch
      .values[Math.min(40, Math.max(1, gem.triggerSupport.level)) - 1] ?? 0;
    duration *= 1 + less / 100;
  }
  return duration;
}

// Hexes Bane will apply from its socket group, respecting the hex limit
// and Bane's linked-curse level requirement cap. Used for Bane's
// damage/duration per curse applied.
export function baneLinkedHexes(s, stats) {
  const gems = equippedCurseGems(s, stats).filter(g => g.mode === 'bane');
  const limits = curseLimits(stats);
  const out = [];
  for (const gem of gems) {
    if (out.length >= limits.hex) break;
    const cap = rowValues('pob-bane', gem.bane.level)
      .display_dark_ritual_curse_max_skill_level_requirement;
    const req = GEM_LEVEL_DATA[gem.id]?.requirements?.[gem.level - 1] ?? 0;
    if (cap !== undefined && req > cap) continue;
    out.push(gem);
  }
  return out;
}

// Apply/refresh socketed curses on the current enemy. trigger: 'tick' casts
// self-cast + blasphemy curses (paying mana for self-cast), 'hit' applies
// hextouch / mark-on-hit curses, 'bane' applies Bane-linked hexes when Bane
// is cast. Curses ending (expiry, unsocket, over limit) with Impending Doom
// linked queue a Doom Blast on s.doomBlastQueue for the engine to resolve.
// Returns ids applied.
export function applyCurseGems(s, stats, trigger = 'tick', options = {}) {
  const e = s.enemy;
  if (!e || e.hp <= 0) return [];
  const gems = equippedCurseGems(s, stats);
  e.curseGems ??= {};
  const limits = curseLimits(stats);
  const baneCount = baneLinkedHexes(s, stats).length;
  const applied = [];
  const counts = {hex:0, mark:0};
  const selected = new Set();
  const hexproof = monsterModEffects(e).hexproof || !!stats?.mapHexproof;
  for (const gem of gems) {
    // Hexproof enemies cannot be hexed (marks still apply) unless the
    // specific curse has a "can affect Hexproof Enemies" passive, or a
    // generic source covers all hexes (Occultist Profane Bloom /
    // Cospri's Will fold into stats.hexproofPierce).
    if (hexproof && gem.kind === 'hex' && !stats?.hexproofPierce
      && !stats?.[`hexproofPierce:${gem.id}`]) continue;
    if (counts[gem.kind] >= limits[gem.kind]) continue;
    if (gem.mode === 'bane' && !baneLinkedHexes(s, stats).some(g => g.id === gem.id)) continue;
    counts[gem.kind]++;
    selected.add(gem.id);
    const want = trigger === 'hit'
      ? (gem.mode === 'hextouch' || gem.mode === 'mark-on-hit')
      : trigger === 'bane' ? gem.mode === 'bane'
      : (gem.mode === 'self-cast' || gem.mode === 'blasphemy'
        || gem.mode.startsWith('profane'));
    if (!want) continue;
    // Mark On Hit (3.19): triggers only when you hit a Rare or Unique
    // enemy with an attack, on a 4s cooldown (scaled by cooldown
    // recovery). The triggered mark itself costs no mana.
    if (gem.mode === 'mark-on-hit') {
      if (!options.attack || !isRareOrUnique(e)) continue;
      const readyAt = s.markOnHitReadyAt?.[gem.instanceId] || 0;
      if (s.elapsed < readyAt) continue;
    }
    // Profane Proxy curse rides the skitterbot aura: no skitterbot of
    // that type alive (or reservation paused), no curse.
    if (gem.mode.startsWith('profane')) {
      const variant = gem.mode === 'profane-left' ? 'chill' : 'shock';
      const alive = (s.allies?.units || []).some(unit => unit.hp > 0
        && unit.family === 'summon-skitterbots'
        && unit.variant === variant);
      if (!alive || stats.minionReservationActive === false) continue;
    }
    if (gem.mode === 'blasphemy' && stats.blasphemyActive
      && !stats.blasphemyActive.has(gem.id)) continue;
    // Mark on Hit (3.19): triggers only when an attack hits a Rare or
    // Unique enemy, with a 4 second cooldown (scaled by cooldown
    // recovery). The support's 200% mana multiplier is already in its
    // level row and prices the supported attack through the generic
    // support-multiplier path; the triggered mark itself is free.
    if (gem.mode === 'mark-on-hit') {
      const rareOrUnique = e.isBoss || e.rarity === 'rare' || e.rarity === 'unique';
      if (!rareOrUnique) continue;
      const readyAt = s.markOnHitReadyAt?.[gem.triggerSupport?.instanceId ?? gem.id] ?? 0;
      const existingMark = e.curseGems[gem.id];
      if (s.elapsed < readyAt
        && !(existingMark && existingMark.until > s.elapsed)) continue;
    }
    const existing = e.curseGems[gem.id];
    const active = existing && existing.until > s.elapsed;
    if (active && existing.level === gem.level && gem.mode !== 'bane'
      && !(gem.mode.startsWith('profane')
        && existing.until - s.elapsed <= 1)) continue;
    if (gem.mode === 'self-cast' && stats.cannotCastSocketedHex
      && gem.equipmentSlot === 'gloves') continue;
    if (gem.mode === 'self-cast') {
      // Original cost: base mana cost times linked support multipliers,
      // then the same reduction/efficiency/flat modifiers as the main
      // skill, paid through the normal pool (EB/Blood Magic etc.).
      // Insufficient mana means no cast and no refresh, so an expiring
      // hex ends (and Impending Doom can explode).
      const cost = curseManaCost(gem, stats);
      const r = {...stats, manaCost:cost, gemManaCost:cost,
        linkedBaseManaCost:cost, skillLifeCost:0, skillShieldCost:0};
      const pool = paymentPool(s, r);
      if (!pool || !paySkillCost(s, r, pool)) continue;
    }
    let duration = durationOf(gem, stats, baneCount);
    const wasCursed = enemyCursed(s, e);
    const {scale, inc} = effectScale(gem, stats, e);
    // Doom (3.19): hexes you cast yourself (self-cast and Bane-applied)
    // gain 10 Doom per second up to 30 (+ maximum Doom bonuses); each
    // point is 1% increased curse effect. Triggered/aura hexes gain none.
    let doomState = null;
    if (gem.kind === 'hex' && (gem.mode === 'self-cast' || gem.mode === 'bane')) {
      const max = 30 + Math.max(0, stats?.maxDoomBonus || 0);
      const gainPerSec = 10 * Math.max(0, 1 + (stats?.doomGainRatePct || 0)
        + (stats?.fatedEndDoomGainRatePct || 0));
      doomState = {
        max, gainPerSec,
        initial: Math.min(max, Math.max(0, stats?.hexDoomBonus || 0)),
        ...(stats?.doomsday && gem.mode === 'self-cast'
          ? {doomsdayUntil: s.elapsed + 1} : {}),
        ...(stats?.fatedEnd ? {fated: true} : {}),
      };
      // Fated End (3.19): hexes expire 0.5s after reaching maximum Doom.
      if (stats?.fatedEnd && gainPerSec > 0) {
        const toMax = doomState.doomsdayUntil !== undefined ? 1
          : Math.max(0, (max - doomState.initial) / gainPerSec);
        duration = Math.min(duration, toMax + 0.5);
      }
    }
    if (gem.mode === 'mark-on-hit') {
      s.markOnHitReadyAt ??= {};
      s.markOnHitReadyAt[gem.instanceId] = s.elapsed
        + 4 / (1 + (stats?.globalCooldownRecovery || 0));
    }
    e.curseGems[gem.id] = {until: s.elapsed + duration,
      appliedAt: s.elapsed, duration, mode: gem.mode,
      level: gem.level, quality: gem.quality, scale,
      curseInc: inc,
      ...(stats?.curseEffectAfterHalfPct
        ? {afterHalfPct: stats.curseEffectAfterHalfPct} : {}),
      ...(doomState ? {doomState} : {}),
      ...(gem.doom ? {doomSupport: gem.doom} : {})};
    if (stats?.curseHinderSlowPct) {
      e.hinderedUntil = Math.max(e.hinderedUntil || 0, s.elapsed + duration);
      e.hinderSlowPct = stats.curseHinderSlowPct;
    }
    if (stats?.curseBlindUncursedSeconds && !wasCursed
      && gem.mode !== 'blasphemy' && !gem.mode.startsWith('profane')) {
      e.blindUntil = Math.max(e.blindUntil || 0,
        s.elapsed + stats.curseBlindUncursedSeconds);
      e.blindEvasionReduction = Math.max(e.blindEvasionReduction || 0, .2);
    }
    applied.push(gem.id);
    if (gem.mode === 'mark-on-hit') {
      const cooldown = GEM_LEVEL_DATA['pob-support-mark-on-hit']
        ?.levelRows?.[Math.min(20, gem.triggerSupport?.level ?? 1) - 1]?.cooldown ?? 4;
      (s.markOnHitReadyAt ??= {})[gem.triggerSupport?.instanceId ?? gem.id] =
        s.elapsed + cooldown / Math.max(.01, 1 + (stats?.globalCooldownRecovery || 0));
    }
    s.recent.curseEnemy = s.elapsed;
    // Passive curse riders, settled at application time:
    // - reduced life regeneration rate on cursed enemies (stamped here,
    //   consumed by the enemy regen tick while any curse is active);
    // - refresh chill/shock duration on enemies you curse;
    // - remove elemental ailments from you when you cast a curse spell
    //   (self-cast only: hextouch/blasphemy/bane are not your cast).
    if (stats?.cursedEnemyRegenLessPct)
      e.curseRegenLessPct = Math.max(e.curseRegenLessPct || 0,
        stats.cursedEnemyRegenLessPct);
    if (stats?.curseRefreshChillShock) {
      if (e.chillTime > 0)
        e.chillTime = Math.max(e.chillTime, 2 * (1 + (stats.ailmentDurationPct || 0)
          + (stats.elementalAilmentDurationPct || 0)
          + (stats.coldAilmentDurationPct || 0) + (stats.chillDurationPct || 0)));
      if (e.shockTime > 0)
        e.shockTime = Math.max(e.shockTime, 2 * (1 + (stats.ailmentDurationPct || 0)
          + (stats.elementalAilmentDurationPct || 0)
          + (stats.lightningAilmentDurationPct || 0) + (stats.shockDurationPct || 0)));
    }
    if (stats?.curseCastCleanseAilments && gem.mode === 'self-cast'
      && s.playerAilments) {
      s.playerAilments.ignite = 0;
      s.playerAilments.rate = 0;
      s.playerAilments.freeze = 0;
      s.playerAilments.chill = 0;
      s.playerAilments.chillEffect = 0;
      s.playerAilments.shock = 0;
    }
    // Rotblood Promise: curse auras also affect you.
    if (gem.kind === 'hex' && gem.mode === 'blasphemy'
      && stats.curseAuraAffectsYou)
      applyCurseToPlayer(s, stats, gem.id, Math.min(duration, 8),
        {level: gem.level, scale: effectScale(gem, stats, null).scale});
    // Shackles of the Wretched: hexes applied by curse skills socketed
    // in the gloves are reflected back to you. Blasphemy does not
    // reflect (wiki); trigger links (Hextouch, Bane) do. Increased
    // curse effect applies to the reflected curse; less-effect
    // modifiers (Bane) and the rarity penalty do not.
    if (gem.kind === 'hex' && stats.hexReflectedToYou
      && gem.equipmentSlot === 'gloves' && gem.mode !== 'blasphemy'
      && !gem.mode.startsWith('profane')) {
      const q = qualityStats(gem.id);
      const scale = 1 + (stats?.curseEffectPct || 0)
        + (stats?.[SPECIFIC_CURSE_EFFECT[gem.id]] || 0)
        + ((q['curse_effect_+%'] || 0) * gem.quality) / 100;
      applyCurseToPlayer(s, stats, gem.id,
        Number.isFinite(duration) ? duration : 3600,
        {level: gem.level, scale});
    }
    if (gem.kind === 'hex' && stats.decayOnCurse) {
      e.ailments ??= [];
      e.ailments.push({kind: 'decay', rate: 700, remaining: 8,
        damageType: 'chaos', repeatPolicy: 'stacking'});
    }
  }
  // Drop curses whose gem was unsocketed, that expired, or exceed the
  // limit; Impending Doom explodes when its hex ends.
  for (const id of Object.keys(e.curseGems)) {
    const entry = e.curseGems[id];
    // Item-applied curses (curse on hit/block, B8) persist to expiry.
    if (entry.itemCurse && entry.until > s.elapsed) continue;
    if (entry.mode?.startsWith('profane')) {
      const variant = entry.mode === 'profane-left' ? 'chill' : 'shock';
      const alive = (s.allies?.units || []).some(unit => unit.hp > 0
        && unit.family === 'summon-skitterbots'
        && unit.variant === variant);
      if (!alive || stats.minionReservationActive === false) {
        delete e.curseGems[id];
        continue;
      }
    }
    if (selected.has(id) && entry.until > s.elapsed) continue;
    if (entry.doomSupport) (s.doomBlastQueue ??= []).push(
      {curseId:id, ...entry.doomSupport, doom: doomAt(entry, s.elapsed)});
    delete e.curseGems[id];
  }
  if (stats?.markedEnemyNearbyBlind && enemyMarked(s, e)) {
    e.blindUntil = Math.max(e.blindUntil || 0, s.elapsed + 1);
    e.blindEvasionReduction = Math.max(e.blindEvasionReduction || 0, .2);
  }
  // Malignant Madness (Eldritch Blasphemy): while an eldritch blasphemy
  // curse aura is on the enemy, track continuous time in the aura; past
  // the constant 5 seconds the enemy has Malignant Madness (10% less
  // damage dealt, 10% reduced action speed; PoB CalcSetup.lua global
  // effect). Leaving the aura clears both timer and debuff.
  const eldritch = gems.find(gem => gem.mode === 'blasphemy'
    && gem.blasphemy?.madnessSeconds != null && selected.has(gem.id)
    && e.curseGems[gem.id]?.until > s.elapsed
    && (!stats.blasphemyActive || stats.blasphemyActive.has(gem.id)));
  if (eldritch) {
    e.eldritchBlasphemySince ??= s.elapsed;
    e.malignantMadness = s.elapsed - e.eldritchBlasphemySince
      >= eldritch.blasphemy.madnessSeconds;
  } else {
    delete e.eldritchBlasphemySince;
    e.malignantMadness = false;
  }
  return applied;
}

// Doom Blast (Impending Doom's triggered spell), 3.19 values: 54-81
// chaos damage at gem level 1 up to 868-1301 at level 20 (roughly
// doubled in 3.20 when Doom was removed), 60% more damage per 5 Doom
// on the hex, 5% base crit, 0.15s cooldown with 3 stored uses. The
// effectiveness constants below reproduce the 3.19 endpoints through
// the shared spell damage-effectiveness formula.
const DOOM_BLAST = {min:0.8, max:1.2, baseEffectiveness:0.90205,
  incrementalEffectiveness:0.0556, critChance:0.05, cooldown:0.15,
  storedUses:3, morePer5Doom:60};
export function doomBlastBase(level) {
  const lv = Math.min(40, Math.max(1, level));
  // Same effectiveness formula as pob-gem-runtime-profile, keyed by the
  // gem's level requirement (actor level), not the gem level itself.
  const actorLevel = GEM_LEVEL_DATA['pob-support-impending-doom']
    ?.requirements?.[lv - 1] ?? lv;
  const effectiveness = (DAMAGE_BASE + DAMAGE_INCREMENT * (actorLevel - 1))
    * DOOM_BLAST.baseEffectiveness
    * (1 + DOOM_BLAST.incrementalEffectiveness) ** (actorLevel - 1);
  return {
    min: Math.floor(effectiveness * DOOM_BLAST.min + 0.5),
    max: Math.floor(effectiveness * DOOM_BLAST.max + 0.5),
    critChance: DOOM_BLAST.critChance,
    cooldown: DOOM_BLAST.cooldown,
    storedUses: DOOM_BLAST.storedUses,
    morePer5Doom: DOOM_BLAST.morePer5Doom,
  };
}

export function activeCurse(s, e, id) {
  const entry = e?.curseGems?.[id];
  if (!entry || entry.until <= s.elapsed) return null;
  // Dynamic increased-effect terms join the pool stamped at application:
  // Doom (1% per point; Fated End counts twice instead) and the
  // after-half-duration bonus.
  const inc = entry.curseInc || 0;
  let extra = 0;
  const doom = doomAt(entry, s.elapsed);
  if (doom) extra += doom / 100 * (entry.doomState?.fated ? 2 : 1);
  if (entry.afterHalfPct && Number.isFinite(entry.duration) && entry.duration > 0
    && s.elapsed - (entry.appliedAt || 0) >= entry.duration / 2)
    extra += entry.afterHalfPct;
  const scale = extra
    ? entry.scale * (1 + inc + extra) / (1 + inc) : entry.scale;
  return {...entry, id, scale, doom,
    values: rowValues(id, entry.level), constants: constants(id)};
}
const val = (s, e, id, key) => {
  const c = activeCurse(s, e, id);
  return c ? (c.values[key] ?? c.constants[key] ?? 0) * c.scale : 0;
};

// Resistance reduction in percentage points (positive = lowered).
// Elemental Weakness quality adds -0.25% all elemental resistances per
// point, scaled by curse effect like the base value.
export function curseResistReduction(s, e, type) {
  let total = 0;
  if (type === 'fire' || type === 'cold' || type === 'lightning') {
    total += -val(s, e, 'mechanic-curse-frailty', 'base_resist_all_elements_%');
    const frailty = activeCurse(s, e, 'mechanic-curse-frailty');
    if (frailty) total += 0.25 * frailty.quality * frailty.scale;
    const single = {fire:'pob-flammability', cold:'pob-frostbite', lightning:'pob-conductivity'}[type];
    total += -val(s, e, single, `base_${type}_damage_resistance_%`);
  }
  if (type === 'chaos') total += -val(s, e, 'mechanic-curse-abyss', 'base_chaos_damage_resistance_%');
  return total / 100;
}

// Increased damage taken from curses, as an additive pool term for one
// damage channel (it sums with shock and other increased-taken sources
// in defense.mjs instead of multiplying separately). Vulnerability is
// physical-only, Punishment applies on low life, Sniper's Mark applies
// to projectile hits, Despair's degen effect applies to chaos DoT.
export function curseDamageTakenIncreased(s, e,
  {type, kind, isProjectile} = {}) {
  if (!e?.curseGems) return 0;
  let total = 0;
  if (type === 'physical')
    total += val(s, e, 'pob-vulnerability', 'physical_damage_taken_+%') / 100;
  if (e.hp <= e.maxHp * 0.5)
    total += val(s, e, 'pob-punishment', 'damage_taken_+%_on_low_life') / 100;
  if (isProjectile && !kind) {
    const q = activeCurse(s, e, 'pob-snipers-mark');
    if (q) total += (q.values['projectile_damage_taken_+%'] +
      (qualityStats('pob-snipers-mark')['projectile_damage_taken_+%'] || 0)
      * q.quality) * q.scale / 100;
  }
  if (kind && type === 'chaos') {
    const despair = activeCurse(s, e, 'mechanic-curse-abyss');
    if (despair) total += ((despair.values['degen_effect_+%'] || 0)
      + (qualityStats('mechanic-curse-abyss')['degen_effect_+%'] || 0)
      * despair.quality) * despair.scale / 100;
  }
  return total;
}
// Back-compat multiplier form (1 + pool term for the dominant channel).
export function curseDamageTakenMultiplier(s, e, {parts, kind, dotType, isProjectile} = {}) {
  if (!e?.curseGems) return 1;
  if (kind) return 1 + curseDamageTakenIncreased(s, e,
    {type: dotType ?? 'physical', kind, isProjectile});
  const total = Object.values(parts || {}).reduce((a, b) => a + b, 0);
  if (!total) return 1 + curseDamageTakenIncreased(s, e, {isProjectile});
  let mult = 0;
  for (const [type, amount] of Object.entries(parts))
    mult += (amount / total)
      * (1 + curseDamageTakenIncreased(s, e, {type, isProjectile}));
  return mult;
}

// Flat added damage taken per hit, pre-mitigation average of the shared
// min/max endpoint resolution: Poacher's Mark physical (30-45 at level
// 20), Despair chaos. Also Poacher's -20% physical damage reduction.
export function curseFlatPhysicalTaken(s, e) {
  const c = activeCurse(s, e, 'pob-poachers-mark');
  if (!c) return 0;
  const range = flatTakenRange('pob-poachers-mark', c.level,
    'minimum_added_physical_damage_taken',
    'maximum_added_physical_damage_taken');
  return (range.min + range.max) / 2 * c.scale;
}
export function curseFlatChaosTaken(s, e) {
  const c = activeCurse(s, e, 'mechanic-curse-abyss');
  if (!c) return 0;
  const range = flatTakenRange('mechanic-curse-abyss', c.level,
    'minimum_added_chaos_damage_taken', 'maximum_added_chaos_damage_taken');
  return (range.min + range.max) / 2 * c.scale;
}
export function cursePhysicalReductionLess(s, e) {
  return -val(s, e, 'pob-poachers-mark', 'base_additional_physical_damage_reduction_%') / 100;
}

// Enfeeble: enemy damage less (rare/unique row for rare/unique enemies,
// on top of the hex rarity penalty already in scale), reduced accuracy.
// Punishment debilitates the enemy when it hits (10% less damage, 20%
// reduced action speed). Malignant Madness adds 10% less damage.
export function curseEnemyDamageLess(s, e) {
  const c = activeCurse(s, e, 'pob-enfeeble');
  const key = isRareOrUnique(e)
    ? 'enfeeble_damage_+%_vs_rare_or_unique_final' : 'enfeeble_damage_+%_final';
  const enfeeble = c ? Math.min(0.9, -(c.values[key] || 0) * c.scale / 100) : 0;
  const debilitated = e?.debilitateUntil > s.elapsed ? 0.9 : 1;
  return 1 - (1 - enfeeble) * debilitated * (e?.malignantMadness ? 0.9 : 1);
}
export function curseEnemyAccuracyReduced(s, e) {
  return Math.max(0, -val(s, e, 'pob-enfeeble', 'accuracy_rating_+%') / 100);
}
// Temporal Chains: action speed less (rare/unique row), capped at 75%.
// Other effects on the cursed enemy expire slower (40% base in 3.19,
// scaled by curse effect, capped at 75% slower).
export function curseActionSpeedLess(s, e) {
  const c = activeCurse(s, e, 'mechanic-curse-chains');
  const key = isRareOrUnique(e)
    ? 'temporal_chains_action_speed_+%_vs_rare_or_unique_final'
    : 'temporal_chains_action_speed_+%_final';
  const chains = c ? Math.min(0.75, -(c.values[key] || 0) * c.scale / 100) : 0;
  const debilitated = e?.debilitateUntil > s.elapsed ? 0.8 : 1;
  return 1 - (1 - chains) * debilitated * (e?.malignantMadness ? 0.9 : 1);
}
export function curseExpirySlow(s, e) {
  const c = activeCurse(s, e, 'mechanic-curse-chains');
  if (!c) return 0;
  return Math.min(0.75,
    -(c.constants['buff_time_passed_+%_other_than_temporal_chains'] || 0)
    * c.scale / 100);
}
// Enemy buff/debuff timers stored as absolute `until` timestamps.
// Temporal Chains makes other effects on the cursed enemy expire
// slower: each tick pushes live timers out by dt * slow. Ability
// cooldowns (cooldownUntil/guardCooldownUntil) are not effects and
// are excluded; Temporal Chains itself is excluded by name below.
const ENEMY_EFFECT_UNTIL_FIELDS = [
  'blindUntil','hinderedUntil','maimUntil','intimidateUntil',
  'ashUntil','infernalAshUntil','debilitateUntil','brittleUntil',
  'scorchUntil','sappedUntil','unnerveUntil','exposedUntil',
  'minionExposedUntil','crushedUntil','bearTrapUntil','vineUntil',
  'fleeUntil','tauntUntil','warcryTauntUntil','convertedUntil',
  'smokeCloudUntil','gruthkulSlowUntil','overpoweredUntil',
  'minionPreyUntil','minionDebuffUntil','traumaUntil','malachaiUntil',
  'shadeFormUntil','onslaughtUntil','innervatedUntil','phasingUntil',
  'consecratedGroundUntil','blessingUntil','inspirationUntil',
  'bloodChargesUntil','arcaneSurgeUntil','chaoticMightUntil',
  'lifetapUntil','disgorgeUntil','catUntil','avianUntil',
];
export function extendEnemyEffectTimers(s, e, dt) {
  const slow = curseExpirySlow(s, e);
  if (!(slow > 0) || !(dt > 0)) return 0;
  const push = dt * slow;
  for (const field of ENEMY_EFFECT_UNTIL_FIELDS)
    if (e[field] > s.elapsed) e[field] += push;
  // Other curses on the enemy (hexes and item curses; marks persist)
  // also expire slower. Temporal Chains does not extend itself.
  for (const [id, entry] of Object.entries(e.curseGems || {})) {
    if (id === 'mechanic-curse-chains') continue;
    if (Number.isFinite(entry.until) && entry.until > s.elapsed)
      entry.until += push;
  }
  return slow;
}
// Punishment: debilitate duration when the cursed enemy hits (2s base,
// +0.05s per quality point); overkill damage reflected to nearby
// allies as a fraction (pack pool in the idle model).
export function punishmentDebilitateSeconds(s, e) {
  const c = activeCurse(s, e, 'pob-punishment');
  if (!c) return 0;
  return ((c.constants['debilitate_self_for_x_milliseconds_on_hit'] || 2000)
    + 50 * c.quality) / 1000;
}
export function punishmentOverkillReflect(s, e) {
  return val(s, e, 'pob-punishment',
    'punishment_reflect_%_overkill_damage_to_nearby_allies_on_death') / 100;
}
// Vulnerability: damaging ailments deal damage faster against the
// cursed enemy. Settled dynamically in the DoT tick (engine): while
// the curse is active bleed/poison/ignite tick at (1 + faster) rate
// and expire (1 + faster) as fast, so total damage is unchanged and
// ailments inflicted before the curse (or by minions) also speed up.
export function curseAilmentFaster(s, e) {
  return val(s, e, 'pob-vulnerability',
    'enemy_damaging_ailments_deal_damage_+%_faster_against_self') / 100;
}
// Ailment chance granted against cursed enemies: Flammability/Frostbite/
// Conductivity 25% ignite/freeze/shock chance (scaled by curse effect),
// Vulnerability bleed chance on attack hits (20% + 0.5%/quality).
export function curseAilmentChance(s, e) {
  const single = (id, key) => {
    const c = activeCurse(s, e, id);
    return c ? (c.constants[key] || 0) * c.scale / 100 : 0;
  };
  const vuln = activeCurse(s, e, 'pob-vulnerability');
  return {
    ignite: single('pob-flammability', 'chance_to_be_ignited_%'),
    freeze: single('pob-frostbite', 'chance_to_be_frozen_%'),
    shock: single('pob-conductivity', 'chance_to_be_shocked_%'),
    bleed: vuln ? ((vuln.constants['receive_bleeding_chance_%_when_hit_by_attack'] || 0)
      + (qualityStats('pob-vulnerability')['receive_bleeding_chance_%_when_hit_by_attack'] || 0)
      * vuln.quality) * vuln.scale / 100 : 0,
  };
}
// Assassin's Mark: additional crit chance (flat, in crit-chance points) and
// crit multiplier against the marked enemy.
export function curseCritBonus(s, e) {
  const c = activeCurse(s, e, 'pob-assassins-mark');
  if (!c) return {chance:0, multi:0};
  return {
    chance: (c.constants.enemy_additional_critical_strike_chance_against_self || 0) / 10000 * c.scale,
    multi: (c.values.enemy_additional_critical_strike_multiplier_against_self || 0) / 100 * c.scale,
  };
}
// Sniper's Mark split count (3-4 additional targets by level in 3.19,
// scaled by curse effect, rounded down).
export function sniperSplitCount(s, e) {
  const c = activeCurse(s, e, 'pob-snipers-mark');
  if (!c) return 0;
  return Math.floor((c.values['projectiles_hitting_self_split_into_x'] || 0)
    * c.scale);
}
// On-hit gains: Poacher's (life/mana per attack hit), Warlord's leech
// rates, mark quality charge-on-hit chances (0.25% per quality point),
// Warlord's stun riders (double stun duration chance, rage on stun).
export function curseOnHitGains(s, e) {
  const poacher = activeCurse(s, e, 'pob-poachers-mark');
  const warlord = activeCurse(s, e, 'pob-warlords-mark');
  const assassin = activeCurse(s, e, 'pob-assassins-mark');
  const chargeChance = (c, key) => c
    ? (qualityStats(c.id ?? '')[key] || 0.25) * c.quality * c.scale / 100 : 0;
  return {
    life: poacher ? (poacher.values.life_granted_when_hit_by_attacks || 0) * poacher.scale : 0,
    mana: poacher ? (poacher.values.mana_granted_when_hit_by_attacks || 0) * poacher.scale : 0,
    lifeLeech: warlord ? (warlord.values.life_leech_on_any_damage_when_hit_by_attack_permyriad || 0) / 10000 * warlord.scale : 0,
    manaLeech: warlord ? (warlord.values.mana_leech_on_any_damage_when_hit_by_attack_permyriad || 0) / 10000 * warlord.scale : 0,
    frenzyChargeChance: chargeChance(poacher,
      'grant_attacker_frenzy_charge_when_hit_%_chance'),
    enduranceChargeChance: chargeChance(warlord,
      'grant_attacker_endurance_charge_when_hit_%_chance'),
    powerChargeChance: chargeChance(assassin,
      'grant_attacker_power_charge_when_hit_%_chance'),
    doubleStunChance: warlord
      ? (warlord.values['enemy_chance_to_double_stun_duration_%_vs_self'] || 0)
        * warlord.scale / 100 : 0,
    // 3.19: 20 Rage regenerated over 1 second when stunned, scaled
    // by mark effect (not an instant grant).
    rageRegenOnStun: warlord
      ? (warlord.constants.enemy_rage_regeneration_on_stun || 0)
        * warlord.scale : 0,
  };
}
// On-kill gains from marks. Charge grants are 100% base chance
// constants scaled by mark effect (Mark On Hit's reduced effect
// lowers them below 100%; increased effect caps at 100%).
export function curseOnKillGains(s, e) {
  const assassin = activeCurse(s, e, 'pob-assassins-mark');
  const chance = (c, key) => c
    ? Math.min(1, (c.constants[key] || 0) * c.scale / 100) : 0;
  return {
    life: assassin ? (assassin.values.life_granted_when_killed || 0) * assassin.scale : 0,
    mana: assassin ? (assassin.values.mana_granted_when_killed || 0) * assassin.scale : 0,
    powerChargeChance: chance(assassin,
      'chance_to_grant_power_charge_on_death_%'),
    frenzyChargeChance: chance(activeCurse(s, e, 'pob-poachers-mark'),
      'chance_to_grant_frenzy_charge_on_death_%'),
    enduranceChargeChance: chance(activeCurse(s, e, 'pob-warlords-mark'),
      'chance_to_grant_endurance_charge_on_death_%'),
  };
}
// Alchemist's Mark ground (single-target model: ground applies to the marked
// enemy directly). Ignites/poisons inflicted on the marked enemy create
// burning/caustic ground dealing a percentage of the ailment's damage per
// second for the ground duration; hits grant flask charges once per 3s.
export function alchemistGround(s, e) {
  const c = activeCurse(s, e, 'pob-alchemists-mark');
  if (!c) return null;
  return {
    burningPct: (c.values['alchemists_mark_igniter_creates_burning_ground_%_ignite_damage'] || 0) * c.scale,
    causticPct: (c.values['alchemists_mark_poisoner_creates_caustic_ground_%_poison_damage'] || 0) * c.scale,
    duration: (c.constants.base_skill_effect_duration || 4000) / 1000,
    flaskCharges: c.constants['alchemists_mark_grant_attacker_x_flask_charges_when_hit_once_per_3s'] || 0,
  };
}
