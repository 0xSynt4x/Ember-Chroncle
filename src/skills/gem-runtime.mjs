import {pobRuntimeVaalProfile} from './pob-runtime-skills.mjs';
import {ANCESTRAL_TOTEMS} from './ancestral-totems.mjs';
import {isRecord} from '../core/util.mjs';

const runtimeFields = ['actionTimer', 'cooldownRemaining', 'castCount', 'vaalSouls', 'storedUses', 'reservationPool', 'trapCharges', 'trapChargeTimer',
  // Stored cooldown uses (Second Wind / Echoes of Creation): charges
  // refill one per cooldown period; cooldownCapacitySeen tracks the
  // last capacity so gaining +1 use grants the new charge once.
  'cooldownCharges', 'cooldownChargeTimer', 'cooldownCapacitySeen'];
// Cooldown traps store 3 uses (PoE original); charges refill one by one.
export const TRAP_CHARGE_CAP = 3;
const runtimePools = new Set(['mana', 'life', 'none']);
const isPlainRecord = value => isRecord(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function gemInstance(state, instanceId) {
  if (!isRecord(state) || !isRecord(state.gemInstances) ||
      typeof instanceId !== 'string' || !Object.hasOwn(state.gemInstances, instanceId)) {
    throw new RangeError('宝石实例不存在：' + instanceId);
  }
  const instance = state.gemInstances[instanceId];
  if (!isRecord(instance) || instance.id !== instanceId || typeof instance.definitionId !== 'string' ||
      !Number.isSafeInteger(instance.level) || instance.level < 1) {
    throw new TypeError('宝石实例数据无效：' + instanceId);
  }
  return instance;
}

function profileForInstance(instance) {
  // Vaal Ancestral Warchief restored from 3.19 has no PoB profile;
  // its soul data lives with the ancestral totem table.
  const ancestral = ANCESTRAL_TOTEMS[instance.definitionId]?.vaal;
  if (ancestral) return ancestral;
  return pobRuntimeVaalProfile(instance.definitionId, instance.level);
}

function expectedRuntimeFields(profile) {
  return profile ? [...runtimeFields, 'soulPreventionRemaining', 'vaalBaseCooldownRemaining'] : runtimeFields;
}

function assertSerializableRuntimeEntry(instanceId, runtime, instance) {
  const profile = profileForInstance(instance);
  if (!isPlainRecord(runtime)) throw new TypeError('宝石运行状态记录无效：' + instanceId);

  const keys = Reflect.ownKeys(runtime);
  const expected = expectedRuntimeFields(profile).sort();
  if (keys.some(key => typeof key !== 'string')) {
    throw new Error('宝石运行状态字段无效：' + instanceId);
  }
  const fields = [...keys].sort();
  if (fields.length !== expected.length || expected.some((field, index) => fields[index] !== field)) {
    throw new Error('宝石运行状态字段无效：' + instanceId);
  }
  for (const field of expected) {
    const descriptor = Object.getOwnPropertyDescriptor(runtime, field);
    if (!descriptor.enumerable || descriptor.writable !== true || !Object.hasOwn(descriptor, 'value')) {
      throw new Error('宝石运行状态不可序列化：' + instanceId);
    }
  }

  if (!Number.isFinite(runtime.actionTimer) || runtime.actionTimer < 0 || runtime.actionTimer > 10000 ||
      !Number.isFinite(runtime.cooldownRemaining) || runtime.cooldownRemaining < 0 || runtime.cooldownRemaining > 10000 ||
      !Number.isSafeInteger(runtime.castCount) || runtime.castCount < 0 || runtime.castCount > 1e12 ||
      !Number.isSafeInteger(runtime.vaalSouls) || runtime.vaalSouls < 0 || runtime.vaalSouls > 100000 ||
      !Number.isSafeInteger(runtime.storedUses) || runtime.storedUses < 0 || runtime.storedUses > 1000 ||
      !Number.isSafeInteger(runtime.trapCharges) || runtime.trapCharges < 0 || runtime.trapCharges > 10 ||
      !Number.isFinite(runtime.trapChargeTimer) || runtime.trapChargeTimer < 0 || runtime.trapChargeTimer > 10000 ||
      !Number.isSafeInteger(runtime.cooldownCharges) || runtime.cooldownCharges < 0 || runtime.cooldownCharges > 10 ||
      !Number.isFinite(runtime.cooldownChargeTimer) || runtime.cooldownChargeTimer < 0 || runtime.cooldownChargeTimer > 10000 ||
      !Number.isSafeInteger(runtime.cooldownCapacitySeen) || runtime.cooldownCapacitySeen < 1 || runtime.cooldownCapacitySeen > 10 ||
      !runtimePools.has(runtime.reservationPool)) {
    throw new Error('宝石运行状态数值无效：' + instanceId);
  }

  if (!profile) return;

  const totalSoulCapacity = profile.storedUseCapacity * profile.soulCost;
  const storedSoulValue = runtime.storedUses * profile.soulCost + runtime.vaalSouls;
  if (runtime.storedUses > profile.storedUseCapacity || runtime.vaalSouls >= profile.soulCost ||
      storedSoulValue > totalSoulCapacity ||
      !Number.isFinite(runtime.soulPreventionRemaining) || runtime.soulPreventionRemaining < 0 ||
      runtime.soulPreventionRemaining > profile.soulPreventionDuration ||
      !Number.isFinite(runtime.vaalBaseCooldownRemaining) ||
      runtime.vaalBaseCooldownRemaining < 0 || runtime.vaalBaseCooldownRemaining > 10000) {
    throw new Error('Vaal 宝石运行状态数值无效：' + instanceId);
  }
}

export function newGemRuntimeEntry(definitionId, level = 1) {
  const profile = typeof definitionId === 'string'
    ? ANCESTRAL_TOTEMS[definitionId]?.vaal
      ?? pobRuntimeVaalProfile(definitionId, level)
    : null;
  return {
    actionTimer: 0,
    cooldownRemaining: 0,
    castCount: 0,
    vaalSouls: 0,
    storedUses: 0,
    reservationPool: 'mana',
    trapCharges: TRAP_CHARGE_CAP,
    trapChargeTimer: 0,
    cooldownCharges: 1,
    cooldownChargeTimer: 0,
    cooldownCapacitySeen: 1,
    ...(profile ? {soulPreventionRemaining: 0, vaalBaseCooldownRemaining: 0} : {}),
  };
}

/** Return or lazily create the mutable runtime entry for a gem instance. */
export function gemRuntimeFor(state, instanceId) {
  const instance = gemInstance(state, instanceId);
  if (state.gemRuntime === undefined) state.gemRuntime = {};
  if (!isPlainRecord(state.gemRuntime)) throw new TypeError('宝石运行状态表无效。');
  if (!Object.hasOwn(state.gemRuntime, instanceId)) {
    state.gemRuntime[instanceId] = newGemRuntimeEntry(instance.definitionId, instance.level);
  }
  const runtime = state.gemRuntime[instanceId];
  if (isPlainRecord(runtime)) {
    if (runtime.trapCharges === undefined) runtime.trapCharges = TRAP_CHARGE_CAP;
    if (runtime.trapChargeTimer === undefined) runtime.trapChargeTimer = 0;
    if (runtime.cooldownCharges === undefined) runtime.cooldownCharges = 1;
    if (runtime.cooldownChargeTimer === undefined) runtime.cooldownChargeTimer = 0;
    if (runtime.cooldownCapacitySeen === undefined) runtime.cooldownCapacitySeen = 1;
    if (runtime.soulPreventionRemaining !== undefined
      && runtime.vaalBaseCooldownRemaining === undefined)
      runtime.vaalBaseCooldownRemaining = 0;
  }
  assertSerializableRuntimeEntry(instanceId, runtime, instance);
  return runtime;
}

export function validateGemRuntime(state) {
  if (!isRecord(state) || !isRecord(state.gemInstances) || !isPlainRecord(state.gemRuntime)) {
    throw new TypeError('宝石运行状态表无效。');
  }
  const runtimeIds = Reflect.ownKeys(state.gemRuntime);
  if (runtimeIds.some(instanceId => typeof instanceId !== 'string')) {
    throw new Error('宝石运行状态引用无效。');
  }
  for (const instanceId of runtimeIds) {
    const descriptor = Object.getOwnPropertyDescriptor(state.gemRuntime, instanceId);
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
      throw new Error('宝石运行状态不可序列化：' + instanceId);
    }
    if (!Object.hasOwn(state.gemInstances, instanceId)) {
      throw new Error('宝石运行状态引用无效：' + instanceId);
    }
    const instance = gemInstance(state, instanceId);
    assertSerializableRuntimeEntry(instanceId, descriptor.value, instance);
  }
  return true;
}

