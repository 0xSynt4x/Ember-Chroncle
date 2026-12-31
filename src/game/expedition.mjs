// A station is nine encounters and a guardian. Only the guardian adds to the
// sealed chest. Normal combat rewards are handled separately by the engine.
import {CURRENCIES,FINAL_ZONE} from '../core/data.mjs';
import {failResult as fail} from '../core/util.mjs';
import {grantCurrency} from '../items/currency-wallet.mjs';

const routes=[
  {id:'safe',name:'星灯渡口',risk:'低危',description:'沿星灯前进，无额外险情。',color:'#86d8ce',
    monsters:['提灯遗民','漂流星屑','渡口守灵'],boss:'不渡的船长',stone:'alteration',count:3,
    mods:{quantity:.05,reward:1}},
  {id:'forge',name:'烬铁熔炉',risk:'中危',description:'敌人生命提高 30%，自身生命回复降低 25%。',color:'#edaf72',
    monsters:['熔芯侍卫','焦铁傀儡','炭火精魂'],boss:'百炼铸星师',stone:'alchemy',count:2,
    mods:{hp:1.3,lessRegen:.25,quantity:.20,reward:1.08}},
  {id:'abyss',name:'黯星深井',risk:'高危',description:'敌人伤害提高 25%，攻速提高 12%，首领生命与伤害额外提高 18%。',color:'#c3a1ef',
    monsters:['失色观星者','深井回声','无光潜影'],boss:'吞星之眼',stone:'chaos',count:2,
    mods:{damage:1.25,speed:1.12,boss:1.18,quantity:.35,reward:1.2}}
];
const routeById=id=>routes.find(route=>route.id===id);
const areaLevel=depth=>Math.min(100,77+depth);
const milestone=depth=>depth%5===0;
const emptyVisits=()=>({safe:0,forge:0,abyss:0});
const emptyExpedition=()=>({best:0,clears:0,returns:0,run:null});

function modifiers(depth,route){
  // Smoothly taper the growth, not the challenge. Even past the last item
  // level both HP and damage keep increasing within the engine's save bounds.
  const pressure=80*Math.log1p((depth-1)/80),bonus=Math.min(40,depth-1)*.01;
  const mods={hp:1,damage:1,speed:1,lessDamage:0,lessRegen:0,resistLoss:0,boss:1,...route.mods};
  mods.hp*=1+.045*pressure+.00065*pressure**2;
  mods.damage*=1+.03*pressure;
  if(milestone(depth))mods.boss*=1.15;
  mods.quantity+=bonus;mods.reward+=bonus;
  return mods;
}

// Depth bonus: +1 alteration orb per station for every 5 stations cleared,
// capped at +8 per station. Series sum keeps deep saves O(1) to validate.
const depthBonus=depth=>Math.min(8,Math.floor((depth-1)/5));
function depthAlteration(n){
  if(n>40)return 140+8*(n-40);
  const blocks=Math.floor(n/5);
  return 5*blocks*(blocks-1)/2+(n%5)*blocks;
}
function chest(visits,bonus,milestones){
  const currency={};
  const add=(id,n)=>{if(n)currency[id]=(currency[id]||0)+n;};
  for(const route of routes)add(route.stone,visits[route.id]*route.count);
  add('alteration',bonus);
  if(milestones){add('chisel',milestones);add('chaos',milestones);add('regal',milestones);}
  return {currency};
}
const accumulated=(visits,n)=>chest(visits,depthAlteration(n),Math.floor(n/5));

export function expeditionOptions(s){
  const run=s.expedition?.run,depth=run?run.depth+(run.camp?1:0):1;
  return routes.map(route=>{
    const {id,name,risk,description}=route;
    const loot=chest({...emptyVisits(),[id]:1},depthBonus(depth),milestone(depth)?1:0);
    return {id,name,risk,description,depth,level:areaLevel(depth),milestone:milestone(depth),mods:modifiers(depth,route),loot};
  });
}
export function expeditionArea(s){
  const run=s.expedition?.run;
  if(!run)return null;
  const {depth}=run,{name,description,monsters,boss,color}=routeById(run.route);
  return {id:FINAL_ZONE,level:areaLevel(depth),name:`远征 ${depth} · ${name}`,subtitle:'STARFALL EXPEDITION',description,monsters:[...monsters],boss:milestone(depth)?`陨星守门人 · ${boss}`:boss,color};
}
export function expeditionMods(s){
  const run=s.expedition?.run;
  return run?modifiers(run.depth,routeById(run.route)):null;
}

