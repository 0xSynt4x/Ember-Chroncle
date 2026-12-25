import {OUTER_CORES} from '../items/cores.mjs';
import {POB_NODES, POB_GROUPS} from '../data/pob-tree-data.mjs';
import {applyPassiveLineEffects} from '../game/passive-line-effects.mjs';

export const CLASS_START_NODES = Object.fromEntries(['warrior','ranger','witch','duelist','templar','shadow','scion'].map(id=>[id,`start-${id}`]));
const regions = [
  ['warrior','不屈',[
    ['steadyBlows','坚毅重击','攻击无法暴击；每第3次攻击造成双倍直击伤害。'],
    ['ironSkin','钢铁之躯','闪避率转化为护甲（每1%提供9护甲），无法闪避。'],
    ['bloodSacrifice','血祭','攻击每次消耗2%最大生命，直击伤害提高35%；生命不足以支付时不能攻击。燃血：优先以生命支付技能费用，成功时伤害提高20%；生命不足则使用魔力，不获增伤。'],
  ]],
  ['ranger','疾风',[
    ['ambush','贴身猎杀','每次遭遇的前2次攻击直击伤害提高60%；后续攻击直击伤害降低20%。'],
    ['windDancer','风舞者','4秒内未受命中时，下一次承受伤害降低40%；受命中后4秒内承受伤害提高20%。'],
    ['focus','猎手专注','投射物未暴击时积累专注，最多5层；暴击每层额外提高10%直击伤害，随后清空。'],
  ]],
  ['witch','秘法',[
    ['elementalCycle','元素轮转','元素技能每第3次行动必定暴击，其余行动无法暴击；无法暴击的规则优先。'],
    ['soulPact','灵魂契约','召唤技能伤害翻倍，但生命自然回复归零。'],
    ['burningHeart','余烬之心','点燃伤害提高80%；对正在点燃的敌人直击伤害降低25%。'],
  ]],
  ['duelist','刀锋',[
    ['crimsonDance','血色舞步','最多8层流血同时造成伤害，每层伤害降低50%，不再获得对移动目标的额外流血伤害；没有流血来源时不产生流血。'],
    ['vaalPact','瓦尔之约','直击伤害的2%立即回复生命，每击最多回复8%最大生命；生命自然回复归零。汲流：直击伤害的4%转为生命、2%转为魔力，分3秒返还；每秒回复上限分别为可用生命的15%、可用魔力的10%。'],
    ['glancingBlows','斗转格挡','35%几率格挡命中并减半伤害；未格挡的命中伤害提高15%。'],
  ]],
  ['templar','誓言',[
    ['shieldOath','守盾誓约','装备盾牌时，每第4次行动命中回复8%最大生命；直击伤害降低10%。'],
    ['zealotsOath','狂热誓言','自然回复改为回复护盾；护盾上限为最大生命的25%，优先承受命中伤害，无法自然回复生命。'],
    ['holyEcho','神圣回响','法术每第3次施放额外回响一次，造成50%伤害；攻击无法暴击。'],
  ]],
  ['shadow','暗影',[
    ['perfectAgony','完美苦痛','暴击施加的持续伤害也享受暴击倍率；所有直击伤害降低30%。'],
    ['ghostDance','幽影之舞','闪避成功时回复3%最大生命，冷却2秒；护甲归零。'],
    ['toxicGrowth','毒性增殖','毒素最多叠加6层，暴击一次施加2层；每层毒素伤害降低35%。'],
  ]],
  ['scion','命运',[
    ['lastStand','孤注一掷','生命不高于35%时，直击伤害提高60%、承受伤害降低20%；其余时间直击伤害降低20%。'],
    ['fatefulStrike','命运轮盘','每第5次行动必定暴击并额外提高50%暴击伤害；其余行动直击伤害降低10%。无法暴击的规则优先。'],
    ['flaskBlood','药血同源','生命药剂回复量提高60%，改为3秒内持续回复，药效无法叠加；充能消耗与冷却不变。'],
  ]],
];
const keystoneUnlocks={
  ironSkin:'解锁铸骨、铁鸣属性换算。',
  bloodSacrifice:'解锁血潮属性换算。',
  soulPact:'解锁静思、共魂属性换算。',
  steadyBlows:'解锁洞察属性换算。',
  ghostDance:'解锁疾行属性换算。',
  zealotsOath:'解锁澄壁、镜光、折霜属性换算。',
  fatefulStrike:'解锁洞察属性换算。',
};

