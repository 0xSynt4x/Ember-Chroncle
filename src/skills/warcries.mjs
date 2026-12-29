// Gem warcries only. The self-selected warcry engine (choose a cry in
// the character page, auto-cast without a socketed gem, GCP quality
// track) was deleted 2026-12-29 by user decision: socketed warcry gems
// auto-cast and pay mana like the original, and that is the only path.
// Buffs/exerts live on activeEffects (skills/active-effects.mjs); this
// module keeps the shared on-warcry cluster/unique effects, the
// Warning Call armour buff, exerted-attack consumption and the
// taunted-enemy damage-taken fold.
import {lifeRecoveryLimit} from '../combat/recoup.mjs';
import {grantSkillCharge, CHARGE_TYPES} from '../combat/charges.mjs';
import {inflictHallowingFlame} from '../game/ascendancy-systems.mjs';
import {
  ACTIVE_EFFECT_DEFINITIONS, liveWarcryEffects, recentWarcryCount,
} from './active-effects.mjs';

const strikes = new Set(['heavy', 'double', 'viper', 'smite']);

// Cluster-notable on-warcry effects (Mob Mentality / Lead By Example /
// Warning Call / Haunting Shout / Holy Word). Magnitudes come from the
// parsed passive stats in r; power is the warcry's counted power and
// tauntDuration its taunt window. Autoexerted warcries grant no
// buffs/charges, so the engine does not call this for them.
export function applyWarcryUseEffects(s, r, power, tauntDuration, rng = Math.random) {
  if (r.warcryChargeChancePerPower > 0 && s.charges?.enabled) {
    const chance = Math.min(1, r.warcryChargeChancePerPower * power);
    if (rng() < chance) {
      const type = CHARGE_TYPES[Math.min(CHARGE_TYPES.length - 1,
        Math.floor(rng() * CHARGE_TYPES.length))];
      grantSkillCharge(s.charges, type);
    }
  }
  if (r.warcryOnslaughtDuration > 0) {
    s.onslaughtUntil = Math.max(s.onslaughtUntil || 0,
      s.elapsed + r.warcryOnslaughtDuration);
    for (const unit of s.allies?.units ?? []) {
      if (unit.hp > 0) unit.onslaughtUntil = Math.max(unit.onslaughtUntil || 0,
        s.elapsed + r.warcryOnslaughtDuration);
    }
  }
  if (r.warcryArmourPer5PowerPct > 0) {
    s.warcryArmourBuff = {
      pct: Math.min(r.warcryArmourCapPct || 0,
        r.warcryArmourPer5PowerPct * Math.floor(power / 5)),
      until: s.elapsed + (r.warcryArmourDuration || 0),
    };
  }
  if (r.warcryRemoveAilment && s.playerAilments) {
    const pa = s.playerAilments;
    if (pa.ignite > 0) { pa.ignite = 0; pa.rate = 0; }
    else if (pa.freeze > 0) pa.freeze = 0;
    else if (pa.chill > 0) { pa.chill = 0; pa.chillEffect = 0; }
    else if (pa.shock > 0) pa.shock = 0;
    else if (pa.bleedStacks?.length) pa.bleedStacks.shift();
  }
  if (r.warcryRecoverLifePct)
    s.playerHp = Math.min(lifeRecoveryLimit(s, r),
      s.playerHp + (r.fullLife || 0) * r.warcryRecoverLifePct);
  if (r.warcryDebilitateSeconds && s.enemy?.hp > 0)
    s.enemy.debilitateUntil = Math.max(s.enemy.debilitateUntil || 0,
      s.elapsed + r.warcryDebilitateSeconds);
  if (r.warcryTauntIntimidates && s.enemy?.hp > 0) {
    s.enemy.intimidateUntil = Math.max(s.enemy.intimidateUntil || 0,
      s.elapsed + tauntDuration);
  }
  if (r.warcryHallowingFlame && s.enemy?.hp > 0) inflictHallowingFlame(s, r);
  // Brinerot Flag: Warcries grant Arcane Surge to you and Allies, with
  // 10% increased effect per 5 power, up to 50% (4s base duration).
  if (r.warcryArcaneSurge) {
    const effect = 1 + Math.min(.5, .1 * Math.floor(power / 5));
    s.arcaneSurgeUntil = Math.max(s.arcaneSurgeUntil || 0, s.elapsed + 4);
    s.arcaneSurgeEffectBonus = Math.max(s.arcaneSurgeEffectBonus || 0,
      effect - 1);
    s.arcaneSurgeEffectUntil = s.arcaneSurgeUntil;
    for (const unit of s.allies?.units ?? []) {
      if (unit.hp <= 0) continue;
      unit.arcaneSurgeUntil = Math.max(unit.arcaneSurgeUntil || 0,
        s.elapsed + 4);
      unit.arcaneSurgeEffect = effect;
    }
  }
}

