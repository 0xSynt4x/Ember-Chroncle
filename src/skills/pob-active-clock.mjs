import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_ACTIVE_DAMAGE_REGISTRY, pobActiveEncounter} from './pob-active-damage.mjs';
import {activeSource, damageGems} from './pob-active-source.mjs';
import {channelLimit} from './pob-active-segments.mjs';
import {resolveActiveUse} from './pob-active-combat.mjs';
import {vaalBaseSkillId} from './vaal-base.mjs';

const byId = new Map(damageGems.map(gem => [gem.id, gem]));
const timelines = new WeakMap();
const types = ['physical', 'cold', 'fire', 'lightning', 'chaos'];
const finite = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const integer = (n, max) => Number.isSafeInteger(n) && finite(n, 0, max);
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const only = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key));
const assertState = condition => {
  if (!condition) throw Error('主动技能的来源、阶段或延迟结算状态无效。');
};

function actionIds(context) {
  if (!context) return [];
  return [context.skill.id, vaalBaseSkillId(context.instance.definitionId)]
    .filter(id => id && Object.hasOwn(POB_ACTIVE_DAMAGE_REGISTRY, id));
}

// Live accumulators retain the source that last produced them. A still-active
// orb may use a higher gem level than its now-upgraded/downgraded gem body.
export function storeActiveState(state, instanceId, action, options) {
  const previous = state.pobActiveSkillState[instanceId] || {};
  const source = {id:action.id, level:action.level, quality:action.quality,
    plagueMaxPct:options.plagueBearerMaxPct || 0};
  const next = {}, provenance = {};
  for (const [key, value] of Object.entries(action.state)) {
    if (key === 'source') continue;
    next[key] = value;
    // Vaal and normal casts share the instance. Fields a new version does
    // not change still belong to the source that actually produced them.
    provenance[key] = Object.is(previous[key], value) && previous.source?.[key]
      ? previous.source[key] : source;
    if ((key === 'stage' || key === 'tick') && action.channel) provenance[key] = source;
  }
  if (Object.keys(next).length) next.source = provenance;
  state.pobActiveSkillState[instanceId] = next;
}

const timerKinds = new Set(['orb','lightning-orb','mirages','ragestorm',
  'capture-projectiles','wait-for-shock','volley']);
export function activeTimerSpec(event, action) {
  if (!timerKinds.has(event.kind)) return null;
  const duration = event.duration ?? action.duration;
  const interval = event.interval ?? (event.kind === 'lightning-orb' ? .5
    : event.kind === 'mirages' ? .5 : event.kind === 'wait-for-shock' ? .25 : null);
  if (!Number.isFinite(interval) || interval <= 0 ||
      duration !== null && (!Number.isFinite(duration) || duration <= 0)) return null;
  const remaining = Number.isSafeInteger(event.remaining) ? event.remaining : 1000;
  if (remaining <= 0) return null;
  return {kind:event.kind, duration, interval, remaining};
}

function timeline(action, options) {
  const segments = options.excludeCorpseSegments
    ? action.segments.filter(segment => segment.origin !== 'corpse') : action.segments;
  const entries = segments.map(segment => ({segment, delay:segment.delay, dots:[]}));
  const byIndex = new Map(entries.map(entry => [entry.segment.index, entry]));
  for (const dot of action.dots) {
    // Corpse filtering preserves source indices. Looking up by array offset
    // would bind a later DoT to the wrong hit after an earlier corpse is gone.
    const entry = byIndex.get(dot.sourceSegment);
    if (options.excludeCorpseSegments && dot.sourceSegment !== undefined && !entry) continue;
    if (entry && (dot.delay || 0) === entry.delay) entry.dots.push(dot);
    else if (!dot.requiresHit) entries.push({segment:null, delay:dot.delay || 0, dots:[dot]});
  }
  return entries.sort((a, b) => a.delay - b.delay);
}

// Saves store one set of source inputs per use, never precomputed hit damage.
// On restore the same source rows rebuild all remaining parts without RNG rolls.
function entriesFor(cast) {
  if (!timelines.has(cast)) timelines.set(cast, timeline(resolveActiveUse(cast.id, cast.options), cast.options));
  return timelines.get(cast);
}

