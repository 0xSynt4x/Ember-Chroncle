import {SKILLS, SUPPORTS} from './skill-data.mjs';
import {POB_ACTIVE_GEMS} from '../data/pob-active-gem-catalog.mjs';
import {POB_GEM_DEFINITIONS} from '../data/pob-gem-definitions.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './pob-persistent-effect-rules.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {validateSocketLayout} from '../items/socket-layout.mjs';
import {RETALIATION_DISCARDED_IDS,WIRED_GEM_IDS} from './gem-scope.mjs';
import {isRecord} from '../core/util.mjs';
import {allocateEntityId} from '../core/entity-ids.mjs';
import {post319GemVersion} from '../data/version-exclusions.mjs';

// Keep the instance layer independent of engine, systems and socket operations.
// Static catalog entries extend the runtime definitions as the catalog grows.
const definitionsById = new Map(POB_GEM_DEFINITIONS.map(definition => [definition.id, {
  ...definition,
  category: definition.definitionCategory,
}]));
for (const definition of POB_ACTIVE_GEMS) {
  const baseline = definitionsById.get(definition.id);
  definitionsById.set(definition.id, {
    ...baseline,
    ...definition,
    category: baseline?.definitionCategory ?? definition.category ?? 'active',
    roles: baseline?.roles ?? definition.roles ?? ['active'],
    attributeColors: baseline?.attributeColors?.length ? baseline.attributeColors : definition.attributeColors ?? [],
  });
}
for (const definition of SKILLS) {
  const baseline = definitionsById.get(definition.id);
  definitionsById.set(definition.id, {
    ...baseline,
    ...definition,
    // The custom cyclone stays available even though the same-id PoB Cyclone
    // is a discarded movement gem. Other SKILLS entries are PoB gems
    // themselves (e.g. Blink/Mirror Arrow), so their scope status stands.
    ...(definition.id === 'cyclone' ? {phaseStatus: undefined} : {}),
    category: baseline?.definitionCategory ?? 'active',
    roles: baseline?.roles ?? ['active'],
    attributeColors: baseline?.attributeColors?.length ? baseline.attributeColors : definition.attributeColors ?? [],
  });
}
for (const definition of SUPPORTS) {
  const baseline = definitionsById.get(definition.id);
  const mechanicSupport = Boolean(definition.mechanic);
  definitionsById.set(definition.id, {
    ...baseline,
    ...definition,
    category: mechanicSupport ? 'support' : baseline?.definitionCategory ?? 'support',
    roles: mechanicSupport ? ['support'] : baseline?.roles ?? ['support'],
    attributeColors: baseline?.attributeColors?.length ? baseline.attributeColors : definition.attributeColors ?? [],
  });
}
// Wired 2026-12-26 by user decision (original mechanics); the generated
// catalog rows still carry the old deferred phaseStatus.
const WIRED_PHASE_OVERRIDES = new Set([
  'pob-automation', 'pob-autoexertion',
  'pob-support-divine-blessing', 'pob-support-eternal-blessing',
  // Link/Pact wired 2026-12-26 (user decision).
  'pob-soul-link', 'pob-flame-link', 'pob-vampiric-link', 'pob-protective-link',
  'pob-intuitive-link', 'pob-destructive-link', 'pob-support-frigid-bond',
]);
// Trap/mine/banner wired 2026-12-27 (see gem-scope WIRED_GEM_IDS).
for (const id of WIRED_GEM_IDS) WIRED_PHASE_OVERRIDES.add(id);
for (const id of WIRED_PHASE_OVERRIDES) {
  const baseline = definitionsById.get(id);
  if (baseline) definitionsById.set(id, {...baseline, phaseStatus: 'in-scope'});
}
for (const definition of POB_PERSISTENT_EFFECT_GEMS) {
  const baseline = definitionsById.get(definition.id);
  definitionsById.set(definition.id, {
    ...baseline,
    ...definition,
    category: baseline?.definitionCategory ?? 'persistent',
    roles: baseline?.roles ?? ['persistent'],
    attributeColors: baseline?.attributeColors?.length ? baseline.attributeColors : definition.attributeColors ?? [],
  });
}

