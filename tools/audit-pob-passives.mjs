// Run with --unsupported to list outstanding source modifiers and their node IDs.
import assert from 'node:assert/strict';
import {STAT_NAMES, TREE_NODES} from '../src/core/data.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {mainPassives, readTree} from './import-pob-tree.mjs';
import {translatePassive} from './pob-passives.mjs';

const source = mainPassives(readTree());
const snapshot = new Map(POB_NODES.map(node => [node.pobId, node]));
const runtime = new Map(TREE_NODES.map(node => [node.pobId, node]));
assert.equal(snapshot.size, source.length);
assert.equal(runtime.size, source.length);

const counts = {
  nodes:source.length, starts:0, sockets:0, directCores:0, adaptedCores:0, unmappedCores:0,
  full:0, partial:0, pathOnly:0, conditionalNodes:0, mappedLines:0, unsupportedLines:0,
};
const fields = new Set();
const unsupported = new Map();
const hasStats = node => Object.keys(node.stats).length > 0 || !!node.conditions?.length;
const chinese = /\p{Script=Han}/u;
const unsupportedReason = line => {
  const text = line.toLowerCase();
  if (/(projectile|melee strike range|chain(?:ing)? range|fork|pierce|close range|near (?:it|enemies)|travel farther|start of their movement)/.test(text)) {
    return {category:'空间与覆盖',reason:'目标距离、范围或弹道路径没有对应的单目标挂机结算。'};
  }
  if (/(banner|valour|brand|link skill|stance|herald|mine|trap|warcry|curse|hex|mark|retaliation)/.test(text)) {
    return {category:'技能族专属效果',reason:'该技能族的专属资源、属性或行为没有等价的战斗结算字段。'};
  }
  if (/(corpse|fortification|phasing|wither|onslaught|blind|chilled|stunned|cursed|recently|on kill|on hit|on block|when you|if you|per second|every \d)/.test(text)) {
    return {category:'状态或事件钩子',reason:'运行时没有记录该效果需要的状态或事件，不能安全地改成常驻加成。'};
  }
  if (/(armour|armor|evasion|movement speed|resistance|life|energy shield|mana|damage|critical strike|chance|charges|charge|attack speed|cast speed|duration|cooldown|buff effect|area of effect|block|regenerate|regeneration|recovery|to level|to maximum)/.test(text)) {
    return {category:'缺少等价属性字段',reason:'当前没有语义等价且被战斗运行时消费的属性字段。'};
  }
  return {category:'缺少等价属性字段',reason:'当前没有语义等价且被战斗运行时消费的属性字段。'};
};

for (const original of source) {
  const id = original.skill;
  const node = runtime.get(id);
  assert.match(node.name, chinese, `#${id} 缺少中文名称`);
  assert.match(node.description, chinese, `#${id} 缺少中文描述`);
  if (original.classStartIndex != null) { counts.starts++; continue; }
  if (original.isJewelSocket) { counts.sockets++; continue; }

  const imported = snapshot.get(id);
  const translated = translatePassive(original);
  for (const key of ['name','description','stats','conditions','effect','unsupported']) {
    assert.deepEqual(imported[key], translated[key], `#${id} ${key} 快照需要重新生成`);
    if (!node.adapted) assert.deepEqual(node[key], imported[key], `#${id} ${key} 运行时与快照不符`);
  }
  if (original.isKeystone) {
    if (!node.effect) counts.unmappedCores++;
    else if (node.adapted) counts.adaptedCores++;
    else counts.directCores++;
    continue;
  }

  const missing = [];
  for (const line of original.stats) {
    const single = translatePassive({name:original.name, stats:[line]});
    if (hasStats(single)) {
      counts.mappedLines++;
    } else {
      missing.push(line);
      if (!unsupported.has(line)) unsupported.set(line, []);
      unsupported.get(line).push(id);
    }
  }
  assert.deepEqual(node.unsupported ?? [], missing, `#${id} 未接入词条原文有误`);
  counts.unsupportedLines += missing.length;
  if (!hasStats(node)) counts.pathOnly++;
  else if (missing.length) counts.partial++;
  else counts.full++;
  if (node.conditions?.length) counts.conditionalNodes++;
  for (const {stats} of [node, ...node.conditions ?? []]) {
    for (const [key,value] of Object.entries(stats)) {
      assert.match(STAT_NAMES[key] ?? '', chinese, `#${id} ${key} 缺少中文标签`);
      assert.ok(Number.isFinite(value), `#${id} ${key} 数值无效`);
      fields.add(key);
    }
  }
}

const ordinary = counts.full + counts.partial + counts.pathOnly;
const lines = counts.mappedLines + counts.unsupportedLines;
console.log(`主树 ${counts.nodes} 个节点，职业起点 ${counts.starts}，珠宝孔 ${counts.sockets}`);
console.log(`机制核心按原文映射 ${counts.directCores}，游戏改编 ${counts.adaptedCores}，未映射 ${counts.unmappedCores}`);
console.log(`普通天赋 ${ordinary}，全部映射 ${counts.full}，部分映射 ${counts.partial}，仅供连接 ${counts.pathOnly}`);
console.log(`普通天赋原文映射 ${counts.mappedLines}/${lines}，未映射 ${counts.unsupportedLines}，条件节点 ${counts.conditionalNodes}，属性 ${fields.size} 种`);
if (process.argv.includes('--unsupported')) {
  const reasons = new Map();
  for (const [line, ids] of unsupported) {
    const {category,reason} = unsupportedReason(line);
    const summary = reasons.get(category) ?? {reason,rows:0,lines:0};
    summary.rows += ids.length;
    summary.lines++;
    reasons.set(category,summary);
  }
  console.log('未映射原因分类（词条行数 / 不重复原文数）');
  for (const [category,summary] of reasons) {
    console.log(`${category}\t${summary.rows} / ${summary.lines}\t${summary.reason}`);
  }
  for (const [line, ids] of [...unsupported].sort((a,b) => b[1].length - a[1].length)) {
    const {category,reason} = unsupportedReason(line);
    console.log(`${ids.length}\t${ids.join(',')}\t${category}：${reason} ${JSON.stringify(line)}`);
  }
}
