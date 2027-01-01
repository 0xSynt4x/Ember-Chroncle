import {hasEldritchRage} from '../items/pob-eldritch.mjs';
import {gemSourceValue} from '../skills/gem-source.mjs';

// PoE 3.19 rage (user decision 2026-12-29, rolled back from the 3.25
// rules): base cap 50; each Rage grants 1% increased attack damage,
// 0.5% increased attack speed and 0.2% increased movement speed; lose
// 1 Rage every 0.5s after not gaining Rage or being hit recently (4s).
// Rage-on-hit sources are independent and do not share cooldowns.
const BASE_CAP = 50;
const LOSS_DELAY = 4;
const LOSS_PER_SECOND = 2;
// Per-source gain cooldowns (seconds) as worded/hidden in 3.19:
// Crave the Slaughter 0.3, Axe Mastery 1, eldritch glove implicit
// 0.7 (0.6 unique presence / 0.4 pinnacle presence, folded into the
// eldritch channel value by pob-eldritch), melee-hit uniques none.
const GAIN_COOLDOWNS = {attack:.3, axeSword:1, eldritch:.7, melee:0, axe:0, taken:0};

export function newRage() {
  return {value:0, lastGain:null, lossProgress:0, gainAt:{}};
}

export function applyRageStats(s, stats, skill) {
  const attack = skill.tags.includes('攻击') && !skill.tags.includes('召唤');
  const weaponType = s.equipment?.weapon?.weaponType;
  stats.rageGainChannels = attack ? {
    attack: stats.rageOnAttackHit || 0,
    eldritch: stats.rageOnAttackHitEldritch || 0,
    axe: stats.rageOnAxeHit || 0,
    axeSword: (weaponType === 'axe' || weaponType === 'sword')
      ? (stats.rageOnAxeSwordHit || 0) : 0,
    melee: skill.tags.includes('近战') ? (stats.rageOnMeleeHit || 0) : 0,
  } : {};
  stats.rageOnHit = Object.values(stats.rageGainChannels)
    .reduce((sum, value) => sum + value, 0);
  // Warlord's Mark grants rage regeneration on stun, so socketing it
  // alone enables the rage system (stats.warlordMarkEquipped is set
  // by getStats from the socketed curse gems).
  stats.rageEnabled = Boolean(stats.rageOnHit || stats.rageWhenHit ||
    stats.rageRegenPerSecond || stats.ragePer200Mana ||
    stats.vaalAttackRageCost || stats.warlordMarkEquipped ||
    (s.rage?.value && (s.activeEffects ?? []).some(effect =>
      effect.definitionId === 'pob-berserk' && effect.until > s.elapsed)) ||
    (s.rage?.value && attack && hasEldritchRage(s)));
  stats.rageCap = BASE_CAP + (stats.maxRage || 0);
  if (stats.maxRageHalved) stats.rageCap = Math.floor(stats.rageCap / 2);
  stats.rage = stats.rageEnabled ? Math.min(s.rage?.value || 0, stats.rageCap) : 0;
  // 3.19 inherent effect, scaled by increased Rage Effect and Rite of
  // Ruin's tripled inherent effects.
  const effect = (1 + (stats.rageEffectPct || 0)) *
    (stats.rageEffectTripled ? 3 : 1);
  stats.rageAttackMore = 0;
  if (stats.rageSpell) {
    // Ravenous Passion (post-3.19, sealed): spell damage instead.
    if (skill.tags.includes('法术') && !skill.tags.includes('召唤'))
      stats.spellDamagePct = (stats.spellDamagePct || 0) +
        stats.rage * effect / 100;
  } else if (attack) {
    stats.attackPct = (stats.attackPct || 0) + stats.rage * effect / 100;
  }
  stats.attackSpeed = (stats.attackSpeed || 0) + stats.rage * effect * .005;
  stats.movementSpeed = (stats.movementSpeed || 0) + stats.rage * effect * .002;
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
  if (stats.rageEnabled) s.rage = {value:stats.rageCap, lastGain:s.elapsed, lossProgress:0, gainAt:{}};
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
  rage.gainAt ??= {};
  if (event === 'taken') {
    rage.lossProgress = 0;
    if (!stats.rageWhenHit) return;
    rage.value = Math.min(stats.rageCap, rage.value + stats.rageWhenHit);
    rage.lastGain = s.elapsed;
    return;
  }
  let gained = 0;
  for (const [channel, amount] of Object.entries(stats.rageGainChannels || {})) {
    if (!amount) continue;
    const cooldown = channel === 'eldritch'
      ? (stats.rageEldritchCooldown ?? GAIN_COOLDOWNS.eldritch)
      : GAIN_COOLDOWNS[channel] ?? 0;
    const last = rage.gainAt[channel];
    if (last !== undefined && s.elapsed - last < cooldown) continue;
    rage.gainAt[channel] = s.elapsed;
    gained += amount;
  }
  if (!gained) return;
  rage.value = Math.min(stats.rageCap, rage.value + gained);
  // Eligible hits at the cap keep the current stacks alive.
  rage.lastGain = s.elapsed;
  rage.lossProgress = 0;
}

