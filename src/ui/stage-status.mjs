import {MAP_MODS} from '../core/data.mjs';
import {mapRiskText} from '../game/map-risk.mjs';
import {enemyCritMultiplier} from '../combat/player-ailments.mjs';
import {mitigationText} from './defense-view.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from '../skills/pob-persistent-effect-rules.mjs';
import {flaskName} from '../items/flasks.mjs';
import {pobGemDisplayName} from '../skills/skill-data.mjs';

// 动画页悬浮状态组：地图词缀 / 角色状态 / 实战减免悬浮显示，挂机预测点击展开。
// 角色状态参考 PoE 增益栏：常驻光环/状态与异常分两组，异常带层数与剩余时间。

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>`${+(n*100).toFixed(1)}%`;
const secs=n=>`${Math.max(0,Math.ceil(n))} 秒`;

const CHARGES=[
  ['power','暴击球','gem','#7ab8f5'],
  ['frenzy','狂怒球','wind','#7dd87d'],
  ['endurance','耐力球','shield','#f58a7a'],
];
const AILMENTS=[
  ['ignite','点燃','fire','#ff9a5c'],
  ['freeze','冰冻','snow','#a8e6ff'],
  ['chill','冰缓','snow','#6fc3e8'],
  ['shock','感电','bolt','#ffe27a'],
];

function mapModsPop(s,stats,icon){
  const map=s.activeMap?.item;
  const mods=map?.mods.map(mod=>{
    const def=MAP_MODS.find(entry=>entry.id===mod.id);
    return def?`<li><b>${esc(def.name)}</b><span>${esc(mapRiskText(map,def,mod.value))}</span></li>`:'';
  }).filter(Boolean)||[];
  return `<div class="stage-pop-head">${icon('mountain')}<strong>${map?`T${map.tier} · ${esc(map.name)}`:'地图词缀'}</strong></div>
    ${mods.length?`<ul class="stage-mod-list">${mods.join('')}</ul>`:'<p class="stage-pop-empty">当前没有地图词缀</p>'}
    <div class="stage-pop-foot">敌人暴击 ${pct(stats.enemyCritChance||0)} · 额外暴击倍率 +${pct(enemyCritMultiplier(stats)-1)}</div>`;
}

function persistentRows(s,stats,icon){
  const rows=[];
  for(const status of Object.values(stats.persistentSkillStatus||{})){
    if(!status.active)continue;
    const def=POB_PERSISTENT_EFFECT_GEMS.find(gem=>gem.id===status.id);
    const name=def?.name||status.id;
    const stance=status.stance?` · ${status.stance==='blood'?'血姿态':'沙姿态'}`:'';
    const reserve=status.reservation?.cost?`保留 ${Math.round(status.reservation.cost)} ${status.pool==='life'?'生命':'魔力'}`:'常驻';
    rows.push({glyph:'sun',color:'#edbb70',name:`${name} · Lv.${status.level||1}${stance}`,note:reserve});
  }
  if(s.charges?.enabled)for(const [id,name,glyph,color] of CHARGES){
    const stacks=s.charges.stacks[id]||[];
    if(!stacks.length)continue;
    const remain=Math.max(...stacks);
    rows.push({glyph,color,name:`${name} ×${stacks.length}`,note:remain>0?`剩余 ${secs(remain)}`:'常驻'});
  }
  if(s.fortifyStacks>0)rows.push({glyph:'shield',color:'#8edce2',name:`护体 ×${s.fortifyStacks}`,note:`剩余 ${secs(s.fortifyTimer)}`});
  const onslaughtRemain=(s.onslaughtUntil||0)-s.elapsed;
  if(stats.onslaughtActive||onslaughtRemain>0)
    rows.push({glyph:'wind',color:'#a8e6a1',name:'猛攻',note:onslaughtRemain>0?`剩余 ${secs(onslaughtRemain)}`:'常驻'});
  for(const slot of s.flasks||[]){
    if(!slot.flask||slot.activeUntil<=s.elapsed)continue;
    rows.push({glyph:'potion',color:'#ff9184',name:flaskName(slot.flask),note:`效果剩余 ${secs(slot.activeUntil-s.elapsed)}`});
  }
  if(s.flaskHealing>0)rows.push({glyph:'heart',color:'#ff8f9a',name:'生命药剂回复',note:'持续回复中'});
  return rows.map(row=>`<li style="--chip:${row.color}"><span class="stage-chip-icon">${icon(row.glyph)}</span><span class="stage-chip-copy"><strong>${esc(row.name)}</strong><small>${esc(row.note)}</small></span></li>`).join('');
}

