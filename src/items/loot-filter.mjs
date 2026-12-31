// PoE 掉落过滤器导入（plan 7.2）：Hide=拾取后自动卖，Show=保留（自动出售全走过滤器，见 autoSellDecision），
// Continue 继续匹配后续块（后续命中覆盖；无后续命中时 Continue 块的
// 决定生效，与 PoE 末命中语义一致）；展示动作忽略；不支持的条件逐条
// 报告且该块不命中，不静默误卖。只做条件子集，字段映射见 matchCondition。
// 语义要点（与 PoE 一致）：Class/BaseType 无运算符或单 = 为子串匹配，
// == 为全名精确匹配；! 与 != 为不等于（对全部条件取反：多值时表示
// 一个都不命中，写错的值不取反成命中）；SocketGroup 要求颜色在同一
// 连接组内凑齐，白孔只顶红/绿/蓝，不顶深渊孔 A 与矿坑孔 D；
// DropLevel 是基底掉落等级而非物等；Width/Height 是占格尺寸。
// 带不支持条件的 Show 块保守保留（支持部分命中即 keep，防落到后续
// Hide 误卖）；带不支持条件的 Hide 块不命中（不误卖）。
import {uniqueTier} from './unique-tiers.mjs';
import {pobUniqueDefinition} from './pob-uniques.mjs';
import {baseDefinition} from './item-bases.mjs';
import {itemSize} from './grid-layout.mjs';
import {eldritchRank} from './pob-eldritch.mjs';
import {sellBlockReason} from './sell-eligibility.mjs';

const SUPPORTED = new Set([
  'Class', 'BaseType', 'Rarity', 'ItemLevel', 'DropLevel', 'Quality',
  'Sockets', 'LinkedSockets', 'SocketGroup', 'Width', 'Height', 'Corrupted',
  'Identified', 'AreaLevel', 'MapTier', 'HasInfluence', 'StackSize',
  'GemLevel', 'AnyEnchantment',
  // NeverSink 8.8.3（3.19 内置预设）用到的条件：能按本作字段判定的都接，
  // 本作不存在的系统（合成/瘟疫图/灾变/星团附魔节点）恒为假，与原版
  // 「物品没有该属性」一致，不整块失效。
  'HasExplicitMod', 'HasSearingExarchImplicit', 'HasEaterOfWorldsImplicit',
  'Mirrored', 'FracturedItem', 'SynthesisedItem', 'Replica',
  'CorruptedMods', 'BaseDefencePercentile', 'GemQualityType',
  'AlternateQuality', 'BlightedMap', 'UberBlightedMap', 'Scourged',
  'EnchantmentPassiveNum', 'EnchantmentPassiveNode',
]);
const ACTIONS = new Set([
  'SetTextColor', 'SetBorderColor', 'SetBackgroundColor', 'SetFontSize',
  'PlayAlertSound', 'PlayAlertSoundPositional', 'DisableDropSound',
  'EnableDropSound', 'CustomAlertSound', 'CustomAlertSoundOptional',
  'MinimapIcon', 'PlayEffect', 'DisableDropSoundIfAlertSound',
  'EnableDropSoundIfAlertSound',
]);

function parseValues(rest) {
  const values = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(rest))) values.push(m[1] ?? m[2]);
  return values;
}

// 去掉行内注释，引号内的 # 不算注释。
function stripComment(raw) {
  let quoted = false;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '"') quoted = !quoted;
    else if (raw[i] === '#' && !quoted) return raw.slice(0, i);
  }
  return raw;
}