// Matrix projectId for Summon Skeletons is 'summon-skeletons'; the runtime
// definition id is 'summon'. Alias so both resolve.
if (definitionsById.has('summon') && !definitionsById.has('summon-skeletons')) {
  definitionsById.set('summon-skeletons', definitionsById.get('summon'));
}

/** Static definitions currently available for gem instances, keyed by definition ID. */
export const GEM_DEFINITIONS = Object.freeze(Object.fromEntries(definitionsById));


/** Return a static gem definition, or null when its definition ID is unknown. */
export function gemDefinition(definitionId) {
  return definitionsById.get(definitionId) ?? null;
}

/** Return whether a catalog definition is available in the current phase. */
// Custom gems deferred by user decision (2026-12-25): Bodyswap of
// Sacrifice stays built but unavailable until revisited.
const USER_DEFERRED_CUSTOM_GEMS = new Set(['bodyswap-sacrifice', 'holy-strike', 'pob-portal']);
// Retaliation gems discarded 2026-12-26 (user decision); generated catalog
// rows still carry in-scope phaseStatus, so close them here. This also
// removes them from drop/starter pools, which filter on isGemAvailable.
for (const id of RETALIATION_DISCARDED_IDS) USER_DEFERRED_CUSTOM_GEMS.add(id);

export function isGemAvailable(definitionId) {
  if (USER_DEFERRED_CUSTOM_GEMS.has(definitionId)) return false;
  const definition = definitionsById.get(definitionId);
  return Boolean(definition) && (definition.phaseStatus === undefined || definition.phaseStatus === 'in-scope');
}

// Skill-gem boundary fixed at 3.19, never to change (2026-12-30 user
// decision): transfigured (3.23), awakened and alternate-quality gems are
// sealed from acquisition (drops/shop/starter) and hidden from the skill
// catalog. Owned copies stay socketable/usable; definitions and icons are
// retained. Judge by definition variantTypes, not only the -alt-x/y id
// suffix: custom-id transfigured variants (summon/golem/herald lines)
// carry no suffix and leaked into the drop pool and catalog.
const SEALED_GEM_VARIANTS = new Set(['transfigured', 'awakened', 'alternate-quality']);
export function isSealedGemVariant(definitionId) {
  if (/-alt-[xyz]$/.test(definitionId ?? '')) return true;
  const definition = definitionsById.get(definitionId);
  if (!definition) return false;
  if ((definition.variantTypes ?? []).some(type => SEALED_GEM_VARIANTS.has(type))) return true;
  return (definition.tags ?? []).some(tag => tag === 'awakened' || tag === 'transfigured');
}

// One acquisition gate for every entrance (drop/shop/starter/direct
// create): available phase, not a sealed variant, not post-3.19.
// Owned sealed copies stay socketable; this only gates new copies.
export function isGemAcquireable(definitionId){
  return isGemAvailable(definitionId)&&!isSealedGemVariant(definitionId)
    &&!post319GemVersion(definitionId);
}

/** Return this definition's existing training cap, or null when it is unknown. */
export function gemLevelCap(definitionId) {
  if (!definitionsById.has(definitionId)) return null;
  const naturalMaxLevel = GEM_LEVEL_DATA[definitionId]?.naturalMaxLevel;
  return Number.isInteger(naturalMaxLevel) ? Math.min(20, naturalMaxLevel) : 20;
}

/** Return the experience required to advance from level, with level 20 terminal. */
export function gemXpForLevel(level) {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError('宝石等级无效。');
  return level >= 20 ? 0 : Math.round(250 * 2 ** (level - 1));
}

