import {lifeRecoveryLimit} from '../combat/recoup.mjs';
import {WARCRIES} from '../data/pob-warcry-data.mjs';
import {resolveGemLevel} from './gem-levels.mjs';
import {socketInfo} from '../items/sockets.mjs';
import {chargeEvent,grantSkillCharge,CHARGE_TYPES} from '../combat/charges.mjs';
import {paymentPool,paySkillCost} from '../combat/survival.mjs';
import {inflictHallowingFlame} from '../game/ascendancy-systems.mjs';

export {WARCRIES};
const byId = new Map(WARCRIES.map(gem => [gem.id, gem]));
const strikes = new Set(['heavy','double','viper','smite']);
const enemyWarcryPower = enemy => {
  if (!enemy || enemy.hp <= 0) return 0;
  if (enemy.isBoss || enemy.rarity === 'unique') return 20;
  return {normal:1,magic:2,rare:10}[enemy.rarity] ?? 1;
};

export function newWarcries() {
  return {
    id:'off', casts:0, castRemaining:0, cooldown:0, exerts:0, power:0,
    buffRemaining:0, buffElapsed:0, tauntRemaining:0, targetStartedAt:null, recent:[],
    armourBuffPct:0, armourBuffRemaining:0,
    quality:Object.fromEntries(WARCRIES.map(gem => [gem.id, 0])),
  };
}

export function resetWarcries(s) {
  const {id, casts, quality} = s.warcries;
  s.warcries = {...newWarcries(), id, casts, quality};
}

export function chooseWarcry(s, id) {
  const gem = byId.get(id);
  if (id !== 'off' && !gem) return {ok:false, message:'战吼选择无效。'};
  if (gem && s.level < gem.unlockLevel) return {ok:false, message:`${gem.name}需要角色达到 ${gem.unlockLevel} 级。`};
  if (id !== s.warcries.id) {
    // Switching cancels a paid cast, but cannot refresh the shared cooldown.
    const {casts, cooldown, quality} = s.warcries;
    s.warcries = {...newWarcries(), id, casts, cooldown, quality};
  }
  return {ok:true, message:gem ? `已开启自动${gem.name}。` : '已关闭自动战吼。'};
}

export function improveWarcryQuality(s, id) {
  const gem = byId.get(id);
  if (!gem || s.level < gem.unlockLevel) return {ok:false, message:'请选择已经解锁的战吼宝石。'};
  if (s.warcries.quality[id] >= 20) return {ok:false, message:'战吼宝石品质已满。'};
  if (!(s.currency?.gemcutter > 0)) return {ok:false, message:'棱石不足。'};
  s.currency.gemcutter--;
  s.warcries.quality[id]++;
  return {ok:true, message:`${gem.name}品质提高至 ${s.warcries.quality[id]}%。`};
}

export function warcryInfo(s, r, id = s.warcries.id) {
  const gem = byId.get(id);
  const unlocked = gem?.levels.filter(entry => entry.level <= gem.naturalMaxLevel && s.level >= entry.requirement);
  if (!unlocked?.length) return null;
  const requirementMultiplier = Math.max(0, 1 + (r.globalAttributeRequirementsPct ?? 0));
  const requirementsFor = entry => ({
    level:entry.requirement,
    ...Object.fromEntries(Object.entries(entry.attributes).map(([attribute,value]) => [attribute, Math.floor(value * requirementMultiplier)])),
  });
  const natural = unlocked.findLast(entry => Object.entries(entry.attributes).every(
    ([attribute,value]) => !(r[attribute] < Math.floor(value * requirementMultiplier)),
  )) ?? unlocked[0];
  const requirements = requirementsFor(natural);
  const nextRow = gem.levels[natural.level];
  const next = nextRow?.level <= gem.naturalMaxLevel ? {base:nextRow.level, requirements:requirementsFor(nextRow)} : null;
  const socketed = (r.gemLayout ?? socketInfo(s)).mainOK;
  const level = resolveGemLevel(gem.source, natural.level, r, socketed);
  const row = gem.levels[level.level - 1];
  const discount = Math.min(.75, r.manaDiscount ?? 0);
  const quality = s.warcries.quality[id];
  const qualityCooldownRecovery = Math.floor(quality * gem.qualityStats['base_cooldown_speed_+%']) / 100;
  let requirementReason = '';
  for (const [attribute,label] of [['strength','力量'],['dexterity','敏捷'],['intelligence','智慧']]) {
    if (r[attribute] < requirements[attribute]) {
      requirementReason = `${label} ${requirements[attribute]}，当前 ${r[attribute]}`;
      break;
    }
  }
  return {
    gem, ...level, socketed, quality, qualityCooldownRecovery, requirements, requirementReason, next,
    cost:Math.max(1, Math.round(row.cost * (1 - discount) / (1 + (r.manaCostEfficiency ?? 0)))),
    // Call to Arms (3.19): warcries are instant and share a cooldown
    // (the single s.warcries.cooldown below, preserved across switches).
    castTime:r.callToArms ? 0
      : gem.castTime / ((1 + row.speed + (r.warcrySpeed ?? 0)) * (1 + (r.actionSpeedPct ?? 0))),
    cooldown:r.warcryIgnoreCooldown ? 0
      : r.warcryCooldownSet !== undefined ? r.warcryCooldownSet
      : row.cooldown / (1 + (r.globalCooldownRecovery ?? 0) + (r.warcryCooldownRecovery ?? 0) + qualityCooldownRecovery),
    duration:row.duration * (1 + (r.warcryDuration ?? 0)) * (r.skillDurationFactor ?? 1),
    exerts:gem.exerts ? gem.exerts + (r.extraExerts ?? 0) : 0,
    // The active target contributes power according to its PoB rarity.
    power:Math.max(r.warcryMinimumPower || 0, r.warcryInfinitePower ? 30
      : Math.floor(enemyWarcryPower(s.enemy) * (1 + (r.warcryPower ?? 0)))),
  };
}

