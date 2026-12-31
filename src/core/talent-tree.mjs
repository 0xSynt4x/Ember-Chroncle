import {POB_NODES, POB_GROUPS} from '../data/pob-tree-data.mjs';
import {applyPassiveLineEffects} from '../game/passive-line-effects.mjs';

export const CLASS_START_NODES = Object.fromEntries(['warrior','ranger','witch','duelist','templar','shadow','scion'].map(id=>[id,`start-${id}`]));
const labels = new Map([
  ['warrior','不屈'],['ranger','疾风'],['witch','秘法'],['duelist','刀锋'],
  ['templar','誓言'],['shadow','暗影'],['scion','命运'],
]);

// 3.19 original rule: cluster jewels only socket into the outer-ring
// (expansion) jewel sockets; inner basic sockets take normal/abyss jewels
// only. The marker is read from node attributes, never from a fixed id
// list, so a regenerated tree keeps working as long as it carries any of
// the usual expansion-socket markers (explicit flag or the PoB socket
// name "Large/Expansion Jewel Socket").
export function isOuterRingJewelSocket(node){
  if(!node?.isJewelSocket)return false;
  if(node.acceptsClusterJewel!==undefined)return !!node.acceptsClusterJewel;
  if(node.isExpansionJewelSocket||node.expansionJewelSocket
    ||node.isOuterRingJewelSocket||node.isOuterRing||node.outerRing
    ||node.clusterSocket)return true;
  const type=String(node.socketType||node.jewelSocketType||'').toLowerCase();
  if(type==='large'||type==='expansion'||type==='outer')return true;
  return /\b(large|expansion) jewel socket\b/i.test(node.pobName||node.name||'');
}
export const isClassStartNode=node=>node?.kind==='start';
// Another class's starting node can never be allocated (original rule):
// routes may not pass through it for 1 point. The Ascendant "Path of X"
// notables instead grant a virtual origin at that starting point (see
// passive-points.mjs pathOriginStartIds); the start node itself still
// stays unallocated.
export const isOtherClassStart=(node,classId)=>
  isClassStartNode(node)&&node.id!==CLASS_START_NODES[classId];

