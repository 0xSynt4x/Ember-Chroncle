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
  const weaponType = s.equipment?.weapon?.weaponType;
  const onAttack = (stats.rageOnAttackHit || 0) + (stats.rageOnAxeHit || 0)
    + ((weaponType === 'axe' || weaponType === 'sword')
      ? (stats.rageOnAxeSwordHit || 0) : 0);
  stats.rageOnHit = attack ? onAttack + (skill.tags.includes('近战') ? melee : 0) : 0;
  if (attack && skill.tags.includes('反击')) stats.rageOnHit += stats.rageOnRetaliationHit || 0;
  stats.rageEnabled = Boolean(stats.rageOnHit || stats.rageWhenHit ||
    stats.rageRegenPerSecond || stats.ragePer200Mana ||
    stats.vaalAttackRageCost ||
    (s.rage?.value && attack && hasEldritchRage(s)));
  stats.rageCap = BASE_CAP + (stats.maxRage || 0);
  if (stats.maxRageHalved) stats.rageCap = Math.floor(stats.rageCap / 2);
  stats.rage = stats.rageEnabled ? Math.min(s.rage?.value || 0, stats.rageCap) : 0;
  // Ravenous Passion: rage grants spell damage instead of attack damage.
  if (stats.rageSpell) {
    stats.rageAttackMore = 0;
    if (skill.tags.includes('法术') && !skill.tags.includes('召唤'))
      stats.moreDamagePct = (stats.moreDamagePct || 0) + stats.rage / 100;
  } else stats.rageAttackMore = stats.rage / 100;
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

// Hateforge: no rage gain while any Vaal skill is in soul gain
// prevention (gem runtime tracks the remaining prevention per gem).
function rageGainBlocked(s, stats) {
  return Boolean(stats.cannotGainRageDuringSoulPrevention) &&
    Object.values(s.gemRuntime ?? {}).some(runtime =>
      runtime?.soulPreventionRemaining > 0);
}

export function rageEvent(s, stats, event) {
  if (!stats.rageEnabled || rageGainBlocked(s, stats)) return;
  const rage = s.rage;
  if (event === 'taken') rage.lossProgress = 0;
  const gain = event === 'hit' ? stats.rageOnHit : stats.rageWhenHit;
  if (!gain || (rage.lastGain !== null && s.elapsed - rage.lastGain < GAIN_INTERVAL)) return;
  rage.value = Math.min(stats.rageCap, rage.value + gain);
  // Eligible hits at the cap keep the current stacks alive.
  rage.lastGain = s.elapsed;
  rage.lossProgress = 0;
}

export function tickRage(s, stats) {
  const rage = s.rage;
  // Flat rage gain/loss per second (Kaom's Spirit / The Caged Mammoth),
  // settled in the same quarter-second progress units as decay.
  if (stats.rageRegenPerSecond && stats.rageEnabled &&
      !rageGainBlocked(s, stats)) {
    rage.lossProgress -= Math.round(stats.rageRegenPerSecond * 100);
    while (rage.lossProgress <= -400 && rage.value < stats.rageCap) {
      rage.value++; rage.lossProgress += 400; rage.lastGain = s.elapsed;
    }
    if (rage.lossProgress < -400) rage.lossProgress = -400;
  }
  if (stats.rageLossPerSecond && rage.value) {
    rage.lossProgress += Math.round(stats.rageLossPerSecond * 100);
    rage.value -= Math.floor(rage.lossProgress / 400);
    rage.lossProgress %= 400;
    if (rage.value <= 0) { s.rage = newRage(); return; }
  }
  if (!rage.value) return;
  // Kaom's Spirit: taking hits does not delay inherent rage loss.
  const heldSince = stats.rageLossNotDelayed ? rage.lastGain
    : Math.max(rage.lastGain, s.recent.hitTaken ?? 0);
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