// Cluster-notable on-warcry effects (Mob Mentality / Lead By Example /
// Warning Call / Haunting Shout / Holy Word). Magnitudes come from the
// parsed passive stats in r; power is the warcry's counted power and
// tauntDuration its taunt window. Shared by the auto-warcry system and
// gem warcries (autoexerted warcries grant no buffs/charges, so the
// engine does not call this for them).
export function applyWarcryUseEffects(s, r, power, tauntDuration, rng = Math.random) {
  const w = s.warcries;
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
  if (r.warcryArmourPer5PowerPct > 0 && w) {
    w.armourBuffPct = Math.min(r.warcryArmourCapPct || 0,
      r.warcryArmourPer5PowerPct * Math.floor(power / 5));
    w.armourBuffRemaining = r.warcryArmourDuration || 0;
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

function completeCast(s, r, info, rng) {
  const w = s.warcries;
  w.casts++;
  w.recent.push(4);
  w.cooldown = info.cooldown;
  w.exerts = info.exerts;
  w.power = info.power;
  w.tauntRemaining = info.duration;
  w.targetStartedAt = s.enemy.startedAt;
  w.buffRemaining = info.duration;
  if (w.id === 'enduring' && s.charges.enabled) {
    const perCharge = info.gem.values.endurance_charge_granted_per_X_monster_power_during_endurance_warcry;
    chargeEvent(s.charges, 'warcry', {endurance:Math.floor(info.power / perCharge)});
  }
  applyWarcryUseEffects(s, r, info.power, info.duration, rng);
}

function ageEffects(w, dt) {
  let changed = false;
  if (w.armourBuffRemaining > 0) {
    w.armourBuffRemaining = Math.max(0, w.armourBuffRemaining - dt);
    if (!w.armourBuffRemaining) { w.armourBuffPct = 0; changed = true; }
  }
  if (w.tauntRemaining > 0) {
    w.tauntRemaining = Math.max(0, w.tauntRemaining - dt);
    if (!w.tauntRemaining) w.targetStartedAt = null;
  }
  if (w.buffRemaining > 0) {
    const previous = Math.floor(w.buffElapsed);
    w.buffRemaining = Math.max(0, w.buffRemaining - dt);
    w.buffElapsed = w.buffRemaining ? Math.min(6, w.buffElapsed + dt) : 0;
    changed = !w.buffRemaining || previous !== Math.floor(w.buffElapsed);
  }
  for (let i = w.recent.length - 1; i >= 0; i--) {
    w.recent[i] -= dt;
    if (w.recent[i] <= 0) {
      w.recent.splice(i, 1);
      changed = true;
    }
  }
  return changed;
}

export function tickWarcries(s, r, dt, busy = false, rng = Math.random) {
  const w = s.warcries;
  const changed = ageEffects(w, dt);
  const available = dt - w.cooldown;
  w.cooldown = Math.max(0, -available);
  if (busy || w.id === 'off' || available <= 0 || !s.enemy || s.stunTimer > 0) return {busy:false, changed};
  const info = warcryInfo(s, r);
  if (info.requirementReason) {
    return {busy:false, changed};
  }
  if (!w.castRemaining) {
    const pool = paymentPool(s, {...r,manaCost:info.cost}, false);
    if (!pool) return {busy:false, changed};
    paySkillCost(s, {...r, manaCost:info.cost}, pool);
    // Howlcrack: warcries cost additional life.
    if (r.warcryLifeCostPct)
      s.playerHp = Math.max(1, s.playerHp - r.fullLife * r.warcryLifeCostPct);
    w.castRemaining = info.castTime;
  }
  // Carry fractional seconds across cast and cooldown boundaries on the 250 ms clock.
  const remaining = w.castRemaining - available;
  w.castRemaining = Math.max(0, remaining);
  if (remaining > 0) return {busy:true, changed};
  completeCast(s, r, info, rng);
  w.cooldown = Math.max(0, w.cooldown + remaining);
  return {busy:!r.callToArms, changed:true};
}

export function applyWarcryStats(s, r) {
  const w = s.warcries;
  if (!w) return;
  // Warning Call armour buff (also granted by gem warcries while the
  // auto-warcry system is off).
  if (w.armourBuffRemaining > 0) r.armorPct += w.armourBuffPct || 0;
  if (w.id === 'off') return;
  r.damagePct += w.recent.length * (r.damagePerRecentWarcry ?? 0);
  if (!w.buffRemaining) return;
  r.meleePct += Math.min(.6, Math.floor(w.buffElapsed) * (r.meleeDamagePerWarcrySecond ?? 0));
  const values = byId.get(w.id).values;
  const effect = (1 + (r.warcryBuffEffect ?? 0)) / 100;
  const groups = Math.floor(Math.min(w.power, 30) / 5);
  if (w.id === 'intimidating') {
    r.movementSpeed += groups * values['intimidating_cry_movement_speed_+%_per_5_power_up_to_cap'] * effect;
  } else if (w.id === 'enduring') {
    r.lifeRegenPct += Math.min(groups, 5) * values['enduring_cry_life_regeneration_rate_per_minute_%_per_5_power_up_to_cap'] / 60 * effect;
  } else {
    r.resistance += groups * values['ancestral_cry_elemental_resist_%_per_5_power_up_to_cap'] * effect;
    const cap = Math.floor(groups / 2) * values['ancestral_cry_maximum_elemental_resist_%_per_10_power_up_to_cap'] * effect;
    r.maxFireResistance += cap;
    r.maxColdResistance += cap;
    r.maxLightningResistance += cap;
  }
}

export function warcryDamageTaken(s, enemy, r, isAttack) {
  const w = s.warcries;
  if (!w?.tauntRemaining || w.targetStartedAt !== enemy?.startedAt) return 0;
  return (r.warcryTauntDamageTaken ?? 0) + (isAttack && w.id === 'intimidating' ? .1 : 0);
}

export function canExert(id, skill, support) {
  if (!skill?.tags.includes('近战') || !skill.tags.includes('攻击') || skill.tags.includes('引导') || support?.repeat > 1) return false;
  return id === 'intimidating' || (id === 'ancestral' && strikes.has(skill.id));
}

export function exertWarcry(s, r, skill, support, rng = Math.random) {
  const w = s.warcries;
  if (r.warcryCannotExertTravel && skill?.tags.includes('位移'))
    return {doubleDamage:false, increased:0};
  if (!w.exerts || !canExert(w.id, skill, support)) return {doubleDamage:false, increased:0};
  // Deidbell: chance for the exerted attack to not count against the
  // exert total (the exerted bonuses still apply).
  if (!(r.exertNotCountChance > 0 && rng() < r.exertNotCountChance))
    w.exerts--;
  // Rattling Bellow: exerted attacks chance to deal double damage
  // (Intimidating Cry exerts already always double).
  const doubleDamage = w.id === 'intimidating' ||
    (r.exertedDoubleDamageChance > 0 && rng() < r.exertedDoubleDamageChance);
  return {doubleDamage, increased:r.exertedAttackDamage ?? 0};
}

export function restoreWarcries(s) {
  const w = s.warcries;
  const gem = byId.get(w?.id);
  const valid = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
  if (!w || (w.id !== 'off' && (!gem || s.level < gem.unlockLevel)) ||
      !w.quality || Object.keys(w.quality).length !== WARCRIES.length ||
      WARCRIES.some(entry => !Number.isInteger(w.quality[entry.id]) || !valid(w.quality[entry.id], 20)) ||
      !Number.isSafeInteger(w.casts) || w.casts < 0 || !valid(w.castRemaining, gem?.castTime ?? 0) ||
      !valid(w.cooldown, 8) || (w.castRemaining && w.cooldown) ||
      !Number.isInteger(w.exerts) || !valid(w.exerts, gem?.exerts ? gem.exerts + 1 : 0) ||
      !Number.isInteger(w.power) || !valid(w.power, gem ? 100 : 0) ||
      !valid(w.tauntRemaining, gem ? 24 : 0) || !valid(w.buffRemaining, w.tauntRemaining) ||
      !valid(w.buffElapsed, w.buffRemaining ? 6 : 0) ||
      (w.tauntRemaining ? !valid(w.targetStartedAt, s.elapsed) : w.targetStartedAt !== null) ||
      !Array.isArray(w.recent) || w.recent.length > (gem ? Math.min(w.casts, 16) : 0) ||
      w.recent.some(seconds => !valid(seconds, 4) || !seconds) ||
      !valid(w.armourBuffPct, 5) || !valid(w.armourBuffRemaining, 60) ||
      (!w.armourBuffRemaining && w.armourBuffPct) ||
      (!w.casts && (w.power || w.exerts || w.tauntRemaining || w.cooldown))) {
    throw Error('战吼记录无效。');
  }
}