function xpLimit(definitionId, level) {
  if (level === gemLevelCap(definitionId)) return 0;
  // Stored xp may exceed the next threshold (curve recalibration);
  // the award loop levels through it, so allow up to the remaining total.
  // A requirement-gated gem also rests exactly at the next threshold
  // (full bar, not yet levelled), including the final 19 -> 20 step.
  let total = 0;
  for (let l = level; l < 20; l++) total += gemXpForLevel(l);
  return total;
}

function assertState(state) {
  if (!isRecord(state)) throw new TypeError('角色状态无效。');
  if (state.gemInstances !== undefined && !isRecord(state.gemInstances)) {
    throw new TypeError('宝石实例表无效。');
  }
  if (state.sharedGemInstances !== undefined && !isRecord(state.sharedGemInstances)) {
    throw new TypeError('共享宝石实例表无效。');
  }
}

function assertInstanceFields(instanceId, definitionId, level, xp, quality) {
  if (typeof instanceId !== 'string' || !instanceId.length) throw new TypeError('宝石实例 ID 无效。');
  if (!definitionsById.has(definitionId)) throw new RangeError('宝石定义不存在：' + definitionId);
  if (!isGemAvailable(definitionId)) throw new RangeError('宝石定义当前阶段暂不开放：' + definitionId);
  const cap = gemLevelCap(definitionId);
  if (!Number.isSafeInteger(level) || level < 1 || level > cap) throw new RangeError('宝石等级超出边界。');
  if (!Number.isSafeInteger(xp) || xp < 0 || xp > xpLimit(definitionId, level)) {
    throw new RangeError('宝石经验超出边界。');
  }
  if (!Number.isSafeInteger(quality) || quality < 0 || quality > 20) {
    throw new RangeError('宝石品质超出边界。');
  }
}

function assertSequence(state) {
  if (state.sequence !== undefined && (!Number.isSafeInteger(state.sequence) || state.sequence < 0)) {
    throw new RangeError('角色序列号无效。');
  }
}

function isSocketLayout(value) {
  return isRecord(value) && ('colors' in value || 'gemIds' in value || 'linkGroups' in value);
}

function stateSocketLayouts(state, includeStash = false) {
  const layouts = [];
  const seen = new Set();
  const addLayout = layout => {
    if (!isSocketLayout(layout) || seen.has(layout)) return;
    seen.add(layout);
    layouts.push(layout);
  };
  const addItem = item => {
    if (!isRecord(item)) return;
    if (isSocketLayout(item)) addLayout(item);
    if (isSocketLayout(item.sockets)) addLayout(item.sockets);
  };
  const addItems = collection => {
    if (Array.isArray(collection)) {
      for (const item of collection) addItem(item);
    } else if (isRecord(collection)) {
      for (const item of Object.values(collection)) addItem(item);
    } else if (collection !== undefined && collection !== null) {
      throw new TypeError('装备或物品列表无效。');
    }
  };

  addItems(state.equipment);
  addItems(state.inventory);
  // Stash is shared across characters while gem instances are not, so
  // validation/warehouse exclude stash layouts (another character's
  // socketed gem must not break this character's load). Socket and
  // unsocket operations opt in so stash equipment stays interactive.
  if (includeStash) addItems(state.stash);
  return layouts;
}

