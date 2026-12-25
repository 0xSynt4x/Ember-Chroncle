// Original PoE curse gems (hexes + marks): socketed curse gems auto-cast on
// the current enemy. Values come from GEM_LEVEL_DATA level rows / constant
// stats; nothing here invents numbers. Hex limit is 1 (+additionalCurse from
// ascendancy/items), mark limit is 1. Hex effect is halved against bosses
// (existing project rule, marks unaffected).
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {equippedGemGroups} from './gem-loadout.mjs';
import {resolveGemLevel} from './gem-levels.mjs';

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

// Socketed curse gems with their link mode: blasphemy (aura), hextouch /
// mark-on-hit (apply on hit), or plain self-cast.
export function equippedCurseGems(s, stats) {
  const out = [];
  for (const group of equippedGemGroups(s)) {
    const supportIds = group.supports.map(m => m.definition?.id);
    for (const member of group.active) {
      const id = member.definition?.id;
      if (!isCurseGem(id) || !member.instance) continue;
      const mode = supportIds.some(x => x?.includes('blasphemy')) ? 'blasphemy'
        : supportIds.some(x => x === 'pob-support-hextouch' || x === 'pob-support-awakened-hextouch') ? 'hextouch'
        : supportIds.includes('pob-support-mark-on-hit') ? 'mark-on-hit'
        : 'self-cast';
      const level = resolveGemLevel(id, member.instance.level, stats, true).level;
      out.push({id, kind:CURSE_GEMS[id].kind, mode, level,
        quality:member.instance.quality + (member.qualityBonus || 0),
        instanceId:member.instance.id});
    }
  }
  return out;
}

export function curseLimits(stats) {
  return {hex: Math.max(0, 1 + Math.floor(stats?.additionalCurse || 0)), mark: 1};
}

function effectScale(gem, stats, enemy) {
  let scale = 1 + (stats?.curseEffectPct || 0);
  if (gem.mode === 'blasphemy') scale *= 0.75; // -25% final (constantStats)
  if (gem.mode === 'mark-on-hit') scale *= 0.7; // -30% curse effect (level row)
  if (stats?.hexMaster && gem.kind === 'hex') scale *= 0.8;
  if (enemy?.isBoss && gem.kind === 'hex') scale *= 0.5;
  // Quality: Despair/Alchemist's Mark grant curse effect per quality point.
  const q = qualityStats(gem.id);
  scale *= 1 + ((q['curse_effect_+%'] || q['mark_skills_curse_effect_+%'] || 0) * gem.quality) / 100;
  return scale;
}

function durationOf(gem, stats) {
  const base = rowValues(gem.id, gem.level).base_skill_effect_duration
    ?? constants(gem.id).base_skill_effect_duration;
  // Marks carry no duration row in PoB data; they persist on the enemy
  // until replaced or the enemy dies.
  if (!base) return Infinity;
  const q = qualityStats(gem.id)['base_curse_duration_+%'] || 0;
  return (base / 1000) * (1 + (stats?.curseDurationPct || 0) + q * gem.quality / 100);
}

// Apply/refresh socketed curses on the current enemy. trigger: 'tick' casts
// self-cast + blasphemy curses (paying mana for self-cast), 'hit' applies
// hextouch / mark-on-hit curses. Returns ids applied.
export function applyCurseGems(s, stats, trigger = 'tick') {
  const e = s.enemy;
  if (!e || e.hp <= 0) return [];
  const gems = equippedCurseGems(s, stats);
  if (!gems.length) return [];
  e.curseGems ??= {};
  const limits = curseLimits(stats);
  const applied = [];
  const counts = {hex:0, mark:0};
  for (const gem of gems) {
    const want = trigger === 'hit'
      ? (gem.mode === 'hextouch' || gem.mode === 'mark-on-hit')
      : (gem.mode === 'self-cast' || gem.mode === 'blasphemy');
    const existing = e.curseGems[gem.id];
    const active = existing && existing.until > s.elapsed;
    if (counts[gem.kind] >= limits[gem.kind]) {
      if (active && !want) { /* keep counting the occupying curse */ counts[gem.kind]++; }
      continue;
    }
    if (!want && !active) continue;
    counts[gem.kind]++;
    if (!want) continue;
    if (active && existing.level === gem.level) continue;
    if (gem.mode === 'self-cast') {
      const cost = GEM_LEVEL_DATA[gem.id]?.manaCosts?.[gem.level - 1] ?? 0;
      if ((s.mana ?? 0) < cost) continue;
      s.mana -= cost;
    }
    e.curseGems[gem.id] = {until: s.elapsed + durationOf(gem, stats),
      level: gem.level, quality: gem.quality, scale: effectScale(gem, stats, e)};
    applied.push(gem.id);
  }
  // Drop curses whose gem was unsocketed or that exceed the limit.
  const keep = new Set(gems.map(g => g.id));
  for (const id of Object.keys(e.curseGems)) {
    if (!keep.has(id) || e.curseGems[id].until <= s.elapsed) delete e.curseGems[id];
  }
  return applied;
}

export function activeCurse(s, e, id) {
  const entry = e?.curseGems?.[id];
  if (!entry || entry.until <= s.elapsed) return null;
  return {...entry, values: rowValues(id, entry.level), constants: constants(id)};
}
const val = (s, e, id, key) => {
  const c = activeCurse(s, e, id);
  return c ? (c.values[key] ?? c.constants[key] ?? 0) * c.scale : 0;
};

