import {CURRENCIES} from '../core/data.mjs';
import {expeditionOptions} from '../game/expedition.mjs';

const number=n=>n.toLocaleString('zh-CN');
const close=label=>`<button type="button" class="btn" data-action="close-modal">${label}</button>`;
function treasure(loot){
  if(!loot.gold)return '暂无';
  const stones=Object.entries(loot.currency).map(([id,n])=>`${CURRENCIES.find(c=>c.id===id).name} ×${number(n)}`);
  return [`${number(loot.gold)} 金币`,...stones].join('、');
}
function blockedReason(s){
  if(!s.bosses[11])return '击败永夜之王后，与异界地图一同解锁。';
  if(s.activeMap)return '先完成或放弃当前地图，再出发。';
  if(s.riftTier)return '先在「区域选择」中退出裂隙。';
  if(s.recovery>0||s.playerHp<=0)return '等待营火复苏后再出发。';
  if(!s.equipment.weapon)return '先装备武器，再出发。';
  return '';
}
function routeRow(option,order,blocked){
  const {id,name,risk,description,loot,mods}=option;
  const gain=Math.round((mods.reward-1)*100);
  return `<article class="expedition-route" data-path="${id}">
    <div class="expedition-copy">
      <h4>${name} <span class="muted">· ${risk}</span></h4>
      <p class="muted">${description}</p>
      <p class="muted">物品数量 +${Math.round(mods.quantity*100)}%${gain?` · 击杀经验与金币 +${gain}%`:''}</p>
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
  const subtitle=`最远攻克 ${number(best)} 站 · 累计 ${number(clears)} 站 · 安全撤回 ${number(returns)} 次`;
  let body='',actions='';
  if(run){
    const route=options.find(o=>o.id===run.route);
    const status=run.camp?'已攻克，战斗暂停':`${s.running?'战斗中':'已暂停'} · <b data-expedition-kills>${run.kills}</b> / 10 遭遇`;
    body+=`<section class="expedition-status"><h3>第 ${run.depth} 站 · ${route.name}</h3>
      <p class="muted">${status}</p>
      <p class="expedition-loot gold">已封存：${treasure(run.loot)}</p></section>`;
    if(!run.camp){
      body+=`<div class="expedition-rules"><p class="muted">${route.description}击败第 10 个敌人——本站首领，自动进入安全营地。</p>
        <p>本站过关再封存：${treasure(route.loot)}</p>
        <p class="muted">倒下或放弃会失去全部封存奖励。击杀掉落和最高纪录保留。</p></div>`;
      actions=`<button type="button" class="btn" data-action="expedition-act" data-order="abandon">放弃远征</button>${close('返回')}`;
    }else{
      body+='<p class="expedition-rules muted">现在撤回可带走全部封存奖励。继续深入后，若倒下或放弃，封存奖励将全部遗失。</p>';
      actions='<button type="button" class="btn primary" data-action="expedition-act" data-order="return">撤回并领取</button>';
    }
  }else{
    body+='<p class="expedition-rules muted">不消耗地图。每站击败 9 个敌人和 1 名首领，在营地撤回领奖或继续深入。每 5 站有强化首领和额外奖励。倒下或放弃会失去全部封存奖励，普通掉落和纪录保留。</p>';
    actions=close('返回');
  }
  if(!run||run.camp){
    const blocked=blockedReason(s),{depth,level,milestone}=options[0];
    if(blocked)body+=`<p class="expedition-blocked gold">${blocked}</p>`;
    body+=`<section class="expedition-routes"><h3>${blocked?'预览':'选择'}第 ${depth} 站 · Lv.${level}</h3>
      ${milestone?'<p class="gold">里程碑 · 首领生命与伤害额外提高 15%，下列奖励已含里程碑加成。</p>':''}
      ${options.map(o=>routeRow(o,run?'continue':'start',blocked)).join('')}</section>`;
  }
  return {title,subtitle,body:`<div class="expedition-view">${body}</div>`,actions};
}
