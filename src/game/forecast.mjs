import {claimOffline,perform} from '../core/engine.mjs';
import {forecastMeter} from '../core/idle-plans.mjs';
import {failResult as fail} from '../core/util.mjs';

const flags=['autoAdvance','autoMaps','autoFlask','autoSalvage'];
const locked=s=>!!(s.activeMap||s.expedition?.run);
export function planAction(s,op,arg){
  const plans=s.idlePlans;
  if(op!=='remove'&&locked(s))return fail('请先结束地图或远征。');
  if(op==='save'){
    const name=typeof arg==='string'?arg.trim():'';
    if(!name||name.length>24||plans.some(p=>p.name===name))return fail('请输入不重复的方案名，最多 24 个字。');
    if(plans.length>=4)return fail('最多保存 4 套挂机方案。');
    const {zoneId,riftTier,strategy:{enabled,rules}}=s;
    const p={name,zoneId,riftTier,strategy:{enabled,rules:structuredClone(rules)}};
    for(const k of flags)p[k]=s[k];plans.push(p);
    return {ok:true,message:'已保存挂机方案。'};
  }
  if(!Number.isInteger(arg)||!plans[arg])return fail('请选择已有方案。');
  if(op==='remove'){plans.splice(arg,1);return {ok:true,message:'已移除挂机方案。'};}
  if(op!=='load')return fail('未知方案操作。');
  const p=plans[arg];
  const travel=p.riftTier?perform(s,'rift',{tier:p.riftTier}):perform(s,'zone',{zoneId:p.zoneId});
  if(!travel.ok)return travel;
  for(const k of flags)s[k]=p[k];
  perform(s,'strategy',p.strategy);
  return {ok:true,message:'已载入路线与自动设置，装备不变。'};
}

export function forecast(source,index){
  const base=structuredClone(source);
  if(index!==undefined){const r=planAction(base,'load',index);if(!r.ok)throw Error(r.message);}
  const name=index===undefined?'当前设置':base.idlePlans[index].name;
  const samples=[];let bosses=0,time=0,stopped=0;
  for(let i=0;i<3;i++){
    const s=structuredClone(base),meter=s[forecastMeter]={bosses:0,time:0,start:s.elapsed};
    s.seed=((base.seed+Math.imul(i,0x9e3779b9))>>>0)||1;
    s.running=!!s.equipment.weapon&&!s.expedition?.run?.camp;
    const {kills,xp,drops}=claimOffline(s,300);
    const currency=Object.keys(s.currency).reduce((n,k)=>n+s.currency[k]-base.currency[k],0);
    const ended=!s.running;if(ended)stopped++;
    samples.push({ended,values:{kills,xp,currency,drops,deaths:s.deaths-base.deaths}});
    bosses+=meter.bosses;time+=meter.time;
  }
  const hour={},eight={},low={},high={};
  for(const k of Object.keys(samples[0].values)){
    // A halted route earns nothing after it stops; never restart it for extrapolation.
    const amounts=samples.map(x=>x.values[k]*(x.ended?1:12));
    hour[k]=amounts.reduce((a,b)=>a+b,0)/3;
    eight[k]=amounts.reduce((n,v,i)=>n+v*(samples[i].ended?1:8),0)/3;
    low[k]=Math.min(...amounts);high[k]=Math.max(...amounts);
  }
  return {name,hour,eight,low,high,bossSeconds:bosses?time/bosses:null,bosses,stopped};
}
export function comparePlans(s){return [forecast(s),...locked(s)?[]:s.idlePlans.map((_,i)=>forecast(s,i))];}