export function scheduleActiveUse(state, action, options, repeats, exert, pool) {
  const enemy = state.enemy;
  const instanceId = state.activeGemInstanceId;
  const cast = {instanceId, id:action.id, at:state.elapsed, actionCount:state.actionCount,
    options, repeats, exert, pool, next:0};
  const entries = timeline(action, options);
  while (cast.next < entries.length && entries[cast.next].delay <= 1e-9) cast.next++;
  if (cast.next < entries.length) {
    enemy.activeQueue ??= [];
    if (action.events.some(event => event.kind === 'replace-blade-timer')) {
      enemy.activeQueue = enemy.activeQueue.filter(other => other.instanceId !== instanceId);
    }
    // Persistent instances cap/replace oldest instead of restacking a full
    // tick sequence per recast (Cremation 3 geysers, Firestorm 3 storms,
    // Tornado/Galvanic Field/Hydrosphere/Orb of Storms 1).
    const instanceCaps = {'pob-cremation':3, 'pob-firestorm':3, 'pob-tornado':1,
      'pob-galvanic-field':1, 'pob-hydrosphere':1, 'pob-orb-of-storms':1,
      'pob-blade-vortex':1, 'pob-vaal-blade-vortex':1};
    const cap = instanceCaps[action.id];
    if (cap) {
      const mine = enemy.activeQueue.filter(other => other.instanceId === instanceId);
      const excess = mine.length - (cap - 1);
      if (excess > 0) {
        const drop = new Set(mine.slice(0, excess));
        enemy.activeQueue = enemy.activeQueue.filter(other => !drop.has(other));
      }
    }
    timelines.set(cast, entries);
    enemy.activeQueue.push(cast);
  }
  return {cast, entries:entries.slice(0, cast.next)};
}

export function takeReadySegments(state) {
  const enemy = state.enemy;
  if (!enemy.activeQueue?.length) return [];
  const ready = [];
  enemy.activeQueue = enemy.activeQueue.filter(cast => {
    const entries = entriesFor(cast);
    while (cast.next < entries.length && cast.at + entries[cast.next].delay <= state.elapsed + 1e-9) {
      const entry = entries[cast.next++];
      ready.push({at:cast.at + entry.delay, cast, entry});
    }
    return cast.next < entries.length;
  });
  return ready.sort((left, right) => left.at - right.at);
}

export function clearUnequippedActions(state, equipped) {
  for (const id of Object.keys(state.pobActiveSkillState)) {
    if (!equipped.has(id)) delete state.pobActiveSkillState[id];
  }
  const enemy = state.enemy;
  if (!enemy) return;
  if (enemy.activeQueue) enemy.activeQueue = enemy.activeQueue.filter(cast => equipped.has(cast.instanceId));
  if (enemy.activeTimers) enemy.activeTimers = enemy.activeTimers.filter(timer => equipped.has(timer.instanceId));
  if (enemy.ailments) enemy.ailments = enemy.ailments.filter(effect => !effect.instanceId || equipped.has(effect.instanceId));
}

export function resetEncounterActions(state) {
  for (const [id, current] of Object.entries(state.pobActiveSkillState)) {
    const next = {};
    for (const key of ['lastElement', 'plague', 'trauma', 'traumaUntil', 'bloodCharges']) {
      if (current[key] !== undefined) next[key] = current[key];
    }
    if (Object.keys(next).length) next.source = Object.fromEntries(
      Object.keys(next).map(key => [key, current.source?.[key]]));
    state.pobActiveSkillState[id] = next;
  }
}