function ailmentRows(s,icon){
  const state=s.playerAilments||{};
  const rows=[];
  for(const [id,name,glyph,color] of AILMENTS){
    if(state[id]>0)rows.push({glyph,color,name,note:`剩余 ${secs(state[id])}`});
  }
  const bleeds=state.bleeds||[];
  if(bleeds.length)rows.push({glyph:'bleed',color:'#ff6b6b',name:`流血 ×${bleeds.length}`,
    note:`剩余 ${secs(Math.max(...bleeds.map(b=>b.remaining)))}`});
  if(s.stunTimer>0)rows.push({glyph:'crosshair',color:'#d8b77a',name:'眩晕',note:`剩余 ${secs(s.stunTimer)}`});
  return {count:rows.length,html:rows.map(row=>`<li style="--chip:${row.color}"><span class="stage-chip-icon">${icon(row.glyph)}</span><span class="stage-chip-copy"><strong>${esc(row.name)}</strong><small>${esc(row.note)}</small></span></li>`).join('')};
}

// 部署物（陷阱/地雷/图腾/烙印）：自动投掷在战斗里跑，玩家得看得见
// 场上有几颗。按来源技能聚合计数，陷阱触发后即消失、计数随同步刷新。
const DEPLOYMENT_KINDS={trap:['陷阱','crosshair','#ffb35c'],mine:['地雷','gem','#c39bff'],
  totem:['图腾','mountain','#8edce2'],brand:['烙印','spark','#ff9a5c']};
function deploymentRows(s,icon){
  const groups=new Map();
  for(const d of s.deployments?.instances||[]){
    if(d.status!=='active')continue;
    const key=`${d.kind}:${d.sourceId}`;
    groups.set(key,(groups.get(key)||0)+(d.count||1));
  }
  const chargeRows=Object.entries(s.gemRuntime||{})
    .filter(([,runtime])=>runtime&&(runtime.trapCharges??3)<3)
    .map(([instanceId,runtime])=>{
      const definitionId=s.gemInstances?.[instanceId]?.definitionId;
      const name=definitionId?pobGemDisplayName(definitionId).replace(/^PoB [^·]+· /,''):'陷阱';
      return `<li style="--chip:#ffb35c"><span class="stage-chip-icon">${icon('crosshair')}</span><span class="stage-chip-copy"><strong>${esc(name)} 充能 ${runtime.trapCharges}/3</strong><small>陷阱 · 冷却逐个回复</small></span></li>`;
    }).join('');
  return chargeRows+[...groups].map(([key,count])=>{
    const [kind,sourceId]=key.split(':');
    const [label,glyph,color]=DEPLOYMENT_KINDS[kind]||[kind,'spark','#edbb70'];
    const definitionId=s.gemInstances?.[sourceId]?.definitionId;
    const name=definitionId?pobGemDisplayName(definitionId).replace(/^PoB [^·]+· /,''):label;
    return `<li style="--chip:${color}"><span class="stage-chip-icon">${icon(glyph)}</span><span class="stage-chip-copy"><strong>${esc(name)} ×${count}</strong><small>${label} · 自动投掷</small></span></li>`;
  }).join('');
}

function statusPop(s,stats,icon){
  const persistent=persistentRows(s,stats,icon);
  const ailments=ailmentRows(s,icon);
  const deployments=deploymentRows(s,icon);
  const paused=stats.gemLayout&&!stats.gemLayout.mainActive&&stats.gemLayout.mainReason
    ?`<div class="stage-pop-group ailment">主技能暂停</div><ul class="stage-chip-list"><li style="--chip:#ff9a5c"><span class="stage-chip-icon">${icon('crosshair')}</span><span class="stage-chip-copy"><strong>${esc(stats.gemLayout.mainReason)}</strong><small>满足前以普通攻击兜底</small></span></li></ul>`:'';
  return `<div class="stage-pop-head">${icon('spark')}<strong>角色状态</strong></div>${paused}
    <div class="stage-pop-group">常驻光环 / 状态</div>
    ${persistent?`<ul class="stage-chip-list">${persistent}</ul>`:'<p class="stage-pop-empty">无常驻状态</p>'}
    ${deployments?`<div class="stage-pop-group">部署物</div><ul class="stage-chip-list">${deployments}</ul>`:''}
    <div class="stage-pop-group ailment">异常</div>
    ${ailments.count?`<ul class="stage-chip-list">${ailments.html}</ul>`:'<p class="stage-pop-empty">无异常</p>'}`;
}

