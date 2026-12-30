// Radius / threshold / timeless unique jewels (B11 batch).
//
// Radius conversion: the game tree coordinates are the PoB tree
// coordinates scaled by 0.45 (tools/import-pob-tree.mjs), so the original
// jewel radii (PoB Modules/Data.lua jewelRadii["3_16"]: Small 960,
// Medium 1440, Large 1800; Thread of Hope rings 960-1320 / 1320-1680 /
// 1680-2040 / 2040-2400 / 2400-2880) map by the same factor. A node is
// in radius when its centre distance is within [inner, outer].
//
// Semantics follow the original (PoB CalcSetup radius jewel passes):
// - Threshold lines ("With at least 40 Strength in Radius") count the
//   attributes granted by ALL passives in radius, allocated or not.
// - "per Attribute Allocated in Radius" scaling counts allocated only.
// - Transformation jewels rewrite the stats of allocated passives in
//   radius (radiusNodeEffects, applied by the engine node loop).
// - Thread of Hope / Intuitive Leap let passives in radius be allocated
//   without a connection to the tree (leapNodeIds / connectedWithLeap).
// - Timeless (6) and Historic eye (5) jewels are a documented simulation
//   (user decision 2026-12-27): the seed deterministically picks a
//   faction-flavoured replacement/addition per node in radius, at
//   original magnitude (small ~ one small passive, notable ~ one
//   notable), and the conqueror keystone replaces keystones in radius.
//   The original seed algorithm / per-node tables are not replicated.
//   Reclaimed Malevolence affects the allocated path from its socket to
//   the class start instead of a radius (as in the original).
import {TREE_NODES, CLASS_START_NODES, reachableAllocated} from '../core/talent-tree.mjs';
import {pathOriginStartIds} from '../core/passive-points.mjs';
import {uniqueJewelDef} from '../data/unique-jewel-data.mjs';
import {passiveStats} from '../data/pob-passive-effects.mjs';
import {recentWarcryCount} from '../skills/active-effects.mjs';
import {pctValue as pct} from '../core/util.mjs';

export const RADIUS_TIERS = {
  small: {inner: 0, outer: 432, label: '小'},
  medium: {inner: 0, outer: 648, label: '中'},
  large: {inner: 0, outer: 810, label: '大'},
  'ring-small': {inner: 432, outer: 594, label: '小环'},
  'ring-medium': {inner: 594, outer: 756, label: '中环'},
  'ring-large': {inner: 756, outer: 918, label: '大环'},
  'ring-very-large': {inner: 918, outer: 1080, label: '超大环'},
  'ring-massive': {inner: 1080, outer: 1296, label: '巨环'},
};

// Tree jewel sockets, same branch mapping as src/game/jewels.mjs SOCKETS
// (duplicated here to avoid an import cycle).
export const RADIUS_SOCKETS = TREE_NODES.filter(n => n.isJewelSocket).map(node => {
  const {id: nodeId, branch: region, x, y, pobId} = node;
  const branch = nodeId === `${region}-1-5` ? region : nodeId;
  return {branch, nodeId, region, x, y, pobId, label: `${node.name} #${pobId}`};
});
const socketByBranch = new Map(RADIUS_SOCKETS.map(slot => [slot.branch, slot]));
const nodeById = new Map(TREE_NODES.map(node => [node.id, node]));

const radiusCache = new Map();
export function nodesInRadius(socketNodeId, radiusKey) {
  const cacheKey = `${socketNodeId}|${radiusKey}`;
  if (!radiusCache.has(cacheKey)) {
    const socket = nodeById.get(socketNodeId);
    const tier = RADIUS_TIERS[radiusKey];
    radiusCache.set(cacheKey, !socket || !tier ? [] : TREE_NODES.filter(node =>
      node.id !== socketNodeId && !node.isJewelSocket && node.kind !== 'start'
      && Math.hypot(node.x - socket.x, node.y - socket.y) >= tier.inner
      && Math.hypot(node.x - socket.x, node.y - socket.y) <= tier.outer));
  }
  return radiusCache.get(cacheKey);
}

// Radius jewels socketed in allocated tree sockets. Nested cluster
// sockets have no tree position, so radius effects do not apply there
// (flat lines still settle through unique-jewels).
export function socketedRadiusJewels(s) {
  const bag = new Map((Array.isArray(s?.jewelBag) ? s.jewelBag : [])
    .map(jewel => [jewel?.id, jewel]));
  const allocated = new Set(Array.isArray(s?.allocated) ? s.allocated : []);
  const entries = [];
  for (const [branch, id] of Object.entries(s?.jewels || {})) {
    if (branch.includes('/')) continue;
    const socket = socketByBranch.get(branch);
    const jewel = bag.get(id);
    const def = jewel?.rarity === 'unique' ? uniqueJewelDef(jewel.unique) : null;
    if (!socket || !def?.radius || !allocated.has(socket.nodeId)) continue;
    entries.push({branch, socket, jewel, def});
  }
  return entries;
}