function validateInstanceState(id, state, level, quality, elapsed, plagueMaxPct = 0, allowedIds = [id]) {
  assertState(record(state) && Object.hasOwn(POB_ACTIVE_DAMAGE_REGISTRY, id));
  if (Object.keys(state).length === 0) return;
  assertState(only(state.source, Object.keys(state).filter(key => key !== 'source')));
  for (const [key, value] of Object.entries(state)) {
    if (key === 'source') continue;
    const provenance = state.source[key];
    assertState(only(provenance, ['id','level','quality','plagueMaxPct'])
      && allowedIds.includes(provenance.id)
      && integer(provenance.level, GEM_LEVEL_DATA[provenance.id].sourceLevelRows.length)
      && provenance.level > 0 && integer(provenance.quality, 100)
      && [0,.2].includes(provenance.plagueMaxPct));
    const source = activeSource(byId.get(provenance.id), provenance);
    const {stats, effectId} = source;
    const limits = {};
    if (source.skillTypes.includes('Channel')) {
      limits.stage = channelLimit(source) || 1e12;
      limits.tick = 1e12;
      if (key === 'stage' || key === 'tick')
        assertState(integer(state.tick, 1e12) && integer(state.stage, Math.min(limits.stage, state.tick)));
    }
    if (effectId === 'WintertideBrand') limits.stage = stats.winter_brand_max_number_of_stages;
    if (effectId === 'DarkPactAltX') limits.ruin = 6;
    if (effectId.startsWith('InfernalBlow')) limits.infernalStacks = 5;
    if (effectId.startsWith('PenanceBrand')) limits.energy = 20;
    if (effectId.startsWith('BladeVortex') || effectId === 'VaalBladeVortex') limits.blades = stats.maximum_number_of_spinning_blades ?? 10;
    if (effectId.startsWith('Reap') || effectId === 'VaalReap') limits.bloodCharges = 9;
    if (stats.trauma_strike_self_damage_per_trauma) limits.trauma = stats.lose_all_trauma_at_X_trauma ?? 1e6;
    limits.fuses = stats.explosive_arrow_stack_limit;
    limits.spikes = stats.spike_slam_max_spikes;
    limits.orbHits = stats.orb_of_storms_maximum_number_of_hits;
    limits.gatheringLightning = stats.static_strike_maximum_gathering_lightning_stacks;
    if (key === 'lastElement') {
      assertState(['ElementalHit','ReaveAltX','WildStrike','WildStrikeAltX','TornadoAltY'].includes(effectId)
        && ['fire','cold','lightning'].includes(value));
    } else if (key === 'orbAges') {
      assertState(effectId.startsWith('StormBurst') && Array.isArray(value) && value.length <= 1024 && value.every(age => finite(age, 0, 3600)));
    } else if (key === 'fireTime') assertState(effectId === 'WinterOrb' && finite(value, 0, 10));
    else if (key === 'plagueCountedPoison') assertState(effectId === 'PlagueBearer' && finite(value, 0, 1e12));
    else if (key === 'plague') assertState(effectId === 'PlagueBearer' && finite(value, 0,
      stats.corrosive_shroud_maximum_stored_poison_damage * (1 + provenance.plagueMaxPct)));
    else if (key === 'traumaUntil') assertState(limits.trauma && finite(value, 0, elapsed + 3600));
    else if (key === 'bloodChargesUntil') assertState(effectId === 'VaalReap' && finite(value, 0, elapsed + 3600));
    else assertState(Object.hasOwn(limits, key) && integer(value, limits[key]));
  }
}

function validParts(parts) {
  return only(parts, types) && Object.values(parts).every(range => only(range, ['min','max']) &&
    finite(range.min, 0, 1e9) && finite(range.max, range.min, 1e9));
}

