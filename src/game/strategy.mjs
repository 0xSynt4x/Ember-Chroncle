const choices={flask:[{id:'',name:'生命药剂'}]};
const channels=['flask'];
export const newStrategy=()=>({enabled:false,rules:[],log:[],ready:{}});
export function validStrategy(p){
  return typeof p?.enabled==='boolean'&&Array.isArray(p.rules)&&p.rules.length<=8&&p.rules.every(r=>
    r&&Object.keys(r).length===4&&['hp','mana','boss','normal','phase','fortify','unbuffed','always'].includes(r.when)&&
    Number.isInteger(r.value)&&r.value>=1&&r.value<=(r.when==='phase'?3:['hp','mana'].includes(r.when)?100:1)&&
    typeof r.action==='string'&&Object.hasOwn(choices,r.action)&&choices[r.action].some(x=>x.id===r.id));
}
export function restoreStrategy(s){
  const p=s.strategy;
  if(!validStrategy(p)||!Array.isArray(p.log)||p.log.length>12||p.log.some(x=>!Number.isFinite(x?.at)||x.at<0||x.at>s.elapsed||typeof x.text!=='string'||x.text.length>160)||
    !p.ready||typeof p.ready!=='object'||Array.isArray(p.ready)||Object.entries(p.ready).some(([k,n])=>!channels.includes(k)||!Number.isFinite(n)||n<0||n>s.elapsed+2))throw Error('自动战斗策略无效。');
}
function matches(r,s,stats){
  switch(r.when){
    case 'hp':return s.playerHp*100<=stats.maxHp*r.value;
    case 'mana':return s.mana*100<=stats.manaCap*r.value;
    case 'boss':return s.enemy.isBoss;
    case 'normal':return !s.enemy.isBoss;
    case 'phase':return s.enemy.foe?.phase===r.value;
    case 'fortify':return s.fortifyTimer>0;
    case 'unbuffed':return !s.fortifyTimer;
    case 'always':return true;
  }
}
// Conditions use one snapshot. A successful higher-priority rule holds the flask channel.
export function decide(s,stats,perform){
  const p=s.strategy,matched=p.rules.map(r=>matches(r,s,stats));let held=false;
  for(let i=0;i<p.rules.length;i++){
    if(!matched[i])continue;
    const {action,id}=p.rules[i];
    if(held||p.ready[action]>s.elapsed)continue;
    const entry=choices[action].find(x=>x.id===id);
    const result=perform(s,action,{id});
    if(result.ok){
      held=true;p.ready[action]=s.elapsed+2;
    }
    const text=`规则 ${i+1} · ${entry.name} · ${result.ok?'已执行':'跳过：'+result.message}`;
    if(result.ok||!p.log.some(x=>x.text===text&&s.elapsed-x.at<10)){
      p.log.unshift({at:s.elapsed,text});if(p.log.length>12)p.log.pop();
    }
  }
}