// Warning Call armour buff + recent-warcry / buff-duration cluster
// notables, read from live gem warcry effects.
export function applyWarcryStats(s, r) {
  if (s.warcryArmourBuff?.until > s.elapsed)
    r.armorPct += s.warcryArmourBuff.pct || 0;
  const live = liveWarcryEffects(s).filter(effect => !effect.autoexerted);
  if (!live.length) return;
  r.damagePct += recentWarcryCount(s) * (r.damagePerRecentWarcry ?? 0);
  const buffElapsed = Math.min(6,
    Math.max(...live.map(effect => s.elapsed - effect.at)));
  r.meleePct += Math.min(.6,
    Math.floor(buffElapsed) * (r.meleeDamagePerWarcrySecond ?? 0));
}

// Enemies taunted by your warcry take increased damage (ascendancy);
// Intimidating Cry's taunt adds 10% against attacks.
export function warcryDamageTaken(s, enemy, r, isAttack) {
  const taunt = enemy?.threat?.taunt;
  if (!taunt || taunt.kind !== 'player' || taunt.until <= s.elapsed) return 0;
  const live = liveWarcryEffects(s);
  if (!live.length) return 0;
  return (r.warcryTauntDamageTaken ?? 0)
    + (isAttack && live.some(effect => effect.definitionId === 'pob-intimidating-cry')
      ? .1 : 0);
}

export function canExert(definitionId, skill, support) {
  if (!skill?.tags.includes('近战') || !skill.tags.includes('攻击')
    || skill.tags.includes('引导') || support?.repeat > 1) return false;
  return definitionId !== 'pob-ancestral-cry' || strikes.has(skill.id);
}

// Consume one empowered attack from a live gem warcry effect.
export function exertWarcry(s, r, skill, support, rng = Math.random) {
  if (r.warcryCannotExertTravel && skill?.tags.includes('位移'))
    return {doubleDamage:false, increased:0};
  const effect = liveWarcryEffects(s).find(entry =>
    entry.empoweredLeft > 0 && canExert(entry.definitionId, skill, support));
  if (!effect) return {doubleDamage:false, increased:0};
  // Deidbell: chance for the exerted attack to not count against the
  // exert total (the exerted bonuses still apply).
  if (!(r.exertNotCountChance > 0 && rng() < r.exertNotCountChance))
    effect.empoweredLeft--;
  // Rattling Bellow: exerted attacks chance to deal double damage
  // (Intimidating Cry exerts already always double).
  const doubleDamage =
    ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.empowerDamageMultiplier > 1
    || (r.exertedDoubleDamageChance > 0 && rng() < r.exertedDoubleDamageChance);
  return {doubleDamage, increased:r.exertedAttackDamage ?? 0};
}

// Death / sandbox reset: warcry buffs and exerts do not carry over.
export function clearWarcryEffects(s) {
  if (Array.isArray(s.activeEffects))
    s.activeEffects = s.activeEffects.filter(effect =>
      ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.kind !== 'warcry');
  delete s.warcryArmourBuff;
}