function socketReferences(state, includeStash = false) {
  const references = [];
  const seenInstances = new Set();
  const ownLayouts = stateSocketLayouts(state, false);
  const stashLayouts = includeStash
    ? new Set(stateSocketLayouts({stash: state.stash}, true)) : new Set();
  const layouts = includeStash ? [...ownLayouts, ...stashLayouts] : ownLayouts;
  for (const layout of layouts) {
    validateSocketLayout(layout, layout.colors.length);
    if (!Array.isArray(layout.gemIds) || layout.gemIds.length !== layout.colors.length) {
      throw new Error('插槽宝石引用无效。');
    }
    const inStash = stashLayouts.has(layout);
    for (let index = 0; index < layout.gemIds.length; index++) {
      const instanceId = layout.gemIds[index];
      if (instanceId === null) continue;
      // Shared-stash equipment carries its gems as physical items: the
      // instance lives in the shared table while socketed there and is
      // adopted by whichever character unsockets it (PoE-style). A
      // stash reference with no instance anywhere is a legacy orphan:
      // tolerate it (never delete), operations on it refuse below.
      const own = Object.hasOwn(state.gemInstances ?? {}, instanceId)
        ? state.gemInstances[instanceId] : null;
      const shared = Object.hasOwn(state.sharedGemInstances ?? {}, instanceId)
        ? state.sharedGemInstances[instanceId] : null;
      // Collision: own layout references the own instance while a
      // stash layout references a different shared instance that
      // happens to share the id (per-character sequence). They are
      // distinct gems; normalizeGemOwnership renames the shared one.
      const instance = inStash && shared && own && own !== shared ? shared : own ?? shared;
      if (instanceId === undefined || !instance) {
        // Orphan reference tolerated in every container: shared-stash
        // equipment with a dead reference can be taken into the bag
        // or equipped, and saving must not fail on it. The socket
        // shows an unknown placeholder; unsocketing clears it.
        references.push({layout, index, instanceId, instance: null, inStash});
        continue;
      }
      if (seenInstances.has(instance)) {
        throw new Error('宝石实例被多个插槽重复引用：' + instanceId);
      }
      seenInstances.add(instance);
      references.push({layout, index, instanceId, instance, inStash});
    }
  }
  return {layouts, references};
}

function allocateGemId(state, taken) {
  if ((state.sequence ?? 0) >= Number.MAX_SAFE_INTEGER) throw new RangeError('无法分配新的宝石实例 ID。');
  return allocateEntityId(state, 'gem', taken);
}

/**
 * Settle gem ownership by where each gem physically is: socketed in
 * shared-stash equipment -> shared table; socketed in own equipment,
 * bag, or unreferenced (warehouse) -> own table. Id collisions
 * between the tables rename the moving/shared instance and rewrite
 * its socket references, so a legacy per-character gem id never
 * collides with another character's same-numbered gem in the stash.
 * Orphan stash references (no instance anywhere) are left untouched.
 */
export function normalizeGemOwnership(state) {
  assertState(state);
  const hasStashGems = (state.stash ?? []).some(item =>
    item?.sockets?.gemIds?.some(Boolean));
  if (!state.sharedGemInstances && !hasStashGems) return state;
  state.gemInstances ??= {};
  state.sharedGemInstances ??= {};
  const {references} = socketReferences(state, true);
  const stashRefs = new Map(), ownRefs = new Map();
  for (const reference of references) {
    if (!reference.instance) continue;
    const map = reference.inStash ? stashRefs : ownRefs;
    if (!map.has(reference.instance)) map.set(reference.instance, []);
    map.get(reference.instance).push(reference);
  }
  const taken = new Set([
    ...Object.keys(state.gemInstances), ...Object.keys(state.sharedGemInstances),
    ...references.map(reference => reference.instanceId),
  ]);
  const move = (instance, from, to, refs) => {
    if (from[instance.id] === instance) delete from[instance.id];
    if (to[instance.id] && to[instance.id] !== instance) {
      const oldId = instance.id;
      instance.id = allocateGemId(state, taken);
      taken.add(instance.id);
      for (const reference of refs ?? []) {
        reference.layout.gemIds[reference.index] = instance.id;
        reference.instanceId = instance.id;
      }
      void oldId;
    }
    to[instance.id] = instance;
  };
  // Id present in both tables as different gems (per-character
  // sequence collision): rename the shared one and its stash refs.
  for (const [instance, refs] of stashRefs) {
    const own = state.gemInstances[instance.id];
    if (own && own !== instance && state.sharedGemInstances[instance.id] === instance) {
      instance.id = allocateGemId(state, taken);
      taken.add(instance.id);
      for (const reference of refs) {
        reference.layout.gemIds[reference.index] = instance.id;
        reference.instanceId = instance.id;
      }
      state.sharedGemInstances[instance.id] = instance;
      for (const [id, entry] of Object.entries(state.sharedGemInstances))
        if (entry === instance && id !== instance.id) delete state.sharedGemInstances[id];
    }
  }
  // Shared table first: gems socketed in the stash belong there,
  // renamed away from any own-table collision.
  for (const [instance, refs] of stashRefs) {
    if (ownRefs.has(instance)) continue; // true duplicate: validation rejects
    move(instance, state.gemInstances, state.sharedGemInstances, refs);
  }
  for (const instance of Object.values(state.sharedGemInstances)) {
    if (!stashRefs.has(instance)) {
      move(instance, state.sharedGemInstances, state.gemInstances, ownRefs.get(instance));
    }
  }
  return state;
}