/** Return source-backed Vaal costs and capacities for this instance's level. */
export function vaalSkillProfile(state, instanceId) {
  const instance = gemInstance(state, instanceId);
  return profileForInstance(instance);
}

export function vaalSoulCost(state, instanceId) {
  return vaalSkillProfile(state, instanceId)?.soulCost ?? null;
}

export function vaalStoredUseCapacity(state, instanceId) {
  return vaalSkillProfile(state, instanceId)?.storedUseCapacity ?? null;
}

export function vaalSoulPreventionDuration(state, instanceId) {
  return vaalSkillProfile(state, instanceId)?.soulPreventionDuration ?? null;
}

export function vaalStoredUses(state, instanceId) {
  requireVaalProfile(state, instanceId);
  return gemRuntimeFor(state, instanceId).storedUses;
}

function requireVaalProfile(state, instanceId) {
  const profile = vaalSkillProfile(state, instanceId);
  if (!profile) throw new RangeError('宝石实例不是 Vaal 技能：' + instanceId);
  return profile;
}

export function canPayVaalSkill(state, instanceId) {
  const profile = vaalSkillProfile(state, instanceId);
  if (!profile) return false;
  const runtime = gemRuntimeFor(state, instanceId);
  return runtime.storedUses > 0 || runtime.vaalSouls >= profile.soulCost;
}

