// Gem warcries only. The self-selected warcry engine (choose a cry in
// the character page, auto-cast without a socketed gem, GCP quality
// track) was deleted 2026-12-29 by user decision: socketed warcry gems
// auto-cast and pay mana like the original, and that is the only path.
// Buffs live on activeEffects, exerts in the separate non-expiring
// pool and casts in the recent-event log (skills/active-effects.mjs);
// this module keeps the shared on-warcry cluster/unique effects, the
// Warning Call armour buff, exerted-attack consumption and the
// taunted-enemy damage-taken fold.
import {lifeRecoveryLimit} from '../combat/recoup.mjs';
import {grantSkillCharge, CHARGE_TYPES} from '../combat/charges.mjs';
import {inflictHallowingFlame} from '../game/ascendancy-systems.mjs';
import {
  ACTIVE_EFFECT_DEFINITIONS, exertPool, liveWarcryEffects,
  recentWarcryCount, warBringerSacrificedRecently,
} from './active-effects.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

// General's Cry (3.19): summons Mirage Warriors from 2 corpses per
// 5 power, minimum 1 corpse, maximum 5 warriors; one warrior per
// corpse and corpses are not consumed. Power counts enemies and
// corpses: the pack abstraction's warcry power (10, boss 20) plus
// 1 per resident normal corpse. Supported (linked melee attack)
// skills deal 45% less damage at gem level 1 scaling to 36% less at
// level 20 (3.15 values, current in 3.19; the support half of the
// gem is not in GEM_LEVEL_DATA, so the level line is interpolated
// linearly between those endpoints and keeps scaling past 20 at the
// same slope). Warriors attack once, then disappear.
const GENERALS_CONSTANTS =
  GEM_LEVEL_DATA['pob-generals-cry']?.constantStats ?? {};
export const GENERALS_PER_5_POWER =
  GENERALS_CONSTANTS.spiritual_cry_doubles_summoned_per_5_MP ?? 2;
export const GENERALS_MAX_WARRIORS =
  GENERALS_CONSTANTS.maximum_number_of_spiritual_cry_warriors ?? 5;
export function generalsWarriorCount(power, corpses) {
  const byPower = Math.max(1,
    Math.floor(Math.max(0, power) / 5) * GENERALS_PER_5_POWER);
  return Math.max(0, Math.min(GENERALS_MAX_WARRIORS, byPower,
    Math.trunc(corpses || 0)));
}
export function generalsDamageMultiplier(level) {
  const less = 45 - (Math.max(1, level || 1) - 1) * (9 / 19);
  return Math.max(0, 1 - less / 100);
}