// Warlord's Mark (3.19): stunning the marked enemy grants rage
// regenerated over 1 second. Refreshing replaces the rate and
// restarts the second; the engine clears it early if the marked
// enemy dies or the mark ends (the effect only runs while the
// target is alive).
export function scheduleRageRegen(s, ratePerSecond) {
  if (!(ratePerSecond > 0) || !s.rage) return;
  s.rage.regenRate = ratePerSecond;
  s.rage.regenUntil = s.elapsed + 1;
  s.rage.regenProgress = s.rage.regenProgress || 0;
}
export function clearRageRegen(s) {
  if (!s.rage) return;
  delete s.rage.regenRate;
  delete s.rage.regenUntil;
  delete s.rage.regenProgress;
}

export function tickRage(s, stats) {
  const rage = s.rage;
  // Rage regeneration over time (Warlord's Mark): quarter-second
  // ticks, fractional progress kept in hundredths of a point.
  if (rage.regenRate > 0 && stats.rageEnabled &&
      !rageGainBlocked(s, stats)) {
    if (s.elapsed <= (rage.regenUntil || 0) + 1e-9) {
      rage.regenProgress = (rage.regenProgress || 0)
        + Math.round(rage.regenRate * 25);
      while (rage.regenProgress >= 100 && rage.value < stats.rageCap) {
        rage.value++; rage.regenProgress -= 100;
        rage.lastGain = s.elapsed; rage.lossProgress = 0;
      }
      if (rage.value >= stats.rageCap) rage.regenProgress = 0;
      if (s.elapsed >= (rage.regenUntil || 0) - 1e-9) clearRageRegen(s);
    } else clearRageRegen(s);
  }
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

// 3.19 Berserk: lose 5 Rage/s initially, with 20% MORE loss rate
// after each elapsed second. This is independent of inherent decay
// and therefore does not consume its progress or slower-loss stat.
export function tickBerserkRage(s, dt) {
  for (const effect of s.activeEffects ?? []) {
    if (effect.definitionId !== 'pob-berserk' || effect.until <= s.elapsed) continue;
    const base = gemSourceValue(effect.definitionId,
      'berserk_base_rage_loss_per_second', 'const', effect.level);
    const growth = gemSourceValue(effect.definitionId,
      'berserk_rage_loss_+%_per_second', 'const', effect.level);
    if (!(base > 0) || !Number.isFinite(growth)) continue;
    let from = Math.max(effect.at, s.elapsed - dt);
    let loss = effect.rageLossProgress ?? 0;
    while (from < s.elapsed - 1e-9) {
      const second = Math.floor(from - effect.at + 1e-9);
      const to = Math.min(s.elapsed, effect.at + second + 1);
      loss += base * (1 + growth / 100) ** second * (to - from);
      from = to;
    }
    const whole = Math.floor(loss + 1e-9);
    effect.rageLossProgress = Math.max(0, loss - whole);
    s.rage.value = Math.max(0, s.rage.value - whole);
    if (!s.rage.value) {
      s.rage = newRage();
      // Keep the ended record until next expiry pass so the ending
      // tick cannot also recover a quarter second of cooldown.
      effect.until = s.elapsed;
    }
  }
}

export function validateRage(s, stats) {
  const rage = s.rage;
  if (!rage || !Number.isInteger(rage.value) || rage.value < 0 || rage.value > stats.rageCap ||
      !Number.isInteger(rage.lossProgress) || rage.lossProgress < 0 || rage.lossProgress >= 400 ||
      (rage.gainAt !== undefined && (typeof rage.gainAt !== 'object' ||
        rage.gainAt === null || Object.values(rage.gainAt).some(at =>
          !Number.isFinite(at) || at < 0 || at > s.elapsed))) ||
      (rage.regenRate !== undefined &&
        (!Number.isFinite(rage.regenRate) || rage.regenRate <= 0 ||
         !Number.isFinite(rage.regenUntil) || rage.regenUntil < 0 ||
         !Number.isFinite(rage.regenProgress) ||
         rage.regenProgress < 0 || rage.regenProgress >= 100)) ||
      (rage.value === 0 ? rage.lastGain !== null || rage.lossProgress !== 0
        : !stats.rageEnabled || !Number.isFinite(rage.lastGain) || rage.lastGain < 0 ||
          rage.lastGain > s.elapsed)) {
    throw Error('怒火层数、获得时间或衰减进度无效。');
  }
}
