// PoE 掉落过滤器导入（plan 7.2）：Hide=拾取后自动卖，Show=保留（传奇档位出售除外，见 autoSellDecision），
// Continue 继续匹配后续块（后续命中覆盖；无后续命中时 Continue 块的
// 决定生效，与 PoE 末命中语义一致）；展示动作忽略；不支持的条件逐条
// 报告且该块不命中，不静默误卖。只做条件子集，字段映射见 matchCondition。
// 语义要点（与 PoE 一致）：Class/BaseType 无运算符或单 = 为子串匹配，
// == 为全名精确匹配；SocketGroup 要求颜色在同一连接组内凑齐，白孔
// 当万能色；DropLevel 是基底掉落等级而非物等；Width/Height 是占格尺寸。
import {uniqueTier} from './unique-tiers.mjs';
import {pobUniqueDefinition} from './pob-uniques.mjs';
import {baseDefinition} from './item-bases.mjs';
import {itemSize} from './grid-layout.mjs';
import {eldritchRank} from './pob-eldritch.mjs';
import {hasSocketedGems} from './socket-layout.mjs';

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

export function parseLootFilter(text) {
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
    const op = rest.match(/^(==|>=|<=|>|<|=)?\s*(.*)$/);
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

// 需求颜色能否从池里凑齐：先用同色，白孔最后当万能色补（W 本身只吃白孔）。
function colorsFit(need, pool) {
  const rest = [...pool];
  for (const c of need) {
    let i = rest.indexOf(c);
    if (i < 0 && c !== 'W') i = rest.indexOf('W');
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
  staff: ['staves', 'staves'], sceptre: ['sceptres', 'sceptres'],
  dagger: ['daggers', 'daggers'], claw: ['claws', 'claws'],
};

function itemClasses(item) {
  const base = baseDefinition(item);
  const classes = new Set();
  if (base?.type && TYPE_CLASSES[base.type]) {
    // 无力量需求的单手剑是细剑，PoE 里是独立类别 Thrusting One Hand Swords。
    classes.add(base.type === 'One Handed Sword' && !base.requirements?.str
      ? 'thrusting one hand swords' : TYPE_CLASSES[base.type]);
  } else if (item.weaponType && WEAPON_CLASSES[item.weaponType]) {
    const twoHanded = base?.twoHanded ?? item.twoHanded;
    classes.add(WEAPON_CLASSES[item.weaponType][twoHanded ? 1 : 0]);
  } else if (SLOT_CLASSES[item.slot]) {
    classes.add(SLOT_CLASSES[item.slot]);
  }
  if (item.itemClass) classes.add(String(item.itemClass).toLowerCase());
  return classes;
}

// item: 本作装备/通货伪物品；ctx: {areaLevel, mapTier}
function matchCondition(cond, item, ctx) {
  const {name, op, values} = cond;
  const num = v => Number(v);
  switch (name) {
    case 'Rarity': {
      const actual = RARITY_ORDER[item.rarity] ?? 0;
      return values.some(v => {
        const rarity = RARITY_NAMES[String(v).toLowerCase()];
        return rarity !== undefined && compare(actual, op, RARITY_ORDER[rarity]);
      });
    }
    case 'ItemLevel': return values.some(v => compare(item.level || 0, op, num(v)));
    case 'DropLevel': {
      const dropLevel = baseDefinition(item)?.dropLevel ?? item.dropLevel ?? 0;
      return values.some(v => compare(dropLevel, op, num(v)));
    }
    case 'Quality': return values.some(v => compare(item.quality || 0, op, num(v)));
    case 'Sockets': {
      const pool = socketGroups(item).flat();
      return values.some(v => {
        const parsed = socketValue(v);
        if (!parsed) return false;
        if (parsed.count !== null && !compare(pool.length, op, parsed.count)) {
          return false;
        }
        return colorsFit(parsed.colors, pool);
      });
    }
    case 'LinkedSockets': {
      const linked = Math.max(0, ...socketGroups(item).map(g => g.length));
      return values.some(v => compare(linked, op, num(v)));
    }
    case 'SocketGroup': {
      const groups = socketGroups(item);
      return values.some(v => {
        const parsed = socketValue(v);
        if (!parsed) return false;
        return groups.some(group =>
          (parsed.count === null || compare(group.length, op, parsed.count)) &&
          colorsFit(parsed.colors, group));
      });
    }
    case 'Width': return values.some(v =>
      compare(item.width ?? itemSize(item).w, op, num(v)));
    case 'Height': return values.some(v =>
      compare(item.height ?? itemSize(item).h, op, num(v)));
    case 'Corrupted': return values.some(v => boolValue(v) === !!item.corrupted);
    case 'Identified': return values.some(v => boolValue(v) === true); // 本作掉落默认已鉴定
    case 'AreaLevel': return values.some(v => compare(ctx.areaLevel || 0, op, num(v)));
    case 'MapTier': return values.some(v => compare(ctx.mapTier || 0, op, num(v)));
    case 'StackSize': return values.some(v => compare(item.stackSize || 1, op, num(v)));
    case 'GemLevel': return values.some(v => compare(item.gemLevel || 0, op, num(v)));
    case 'AnyEnchantment': return values.some(v => boolValue(v) === !!(item.enchant > 0));
    case 'HasInfluence': {
      const influences = item.influences || [];
      return values.some(v => String(v).toLowerCase() === 'none'
        ? influences.length === 0
        : influences.includes(String(v).toLowerCase()));
    }
    case 'Class': {
      const classes = itemClasses(item);
      return values.some(v => {
        const value = String(v).toLowerCase();
        if (!value) return false;
        return op === '=='
          ? classes.has(value)
          : [...classes].some(c => c.includes(value));
      });
    }
    case 'BaseType': {
      const base = baseDefinition(item);
      const unique = item.rarity === 'unique' ? pobUniqueDefinition(item) : null;
      const names = [item.baseName, item.name, item.englishName,
        base?.english, base?.name, unique?.english, unique?.baseName, unique?.name]
        .filter(Boolean).map(n => String(n).toLowerCase());
      return values.some(v => {
        const value = String(v).toLowerCase();
        if (!value) return false;
        return names.some(n => op === '==' ? n === value : n.includes(value));
      });
    }
    case 'HasExplicitMod': {
      // 值是词缀英文名（Merciless / of the Underground / Catarina's Veiled…），
      // 可带计数运算符：HasExplicitMod >=3 "A" "B" 表示命中词缀数 >=3。
      // 本作词缀 name 即 PoB 英文名；未揭露隐匿按 Veiled / of the Veil 计。
      const names = [...(item.prefixes || []), ...(item.suffixes || [])]
        .flatMap(a => a.artisan === 'veiled' && a.unveiled !== true
          ? ['veiled', 'of the veil'] : [String(a.name || '').toLowerCase()]);
      const wanted = values.map(v => String(v).toLowerCase());
      const hits = names.filter(n => wanted.includes(n)).length;
      if (op === '=') return hits > 0;
      const need = Number(values.find(v => /^\d+$/.test(v))) || 0;
      return hits > 0 && compare(hits, op, need);
    }
    case 'HasSearingExarchImplicit':
    case 'HasEaterOfWorldsImplicit': {
      const side = name === 'HasSearingExarchImplicit' ? 'ember' : 'ichor';
      return values.some(v => compare(eldritchRank(item, side), op, num(v)));
    }
    case 'Mirrored': return values.some(v => boolValue(v) === !!item.mirrored);
    case 'FracturedItem': return values.some(v => boolValue(v) ===
      [...(item.prefixes || []), ...(item.suffixes || [])].some(a => a.fractured));
    case 'CorruptedMods': return values.some(v =>
      compare(item.corruptionMods?.length || 0, op, num(v)));
    case 'BaseDefencePercentile': return values.some(v =>
      compare(Math.round(((item.defenseRoll ?? 1) - 0.9) / 0.2 * 100), op, num(v)));
    case 'Replica': return values.some(v => boolValue(v) ===
      String(pobUniqueDefinition(item)?.english || '').startsWith('Replica '));
    case 'GemQualityType': return values.some(v =>
      String(v).toLowerCase() === 'normal');
    // 本作没有的系统：合成装备、瘟疫/超级瘟疫地图、灾变、异形品质、
    // 星团附魔节点——恒为无该属性。
    case 'SynthesisedItem': case 'BlightedMap': case 'UberBlightedMap':
    case 'Scourged': case 'AlternateQuality':
      return values.some(v => boolValue(v) === false);
    case 'EnchantmentPassiveNum': return values.some(v => compare(0, op, num(v)));
    case 'EnchantmentPassiveNode': return false;
    default: return false;
  }
}

// 返回 'sell' | 'keep' | null（无规则命中）
export function filterDecision(parsed, item, ctx = {}) {
  if (!parsed?.blocks?.length) return null;
  let continued = null; // 最近命中的 Continue 块决定，后续命中覆盖它
  for (const block of parsed.blocks) {
    if (block.unsupported) continue;
    if (!block.conditions.every(c => matchCondition(c, item, ctx))) continue;
    const decision = block.action === 'hide' ? 'sell' : 'keep';
    if (!block.continue) return decision;
    continued = decision;
  }
  return continued;
}

// 装备是否应自动出售（唯一判定入口，storeDrop 与补卖只走这里）：
// 锁定永远不卖。传奇档位出售不看过滤器：字面档位命中即卖，Show
// 不保留（想留就锁定）；T2 保护按设置拦截档位与 Hide 两条出售路。
// 档位未命中时过滤器 Hide 独立卖；非传奇仍 Show 保留、Hide 卖、
// 未命中走稀有度（白/蓝/金）出售。
export function autoSellDecision(s, item, ctx = {}) {
  if (!item || item.protected === true || hasSocketedGems(item)) return false;
  const tier = item.rarity === 'unique' ? uniqueTier(pobUniqueDefinition(item)) : null;
  const protectTier = s.filterProtectTier ?? 2;
  const protectOn = s.filterProtect !== false;
  const tierProtected = tier !== null && protectOn && tier <= protectTier;
  if (tier !== null) {
    const threshold = s.autoSellTier ?? -1; // 缺字段默认传奇全留
    // threshold=4 卖 T4/T5，=5 只卖 T5，-1 关闭；不看过滤器 Show。
    if (threshold >= 0 && tier >= threshold) return !tierProtected;
    // 档位未命中：过滤器 Hide 独立保留（T2 保护按设置）。
    if (s.lootFilter?.enabled && s.lootFilter.parsed &&
        filterDecision(s.lootFilter.parsed, item, ctx) === 'sell')
      return !tierProtected;
    return false;
  }
  if (s.lootFilter?.enabled && s.lootFilter.parsed) {
    const decision = filterDecision(s.lootFilter.parsed, item, ctx);
    if (decision === 'keep') return false;
    if (decision === 'sell') return true;
  }
  const order = ['normal', 'magic', 'rare'];
  return order.indexOf(item.rarity) >= 0 &&
    order.indexOf(item.rarity) <= order.indexOf(s.autoSalvage);
}
