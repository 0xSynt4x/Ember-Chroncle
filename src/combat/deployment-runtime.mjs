import {isRecord} from '../core/util.mjs';
const DEPLOYMENT_VERSION = 3;
const MAX_INSTANCES = 1000;
const MAX_COUNT = 1000;
const MAX_DURATION = 86400;
const MAX_CLOCK = 1e12;
const MAX_SOURCE_LENGTH = 120;
const STATE_KEYS = ['version', 'elapsed', 'targetAt', 'nextId', 'instances'];
const INSTANCE_KEYS = [
  'id', 'kind', 'sourceId', 'definitionId', 'level', 'count', 'duration', 'interval', 'cooldown',
  'detonation', 'targetAt', 'startedAt', 'expiresAt', 'status', 'detonatedAt', 'cooldownUntil',
  'hp', 'maxHp', 'attached', 'attachedDuration', 'detachedDuration', 'attachedRemaining',
  'detachedRemaining', 'detachedElapsed', 'pulseElapsed', 'castCost', 'ownerAreaPct',
];

export const DEPLOYMENT_KINDS = Object.freeze(['trap', 'mine', 'totem', 'brand', 'summon', 'mirage']);
export const DEPLOYMENT_DETONATION_STATES = Object.freeze(['none', 'armed', 'detonated']);

const kindSet = new Set(DEPLOYMENT_KINDS);
const detonationSet = new Set(DEPLOYMENT_DETONATION_STATES);
const hasExactKeys = (value, expected) => {
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every(key => Object.hasOwn(value, key));
};
const validClock = value => Number.isFinite(value) && value >= 0 && value <= MAX_CLOCK;
const validTarget = value => value === null || validClock(value);
const validSource = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_SOURCE_LENGTH;
const validDuration = value => value === null || Number.isFinite(value) && value > 0 && value <= MAX_DURATION;
const validInterval = validDuration;
const sameTime = (left, right) => Math.abs(left - right) <= 1e-7;
const validOptionalSource = value => value === null || validSource(value);
const validLevel = value => value === null ||
  Number.isSafeInteger(value) && value >= 1 && value <= 1000;
const validNonNegative = (value, max = MAX_DURATION) =>
  Number.isFinite(value) && value >= 0 && value <= max;

function invalid(message) {
  throw new TypeError(message);
}

