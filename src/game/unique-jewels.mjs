// Unique (legendary) jewels: fixed-mod normal/prismatic jewels, the four
// Gaze abyss eyes, Watcher's Eye (B9 batch), and radius / threshold /
// timeless / Historic jewels (B11 batch, settled in radius-jewels.mjs).
// Definitions come from src/data/unique-jewel-data.mjs (generated from
// PoB vendor, modern variants); trap jewels are excluded by user decision.
//
// Instance shapes (all rarity:'unique', affixes:[] so existing craft/UI
// paths keep working):
//   fixed:   {unique: defId, values: [rolled per (min-max) range, in order]}
//   watcher: {unique: 'watchers-eye',
//             watcher: {base: 'life'|'mana'|'es', baseValue,
//                       mods: [{id, values}]}}
// Settlement: uniqueJewelStatsInto() for tree/gear sockets (called from
// jewelStats), watcherEyeStats() separately after applyAuras because its
// mods only apply while the matching aura actually affects the player.
import {UNIQUE_JEWEL_DEFS, WATCHER_EYE_MODS, uniqueJewelDef,
  socketedUniqueJewelCount} from '../data/unique-jewel-data.mjs';
import {parseLine, rollRange} from '../items/pob-mods.mjs';
import {translatedLineText} from '../items/equipment-text.mjs';
import {uniqueLineStats, conditionalUniqueLineStats} from '../items/unique-effects.mjs';
import {freshEntityId} from '../core/entity-ids.mjs';
import {uniqueConditionContext} from '../items/pob-uniques.mjs';
import {TREE_NODES, TREE_NODE_BY_ID, CLASS_START_NODES} from '../core/talent-tree.mjs';
import {radiusContext, radiusLineStats, RADIUS_TIERS} from './radius-jewels.mjs';
import {post319UniqueVersion} from '../data/version-exclusions.mjs';
import {isForbiddenJewel, forbiddenDisplayLines, validForbiddenJewel} from './forbidden-jewels.mjs';
import {pctValue as pct, mergeStatValue} from '../core/util.mjs';

export {uniqueJewelDef};

const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
export function lineRanges(line) {
  return [...line.matchAll(RANGE)].map(m => {
    const [a, b] = [Number(m[1]), Number(m[2])];
    const step = Number.isInteger(a) && Number.isInteger(b) ? 1 : .1;
    return {min: Math.min(a, b), max: Math.max(a, b), step};
  });
}
const defRanges = def => def.lines.flatMap(lineRanges);
const watcherModById = new Map(WATCHER_EYE_MODS.map(mod => [mod.id, mod]));

// Aura gem ids for the 16 auras in the Watcher's Eye pool.
export const WATCHER_AURA_GEMS = {
  'Anger': 'pob-anger', 'Clarity': 'pob-clarity',
  'Determination': 'pob-determination', 'Discipline': 'pob-discipline',
  'Grace': 'pob-grace', 'Haste': 'pob-haste', 'Hatred': 'pob-hatred',
  'Malevolence': 'pob-malevolence', 'Precision': 'pob-precision',
  'Purity of Elements': 'pob-purity-of-elements',
  'Purity of Fire': 'pob-purity-of-fire',
  'Purity of Ice': 'pob-purity-of-ice',
  'Purity of Lightning': 'pob-purity-of-lightning',
  'Vitality': 'pob-vitality', 'Wrath': 'pob-wrath',
  'Zealotry': 'pob-zealotry',
};

// Drop weights: one share per jewel name, split across its variants
// (Grand Spectrum x9, Split Personality x9, Lord of Steel x3), so variant
// jewels are not nine times as common as single-form jewels. Watcher's
// Eye takes one name share in the normal pool.
const nameCounts = new Map();
for (const def of UNIQUE_JEWEL_DEFS)
  nameCounts.set(def.name, (nameCounts.get(def.name) || 0) + 1);
const defWeight = def => 1 / nameCounts.get(def.name);

const newId = (rng, id) => id || (rng(), freshEntityId('jewel'));

export function rollWatchersEye(rng, {level = 1, id} = {}) {
  const base = ['life', 'mana', 'es'][Math.floor(rng() * 3)];
  const baseValue = 4 + Math.floor(rng() * 3); // (4-6)%
  const count = 1 + Math.floor(rng() * 3); // 1-3 aura mods, modern pool
  const pool = [...WATCHER_EYE_MODS];
  const mods = [];
  for (let i = 0; i < count; i++) {
    const mod = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    mods.push({id: mod.id,
      values: lineRanges(mod.lines[0]).map(bounds => rollRange(bounds, rng))});
  }
  return {id: newId(rng, id), kind: 'normal', base: 'prismatic', level,
    rarity: 'unique', unique: 'watchers-eye', affixes: [],
    name: "守望之眼 Watcher's Eye", watcher: {base, baseValue, mods}};
}