/** Pay one Vaal use and start its source-defined soul-prevention period.
 * Options: preventionFactor scales the prevention duration (Yaomac's
 * Accord reduced Soul Gain Prevention Duration); rageCost pays Rage
 * instead of Souls/stored uses (Hateforge Vaal Attack Skills). */
export function payVaalSkill(state, instanceId, options = {}) {
  const profile = requireVaalProfile(state, instanceId);
  const runtime = gemRuntimeFor(state, instanceId);
  if (options.rageCost != null) {
    if (!state.rage || state.rage.value < options.rageCost) return false;
    state.rage.value -= options.rageCost;
  } else if (runtime.storedUses > 0) {
    runtime.storedUses--;
  } else if (runtime.vaalSouls >= profile.soulCost) {
    runtime.vaalSouls -= profile.soulCost;
  } else {
    return false;
  }
  runtime.soulPreventionRemaining = profile.soulPreventionDuration
    * (options.preventionFactor ?? 1);
  return true;
}

/** Add souls up to the combined stored-use and partial-soul capacity. */
export function gainVaalSouls(state, instanceId, amount, options = {}) {
  const profile = requireVaalProfile(state, instanceId);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100000) {
    throw new RangeError('Vaal 灵魂数量无效。');
  }
  const runtime = gemRuntimeFor(state, instanceId);
  if ((runtime.soulPreventionRemaining > 0 && !options.bypassPrevention) || amount === 0) return 0;

  const currentSouls = runtime.storedUses * profile.soulCost + runtime.vaalSouls;
  const soulCapacity = profile.storedUseCapacity * profile.soulCost;
  const acceptedSouls = Math.min(amount, soulCapacity - currentSouls);
  const totalSouls = currentSouls + acceptedSouls;
  runtime.storedUses = Math.floor(totalSouls / profile.soulCost);
  runtime.vaalSouls = totalSouls % profile.soulCost;
  return acceptedSouls;
}

/** Advance this instance's remaining soul-prevention time. */
export function advanceVaalSoulPrevention(state, instanceId, seconds) {
  requireVaalProfile(state, instanceId);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 10000) {
    throw new RangeError('Vaal 灵魂防止期时间无效。');
  }
  const runtime = gemRuntimeFor(state, instanceId);
  runtime.soulPreventionRemaining = Math.max(0, runtime.soulPreventionRemaining - seconds);
  return runtime.soulPreventionRemaining;
}
