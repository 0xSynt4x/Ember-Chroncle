// Enemy target selection for the single-enemy encounter model.
//
// Original (PoE) behaviour this mirrors:
// - Taunt is a 3 second debuff: the enemy may only consider the taunt
//   source as a target. It expires immediately when the source dies or
//   expires, and when several sources taunt the same enemy the first
//   taunt applied keeps aggro (later taunts do not overwrite it; the
//   holder may refresh its own taunt). Decoy Totem, warcries and
//   minion taunt-on-hit (e.g. Meat Shield) all feed this one slot.
// - Without a taunt, PoE enemies pick targets by proximity/aggro rather
//   than an MMO threat table. The idle encounter has no positions, so
//   proximity is represented by a per-kind base weight (melee minions
//   stand closest, then totems, the player is the default focus) and
//   damage dealt adds threat on top. Each enemy swing targets the
//   highest base weight + accumulated threat, ties going to the
//   nearest candidate (candidate order).
//
// Threat is stored on the enemy as plain data so it survives save/load:
//   enemy.threat = {player, units: {unitId: threat},
//                   totems: {deploymentId: threat},
//                   taunt: {kind, id, until} | null}
// enemy.tauntUntil mirrors taunt.until for existing UI/save readers.

export const TAUNT_DURATION = 3;

// Base weights: the player is the default focus; allies only draw a
// share of swings unless they deal the damage or taunt. Meat Shield's
// defensive stance multiplies its minions' base weight (see engine).
export const BASE_WEIGHTS = Object.freeze({
  player: 3,
  minionMelee: 0.45,
  minion: 0.25,
  totem: 0.4,
});
export const DEFENSIVE_WEIGHT_MULTIPLIER = 8;

// Dealing damage equal to the enemy's whole life bar adds this much
// threat, split by who dealt it; threat decays with this half-life so
// early damage does not lock targeting for the whole fight.
export const THREAT_PER_LIFE_BAR = 12;
export const THREAT_HALF_LIFE = 10;
export const THREAT_CAP = 12;

const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validThreatValue = value => Number.isFinite(value) && value >= 0 && value <= THREAT_CAP;
const validId = value => Number.isSafeInteger(value) && value > 0;

export function newThreat() {
  return {player: 0, units: {}, totems: {}, taunt: null};
}

export function validateThreat(threat) {
  if (threat === undefined) return true;
  if (!isRecord(threat) || !validThreatValue(threat.player) ||
    !isRecord(threat.units) || !isRecord(threat.totems)) return false;
  for (const table of [threat.units, threat.totems]) {
    for (const [id, value] of Object.entries(table)) {
      if (!validId(Number(id)) || String(Number(id)) !== id || !validThreatValue(value)) return false;
    }
  }
  const taunt = threat.taunt;
  if (taunt === null) return true;
  return isRecord(taunt) && ['player', 'minion', 'totem'].includes(taunt.kind) &&
    (taunt.kind === 'player' ? taunt.id === null : validId(taunt.id)) &&
    Number.isFinite(taunt.until) && taunt.until >= 0;
}

export function ensureThreat(enemy) {
  if (!enemy.threat || !validateThreat(enemy.threat)) enemy.threat = newThreat();
  return enemy.threat;
}

function threatTable(threat, target) {
  return target.kind === 'minion' ? threat.units
    : target.kind === 'totem' ? threat.totems : null;
}

export function threatOf(enemy, target) {
  const threat = enemy?.threat;
  if (!threat) return 0;
  if (target.kind === 'player') return threat.player || 0;
  return threatTable(threat, target)?.[target.id] || 0;
}

// Damage generates threat for whoever dealt it, scaled by the enemy's
// life bar so the numbers stay comparable across zones.
export function addDamageThreat(enemy, target, damage) {
  if (!enemy || !Number.isFinite(damage) || damage <= 0) return;
  const threat = ensureThreat(enemy);
  const gain = damage / Math.max(1, enemy.maxHp || 1) * THREAT_PER_LIFE_BAR;
  if (target.kind === 'player') {
    threat.player = Math.min(THREAT_CAP, threat.player + gain);
    return;
  }
  const table = threatTable(threat, target);
  if (!table || !validId(target.id)) return;
  table[target.id] = Math.min(THREAT_CAP, (table[target.id] || 0) + gain);
}

export function decayThreat(enemy, dt) {
  const threat = enemy?.threat;
  if (!threat || !(dt > 0)) return;
  const factor = Math.pow(0.5, dt / THREAT_HALF_LIFE);
  threat.player *= factor;
  for (const table of [threat.units, threat.totems]) {
    for (const id of Object.keys(table)) {
      table[id] *= factor;
      if (table[id] < 1e-6) delete table[id];
    }
  }
}

const sameTarget = (left, right) => left?.kind === right?.kind && left?.id === right?.id;

// First taunt wins: a different source cannot overwrite a live taunt,
// the holder refreshes its own. Returns true when this source holds it.
export function applyTaunt(enemy, target, now, duration = TAUNT_DURATION) {
  if (!enemy || !(duration > 0)) return false;
  const threat = ensureThreat(enemy);
  const current = threat.taunt;
  if (current && current.until > now && !sameTarget(current, target)) return false;
  threat.taunt = {kind: target.kind, id: target.kind === 'player' ? null : target.id,
    until: now + duration};
  enemy.tauntUntil = threat.taunt.until;
  return true;
}

export function clearTaunt(enemy, target = null) {
  const threat = enemy?.threat;
  if (!threat?.taunt) return;
  if (target && !sameTarget(threat.taunt, target)) return;
  threat.taunt = null;
  if (enemy.tauntUntil !== undefined) enemy.tauntUntil = 0;
}

export function liveTaunt(enemy, now) {
  const taunt = enemy?.threat?.taunt;
  if (!taunt) return null;
  // enemy.tauntUntil mirrors taunt.until; an external write below the
  // mirror (legacy expiry) ends the taunt early.
  if (taunt.until <= now || (enemy.tauntUntil !== undefined &&
      enemy.tauntUntil < taunt.until && enemy.tauntUntil <= now)) {
    clearTaunt(enemy);
    return null;
  }
  return taunt;
}

// candidates: [{kind, id, baseWeight}] ordered nearest first, player
// last. A live taunt whose source is still a candidate forces that
// target; a taunt whose source is gone (dead/expired) is dropped,
// matching the original. Otherwise the highest base weight + threat
// wins; ties keep the nearer candidate.
export function chooseEnemyTarget(enemy, candidates, now) {
  const taunt = liveTaunt(enemy, now);
  if (taunt) {
    const forced = candidates.find(candidate => sameTarget(candidate, taunt));
    if (forced) return forced;
    clearTaunt(enemy);
  }
  let best = candidates[0];
  let bestWeight = -Infinity;
  for (const candidate of candidates) {
    const weight = Math.max(0, candidate.baseWeight || 0) + threatOf(enemy, candidate);
    if (weight > bestWeight) {
      best = candidate;
      bestWeight = weight;
    }
  }
  return best;
}