export function rollUniqueJewel(rng, {kind = 'normal', level = 1, id} = {}) {
  const defs = UNIQUE_JEWEL_DEFS.filter(def => def.kind === kind
    && uniqueJewelInDropPool(def));
  const entries = defs.map(def => [def, defWeight(def)]);
  if (kind === 'normal') entries.push(['watchers-eye', 1]);
  let roll = rng() * entries.reduce((sum, [, w]) => sum + w, 0);
  const picked = entries.find(([, w]) => (roll -= w) < 0)?.[0] ?? entries.at(-1)[0];
  if (picked === 'watchers-eye') return rollWatchersEye(rng, {level, id});
  const def = picked;
  const jewel = {id: newId(rng, id), kind: def.kind, base: def.base, level,
    rarity: 'unique', unique: def.id, affixes: [],
    name: def.variant ? `${def.name} (${def.variant})` : def.name,
    values: defRanges(def).map(bounds => rollRange(bounds, rng)),
    ...(def.corrupted ? {corrupted: true} : {})};
  if (def.faction) {
    // Timeless/Historic: values[0] is the seed; the conqueror picks the
    // keystone, Militant Faith also rolls two distinct devotion mods.
    jewel.conqueror = def.conquerors[Math.floor(rng() * def.conquerors.length)];
    if (def.devotionLines?.length) {
      const pool = def.devotionLines.map((_, i) => i);
      jewel.devotion = [0, 1].map(() =>
        pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
  }
  return jewel;
}

// Substitute rolled values into a def line. `cursor` tracks the flat
// values array across lines.
const CONQUEROR_ZH = {Asenath:'阿森纳斯',Nasima:'纳西玛',Balbala:'巴尔巴拉',Cadiro:'卡迪罗',Victario:'维多里奥',Caspiro:'卡斯皮罗',Doryani:'多里亚尼',Xibaqua:'西巴夸',Ahuana:'阿胡阿纳',Vorana:'沃拉娜',Uhtred:'乌特雷德',Medved:'梅德韦德',Kaom:'冈姆',Rakiata:'拉基亚塔',Akoya:'阿科亚',Avarius:'阿瓦里乌斯',Dominus:'多米纳斯',Maxarius:'马克萨里乌斯',Tecrod:'特克罗德',Ulaman:'乌拉曼',Kurgal:'库尔加尔',Amanamu:'阿玛纳穆',Zorath:'佐拉斯'};
const LIMIT_GROUP_ZH = {'grand-spectrum':'宏伟光谱','split-personality':'分裂人格','combat-focus':'战斗专注',survival:'生存',historic:'历史'};
function substitute(line, values, cursor, display = false) {
  return ((display && translatedLineText(line)) || line).replace(RANGE, () => {
    const value = values[cursor.index++];
    return value === undefined ? '?' : String(Math.round(value * 100) / 100);
  });
}
export function uniqueJewelDisplayLines(jewel) {
  if (isForbiddenJewel(jewel)) return forbiddenDisplayLines(jewel);
  if (jewel.unique === 'watchers-eye') {
    const baseLabel = {life: '最大生命', mana: '最大魔力', es: '最大能量护盾'}[jewel.watcher.base];
    return [`${baseLabel}提高 ${jewel.watcher.baseValue}%`,
      ...jewel.watcher.mods.map(mod => {
        const def = watcherModById.get(mod.id);
        return def ? substitute(def.lines[0], mod.values, {index: 0}, true) : mod.id;
      })];
  }
  const def = uniqueJewelDef(jewel.unique);
  if (!def) return [];
  const cursor = {index: 0};
  const lines = def.lines.map(line => substitute(line, jewel.values || [], cursor, true)
    .replace(/\{(?:conqueror|征服者)\}/, CONQUEROR_ZH[jewel.conqueror || def.conquerors?.[0]] || jewel.conqueror || def.conquerors?.[0] || ''));
  if (def.radius) lines.push(`半径：${RADIUS_TIERS[def.radius].label}`);
  if (def.faction) {
    lines.push('模拟口径：种子决定半径内节点的征服结果，不复刻原版种子算法；仅镶嵌于天赋树插槽时生效。');
    for (const index of jewel.devotion || [])
      if (def.devotionLines?.[index]) lines.push(translatedLineText(def.devotionLines[index]) ?? def.devotionLines[index]);
  }
  if (def.limit) lines.push(`限制：最多镶嵌 ${def.limit} 颗${def.limitGroup ? `（${LIMIT_GROUP_ZH[def.limitGroup] || def.limitGroup} 组）` : ''}`);
  if (def.requiresLevel) lines.push(`需要等级 ${def.requiresLevel}`);
  if (jewel.corrupted) lines.push('已腐化');
  return lines;
}

// Socketing gate shared by tree sockets and gear abyssal sockets:
// Limited-to (original: socketing restriction, drops unrestricted) and
// the jewel's level requirement. Returns an error message or null.
// `replacingId` is the jewel currently in the target socket, if any, so
// swapping within the limit is not double-counted.
export function uniqueJewelSocketError(s, jewel, replacingId = null) {
  if (jewel?.rarity !== 'unique' || !jewel.unique) return null;
  if (isForbiddenJewel(jewel)) {
    const bag = new Map((s.jewelBag || []).map(j => [j.id, j]));
    const count = Object.values(s.jewels || {})
      .filter(id => id !== replacingId && bag.get(id)?.unique === jewel.unique)
      .length;
    return count >= 1 ? `${jewel.name} 限制最多镶嵌 1 颗，已达上限。` : null;
  }
  const def = uniqueJewelDef(jewel.unique);
  if (def?.requiresLevel && (s.level || 1) < def.requiresLevel)
    return `需要等级 ${def.requiresLevel} 才能镶嵌${jewel.name}。`;
  if (def?.limit) {
    let count = socketedUniqueJewelCount(s, def);
    if (replacingId) {
      const old = (s.jewelBag || []).find(j => j.id === replacingId);
      if (old?.rarity === 'unique' && old.unique
        && (def.limitGroup
          ? uniqueJewelDef(old.unique)?.limitGroup === def.limitGroup
          : old.unique === def.id)) count--;
    }
    if (count >= def.limit)
      return `${jewel.name} 限制最多镶嵌 ${def.limit} 颗，已达上限。`;
  }
  return null;
}

export function validUniqueJewel(jewel) {
  if (isForbiddenJewel(jewel)) return validForbiddenJewel(jewel);
  if (jewel.unique === 'watchers-eye') {
    const w = jewel.watcher;
    if (jewel.kind !== 'normal' || jewel.base !== 'prismatic' || !w
      || !['life', 'mana', 'es'].includes(w.base)
      || !Number.isInteger(w.baseValue) || w.baseValue < 4 || w.baseValue > 6
      || !Array.isArray(w.mods) || w.mods.length < 1 || w.mods.length > 3)
      return false;
    const seen = new Set();
    return w.mods.every(mod => {
      const def = watcherModById.get(mod?.id);
      if (!def || seen.has(mod.id) || !Array.isArray(mod.values)) return false;
      seen.add(mod.id);
      const ranges = lineRanges(def.lines[0]);
      return mod.values.length === ranges.length && mod.values.every((value, i) =>
        Number.isFinite(value) && value >= ranges[i].min && value <= ranges[i].max);
    });
  }
  const def = uniqueJewelDef(jewel.unique);
  if (!def || jewel.kind !== def.kind || jewel.base !== def.base
    || !Array.isArray(jewel.values)) return false;
  const ranges = defRanges(def);
  if (jewel.values.length !== ranges.length || !jewel.values.every((value, i) =>
    Number.isFinite(value) && value >= ranges[i].min && value <= ranges[i].max))
    return false;
  if (def.faction) {
    if (!def.conquerors.includes(jewel.conqueror)) return false;
    if (def.devotionLines?.length) {
      const devotion = jewel.devotion;
      if (!Array.isArray(devotion) || devotion.length !== 2
        || devotion[0] === devotion[1]
        || !devotion.every(i => Number.isInteger(i)
          && i >= 0 && i < def.devotionLines.length)) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Settlement
// ---------------------------------------------------------------------------
const nodeById = TREE_NODE_BY_ID;

// Environment shared by every unique jewel settled in one jewelStats call.
export function createUniqueJewelEnv(s, skill, baseStats, extras = {}) {
  const bag = new Map((s.jewelBag || []).map(j => [j.id, j]));
  const treeJewels = extras.treeJewels || [];
  const socketed = treeJewels.map(entry => entry.jewel);
  const equipped = Object.values(s.equipment || {}).filter(Boolean);
  return {
    s, skill, base: baseStats || {},
    isAttack: !!skill?.tags?.includes('攻击'),
    treeJewels,
    affectingAbyss: extras.affectingAbyss || [],
    grandSpectrumCount: socketed.filter(j => j.unique?.startsWith('grand-spectrum')).length,
    primordialCount: socketed.filter(j =>
      uniqueJewelDef(j.unique)?.tags?.includes('primordial')).length
      + equipped.filter(item => /Primordial/.test(item.name || '')).length,
    magicItemCount: equipped.filter(item => item.rarity === 'magic').length,
    corruptedItemCount: equipped.filter(item => item.corrupted).length,
    bag,
    condCtx: null,
  };
}
function condCtx(env) {
  env.condCtx ??= uniqueConditionContext(env.s, null, env.isAttack);
  return env.condCtx;
}

// Split Personality: +25% effect per allocated passive between the socket
// and the class start (allocated path length, excluding both ends).
export function splitPersonalityScale(s, socketNodeId) {
  const start = CLASS_START_NODES[s.classId];
  if (!start || !socketNodeId) return 1;
  const allocated = new Set(s.allocated || []);
  const seen = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift();
    if (id === socketNodeId) break;
    for (const next of nodeById.get(id)?.connections || []) {
      if (seen.has(next) || (next !== socketNodeId && !allocated.has(next))) continue;
      seen.set(next, seen.get(id) + 1);
      queue.push(next);
    }
  }
  const distance = seen.get(socketNodeId);
  return distance === undefined ? 1 : 1 + .25 * Math.max(0, distance - 1);
}

const CLASS_BY_START = {warrior: 'Marauder', duelist: 'Duelist', ranger: 'Ranger',
  shadow: 'Shadow', witch: 'Witch', templar: 'Templar', scion: 'Scion'};
function connectedClasses(s) {
  const allocated = new Set(s.allocated || []);
  return Object.entries(CLASS_START_NODES)
    .filter(([, nodeId]) => allocated.has(nodeId))
    .map(([classId]) => CLASS_BY_START[classId]);
}

// Line rules on substituted text. Every channel here is consumed by the
// engine/combat code (verified by grep); lines with no channel are listed
// in UNRESOLVED_UNIQUE_JEWEL_LINES below instead of being approximated.
const RULES = [
  [/^([+-]?[\d.]+)% increased (Strength|Dexterity|Intelligence)$/,
    m => ({[m[2].toLowerCase() + 'Pct']: pct(m[1])})],
  [/^([+-]?[\d.]+)% reduced (Strength|Dexterity|Intelligence)$/,
    m => ({[m[2].toLowerCase() + 'Pct']: -pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Attributes$/,
    m => ({strengthPct: pct(m[1]), dexterityPct: pct(m[1]), intelligencePct: pct(m[1])})],
  [/^Minions have ([+-]?[\d.]+)% increased Movement Speed$/, m => ({minionMovementSpeed: pct(m[1])})],
  [/^Minions have \+([\d.]+)% chance to Suppress Spell Damage$/, m => ({minionSuppression: pct(m[1])})],
  [/^Minions have ([+-]?[\d.]+)% increased maximum Life$/, m => ({minionLifePct: pct(m[1])})],
  [/^Golems have ([+-]?[\d.]+)% increased Attack and Cast Speed$/,
    m => ({minionAttackSpeed: pct(m[1]), minionCastSpeed: pct(m[1])})],
  [/^([\d.]+)% increased Effect of Buffs granted by your Golems$/, m => ({golemBuffEffectPct: pct(m[1])})],
  [/^Summoned Golems Regenerate ([\d.]+)% of their Life per second$/,
    m => ({minionLifeRegenPct: pct(m[1])})],
  [/^Golems have ([+-]?[\d.]+)% increased Maximum Life$/, m => ({minionGolemLifePct: pct(m[1])})],
  [/^([+-]?[\d.]+) to maximum number of Summoned Golems$/, m => ({minionGolemLimit: Number(m[1])})],
  [/^\+([\d.]+) to maximum number of Spectres$/, m => ({minionSpectreLimit: Number(m[1])})],
  [/^Summon ([\d.]+) additional Skeletons with Summon Skeletons$/,
    m => ({minionSkeletonLimit: Number(m[1])})],
  [/^([+-]?[\d.]+)% reduced Skeleton Duration$/, m => ({minionDurationPct: -pct(m[1])})],
  [/^Minions deal ([+-]?[\d.]+)% increased Damage$/, m => ({minionPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Skeleton Attack Speed$/, m => ({minionAttackSpeed: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Skeleton Cast Speed$/, m => ({minionCastSpeed: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Skeleton Movement Speed$/, m => ({minionMovementSpeed: pct(m[1])})],
  [/^Raised Spectres have ([+-]?[\d.]+)% increased Critical Strike Chance$/,
    m => ({minionCritChancePct: pct(m[1])})],
  [/^([+-]?[\d.]+)% reduced Totem Damage$/, m => ({totemPct: -pct(m[1])})],
  [/^Totems fire ([\d.]+) additional Projectiles$/, (m, env) => env.skill?.tags?.includes('图腾') ? {additionalProjectiles: Number(m[1])} : {}],
  [/^Projectiles Pierce an additional Target$/, {pierce: 1}],
  [/^([+-]?[\d.]+)% increased Projectile Damage$/, m => ({projectilePct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Burning Damage$/, m => ({burningPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% reduced Quantity of Items found$/, m => ({itemQuantity: -pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Stun and Block Recovery$/,
    m => ({stunRecovery: pct(m[1]), blockRecoveryPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% faster start of Energy Shield Recharge$/, m => ({fasterESRecharge: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Damage taken while on Full Energy Shield$/,
    (m, env) => (env.s.barrier || 0) >= (env.base.barrierMax || Infinity)
      ? {damageTakenPct: pct(m[1])} : {}],
  [/^-([\d.]+) to Maximum (Endurance|Frenzy|Power) Charges$/,
    m => ({['max' + m[2] + 'Charges']: -Number(m[1])})],
  [/^Hits have ([+-]?[\d.]+)% increased Critical Strike Chance against you$/,
    m => ({enemyCritChancePct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Mana Regeneration Rate$/, m => ({manaRegenPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% reduced Mana Cost of Skills$/, m => ({manaDiscount: pct(m[1])})],
  [/^Non-Channelling Skills have -([\d.]+) to Total Mana Cost$/,
    (m, env) => env.skill?.tags?.includes('引导') ? {} : {manaCostFlat: -Number(m[1])}],
  [/^([+-]?[\d.]+)% increased Skill Effect Duration$/, m => ({skillDurationPct: pct(m[1])})],
  [/^\+([\d.]+) to Maximum Rage$/, m => ({maxRage: Number(m[1])})],
  [/^([+-]?[\d.]+)% increased Life Recovery from Flasks$/, m => ({flaskLifeRecoveryPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Effect of your Curses$/, m => ({curseEffectPct: pct(m[1])})],
  [/^Flasks applied to you have ([+-]?[\d.]+)% increased Effect$/, m => ({flaskEffectPct: pct(m[1])})],
  [/^Flasks applied to you have ([+-]?[\d.]+)% reduced Effect$/, m => ({flaskEffectPct: -pct(m[1])})],
  [/^([+-]?[\d.]+)% reduced Flask Charges gained$/, m => ({flaskChargeGainPct: -pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Flask Effect Duration$/, m => ({flaskDurationPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Global Accuracy Rating$/, m => ({accuracyPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Global Critical Strike Chance$/, m => ({critChancePct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Global Defences$/,
    m => ({armorPct: pct(m[1]), evasionRatingPct: pct(m[1]), energyShieldPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased maximum Life$/, m => ({hpPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Damage$/, m => ({damagePct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Movement Speed$/, m => ({movementSpeed: pct(m[1])})],
  [/^([+-]?[\d.]+)% reduced Movement Speed$/, m => ({movementSpeed: -pct(m[1])})],
  [/^Lose ([\d.]+)% of Life on Kill$/, m => ({lifeOnKillPct: -pct(m[1])})],
  [/^Recover ([\d.]+)% of Mana on Kill$/, m => ({manaOnKillPct: pct(m[1])})],
  [/^Lose ([\d.]+)% of Energy Shield on Kill$/, m => ({esOnKillPct: -pct(m[1])})],
  [/^Recover ([\d.]+)% of Life on Kill$/, m => ({lifeOnKillPct: pct(m[1])})],
  [/^Recover ([\d.]+)% of Energy Shield on Kill$/, m => ({esOnKillPct: pct(m[1])})],
  [/^Cannot Leech or Regenerate Mana$/,
    {manaRegenPct: -1}],
  [/^([+-]?[\d.]+)% increased Armour while Bleeding$/,
    (m, env) => (env.s.playerAilments?.bleeds || []).some(b => b.remaining > 0)
      ? {armorPct: pct(m[1])} : {}],
  [/^\+([\d.]+)% to Chaos Resistance per Poison on you$/,
    (m, env) => ({chaosResistance: pct(m[1])
      * (env.s.playerAilments?.poisons?.length || 0)})],
  // Watcher's Eye / aura-conditional lines (aura suffix stripped by caller).
  [/^([+-]?[\d.]+)% additional Physical Damage Reduction$/, m => ({physicalReduction: pct(m[1])})],
  [/^\+([\d.]+)% Chance to Block Attack Damage$/, m => ({block: pct(m[1])})],
  [/^\+([\d.]+)% Chance to Block Spell Damage$/, m => ({spellBlock: pct(m[1])})],
  [/^Prevent \+([\d.]+)% of Reflected (Physical|Fire|Cold|Lightning|Elemental) Damage you would take$/,
    m => ({['reflected' + m[2] + 'DamagePreventedPct']: pct(m[1])})],
  [/^\+([\d.]+) to Armour$/, m => ({armor: Number(m[1])})],
  [/^\+([\d.]+)% chance to Suppress Spell Damage$/, m => ({suppression: pct(m[1])})],
  [/^Regenerate ([\d.]+)% of Energy Shield per Second$/, m => ({esRegenPct: pct(m[1])})],
  [/^Gain ([\d.]+) Energy Shield per Enemy Hit$/, m => ({energyShieldOnHit: Number(m[1])})],
  [/^([+-]?[\d.]+)% increased Energy Shield Recovery Rate$/,
    m => ({energyShieldRecoveryRatePct: pct(m[1])})],
  [/^Damage Penetrates ([+-]?[\d.]+)% (Fire|Cold|Lightning) Resistance$/,
    m => ({[m[2].toLowerCase() + 'Penetration']: pct(m[1])})],
  [/^([+-]?[\d.]+)% of (Fire|Cold|Lightning) Damage (?:is )?Leeched as (Life|Mana|Energy Shield)$/,
    m => ({[m[2].toLowerCase() + (m[3] === 'Energy Shield' ? 'EnergyShield' : m[3]) + 'Leech']: pct(m[1])})],
  [/^Gain ([+-]?[\d.]+)% of Physical Damage as Extra (Fire|Cold|Lightning) Damage$/,
    m => ({['extraPhys' + m[2]]: pct(m[1])})],
  [/^([+-]?[\d.]+)% of Physical Damage Converted to (Fire|Cold|Lightning) Damage$/,
    m => ({['physTo' + m[2]]: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased (Fire|Cold|Lightning) Damage$/,
    m => ({[m[2].toLowerCase() + 'Pct']: pct(m[1])})],
  [/^\+([\d.]+)% to Critical Strike Multiplier$/, m => ({critMulti: pct(m[1])})],
  [/^\+([\d.]+)% to Critical Strike Chance$/, m => ({critChance: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Critical Strike Chance$/, m => ({critChancePct: pct(m[1])})],
  [/^Adds ([\d.]+) to ([\d.]+) Cold Damage$/,
    m => ({coldMin: Number(m[1]), coldMax: Number(m[2])})],
  [/^([+-]?[\d.]+)% of Damage leeched as Life$/, m => ({lifeLeech: pct(m[1])})],
  [/^Regenerate ([\d.]+) Life per Second$/, m => ({regen: Number(m[1])})],
  [/^Regenerate ([\d.]+)% of Life per second$/, m => ({lifeRegenPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Life Recovery Rate$/, m => ({lifeRecoveryRatePct: pct(m[1])})],
  [/^Gain ([\d.]+) Life per Enemy Hit$/, m => ({lifeOnHit: Number(m[1])})],
  [/^([+-]?[\d.]+)% increased Life Recovery from Flasks$/, m => ({flaskLifeRecoveryPct: pct(m[1])})],
  [/^-([\d.]+) to Total Mana Cost of Skills$/, m => ({manaCostFlat: -Number(m[1])})],
  [/^([+-]?[\d.]+)% of Damage taken from Mana before Life$/, m => ({damageFromManaPct: pct(m[1])})],
  [/^Gain ([+-]?[\d.]+)% of Maximum Mana as Extra Maximum Energy Shield$/,
    (m, env) => ({energyShield: (env.base.maxMana || 0) * pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Mana Recovery Rate$/, m => ({manaRecoveryRatePct: pct(m[1])})],
  [/^([+-]?[\d.]+)% of Damage taken Recouped as Mana$/, m => ({manaRecoup: pct(m[1])})],
  [/^You gain Onslaught for 4 seconds on Kill$/, {onslaughtOnKillChance: 1}],
  [/^You have Phasing$/, {phasing: 1}],
  [/^Debuffs on you expire ([+-]?[\d.]+)% faster$/,
    m => ({debuffExpireFasterPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Cooldown Recovery Rate of Movement Skills used$/,
    m => ({movementSkillCooldownRecoveryPct: pct(m[1])})],
  [/^([+-]?[\d.]+)% of Physical Damage from Hits taken as (Fire|Cold|Lightning) Damage$/,
    m => ({['physicalTakenAs' + m[2]]: pct(m[1])})],
  [/^([+-]?[\d.]+)% of (Fire|Cold|Lightning) and (Fire|Cold|Lightning) Damage taken as (Fire|Cold|Lightning) Damage$/,
    m => ({[m[2].toLowerCase() + 'TakenAs' + m[4]]: pct(m[1]),
      [m[3].toLowerCase() + 'TakenAs' + m[4]]: pct(m[1])})],
  [/^Immune to (Ignite|Freeze|Shock)$/,
    m => ({[m[1].toLowerCase() + 'Immune']: 1})],
  [/^Unaffected by (Burning|Chilled|Shocked) Ground$/,
    m => ({['unaffectedBy' + m[1] + 'Ground']: 1})],
  [/^Unaffected by (Vulnerability|Enfeeble|Temporal Chains|Flammability|Frostbite|Conductivity|Elemental Weakness)$/,
    m => ({['unaffectedBy' + m[1].replace(/ /g, '')]: 1})],
  [/^Unaffected by (Poison|Bleeding)$/, m => ({[m[1].toLowerCase() + 'Immune']: 1})],
  [/^\+([\d.]+)% to Chaos Resistance$/, m => ({chaosResistance: pct(m[1])})],
  [/^-([\d.]+)% to all Elemental Resistances$/, m => ({resistance: -pct(m[1])})],
  [/^-([\d.]+)% to all maximum Elemental Resistances$/,
    m => ({maxFireResistance: -pct(m[1]), maxColdResistance: -pct(m[1]),
      maxLightningResistance: -pct(m[1])})],
  [/^\+([\d.]+)% to all maximum Elemental Resistances$/,
    m => ({maxFireResistance: pct(m[1]), maxColdResistance: pct(m[1]),
      maxLightningResistance: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Attack Damage$/, m => ({attackPct: pct(m[1])})],
  [/^Gain a Flask Charge when you deal a Critical Strike$/, {flaskChargeOnCrit: 1}],
  [/^([+-]?[\d.]+)% increased Attack Speed$/, m => ({attackSpeed: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Cast Speed$/, m => ({castSpeed: pct(m[1])})],
  [/^Cannot be Blinded$/, {blindImmune: 1}],
  [/^\+([\d.]+)% to Damage over Time Multiplier$/, m => ({dotMultiplier: pct(m[1])})],
  [/^([+-]?[\d.]+)% increased Recovery rate of Life and Energy Shield$/,
    m => ({lifeRecoveryRatePct: pct(m[1]), energyShieldRecoveryRatePct: pct(m[1])})],
  [/^Damaging Ailments you inflict deal Damage ([+-]?[\d.]+)% faster$/,
    m => ({igniteFaster: pct(m[1]), poisonFaster: pct(m[1]), bleedFaster: pct(m[1])})],
  [/^Effects of Consecrated Ground you create Linger for ([\d.]+) seconds$/,
    m => ({consecratedLingerSeconds: Number(m[1])})],
  [/^Consecrated Ground you create causes enemies to take ([+-]?[\d.]+)% increased Damage$/,
    m => ({consecratedDamageTakenPct: pct(m[1])})],
  // Ground-condition bonuses are permanent (2026-12-31): enemies count
  // as standing on consecrated ground with no ground created. The
  // Watcher's Eye Zealotry variant is aura-gated by its caller.
  [/^([+-]?[\d.]+)% increased Critical Strike Chance against Enemies on Consecrated Ground(?: while affected by Zealotry)?$/,
    m => ({critChancePct: pct(m[1])})],
  [/^Consecrated Ground you create while affected by Zealotry causes enemies to take ([+-]?[\d.]+)% increased Damage$/,
    m => ({consecratedDamageTakenPct: pct(m[1])})],
  // B8 combat channels (unique-systems.mjs / engine hooks).
  [/^([\d.]+)% of Damage taken from Stunning Hits is Recovered as Life$/,
    m => ({bloodnotchRecoverPct: pct(m[1])})],
  [/^Minions Recover ([\d.]+)% of their Life when they Block$/,
    m => ({minionLifeOnBlockPct: pct(m[1])})],
  [/^Maximum ([\d.]+) Fragile Regrowth$/, m => ({fragileRegrowthMax: Number(m[1])})],
  [/^([\d.]+)% of Life Regenerated per second per Fragile Regrowth$/,
    m => ({fragileRegrowthRegenPct: pct(m[1])})],
  [/^Lose all Fragile Regrowth when Hit$/, {fragileRegrowthLoseAllOnHit: 1}],
  [/^Gain 1 Fragile Regrowth each second$/, {fragileRegrowthPerSecond: 1}],
  [/^Gain up to maximum Fragile Regrowth when Hit$/, {fragileRegrowthGainMaxOnHit: 1}],
  [/^Lose 1 Fragile Regrowth each second$/, {fragileRegrowthLosePerSecond: 1}],
  [/^\+1 second to Summon Skeleton Cooldown$/,
    (m, env) => env.skill?.id === 'pob-summon-skeletons' ? {cooldownFlat: 1} : {}],
  [/^Call of Steel causes ([\d.]+)% increased Reflected Damage$/,
    m => ({callOfSteelReflectedPct: pct(m[1])})],
  [/^Call of Steel has ([\d.]+)% increased Use Speed$/,
    m => ({callOfSteelUseSpeedPct: pct(m[1])})],
  [/^Call of Steel deals Reflected Damage with ([\d.]+)% increased Area of Effect$/,
    m => ({callOfSteelAreaPct: pct(m[1])})],
  [/^Impale Damage dealt to Enemies Impaled by you Overwhelms ([\d.]+)% Physical Damage Reduction$/,
    m => ({impaleOverwhelmPct: pct(m[1])})],
  [/^([\d.]+)% chance to Gain Unholy Might for 4 seconds on Melee Kill$/,
    m => ({unholyMightOnMeleeKillChance: pct(m[1])})],
  [/^When you Kill an Enemy Cursed with a Non-Aura Hex, become Immune to Curses for remaining Hex Duration$/,
    {witchbaneCurseImmunity: 1}],
  [/^Golems have \+([\d.]+) to Armour$/, m => ({golemArmorFlat: Number(m[1])})],
  [/^Summoned Golems have ([\d.]+)% increased Cooldown Recovery Rate$/,
    m => ({golemCooldownRecoveryPct: pct(m[1])})],
  [/^\+([\d.]+)% chance to be Frozen, Shocked and Ignited$/,
    m => ({selfAilmentOnHitChance: pct(m[1])})],
  [/^([\d.]+)% chance to gain an additional Vaal Soul per Enemy Shattered$/,
    m => ({vaalSoulsOnShatterChance: pct(m[1])})],
  [/^([\d.]+)% chance to gain an additional Vaal Soul on Kill$/,
    m => ({vaalSoulsOnKillChance: pct(m[1])})],
  [/^Vaal Skills have ([\d.]+)% chance to regain consumed Souls when used$/,
    m => ({vaalSoulRegainChance: pct(m[1])})],
  [/^Lose an Endurance Charge each second$/, {loseEndurancePerSecond: 1}],
  [/^Lose a Frenzy Charge each second$/, {loseFrenzyPerSecond: 1}],
  [/^Lose a Power Charge each second$/, {losePowerPerSecond: 1}],
  [/^\+([\d.]+)% to Off Hand Critical Strike Chance per 10 Maximum Energy Shield on Shield$/,
    (m, env) => ({offHandCritChancePct: pct(m[1]) *
      Math.floor((env.s.equipment?.offhand?.stats?.energyShield || 0) / 10)})],
  [/^\+([\d.]+)% to Off Hand Critical Strike Multiplier per 10 Maximum Energy Shield on Shield$/,
    (m, env) => ({offHandCritMulti: pct(m[1]) *
      Math.floor((env.s.equipment?.offhand?.stats?.energyShield || 0) / 10)})],
  [/^([\d.]+)% increased Damage per Curse on you$/,
    m => ({damagePerPlayerCursePct: pct(m[1])})],
  [/^An additional Curse can be applied to you$/, {additionalCurseOnPlayer: 1}],
  [/^Raised Spectres have a Base Duration of ([\d.]+) seconds$/,
    m => ({spectreBaseDuration: Number(m[1])})],
  [/^Spectres do not travel between Areas$/, {spectresStayInArea: 1}],
  [/^Bleeding you inflict is Reflected to you$/, {goldenRuleReflectBleed: 1}],
  [/^Poison you inflict is Reflected to you if you have fewer than 100 Poisons on you$/,
    {goldenRuleReflectPoison: 1}],
  [/^Flasks gain ([\d.]+) Charges when you hit a Non-Unique Enemy, no more than once per second$/,
    m => ({flaskChargesOnHitNonUnique: Number(m[1])})],
  [/^([\d.]+)% less Flask Charges gained from Kills$/,
    m => ({flaskChargesOnKillLessPct: pct(m[1])})],
  [/^([\d.]+)% chance to Recover ([\d.]+)% of Mana when you use a Skill$/,
    m => ({clarityManaRecoverChance: pct(m[1]),
      clarityManaRecoverPct: pct(m[2])})],
  [/^Critical Strikes Penetrate ([\d.]+)% of Enemy Elemental Resistances$/,
    m => ({critPenetrationPct: pct(m[1])})],
  [/^Gain Arcane Surge for 4 seconds when you create Consecrated Ground$/,
    {arcaneSurgeOnConsecratedGround: 1}],
  [/^Spells which have gained Intensity Recently gain 1 Intensity every 0.5 Seconds$/,
    {intensityGainPerHalfSecond: 1}],
  [/^Spells which have gained Intensity Recently lose 1 Intensity every 0.5 Seconds$/,
    {intensityLosePerHalfSecond: 1}],
];

// Contextual lines: depend on socketed jewels, gear composition, tree
// connections or live state. Return null to fall through.
function specialLineStats(text, def, env) {
  let m;
  if ((m = text.match(/^([\d.]+)% increased Critical Strike Chance per Grand Spectrum$/)))
    return {critChancePct: pct(m[1]) * env.grandSpectrumCount};
  if ((m = text.match(/^Minions have \+([\d.]+)% to Critical Strike Multiplier per Grand Spectrum$/)))
    return {minionCritMulti: pct(m[1]) * env.grandSpectrumCount};
  if ((m = text.match(/^\+([\d.]+) to Minimum (Power|Frenzy|Endurance) Charges per Grand Spectrum$/)))
    return {['min' + m[2] + 'Charges']: Number(m[1]) * env.grandSpectrumCount};
  if ((m = text.match(/^\+([\d.]+)% to all Elemental Resistances per Grand Spectrum$/)))
    return {resistance: pct(m[1]) * env.grandSpectrumCount};
  if ((m = text.match(/^([\d.]+)% increased Maximum Life per Grand Spectrum$/)))
    return {hpPct: pct(m[1]) * env.grandSpectrumCount};
  if ((m = text.match(/^([\d.]+)% increased Elemental Damage per Grand Spectrum$/)))
    return {elementalDamagePct: pct(m[1]) * env.grandSpectrumCount};
  if ((m = text.match(/^([\d.]+)% chance to Avoid Elemental Ailments per Grand Spectrum$/)))
    return {elementalAilmentAvoidance: pct(m[1]) * env.grandSpectrumCount};
  if (text.startsWith("This Jewel's Socket has 25% increased effect")) return {};
  if ((m = text.match(/^\+1 to maximum number of Summoned Golems if you have 3 Primordial Items/)))
    return env.primordialCount >= 3 ? {minionGolemLimit: 1} : {};
  if ((m = text.match(/^([\d.]+)% increased Damage for each Magic Item Equipped$/)))
    return {damagePct: pct(m[1]) * env.magicItemCount};
  if (text.startsWith('With 5 Corrupted Items Equipped:')) {
    if (env.corruptedItemCount < 5) return {};
    if (def.id === 'hungry-abyss')
      return {chaosLifeLeech: env.base.physicalLifeLeech || 0};
    return {};
  }
  if ((m = text.match(/^Minions have \+([\d.]+)% to Damage over Time Multiplier per Ghastly Eye Jewel affecting you, up to a maximum of \+([\d.]+)%$/))) {
    const count = env.affectingAbyss.filter(j => j.base === 'ghastly').length;
    return {minionDotMultiplier: Math.min(pct(m[2]), pct(m[1]) * count)};
  }
  if ((m = text.match(/^([\d.]+)% increased Effect of Arcane Surge on you per Hypnotic Eye Jewel affecting you, up to a maximum of ([\d.]+)%$/))) {
    const count = env.affectingAbyss.filter(j => j.base === 'hypnotic').length;
    return {arcaneSurgeEffectPct: Math.min(pct(m[2]), pct(m[1]) * count)};
  }
  if ((m = text.match(/^([\d.]+)% increased Main Hand Critical Strike Chance per Murderous Eye Jewel affecting you, up to a maximum of ([\d.]+)%$/))) {
    const count = env.affectingAbyss.filter(j => j.base === 'murderous').length;
    return {critChancePct: Math.min(pct(m[2]), pct(m[1]) * count)};
  }
  if ((m = text.match(/^\+([\d.]+)% to Off Hand Critical Strike Multiplier per Murderous Eye Jewel affecting you, up to a maximum of \+([\d.]+)%$/))) {
    const count = env.affectingAbyss.filter(j => j.base === 'murderous').length;
    return {offHandCritMulti: Math.min(pct(m[2]), pct(m[1]) * count)};
  }
  if ((m = text.match(/^Projectiles have ([\d.]+)% chance to be able to Chain when colliding with terrain per Searching Eye Jewel affecting you, up to a maximum of ([\d.]+)%$/))) {
    const count = env.affectingAbyss.filter(j => j.base === 'searching').length;
    return null; // no terrain-chain chance channel
  }
  if (def.id === 'pure-talent' || def.id === 'replica-pure-talent') {
    if (text.startsWith('While your Passive Skill Tree connects')) return {};
    const classMatch = text.match(/^(\w+): (.+)$/);
    if (!classMatch) return null;
    if (!connectedClasses(env.s).includes(classMatch[1])) return {};
    return lineStats(classMatch[2], def, env) ?? {};
  }
  if (def.id === 'ancestral-vision' && text.startsWith('Modifiers to Chance to Suppress'))
    return {elementalAilmentAvoidance: (env.base.suppression || 0) * .5};
  if (def.id === 'stormshroud' && text.startsWith('Modifiers to Chance to Avoid being Shocked')) {
    const avoid = env.base.shockAvoidance || 0;
    return {igniteAvoidance: avoid, chillAvoidance: avoid, freezeAvoidance: avoid};
  }
  if (def.id === 'firesong' && text.startsWith('Modifiers to Ignite Duration on you'))
    return {elementalAilmentDurationTakenPct: env.base.igniteDurationTakenPct || 0};
  if (def.id === 'rational-doctrine') {
    const {strength = 0, dexterity = 0, intelligence = 0} = env.base;
    if (text.startsWith('You have Consecrated Ground'))
      return strength >= dexterity && strength >= intelligence
        ? {stationaryConsecrated: 1} : {};
    if (text.startsWith('25% chance to create Profane Ground'))
      // Ground permanent (2026-12-31): intelligence-highest profane
      // condition holds permanently, like the strength consecrated line.
      return intelligence >= strength && intelligence >= dexterity
        ? {profaneGroundPermanent: 1} : {};
    if (text.startsWith('Effects of Consecrated Ground'))
      return {consecratedLingerSeconds: 4};
    if (text.startsWith('Effects of Profane Ground'))
      return {profaneLingerSeconds: 4};
  }
  if ((m = text.match(/^Spells have ([\d.]+)% reduced Critical Strike Chance per Intensity$/)))
    return {spellCritChancePct: -pct(m[1]) * (env.s.intensityStacks || 0)};
  if ((m = text.match(/^Spells have ([\d.]+)% increased Critical Strike Chance per Intensity$/)))
    return {spellCritChancePct: pct(m[1]) * (env.s.intensityStacks || 0)};
  if ((m = text.match(/^([\d.]+)% increased Damage if you Summoned a Golem in the past 8 seconds$/)))
    return (env.s.elapsed || 0) - (env.s.recent?.golemSummoned ?? -Infinity) < 8
      ? {damagePct: pct(m[1])} : {};
  if ((m = text.match(/^Golems Summoned in the past 8 seconds deal ([\d.]+)% increased Damage$/)))
    return (env.s.elapsed || 0) - (env.s.recent?.golemSummoned ?? -Infinity) < 8
      ? {minionPct: pct(m[1])} : {};
  if ((m = text.match(/^([\d.]+)% increased Golem Damage for each Type of Golem you have Summoned$/))) {
    const types = new Set((env.s.allies?.units || [])
      .filter(unit => unit.kind === 'golem' && unit.hp > 0)
      .map(unit => unit.family || unit.kind));
    return {minionPct: pct(m[1]) * types.size};
  }
  if ((m = text.match(/^([+-]?[\d.]+)% increased Attack and Cast Speed while (Ignited|Chilled)$/))) {
    const active = m[2] === 'Ignited'
      ? env.s.playerAilments?.ignite > 0 : env.s.playerAilments?.chill > 0;
    return active ? {attackSpeed: pct(m[1]), castSpeed: pct(m[1])} : {};
  }
  if ((m = text.match(/^([+-]?[\d.]+)% increased Movement Speed while (Ignited|Chilled)$/))) {
    const active = m[2] === 'Ignited'
      ? env.s.playerAilments?.ignite > 0 : env.s.playerAilments?.chill > 0;
    return active ? {movementSpeed: pct(m[1])} : {};
  }
  if ((m = text.match(/^\+([\d.]+)% Chance to Block Attack and Spell Damage$/)))
    return {block: pct(m[1]), spellBlock: pct(m[1])};
  if ((m = text.match(/^\+([\d.]+)% to Critical Strike Chance$/)))
    return {critChance: pct(m[1])};
  if ((m = text.match(/^([\d.]+)% of Mana Regenerated per second$/)))
    return {manaRegenFraction: pct(m[1])};
  if ((m = text.match(/^([\d.]+)% of Life Regenerated per second$/)))
    return {lifeRegenPct: pct(m[1])};
  if ((m = text.match(/^Damage Penetrates ([\d.]+)% Elemental Resistances$/)))
    return {elementalPenetration: pct(m[1])};
  if ((m = text.match(/^Melee Skills have ([\d.]+)% increased Area of Effect$/)))
    return env.skill?.tags?.includes('近战') ? {areaOfEffectPct: pct(m[1])} : {};
  if ((m = text.match(/^([\d.]+)% of Attack Damage Leeched as Life$/)))
    return env.isAttack ? {lifeLeech: pct(m[1])} : {};
  if ((m = text.match(/^\+([\d.]+) to Melee Strike Range$/))) return null;
  if ((m = text.match(/^Flasks gain ([\d.]+) Charges every 3 seconds while they are inactive$/))) {
    const anyActive = (env.s.flasks || []).some(slot => slot?.activeUntil > (env.s.elapsed || 0));
    return anyActive ? {} : {flaskChargesPerSecond: Number(m[1]) / 3};
  }
  if ((m = text.match(/^([+-]?[\d.]+)% reduced Mana Cost of Raise Spectre$/)))
    return env.skill?.id === 'raise-spectre' ? {manaDiscount: pct(m[1])} : {};
  if ((m = text.match(/^([+-]?[\d.]+)% increased Vaal Skill Critical Strike Chance$/)))
    return env.skill?.id?.includes('vaal') ? {critChancePct: pct(m[1])} : {};
  if ((m = text.match(/^([+-]?[\d.]+)% chance to Impale Enemies on Hit with Attacks$/)))
    return {attackImpaleChance: pct(m[1])};
  if ((m = text.match(/^([\d.]+)% increased Impale Effect$/)))
    return {impaleEffect: pct(m[1])};
  if ((m = text.match(/^([+-]?[\d.]+)% increased Attack Damage while holding a Shield$/)))
    return condCtx(env).gear.shield ? {attackPct: pct(m[1])} : {};
  if ((m = text.match(/^\+([\d.]+)% to Off Hand Critical Strike Chance per 10 Maximum Energy Shield on Shield$/))) {
    const shieldEs = env.s.equipment?.offhand?.stats?.energyShield || 0;
    return null; // no off-hand crit channel
  }
  if ((m = text.match(/^\+([\d.]+)% to Off Hand Critical Strike Multiplier per 10 Maximum Energy Shield on Shield$/))) {
    const shieldEs = env.s.equipment?.offhand?.stats?.energyShield || 0;
    return null; // no off-hand crit channel
  }
  if (text === 'Elemental Resistances are capped by your highest Maximum Elemental Resistance instead')
    return {}; // applied post-aura in uniqueJewelPostAuraStats
  if (def.id === 'clear-mind' && text.includes('while no Mana is Reserved'))
    return {}; // applied post-aura
  if (def.id === 'mantra-of-flames') return {}; // applied post-aura
  if (def.id === 'the-adorned') return {}; // scales corrupted magic jewels in jewelStats
  return null;
}

// One substituted line -> stats object, or null when no channel exists.
export function lineStats(text, def, env) {
  const special = specialLineStats(text, def, env);
  if (special) return special;
  for (const [pattern, rule] of RULES) {
    const m = text.match(pattern);
    if (m) return typeof rule === 'function' ? rule(m, env) : rule;
  }
  const ranges = [];
  const parsed = parseLine(text, 'jewel', ranges);
  if (parsed.stats) {
    const numbers = [...text.matchAll(/-?[\d.]+/g)].map(x => Number(x[0]));
    const stats = {};
    parsed.stats.forEach((key, i) => {
      const value = parsed.constant ?? numbers[parsed.offset + (parsed.pair ? i : 0)] / parsed.scale;
      stats[key] = (stats[key] || 0) + value;
    });
    return stats;
  }
  const conditional = conditionalUniqueLineStats(text, condCtx(env));
  if (conditional && !conditional.deferred) return conditional;
  const unique = uniqueLineStats(text);
  if (unique && !unique.cut && !unique.flavour) return unique;
  return null;
}

const FLAG_KEY = /Immune$|phasing|stationaryConsecrated|profaneGroundPermanent|bleedReflect|poisonReflect|lifeLeechFromChaos|manaLeechDisabled/;
function addScaled(stats, extra, scale) {
  for (const [key, value] of Object.entries(extra || {})) {
    if (typeof value !== 'number') continue;
    mergeStatValue(stats, key, FLAG_KEY.test(key) ? Math.min(1, value) : value * scale);
  }
}

// Settle one socketed fixed unique jewel into `stats`.
// env.socketNodeId: tree socket node for Split Personality distance.
export function uniqueJewelStatsInto(stats, jewel, env, scale = 1) {
  const def = uniqueJewelDef(jewel.unique);
  if (!def) return;
  let jewelScale = scale;
  if (def.limitGroup === 'split-personality')
    jewelScale *= splitPersonalityScale(env.s, env.socketNodeId);
  // Radius effects only apply in an allocated top-level tree socket;
  // nested cluster sockets and gear abyssal sockets settle flat lines.
  const ctx = def.radius && env.socketBranch && !env.socketBranch.includes('/')
    ? radiusContext(env.s, env.socketBranch, def, jewel) : null;
  const cursor = {index: 0};
  for (const line of def.lines) {
    const text = substitute(line, jewel.values || [], cursor);
    const radiusStats = def.radius
      ? radiusLineStats(text, def, ctx,
        {s: env.s, skill: env.skill, base: env.base, jewel})
      : null;
    addScaled(stats, radiusStats ?? lineStats(text, def, env), jewelScale);
  }
  if (jewel.implicit) { /* handled by jewelStats implicitStats */ }
}

// The Adorned: total increased effect for corrupted magic jewels in tree
// sockets, from socketed Adorned jewels.
export function adornedEffectPct(treeJewels) {
  let total = 0;
  for (const {jewel} of treeJewels)
    if (jewel.unique === 'the-adorned') total += (jewel.values?.[0] || 0) / 100;
  return total;
}

// ---------------------------------------------------------------------------
// Post-aura settlement: Watcher's Eye (mods apply only while the matching
// aura is active and affecting the player, i.e. not Generosity), Clear
// Mind, Melding of the Flesh caps and Mantra of Flames buff counting.
// Called from getStats right after applyAuras; returns stats to merge.
// Melding adjusts result.max*Resistance directly (caps are applied later
// in getStats).
// ---------------------------------------------------------------------------
export function activeAuraGemIds(result) {
  const ids = new Set();
  for (const status of Object.values(result?.persistentSkillStatus || {}))
    if (status.active && !status.generosity) ids.add(status.id);
  return ids;
}
function socketedTreeUniques(s) {
  const bag = new Map((s.jewelBag || []).map(j => [j.id, j]));
  return Object.values(s.jewels || {}).map(id => bag.get(id))
    .filter(j => j?.rarity === 'unique' && j.unique);
}
export function uniqueJewelPostAuraStats(s, skill, result) {
  const stats = {};
  const jewels = socketedTreeUniques(s);
  if (!jewels.length) return stats;
  const env = createUniqueJewelEnv(s, skill, result, {
    treeJewels: jewels.map(jewel => ({jewel})),
  });
  const activeAuras = activeAuraGemIds(result);
  for (const jewel of jewels) {
    if (jewel.unique === 'watchers-eye') {
      const baseKey = {life: 'hpPct', mana: 'manaPct', es: 'energyShieldPct'}[jewel.watcher.base];
      stats[baseKey] = (stats[baseKey] || 0) + jewel.watcher.baseValue / 100;
      for (const mod of jewel.watcher.mods) {
        const def = watcherModById.get(mod.id);
        if (!def || !activeAuras.has(WATCHER_AURA_GEMS[def.aura])) continue;
        const text = substitute(def.lines[0], mod.values, {index: 0})
          .replace(` while affected by ${def.aura}`, '')
          .replace(/\s+/g, ' ').trim();
        addScaled(stats, lineStats(text, {id: 'watchers-eye'}, env), 1);
      }
    } else if (jewel.unique === 'clear-mind') {
      if ((result.manaCap ?? 0) >= (result.maxMana ?? 0)) {
        const value = jewel.values?.[1] || 0;
        stats.spellDamagePct = (stats.spellDamagePct || 0) + value / 100;
      }
    } else if (jewel.unique === 'melding-of-the-flesh') {
      const cap = Math.max(result.maxFireResistance || 0,
        result.maxColdResistance || 0, result.maxLightningResistance || 0);
      result.maxFireResistance = cap;
      result.maxColdResistance = cap;
      result.maxLightningResistance = cap;
    } else if (jewel.unique === 'mantra-of-flames') {
      const buffs = activeAuras.size
        + (result.heraldCount || 0)
        + ['power', 'frenzy', 'endurance']
          .filter(type => (s.charges?.stacks?.[type]?.length || 0) > 0).length
        + (s.flasks || []).filter(slot => slot?.activeUntil > (s.elapsed || 0)).length
        + (s.unholyMightUntil > s.elapsed ? 1 : 0)
        + (s.arcaneSurgeUntil > s.elapsed ? 1 : 0)
        + (result.onslaughtActive ? 1 : 0);
      const [aMin, aMax, sMin, sMax] = jewel.values || [];
      if (env.isAttack) {
        stats.fireMin = (stats.fireMin || 0) + (aMin || 0) * buffs;
        stats.fireMax = (stats.fireMax || 0) + (aMax || 0) * buffs;
      } else {
        stats.fireMin = (stats.fireMin || 0) + (sMin || 0) * buffs;
        stats.fireMax = (stats.fireMax || 0) + (sMax || 0) * buffs;
      }
    }
  }
  return stats;
}

// Jewels whose every line needs a system/channel the game does not have
// yet. They stay in the data (validate/display work) but never drop, so
// no fake legendary enters the pool. Reasons are the exact missing piece.
export const UNIQUE_JEWEL_POOL_EXCLUSIONS = {
  'dissolution-of-the-flesh': '生命保留承伤机制不存在',
  'ancient-waystones': '图腾光环保留费用通道不存在',
  'mutated-growth': '腐化宝石经验通道不存在',
  'corrupted-energy': '50% 混沌不绕盾/物理绕盾通道不存在（只有全有全无）',
  // B11 radius/threshold jewels whose core effect has no channel; flat
  // lines alone would be a fake legendary, so they stay out of the pool.
  'inspired-learning': '击杀稀有怪偷取词缀机制不存在',
  'warriors-tale': '纹身系统不存在',
  'divine-inferno': 'Infernal Cry 的 Combust/增幅点燃机制不存在',
  'combat-focus-crimson': '棱镜技能选元素机制不存在',
  'combat-focus-cobalt': '棱镜技能选元素机制不存在',
  'combat-focus-viridian': '棱镜技能选元素机制不存在',
  'dead-reckoning': '骷髅附加混沌伤害（按盾牌护盾）通道不存在',
  'hazardous-research': 'Spark 圆形发射在单目标模型无通道',
  'ring-of-blades': 'Ethereal Knives 圆形发射在单目标模型无通道',
  'overwhelming-odds': 'Cleave 命中护体/按附近敌人增半径无通道',
  'rapid-expansion': 'Ground Slam 眩晕得耐力球/角度增幅无通道',
  'shattered-chains': '击碎敌人掉落稀有度无追踪通道',
  'spirit-guards': '幻化武器远程武器上限无通道',
  'unending-hunger': '幽魂 Soul Eater/召唤物范围无通道',
  'winters-bounty': 'Cold Snap 球种替换无通道',
  'steel-spirit': 'Spectral Throw 每次命中增伤无通道',
  'violent-dead': '僵尸猛击冷却/伤害无通道',
  'volley-fire': 'Barrage 首尾攻击额外投射物无通道',
};
export function uniqueJewelInDropPool(def) {
  return !UNIQUE_JEWEL_POOL_EXCLUSIONS[def.id] &&
    !post319UniqueVersion(def.name);
}

// Coverage audit for tests/reporting: every def/watcher line that no rule
// settles, with a dummy environment. Lines settled conditionally return
// {} here when their condition is false, which counts as settled.
export function unresolvedUniqueJewelLines() {
  const s = {equipment: {}, inventory: [], stash: [], allocated: [], level: 90,
    elapsed: 0, playerHp: 1000, mana: 500, barrier: 0, jewelBag: [], jewels: {},
    charges: {enabled: true, stacks: {power: [], frenzy: [], endurance: []},
      cap: {power: 3, frenzy: 3, endurance: 3}},
    allies: {units: [], corpses: 0}, deployments: {instances: []}, flasks: [],
    enemy: null, skillId: null, recent: {}, playerAilments: {bleeds: []},
    classId: 'witch', intensityStacks: 0};
  const env = createUniqueJewelEnv(s, {tags: ['攻击', '近战', '图腾']},
    {suppression: .5, shockAvoidance: .3, igniteDurationTakenPct: -.2,
     strength: 100, dexterity: 50, intelligence: 80, maxMana: 1000,
     barrierMax: 100, physicalLifeLeech: .02},
    {treeJewels: [], affectingAbyss: []});
  const unresolved = [];
  const fakeCtx = {
    nodes: [], allocatedNodes: Array.from({length: 20}),
    unallocatedNodes: [], notablesAlloc: 3, devotion: 100,
    attrsAll: {strength: 100, dexterity: 100, intelligence: 100},
    attrsAlloc: {strength: 50, dexterity: 50, intelligence: 50},
    attrsUnalloc: {strength: 50, dexterity: 50, intelligence: 50},
    resistAlloc: {fire: .5, cold: .5, lightning: .5},
  };
  for (const def of UNIQUE_JEWEL_DEFS) {
    // 只统计池内件：整件排除与 3.20+ 新增（只到 3.19）不算未解决。
    if (!uniqueJewelInDropPool(def)) continue;
    for (const line of def.lines) {
      const text = line.replace(RANGE, (m, a, b) => String((Number(a) + Number(b)) / 2));
      const radiusStats = def.radius
        ? radiusLineStats(text, def, fakeCtx,
          {s, skill: env.skill, base: env.base, jewel: {devotion: [0, 1]}})
        : null;
      if (!(radiusStats ?? lineStats(text, def, env)))
        unresolved.push(`${def.id} :: ${text}`);
    }
  }
  for (const mod of WATCHER_EYE_MODS) {
    const text = mod.lines[0]
      .replace(RANGE, (m, a, b) => String((Number(a) + Number(b)) / 2))
      .replace(` while affected by ${mod.aura}`, '')
      .replace(/\s+/g, ' ').trim();
    if (!lineStats(text, {id: 'watchers-eye'}, env))
      unresolved.push(`watcher:${mod.id} :: ${text}`);
  }
  return unresolved;
}
