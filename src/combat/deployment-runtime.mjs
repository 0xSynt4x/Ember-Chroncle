const DEPLOYMENT_VERSION = 2;
const MAX_INSTANCES = 1000;
const MAX_COUNT = 1000;
const MAX_DURATION = 86400;
const MAX_CLOCK = 1e12;
const MAX_SOURCE_LENGTH = 120;
const STATE_KEYS = ['version', 'elapsed', 'targetAt', 'nextId', 'instances'];
const INSTANCE_KEYS = [
  'id', 'kind', 'sourceId', 'count', 'duration', 'interval', 'cooldown', 'detonation', 'targetAt',
  'startedAt', 'expiresAt', 'status', 'detonatedAt', 'cooldownUntil', 'hp', 'maxHp',
];

export const DEPLOYMENT_KINDS = Object.freeze(['trap', 'mine', 'totem', 'brand', 'summon', 'mirage']);
export const DEPLOYMENT_DETONATION_STATES = Object.freeze(['none', 'armed', 'detonated']);

const kindSet = new Set(DEPLOYMENT_KINDS);
const detonationSet = new Set(DEPLOYMENT_DETONATION_STATES);
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const hasExactKeys = (value, expected) => {
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every(key => Object.hasOwn(value, key));
};
const validClock = value => Number.isFinite(value) && value >= 0 && value <= MAX_CLOCK;
const validTarget = value => value === null || validClock(value);
const validSource = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_SOURCE_LENGTH;
const validDuration = value => value === null || Number.isFinite(value) && value > 0 && value <= MAX_DURATION;
const validInterval = value => value === null || Number.isFinite(value) && value > 0 && value <= MAX_DURATION;
const sameTime = (left, right) => Math.abs(left - right) <= 1e-9;

function invalid(message) {
  throw new TypeError(message);
}

function deploymentSpec(spec, targetAt) {
  if (!isRecord(spec)) invalid('部署参数必须是对象。');
  const {kind, sourceId, count = 1, duration = null, interval = null, cooldown = 0,
    hp = null, maxHp = null} = spec;
  const detonation = spec.detonation ?? (kind === 'trap' || kind === 'mine' ? 'armed' : 'none');
  const requestedTarget = spec.targetAt === undefined ? targetAt : spec.targetAt;
  if (!kindSet.has(kind)) invalid('部署种类无效。');
  if (!validSource(sourceId)) invalid('部署来源无效。');
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_COUNT) invalid('部署数量无效。');
  if (!validDuration(duration)) invalid('部署持续时间无效。');
  if (!validInterval(interval)) invalid('部署行动间隔无效。');
  if (!Number.isFinite(cooldown) || cooldown < 0 || cooldown > MAX_DURATION) invalid('部署冷却时间无效。');
  if (!detonationSet.has(detonation) || detonation === 'detonated') invalid('部署引爆状态无效。');
  if ((kind === 'trap' || kind === 'mine') !== (detonation === 'armed')) invalid('部署引爆状态与种类不符。');
  if (!validTarget(requestedTarget) || requestedTarget === null || requestedTarget !== targetAt) {
    invalid('部署目标必须绑定当前敌人。');
  }
  // Totems are targetable actors with a life pool (hp/maxHp cover the
  // whole count); traps, mines and brands cannot be attacked.
  if (kind === 'totem') {
    if (!Number.isFinite(maxHp) || maxHp <= 0 || maxHp > 1e12 ||
      !Number.isFinite(hp) || hp <= 0 || hp > maxHp) invalid('图腾生命无效。');
  } else if (hp !== null || maxHp !== null) invalid('只有图腾有生命池。');
  return {kind, sourceId, count, duration, interval, cooldown, detonation, targetAt: requestedTarget, hp, maxHp};
}

function validInstance(instance, state, now) {
  if (!isRecord(instance) || !hasExactKeys(instance, INSTANCE_KEYS) ||
    !Number.isSafeInteger(instance.id) || instance.id < 1 || instance.id >= state.nextId ||
    !kindSet.has(instance.kind) || !validSource(instance.sourceId) ||
    !Number.isSafeInteger(instance.count) || instance.count < 1 || instance.count > MAX_COUNT ||
    !validClock(instance.startedAt) || instance.startedAt > now ||
    ((instance.kind !== 'totem' && instance.kind !== 'mirage') && instance.startedAt < instance.targetAt) ||
    !validDuration(instance.duration) || !validInterval(instance.interval) || !validTarget(instance.targetAt) ||
    instance.targetAt === null ||
    ((instance.kind !== 'totem' && instance.kind !== 'mirage') && instance.targetAt !== state.targetAt) ||
    !Number.isFinite(instance.cooldown) || instance.cooldown < 0 || instance.cooldown > MAX_DURATION ||
    !detonationSet.has(instance.detonation) ||
    (instance.kind === 'totem'
      ? !Number.isFinite(instance.maxHp) || instance.maxHp <= 0 || instance.maxHp > 1e12 ||
        !Number.isFinite(instance.hp) || instance.hp <= 0 || instance.hp > instance.maxHp
      : instance.hp !== null || instance.maxHp !== null)) return false;

  if (instance.duration === null ? instance.expiresAt !== null :
      !validClock(instance.expiresAt) || !sameTime(instance.expiresAt, instance.startedAt + instance.duration)) return false;

  if (instance.status === 'active') {
    const armedKind = instance.kind === 'trap' || instance.kind === 'mine';
    return (armedKind ? instance.detonation === 'armed' : instance.detonation === 'none') &&
      instance.detonatedAt === null && instance.cooldownUntil === null &&
      (instance.expiresAt === null || instance.expiresAt > now);
  }

  if (instance.status === 'cooldown') {
    const armedKind = instance.kind === 'trap' || instance.kind === 'mine';
    return armedKind && instance.detonation === 'detonated' && validClock(instance.detonatedAt) &&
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

  const end = state.elapsed + seconds;
  const events = [];
  state.instances = state.instances.filter(instance => {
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
  if (data.duration !== null && state.elapsed + data.duration > MAX_CLOCK) invalid('部署到期时刻无效。');
  if (state.instances.length >= MAX_INSTANCES) invalid('部署实例数量超出限制。');
  const instance = {
    id: state.nextId++,
    ...data,
    startedAt: state.elapsed,
    expiresAt: data.duration === null ? null : state.elapsed + data.duration,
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
