import {ATLAS_NODES,ATLAS_START} from '../data/atlas-tree-data.mjs';

export {ATLAS_NODES,ATLAS_START};
const nodes=new Map(ATLAS_NODES.map(n=>[n.id,n]));
export const atlasNode=id=>nodes.get(id);
// Allocated atlas passives are stored as a list of node ids (start excluded).
export function atlasAllocated(s){return Array.isArray(s.atlas)?s.atlas:[];}
export function atlasPoints(s){
  const earned=(s.mapCompletions||[]).filter(Boolean).length;
  return earned-atlasAllocated(s).length;
}
export function atlasConnected(list){
  const set=new Set(list);
  if(set.size!==list.length||list.some(id=>!nodes.has(id)||id===ATLAS_START))return false;
  const seen=new Set([ATLAS_START]),queue=[ATLAS_START];
  for(let i=0;i<queue.length;i++)for(const id of nodes.get(queue[i]).links){
    if(set.has(id)&&!seen.has(id)){seen.add(id);queue.push(id);}
  }
  return seen.size===set.size+1;
}
export function validateAtlas(s){
  if(!Array.isArray(s.atlas)||!atlasConnected(s.atlas)||atlasPoints(s)<0)throw Error('异界天赋无效。');
}
export function allocateAtlas(s,id){
  const node=nodes.get(id);
  if(s.activeMap)return {ok:false,message:'请结束地图后调整异界天赋。'};
  if(!node||id===ATLAS_START||atlasAllocated(s).includes(id))return {ok:false,message:'该异界天赋已点亮或不存在。'};
  if(atlasPoints(s)<=0)return {ok:false,message:'异界点数不足，首次完成稀有地图可获得。'};
  const frontier=new Set([ATLAS_START,...atlasAllocated(s)]);
  if(!node.links.some(link=>frontier.has(link)))return {ok:false,message:'请先点亮相邻的异界天赋。'};
  s.atlas=[...atlasAllocated(s),id];
  return {ok:true,message:`异界天赋已生效：${node.name}。`};
}
export function refundAtlas(s,id){
  if(s.activeMap)return {ok:false,message:'请结束地图后调整异界天赋。'};
  const list=atlasAllocated(s);
  const target=id??[...list].reverse().find(candidate=>atlasConnected(list.filter(x=>x!==candidate)));
  if(!target||!list.includes(target)||!atlasConnected(list.filter(x=>x!==target)))
    return {ok:false,message:'不能返还会断开其他异界天赋的节点。'};
  s.atlas=list.filter(x=>x!==target);
  return {ok:true,message:`已返还异界天赋：${nodes.get(target).name}。`};
}
export function resetAtlas(s){
  if(s.activeMap)return {ok:false,message:'请结束地图后调整异界天赋。'};
  s.atlas=[];
  return {ok:true,message:'异界天赋已返还。'};
}
// Aggregated original effects. Wandering Path doubles small nodes and
// disables notables; Meticulous Appraiser converts quantity to rarity at
// 300%. Keys with no settlement yet (packSize/rareMonsters/magicMonsters)
// are reported but not consumed anywhere.
export function atlasEffects(s){
  const list=atlasAllocated(s);
  const wandering=list.includes('wandering');
  const out={quantity:0,rarity:0,tierChance:0,bossExtraMapChance:0,mapDropChance:0,
    modifierEffect:0,modifierEffectPerMod:0,extraModifier:0,packSize:0,
    rareMonsters:0,magicMonsters:0,currencyChance:0,wandering,meticulous:list.includes('meticulous')};
  for(const id of list){
    const node=nodes.get(id);
    if(!node||node.kind==='keystone')continue;
    if(wandering&&node.kind==='notable')continue;
    const scale=wandering&&node.kind==='small'?2:1;
    for(const [key,value] of Object.entries(node.effects))out[key]=(out[key]||0)+value*scale;
  }
  if(out.meticulous){out.rarity+=out.quantity*3;out.quantity=0;}
  return out;
}
