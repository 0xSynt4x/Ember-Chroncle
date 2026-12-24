import {hasEldritchRage} from '../items/pob-eldritch.mjs';

// PoB 3.29, Data/Misc.lua and the reminders on passives 1354 and 53840.
const BASE_CAP = 30;
const GAIN_INTERVAL = .5;
const LOSS_DELAY = 2;
const LOSS_PER_SECOND = 10;

export function newRage() {
  return {value:0, lastGain:null, lossProgress:0};
}

export function applyRageStats(s, stats, skill) {
  const attack = skill.tags.includes('攻击') && !skill.tags.includes('召唤');
  const melee = stats.rageOnMeleeHit || 0;
  const onAttack = (stats.rageOnAttackHit || 0) + (stats.rageOnAxeHit || 0);
  stats.rageOnHit = attack ? onAttack + (skill.tags.includes('近战') ? melee : 0) : 0;
  stats.rageOnCounter = melee + onAttack + (stats.rageOnRetaliationHit || 0);
  const counterEnabled = s.utility.retaliation !== 'off';
  stats.rageEnabled = Boolean(stats.rageOnHit || stats.rageWhenHit ||
    (stats.rageOnCounter && counterEnabled) ||
    (s.rage?.value && (attack || counterEnabled) && hasEldritchRage(s)));
  stats.rageCap = BASE_CAP + (stats.maxRage || 0);
  stats.rage = stats.rageEnabled ? Math.min(s.rage?.value || 0, stats.rageCap) : 0;
  stats.rageAttackMore = stats.rage / 100;
  if (stats.armorPerRage) stats.armorPct += stats.armorPerRage * stats.rage;
}

export function syncRage(s, stats) {
  if (!stats.rageEnabled) {
    if (s.rage.value) s.rage = newRage();
  } else {
    s.rage.value = Math.min(s.rage.value, stats.rageCap);
  }
}

export function fillRage(s, stats) {
  if (stats.rageEnabled) s.rage = {value:stats.rageCap, lastGain:s.elapsed, lossProgress:0};
}

export function rageEvent(s, stats, event) {
  if (!stats.rageEnabled) return;
  const rage = s.rage;
  if (event === 'taken') rage.lossProgress = 0;
  const gain = event === 'hit' ? stats.rageOnHit
    : event === 'retaliation' ? stats.rageOnCounter : stats.rageWhenHit;
  if (!gain || (rage.lastGain !== null && s.elapsed - rage.lastGain < GAIN_INTERVAL)) return;
  rage.value = Math.min(stats.rageCap, rage.value + gain);
  // Eligible hits at the cap keep the current stacks alive.
  rage.lastGain = s.elapsed;
  rage.lossProgress = 0;
}

export function tickRage(s, stats) {
  const rage = s.rage;
  if (!rage.value) return;
  const heldSince = Math.max(rage.lastGain, s.recent.hitTaken ?? 0);
  if (s.elapsed - heldSince <= LOSS_DELAY + (stats.rageLossDelay || 0)) return;
  // One whole point is 4 quarter-second ticks × 100 percentage points.
  // Keeping the remainder as an integer avoids drift across saves and fast-forward.
  const rate = Math.max(0, 100 - Math.round((stats.slowerRageLoss || 0) * 100));
  rage.lossProgress += LOSS_PER_SECOND * rate;
  rage.value -= Math.floor(rage.lossProgress / 400);
  rage.lossProgress %= 400;
  if (rage.value <= 0) s.rage = newRage();
}

export function validateRage(s, stats) {
  const rage = s.rage;
  if (!rage || !Number.isInteger(rage.value) || rage.value < 0 || rage.value > stats.rageCap ||
      !Number.isInteger(rage.lossProgress) || rage.lossProgress < 0 || rage.lossProgress >= 400 ||
      (rage.value === 0 ? rage.lastGain !== null || rage.lossProgress !== 0
        : !stats.rageEnabled || !Number.isFinite(rage.lastGain) || rage.lastGain < 0 ||
          rage.lastGain > s.elapsed || !Number.isInteger(rage.lastGain * 4))) {
    throw Error('怒火层数、获得时间或衰减进度无效。');
  }
}