const ATTR_KEYS = {Strength: 'strength', Dexterity: 'dexterity', Intelligence: 'intelligence'};
export function radiusContext(s, branch, def, jewel) {
  const socket = socketByBranch.get(branch);
  if (!socket || !def?.radius) return null;
  let nodes = nodesInRadius(socket.nodeId, def.radius);
  if (def.faction === 'abyss-special') {
    // Reclaimed Malevolence conquers the allocated path to the start.
    const path = allocatedPathToStart(s, socket.nodeId);
    if (path.length) nodes = path;
  }
  const allocated = new Set(s?.allocated || []);
  const allocatedNodes = nodes.filter(node => allocated.has(node.id));
  const unallocatedNodes = nodes.filter(node => !allocated.has(node.id));
  const attrSum = list => Object.fromEntries(Object.values(ATTR_KEYS)
    .map(key => [key, list.reduce((sum, node) => sum + (node.stats?.[key] || 0), 0)]));
  const resistAlloc = {};
  for (const element of ['fire', 'cold', 'lightning'])
    resistAlloc[element] = allocatedNodes.reduce((sum, node) =>
      sum + (node.stats?.[`${element}Resistance`] || 0)
      + (node.stats?.resistance || 0), 0);
  return {
    socket, nodes, allocatedNodes, unallocatedNodes,
    attrsAll: attrSum(nodes), attrsAlloc: attrSum(allocatedNodes),
    attrsUnalloc: attrSum(unallocatedNodes),
    notablesAlloc: allocatedNodes.filter(node => node.kind === 'notable').length,
    resistAlloc,
    devotion: allocatedNodes.reduce((sum, node) =>
      sum + (node.kind === 'notable' ? 30 : node.kind === 'keystone' ? 0 : 10), 0),
  };
}
function allocatedPathToStart(s, socketNodeId) {
  const start = CLASS_START_NODES[s?.classId];
  const allocated = new Set(s?.allocated || []);
  if (!start || !allocated.has(socketNodeId)) return [];
  const parent = new Map([[socketNodeId, null]]);
  const queue = [socketNodeId];
  while (queue.length) {
    const id = queue.shift();
    if (id === start) break;
    for (const next of nodeById.get(id)?.connections || []) {
      if (!allocated.has(next) || parent.has(next)) continue;
      parent.set(next, id);
      queue.push(next);
    }
  }
  if (!parent.has(start)) return [];
  const path = [];
  for (let id = start; id && id !== socketNodeId; id = parent.get(id))
    if (id !== start) path.push(nodeById.get(id));
  return path.filter(Boolean);
}

// --- Thread of Hope / Intuitive Leap allocation rules -------------------
const isLeapDef = def => def.id === 'intuitive-leap'
  || def.id.startsWith('thread-of-hope-');
export function leapNodeIds(s) {
  const ids = new Set();
  for (const {socket, def} of socketedRadiusJewels(s)) {
    if (!isLeapDef(def)) continue;
    for (const node of nodesInRadius(socket.nodeId, def.radius)) ids.add(node.id);
    // Jewel sockets inside the ring can also be allocated unconnected.
    const tier = RADIUS_TIERS[def.radius];
    for (const node of TREE_NODES) {
      if (!node.isJewelSocket || node.id === socket.nodeId) continue;
      const dist = Math.hypot(node.x - socket.x, node.y - socket.y);
      if (dist >= tier.inner && dist <= tier.outer) ids.add(node.id);
    }
  }
  return ids;
}
// Every allocated node must reach the class start through allocated
// nodes, sit in (or connect through allocated nodes to) a leap ring
// whose socket is itself allocated and connected, or connect to an
// Ascendant Path of X starting point. Another class's starting node is
// never allocated or traversed.
export function connectedWithLeap(s, allocatedList) {
  const start = CLASS_START_NODES[s?.classId];
  const allocated = new Set(allocatedList || []);
  if (!start || !allocated.has(start)) return false;
  const leap = leapNodeIds({...s, allocated: allocatedList});
  const origins = pathOriginStartIds(s);
  // Seed with leap-ring nodes as virtual origins, then flood through
  // allocated nodes only (reachableAllocated blocks other starts).
  const seen = reachableAllocated(allocatedList, s.classId, origins);
  const queue = [...seen];
  const visit = id => {
    if (allocated.has(id) && !seen.has(id)
      && nodeById.get(id)?.kind !== 'start') { seen.add(id); queue.push(id); }
  };
  for (const id of allocated) if (leap.has(id)) visit(id);
  while (queue.length) {
    const id = queue.shift();
    for (const next of nodeById.get(id)?.connections || []) visit(next);
  }
  return seen.size === allocated.size;
}