function deploymentSpec(spec, targetAt) {
  if (!isRecord(spec)) invalid('部署参数必须是对象。');
  const {kind, sourceId, definitionId = null, skillId = null, level = null, count = 1,
    interval = null, cooldown = 0, hp = null, maxHp = null,
    castCost = 0, ownerAreaPct = 0} = spec;
  const detonation = spec.detonation ?? (kind === 'trap' || kind === 'mine' ? 'armed' : 'none');
  const requestedTarget = spec.targetAt === undefined ? targetAt : spec.targetAt;
  if (!kindSet.has(kind)) invalid('部署种类无效。');
  if (!validSource(sourceId) || !validOptionalSource(definitionId)
      || !validOptionalSource(skillId) || !validLevel(level)) {
    invalid('部署来源无效。');
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_COUNT ||
      ((kind === 'brand' || kind === 'totem') && count !== 1)) invalid('部署数量无效。');
  if (!validInterval(interval)) invalid('部署行动间隔无效。');
  if (!Number.isFinite(cooldown) || cooldown < 0 || cooldown > MAX_DURATION) invalid('部署冷却时间无效。');
  if (!detonationSet.has(detonation) || detonation === 'detonated') invalid('部署引爆状态无效。');
  if ((kind === 'trap' || kind === 'mine') !== (detonation === 'armed')) invalid('部署引爆状态与种类不符。');
  if (!validTarget(requestedTarget) || requestedTarget === null || requestedTarget !== targetAt) {
    invalid('部署目标必须绑定当前敌人。');
  }
  if (!validNonNegative(castCost, 1e12) || !validNonNegative(ownerAreaPct, 10) ||
      (kind !== 'totem' && ownerAreaPct !== 0)) invalid('部署快照无效。');
  // Totems are targetable actors with a life pool; traps, mines and
  // brands cannot be attacked. Brands and totems are individual actors,
  // never an aggregate count, so attachment, life and buff snapshots
  // always belong to exactly one deployment.
  if (kind === 'totem') {
    if (!Number.isFinite(maxHp) || maxHp <= 0 || maxHp > 1e12 ||
      !Number.isFinite(hp) || hp <= 0 || hp > maxHp) invalid('图腾生命无效。');
  } else if (hp !== null || maxHp !== null) invalid('只有图腾有生命池。');

  let duration = spec.duration === undefined ? null : spec.duration;
  let attached = null;
  let attachedDuration = null;
  let detachedDuration = null;
  let attachedRemaining = null;
  let detachedRemaining = null;
  if (kind === 'brand') {
    attached = spec.attached === undefined ? true : spec.attached;
    attachedDuration = spec.attachedDuration === undefined ? duration : spec.attachedDuration;
    detachedDuration = spec.detachedDuration === undefined
      ? attachedDuration : spec.detachedDuration;
    if (duration === null) duration = attachedDuration;
    attachedRemaining = spec.attachedRemaining === undefined
      ? attachedDuration : spec.attachedRemaining;
    detachedRemaining = spec.detachedRemaining === undefined
      ? detachedDuration : spec.detachedRemaining;
    if (typeof attached !== 'boolean' ||
        !validDuration(duration) || !validDuration(attachedDuration) ||
        !validDuration(detachedDuration) ||
        (duration === null) !== (attachedDuration === null) ||
        (duration === null) !== (detachedDuration === null) ||
        (duration !== null && !sameTime(duration, attachedDuration)) ||
        (attachedDuration === null
          ? attachedRemaining !== null || detachedRemaining !== null
          : !validNonNegative(attachedRemaining) || attachedRemaining <= 0 ||
            attachedRemaining > attachedDuration + 1e-7 ||
            !validNonNegative(detachedRemaining) || detachedRemaining <= 0 ||
            detachedRemaining > detachedDuration + 1e-7)) {
      invalid('烙印附着计时无效。');
    }
  } else {
    if (!validDuration(duration) ||
        spec.attached !== undefined && spec.attached !== null ||
        spec.attachedDuration !== undefined && spec.attachedDuration !== null ||
        spec.detachedDuration !== undefined && spec.detachedDuration !== null ||
        spec.attachedRemaining !== undefined && spec.attachedRemaining !== null ||
        spec.detachedRemaining !== undefined && spec.detachedRemaining !== null) {
      invalid('部署持续时间无效。');
    }
  }
  const detachedElapsed = spec.detachedElapsed === undefined
    ? kind === 'brand' && detachedDuration !== null
      ? Math.max(0, detachedDuration - detachedRemaining) : 0
    : spec.detachedElapsed;
  const pulseElapsed = spec.pulseElapsed === undefined ? 0 : spec.pulseElapsed;
  if (!validNonNegative(detachedElapsed) || !validNonNegative(pulseElapsed) ||
      (kind !== 'brand' && detachedElapsed !== 0) ||
      (kind === 'brand' && detachedDuration !== null &&
        !sameTime(detachedElapsed, detachedDuration - detachedRemaining))) {
    invalid('部署计时快照无效。');
  }
  return {kind, sourceId, definitionId, skillId: skillId ?? definitionId, level, count, duration, interval, cooldown,
    detonation, targetAt: requestedTarget, hp, maxHp, attached, attachedDuration,
    detachedDuration, attachedRemaining, detachedRemaining, detachedElapsed,
    pulseElapsed, castCost, ownerAreaPct};
}