function parseLootFilterUncached(text) {
  const blocks = [];
  const unsupported = new Map(); // 条件名 -> 出现次数
  let current = null;
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const raw of lines) {
    const line = stripComment(raw).trim();
    if (!line) continue;
    // Show/Hide/Continue 不看缩进：PoE 里 Continue 本来就缩进写在块内，
    // 旧实现要求顶格，导致真实过滤器的 Continue 被当未知条件、整块失效。
    const head = line.match(/^(Show|Hide|Continue)\b\s*(.*)$/);
    if (head) {
      if (head[1] === 'Continue') {
        if (current) current.continue = true;
        continue;
      }
      current = {action: head[1].toLowerCase(), conditions: [], continue: false,
        label: head[2] || ''};
      blocks.push(current);
      continue;
    }
    if (!current) continue;
    const parts = line.match(/^([A-Za-z]+)\s*(.*)$/);
    if (!parts) continue;
    const [, name, rest] = parts;
    if (ACTIONS.has(name)) continue;
    if (!SUPPORTED.has(name)) {
      unsupported.set(name, (unsupported.get(name) || 0) + 1);
      current.unsupported = true; // 该块不命中，防误卖
      continue;
    }
    const op = rest.match(/^(==|!=|>=|<=|>|<|=|!)?\s*(.*)$/);
    current.conditions.push({name, op: op[1] || '=', values: parseValues(op[2])});
  }
  return {
    blocks,
    report: {
      blocks: blocks.length,
      show: blocks.filter(b => b.action === 'show').length,
      hide: blocks.filter(b => b.action === 'hide').length,
      unsupported: [...unsupported.entries()].map(([name, count]) => ({name, count})),
      unsupportedBlocks: blocks.filter(b => b.unsupported).length,
    },
  };
}

// Preset/custom texts are large (137-174 KB) and save validation parses
// the library plus the current filter on every save. Parsed filters are
// treated as immutable by every caller, so cache by exact text (bounded).
const parsedFilterCache = new Map();
export function parseLootFilter(text) {
  const key = String(text || '');
  const hit = parsedFilterCache.get(key);
  if (hit) {
    parsedFilterCache.delete(key);
    parsedFilterCache.set(key, hit);
    return hit;
  }
  const parsed = parseLootFilterUncached(key);
  parsedFilterCache.set(key, parsed);
  while (parsedFilterCache.size > 8)
    parsedFilterCache.delete(parsedFilterCache.keys().next().value);
  return parsed;
}

const RARITY_ORDER = {normal: 0, magic: 1, rare: 2, unique: 3};
const RARITY_NAMES = {normal: 'normal', magic: 'magic', rare: 'rare', unique: 'unique'};

function compare(actual, op, expected) {
  switch (op) {
    case '>': return actual > expected;
    case '<': return actual < expected;
    case '>=': return actual >= expected;
    case '<=': return actual <= expected;
    default: return actual === expected;
  }
}

// True/False 严格解析；写错的值不命中，避免当成 False 误判。
function boolValue(v) {
  const s = String(v).toLowerCase();
  return s === 'true' ? true : s === 'false' ? false : null;
}

// 本作孔色是中文（红/绿/蓝/白），过滤器里写 R/G/B/W/A。
const SOCKET_LETTER = {红: 'R', 绿: 'G', 蓝: 'B', 白: 'W',
  R: 'R', G: 'G', B: 'B', W: 'W', A: 'A'};

// 每个连接组的颜色字母数组；深渊孔各自独立成组。
function socketGroups(item) {
  const colors = (item.sockets?.colors || []).map(c => SOCKET_LETTER[c] || '?');
  const groups = (item.sockets?.linkGroups || [])
    .map(indexes => indexes.map(i => colors[i]).filter(Boolean));
  const result = groups.length ? groups : colors.map(c => [c]);
  for (let i = 0; i < (item.abyssJewels?.length || 0); i++) result.push(['A']);
  return result;
}

// 需求颜色能否从池里凑齐：先用同色，白孔最后当万能色补；白孔只顶
// 红/绿/蓝，W 本身只吃白孔，深渊孔 A 与矿坑孔 D 也只能吃同类孔。
function colorsFit(need, pool) {
  const rest = [...pool];
  for (const c of need) {
    let i = rest.indexOf(c);
    if (i < 0 && 'RGB'.includes(c)) i = rest.indexOf('W');
    if (i < 0) return false;
    rest.splice(i, 1);
  }
  return true;
}