function validateGemInstanceTable(state, table = state.gemInstances) {
  const instances = table ?? {};
  for (const [instanceId, instance] of Object.entries(instances)) {
    if (!isRecord(instance) || instance.id !== instanceId) {
      throw new Error('宝石实例键与实例 ID 不一致。');
    }
    assertInstanceFields(instanceId, instance.definitionId, instance.level, instance.xp, instance.quality);
    const fields = Object.keys(instance).sort();
    if (fields.length !== 5 ||
        ['definitionId', 'id', 'level', 'quality', 'xp'].some((field, index) => fields[index] !== field)) {
      throw new Error('宝石实例字段无效。');
    }
  }
}

/** Validate definitions, progression fields and globally unique socket references. */
export function validateGemInstances(state) {
  assertState(state);
  assertSequence(state);
  validateGemInstanceTable(state);
  validateGemInstanceTable(state, state.sharedGemInstances);
  socketReferences(state);
  return true;
}

/** Return an instance by stable ID, or null when it is absent. */
export function gemInstance(state, instanceId) {
  assertState(state);
  if (Object.hasOwn(state.gemInstances ?? {}, instanceId)) return state.gemInstances[instanceId];
  return Object.hasOwn(state.sharedGemInstances ?? {}, instanceId)
    ? state.sharedGemInstances[instanceId] : null;
}

/** Return every unreferenced instance in creation order. */
export function gemInventory(state) {
  assertState(state);
  validateGemInstanceTable(state);
  const {references} = socketReferences(state, true);
  const socketed = new Set(references.map(reference => reference.instance).filter(Boolean));
  return Object.values(state.gemInstances ?? {}).filter(instance => !socketed.has(instance));
}

// 小仓库是 2×3 六格：同一技能在仓库（未装）最多 6 颗，装在孔里的不占格。
// 超出自动不捡（掉落池剔除、商店拒售）；旧存档超 6 颗不删，只是不再新入。
export const GEM_WAREHOUSE_CAP = 6;

/** Uninstalled copies of one skill currently in the warehouse. */
export function gemWarehouseCount(state, definitionId) {
  return gemInventory(state).filter(instance => instance.definitionId === definitionId).length;
}

export function gemWarehouseFull(state, definitionId) {
  return gemWarehouseCount(state, definitionId) >= GEM_WAREHOUSE_CAP;
}

/**
 * Create a unique instance and increment state.sequence.
 * Options accept level, xp and quality, defaulting to 1, 0 and 0.
 * The created instance is returned and stored at state.gemInstances[instance.id].
 */