// --- Node transformation / replacement ----------------------------------
// Faction simulation pools: seed picks one entry per node. Magnitudes
// match a typical small passive / notable of that faction's flavour.
const FACTION_POOLS = {
  vaal: {
    small: [{damagePct: .1}, {hpPct: .05}, {critMulti: .12}, {chaosPct: .12},
      {energyShieldPct: .08}, {spellDamagePct: .1}, {resistance: .04},
      {attackSpeed: .04}, {castSpeed: .04}, {movementSpeed: .03}],
    notable: [{damagePct: .25, critMulti: .2}, {hpPct: .12, resistance: .06},
      {chaosPct: .3, chaosResistance: .1}, {energyShieldPct: .2, spellDamagePct: .15},
      {critChancePct: .4, critMulti: .25}, {attackSpeed: .1, castSpeed: .1}],
  },
  karui: {
    small: [{strength: 4}, {hpPct: .02}, {armorPct: .06}, {damagePct: .04},
      {meleePct: .05}, {lifeRegenPct: .002}, {fireResistance: .03}, {attackSpeed: .02}],
    notable: [{strength: 10, hpPct: .04}, {damagePct: .1, armorPct: .12},
      {meleePct: .14, attackSpeed: .04}, {hpPct: .08, lifeRegenPct: .004}],
  },
  maraketh: {
    small: [{dexterity: 4}, {movementSpeed: .02}, {evasionRatingPct: .06},
      {attackSpeed: .03}, {critChancePct: .12}, {accuracyPct: .06},
      {coldResistance: .03}, {projectilePct: .04}],
    notable: [{dexterity: 10, movementSpeed: .04}, {critChancePct: .3, critMulti: .15},
      {evasionRatingPct: .18, suppression: .04}, {attackSpeed: .08, accuracyPct: .12}],
  },
  eternal: {
    small: [],
    notable: [{damagePct: .2, hpPct: .06}, {critMulti: .3, critChancePct: .2},
      {resistance: .08, armorPct: .15}, {spellDamagePct: .2, castSpeed: .06},
      {minionPct: .25, minionLifePct: .12}, {energyShieldPct: .18, manaPct: .12}],
  },
  kalguur: {
    small: [{damagePct: .08}, {armorPct: .08}, {hpPct: .04}, {coldPct: .1},
      {lightningPct: .1}, {attackSpeed: .03}, {resistance: .03}, {critChancePct: .15}],
    notable: [{damagePct: .22, armorPct: .15}, {coldPct: .25, lightningPct: .15},
      {hpPct: .1, resistance: .06}, {critChancePct: .35, attackSpeed: .06}],
  },
  abyss: {
    small: [{damagePct: .08}, {chaosPct: .1}, {hpPct: .04}, {critMulti: .1},
      {minionPct: .08}, {energyShieldPct: .06}, {chaosResistance: .04}, {attackSpeed: .03}],
    notable: [{damagePct: .22, chaosPct: .15}, {hpPct: .1, chaosResistance: .08},
      {minionPct: .25, minionAttackSpeed: .06}, {critMulti: .25, critChancePct: .2}],
  },
};
// Conqueror keystone simulation bundles (original keystone replaced).
// Magnitudes follow the original keystones where a channel exists.
export const TIMELESS_KEYSTONE_SIM = {
  'Corrupted Soul': base => ({energyShield: Math.round((base?.maxHp || 1000) * .2)}),
  'Divine Flesh': () => ({maxChaosResistance: .05, chaosResistance: .05}),
  'Immortal Ambition': () => ({esRegenPct: .02, energyShieldLeech: .005}),
  'Strength of Blood': () => ({lessDamageTaken: .08, lifeRecoveryRatePct: .2}),
  'Tempered by War': () => ({resistance: .04, maxFireResistance: .02,
    maxColdResistance: .02, maxLightningResistance: .02}),
  'Chainbreaker': () => ({maxRage: 20, rageOnMeleeHit: .5}),
  'Dance with Death': () => ({phasing: 1, movementSpeed: .08, attackSpeed: .06, castSpeed: .06}),
  'Second Sight': () => ({critChancePct: .5, accuracyPct: -.25}),
  'The Traitor': () => ({flaskChargesPerSecond: .2}),
  'Power of Purpose': () => ({manaReservationEfficiency: .15, energyShieldPct: .1}),
  'Inner Conviction': () => ({damagePct: .12, critChancePct: .2}),
  'Transcendence': () => ({armorPct: .3, physicalReduction: .05}),
  'Supreme Decadence': () => ({flaskLifeRecoveryPct: .3, lifeLeech: .005}),
  'Supreme Grandstanding': () => ({minionPct: .15, minionAttackSpeed: .05, minionCastSpeed: .05}),
  'Supreme Ostentation': () => ({allAttributes: 30, resistance: .05}),
  'Black Scythe Training': () => ({damagePct: .15, attackSpeed: .05}),
  'Celestial Mathematics': () => ({spellDamagePct: .15, castSpeed: .05}),
  'The Unbreaking Circle': () => ({hpPct: .08, armorPct: .2}),
};
const ABYSS_KEYSTONE_SIM = {
  Tecrod: () => ({damagePct: .12, critMulti: .15}),
  Ulaman: () => ({energyShieldPct: .15, spellDamagePct: .1}),
  Kurgal: () => ({chaosPct: .2, chaosResistance: .08}),
  Amanamu: () => ({minionPct: .2, minionLifePct: .1}),
  Zorath: () => ({damagePct: .1, hpPct: .08, resistance: .04}),
};
function seedHash(seed, pobId, faction) {
  let x = (seed | 0) ^ 0x9e3779b9;
  const text = `${faction}:${pobId}`;
  for (const ch of text) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
  x ^= x >>> 16;
  return x >>> 0;
}
function factionNodeStats(def, jewel, node) {
  const poolKey = def.faction.startsWith('abyss') ? 'abyss' : def.faction;
  const pool = FACTION_POOLS[poolKey];
  const entries = node.kind === 'notable' ? pool.notable : pool.small;
  if (!entries.length) return null;
  return entries[seedHash(jewel.values?.[0] || 0, node.pobId, def.faction) % entries.length];
}