// 解析 Sockets/SocketGroup 的值："6"、"RGB"、"5GGG"（连接数+颜色）。
function socketValue(v) {
  const m = String(v).toUpperCase().match(/^(\d*)([RGBWAD]*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  return {count: m[1] ? Number(m[1]) : null, colors: [...m[2]]};
}

// 基底 type -> PoE 类别名（过滤器 Class 写的是这些名字）。
const TYPE_CLASSES = {
  'One Handed Axe': 'one hand axes', 'Two Handed Axe': 'two hand axes',
  'One Handed Mace': 'one hand maces', 'Two Handed Mace': 'two hand maces',
  Sceptre: 'sceptres', 'One Handed Sword': 'one hand swords',
  'Two Handed Sword': 'two hand swords', Bow: 'bows', Wand: 'wands',
  Staff: 'staves', Dagger: 'daggers', Claw: 'claws', Shield: 'shields',
  Quiver: 'quivers', Helmet: 'helmets', 'Body Armour': 'body armours',
  Gloves: 'gloves', Boots: 'boots', Belt: 'belts', Amulet: 'amulets',
  Ring: 'rings',
};
const SLOT_CLASSES = {
  helmet: 'helmets', body: 'body armours', gloves: 'gloves', boots: 'boots',
  belt: 'belts', amulet: 'amulets', ring: 'rings', ring1: 'rings',
  ring2: 'rings', offhand: 'shields',
};
const WEAPON_CLASSES = {
  axe: ['one hand axes', 'two hand axes'],
  mace: ['one hand maces', 'two hand maces'],
  sword: ['one hand swords', 'two hand swords'],
  bow: ['bows', 'bows'], wand: ['wands', 'wands'],
  staff: ['staves', 'staves'], warstaff: ['warstaves', 'warstaves'],
  sceptre: ['sceptres', 'sceptres'],
  dagger: ['daggers', 'daggers'], rune_dagger: ['rune daggers', 'rune daggers'],
  claw: ['claws', 'claws'],
};

// 基底 type 把战杖并进 Staff、符文匕首并进 Dagger，PoE 类别却是独立的
// Warstaves / Rune Daggers，按基底特征分：战杖隐式是攻击格挡（法杖是
// 法术格挡/全域暴击）；符文匕首智力需求高于敏捷且隐式不是格挡（带
// 格挡隐式的 Prong/Trisula/Sai 是攻击匕首，智力需求虽也更高）。
function baseClass(base) {
  const implicits = base.implicits || [];
  if (base.type === 'Staff')
    return implicits.some(m => m.id?.startsWith('StaffBlockPercentImplicitStaff'))
      ? 'warstaves' : 'staves';
  if (base.type === 'Dagger')
    return (base.requirements?.int || 0) > (base.requirements?.dex || 0) &&
      !implicits.some(m => m.id?.startsWith('BlockPercentMarakethDagger'))
      ? 'rune daggers' : 'daggers';
  // 无力量需求的单手剑是细剑，PoE 里是独立类别 Thrusting One Hand Swords。
  if (base.type === 'One Handed Sword' && !base.requirements?.str)
    return 'thrusting one hand swords';
  return TYPE_CLASSES[base.type];
}

function itemClasses(item) {
  const base = baseDefinition(item);
  const classes = new Set();
  if (base?.type && TYPE_CLASSES[base.type]) {
    classes.add(baseClass(base));
  } else if (item.weaponType && WEAPON_CLASSES[item.weaponType]) {
    const twoHanded = base?.twoHanded ?? item.twoHanded;
    classes.add(WEAPON_CLASSES[item.weaponType][twoHanded ? 1 : 0]);
  } else if (SLOT_CLASSES[item.slot]) {
    classes.add(SLOT_CLASSES[item.slot]);
  }
  if (item.itemClass) classes.add(String(item.itemClass).toLowerCase());
  return classes;
}

// Per-item features are computed once per decision instead of once per
// block: a preset has 472-694 blocks, and Class/BaseType/socket groups
// used to be rebuilt for every one of them (offline batches decide
// 400 items against the whole preset).
function itemFeatures(item) {
  const features = {};
  const lazy = (key, make) => () => {
    if (!(key in features)) features[key] = make();
    return features[key];
  };
  features.classes = lazy('classesValue', () => itemClasses(item));
  features.names = lazy('namesValue', () => {
    const base = baseDefinition(item);
    const unique = item.rarity === 'unique' ? pobUniqueDefinition(item) : null;
    return [item.baseName, item.name, item.englishName,
      base?.english, base?.name, unique?.english, unique?.baseName, unique?.name]
      .filter(Boolean).map(n => String(n).toLowerCase());
  });
  features.groups = lazy('groupsValue', () => socketGroups(item));
  features.size = lazy('sizeValue', () => itemSize(item));
  features.dropLevel = lazy('dropLevelValue',
    () => baseDefinition(item)?.dropLevel ?? item.dropLevel ?? 0);
  // 每条显式词缀一组名字（计数按词缀去重）：真实名始终在内，未揭露
  // 隐匿再按前后缀加通用名 Veiled / of the Veil（不两边都加）。
  features.explicitNames = lazy('explicitNamesValue', () => [
    ...(item.prefixes || []).map(a => [a, 'veiled']),
    ...(item.suffixes || []).map(a => [a, 'of the veil']),
  ].map(([a, generic]) => [
    String(a.name || '').toLowerCase(),
    ...(a.artisan === 'veiled' && a.unveiled !== true ? [generic] : []),
  ].filter(Boolean)));
  // 势力全集：物品 influences + 传奇定义标记（Shaper/Elder Item、
  // 全势力行、双异界行）+ 古灵隐式（焚界/灭界）。键去空格小写，
  // "Searing Exarch" 与 SearingExarch 两种写法都认。
  features.influences = lazy('influencesValue', () => {
    const set = new Set((item.influences || [])
      .map(v => String(v).toLowerCase().replace(/\s+/g, '')));
    const def = pobUniqueDefinition(item);
    if (def?.flags?.includes('Shaper Item')) set.add('shaper');
    if (def?.flags?.includes('Elder Item')) set.add('elder');
    const lines = def?.lines?.map(l => l.text) || [];
    if (lines.includes('Has Elder, Shaper and all Conqueror Influences'))
      for (const v of ['shaper', 'elder', 'crusader', 'redeemer', 'hunter',
        'warlord']) set.add(v);
    if (item.eldritch?.ember || lines.includes('Searing Exarch Item'))
      set.add('searingexarch');
    if (item.eldritch?.ichor || lines.includes('Eater of Worlds Item'))
      set.add('eaterofworlds');
    return set;
  });
  // 基底防御百分比按真实掷值算：item.base 各防御值在基底范围内的
  // 位置（混合防御取平均），无防御基底为 0。defenseRoll 恒为 1 的
  // 旧字段只作有效值乘数，不再拿它冒充掷值（旧口径恒 50）。
  features.defencePercentile = lazy('defencePercentileValue', () => {
    const def = baseDefinition(item);
    if (!def?.properties || !item.base) return 0;
    const rolls = [];
    for (const [property, key] of [['armour', 'armor'],
      ['evasion', 'evasionRating'], ['energy_shield', 'energyShield'],
      ['ward', 'ward']]) {
      const range = def.properties[property];
      const value = item.base[key];
      if (!range || typeof range !== 'object' || !Number.isFinite(value))
        continue;
      if (range.max > range.min)
        rolls.push((value * (item.defenseRoll ?? 1) - range.min)
          / (range.max - range.min) * 100);
    }
    if (!rolls.length) return 0;
    const avg = rolls.reduce((sum, v) => sum + v, 0) / rolls.length;
    return Math.min(100, Math.max(0, Math.round(avg)));
  });
  features.fractured = lazy('fracturedValue', () =>
    [...(item.prefixes || []), ...(item.suffixes || [])].some(a => a.fractured));
  features.replica = lazy('replicaValue', () =>
    String(pobUniqueDefinition(item)?.english || '').startsWith('Replica '));
  features.eldritch = side => {
    const key = 'eldritch-' + side;
    if (!(key in features)) features[key] = eldritchRank(item, side);
    return features[key];
  };
  return features;
}

// Condition values are pre-lowered/pre-parsed once per parsed filter.
// Blocks keep their original order (Continue semantics); conditions
// inside a block are pure ANDs, so cheap checks run first and the
// expensive Class/BaseType/socket checks only run when they can matter.
const CONDITION_COST = {Rarity:0, ItemLevel:0, AreaLevel:0, MapTier:0,
  Quality:0, Corrupted:0, Identified:0, Mirrored:0, StackSize:0,
  GemLevel:0, AnyEnchantment:0, HasInfluence:1, DropLevel:1, Width:1,
  Height:1, CorruptedMods:1, BaseDefencePercentile:1, FracturedItem:1,
  Replica:1, GemQualityType:0, SynthesisedItem:0, BlightedMap:0,
  UberBlightedMap:0, Scourged:0, AlternateQuality:0,
  EnchantmentPassiveNum:0, EnchantmentPassiveNode:0,
  HasSearingExarchImplicit:2, HasEaterOfWorldsImplicit:2,
  Sockets:3, LinkedSockets:3, SocketGroup:3, Class:4, BaseType:4,
  HasExplicitMod:4};
const compiledFilters = new WeakMap();
function compiledBlocks(parsed) {
  let blocks = compiledFilters.get(parsed);
  if (blocks) return blocks;
  blocks = parsed.blocks.map(block => ({
    action: block.action, continue: block.continue,
    unsupported: block.unsupported,
    conditions: block.conditions.map(cond => {
      // HasExplicitMod 的计数是第一个纯数字值，其余才是词缀名；
      // 无计数与计数 0 必须分开（<=0 / =0 要能命中零命中）。
      const countAt = cond.name === 'HasExplicitMod'
        ? cond.values.findIndex(v => /^-?\d+$/.test(v)) : -1;
      return {
        name: cond.name, op: cond.op === '!=' ? '!' : cond.op,
        values: cond.values,
        lower: cond.values.map(v => String(v).toLowerCase()),
        nums: cond.values.map(v => Number(v)),
        sockets: cond.values.map(v => socketValue(v)),
        rarities: cond.values.map(v => RARITY_NAMES[String(v).toLowerCase()]),
        need: countAt >= 0 ? Number(cond.values[countAt]) : null,
        modNames: cond.values
          .filter((_, i) => i !== countAt)
          .map(v => String(v).toLowerCase()),
      };
    }).sort((a, b) => (CONDITION_COST[a.name] ?? 2)
      - (CONDITION_COST[b.name] ?? 2)),
  }));
  compiledFilters.set(parsed, blocks);
  return blocks;
}

const BOOL_CONDITIONS = new Set(['Corrupted', 'Identified', 'AnyEnchantment',
  'Mirrored', 'FracturedItem', 'Replica', 'SynthesisedItem', 'BlightedMap',
  'UberBlightedMap', 'Scourged', 'AlternateQuality']);
const NUMERIC_CONDITIONS = new Set(['ItemLevel', 'DropLevel', 'Quality',
  'LinkedSockets', 'Width', 'Height', 'AreaLevel', 'MapTier', 'StackSize',
  'GemLevel', 'CorruptedMods', 'BaseDefencePercentile',
  'HasSearingExarchImplicit', 'HasEaterOfWorldsImplicit',
  'EnchantmentPassiveNum']);
const INFLUENCE_VALUES = new Set(['shaper', 'elder', 'crusader', 'redeemer',
  'hunter', 'warlord', 'searingexarch', 'eaterofworlds', 'none']);
const GEM_QUALITY_VALUES = new Set(['normal', 'superior', 'divergent',
  'anomalous', 'phantasmal']);

// 值写错（未知稀有度/势力、非数字、空字符串等）整条不命中，
// 尤其不能被 ! 取反成命中而误卖。
function validConditionValues(cond) {
  if (!cond.values.length) return false;
  if (BOOL_CONDITIONS.has(cond.name))
    return cond.values.every(v => boolValue(v) !== null);
  if (NUMERIC_CONDITIONS.has(cond.name))
    return cond.nums.every(n => Number.isFinite(n));
  switch (cond.name) {
    case 'Rarity': return cond.rarities.every(r => r !== undefined);
    case 'Sockets': case 'SocketGroup':
      return cond.sockets.every(s => s !== null);
    case 'Class': case 'BaseType': case 'EnchantmentPassiveNode':
      return cond.lower.every(v => v.trim());
    case 'HasInfluence':
      return cond.lower.every(v =>
        INFLUENCE_VALUES.has(v.replace(/\s+/g, '')));
    case 'GemQualityType':
      return cond.lower.every(v => GEM_QUALITY_VALUES.has(v));
    case 'HasExplicitMod':
      return cond.modNames.length > 0 && cond.modNames.every(v => v.trim());
    default: return true;
  }
}

// ! / != 对全部条件取反：按 = 的正向语义算完再取反，多值即
// 「一个都不命中」（Rarity ! Rare Unique = 既非金也非传奇）。
function matchCondition(cond, item, ctx, features) {
  if (!validConditionValues(cond)) return false;
  if (cond.op === '!')
    return !matchPositive({...cond, op: '='}, item, ctx, features);
  return matchPositive(cond, item, ctx, features);
}

// item: 本作装备/通货伪物品；ctx: {areaLevel, mapTier}
function matchPositive(cond, item, ctx, features) {
  const {name, op, values} = cond;
  const num = v => Number(v);
  switch (name) {
    case 'Rarity': {
      const actual = RARITY_ORDER[item.rarity] ?? 0;
      return cond.rarities.some(rarity =>
        rarity !== undefined && compare(actual, op, RARITY_ORDER[rarity]));
    }
    case 'ItemLevel': return cond.nums.some(n => compare(item.level || 0, op, n));
case 'DropLevel': return cond.nums.some(n => compare(features.dropLevel(), op, n));
    case 'Quality': return cond.nums.some(n => compare(item.quality || 0, op, n));
    case 'Sockets': {
      const pool = features.groups().flat();
      return cond.sockets.some(parsed => {
        if (!parsed) return false;
        if (parsed.count !== null && !compare(pool.length, op, parsed.count)) {
          return false;
        }
        return colorsFit(parsed.colors, pool);
      });
    }
    case 'LinkedSockets': {
      const linked = Math.max(0, ...features.groups().map(g => g.length));
      return cond.nums.some(n => compare(linked, op, n));
    }
    case 'SocketGroup': {
      const groups = features.groups();
      return cond.sockets.some(parsed => {
        if (!parsed) return false;
        return groups.some(group =>
          (parsed.count === null || compare(group.length, op, parsed.count)) &&
          colorsFit(parsed.colors, group));
      });
    }
    case 'Width': return cond.nums.some(n =>
      compare(item.width ?? features.size().w, op, n));
    case 'Height': return cond.nums.some(n =>
      compare(item.height ?? features.size().h, op, n));
    case 'Corrupted': return values.some(v => boolValue(v) === !!item.corrupted);
    case 'Identified': return values.some(v => boolValue(v) === true); // 本作掉落默认已鉴定
    case 'AreaLevel': return cond.nums.some(n => compare(ctx.areaLevel || 0, op, n));
    case 'MapTier': return cond.nums.some(n => compare(ctx.mapTier || 0, op, n));
    case 'StackSize': return cond.nums.some(n => compare(item.stackSize || 1, op, n));
    case 'GemLevel': return cond.nums.some(n => compare(item.gemLevel || 0, op, n));
    // 附魔含涂油（anointment）与品质附魔，不只旧 enchant 字段。
    case 'AnyEnchantment': return values.some(v => boolValue(v) ===
      !!(item.enchant > 0 || item.anointment || item.qualityEnchant));
    case 'HasInfluence': {
      const influences = features.influences();
      return cond.lower.some(value => {
        const key = value.replace(/\s+/g, '');
        return key === 'none' ? influences.size === 0 : influences.has(key);
      });
    }
    case 'Class': {
      const classes = features.classes();
      return cond.lower.some(value => {
        if (!value) return false;
        return op === '=='
          ? classes.has(value)
          : [...classes].some(c => c.includes(value));
      });
    }
    case 'BaseType': {
      const names = features.names();
      return cond.lower.some(value => {
        if (!value) return false;
        return names.some(n => op === '==' ? n === value : n.includes(value));
      });
    }
    case 'HasExplicitMod': {
      // 值是词缀英文名（Merciless / of the Underground / Catarina's
      // Veiled…），子串匹配；可带计数：HasExplicitMod >=3 "A" "B"
      // 表示命中的词缀条数 >=3。计数按词缀去重：一条词缀被多个值
      // 子串命中只算一次。带计数时直接比较（含 <=0 / =0 命中零
      // 命中），无计数时 = 表示至少一条。
      const hits = features.explicitNames().filter(names =>
        names.some(n => cond.modNames.some(v => v && n.includes(v)))).length;
      if (cond.need === null) return op === '=' && hits > 0;
      return compare(hits, op, cond.need);
    }
    case 'HasSearingExarchImplicit':
    case 'HasEaterOfWorldsImplicit': {
      const side = name === 'HasSearingExarchImplicit' ? 'ember' : 'ichor';
      return cond.nums.some(n => compare(features.eldritch(side), op, n));
    }
    case 'Mirrored': return values.some(v => boolValue(v) === !!item.mirrored);
    case 'FracturedItem': return values.some(v => boolValue(v) ===
      features.fractured());
    case 'CorruptedMods': return cond.nums.some(n =>
      compare(item.corruptionMods?.length || 0, op, n));
    case 'BaseDefencePercentile': return cond.nums.some(n =>
      compare(features.defencePercentile(), op, n));
    case 'Replica': return values.some(v => boolValue(v) ===
      features.replica());
    // 宝石品质类型只对宝石成立：装备恒假（含 Normal，不冒充普通品质
    // 宝石）；伪宝石物品带 gemQualityType 时按其值判，缺省 Normal。
    case 'GemQualityType': {
      const isGem = /gem/.test(String(item.itemClass || '').toLowerCase())
        || item.gemQualityType !== undefined;
      if (!isGem) return false;
      const actual = String(item.gemQualityType || 'normal').toLowerCase();
      return cond.lower.some(v => v === actual);
    }
    // 本作没有的系统：合成装备、瘟疫/超级瘟疫地图、灾变、异形品质、
    // 星团附魔节点——恒为无该属性。
    case 'SynthesisedItem': case 'BlightedMap': case 'UberBlightedMap':
    case 'Scourged': case 'AlternateQuality':
      return values.some(v => boolValue(v) === false);
    case 'EnchantmentPassiveNum': return cond.nums.some(n => compare(0, op, n));
    case 'EnchantmentPassiveNode': return false;
    default: return false;
  }
}

// 返回 'sell' | 'keep' | null（无规则命中）
export function filterDecision(parsed, item, ctx = {}) {
  if (!parsed?.blocks?.length) return null;
  const features = itemFeatures(item);
  let continued = null; // 最近命中的 Continue 块决定，后续命中覆盖它
  for (const block of compiledBlocks(parsed)) {
    if (!block.conditions.every(c => matchCondition(c, item, ctx, features))) continue;
    if (block.unsupported) {
      // 不支持条件无法判定：Hide 块不命中（不误卖）；Show 块保守
      // 保留——支持部分已命中，未知条件可能正是保留理由，不能落到
      // 后续 Hide 卖掉。Continue 的 Show 同样立即保留，不被后续覆盖。
      if (block.action === 'show') return 'keep';
      continue;
    }
    const decision = block.action === 'hide' ? 'sell' : 'keep';
    if (!block.continue) return decision;
    continued = decision;
  }
  return continued;
}

// T2 保护唯一判定（自动出售拦截与满包溢出保护共用，不复制档位逻辑）：
// filterProtect 开且传奇档位在保护线内（默认 T2，filterProtectTier）。
function uniqueTierProtected(s, item) {
  if (item.rarity !== 'unique' || s.filterProtect === false) return false;
  const tier = uniqueTier(pobUniqueDefinition(item));
  return tier !== null && tier <= (s.filterProtectTier ?? 2);
}

// 启用过滤器的判定（自动出售与满包溢出保护共用）：未启用/未解析
// 返回 null（不是 Show 也不是 Hide），启用时返回 filterDecision 结果。
function enabledFilterDecision(s, item, ctx) {
  if (!s.lootFilter?.enabled || !s.lootFilter.parsed) return null;
  return filterDecision(s.lootFilter.parsed, item, ctx);
}

// 装备是否应自动出售（唯一判定入口，storeDrop 与补卖只走这里）：
// 自动出售全走过滤器（2026-12-30 用户拍板，去掉行囊出售设置）：
// 启用过滤器 Hide 才卖，未启用/Show/未命中全保留；无稀有度、
// 传奇档位出售。锁定、镶宝石永远不卖；T2 保护按过滤器设置拦截。
export function autoSellDecision(s, item, ctx = {}) {
  if (!item || sellBlockReason(item)) return false;
  if (enabledFilterDecision(s, item, ctx) !== 'sell') return false;
  return !uniqueTierProtected(s, item);
}

// 满包溢出保护（2026-12-31 用户拍板）：过滤器明确 Show 的装备，
// 以及开启 T2 保护时档位在保护线内的传奇，溢出时也不能卖。
// Show 只认启用过滤器的明确 keep 判定（未命中/未启用不是 Show）；
// T2 保护是独立开关，过滤器未启用时同样拦溢出出售。锁定/镶宝石
// 已由溢出资格本身排除，这里不重复判定。
export function overflowProtectedDecision(s, item, ctx = {}) {
  if (!item) return false;
  if (enabledFilterDecision(s, item, ctx) === 'keep') return true;
  return uniqueTierProtected(s, item);
}