// The four local mechanics per class use the source keystones' coordinates.
// Only these entries use the game's adapted descriptions and effects.
const coreLocations = {
  warrior:[31961,10661,57279,24720],
  ranger:[42178,11239,54922,54307],
  witch:[22088,18663,44941,62849],
  duelist:[17818,10808,39713,50679],
  templar:[58556,63425,42343,12128],
  shadow:[23407,35255,62791,24426],
  scion:[21650,23540,19732,60247],
};
const coreIcons = {
  ironSkin:'shield', bloodSacrifice:'heart', soulPact:'ghost', burningHeart:'flame',
  crimsonDance:'swords', vaalPact:'heart', zealotsOath:'shield', perfectAgony:'crosshair',
  ghostDance:'ghost', toxicGrowth:'skull',
  ironWill:'book', ironGrip:'bow', painAttunement:'heart', preciseTechnique:'crosshair',
  unwaveringStance:'shield',
  magebane:'spellGuard', mindOverMatter:'book', hexMaster:'ghost', wickedWard:'barrier',
};
const passiveEffects = {
  'warrior-2-10':['bloodContract'],
  'pob-34098':['mindOverMatter'],
  'core-witch':['borrowLight'],
  'pob-56075':['eldritchBattery'],
  'pob-11455':['void'],
  'duelist-1-10':['siphon'],
};
const passiveDescriptions = {
  borrowLight:'借光：获得相当于生命上限15%的额外护盾，技能优先消耗护盾支付费用，不足时使用魔力；护盾充能等待缩短至1秒。',
  eldritchBattery:'异能魔力（EB）：技能费用先消耗能量护盾，不足部分再消耗魔力；受到的伤害中由魔力承担的部分先消耗能量护盾，护盾不再直接保护生命；能量护盾充能速度减半。',
  void:'空壳：获得原生命上限80%的护盾。',
};
const socketLocations = {warrior:33631, ranger:34483, witch:41263, duelist:28475, templar:36634, shadow:33989, scion:31683};
const sockets = new Map(Object.entries(socketLocations).map(([branch, id]) => [id, branch]));
const cores = new Map();
const labels = new Map();
for (const [branch, label, inner] of regions) {
  labels.set(branch, label);
  const effects = [...inner, OUTER_CORES[branch]];
  effects.forEach(([effect, name, text, icon], index) => {
    const id = index === 3 ? 'core-' + branch : branch + '-' + index + '-10';
    const description = keystoneUnlocks[effect] ? text + ' ' + keystoneUnlocks[effect] : text;
    cores.set(coreLocations[branch][index], {
      id, effect, name, description, icon:icon || coreIcons[effect] || 'spark', adapted:true, stats:{}
    });
  });
}

