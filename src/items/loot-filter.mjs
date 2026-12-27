// PoE 掉落过滤器导入（plan 7.2）：Hide=拾取后自动卖，Show=保留，
// Continue 继续匹配后续块；展示动作忽略；不支持的条件逐条报告且该块不命中，
// 不静默误卖。只做条件子集，字段映射见 matchCondition。
import {uniqueTier} from './unique-tiers.mjs';
import {pobUniqueDefinition} from './pob-uniques.mjs';

const SUPPORTED = new Set([
  'Class', 'BaseType', 'Rarity', 'ItemLevel', 'DropLevel', 'Quality',
  'Sockets', 'LinkedSockets', 'SocketGroup', 'Width', 'Height', 'Corrupted',
  'Identified', 'AreaLevel', 'MapTier', 'HasInfluence', 'StackSize',
  'GemLevel', 'AnyEnchantment',
]);
const ACTIONS = new Set([
  'SetTextColor', 'SetBorderColor', 'SetBackgroundColor', 'SetFontSize',
  'PlayAlertSound', 'PlayAlertSoundPositional', 'DisableDropSound',
  'EnableDropSound', 'CustomAlertSound', 'MinimapIcon', 'PlayEffect',
  'SetBorderColor', 'DisableDropSoundIfAlertSound',
]);

function parseValues(rest) {
  const values = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(rest))) values.push(m[1] ?? m[2]);
  return values;
}

export function parseLootFilter(text) {
  const blocks = [];
  const unsupported = new Map(); // 条件名 -> 出现次数
  let current = null;
  const lines = String(text || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const head = line.match(/^(Show|Hide|Continue)\b\s*(.*)$/);
    if (head && !/^\s/.test(raw)) {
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
    const parts = line.match(/^(\S+)\s*(.*)$/);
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
const RARITY_NAMES = {Normal: 'normal', Magic: 'magic', Rare: 'rare', Unique: 'unique'};

function compare(actual, op, expected) {
  switch (op) {
    case '>': return actual > expected;
    case '<': return actual < expected;
    case '>=': return actual >= expected;
    case '<=': return actual <= expected;
    default: return actual === expected;
  }
}

// item: 本作装备/通货伪物品；ctx: {areaLevel, mapTier}
function matchCondition(cond, item, ctx) {
  const {name, op, values} = cond;
  const num = v => Number(v);
  switch (name) {
    case 'Rarity': {
      const actual = RARITY_ORDER[item.rarity] ?? 0;
      return values.some(v => compare(actual, op, RARITY_ORDER[RARITY_NAMES[v] ?? 'normal']));
    }
    case 'ItemLevel': return values.some(v => compare(item.level || 0, op, num(v)));
    case 'DropLevel': return values.some(v => compare(item.dropLevel ?? item.level ?? 0, op, num(v)));
    case 'Quality': return values.some(v => compare(item.quality || 0, op, num(v)));
    case 'Sockets': return values.some(v => compare(item.sockets?.colors?.length || 0, op, num(v)));
    case 'LinkedSockets': {
      const linked = Math.max(0, ...(item.sockets?.linkGroups || []).map(g => g.length));
      return values.some(v => compare(linked, op, num(v)));
    }
    case 'SocketGroup': {
      const colors = (item.sockets?.colors || []).join('');
      return values.some(v => {
        const need = [...v.toUpperCase()];
        const pool = [...colors.toUpperCase()];
        return need.every(c => {
          const i = pool.indexOf(c);
          if (i < 0) return false;
          pool.splice(i, 1);
          return true;
        });
      });
    }
    case 'Width': return values.some(v => compare(item.width || 1, op, num(v)));
    case 'Height': return values.some(v => compare(item.height || 1, op, num(v)));
    case 'Corrupted': return values.some(v => (v === 'True') === !!item.corrupted);
    case 'Identified': return true; // 本作掉落默认已鉴定
    case 'AreaLevel': return values.some(v => compare(ctx.areaLevel || 0, op, num(v)));
    case 'MapTier': return values.some(v => compare(ctx.mapTier || 0, op, num(v)));
    case 'StackSize': return values.some(v => compare(item.stackSize || 1, op, num(v)));
    case 'GemLevel': return values.some(v => compare(item.gemLevel || 0, op, num(v)));
    case 'AnyEnchantment': return values.some(v => (v === 'True') === !!(item.enchant > 0));
    case 'HasInfluence': {
      const influences = item.influences || [];
      return values.some(v => influences.includes(v.toLowerCase()));
    }
    case 'Class': {
      const cls = String(item.itemClass || item.slot || '').toLowerCase();
      return values.some(v => cls.includes(v.toLowerCase()) || v.toLowerCase().includes(cls));
    }
    case 'BaseType': {
      const names = [item.baseName, item.name, item.englishName].filter(Boolean)
        .map(n => String(n).toLowerCase());
      return values.some(v => names.some(n => n.includes(v.toLowerCase())));
    }
    default: return false;
  }
}

// 返回 'sell' | 'keep' | null（无规则命中）
export function filterDecision(parsed, item, ctx = {}) {
  if (!parsed?.blocks?.length) return null;
  for (const block of parsed.blocks) {
    if (block.unsupported) continue;
    if (!block.conditions.every(c => matchCondition(c, item, ctx))) continue;
    if (block.continue) continue;
    return block.action === 'hide' ? 'sell' : 'keep';
  }
  return null;
}

// 装备是否应自动出售：过滤器优先，其次档位出售；保护规则最后兜底。
export function autoSellDecision(s, item, ctx = {}) {
  if (!item || item.protected === true) return false;
  const tier = item.rarity === 'unique' ? uniqueTier(pobUniqueDefinition(item)) : null;
  const protectTier = s.filterProtectTier ?? 2;
  const protectOn = s.filterProtect !== false;
  if (s.lootFilter?.enabled && s.lootFilter.parsed) {
    const decision = filterDecision(s.lootFilter.parsed, item, ctx);
    if (decision === 'keep') return false;
    if (decision === 'sell') {
      if (protectOn && tier !== null && tier <= protectTier) return false;
      return true;
    }
  }
  if (tier !== null) {
    const threshold = s.autoSellTier ?? 4;
    return threshold >= 0 && tier >= threshold; // threshold=4 卖 T4/T5，=5 只卖 T5，-1 关闭
  }
  return false;
}
