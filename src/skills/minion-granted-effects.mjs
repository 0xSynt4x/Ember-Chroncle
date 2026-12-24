import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

// The catalog stores the primary supports. These are the secondary rows in
// Skills/sup_int.lua, paired with Minions.lua and Skills/minion.lua actors.
// tests/pob-summon-grants.test.mjs checks each row against the original Lua.
const hivebornCounts = [3,4,5,6,6,7,7,8,8,9,9,10,10,11,11];
const lightningLimits = [
  5,5,5,5,6,6,6,6,6,6,7,7,7,7,7,7,7,8,8,8,
  8,8,8,8,9,9,9,9,9,9,10,10,10,10,10,10,10,11,11,11,
];
export const signalPrey = Object.freeze({duration:8, cooldown:.8});

export function minionGrantProfile(grant) {
  const {effectId, supportEffectId, level, quality = 0} = grant;
  const hive = effectId === 'TriggeredSupportHiveborn';
  const id = hive ? 'pob-support-hiveborn' : 'pob-support-living-lightning';
  const source = GEM_LEVEL_DATA[id];
  if (source.effect !== supportEffectId || source.secondaryEffectId !== effectId ||
      !Number.isInteger(level) || !source.levelRows[level - 1] || !Number.isFinite(quality) || quality < 0) return null;
  const qualityBonus = Math.trunc(quality * .1);
  const actor = hive ? 'Hiveborn' : 'LivingLightningMinion';
  const actionId = hive ? 'MeleeComboCold' : 'SummonedLivingLightningZap';
  const damageType = hive ? 'cold' : 'lightning';
  const damageParts = {[damageType]:1};
  const action = {id:actionId, pobActionId:actionId, trigger:'actor-ai', actionMode:'melee',
    damageParts, cooldown:hive ? 0 : .25, sourceFlags:['attack','melee'],
    sourceStats:hive ? {'skill_physical_damage_%_to_convert_to_cold':100} : {additional_base_critical_strike_chance:800}};
  if (!hive) action.critChancePct = 5 + action.sourceStats.additional_base_critical_strike_chance / 100;
  const actorData = {id:actor, damage:hive ? 3 : 1.4, life:hive ? 2 : 1.4,
    attackTime:hive ? 1.07 : .14, attackRange:hive ? 11 : 20, accuracy:1,
    fireResist:40, coldResist:40, lightningResist:40, chaosResist:20,
    actorRule:{attackMode:'melee', primaryAction:actionId, damageParts}, actionRules:[action]};
  return {
    family:id, kind:hive ? 'hiveborn' : 'living-lightning', variant:'support', actor, actorData,
    actorLevel:source.levelRows[level - 1].levelRequirement,
    damageType, damageParts, attackMode:'melee', retarget:true,
    count:hive ? hivebornCounts[level - 1] : 1,
    limit:hive ? 12 + qualityBonus : lightningLimits[level - 1],
    duration:hive ? 10 : 5, cooldown:hive ? 5 : .2, storedUses:hive ? 1 : 5,
    conditions:{invulnerable:!hive, grantedEffect:effectId},
    ...(hive ? {} : {attacks:3 + qualityBonus, chains:3}),
  };
}