function mitigationPop(s,icon){
  const rows=mitigationText(s).split('；').map(row=>{
    const [label,...rest]=row.split('：');
    return `<li><b>${esc(label)}</b><span>${esc(rest.join('：'))}</span></li>`;
  }).join('');
  return `<div class="stage-pop-head">${icon('shield')}<strong>实战减免</strong></div>
    <ul class="stage-mod-list">${rows}</ul>`;
}

export function stageStatusDock(s,stats,{icon}){
  const modCount=s.activeMap?.item?.mods?.length||0;
  const ailmentCount=ailmentRows(s,icon).count;
  const plans=(s.idlePlans??[]).length;
  const item=(glyph,label,badge,pop,extra='')=>`<div class="stage-dock-item">
      <button type="button" class="stage-dock-btn${extra}" aria-label="${label}">${icon(glyph)}${badge?`<b class="stage-dock-badge${extra.includes('alert')?' alert':''}">${badge}</b>`:''}</button>
      <div class="stage-pop" role="tooltip">${pop}</div>
    </div>`;
  return `<div class="stage-dock" id="stage-dock" aria-label="战斗状态">
    ${item('mountain','地图词缀',modCount,mapModsPop(s,stats,icon))}
    ${item('spark','角色状态',ailmentCount,statusPop(s,stats,icon),ailmentCount?' alert':'')}
    ${item('shield','实战减免',0,mitigationPop(s,icon))}
    <div class="stage-dock-item">
      <button type="button" class="stage-dock-btn" data-action="toggle-forecast" aria-expanded="false" aria-label="挂机预测">${icon('clock')}${plans?`<b class="stage-dock-badge">${plans}</b>`:''}</button>
      <div class="stage-pop stage-pop-hint" role="tooltip"><div class="stage-pop-head">${icon('clock')}<strong>挂机预测</strong></div><p class="stage-pop-empty">已存 ${plans}/4 套方案 · 点击展开</p></div>
    </div>
  </div>`;
}

// 原地更新：绝不整组替换节点。战斗每次同步都会调用这里（状态倒计时每秒变、
// 签名几乎每次都不同），旧实现 replaceWith 把鼠标正悬停的图标与悬浮框一起销毁
// 重建，淡入动画重跑，表现为攻击一次闪一次。保留图标/悬浮框节点本身、只换
// 内部内容，悬停状态不中断：鼠标放上一直显示，离开由 CSS 立刻隐藏，不钉住。
export function syncStageStatus(s,stats,{icon}){
  const dock=document.getElementById('stage-dock');
  if(!dock||typeof dock.querySelectorAll!=='function')return;
  const next=stageStatusDock(s,stats,{icon});
  const signature=next.replace(/id="stage-dock"/,'');
  if(dock.dataset.signature===signature)return;
  const holder=document.createElement('div');
  holder.innerHTML=next;
  const fresh=holder.firstElementChild;
  const items=dock.querySelectorAll(':scope > .stage-dock-item');
  const freshItems=fresh.querySelectorAll(':scope > .stage-dock-item');
  if(items.length!==freshItems.length){dock.replaceWith(fresh);fresh.dataset.signature=signature;return;}
  items.forEach((item,index)=>{
    const freshItem=freshItems[index];
    const btn=item.querySelector('.stage-dock-btn'),freshBtn=freshItem.querySelector('.stage-dock-btn');
    if(btn&&freshBtn){
      if(btn.className!==freshBtn.className)btn.className=freshBtn.className;
      if(btn.innerHTML!==freshBtn.innerHTML)btn.innerHTML=freshBtn.innerHTML;
      // aria-expanded 由挂机预测展开动作维护，不被同步覆盖回 false。
    }
    const pop=item.querySelector('.stage-pop'),freshPop=freshItem.querySelector('.stage-pop');
    if(pop&&freshPop){
      if(pop.className!==freshPop.className)pop.className=freshPop.className;
      if(pop.innerHTML!==freshPop.innerHTML)pop.innerHTML=freshPop.innerHTML;
    }
  });
  dock.dataset.signature=signature;
}
