import {TREE_NODES} from './talent-tree.mjs';
import {MASTERY_TYPES, MASTERY_CLUSTERS} from '../data/pob-mastery-data.mjs';

// Original 3.19 mastery rule: each notable cluster (tree group) with a
// mastery node has exactly one mastery of that node's type; allocating it
// costs 1 passive point and picks one effect, and it requires an allocated
// notable in that cluster. State is s.masteries = { [groupId]: effectId }.
// The cluster -> type mapping is extracted from the 3.19 tree itself
// (MASTERY_CLUSTERS in pob-mastery-data.mjs); there is no theme heuristic.
// Effects without `stats` are not selectable (see pob-mastery-data.mjs).
const notablesByGroup=new Map();
for(const node of TREE_NODES){
  if(node.kind!=='notable'||node.isJewelSocket)continue;
  if(!notablesByGroup.has(node.group))notablesByGroup.set(node.group,[]);
  notablesByGroup.get(node.group).push(node);
}
const clusters=new Map(MASTERY_CLUSTERS.map(({group,pobId,type})=>[group,{
  group,pobId,type,
  notables:notablesByGroup.get(group)||[],
  mastery:MASTERY_TYPES[type],
}]));
export const masteryClusters=()=>[...clusters.values()];
export const clusterForGroup=group=>clusters.get(Number(group));
export function masteryUnlocked(s,group){
  const cluster=clusterForGroup(group);
  return !!cluster?.mastery&&cluster.notables.some(n=>s.allocated.includes(n.id));
}
export function masteryEffect(s,group){
  const cluster=clusterForGroup(group);
  if(!cluster?.mastery||!masteryUnlocked(s,group))return undefined;
  return cluster.mastery.effects.find(e=>e.effect===s.masteries?.[group]);
}
export const masterySpent=s=>Object.keys(s.masteries||{}).length;
export function masteryStats(s){
  const stats={};
  for(const group of Object.keys(s.masteries||{})){
    const effect=masteryEffect(s,group);
    if(!effect?.stats)continue;
    for(const [key,value] of Object.entries(effect.stats))stats[key]=(stats[key]||0)+value;
  }
  return stats;
}
export function validateMasteries(s){
  const m=s.masteries;
  if(m===undefined)return;
  if(!m||typeof m!=='object'||Array.isArray(m))throw Error('天赋专精无效或尚未解锁。');
  for(const group of Object.keys(m)){
    const effect=masteryEffect(s,group);
    if(!effect||!effect.stats)throw Error('天赋专精无效或尚未解锁。');
  }
}
// freePoints is supplied by the engine (passive budget minus spend) so this
// module does not need the budget rules.
export function specialize(s,group,effectId,freePoints=0){
  const cluster=clusterForGroup(group);
  if(!cluster?.mastery||!masteryUnlocked(s,group))return {ok:false,message:'请先点亮该簇的大天赋。'};
  const effect=cluster.mastery.effects.find(e=>e.effect===Number(effectId));
  if(!effect)return {ok:false,message:'该专精效果不存在。'};
  if(!effect.stats)return {ok:false,message:'该专精效果尚未结算，暂不可选。'};
  const current=s.masteries?.[group];
  if(current===effect.effect)return {ok:false,message:'已选择这项专精。'};
  if(current===undefined&&freePoints<1)return {ok:false,message:'分配专精需要 1 点天赋。'};
  if(current!==undefined&&s.currency.regret<1)return {ok:false,message:'更换专精需要 1 颗后悔石。'};
  if(current!==undefined)s.currency.regret--;
  s.masteries={...s.masteries,[group]:effect.effect};
  return {ok:true,message:`${cluster.mastery.name}：${effect.text}`};
}
export function pruneMasteries(s){
  if(!s.masteries)return;
  for(const group of Object.keys(s.masteries))if(!masteryEffect(s,group))delete s.masteries[group];
}