function stop(s){
  s.running=false;s.enemy=null;s.attackTimer=0;s.enemyTimer=0;s.timeRemainder=0;
}
const success=message=>({ok:true,message});
function lootText(loot){
  return Object.entries(loot.currency).map(([id,n])=>`${CURRENCIES.find(c=>c.id===id).name} ×${n}`).join('、');
}
export function expeditionAction(s,p={}){
  const {action,route}=p||{},run=s.expedition?.run;
  if(!(s.bosses[FINAL_ZONE]>0))return fail('击败奇塔弗后解锁星烬远征。');
  if(s.activeMap||s.riftTier>0)return fail('先离开地图或将裂隙调回 0 层。');
  if(action==='start'||action==='continue'){
    if(action==='start'&&run)return fail('本次远征尚未结束。');
    if(action==='continue'&&!run?.camp)return fail('击败本站首领后才能选择下一站。');
    const path=routeById(route);
    if(!path)return fail('请选择有效的远征路线。');
    if(!s.equipment.weapon)return fail('请先装备武器。');
    if(s.recovery>0||s.playerHp<=0)return fail('复苏结束后才能出发。');
    const expedition=s.expedition??=emptyExpedition();
    const depth=run?run.depth+1:1,visits=run?run.visits:emptyVisits();
    expedition.run={depth,route,kills:0,camp:false,visits,loot:accumulated(visits,depth-1)};
    stop(s);s.zoneId=FINAL_ZONE;s.running=true;
    return success(`星烬远征第 ${depth} 站 · ${path.name}。${milestone(depth)?'里程碑首领生命与伤害提高 15%。':''}`);
  }
  if(!run)return fail('当前没有远征。');
  if(action==='abandon'){
    if(run.camp)return fail('已抵达营地，请直接撤回领取战利品。');
    stop(s);s.expedition.run=null;
    return success('已放弃远征，封存的战利品全部遗失。');
  }
  if(action!=='return')return fail('未知的远征操作。');
  if(!run.camp)return fail('击败本站首领并抵达营地后才能带回战利品。');
  const loot=accumulated(run.visits,run.depth);
  if(Object.entries(loot.currency).some(([id,n])=>s.currency[id]+n>1e9))return fail('通货将超过上限，请先腾出空间再撤回。');
  grantCurrency(s,loot.currency);
  s.expedition.returns++;s.expedition.run=null;stop(s);
  return success(`从第 ${run.depth} 站撤回，带回${lootText(loot)}。`);
}

// Called only by the engine's kill path, never by a player action.
export function expeditionKill(s,isBoss){
  const run=s.expedition?.run;
  if(!run||run.camp||!s.running||isBoss!==(run.kills===9))return '';
  run.kills++;
  if(!isBoss)return '';
  run.camp=true;run.visits[run.route]++;run.loot=accumulated(run.visits,run.depth);
  s.expedition.clears++;s.expedition.best=Math.max(s.expedition.best,run.depth);
  stop(s);
  return `第 ${run.depth} 站${milestone(run.depth)?'里程碑':''}已攻克，战斗暂停。已封存${lootText(run.loot)}，可撤回领取或继续冒险。`;
}
export function expeditionDeath(s){
  const run=s.expedition?.run;
  if(!run||run.camp)return '';
  stop(s);s.expedition.run=null;
  return `远征止步第 ${run.depth} 站，已返回营火。封存的战利品遗失，最高纪录保留。`;
}

const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const shape=(obj,keys)=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
export function ensureExpedition(s){
  // Only the complete absence of this field denotes a pre-expedition save.
  if(s.expedition===undefined)s.expedition=emptyExpedition();
  const e=s.expedition;
  if(!shape(e,['best','clears','returns','run'])||!integer(e.clears,1e9)||!integer(e.best,e.clears)||!integer(e.returns,e.clears)||!!e.best!==!!e.clears)throw Error('远征纪录无效。');
  const r=e.run;
  if((r!==null||e.clears)&&!(s.bosses[FINAL_ZONE]>0))throw Error('尚未解锁远征。');
  if(r===null)return e;
  if(s.activeMap||s.riftTier!==0||s.zoneId!==FINAL_ZONE||s.recovery!==0||s.playerHp<=0)throw Error('远征区域或角色状态无效。');
  if(!shape(r,['depth','route','kills','camp','visits','loot'])||!routeById(r.route)||!integer(r.depth,1e9)||r.depth<1||!integer(r.kills,10)||r.camp!==(r.kills===10))throw Error('远征站点无效。');
  if(r.camp?(s.running||s.enemy):s.enemy&&s.enemy.isBoss!==(r.kills===9))throw Error('远征战斗状态无效。');
  const n=r.camp?r.depth:r.depth-1;
  if(n>e.best||n+e.returns>e.clears||!shape(r.visits,Object.keys(emptyVisits()))||!Object.values(r.visits).every(v=>integer(v,n))||Object.values(r.visits).reduce((a,b)=>a+b,0)!==n||(r.camp&&!r.visits[r.route]))throw Error('远征路线记录无效。');
  const expected=accumulated(r.visits,n);
  if(!shape(r.loot,['currency'])||!shape(r.loot.currency,Object.keys(expected.currency))||Object.entries(expected.currency).some(([id,value])=>r.loot.currency[id]!==value))throw Error('远征战利品无效。');
  return e;
}