function validateSnapshot(id, options, elapsed, allowedIds) {
  const flags = ['includePackets','stanceChanged','fullLifeEnemy','attached','bleeding','burning','stunned','sphereShocked',
    'sphereFrozen','hexed','closeRange','secondForm','castOnFrostbolt','shatter','detonate','infect','activation','expired',
    'detached','release','onHit','waveOnly','consecratedGround','enemyDied','noPierceForkChain','maxRange','excludeCorpseSegments'];
  const counts = ['additionalProjectiles','additionalChains','splits','lingeringBlades','frostbolts','nearbyAllies','releaseCaught','activeTotems','intensity','cursesApplied','steelAmmo','stormArrows','steps'];
  const values = ['extraElementChaos','extraNonChaosChaos','armour','maxLife','maxMana','maxEnergyShield','life','mana','unreservedMana','intelligence',
    'corpseLife','rage','bloodCharges','igniteRate','inflictedPoison','plagueBearerMaxPct','elementalAilments','shockPct','chillPct','pendingBursts','channelSeconds',
    'manaSpentPerRune','extraCorpseRoll','preserveChargeRoll','preserveHexRoll','onCastRoll','ruinRoll','absorbedDamage','enemyMaxLife','hexDoom'];
  const parts = ['weapon','offHand','dagger','unarmed','added'];
  const keys = ['state','level','actorLevel','quality','useIndex','hand','stance','shield','flasks','charges','gained',
    'conversions','weaponIntervalSeconds','speedMultiplier','durationMultiplier','trapSpeed','deploymentPulse', ...flags,...counts,...values,...parts];
  assertState(only(options, keys) && options.includePackets === true);
  assertState(integer(options.level, GEM_LEVEL_DATA[id].sourceLevelRows.length) && options.level > 0 && integer(options.quality, 100)
    && integer(options.actorLevel, 100) && options.actorLevel > 0 && integer(options.useIndex, 1e12));
  assertState(['off','main'].includes(options.hand) && ['sand','blood'].includes(options.stance));
  for (const key of flags) if (key in options) assertState(typeof options[key] === 'boolean');
  for (const key of counts) if (key in options) assertState(integer(options[key], 128));
  for (const key of values) if (key in options) assertState(finite(options[key], 0, 1e12));
  for (const key of parts) if (options[key] !== undefined) assertState(validParts(options[key]));
  if (options.deploymentPulse !== undefined) assertState([false,true,'triggered','mirage'].includes(options.deploymentPulse));
  if (options.shield) assertState(only(options.shield, ['armour','evasion']) && Object.values(options.shield).every(n => finite(n,0,1e9)));
  assertState(only(options.flasks, ['lifeRecovery']) && finite(options.flasks.lifeRecovery, 0, 1e12));
  assertState(only(options.charges, ['frenzy','power','endurance']) && Object.values(options.charges).every(n => integer(n,20)));
  for (const edges of [options.conversions, options.gained]) {
    assertState(Array.isArray(edges) && edges.length <= 32 && edges.every(edge => only(edge, ['from','to','amount','source'])
      && types.includes(edge.from) && types.includes(edge.to) && finite(edge.amount, 0, 100)));
  }
  assertState(finite(options.weaponIntervalSeconds,.01,10) && finite(options.durationMultiplier,.01,100) && finite(options.speedMultiplier,.01,100));
  if (options.trapSpeed !== undefined) assertState(finite(options.trapSpeed,.01,100));
  validateInstanceState(id, options.state, options.level, options.quality, elapsed,
    options.plagueBearerMaxPct || 0, allowedIds);
}

function validateExert(exert) {
  assertState(only(exert, ['doubleDamage','increased','moreDamage','warcries','packExtra','combustLevel','corruptingCry'])
    && typeof exert.doubleDamage === 'boolean' && finite(exert.increased,0,100)
    && finite(exert.moreDamage ?? 1,0,100)
    && (exert.warcries === undefined || (Array.isArray(exert.warcries)
      && exert.warcries.every(id => typeof id === 'string'))));
  if (exert.packExtra !== undefined) assertState(finite(exert.packExtra,0,100));
  if (exert.combustLevel !== undefined) assertState(integer(exert.combustLevel,40));
  if (exert.corruptingCry != null) assertState(only(exert.corruptingCry,
    ['dps','durationMs','warcryStacks','exertedStacks'])
    && finite(exert.corruptingCry.dps,0,1e12)
    && finite(exert.corruptingCry.durationMs,0,3600000)
    && integer(exert.corruptingCry.warcryStacks,100)
    && integer(exert.corruptingCry.exertedStacks,100));
}