// Original PoB 3.19 keystones (vendor TreeData/3_19/tree.lua) whose stat
// lines the tree translator left in node.unsupported. Each entry wires the
// original mechanic in the engine; node ids keep their historical values so
// saved allocations and routes stay valid. The five post-3.19 keystones
// (Arsenal of Vengeance, Bitter Frost, Bloodsoaked Blade, Roiling Tempest,
// Voracious Flame) and the Glacial Cage notable are gone with the 3.19 tree;
// Doomsday (43988, replaced by Hex Master after 3.19) is wired through
// the Doom settlement in curse-gems.mjs.
// pobId: [id, effect, name, description, icon]
const originalKeystones = {
  31961:['warrior-0-10','resoluteTechnique','坚毅之心','你的命中无法被闪避。永不造成暴击。','hammer'],
  10661:['warrior-1-10','ironReflexes','霸体','所有闪避值转化为护甲。敏捷不再提供闪避值加成。','shield'],
  57279:['warrior-2-10','bloodMagic','血魔法','移除全部魔力。最大生命总增 10%。技能消耗生命而非魔力。技能保留生命而非魔力。','heart'],
  24720:['core-warrior','imbalancedGuard','失衡卫士','100% 几率以 200% 护甲防御。任意伤害类型的最大伤害减免为 50%。','shield'],
  42178:['ranger-0-10','pointBlank','零点射击','投射物攻击命中对移动起始处的目标至多造成 30% 总增伤害，投射物飞行越远伤害越低。','bow'],
  11239:['ranger-1-10','windDancer','风舞者','近期未被攻击命中时，承受的攻击伤害总降 20%。近期被攻击命中时，闪避攻击的几率总增 10%，承受的攻击伤害总增 20%。','wind'],
  54922:['ranger-2-10','arrowDancing','箭矢闪跃','对投射物攻击的闪避值翻倍。对近战攻击的闪避值总降 25%。','wind'],
  54307:['core-ranger','acrobatics','移形换影','法术伤害压制几率的修正改为以 50% 的数值作用于法术命中闪避几率。法术命中闪避几率上限为 75%。','wind'],
  22088:['witch-0-10','elementalOverload','元素超载','过去 8 秒内造成过暴击的技能，其元素命中与异常伤害总增 40%。你的暴击不造成额外伤害。异常永不视为来自暴击。','bolt'],
  18663:['witch-1-10','minionInstability','召唤生物不稳定','召唤生物降至低生命时爆炸，对周围敌人造成其生命 33% 的火焰伤害。','flame'],
  44941:['witch-2-10','avatarOfFire','火之化身','50% 物理、冰霜与闪电伤害转化为火焰伤害。无法造成非火焰伤害。','flame'],
  17818:['duelist-0-10','crimsonDance','绯红舞蹈','可对敌人施加至多 8 层流血。你的流血在敌人移动时不造成额外伤害。流血伤害总降 50%。','bleed'],
  10808:['duelist-1-10','vaalPact','瓦尔冥约','生命偷取每秒总回复量翻倍。偷取每秒生命回复上限翻倍。生命回复无效。','heart'],
  39713:['duelist-2-10','glancingBlows','侧身之击','攻击伤害格挡几率翻倍。法术伤害格挡几率翻倍。被格挡命中时承受 65% 伤害。','shield'],
  50679:['core-duelist','versatileCombatant','全能斗士','攻击伤害最大格挡几率 -25%。法术伤害最大格挡几率 -25%。每 1% 超出上限的攻击格挡几率，法术格挡几率 +2%。','swords'],
  58556:['templar-0-10','divineShield','神圣护盾','能量护盾无法回复至超过护甲值。近期被命中防止的物理伤害的 3% 每秒回复为能量护盾。','barrier'],
  63425:['templar-1-10','zealotsOath','狂热誓言','生命回复改为作用于能量护盾。','shield'],
  42343:['templar-2-10','runebinder','符文绑定','可召唤图腾数量上限 -1。可在敌人身上额外附着一个烙印。','book'],
  23407:['shadow-0-10','perfectAgony','完美苦痛','暴击倍率修正同样以 50% 的数值作用于暴击所施加异常的持续伤害倍率。击中伤害总降 30%。','crosshair'],
  35255:['shadow-1-10','ghostDance','鬼魅舞步','能量护盾无法回复至超过闪避值。每 2 秒获得一层幽影，至多 3 层。被命中时失去一层幽影，回复相当于闪避值 3% 的能量护盾。','ghost'],
  62791:['shadow-2-10','letheShade','遗忘之影','若你在过去一秒内开始承受持续伤害，则承受的持续伤害总降 50%。你身上的异常持续时间总增 100%。','ghost'],
  24426:['core-shadow','ghostReaver','灵能护体','偷取能量护盾而非生命。每秒通过偷取回复的能量护盾上限翻倍。无法充能能量护盾。','barrier'],
  21650:['scion-0-10','eternalYouth','青春永驻','生命回复速度总降 50%。每秒通过偷取回复生命的上限总降 50%。能量护盾充能改为作用于生命。','heart'],
  23540:['scion-1-10','conduit','能量连接','与附近队友共享耐力、狂怒与暴击球。','gem'],
  19732:['scion-2-10','theAgnostic','惘信者','移除全部能量护盾。生命未满时，每秒牺牲 20% 魔力以回复等量生命。','book'],
  60247:['core-scion','solipsism','唯我论','智慧不再提供固有能量护盾加成。每 15 点智慧使你身上的元素异常持续时间缩短 2%。','book'],
};
const cores = new Map(Object.entries(originalKeystones).map(([pobId,[id,effect,name,text,icon]])=>{
  const description = text;
  return [Number(pobId), {id, effect, name, description, icon, stats:{}}];
}));
const coreIcons = {
  ironWill:'book', ironGrip:'bow', painAttunement:'heart', preciseTechnique:'crosshair',
  unwaveringStance:'shield',
  magebane:'spellGuard', mindOverMatter:'book', wickedWard:'barrier',
};
const passiveEffects = {
  'pob-34098':['mindOverMatter'],
  'pob-56075':['eldritchBattery'],
  'pob-11455':['void'],
};
const passiveDescriptions = {
  eldritchBattery:'异能魔力（EB）：技能费用先消耗能量护盾，不足部分再消耗魔力；受到的伤害中由魔力承担的部分先消耗能量护盾，护盾不再直接保护生命；能量护盾充能速度减半。',
  void:'空壳：获得原生命上限80%的护盾。',
};
const socketLocations = {warrior:33631, ranger:34483, witch:41263, duelist:28475, templar:36634, shadow:33989, scion:31683};
const sockets = new Map(Object.entries(socketLocations).map(([branch, id]) => [id, branch]));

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
      description:'本职业的免费起点。其他职业不能点亮或穿行此起点（贵族「职业之路」可从此处开始点亮相邻天赋）。', icon:'spark', stats:{}};
  }
  if (node.isJewelSocket) {
    const anchor = sockets.get(node.pobId);
    const branch = anchor || node.branch;
    const outer = isOuterRingJewelSocket(node);
    return {...node, branch, id:anchor ? anchor + '-1-5' : node.id, icon:'gem', stats:{},
      acceptsClusterJewel:outer,
      name:labels.get(branch) + (outer?'·外圈珠宝插槽':'·珠宝插槽'),
      description:outer
        ?'外圈珠宝插槽：点亮后可镶入星团珠宝（或普通/深渊珠宝）。'
        :'内圈珠宝插槽：点亮后可镶入普通/深渊珠宝；星团珠宝只能镶外圈插槽。'};
  }
  if (node.pobId === 56075) {
    delete node.unsupported;
    node.description = '';
  }
  const core = cores.get(node.pobId);
  if (core) {
    delete node.unsupported;
    delete node.conditions;
    return attachPassiveEffects({...node, ...core});
  }
  if (node.pobId === 34098) {
    node.description += ' 心堤：受到击中伤害后，护盾先承受伤害，剩余部分的40%由可用魔力承担。';
  }
  if (node.pobId === 43988) {
    // Doomsday (3.19 keystone): self-cast hexes create a 1s hexed area;
    // the hex gains no Doom during it, then jumps to maximum Doom.
    // Settled in curse-gems.mjs via stats.doomsday.
    delete node.unsupported;
    node.name = '末日审判';
    node.effect = 'doomsday';
    node.description = '你亲自施放的咒术会在目标区域形成持续 1 秒的咒术区域；区域内的敌人被咒术影响且咒术不会过期，咒术不随时间获得末日值，区域结束时咒术获得至多最大末日值。';
  }
  if (node.pobId === 56075) node.effect = 'eldritchBattery';
  const mapped = applyPassiveLineEffects(node);
  const key = Object.keys(mapped.stats)[0] || Object.keys(mapped.conditions?.[0]?.stats || {})[0];
  mapped.icon = coreIcons[mapped.effect] || statIcons[key] || 'spark';
  return attachPassiveEffects(mapped);
}