const ATTR_TRANSFORMS = {
  'brute-force-solution': ['strength', 'intelligence'],
  'careful-planning': ['intelligence', 'dexterity'],
  'efficient-training': ['intelligence', 'strength'],
  'fertile-mind': ['dexterity', 'intelligence'],
  'fluid-motion': ['strength', 'dexterity'],
  'inertia': ['dexterity', 'strength'],
};
const renameKeys = (stats, map) => {
  const out = {...stats};
  for (const [from, to, scale] of map) {
    if (!out[from]) continue;
    out[to] = (out[to] || 0) + out[from] * (scale || 1);
    delete out[from];
  }
  return out;
};
const NODE_TRANSFORMS = {
  'cold-steel': stats => {
    const out = {...stats};
    const physical = (out.physicalPct || 0) + (out.physicalAttackPct || 0);
    const cold = out.coldPct || 0;
    delete out.physicalPct; delete out.physicalAttackPct; delete out.coldPct;
    if (cold) out.physicalPct = cold;
    if (physical) out.coldPct = physical;
    const physicalDot = out.physicalDotMultiplier || 0;
    const coldDot = out.coldDotMultiplier || 0;
    delete out.physicalDotMultiplier; delete out.coldDotMultiplier;
    if (coldDot) out.physicalDotMultiplier = coldDot;
    if (physicalDot) out.coldDotMultiplier = physicalDot;
    return out;
  },
  'fireborn': stats => renameKeys(stats, [
    ['physicalPct', 'firePct'], ['physicalAttackPct', 'firePct'],
    ['coldPct', 'firePct'], ['lightningPct', 'firePct'], ['chaosPct', 'firePct'],
    ['physicalDotMultiplier', 'fireDotMultiplier'],
    ['coldDotMultiplier', 'fireDotMultiplier'],
    ['chaosDotMultiplier', 'fireDotMultiplier'],
  ]),
  'energised-armour': stats => renameKeys(stats, [['energyShieldPct', 'armorPct', 2]]),
  'energy-from-within': stats => renameKeys(stats, [['hpPct', 'energyShieldPct']]),
  'healthy-mind': stats => renameKeys(stats, [['hpPct', 'manaPct', 2]]),
};
const MELEE_WEAPONS = ['axe', 'mace', 'sword', 'dagger', 'claw', 'staff', 'sceptre'];
function lioneyeNodeOverride(node) {
  return {
    ...node,
    stats: renameKeys(node.stats || {}, [['meleePct', 'bowPct']]),
    conditions: (node.conditions || []).map(condition => ({
      ...condition,
      ...(condition.weapons
        ? {weapons: condition.weapons.map(w => MELEE_WEAPONS.includes(w) ? 'bow' : w)}
        : {}),
      stats: renameKeys(condition.stats || {}, [['meleePct', 'bowPct']]),
    })),
  };
}

// Per-node effects from every socketed radius jewel, merged. The engine
// node loop applies: replaceStats (instead of the node's own stats),
// transform (rewrite resolved stats), scale, extraStats, and
// suppressEffects (node effect flags / conditions grant nothing).
export function radiusNodeEffects(s, baseStats) {
  const effects = new Map();
  const entryFor = id => {
    if (!effects.has(id)) effects.set(id, {scale: 1, extraStats: {}, transforms: []});
    return effects.get(id);
  };
  for (const {branch, jewel, def} of socketedRadiusJewels(s)) {
    const ctx = radiusContext(s, branch, def, jewel);
    if (!ctx) continue;
    for (const node of ctx.nodes) {
      const fx = entryFor(node.id);
      if (def.faction) {
        if (node.kind === 'keystone') {
          const conqueror = jewel.conqueror || def.conquerors[0];
          const keystoneName = def.keystones[def.conquerors.indexOf(conqueror)];
          const sim = TIMELESS_KEYSTONE_SIM[keystoneName]
            || ABYSS_KEYSTONE_SIM[conqueror];
          fx.replaceStats = sim ? sim(baseStats) : {};
          fx.suppressEffects = true;
          fx.note = `被征服：${keystoneName || conqueror}（模拟）`;
        } else if (def.faction === 'templar') {
          fx.replaceStats = {};
          fx.suppressEffects = true;
          fx.note = '被圣殿骑士征服：转化为虔诚（模拟）';
        } else {
          const stats = factionNodeStats(def, jewel, node);
          if (!stats) continue;
          if (def.faction === 'karui' || def.faction === 'maraketh') {
            for (const [key, value] of Object.entries(stats))
              fx.extraStats[key] = (fx.extraStats[key] || 0) + value;
            fx.note = '被征服：附加属性（模拟）';
          } else {
            fx.replaceStats = {...stats};
            fx.suppressEffects = true;
            fx.note = '被征服：属性被替换（模拟）';
          }
        }
        continue;
      }
      switch (def.id) {
        case 'might-of-the-meek':
          if (node.kind === 'notable') {
            fx.replaceStats = {};
            fx.suppressEffects = true;
            fx.note = '谦逊之力：大点不给予效果';
          } else if (node.kind !== 'keystone') {
            fx.scale *= 1.5;
            fx.note = '谦逊之力：效果提高 50%';
          }
          break;
        case 'unnatural-instinct':
          if (node.kind === 'small' || node.kind === 'travel') {
            fx.replaceStats = {};
            fx.suppressEffects = true;
            fx.note = '非自然本能：已点小点不给予效果';
          }
          break;
        case 'fevered-mind':
          if (node.kind === 'notable') {
            fx.replaceStats = {manaCostEfficiency: -1 / 11, spellDamagePct: .2};
            fx.suppressEffects = true;
            fx.note = '狂热之心：大点被转化';
          }
          break;
        case 'fortress-covenant':
          if (node.kind === 'notable') {
            fx.replaceStats = {};
            fx.suppressEffects = true;
            fx.note = '堡垒盟约：大点被转化（召唤物承伤提高无通道）';
          }
          break;
        case 'quickening-covenant':
          if (node.kind === 'notable') {
            fx.replaceStats = {minionMovementSpeed: -.25};
            fx.suppressEffects = true;
            fx.note = '加速盟约：大点被转化';
          }
          break;
        case 'lioneyes-fall':
          fx.nodeOverride = lioneyeNodeOverride(node);
          fx.note = "狮眼的陨落：近战词条转化为弓词条";
          break;
        default: {
          const attrTransform = ATTR_TRANSFORMS[def.id];
          if (attrTransform) {
            fx.transforms.push(stats => renameKeys(stats, [attrTransform]));
            fx.note = `${def.name}：属性转化`;
          } else if (NODE_TRANSFORMS[def.id]) {
            fx.transforms.push(NODE_TRANSFORMS[def.id]);
            fx.note = `${def.name}：词条转化`;
          }
        }
      }
    }
  }
  return effects;
}

