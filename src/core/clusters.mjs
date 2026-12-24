import {clusterNodes} from '../data/cluster-data.mjs';
import {random} from './systems.mjs';
import {totalPassiveBudget} from './passive-points.mjs';

// One permanent root at the class start, then a single descending socket chain.
export const clusterSpent=s=>s.clusters?.reduce((n,c)=>n+c.active.length,0)||0;
const free=s=>totalPassiveBudget(s)-(s.allocated.length-1)-clusterSpent(s);
const connected=(layers,size)=>size===0||layers[size-1]?.active.includes(5-size);
export function clusterRows(s){
  const layers=s.clusters||[];
  return [0,1,2].map(size=>{
    const layer=layers[size],seed=layer?.seed??null,active=layer?.active||[];
    const locked=!connected(layers,size)?'先点亮上层子插槽。':active.length||layers[size+1]?'请先从末端退点、拆除子层。':s.gold<1000?'金币不足。':'';
    const nodes=layer?clusterNodes(seed,size):[];
    return {size,seed,locked,nodes:nodes.map((n,index)=>{
      const on=active.includes(index);
      const reason=on?(index===nodes.length-1&&layers[size+1]?'先拆除子层。':active.some(i=>nodes[i].parent===index)?'先返还后续节点。':''):
        n.parent!==-1&&!active.includes(n.parent)?'请先点亮上游节点。':free(s)<1?'天赋点不足。':'';
      return {...n,active:on,reason};
    })};
  });
}
export function changeCluster(s,{op,size,index}){
  const fail=message=>({ok:false,message});
  if(!Number.isInteger(size)||size<0||size>2)return fail('星团层级无效。');
  const row=clusterRows(s)[size],layer=s.clusters?.[size];
  if(op==='roll'){
    if(row.locked)return fail(row.locked);
    const seed=Math.floor(random(s)*4294967296);
    (s.clusters??=[])[size]={seed,active:[]};s.gold-=1000;
    return {ok:true,message:'星团已生成，消耗 1000 金币。'};
  }
  if(!layer)return fail('请先生成星团。');
  if(op==='remove'){
    if(layer.active.length||size!==s.clusters.length-1)return fail('请先从末端退点并拆除子层。');
    s.clusters.pop();return {ok:true,message:'已拆除空星团。'};
  }
  if(op!=='toggle'||!Number.isInteger(index)||!row.nodes[index])return fail('无效星团节点。');
  const node=row.nodes[index];if(node.reason)return fail(node.reason);
  if(node.active)layer.active=layer.active.filter(i=>i!==index);
  else layer.active.push(index);
  return {ok:true,message:`${node.active?'已返还':'已点亮'}：${node.name}。`};
}
export function validateClusters(s){
  if(s.clusters===undefined)return;
  const invalid=()=>{throw Error('星团天赋数据无效。');};
  if(!Array.isArray(s.clusters)||s.clusters.length>3)invalid();
  for(const [size,c] of s.clusters.entries()){
    if(!c||!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295||!Array.isArray(c.active)||c.active.length>5-size||new Set(c.active).size!==c.active.length||!connected(s.clusters,size))invalid();
    const nodes=clusterNodes(c.seed,size);
    for(const i of c.active)if(!Number.isInteger(i)||!nodes[i]||nodes[i].parent!==-1&&!c.active.includes(nodes[i].parent))invalid();
  }
  if(free(s)<0)invalid();
}
export function clusterEffects(s){
  return s.clusters.flatMap(({seed,active},size)=>{
    const nodes=clusterNodes(seed,size);return active.map(i=>nodes[i].stats);
  });
}