export const TREE_GROUPS = POB_GROUPS;
export const TREE_NODES = POB_NODES.map(localNode);
const nodes = new Map(TREE_NODES.map(node => [node.id, node]));
// Shared node index (循环优化第4批): one Map for every consumer
// instead of each module rebuilding it at load.
export const TREE_NODE_BY_ID = nodes;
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
  const cross = (a.x-x)*(b.y-y) - (a.y-y)*(b.x-x);
  // Diametrically opposite nodes (cross === 0): either semicircle is the
  // short arc, but the reverse road must flip, so break the tie on the
  // start node's side of the centre.
  const clockwise = cross !== 0 ? cross > 0
    : (a.x-x) > 0 || ((a.x-x) === 0 && (a.y-y) > 0);
  return from + ' A' + a.orbitRadius + ' ' + a.orbitRadius + ' 0 0 ' + Number(clockwise) + ' ' + to;
}
// Reachable allocated set from the class start plus any virtual origins
// (Ascendant Path of X starting points). Other classes' starting nodes
// are never traversed or counted as allocated.
export function reachableAllocated(allocated,classId,extraOrigins=[]){
  const start=CLASS_START_NODES[classId],allowed=new Set(allocated);
  const seen=new Set(),queue=[];
  const visit=id=>{if(allowed.has(id)&&!seen.has(id)
    &&!isOtherClassStart(nodes.get(id),classId)){seen.add(id);queue.push(id);}};
  visit(start);
  for(const origin of extraOrigins)
    for(const id of nodes.get(origin)?.connections||[])visit(id);
  for(let i=0;i<queue.length;i++)
    for(const id of nodes.get(queue[i])?.connections||[])visit(id);
  return seen;
}
export function treeConnected(allocated,classId,extraOrigins=[]){
  const start=CLASS_START_NODES[classId],allowed=new Set(allocated);
  if(!allowed.has(start))return false;
  return reachableAllocated(allocated,classId,extraOrigins).size===allowed.size;
}

