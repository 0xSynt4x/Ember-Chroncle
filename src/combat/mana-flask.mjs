import {lifeRecoveryLimit} from './recoup.mjs';
import {round3 as round} from '../core/util.mjs';

// PoB 3.29, Data/Bases/flask.lua, subType = Mana. Level 1 has no requirement.
const bases = [
  [1, 50, 3, 6, 24], [3, 70, 3.5, 7, 30], [6, 90, 4, 8, 35],
  [12, 120, 4, 9, 36], [18, 170, 4.5, 7, 30], [24, 250, 5, 8, 36],
  [30, 350, 5, 8, 38], [36, 480, 5.5, 7, 35], [42, 700, 6, 6, 30],
  [50, 1100, 6.5, 7, 35], [60, 1400, 5, 8, 42], [65, 1800, 7, 8, 42],
].map(([level, mana, duration, chargesUsed, chargesMax]) =>
  Object.freeze({level, mana, duration, chargesUsed, chargesMax}));


export function manaFlaskBase(level) {
  return bases.findLast(base => level >= base.level);
}

export function newManaFlask(level = 1) {
  return {charges:manaFlaskBase(level).chargesMax, remaining:0, rate:0, uses:0};
}

export function hasManaFlask(stats) {
  // The conditional hit bonus on 25178 needs to unlock the first drink too.
  return Boolean(stats.flaskManaRecoveryPct || stats.flaskManaRecoveryRatePct ||
    stats.manaFlaskChargesPer3s || stats.manaRecoveryDuringManaFlaskPct ||
    stats.powerChargeChanceOnManaFlask || stats.alchemistGeniusOnFlaskUse ||
    stats.indigonManaFlaskLifeRecoverPct || stats.indigonManaRecoveryAsLife ||
    stats.manaOnHitIfManaFlaskRecent ||
    stats.recentChecks?.some(check => check.key === 'manaFlask'));
}

export function syncManaFlask(s, stats) {
  const flask = s.manaFlask;
  flask.charges = Math.min(flask.charges, manaFlaskBase(s.level).chargesMax);
  if (flask.remaining && !hasManaFlask(stats)) flask.remaining = flask.rate = 0;
}

export function chargeManaFlask(s, stats, amount, extraGain = 0) {
  const flask = s.manaFlask;
  const gain = amount * (1 + (stats.flaskChargeGainPct || 0) + extraGain);
  flask.charges = Math.min(manaFlaskBase(s.level).chargesMax, round(flask.charges + gain));
}

export function drinkManaFlask(s, stats, rng = Math.random) {
  const flask = s.manaFlask;
  // 通用规则（用户定版）：所有药剂不管生命满还是魔力满都能喝，
  // 判定层不因满血满魔拒绝；自动喝药策略仍可按阈值决定何时喝。
  // 条件型词条（如原始精神）据此自然激活。
  if (s.recovery > 0 || s.playerHp <= 0 || flask.remaining > 0 || !hasManaFlask(stats)) return false;
  const base = manaFlaskBase(s.level);
  const cost = Math.max(1, round(base.chargesUsed * (1 - (stats.flaskChargeUsePct || 0))));
  if (flask.charges < cost) return false;
  // CalcPerform.lua, calcFlaskRecovery: duration scales the total and the time,
  // recovery speed compresses that same total into a shorter interval.
  const speed = (1 + (stats.flaskRecoveryRatePct || 0)) * (1 + (stats.flaskManaRecoveryRatePct || 0));
  const recovery = base.mana * (1 + (stats.flaskManaRecoveryPct || 0)) * (1 + (stats.flaskEffectPct || 0));
  // 不消耗充能几率（腰带工艺/升华）与槽位药剂同口径。
  if (!(stats.flaskNoConsumeChance && rng() < stats.flaskNoConsumeChance))
    flask.charges = round(flask.charges - cost);
  flask.remaining = base.duration * (1 + (stats.flaskDurationPct || 0)) / speed;
  flask.rate = recovery * speed / base.duration;
  flask.uses++;
  s.recent.manaFlask = s.elapsed;
  return true;
}

export function tickManaFlask(s, stats, dt) {
  if (s.recovery > 0 || s.playerHp <= 0 || dt <= 0) return;
  if (s.elapsed % 3 === 0) {
    if (stats.lifeFlaskChargesPer3s) {
      const gain = stats.lifeFlaskChargesPer3s * (1 + (stats.flaskChargeGainPct || 0));
      s.flaskCharges = Math.min(30, round(s.flaskCharges + gain));
    }
    if (stats.manaFlaskChargesPer3s) chargeManaFlask(s, stats, stats.manaFlaskChargesPer3s);
  }
  recoverManaFlask(s, stats, dt);
}

// Recovery only: the combat scheduler owns charge timing and pauses
// this drink while an equipped slot supplies mana recovery.
export function recoverManaFlask(s, stats, dt) {
  if (s.recovery > 0 || s.playerHp <= 0 || dt <= 0) return;
  const flask = s.manaFlask;
  if (!(flask?.remaining > 0)) return;
  const active = Math.min(dt, flask.remaining);
  const bonus = stats.manaRecoveryDuringManaFlaskPct || 0;
  // The engine already applied ordinary regeneration for the full tick.
  const rate = flask.rate * (1 + bonus) * (stats.manaRecoveryMod ?? 1) + (stats.manaRegen || 0) * bonus;
  s.mana = Math.min(stats.manaCap, s.mana + rate * active);
  // Indigon: non-instant mana recovery from flasks is also recovered
  // as life. Only the flask's own recovery counts, not the regen
  // bonus that rides along during the flask effect.
  if (stats.indigonManaRecoveryAsLife) {
    const lifeRate = flask.rate * (stats.manaRecoveryMod ?? 1);
    s.playerHp = Math.min(lifeRecoveryLimit(s, stats),
      s.playerHp + lifeRate * active * (stats.lifeRecoveryMod ?? 1));
  }
  flask.remaining -= active;
  if (s.mana >= stats.manaCap || flask.remaining < 1e-9) flask.remaining = flask.rate = 0;
}

export function validateManaFlask(s, stats) {
  const flask = s.manaFlask;
  if (!flask || !Number.isFinite(flask.charges) || flask.charges < 0 ||
      flask.charges > manaFlaskBase(s.level).chargesMax || round(flask.charges) !== flask.charges ||
      !Number.isSafeInteger(flask.uses) || flask.uses < 0 ||
      !Number.isFinite(flask.remaining) || flask.remaining < 0 || flask.remaining > 30 ||
      !Number.isFinite(flask.rate) || flask.rate < 0 || flask.rate > 1e9 ||
      (flask.remaining > 0) !== (flask.rate > 0) ||
      // remaining may mirror an equipped slot mana flask's recovery
      // (see tickFlaskRecovery), which needs no legacy uses/source.
      (flask.remaining && (s.recovery > 0 ||
        !(hasManaFlask(stats) && flask.uses ||
          (s.flasks || []).some(slot => slot.manaRateUntil > s.elapsed)) ||
        !Number.isFinite(s.recent.manaFlask) || s.recent.manaFlask > s.elapsed))) {
    throw Error('魔力药剂充能、回复状态或来源无效。');
  }
}
