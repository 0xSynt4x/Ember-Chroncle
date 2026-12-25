import {TREE_NODES} from './talent-tree.mjs';
import {MASTERY_TYPES} from '../data/pob-mastery-data.mjs';

// Original mastery rule: each notable cluster (tree group) has one mastery
// node; allocating it costs 1 passive point and picks one effect, and it
// requires an allocated notable in that cluster. State is
// s.masteries = { [groupId]: effectId }. The cluster's mastery type is
// derived from the dominant stat theme of the cluster's notables until the
// full PoB mastery-node extraction lands (see pob-mastery-data.mjs).
const themeOfStat=key=>{
  if(/^(hpPct|maxHp|regen|life)/.test(key))return 'life';
  if(/^(mana|bonusMana)/.test(key))return 'mana';
  if(/^armor/.test(key))return 'armour';
  if(/^evasion/.test(key))return 'evasion';
  if(/^energyShield/.test(key))return 'energyShield';
  if(/^fire/.test(key))return 'fire';
  if(/^cold/.test(key))return 'cold';
  if(/^lightning/.test(key))return 'lightning';
  if(/^chaos/.test(key))return 'chaos';
  if(/^physical/.test(key))return 'physical';
  if(/^projectile/.test(key))return 'projectile';
  if(/^(spell|castSpeed)/.test(key))return 'caster';
  if(/^crit/.test(key))return 'critical';
  if(/^minion/.test(key))return 'minion';
  if(/^flask/.test(key))return 'flask';
  if(/^accuracy/.test(key))return 'accuracy';
  if(/^(block|spellBlock|suppression)/.test(key))return 'block';
  if(/^(dot|bleed|poison|ignite|ailment)/.test(key))return 'dot';
  if(/^(strength|dexterity|intelligence|allAttributes)/.test(key))return 'attributes';
  if(/Charge/.test(key))return 'charge';
  if(/^elemental/.test(key))return 'elemental';
  if(/Resistance$/.test(key))return 'protection';
  if(/^(attack|melee|damagePct)/.test(key))return 'attack';
  return null;
};
const clusters=new Map();
for(const node of TREE_NODES){
  if(node.kind!=='notable'||node.isJewelSocket)continue;
  if(!clusters.has(node.group))clusters.set(node.group,{group:node.group,notables:[],themes:new Map()});
  const cluster=clusters.get(node.group);
  cluster.notables.push(node);
  for(const key of Object.keys(node.stats||{})){
    const theme=themeOfStat(key);
    if(theme)cluster.themes.set(theme,(cluster.themes.get(theme)||0)+1);
  }
}
for(const cluster of clusters.values()){
  cluster.type=[...cluster.themes.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
  cluster.mastery=cluster.type?MASTERY_TYPES[cluster.type]:null;
}
export const masteryClusters=()=>[...clusters.values()].filter(c=>c.mastery);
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