export function createGemInstance(state, definitionId, options = {}) {
  assertState(state);
  validateGemInstances(state);
  if (!isRecord(options)) throw new TypeError('宝石实例选项无效。');
  if (Object.keys(options).some(key => !['level', 'xp', 'quality'].includes(key))) {
    throw new TypeError('宝石实例选项包含未知字段。');
  }
  const level = options.level ?? 1;
  const xp = options.xp ?? 0;
  const quality = options.quality ?? 0;
  assertSequence(state);
  assertInstanceFields('pending', definitionId, level, xp, quality);

  const instances = state.gemInstances ?? {};
  const taken = new Set([
    ...Object.keys(instances), ...Object.keys(state.sharedGemInstances ?? {}),
    ...socketReferences(state, true).references.map(reference => reference.instanceId),
  ]);
  const instanceId = allocateGemId(state, taken);

  const instance = {id: instanceId, definitionId, level, xp, quality};
  if (state.gemInstances === undefined) state.gemInstances = instances;
  state.gemInstances[instanceId] = instance;
  return instance;
}

function layoutFromItemId(state, itemId) {
  if (typeof itemId !== 'string' || !itemId.length) throw new TypeError('目标装备 ID 无效。');
  const items = [
    ...Object.values(state.equipment ?? {}),
    ...(Array.isArray(state.inventory) ? state.inventory : []),
    ...(Array.isArray(state.stash) ? state.stash : []),
  ];
  const item = items.find(candidate => candidate?.id === itemId);
  if (!item || !isSocketLayout(item.sockets)) throw new Error('目标装备没有有效插槽布局。');
  return item.sockets;
}

function assertSocketTarget(target, requiredFields) {
  if (!isRecord(target)) throw new TypeError('插槽目标无效。');
  const fields = Object.keys(target).sort();
  if (fields.length !== requiredFields.length ||
      requiredFields.some((field, index) => fields[index] !== field)) {
    throw new TypeError('插槽目标字段无效。');
  }
}

function assertMutableGemIds(layout) {
  const descriptor = Object.getOwnPropertyDescriptor(layout, 'gemIds');
  if (descriptor && (!Object.hasOwn(descriptor, 'value') || descriptor.writable !== true)) {
    throw new TypeError('插槽宝石引用不可写。');
  }
  if (!descriptor && !Object.isExtensible(layout)) throw new TypeError('插槽布局不可写。');
}

function changedGemIds(layout, updates) {
  const gemIds = Array.isArray(layout.gemIds) ? [...layout.gemIds] : Array(layout.colors.length).fill(null);
  for (const [index, instanceId] of updates) gemIds[index] = instanceId;
  return gemIds;
}

/**
 * Insert an instance into a socket. An occupied socket returns its old instance
 * to inventory, or swaps it into the incoming instance's previous socket.
 * Returns {instanceId, displacedInstanceId, swapped}. Mutations happen together
 * after the complete target and current instance graph have passed validation.
 */
export function socketGemInstance(state, target) {
  try {
    assertState(state);
    assertSocketTarget(target, ['instanceId', 'itemId', 'socketIndex']);
    validateGemInstances(state);
    const {itemId, socketIndex, instanceId} = target;
    if (typeof instanceId !== 'string' || !gemInstance(state, instanceId)) {
      throw new RangeError('宝石实例不存在：' + instanceId);
    }
    const targetLayout = layoutFromItemId(state, itemId);
    const {layouts, references} = socketReferences(state, true);
    if (!layouts.includes(targetLayout)) throw new Error('目标插槽不属于当前装备或物品。');
    validateSocketLayout(targetLayout, targetLayout.colors.length);
    if (!Number.isSafeInteger(socketIndex) || socketIndex < 0 || socketIndex >= targetLayout.colors.length) {
      throw new RangeError('插槽位置无效。');
    }

    const currentInstanceId = targetLayout.gemIds?.[socketIndex] ?? null;
    const displaced = references.find(reference =>
      reference.layout === targetLayout && reference.index === socketIndex)?.instance ?? null;
    // Orphan reference (instance data gone everywhere): socketing over
    // it clears the dead reference instead of blocking the socket
    // forever (2026-12-30 user report gem-3813).
    const incoming = gemInstance(state, instanceId);
    const source = references.find(reference => reference.instance === incoming);
    if (source?.layout !== targetLayout || source.index !== socketIndex) {
      const updates = new Map();
      updates.set(targetLayout, [[socketIndex, instanceId]]);
      if (source) {
        const sourceUpdates = updates.get(source.layout) ?? [];
        // Swap only a real displaced gem back; an orphan reference
        // is cleared, never moved into the source socket.
        sourceUpdates.push([source.index, displaced ? currentInstanceId : null]);
        updates.set(source.layout, sourceUpdates);
      }
      for (const layout of updates.keys()) assertMutableGemIds(layout);
      const replacements = [...updates].map(([layout, changes]) => [layout, changedGemIds(layout, changes)]);
      for (const [layout, gemIds] of replacements) layout.gemIds = gemIds;
      normalizeGemOwnership(state);
    }
    const displacedInstanceId = source?.layout === targetLayout && source.index === socketIndex
      ? null : displaced?.id ?? null;
    return {
      ok:true,
      message:'宝石已装入插槽。',
      instanceId: incoming.id,
      displacedInstanceId,
      swapped:Boolean(source && (source.layout !== targetLayout || source.index !== socketIndex)),
    };
  } catch (error) {
    return {ok:false,message:error.message};
  }
}

