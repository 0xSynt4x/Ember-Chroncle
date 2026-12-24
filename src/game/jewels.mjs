import {TREE_NODES} from '../core/talent-tree.mjs';

// The seven class sockets have a dedicated state key. Several other sockets
// can share a region, so each of those uses its own PoB node ID.
export const SOCKETS=TREE_NODES.filter(n=>n.isJewelSocket).map(node=>{
  const {id:nodeId,branch:region,x,y,pobId}=node;
  const branch=nodeId===`${region}-1-5`?region:nodeId;
  return {branch,nodeId,region,x,y,pobId,label:`${node.name} #${pobId}`};
});
const sockets=new Map(SOCKETS.map(slot=>[slot.branch,slot]));
const passives=TREE_NODES.filter(n=>!n.isJewelSocket&&['small','travel','notable'].includes(n.kind));
export function jewelTargets(slot,radius,kind='all'){
  return passives.filter(n=>{
    const type=n.kind==='travel'?'small':n.kind;
    return (kind==='all'||type===kind)&&Math.hypot(n.x-slot.x,n.y-slot.y)<=radius;
  });
}
// Numeric budgets are stored in display units. A percentage point in the
// description is converted to a fraction exactly once, before stat merging.
const rows=[
  ['tide','余温琥珀','#ffb971',180,'all','maxHp','最大生命',12,3,''],
  ['briar','荆棘之眼','#80d8b1',210,'small','evasionRating','闪避值',28,10,''],
  ['echo','回声紫晶','#c5a3ec',200,'notable','spellDamagePct','法术伤害',4,2,'%'],
  ['bedrock','深岩青金','#86c3ff',155,'all','armor','护甲',30,9,''],
  ['bloodsand','赤砂玛瑙','#ff8571',190,'notable','lifeOnHit','攻击命中回复生命',1,1,''],
  ['veil','亡者泪滴','#bdabff',230,'small','energyShield','能量护盾',14,3,''],
  ['frost','冬眠霜晶','#8deaff',165,'all','resistance','元素抗性',1.5,.3,' 个百分点'],
  ['cinder','熔心石','#ff994f',205,'notable','elementalDamagePct','元素伤害',4,2,'%'],
  ['vow','圣所遗光','#f4d48b',190,'small','regen','每秒生命回复',1,.4,''],
  ['meteor','陨星石','#99adff',160,'all','castSpeed','施法速度',1.5,.4,'%'],
  ['void','裂界棱镜','#db91ff',210,'notable','critMulti','暴击倍率',5,2.5,' 个百分点'],
  ['midnight','永夜黑钻','#dba9db',220,'small','attackSpeed','攻击速度',2,.4,'%']
];
const targets={all:'大天赋、小天赋或属性通路',small:'小天赋或属性通路',notable:'大天赋'};
export const JEWELS=rows.map(([id,name,color,radius,kind,stat,label,base,step,unit],zoneId)=>({
  id,name,color,radius,zoneId,kind,stat,label,base,step,unit,
  description:`${label} +${base}${unit}，范围内每点亮一个${targets[kind]}再 +${step}${unit}。`
}));
const gems=new Map(JEWELS.map(j=>[j.id,j]));
// Only geometry is static. Never cache allocations: trial plans and refund
// previews use shallow copies of the player state with a different path.
const ranges=new Map(SOCKETS.map(slot=>{
  const byJewel=new Map();
  for(const j of JEWELS){
    const ids=jewelTargets(slot,j.radius,j.kind).map(n=>n.id);
    byJewel.set(j.id,new Set(ids));
  }
  return [slot.branch,byJewel];
}));

export function socketUnlocked(s,branch){
  const socket=sockets.get(branch);
  return !!socket&&s.allocated.includes(socket.nodeId);
}
export function jewelUnlocked(s,id){
  const j=gems.get(id);
  return !!j&&s.bosses?.[j.zoneId]>0;
}
function amount({base,step},count){
  return Math.round((base+step*count)*10)/10;
}
export function jewelEffect(s,branch,id){
  const range=ranges.get(branch)?.get(id);
  if(!range)return {ids:[],count:0,total:0,stats:{},text:''};
  const ids=s.allocated.filter(n=>range.has(n)),count=ids.length;
  const gem=gems.get(id),{stat,label,unit}=gem,value=amount(gem,count);
  return {ids,count,total:range.size,stats:{[stat]:unit?value/100:value},text:`${label} +${value}${unit}`};
}
export function jewelStats(s){
  const stats={};
  if(!s.jewels)return stats;
  for(const [branch,id] of Object.entries(s.jewels)){
    if(!socketUnlocked(s,branch)||!jewelUnlocked(s,id))continue;
    const range=ranges.get(branch).get(id),gem=gems.get(id),{stat,unit}=gem;
    let count=0;
    for(const nodeId of s.allocated)if(range.has(nodeId))count++;
    const value=amount(gem,count);
    stats[stat]=(stats[stat]||0)+(unit?value/100:value);
  }
  return stats;
}
export function validateJewels(s){
  const m=s.jewels;
  if(m===undefined)return;
  if(!m||typeof m!=='object'||Array.isArray(m))throw Error('珠宝数据无效。');
  const used=new Set();
  for(const [branch,id] of Object.entries(m)){
    if(!socketUnlocked(s,branch)||!jewelUnlocked(s,id)||used.has(id))throw Error('珠宝重复、未获取或插槽尚未解锁。');
    used.add(id);
  }
}
export function pruneJewels(s){
  if(!s.jewels)return;
  for(const branch of Object.keys(s.jewels))if(!socketUnlocked(s,branch))delete s.jewels[branch];
}
export function setJewel(s,branch,id){
  if(!socketUnlocked(s,branch))return {ok:false,message:'先在天赋星图中点亮此珠宝插槽。'};
  const old=s.jewels?.[branch];
  if(id===null){
    if(!old)return {ok:false,message:'该插槽没有珠宝。'};
    delete s.jewels[branch];
    return {ok:true,message:`已取下${gems.get(old).name}，可再次镶嵌。`};
  }
  if(!jewelUnlocked(s,id))return {ok:false,message:'先击败对应区域的首领。'};
  if(old===id)return {ok:false,message:'这颗珠宝已镶在这里。'};
  if(Object.values(s.jewels||{}).includes(id))return {ok:false,message:'请先从其他插槽取下这颗珠宝。'};
  s.jewels={...s.jewels,[branch]:id};
  return {ok:true,message:`已镶嵌${gems.get(id).name} · ${jewelEffect(s,branch,id).text}`};
}