// Shared planning helpers never mutate allocations.
export function talentRefundImpact(allocated,classId,target,extraOrigins=[]){
  const start=CLASS_START_NODES[classId];
  if(target===start||!allocated.includes(target))return [];
  const seen=reachableAllocated(
    allocated.filter(id=>id!==target),classId,extraOrigins);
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
export function rankedTalentSearch(query,allocated,extraOrigins=[]){
  const matches=searchTalentNodes(query);if(!matches.length)return [];
  const ownStart=[...new Set(allocated)]
    .find(id=>nodes.get(id)?.kind==='start');
  const blocked=id=>nodes.get(id)?.kind==='start'&&id!==ownStart
    &&!extraOrigins.includes(id);
  const queue=[...new Set(allocated)].filter(id=>nodes.has(id)&&!blocked(id));
  for(const origin of extraOrigins)
    if(nodes.has(origin)&&!queue.includes(origin))queue.push(origin);
  const cost=new Map(queue.map(id=>[id,0]));
  for(let i=0;i<queue.length;i++)for(const id of nodes.get(queue[i]).connections){
    if(cost.has(id)||blocked(id))continue;
    cost.set(id,cost.get(queue[i])+1);queue.push(id);
  }
  return matches.map(n=>({...n,cost:cost.get(n.id)})).sort((a,b)=>a.cost-b.cost);
}
// Returns only unallocated nodes on a cheapest route from the allocated
// frontier (plus any virtual Path of X origins). Another class's
// starting node is never a route step or target.
export function shortestTalentRoute(allocated, classId, target, extraOrigins=[]) {
  if (!nodes.has(target)||isOtherClassStart(nodes.get(target),classId)) return [];
  const queue = [...new Set(allocated)].filter(id => nodes.has(id)
    &&!isOtherClassStart(nodes.get(id),classId));
  for(const origin of extraOrigins)
    if(nodes.has(origin)&&!queue.includes(origin))queue.push(origin);
  if (!queue.length) queue.push(CLASS_START_NODES[classId]);
  const parent = new Map(queue.map(id => [id, null]));
  for (const current of queue) {
    if (current === target) {
      const path = [];
      for (let id = target; parent.get(id); id = parent.get(id)) path.push(id);
      return path.reverse();
    }
    for (const id of nodes.get(current).connections) {
      if (parent.has(id)||isOtherClassStart(nodes.get(id),classId)) continue;
      parent.set(id, current);
      queue.push(id);
    }
  }
  return [];
}