/** Remove and return the instance in a socket, or return null when it is empty. */
export function unsocketGemInstance(state, target) {
  try {
    assertState(state);
    assertSocketTarget(target, ['itemId', 'socketIndex']);
    const {itemId, socketIndex} = target;
    const layout = layoutFromItemId(state, itemId);
    // Duplicate reference (same instance id in an earlier socket of
    // this layout): validation below would throw on the duplicate
    // itself, so clear this socket's copy first — the gem stays in
    // the first socket, this socket frees up (2026-12-31 screenshot:
    // duplicate filled sockets all hid together while dragging).
    const duplicateId = Number.isSafeInteger(socketIndex)
      ? layout.gemIds?.[socketIndex] ?? null : null;
    if (duplicateId && layout.gemIds.slice(0, socketIndex).includes(duplicateId)) {
      assertMutableGemIds(layout);
      layout.gemIds = changedGemIds(layout, [[socketIndex, null]]);
      return {
        ok:true,
        message:'同一宝石被多个插槽重复引用，本孔重复引用已清除，孔已空出。',
        instanceId:null,
        instance:null,
        duplicateCleared:true,
      };
    }
    validateGemInstances(state);
    const {layouts, references} = socketReferences(state, true);
    if (!layouts.includes(layout)) throw new Error('目标插槽不属于当前装备或物品。');
    validateSocketLayout(layout, layout.colors.length);
    if (!Number.isSafeInteger(socketIndex) || socketIndex < 0 || socketIndex >= layout.colors.length) {
      throw new RangeError('插槽位置无效。');
    }
    const instanceId = layout.gemIds?.[socketIndex] ?? null;
    const removed = references.find(reference =>
      reference.layout === layout && reference.index === socketIndex)?.instance ?? null;
    // Orphan reference: the gem data no longer exists anywhere, so
    // unsocketing clears the dead reference and frees the socket;
    // the equipment itself is untouched (2026-12-30 gem-3813).
    const orphanCleared = instanceId !== null && !removed;
    if (instanceId !== null) {
      assertMutableGemIds(layout);
      const gemIds = changedGemIds(layout, [[socketIndex, null]]);
      layout.gemIds = gemIds;
      // Adopt shared-stash gems into this character's warehouse.
      normalizeGemOwnership(state);
    }
    return {
      ok:true,
      message:instanceId === null ? '插槽为空。'
        : orphanCleared ? '该孔的宝石数据已缺失，失效引用已清除，孔已空出。'
        : '宝石已卸回仓库。',
      instanceId: removed?.id ?? null,
      instance: removed,
      ...(orphanCleared ? {orphanCleared} : {}),
    };
  } catch (error) {
    return {ok:false,message:error.message};
  }
}