// Resistance reduction in percentage points (positive = lowered).
export function curseResistReduction(s, e, type) {
  let total = 0;
  if (type === 'fire' || type === 'cold' || type === 'lightning') {
    total += -val(s, e, 'mechanic-curse-frailty', 'base_resist_all_elements_%');
    const single = {fire:'pob-flammability', cold:'pob-frostbite', lightning:'pob-conductivity'}[type];
    const key = `base_${type}_damage_resistance_%`;
    total += -val(s, e, single, key);
  }
  if (type === 'chaos') total += -val(s, e, 'mechanic-curse-abyss', 'base_chaos_damage_resistance_%');
  return total / 100;
}

// Multiplier on damage the enemy takes. parts/kind describe the hit; DoT
// kinds pass kind and dotType.
export function curseDamageTakenMultiplier(s, e, {parts, kind, dotType, isProjectile} = {}) {
  if (!e?.curseGems) return 1;
  let mult = 1;
  const physTaken = val(s, e, 'pob-vulnerability', 'physical_damage_taken_+%') / 100;
  if (physTaken) {
    if (kind) { if ((dotType ?? 'physical') === 'physical') mult *= 1 + physTaken; }
    else if (parts) {
      const total = Object.values(parts).reduce((a, b) => a + b, 0);
      if (total > 0) mult *= 1 + physTaken * ((parts.physical || 0) / total);
    }
  }
  const lowLife = val(s, e, 'pob-punishment', 'damage_taken_+%_on_low_life') / 100;
  if (lowLife && e.hp <= e.maxHp * 0.5) mult *= 1 + lowLife;
  if (isProjectile && !kind) {
    const q = activeCurse(s, e, 'pob-snipers-mark');
    if (q) mult *= 1 + (q.values['projectile_damage_taken_+%'] +
      (qualityStats('pob-snipers-mark')['projectile_damage_taken_+%'] || 0) * q.quality) * q.scale / 100;
  }
  return mult;
}

// Flat added physical damage taken per hit (Poacher's Mark), pre-mitigation
// average of the min/max rows; also its -20% physical damage reduction.
export function curseFlatPhysicalTaken(s, e) {
  const c = activeCurse(s, e, 'pob-poachers-mark');
  if (!c) return 0;
  return ((c.values.minimum_added_physical_damage_taken || 0) +
    (c.values.maximum_added_physical_damage_taken || 0)) / 2 * c.scale;
}
export function cursePhysicalReductionLess(s, e) {
  return -val(s, e, 'pob-poachers-mark', 'base_additional_physical_damage_reduction_%') / 100;
}

// Enfeeble: enemy damage less (rare/unique row for bosses), accuracy less.
export function curseEnemyDamageLess(s, e) {
  const c = activeCurse(s, e, 'pob-enfeeble');
  if (!c) return 0;
  const key = e.isBoss ? 'enfeeble_damage_+%_vs_rare_or_unique_final' : 'enfeeble_damage_+%_final';
  return Math.min(0.9, -(c.values[key] || 0) * c.scale / 100);
}
// Temporal Chains: action speed less (rare/unique row for bosses).
export function curseActionSpeedLess(s, e) {
  const c = activeCurse(s, e, 'mechanic-curse-chains');
  if (!c) return 0;
  const key = e.isBoss ? 'temporal_chains_action_speed_+%_vs_rare_or_unique_final'
    : 'temporal_chains_action_speed_+%_final';
  return Math.min(0.75, -(c.values[key] || 0) * c.scale / 100);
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
// On-hit gains: Poacher's (life/mana per attack hit), Warlord's leech rates.
export function curseOnHitGains(s, e) {
  const poacher = activeCurse(s, e, 'pob-poachers-mark');
  const warlord = activeCurse(s, e, 'pob-warlords-mark');
  return {
    life: poacher ? (poacher.values.life_granted_when_hit_by_attacks || 0) * poacher.scale : 0,
    mana: poacher ? (poacher.values.mana_granted_when_hit_by_attacks || 0) * poacher.scale : 0,
    lifeLeech: warlord ? (warlord.values.life_leech_on_any_damage_when_hit_by_attack_permyriad || 0) / 10000 * warlord.scale : 0,
    manaLeech: warlord ? (warlord.values.mana_leech_on_any_damage_when_hit_by_attack_permyriad || 0) / 10000 * warlord.scale : 0,
  };
}
// On-kill gains from marks.
export function curseOnKillGains(s, e) {
  const assassin = activeCurse(s, e, 'pob-assassins-mark');
  return {
    life: assassin ? (assassin.values.life_granted_when_killed || 0) * assassin.scale : 0,
    mana: assassin ? (assassin.values.mana_granted_when_killed || 0) * assassin.scale : 0,
    powerCharge: !!assassin,
    frenzyCharge: !!activeCurse(s, e, 'pob-poachers-mark'),
    enduranceCharge: !!activeCurse(s, e, 'pob-warlords-mark'),
  };
}
// Ailment chance granted against cursed enemies (Flammability etc. 25%,
// Vulnerability bleed 25% on attack hit).
export function curseAilmentChance(s, e, ailment) {
  const map = {ignite:['pob-flammability','chance_to_be_ignited_%'],
    freeze:['pob-frostbite','chance_to_be_frozen_%'],
    shock:['pob-conductivity','chance_to_be_shocked_%'],
    bleed:['pob-vulnerability','receive_bleeding_chance_%_when_hit_by_attack']};
  const entry = map[ailment];
  return entry ? val(s, e, entry[0], entry[1]) / 100 : 0;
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