function validInstance(instance, state, now) {
  if (!isRecord(instance) ||
    !(hasExactKeys(instance, INSTANCE_KEYS)
      || hasExactKeys(instance, [...INSTANCE_KEYS, 'skillId'])) ||
    (Object.hasOwn(instance, 'skillId') && instance.skillId !== null
      && !validSource(instance.skillId)) ||
    !Number.isSafeInteger(instance.id) || instance.id < 1 || instance.id >= state.nextId ||
    !kindSet.has(instance.kind) || !validSource(instance.sourceId) ||
    !validOptionalSource(instance.definitionId) || !validLevel(instance.level) ||
    !Number.isSafeInteger(instance.count) || instance.count < 1 || instance.count > MAX_COUNT ||
    ((instance.kind === 'brand' || instance.kind === 'totem') && instance.count !== 1) ||
    !validClock(instance.startedAt) || instance.startedAt > now ||
    ((instance.kind !== 'totem' && instance.kind !== 'mirage') && instance.startedAt < instance.targetAt) ||
    !validDuration(instance.duration) || !validInterval(instance.interval) || !validTarget(instance.targetAt) ||
    instance.targetAt === null ||
    ((instance.kind !== 'totem' && instance.kind !== 'mirage') && instance.targetAt !== state.targetAt) ||
    !Number.isFinite(instance.cooldown) || instance.cooldown < 0 || instance.cooldown > MAX_DURATION ||
    !detonationSet.has(instance.detonation) ||
    !validNonNegative(instance.detachedElapsed) ||
    !validNonNegative(instance.pulseElapsed) ||
    !validNonNegative(instance.castCost, 1e12) ||
    !validNonNegative(instance.ownerAreaPct, 10) ||
    (instance.kind !== 'totem' && instance.ownerAreaPct !== 0) ||
    (instance.kind === 'totem'
      ? !Number.isFinite(instance.maxHp) || instance.maxHp <= 0 || instance.maxHp > 1e12 ||
        !Number.isFinite(instance.hp) || instance.hp <= 0 || instance.hp > instance.maxHp
      : instance.hp !== null || instance.maxHp !== null)) return false;

  if (instance.kind === 'brand') {
    if (typeof instance.attached !== 'boolean' ||
        !validDuration(instance.attachedDuration) ||
        !validDuration(instance.detachedDuration) ||
        (instance.duration === null) !== (instance.attachedDuration === null) ||
        (instance.duration === null) !== (instance.detachedDuration === null)) return false;
    if (instance.duration === null) {
      if (instance.attachedRemaining !== null || instance.detachedRemaining !== null ||
          instance.detachedElapsed !== 0 || instance.expiresAt !== null) return false;
    } else {
      const remaining = instance.attached
        ? instance.attachedRemaining : instance.detachedRemaining;
      if (!sameTime(instance.duration, instance.attachedDuration) ||
          !validNonNegative(instance.attachedRemaining) ||
          instance.attachedRemaining <= 0 ||
          instance.attachedRemaining > instance.attachedDuration + 1e-7 ||
          !validNonNegative(instance.detachedRemaining) ||
          instance.detachedRemaining <= 0 ||
          instance.detachedRemaining > instance.detachedDuration + 1e-7 ||
          !sameTime(instance.detachedElapsed,
            instance.detachedDuration - instance.detachedRemaining) ||
          !validClock(instance.expiresAt) ||
          !sameTime(instance.expiresAt, now + remaining)) return false;
    }
  } else {
    if (instance.attached !== null || instance.attachedDuration !== null ||
        instance.detachedDuration !== null || instance.attachedRemaining !== null ||
        instance.detachedRemaining !== null || instance.detachedElapsed !== 0) return false;
    if (instance.duration === null ? instance.expiresAt !== null :
        !validClock(instance.expiresAt) ||
        !sameTime(instance.expiresAt, instance.startedAt + instance.duration)) return false;
  }

  if (instance.status === 'active') {
    const armedKind = instance.kind === 'trap' || instance.kind === 'mine';
    return (armedKind ? instance.detonation === 'armed' : instance.detonation === 'none') &&
      instance.detonatedAt === null && instance.cooldownUntil === null &&
      (instance.expiresAt === null || instance.expiresAt > now);
  }

  if (instance.status === 'cooldown') {
    const armedKind = instance.kind === 'trap' || instance.kind === 'mine';
    return armedKind && instance.kind !== 'brand' && instance.detonation === 'detonated' &&
      validClock(instance.detonatedAt) &&
      instance.detonatedAt >= instance.startedAt && instance.detonatedAt <= now &&
      validClock(instance.cooldownUntil) && instance.cooldownUntil >= now &&
      sameTime(instance.cooldownUntil, instance.detonatedAt + instance.cooldown);
  }

  return false;
}

export const newDeployments = ({targetAt = null, elapsed = 0} = {}) => {
  if (!validClock(elapsed)) invalid('部署时钟无效。');
  if (!validTarget(targetAt) || targetAt !== null && targetAt > elapsed) invalid('部署目标时刻无效。');
  return {version: DEPLOYMENT_VERSION, elapsed, targetAt, nextId: 1, instances: []};
};

export function validateDeployments(state, now = state?.elapsed) {
  if (!isRecord(state) || !hasExactKeys(state, STATE_KEYS) || state.version !== DEPLOYMENT_VERSION ||
    !validClock(state.elapsed) || !validClock(now) || now !== state.elapsed ||
    !validTarget(state.targetAt) || state.targetAt !== null && state.targetAt > now ||
    state.targetAt === null && Array.isArray(state.instances) && state.instances.length > 0 ||
    !Number.isSafeInteger(state.nextId) || state.nextId < 1 || state.nextId > 1e9 ||
    !Array.isArray(state.instances) || state.instances.length > MAX_INSTANCES) return false;
  const ids = new Set();
  return state.instances.every(instance => {
    if (ids.has(instance?.id)) return false;
    ids.add(instance?.id);
    return validInstance(instance, state, now);
  });
}