const statIcons = {
  armor:'shield', armorPct:'shield', maxHp:'heart', hpPct:'heart', regen:'heart', lifeOnHit:'heart',
  lifeRegenPct:'heart', lifeOnKill:'heart', flaskChargeGainPct:'potion', flaskChargeUsePct:'potion',
  damagePct:'swords', attackSpeed:'wind', evasion:'wind', evasionRating:'wind', evasionRatingPct:'wind',
  resistance:'sun', critMulti:'crosshair', critChance:'crosshair', accuracy:'crosshair',
  accuracyPct:'crosshair', critChancePct:'crosshair', castSpeed:'book', spellDamagePct:'book',
  elementalDamagePct:'bolt', strength:'axe', dexterity:'bow', intelligence:'book', allAttributes:'gem',
  attackMin:'swords', attackMax:'swords', stunDuration:'hammer', movementSpeed:'wind', attackPct:'axe',
  meleePct:'swords', projectilePct:'bow', minionPct:'ghost', firePct:'flame', dotPct:'clock',
  poisonPct:'skull', ignitePct:'flame', bleedPct:'bleed', flaskPct:'potion', block:'shield',
  spellBlock:'spellGuard', energyShield:'barrier', energyShieldPct:'barrier', stunRecovery:'wind',
  stunThresholdReduction:'hammer', manaPct:'book', manaRegenPct:'book', physicalPct:'axe',
  physicalAttackPct:'axe', physicalDotMultiplier:'axe', elementalAttackPct:'bolt', areaPct:'sun',
  energyShieldRechargePct:'barrier', suppression:'spellGuard', minionAttackSpeed:'ghost',
  skillDurationPct:'clock', dotMultiplier:'clock', bonusMana:'book', bonusManaHit:'book', manaCostEfficiency:'book',
  bleedChance:'bleed', bleedDurationPct:'bleed', bleedDotMultiplier:'bleed',
  poisonChance:'skull', poisonDurationPct:'skull', poisonDotMultiplier:'skull',
  igniteChance:'flame', igniteDurationPct:'flame', fireDotMultiplier:'flame', extraPhysFire:'flame',
  fireResistance:'flame', maxFireResistance:'flame', coldPct:'snow', coldDotMultiplier:'snow',
  coldResistance:'snow', maxColdResistance:'snow', chaosPct:'skull', chaosDotMultiplier:'skull',
  chaosResistance:'skull', lightningPct:'bolt', lightningResistance:'bolt', maxLightningResistance:'bolt',
};
function localNode(source) {
  const node = {...source, id:'pob-' + source.pobId};
  const attachPassiveEffects = value => {
    const effects=passiveEffects[value.id];
    if(!effects)return value;
    const additions=effects.map(effect=>passiveDescriptions[effect]).filter(Boolean);
    return {...value,passiveEffects:effects,description:[value.description,...additions].filter(Boolean).join(' ')};
  };
  if (node.kind === 'start') {
    return {...node, id:CLASS_START_NODES[node.branch], name:labels.get(node.branch) + '起点',
      description:'本职业的免费起点。其他职业可沿连线抵达，花费 1 点天赋。', icon:'spark', stats:{}};
  }
  if (node.isJewelSocket) {
    const anchor = sockets.get(node.pobId);
    const branch = anchor || node.branch;
    return {...node, branch, id:anchor ? anchor + '-1-5' : node.id, icon:'gem', stats:{},
      name:labels.get(branch) + '·珠宝插槽', description:'点亮后可在珠宝界面镶入一颗珠宝。'};
  }
  if (node.pobId === 56075) {
    delete node.unsupported;
    node.description = '';
  }
  const core = cores.get(node.pobId);
  if (core) {
    delete node.unsupported;
    delete node.conditions;
    const adaptedCore=core.effect==='mindOverMatter'
      ? {...core,kind:'keystone',description:core.description+' 心堤：受到击中伤害后，护盾先承受伤害，剩余部分的40%由可用魔力承担。'}
      : {...core,kind:'keystone'};
    return attachPassiveEffects({...node, ...adaptedCore});
  }
  const mapped = applyPassiveLineEffects(node);
  const key = Object.keys(mapped.stats)[0] || Object.keys(mapped.conditions?.[0]?.stats || {})[0];
  mapped.icon = coreIcons[mapped.effect] || statIcons[key] || 'spark';
  return attachPassiveEffects(mapped);
}