// Cluster-notable on-warcry effects (Mob Mentality / Lead By Example /
// Warning Call / Haunting Shout / Holy Word). Magnitudes come from the
// parsed passive stats in r; power is the warcry's counted power and
// tauntDuration its taunt window. Autoexerted warcries grant no
// buffs/charges to you or allies: with autoexerted set, the
// charge/onslaught/armour/arcane-surge grants are skipped and only
// the enemy-side and cleanse/recover pieces run, matching the manual
// pipeline otherwise.
export function applyWarcryUseEffects(s, r, power, tauntDuration, rng = Math.random, {autoexerted = false} = {}) {
  if (!autoexerted && r.warcryChargeChancePerPower > 0 && s.charges?.enabled) {
    const chance = Math.min(1, r.warcryChargeChancePerPower * power);
    if (rng() < chance) {
      const type = CHARGE_TYPES[Math.min(CHARGE_TYPES.length - 1,
        Math.floor(rng() * CHARGE_TYPES.length))];
      grantSkillCharge(s.charges, type);
    }
  }
  if (!autoexerted && r.warcryOnslaughtDuration > 0) {
    s.onslaughtUntil = Math.max(s.onslaughtUntil || 0,
      s.elapsed + r.warcryOnslaughtDuration);
    for (const unit of s.allies?.units ?? []) {
      if (unit.hp > 0) unit.onslaughtUntil = Math.max(unit.onslaughtUntil || 0,
        s.elapsed + r.warcryOnslaughtDuration);
    }
  }
  if (!autoexerted && r.warcryArmourPer5PowerPct > 0) {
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
  if (!autoexerted && r.warcryArcaneSurge) {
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

// Warning Call armour buff + recent-warcry damage (4s event-log
// window, counted by casts including autoexerted ones).
export function applyWarcryStats(s, r) {
  if (s.warcryArmourBuff?.until > s.elapsed)
    r.armorPct += s.warcryArmourBuff.pct || 0;
  if (r.damagePerRecentWarcry)
    r.damagePct += recentWarcryCount(s) * r.damagePerRecentWarcry;
}

// Enemies taunted by your warcry take increased damage (ascendancy);
// Intimidating Cry's taunt adds 10% against attacks.
export function warcryDamageTaken(s, enemy, r, isAttack) {
  // Taunt from a warcry lasts its own 3s window (scaled by taunt
  // duration), independent of the buff duration; intimidate and the
  // ascendancy taunt bonus ride that window.
  if (!(enemy?.warcryTauntUntil > s.elapsed)) return 0;
  return (r.warcryTauntDamageTaken ?? 0)
    + (isAttack && enemy.intimidateUntil > s.elapsed ? .1 : 0);
}

// Original exert eligibility: melee attacks only; Vaal and
// channelling skills cannot be exerted; Seismic Cry exerts slams
// only, Ancestral Cry strikes only. Skill types come from the PoB
// source types when present, else the Chinese tags.
export function canExert(definitionId, skill) {
  const tags = skill?.tags ?? [];
  const types = skill?.pob?.skillTypes ?? [];
  if (!tags.includes('近战') || !tags.includes('攻击')
    || tags.includes('引导') || tags.includes('瓦尔')
    || types.includes('Channelling') || types.includes('Vaal')
    || skill?.id?.includes('vaal')) return false;
  if (definitionId === 'pob-seismic-cry')
    return types.includes('Slam') || tags.includes('猛击');
  if (definitionId === 'pob-ancestral-cry')
    return types.includes('Strike') || tags.includes('打击');
  return true;
}

// Consume one exerted attack from every warcry exerting this attack:
// several live cries each spend one count and each contribute their
// benefit (Intimidating double damage, Ancestral-specific increased,
// War Bringer 50% more when rage was sacrificed recently). The
// exerted-attack increased pool itself applies once, not per cry.
// Deidbell's not-count roll is per attack: on success no cry spends.
export function exertWarcry(s, r, skill, support, rng = Math.random) {
  const none = {doubleDamage: false, increased: 0, moreDamage: 1, warcries: [],
    packExtra: 0, combustLevel: 0, corruptingCry: null};
  if (r.warcryCannotExertTravel && skill?.tags.includes('位移')) return none;
  const entries = exertPool(s)
    .filter(entry => canExert(entry.definitionId, skill));
  if (!entries.length) return none;
  const seismic = entries.find(entry => entry.definitionId === 'pob-seismic-cry');
  const seismicUsed = seismic ? (seismic.used || 0) : 0;
  if (!(r.exertNotCountChance > 0 && rng() < r.exertNotCountChance))
    for (const entry of entries) { entry.left--; entry.used = (entry.used || 0) + 1; }
  const warcries = [...new Set(entries.map(entry => entry.definitionId))];
  // Rattling Bellow: exerted attacks chance to deal double damage
  // (Intimidating Cry exerts already always double).
  const doubleDamage = warcries.some(id =>
      ACTIVE_EFFECT_DEFINITIONS[id]?.empowerDamageMultiplier > 1)
    || (r.exertedDoubleDamageChance > 0 && rng() < r.exertedDoubleDamageChance);
  let increased = r.exertedAttackDamage ?? 0;
  for (const id of warcries)
    increased += r[`exertedAttackDamage:${id}`] ?? 0;
  // War Bringer: 50% more attack damage applies to exerted attacks
  // only, while a rage sacrifice is inside the recent window.
  let moreDamage = r.warcryRageSacrifice
    && warBringerSacrificedRecently(s) ? 1.5 : 1;
  // Rallying Cry: exerted attacks deal 5% more damage per nearby
  // ally, up to 5 allies (pack abstraction: living ally units).
  if (warcries.includes('pob-rallying-cry')) {
    const allies = (s.allies?.units ?? []).filter(unit => unit.hp > 0).length;
    moreDamage *= 1 + .05 * Math.min(5, allies);
  }
  // Seismic Cry exerted slams: 30% increased area, +30% per previous
  // exerted slam; Ancestral Cry exerted strikes hit 2 additional
  // enemies. Both fold into the pack spread at the area weight.
  let packExtra = 0;
  if (seismic) packExtra += (.3 + .3 * seismicUsed) * .5;
  if (warcries.includes('pob-ancestral-cry')) packExtra += 2 * .25;
  // Infernal Cry exerted attacks trigger Combust on ash-covered
  // enemies (engine settles the triggered hit).
  const infernal = entries.find(entry => entry.definitionId === 'pob-infernal-cry');
  const combustLevel = infernal ? (infernal.level || 20) : 0;
  // Corrupting Cry support: first exerted attack applies corrupted
  // blood (snapshot taken at cast from the linked support).
  const corruptingCry = entries.find(entry => entry.corruptingCry)?.corruptingCry ?? null;
  // Echoes of Creation sacrifice settles once per exerted attack in
  // uniqueSystemsOnSkillUse, keyed by this cry list (no double fire).
  s.pendingExertWarcries = warcries;
  return {doubleDamage, increased, moreDamage, warcries, packExtra,
    combustLevel, corruptingCry};
}

// Death / sandbox reset: warcry buffs and exerts do not carry over.
export function clearWarcryEffects(s) {
  if (Array.isArray(s.activeEffects))
    s.activeEffects = s.activeEffects.filter(effect =>
      ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.kind !== 'warcry');
  s.warcryExerts = [];
  s.warcryEvents = [];
  delete s.pendingExertWarcries;
  delete s.warcryArmourBuff;
}
