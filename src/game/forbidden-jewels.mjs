// 禁忌之火 / 禁忌血肉（Forbidden Flame / Forbidden Flesh，3.17+ 古灵
// 首领掉落，3.19 在池）：每颗随机带一个升华大节点；两颗镶嵌且节点
// 相同、且该节点属于玩家职业的升华时，分配该节点（已分配则不重复
// 生效）。单颗不生效。限制每种最多镶嵌 1 颗（原版 Limited to: 1）。
import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {ASC_POB_NAME} from '../core/passive-points.mjs';
import {ascNodeExtraStats} from './ascendancy-effects.mjs';

// 职业 -> 其升华（PoB 名）。贵族只有 Ascendant，其节点不进禁忌池
// （原版禁忌珠宝不 roll Ascendant 节点）。
export const CLASS_ASCENDANCIES = {
  warrior: ['Juggernaut', 'Berserker', 'Chieftain'],
  ranger: ['Deadeye', 'Raider', 'Pathfinder'],
  witch: ['Elementalist', 'Occultist', 'Necromancer'],
  duelist: ['Slayer', 'Gladiator', 'Champion'],
  templar: ['Inquisitor', 'Hierophant', 'Guardian'],
  shadow: ['Assassin', 'Saboteur', 'Trickster'],
  scion: [],
};
const ASC_ZH = {Juggernaut:'勇士', Berserker:'暴徒', Chieftain:'酋长',
  Deadeye:'锐眼', Raider:'侠客', Pathfinder:'追猎者', Elementalist:'元素使',
  Occultist:'秘术家', Necromancer:'死灵法师', Slayer:'处刑者',
  Gladiator:'卫士', Champion:'冠军', Inquisitor:'判官', Hierophant:'圣宗',
  Guardian:'守护者', Assassin:'刺客', Saboteur:'破坏者', Trickster:'欺诈师'};

export const FORBIDDEN_POOL = Object.entries(CLASS_ASCENDANCIES)
  .flatMap(([classId, ascs]) => ascs.flatMap(asc =>
    (ASCENDANCY_TREES[asc] || [])
      .filter(n => n.notable)
      .map(n => ({classId, ascendancy:asc, nodeId:n.id,
        name:n.name, pobName:n.pobName}))));

export function rollForbiddenJewel(rng, kind, {level = 84, id} = {}) {
  const pick = FORBIDDEN_POOL[Math.floor(rng() * FORBIDDEN_POOL.length)];
  const flame = kind === 'forbidden-flame';
  return {id: id || `jewel-${kind}-${Math.floor(rng() * 1e9)}`,
    kind:'normal', base:'prismatic', level, rarity:'unique',
    unique:kind, affixes:[],
    name: flame ? '禁忌之火' : '禁忌血肉',
    forbidden:{...pick}};
}

export const isForbiddenJewel = jewel =>
  jewel?.unique === 'forbidden-flame' || jewel?.unique === 'forbidden-flesh';

export function forbiddenDisplayLines(jewel) {
  const f = jewel.forbidden;
  if (!f) return [];
  const other = jewel.unique === 'forbidden-flame' ? '禁忌血肉' : '禁忌之火';
  return [
    `若${other}上有相同词缀，则分配「${f.name}」`,
    `（${ASC_ZH[f.ascendancy] || f.ascendancy}升华节点）`,
    '限制：最多镶嵌 1 颗',
  ];
}

export function validForbiddenJewel(jewel) {
  const f = jewel.forbidden;
  return jewel.kind === 'normal' && jewel.base === 'prismatic' && !!f
    && FORBIDDEN_POOL.some(p => p.nodeId === f.nodeId
      && p.ascendancy === f.ascendancy && p.classId === f.classId);
}

// 配对结算：treeJewels 为已镶嵌天赋树珠宝数组。两颗同节点、节点属
// 玩家职业、且未通过升华点分配时，把该节点数值并入 stats。
export function forbiddenPairStats(s, treeJewels, stats) {
  const flame = treeJewels.find(j => j.unique === 'forbidden-flame');
  const flesh = treeJewels.find(j => j.unique === 'forbidden-flesh');
  if (!flame?.forbidden || !flesh?.forbidden) return null;
  const f = flame.forbidden;
  if (f.nodeId !== flesh.forbidden.nodeId
    || f.ascendancy !== flesh.forbidden.ascendancy) return null;
  if (f.classId !== s.classId) return null;
  if ((s.ascAllocated || []).includes(f.nodeId)) return null;
  const node = (ASCENDANCY_TREES[f.ascendancy] || [])
    .find(n => n.id === f.nodeId);
  if (!node) return null;
  for (const [k, v] of Object.entries(node.stats || {}))
    if (typeof v === 'number') stats[k] = (stats[k] || 0) + v;
  for (const [k, v] of Object.entries(ascNodeExtraStats(node).stats))
    if (typeof v === 'number') stats[k] = (stats[k] || 0) + v;
  return node;
}