// --- Line settlement ------------------------------------------------------
const skillIs = (env, ids) => ids.includes(env.skill?.id);
const weaponTypes = env => [env.s?.equipment?.weapon?.weaponType,
  env.s?.equipment?.offhand?.weaponType].filter(Boolean);
const unarmedMelee = env => !env.s?.equipment?.weapon
  && env.skill?.tags?.includes('近战');

const SCALING_LABELS = {
  'Life Recovery Rate': 'lifeRecoveryRatePct',
  'Mana Recovery Rate': 'manaRecoveryRatePct',
  'Movement Speed': 'movementSpeed',
};
function devotionStats(def, jewel, ctx, env) {
  const per10 = Math.floor(ctx.devotion / 10);
  if (!per10 || !jewel.devotion?.length) return {};
  const stats = {};
  const add = (key, value) => { stats[key] = (stats[key] || 0) + value; };
  for (const index of jewel.devotion) {
    const line = def.devotionLines?.[index];
    if (!line) continue;
    let m;
    if ((m = line.match(/^([\d.]+)% increased Area Damage per 10 Devotion$/)))
      add('areaPct', pct(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% increased Mana Cost Efficiency per 10 Devotion$/)))
      add('manaCostEfficiency', pct(m[1]) * per10);
    else if ((m = line.match(/^Channelling Skills deal ([\d.]+)% increased Damage per 10 Devotion$/))) {
      if (env.skill?.tags?.includes('引导')) add('damagePct', pct(m[1]) * per10);
    } else if ((m = line.match(/^([\d.]+)% increased Elemental Damage per 10 Devotion$/)))
      add('elementalDamagePct', pct(m[1]) * per10);
    else if ((m = line.match(/^\+([\d.]+)% to all Elemental Resistances per 10 Devotion$/)))
      add('resistance', pct(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% increased Effect of non-Damaging Ailments on Enemies per 10 Devotion$/)))
      add('nonDamagingAilmentEffect', pct(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% reduced Elemental Ailment Duration on you per 10 Devotion$/)))
      add('elementalAilmentDurationTakenPct', -pct(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% increased Minion Attack and Cast Speed per 10 Devotion$/))) {
      add('minionAttackSpeed', pct(m[1]) * per10);
      add('minionCastSpeed', pct(m[1]) * per10);
    } else if ((m = line.match(/^Regenerate ([\d.]+) Mana per Second per 10 Devotion$/)))
      add('bonusManaRegen', Number(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% increased effect of Non-Curse Auras per 10 Devotion$/)))
      add('auraEffectPct', pct(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% increased Defences from Equipped Shield per 10 Devotion$/)))
      add('shieldDefencesPct', pct(m[1]) * per10);
    else if ((m = line.match(/^([\d.]+)% increased Brand Damage per 10 Devotion$/))) {
      if (env.skill?.tags?.includes('烙印')) add('damagePct', pct(m[1]) * per10);
    } else if ((m = line.match(/^([\d.]+)% increased Totem Damage per 10 Devotion$/)))
      add('totemPct', pct(m[1]) * per10);
  }
  return stats;
}

