import {ACT_FINAL_ZONES} from '../core/data.mjs';
import {pobUniqueDefinition} from '../items/pob-uniques.mjs';
import {effectiveBagLimit} from '../items/grid-layout.mjs';

export const HUNTS = [
  {id:'tide', zone:ACT_FINAL_ZONES[2], boss:'神主多米纳斯', uniqueId:'pob/unique/amulet/Replica Karui Ward'},
  // Replica Heatshiver 为 3.23 新增，掉落只到 3.19，改原版 Heatshiver。
  {id:'choir', zone:ACT_FINAL_ZONES[6], boss:'暗影织网者阿拉卡力', uniqueId:'pob/unique/helmet/Heatshiver'},
  {id:'nova', zone:ACT_FINAL_ZONES[9], boss:'黑暗之灵奇塔弗', uniqueId:'pob/unique/gloves/Breathstealer'},
].map(hunt => {
  const {name, slot, dropLevel} = pobUniqueDefinition(hunt.uniqueId);
  return {...hunt, name, slot, dropLevel};
});
export const newHunt=()=>({target:null,seals:{}});
export const huntFor=id=>HUNTS.find(x=>x.id===id);
export function targetBoss(s){
  const h=huntFor(s.hunt.target);
  return h&&h.zone===s.zoneId&&!s.activeMap&&!s.expedition?.run&&!s.riftTier?h:null;
}
export function startHunt(s,id){
  const h=huntFor(id);
  if(!h||s.highestZone<h.zone||s.activeMap||s.expedition?.run)return {ok:false,message:'请先解锁对应区域并结束地图或远征。'};
  if(s.hunt.target===id){s.hunt.target=null;return {ok:true,message:'追猎已取消，当前遭遇保留。'};}
  if(s.zoneId!==h.zone||s.riftTier){
    s.zoneId=h.zone;s.riftTier=0;s.retreat=null;s.failedEncounter=false;s.enemy=null;s.attackTimer=s.enemyTimer=0;
  }
  s.autoAdvance=false;s.hunt.target=id;
  return {ok:true,message:`追猎 ${h.boss}，自动推进已关闭。${s.running?'':'请开始战斗。'}`};
}
function relic(s,h,generate,level){
  return generate(s,Math.max(h.dropLevel,Math.min(level,s.level+8)),'unique',h.slot,undefined,h.uniqueId);
}
export function claimHunt(s,id,generate,level){
  const h=huntFor(id);
  if(!h||!(s.hunt.seals[id]>=40))return {ok:false,message:'需要 40 枚对应追猎印记。'};
  if(s.inventory.length>=effectiveBagLimit(s))return {ok:false,message:'请先腾出行囊空间。'};
  const item=relic(s,h,generate,level);s.hunt.seals[id]-=40;s.inventory.push(item);
  return {ok:true,item,message:`已兑换${h.name}。`};
}
export function huntReward(s,h,roll,generate,level,store){
  const seals=s.hunt.seals;seals[h.id]=(seals[h.id]||0)+1;
  if(roll<.02){
    if(s.inventory.length>=effectiveBagLimit(s)){seals[h.id]+=40;return `${h.name}掉落，行囊已满，折为 40 枚印记。另获 1 枚。`;}
    store(s,relic(s,h,generate,level));
  }
  return `${h.boss}印记 +1，持有 ${seals[h.id]} 枚。`;
}
export function restoreHunt(s){
  if(s.hunt===undefined)s.hunt=newHunt();
  const a=s.hunt,e=s.enemy;
  if(!a||a.target!==null&&!(huntFor(a.target)?.zone<=s.highestZone)||!a.seals||typeof a.seals!=='object'||Array.isArray(a.seals)||Object.entries(a.seals).some(([id,n])=>!huntFor(id)||!Number.isSafeInteger(n)||n<0))throw Error('追猎进度无效。');
  if(e?.huntId!==undefined){
    const h=huntFor(e.huntId);
    if(!h||!e.isBoss||e.name!==h.boss||s.zoneId!==h.zone||s.riftTier||s.activeMap||s.expedition?.run)throw Error('追猎首领无效。');
  }
}