export const TREE_GROUPS = POB_GROUPS;
export const TREE_NODES = POB_NODES.map(localNode);
const nodes = new Map(TREE_NODES.map(node => [node.id, node]));
const byPobId = new Map(TREE_NODES.map(node => [node.pobId, node]));
for (const node of TREE_NODES) node.connections = node.connections.map(id => byPobId.get(id).id);
const extent = axis => Math.ceil(Math.max(...TREE_NODES.map(node => Math.abs(node[axis] - 500)))) + 120;
const width = extent('x'), height = extent('y');
export const TREE_BOUNDS = {minX:500-width, maxX:500+width, minY:500-height, maxY:500+height};
const radii = {start:25, keystone:21, notable:17, travel:9, small:8};
export const talentNodeRadius = node => radii[node.kind];
const groupMap = new Map(TREE_GROUPS.map(group => [group.id, group]));
export function talentRoad(a, b) {
  const from = 'M' + a.x + ' ' + a.y;
  const to = b.x + ' ' + b.y;
  if (a.group !== b.group || a.orbit !== b.orbit || !a.orbitRadius) return from + ' L' + to;
  const {x,y} = groupMap.get(a.group);
  const clockwise = (a.x-x)*(b.y-y) > (a.y-y)*(b.x-x);
  return from + ' A' + a.orbitRadius + ' ' + a.orbitRadius + ' 0 0 ' + Number(clockwise) + ' ' + to;
}
export function treeConnected(allocated,classId){
  const start=CLASS_START_NODES[classId],allowed=new Set(allocated);
  if(!allowed.has(start))return false;
  const seen=new Set([start]),queue=[start];
  for(let i=0;i<queue.length;i++)for(const id of nodes.get(queue[i])?.connections||[])if(allowed.has(id)&&!seen.has(id)){seen.add(id);queue.push(id);}
  return seen.size===allowed.size;
}

// Shared planning helpers never mutate allocations.
export function talentRefundImpact(allocated,classId,target){
  const start=CLASS_START_NODES[classId];
  if(target===start||!allocated.includes(target))return [];
  const allowed=new Set(allocated.filter(id=>id!==target)),seen=new Set([start]),queue=[start];
  for(let i=0;i<queue.length;i++)for(const id of nodes.get(queue[i])?.connections||[])if(allowed.has(id)&&!seen.has(id)){seen.add(id);queue.push(id);}
  return allocated.filter(id=>!seen.has(id));
}
const categories = {small:'小天赋', notable:'大天赋', keystone:'机制核心 基石', travel:'属性通路', start:'职业起点'};
const searchable = TREE_NODES.map(node => {
  const kind = node.isJewelSocket ? '珠宝插槽' : categories[node.kind];
  return `${node.name} ${node.pobName} ${node.description} ${kind}`.toLocaleLowerCase();
});
export function searchTalentNodes(query) {
  const words = (String(query).toLocaleLowerCase().match(/"[^"]+"|\S+/g) || [])
    .map(word => word.replaceAll('"', '')).filter(Boolean);
  if (!words.length) return [];
  const isId = word => /^#?\d+$/.test(word);
  const ids = words.filter(isId).map(word => Number(word.replace('#', '')));
  const terms = words.filter(word => !isId(word));
  return TREE_NODES.filter((node, index) => ids.every(id => id === node.pobId) &&
    terms.every(word => searchable[index].includes(word)));
}
// One breadth-first traversal for every match, including tentative branches.
export function rankedTalentSearch(query,allocated){
  const matches=searchTalentNodes(query);if(!matches.length)return [];
  const queue=[...new Set(allocated)].filter(id=>nodes.has(id));
  const cost=new Map(queue.map(id=>[id,0]));
  for(let i=0;i<queue.length;i++)for(const id of nodes.get(queue[i]).connections){
    if(cost.has(id))continue;
    cost.set(id,cost.get(queue[i])+1);queue.push(id);
  }
  return matches.map(n=>({...n,cost:cost.get(n.id)})).sort((a,b)=>a.cost-b.cost);
}
// Returns only unallocated nodes on a cheapest route from the allocated frontier.
export function shortestTalentRoute(allocated, classId, target) {
  if (!nodes.has(target)) return [];
  const queue = [...new Set(allocated)].filter(id => nodes.has(id));
  if (!queue.length) queue.push(CLASS_START_NODES[classId]);
  const parent = new Map(queue.map(id => [id, null]));
  for (const current of queue) {
    if (current === target) {
      const path = [];
      for (let id = target; parent.get(id); id = parent.get(id)) path.push(id);
      return path.reverse();
    }
    for (const id of nodes.get(current).connections) {
      if (parent.has(id)) continue;
      parent.set(id, current);
      queue.push(id);
    }
  }
  return [];
}
