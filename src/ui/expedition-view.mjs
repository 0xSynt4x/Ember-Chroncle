import {CURRENCIES,FINAL_ZONE} from '../core/data.mjs';
import {expeditionOptions} from '../game/expedition.mjs';

const number=n=>n.toLocaleString('zh-CN');
const close=label=>`<button type="button" class="btn" data-action="close-modal">${label}</button>`;
function treasure(loot){
  const stones=Object.entries(loot.currency).map(([id,n])=>`${CURRENCIES.find(c=>c.id===id).name} ×${number(n)}`);
  return stones.length?stones.join('、'):'暂无';
}
function blockedReason(s){
  if(!s.bosses[FINAL_ZONE])return '击败奇塔弗解锁';
  if(s.activeMap)return '先结束地图';
  if(s.riftTier)return '先退出裂隙';
  if(s.recovery>0||s.playerHp<=0)return '等待复苏';
  if(!s.equipment.weapon)return '先装备武器';
  return '';
}
function routeRow(option,order,blocked){
  const {id,name,risk,description,loot,mods}=option;
  const gain=Math.round((mods.reward-1)*100);
  return `<article class="expedition-route" data-path="${id}">
    <div class="expedition-copy">
      <h4>${name} <span class="muted">· ${risk}</span></h4>
      <p class="muted">${description}</p>
      <p class="muted">数量 +${Math.round(mods.quantity*100)}%${gain?` · 经验 +${gain}%`:''}</p>
      <p class="expedition-loot gold">封存 ${treasure(loot)}</p>
    </div>
    <button type="button" class="btn" data-action="expedition-act" data-order="${order}" data-route="${id}" aria-label="${order==='start'?'出发':'继续'}：${name}，${risk}"${blocked?' disabled':''}>${order==='start'?'出发':'继续'}</button>
  </article>`;
}

// Keep the modal independent of the live DOM. All routes and rewards come
// from the same station preview used by combat and the sealed chest.
export function expeditionView(s){
  const {run,best,clears,returns}=s.expedition??{run:null,best:0,clears:0,returns:0};
  const options=expeditionOptions(s);
  const title=run?.camp?'星烬远征 · 安全营地':'星烬远征';
  const subtitle=`最远 ${number(best)} 站 · 累计 ${number(clears)} 站 · 撤回 ${number(returns)} 次`;
  let body='',actions='';
  if(run){
    const route=options.find(o=>o.id===run.route);
    const status=run.camp?'':`${s.running?'战斗中':'已暂停'} · <b data-expedition-kills>${run.kills}</b>/10`;
    body+=`<section class="expedition-status"><h3>第 ${run.depth} 站 · ${route.name}</h3>
      <p class="muted">${status}</p>
      <p class="expedition-loot gold">封存 ${treasure(run.loot)}</p></section>`;
    if(!run.camp){
      body+=`<div class="expedition-rules"><p class="muted">${route.description}</p>
        <p>过关封存 ${treasure(route.loot)}</p>
        <p class="muted">倒下/放弃失去封存 · 掉落与纪录保留</p></div>`;
      actions=`<button type="button" class="btn" data-action="expedition-act" data-order="abandon">放弃远征</button>${close('返回')}`;
    }else{
      body+='<p class="expedition-rules muted">撤回带走封存 · 继续后倒下/放弃全失</p>';
      actions='<button type="button" class="btn primary" data-action="expedition-act" data-order="return">撤回并领取</button>';
    }
  }else{
    body+='<p class="expedition-rules muted">每站 9 敌 + 1 首领 · 每 5 站强化 · 倒下/放弃失去封存</p>';
    actions=close('返回');
  }
  if(!run||run.camp){
    const blocked=blockedReason(s),{depth,level,milestone}=options[0];
    if(blocked)body+=`<p class="expedition-blocked gold">${blocked}</p>`;
    body+=`<section class="expedition-routes"><h3>${blocked?'预览':'选择'}第 ${depth} 站 · Lv.${level}</h3>
      ${milestone?'<p class="gold">里程碑 · 首领 +15%（奖励已含）</p>':''}
      ${options.map(o=>routeRow(o,run?'continue':'start',blocked)).join('')}</section>`;
  }
  return {title,subtitle,body:`<div class="expedition-view">${body}</div>`,actions};
}