function thresholdEffect(text, def, env) {
  let m;
  const only = (ids, stats) => skillIs(env, ids) ? stats : {};
  if (/^Prismatic Skills/.test(text)) return null; // Combat Focus: no channel
  if ((m = text.match(/^Galvanic Arrow has ([\d.]+)% increased Area of Effect$/)))
    return only(['pob-galvanic-arrow'], {areaOfEffectPct: pct(m[1])});
  if ((m = text.match(/^Galvanic Arrow deals ([\d.]+)% increased Area Damage$/)))
    return only(['pob-galvanic-arrow'], {areaPct: pct(m[1])});
  if ((m = text.match(/^Melee Damage dealt by Frost Blades Penetrates ([\d.]+)% Cold Resistance$/)))
    return only(['pob-frost-blades'], {coldPenetration: pct(m[1])});
  if ((m = text.match(/^Frost Blades has ([\d.]+)% increased Projectile Speed$/)))
    return only(['pob-frost-blades'], {projectileSpeedPct: pct(m[1])});
  if ((m = text.match(/^Freezing Pulse fires ([\d.]+) additional Projectiles$/)))
    return only(['frost'], {additionalProjectiles: Number(m[1])});
  if (/^[\d.]+% increased Freezing Pulse Damage if you've Shattered/.test(text))
    return null; // no shattered-recently tracking
  if ((m = text.match(/^Frostbolt fires ([\d.]+) additional Projectiles$/)))
    return only(['pob-frost-bolt'], {additionalProjectiles: Number(m[1])});
  if (/^Frostbolt Projectiles gain/.test(text)) return null;
  if ((m = text.match(/^Viper Strike deals ([\d.]+)% increased Damage with Hits and Poison for each Poison on the Enemy$/))) {
    const poisons = (env.s?.enemy?.ailments || [])
      .filter(ailment => ailment.kind === 'poison' && ailment.remaining > 0).length;
    const value = pct(m[1]) * poisons;
    return only(['viper'], {damagePct: value, poisonPct: value});
  }
  if (/^Viper Strike has a/.test(text)) return null;
  if (/^Spark fires Projectiles in a circle$/.test(text)) return null;
  if (/^Rolling Magma deals 50% less Damage$/.test(text)) {
    const chains = 2 + (env.base?.extraChain || 0);
    return only(['pob-rolling-magma'],
      {moreDamagePct: .5 * Math.pow(1.4, chains) - 1});
  }
  if (/^Rolling Magma deals 40% more Damage per Chain$/.test(text))
    return only(['pob-rolling-magma'], {}); // folded into the less line above
  if ((m = text.match(/^Rolling Magma has ([\d.]+)% increased Area of Effect per Chain$/))) {
    const chains = 2 + (env.base?.extraChain || 0);
    return only(['pob-rolling-magma'], {areaOfEffectPct: pct(m[1]) * chains});
  }
  if (/^Glacial Cascade has an additional Burst$/.test(text)) return null;
  if ((m = text.match(/^([\d.]+)% of Glacial Cascade Physical Damage Converted to Cold Damage$/)))
    return only(['pob-glacial-cascade'], {physToCold: pct(m[1])});
  if ((m = text.match(/^Dual Strike has \+?\(?([\d.]+)%?\)? (?:increased|to) (.+?) while wielding an? (Sword|Claw|Dagger|Axe|Mace)$/))) {
    if (!skillIs(env, ['pob-dual-strike'])) return {};
    const weapon = m[3].toLowerCase();
    if (!weaponTypes(env).includes(weapon)) return {};
    const key = {'Accuracy Rating': 'accuracyPct', 'Attack Speed': 'attackSpeed',
      'Critical Strike Multiplier': 'critMulti'}[m[2]];
    return key ? {[key]: pct(m[1])} : null;
  }
  if (/^Dual Strike Hits Intimidate Enemies/.test(text))
    return skillIs(env, ['pob-dual-strike']) && weaponTypes(env).includes('axe')
      ? {intimidateChance: 1} : {};
  if (/^Dual Strike deals Splash Damage/.test(text)) return null;
  if ((m = text.match(/^Ice Shot has ([\d.]+)% increased Area of Effect$/)))
    return only(['ice-shot'], {areaOfEffectPct: pct(m[1])});
  if (/^Ice Shot Pierces/.test(text)) return null; // pierce has no channel
  if (/^Hits with Cleave Fortify$/.test(text)) return null;
  if (/^Cleave has \+/.test(text)) return null;
  if (/^Ground Slam/.test(text)) return null;
  if (/^Ethereal Knives fires Projectiles in a circle$/.test(text)) return null;
  if (/^Fireball cannot ignite$/.test(text))
    return only(['fireball'], {igniteChance: -10});
  if ((m = text.match(/^Fireball has \+([\d.]+)% chance to inflict scorch$/)))
    return only(['fireball'], {scorchChance: pct(m[1])});
  if (/Rarity of Items dropped by Enemies Shattered/.test(text)) return null;
  if (/^Animate Weapon can Animate/.test(text)) return null;
  if ((m = text.match(/^([\d.]+)% of Damage taken Recouped as Mana if you've Warcried Recently$/)))
    return recentWarcryCount(env.s) > 0
      ? {manaRecoup: pct(m[1])} : {};
  if (/^Blight inflicts Withered/.test(text))
    return only(['pob-blight'], {witherOnHitChance: 1});
  if ((m = text.match(/^Blight has ([\d.]+)% increased Hinder Duration$/)))
    return only(['pob-blight'], {hinderDurationPct: pct(m[1])});
  if (/^each Spectral Throw Projectile/.test(text)) return null;
  if (/^Raised Spectres have/.test(text)) return null;
  if (/^Hits with Vigilant Strike Fortify/.test(text))
    return skillIs(env, ['pob-vigilant-strike'])
      && weaponTypes(env).some(w => ['mace', 'sceptre', 'staff'].includes(w))
      ? {fortifyOnMeleeHitMaceSceptreStaff: 8} : {};
  if (/^Raised Zombies' Slam Attack/.test(text)) return null;
  if (/^Barrage fires/.test(text)) return null;
  if ((m = text.match(/^Heavy Strike has a\s+([\d.]+)% chance to deal Double Damage$/)))
    return only(['heavy'], {doubleDamageChance: pct(m[1])});
  if (/^Molten Strike Projectiles Chain on impacting ground$/.test(text))
    return only(['pob-molten-strike'], {});
  if ((m = text.match(/^Molten Strike Projectiles Chain \+([\d.]+) time$/)))
    return only(['pob-molten-strike'], {extraChain: Number(m[1])});
  if (/^Molten Strike fires/.test(text)) return null;
  if (/^Glacial Hammer deals Cold-only Splash/.test(text)) return null;
  if ((m = text.match(/^([\d.]+)% of Glacial Hammer Physical Damage Converted to Cold Damage$/)))
    return only(['pob-glacial-hammer'], {physToCold: pct(m[1])});
  if (/^Cold Snap/.test(text)) return null;
  if (/^Combust is Disabled$/.test(text)) return null;
  if (/^Attacks Exerted by Infernal Cry/.test(text)) return null;
  if ((m = text.match(/^Discharge has ([\d.]+)% less Area of Effect$/)))
    return only(['pob-discharge'], {areaOfEffectPct: -pct(m[1])});
  if (/^Discharge Cooldown is 250 ms$/.test(text))
    return only(['pob-discharge'], {globalCooldownRecovery: 3});
  if ((m = text.match(/^Discharge deals ([\d.]+)% less Damage$/)))
    return only(['pob-discharge'], {moreDamagePct: -pct(m[1])});
  return null;
}

const TRANSFORM_LINE_DEFS = new Set(['cold-steel', 'fireborn', 'lioneyes-fall',
  'energised-armour', 'energy-from-within', 'healthy-mind', 'fevered-mind',
  'fortress-covenant', 'quickening-covenant', ...Object.keys(ATTR_TRANSFORMS)]);

// One substituted def line -> stats, {} when the line is settled by node
// effects / allocation rules, or null when no channel exists (the caller
// then tries the generic unique line rules).
export function radiusLineStats(text, def, ctx, env) {
  if (!ctx) {
    // Not in a tree socket: radius lines grant nothing, flat lines are
    // settled by the generic rules in the caller.
    return /in Radius|Conquered by|Only affects Passives/.test(text) ? {} : null;
  }
  let m;
  if (def.faction) {
    if (/Conquered by/.test(text))
      return def.faction === 'templar'
        ? devotionStats(def, env.jewel, ctx, env) : {};
    return {}; // seed line; node replacement settles in radiusNodeEffects
  }
  if (/^Only affects Passives in .* Ring$/.test(text)) return {};
  if (/^Passive Skills in Radius can be Allocated without being connected/.test(text))
    return {};
  if (TRANSFORM_LINE_DEFS.has(def.id) && /Transformed|transformed/.test(text))
    return {};
  if (def.id === 'might-of-the-meek') return {};
  if (def.id === 'unnatural-instinct') {
    if (/^Allocated Small Passive Skills in Radius grant nothing$/.test(text)) return {};
    if (/^Grants all bonuses of Unallocated Small Passive Skills in Radius$/.test(text)) {
      const stats = {};
      for (const node of ctx.unallocatedNodes) {
        if (node.kind !== 'small' && node.kind !== 'travel') continue;
        for (const [key, value] of Object.entries(
          passiveStats(node, env.s, env.skill, env.base) || {}))
          if (typeof value === 'number') stats[key] = (stats[key] || 0) + value;
      }
      return stats;
    }
  }
  if (def.id === 'inspired-learning' || def.id === 'warriors-tale') return null;
  if ((m = text.match(/^Adds 1 to Maximum Life per 3 Intelligence Allocated in Radius$/)))
    return {maxHp: Math.floor(ctx.attrsAlloc.intelligence / 3)};
  if ((m = text.match(/^([\d.]+)% increased Chaos Damage per 10 Intelligence from Allocated Passives in Radius$/)))
    return {chaosPct: pct(m[1]) * Math.floor(ctx.attrsAlloc.intelligence / 10)};
  if ((m = text.match(/^([\d.]+)% increased Totem Life per 10 Strength Allocated in Radius$/)))
    return {totemLifePct: pct(m[1]) * Math.floor(ctx.attrsAlloc.strength / 10)};
  if (/^Totems cannot be Stunned$/.test(text)) return null;
  if (/^Adds 1 to 2 Lightning Damage to Attacks$/.test(text))
    return env.skill?.tags?.includes('攻击')
      ? {lightningMin: 1, lightningMax: 2} : {};
  if (/^Adds 1 maximum Lightning Damage to Attacks per 1 Dexterity Allocated in Radius$/.test(text))
    return env.skill?.tags?.includes('攻击')
      ? {lightningMax: ctx.attrsAlloc.dexterity} : {};
  if ((m = text.match(/^([\d.]+)% increased Evasion Rating per 3 Dexterity Allocated in Radius$/)))
    return {evasionRatingPct: pct(m[1]) * Math.floor(ctx.attrsAlloc.dexterity / 3)};
  if ((m = text.match(/^([\d.]+)% increased Claw Physical Damage per 3 Dexterity Allocated in Radius$/)))
    return weaponTypes(env).includes('claw')
      ? {physicalPct: pct(m[1]) * Math.floor(ctx.attrsAlloc.dexterity / 3)} : {};
  if ((m = text.match(/^([\d.]+)% increased Melee Physical Damage with Unarmed Attacks per 3 Dexterity Allocated in Radius$/)))
    return unarmedMelee(env)
      ? {meleePct: pct(m[1]) * Math.floor(ctx.attrsAlloc.dexterity / 3)} : {};
  if ((m = text.match(/^-1 (Strength|Dexterity|Intelligence) per 1 \1 on Allocated Passives in Radius$/)))
    return {[ATTR_KEYS[m[1]]]: -ctx.attrsAlloc[ATTR_KEYS[m[1]]]};
  if ((m = text.match(/^\+?([\d.]+)% (?:to )?(Critical Strike Multiplier|Damage over Time Multiplier) per 10 (Strength|Intelligence) on Unallocated Passives in Radius$/)))
    return {[m[2] === 'Critical Strike Multiplier' ? 'critMulti' : 'dotMultiplier']:
      pct(m[1]) * Math.floor(ctx.attrsUnalloc[ATTR_KEYS[m[3]]] / 10)};
  if ((m = text.match(/^\+([\d.]+) to Accuracy Rating per 10 Dexterity on Unallocated Passives in Radius$/)))
    return {accuracy: Number(m[1]) * Math.floor(ctx.attrsUnalloc.dexterity / 10)};
  if ((m = text.match(/^([\d.]+)% (increased|reduced) (.+?) per 10 (Strength|Dexterity|Intelligence) on (Allocated|Unallocated) Passives in Radius$/))) {
    const key = SCALING_LABELS[m[3]];
    if (!key) return null;
    const attrs = m[5] === 'Allocated' ? ctx.attrsAlloc : ctx.attrsUnalloc;
    const sign = m[2] === 'reduced' ? -1 : 1;
    return {[key]: sign * pct(m[1]) * Math.floor(attrs[ATTR_KEYS[m[4]]] / 10)};
  }
  if ((m = text.match(/^Gain ([\d.]+)% of (Fire|Cold|Lightning) Damage as Extra Chaos Damage$/)))
    return {[`extra${m[2]}AsChaos`]: pct(m[1])};
  if ((m = text.match(/^Passives granting (Fire|Cold|Lightning) Resistance or all Elemental Resistances in Radius also grant an equal chance to gain an? (Endurance|Frenzy|Power) Charge on Kill$/)))
    return {[`${m[2].toLowerCase()}ChargeOnKill`]:
      Math.min(1, ctx.resistAlloc[m[1].toLowerCase()])};
  if ((m = text.match(/^Passives granting (Fire|Cold|Lightning) Resistance or all Elemental Resistances in Radius also grant Chance to (Block Attack Damage|Block Spell Damage|Suppress Spell Damage) at ([\d.]+)% of its value$/))) {
    const key = {'Block Attack Damage': 'block', 'Block Spell Damage': 'spellBlock',
      'Suppress Spell Damage': 'suppression'}[m[2]];
    return {[key]: ctx.resistAlloc[m[1].toLowerCase()] * pct(m[3])};
  }
  if ((m = text.match(/^Passive Skills in Radius also grant:?\s*(.+)$/))) {
    const grant = m[1];
    const count = ctx.allocatedNodes.length;
    const grantMap = [
      [/^\+([\d.]+) to maximum Life$/, v => ({maxHp: v * count})],
      [/^\+([\d.]+) to maximum Mana$/, v => ({bonusMana: v * count})],
      [/^\+([\d.]+) to all Attributes$/, v => ({allAttributes: v * count})],
      [/^\+([\d.]+)% to Chaos Resistance$/, v => ({chaosResistance: pct(v) * count})],
      [/^([\d.]+)% increased Chaos Damage$/, v => ({chaosPct: pct(v) * count})],
      [/^([\d.]+)% increased Cold Damage$/, v => ({coldPct: pct(v) * count})],
      [/^([\d.]+)% increased Fire Damage$/, v => ({firePct: pct(v) * count})],
      [/^([\d.]+)% increased Lightning Damage$/, v => ({lightningPct: pct(v) * count})],
      [/^([\d.]+)% increased Physical Damage$/, v => ({physicalPct: pct(v) * count})],
      [/^([\d.]+)% increased Global Critical Strike Chance$/,
        v => ({critChancePct: pct(v) * count})],
      [/^([\d.]+)% increased Evasion Rating$/, v => ({evasionRatingPct: pct(v) * count})],
      [/^([\d.]+)% increased Energy Shield$/, v => ({energyShieldPct: pct(v) * count})],
      [/^([\d.]+)% increased Armour$/, v => ({armorPct: pct(v) * count})],
      [/^([\d.]+)% increased Unarmed Attack Speed with Melee Skills$/,
        v => unarmedMelee(env) ? {attackSpeed: pct(v) * count} : {}],
    ];
    for (const [pattern, make] of grantMap) {
      const gm = grant.match(pattern);
      if (gm) return make(Number(gm[1]));
    }
    return null;
  }
  if (/^Dexterity and Intelligence from passives in Radius count towards Strength Melee Damage bonus$/.test(text))
    return env.skill?.tags?.includes('近战') && env.skill?.tags?.includes('攻击')
      ? {damagePct: (ctx.attrsAlloc.dexterity + ctx.attrsAlloc.intelligence) * .002}
      : {};
  if (/metres to Melee Strike Range/.test(text)) return null;
  if ((m = text.match(/^With (?:at least )?40 (Strength|Dexterity|Intelligence) in Radius, (.+)$/)))
    return ctx.attrsAll[ATTR_KEYS[m[1]]] >= 40
      ? thresholdEffect(m[2], def, env) : {};
  if ((m = text.match(/^With 40 total (Strength|Dexterity|Intelligence) and (Strength|Dexterity|Intelligence) in Radius, (.+)$/)))
    return ctx.attrsAll[ATTR_KEYS[m[1]]] + ctx.attrsAll[ATTR_KEYS[m[2]]] >= 40
      ? thresholdEffect(m[3], def, env) : {};
  if ((m = text.match(/^Minions have \+([\d.]+)% Chance to Block (Attack|Spell) Damage$/)))
    return {[m[2] === 'Attack' ? 'minionBlock' : 'minionSpellBlock']: pct(m[1])};
  if (/^Skeletons gain Added Chaos Damage/.test(text)) return null;
  return null;
}

// UI preview: what this jewel does in a given socket right now.
export function radiusPreviewLines(s, jewel, branch) {
  const def = jewel?.rarity === 'unique' ? uniqueJewelDef(jewel.unique) : null;
  if (!def?.radius || !branch || branch.includes('/')) return [];
  const ctx = radiusContext(s, branch, def, jewel);
  if (!ctx) return [];
  const tier = RADIUS_TIERS[def.radius];
  const lines = [`半径（${tier.label}）：覆盖 ${ctx.nodes.length} 个天赋，`
    + `已点亮 ${ctx.allocatedNodes.length} 个（大点 ${ctx.notablesAlloc} 个）；`
    + `半径内属性 力 ${ctx.attrsAll.strength} / 敏 ${ctx.attrsAll.dexterity}`
    + ` / 智 ${ctx.attrsAll.intelligence}（门槛按全部节点计）`];
  if (def.faction)
    lines.push(`模拟口径：种子 ${jewel.values?.[0]} 决定半径内节点`
      + `${def.faction === 'karui' || def.faction === 'maraketh' ? '附加' : '替换'}`
      + '属性，不复刻原版种子算法；基石被征服者基石替换。');
  if (def.faction === 'templar')
    lines.push(`当前虔诚 ${ctx.devotion}（已点小点每处 10、大点每处 30）。`);
  return lines;
}
