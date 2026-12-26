import {SOCKETS,jewelTargets,socketUnlocked} from './jewels.mjs';
import {random} from '../core/systems.mjs';

export const HISTORY_MODES={ember:'烽火 · 偏重大点',spring:'泉源 · 偏重小点'};
const radius=155;
const ranges=new Map(SOCKETS.map(slot=>[slot.branch,jewelTargets(slot,radius)]));
const pool=[['damagePct','伤害',.04],['hpPct','最大生命',.03],['critMulti','暴击倍率',.06],['resistance','元素抗性',.02],['attackSpeed','攻击速度',.02],['castSpeed','施法速度',.02]];
const cache=new WeakMap();
function changes(h){
  const prev=cache.get(h);
  if(prev&&prev.seed===h.seed&&prev.mode===h.mode&&prev.branch===h.branch)return prev.map;
  const map=new Map();
  for(const n of ranges.get(h.branch)||[]){
    let x=h.seed;for(const ch of n.id)x=Math.imul(x^ch.charCodeAt(0),16777619);
    const [stat,label,base]=pool[((x^(x>>>16))>>>0)%pool.length];
    const value=base*(n.kind==='notable'?(h.mode==='ember'?4:2):(h.mode==='ember'?.75:1.5));
    map.set(n.id,{name:n.name,pobId:n.pobId,kind:n.kind,before:n.description,after:`${label} +${+(value*100).toFixed(2)}%`,stats:{[stat]:value}});
  }
  cache.set(h,{...h,map});return map;
}
export function historyMap(s){
  const h=s.historyJewel;return h?.branch&&socketUnlocked(s,h.branch)?changes(h):null;
}
export function dormantLife(s,map){
  let count=0;for(const id of map.keys())if(!s.allocated.includes(id)&&++count===8)break;
  return count*2;
}
export function historyPreview(s,branch,mode){
  if(!s.historyJewel||!ranges.has(branch)||!Object.hasOwn(HISTORY_MODES,mode))return {reason:'请选择历史珠宝、位置与流派。',rows:[],bonus:''};
  const map=changes({seed:s.historyJewel.seed,branch,mode});
  const rows=Array.from(map,([id,n])=>({...n,id,active:s.allocated.includes(id)}));
  return {rows,reason:socketUnlocked(s,branch)?'':'需先点亮此处的星盘插槽。',bonus:`半径 ${radius}，替换已点亮的大小天赋属性，属性通路按小点计算。未点每处提供 2 生命，最多 8 处，当前 +${dormantLife(s,map)} 生命。`};
}
export function changeHistory(s,{op,branch,mode}){
  const h=s.historyJewel,fail=message=>({ok:false,message});
  if(op==='roll'){
    if(h?.branch)return fail('先卸下历史珠宝再重抽。');
    if(s.currency.chaos<10)return fail('生成或重抽历史珠宝需要 10 枚混沌石。');
    s.currency.chaos-=10;s.historyJewel={seed:Math.floor(random(s)*4294967296),branch:'',mode:'ember'};
    return {ok:true,message:'新的历史珠宝已生成。'};
  }
  if(op==='remove'&&h?.branch){h.branch='';return {ok:true,message:'已恢复原天赋，保留历史珠宝。'};}
  if(op!=='equip'||!h||typeof mode!=='string'||!Object.hasOwn(HISTORY_MODES,mode)||!socketUnlocked(s,branch))return fail('请先生成珠宝并选择已点亮的插槽。');
  h.branch=branch;h.mode=mode;return {ok:true,message:'历史珠宝已生效。'};
}
export function validateHistory(s){
  const h=s.historyJewel;if(h===undefined)return;
  if(!h||!Number.isInteger(h.seed)||h.seed<0||h.seed>4294967295||typeof h.mode!=='string'||!Object.hasOwn(HISTORY_MODES,h.mode)||h.branch!==''&&!socketUnlocked(s,h.branch))throw Error('历史珠宝数据无效。');
}