export function advanceDeployments(state, seconds) {
  if (!validateDeployments(state) || !Number.isFinite(seconds) || seconds < 0 ||
    state.elapsed + seconds > MAX_CLOCK) invalid('部署推进参数无效。');

  const start = state.elapsed;
  const end = start + seconds;
  const events = [];
  state.instances = state.instances.filter(instance => {
    if (instance.status === 'active' && instance.kind === 'brand' &&
        instance.duration !== null) {
      const remaining = instance.attached
        ? instance.attachedRemaining : instance.detachedRemaining;
      if (remaining <= seconds + 1e-9) {
        events.push({type: 'expired', id: instance.id, kind: instance.kind,
          sourceId: instance.sourceId, count: instance.count,
          at: start + Math.min(seconds, remaining)});
        return false;
      }
      if (instance.attached) {
        instance.attachedRemaining -= seconds;
        instance.pulseElapsed += seconds;
      } else {
        instance.detachedRemaining -= seconds;
        instance.detachedElapsed += seconds;
      }
      instance.expiresAt = end + (instance.attached
        ? instance.attachedRemaining : instance.detachedRemaining);
      return true;
    }
    if (instance.status === 'active' &&
        (instance.kind === 'totem' || instance.kind === 'mirage')) {
      instance.pulseElapsed += seconds;
    }
    if (instance.status === 'active' && instance.expiresAt !== null && instance.expiresAt <= end) {
      events.push({type: 'expired', id: instance.id, kind: instance.kind, sourceId: instance.sourceId, count: instance.count, at: instance.expiresAt});
      return false;
    }
    if (instance.status === 'cooldown' && instance.cooldownUntil <= end) {
      events.push({type: 'cooldown-ready', id: instance.id, kind: instance.kind, sourceId: instance.sourceId, at: instance.cooldownUntil});
      return false;
    }
    return true;
  });
  state.elapsed = end;
  events.sort((left, right) => left.at - right.at || left.id - right.id);
  return events;
}

export function deploy(state, spec) {
  if (!validateDeployments(state)) invalid('部署状态无效。');
  const data = deploymentSpec(spec, state.targetAt);
  const initialRemaining = data.kind === 'brand'
    ? data.attached ? data.attachedRemaining : data.detachedRemaining
    : data.duration;
  if (initialRemaining !== null && state.elapsed + initialRemaining > MAX_CLOCK) {
    invalid('部署到期时刻无效。');
  }
  if (state.instances.length >= MAX_INSTANCES) invalid('部署实例数量超出限制。');
  const instance = {
    id: state.nextId++,
    ...data,
    startedAt: state.elapsed,
    expiresAt: initialRemaining === null ? null : state.elapsed + initialRemaining,
    status: 'active',
    detonatedAt: null,
    cooldownUntil: null,
  };
  state.instances.push(instance);
  return {...instance};
}

export function detonateDeployment(state, id) {
  if (!validateDeployments(state) || !Number.isSafeInteger(id) || id < 1) invalid('部署引爆参数无效。');
  const instance = state.instances.find(candidate => candidate.id === id);
  if (!instance || instance.status !== 'active' || instance.detonation !== 'armed') return null;
  if (state.elapsed + instance.cooldown > MAX_CLOCK) invalid('部署冷却时刻无效。');
  instance.detonation = 'detonated';
  instance.status = 'cooldown';
  instance.detonatedAt = state.elapsed;
  instance.cooldownUntil = state.elapsed + instance.cooldown;
  return {...instance};
}

export function removeDeployment(state, id) {
  if (!validateDeployments(state) || !Number.isSafeInteger(id) || id < 1) invalid('部署移除参数无效。');
  const index = state.instances.findIndex(instance => instance.id === id);
  if (index < 0) return null;
  return {...state.instances.splice(index, 1)[0]};
}

export function setDeploymentTarget(state, targetAt) {
  if (!validateDeployments(state) || !validTarget(targetAt) || targetAt !== null && targetAt > state.elapsed) {
    invalid('部署目标参数无效。');
  }
  if (targetAt !== null && state.targetAt !== null && targetAt < state.targetAt) invalid('部署目标时刻不能倒退。');
  // Totems and mirages are actors with a duration: they stay up across
  // packs until they expire or die (original behaviour). Traps, mines
  // and brands are bound to the current enemy and clear with it.
  const removed = [];
  state.instances = state.instances.filter(instance => {
    if (targetAt !== null && (instance.kind === 'totem' || instance.kind === 'mirage')
        && instance.status === 'active') return true;
    removed.push({...instance});
    return false;
  });
  state.targetAt = targetAt;
  return removed;
}

export function serializeDeployments(state) {
  if (!validateDeployments(state)) invalid('部署存档状态无效。');
  return JSON.stringify(state);
}

export function deserializeDeployments(serialized) {
  const state = typeof serialized === 'string' ? JSON.parse(serialized) : structuredClone(serialized);
  if (!validateDeployments(state)) invalid('部署存档记录无效。');
  return state;
}