export function validateActiveClock(state, contexts) {
  const equipped = new Map(contexts.map(context => [context.instance.id, context]));
  for (const [instanceId, current] of Object.entries(state.pobActiveSkillState)) {
    const context = equipped.get(instanceId);
    assertState(context && state.gemRuntime[instanceId]);
    // Poison mastery 52120 raises the Plague Bearer cap by 20%.
    const plagueMaxPct = Object.values(state.masteries || {}).includes(52120) ? .2 : 0;
    validateInstanceState(context.skill.id, current, context.instance.level, context.instance.quality + context.qualityBonus, state.elapsed, plagueMaxPct, actionIds(context));
  }
  const enemy = state.enemy;
  if (!enemy) return;
  const queue = enemy.activeQueue ?? [];
  assertState(Array.isArray(queue) && queue.length <= 4096);
  for (const cast of queue) {
    assertState(only(cast, ['id','instanceId','at','actionCount','options','repeats','exert','pool','next']) &&
      actionIds(equipped.get(cast.instanceId)).includes(cast.id) && Object.hasOwn(state.pobActiveSkillState, cast.instanceId));
    assertState(finite(cast.at, enemy.startedAt, state.elapsed) && integer(cast.actionCount, 1e12) &&
      [null,'mana','playerHp','barrier','eldritchBattery'].includes(cast.pool));
    validateExert(cast.exert);
    assertState(Array.isArray(cast.repeats) && cast.repeats.length > 0 && cast.repeats.length <= 100 && cast.repeats.every(n => finite(n,0,100)));
    validateSnapshot(cast.id, cast.options, state.elapsed, actionIds(equipped.get(cast.instanceId)));
    const entries = entriesFor(cast);
    assertState(integer(cast.next, entries.length - 1) && cast.at + entries[cast.next].delay > state.elapsed + 1e-9 &&
      (!cast.next || cast.at + entries[cast.next - 1].delay <= state.elapsed + 1e-9));
  }
  const timers = enemy.activeTimers ?? [];
  assertState(Array.isArray(timers) && timers.length <= 4096);
  for (const timer of timers) {
    const context = equipped.get(timer.instanceId);
    assertState(only(timer, ['instanceId','id','kind','at','nextAt','until','interval','remaining','options','repeats','exert','pool','actionCount'])
      && actionIds(context).includes(timer.id)
      && Object.hasOwn(state.pobActiveSkillState, timer.instanceId));
    assertState(finite(timer.at, enemy.startedAt, state.elapsed)
      && finite(timer.nextAt, state.elapsed, state.elapsed + 3600)
      && (timer.until === null || finite(timer.until, timer.at, timer.at + 3600))
      && finite(timer.interval, .01, 3600) && integer(timer.remaining, 1000) && timer.remaining > 0
      && integer(timer.actionCount, 1e12)
      && [null,'mana','playerHp','barrier','eldritchBattery'].includes(timer.pool));
    validateExert(timer.exert);
    assertState(Array.isArray(timer.repeats) && timer.repeats.length > 0 && timer.repeats.length <= 100
      && timer.repeats.every(value => finite(value,0,100)));
    validateSnapshot(timer.id, timer.options, state.elapsed, actionIds(context));
    const action = resolveActiveUse(timer.id, timer.options);
    const spec = action.events.map(event => activeTimerSpec(event, action))
      .find(spec => spec?.kind === timer.kind && spec.interval === timer.interval);
    assertState(spec && timer.remaining <= spec.remaining
      && timer.until === (spec.duration === null ? null : timer.at + spec.duration));
  }
  if (enemy.activeHits !== undefined) assertState(integer(enemy.activeHits, 1e12));
  for (const effect of enemy.ailments || []) {
    if (effect.instanceId === undefined) continue;
    const id = effect.sourceActionId;
    assertState(actionIds(equipped.get(effect.instanceId)).includes(id) && effect.key === effect.instanceId + ':' + effect.levelStat);
    const context = equipped.get(effect.instanceId);
    const profile = pobActiveEncounter(id, {level:context.instance.level, quality:context.instance.quality + context.qualityBonus,
      maxLife:1,maxMana:1,igniteRate:1,ignitedByHit:true,infect:true,inflictedPoison:1,onHit:true,detonate:true,weaponIntervalSeconds:1});
    const dot = profile?.dots.find(dot => dot.levelStat === effect.levelStat);
    assertState(dot && dot.type === effect.type && dot.repeatPolicy === effect.repeatPolicy && dot.maxStacks === effect.maxStacks
      && (dot.duration === null ? effect.remaining === null && effect.duration === null : finite(effect.remaining,0,effect.duration) && finite(effect.duration,0,3600))
      && (effect.damageType === effect.type || ['decay','caustic'].includes(effect.kind)) && typeof effect.ground === 'boolean');
    if (effect.stage !== undefined) {
      const source = activeSource(byId.get(id), {level:context.instance.level,
        quality:context.instance.quality + context.qualityBonus});
      const channel = source.skillTypes.includes('Channel');
      const limit = effect.maxStages || channelLimit(source)
        || (channel ? 1e12 : dot.stageCountStat ? source.stats[dot.stageCountStat] : 0);
      assertState(effect.stage === 0 || limit > 0 && integer(effect.stage, limit) && effect.stage > 0);
    }
  }
}
