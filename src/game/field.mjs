import {updateStage} from './stage.mjs';
import {monsterDisplayName,monsterRarityColor,MONSTER_RARITY} from '../combat/monster-mods.mjs';
import {advanceLevel,TACTICS,tacticState} from '../core/engine.mjs';
import {flaskChargesMax,flaskModeName,flaskName} from '../items/flasks.mjs';
import {currentArea} from '../core/systems.mjs';
import {bountyOptions} from './bounty.mjs';
import {syncStageStatus} from '../ui/stage-status.mjs';

const $=id=>document.getElementById(id);
const text=(el,value)=>{if(el&&el.textContent!==String(value))el.textContent=String(value);};
const clock=n=>n>0?`${Math.ceil(n*10)/10} 秒`:'';
export function routeTools(s,icon,inAtlas=false){
  const run=s.expedition.run,unlocked=run||s.bosses[11];
  const card=(attrs,glyph,name,sub,extra='')=>`<button class="route-card" ${attrs}><span class="route-medal">${icon(glyph)}</span><span class="route-copy"><strong>${name}</strong><small>${sub}</small></span>${extra}</button>`;
  return `<nav class="route-tools" aria-label="旅途入口">
    ${card('data-action="bounties"','trophy','首领悬赏','击败首领选装备',`<b data-claim-count>${bountyLabel(s)}</b>`)}
    ${card('data-action="expedition"',unlocked?'spark':'lock',run?.camp?'撤回或继续':run?`远征 · 第 ${run.depth} 站`:'星烬远征',run?.camp?'战利品已封存':run?'深入或见好就收':unlocked?'逐站深入封存战利品':'击败永夜之王解锁')}
    ${inAtlas||s.activeMap||s.riftTier?'':card('data-view="maps"','compass','世界图鉴','区域与异界地图')}
  </nav>`;
}
function bountyLabel(s){
  const rows=bountyOptions(s),free=rows.filter(o=>o.unlocked&&!o.firstClaimed).length;
  return free?`${free} 待领`:rows.some(o=>o.canRepeat)?'可兑换':'';
}
export function field(s,{icon,esc,hint,landscape,recentLoot,logLines,manaStrip=()=>'',resourceHud=()=>'',stageStatus=()=>''}){
  const z=currentArea(s),run=s.expedition.run,map=s.activeMap,auto=s.autoAdvance;
  const label=map?map.item.name:run?z.name.split(' · ').at(-1):z.name;
  const location=map?`异界 T${map.item.tier}`:run?`远征第 ${run.depth} 站`:s.riftTier?`裂隙 ${s.riftTier} 层`:`第 ${s.zoneId+1} 区`;
  return `<article class="panel journey-card" id="battle-field">
    ${landscape(s)}
    ${resourceHud()}
    ${stageStatus()}
    <div class="journey-top"><div class="zone-copy"><h2>${esc(label)}</h2><span class="area-name">${location} · Lv.${z.level}</span></div>
      <span id="combat-status" class="badge"></span></div>
    <div class="enemy-row"><span id="enemy-icon">${icon('skull')}</span><div class="encounter-name"><h3 id="enemy-name"></h3><p id="enemy-subtitle"></p></div>
      <div class="enemy-meter"><div class="progress-track"><div id="enemy-hp-bar" class="progress-fill enemy-hp"></div></div><b id="enemy-hp-label"></b></div>
      <div id="enemy-pack-pips" class="enemy-pack-pips" role="img" aria-label=""></div>
      <div id="enemy-statuses" class="enemy-statuses"></div>
    </div>
    <div class="journey-bottom"><div class="area-progress"><div class="progress-label"><span id="zone-progress-label"></span><span id="next-encounter"></span></div><div class="progress-track"><div id="zone-progress-bar" class="progress-fill"></div></div></div></div>
  </article>
  <section class="panel combat-desk" aria-label="挂机与自动战斗状态">
    <div class="intent"><span class="intent-mark">${icon('swords')}</span><span id="enemy-intent"></span><span class="charge-track"><i id="intent-clock"></i></span><span id="combat-feedback"></span></div>
    <div class="battle-controls">
      <button class="battle-main ${s.running?'running':''}" id="battle-toggle" data-action="${run?.camp?'expedition':'toggle'}"><span class="battle-main-orb">${icon(run?.camp?'compass':s.running?'pause':'play')}</span><span class="battle-main-copy"><strong>${run?.camp?'营地抉择':s.running?'暂停战斗':s.enemy||s.recovery||run?'继续战斗':'踏入荒野'}</strong><small>${run?.camp?'战利品已封存':s.running?'战斗进行中 · 空格暂停':'空格开始'}</small></span></button>
      ${Object.entries(TACTICS).map(([id,t])=>`<div class="tactic ${id}" id="auto-${id}" data-tip="${id==='ward'?'首领重击前':'首领露出破绽时'}自动触发。${t.description}，持续 ${t.duration} 秒，冷却 ${t.delay} 秒"><span class="tactic-medal">${icon(id==='ward'?'shield':'flame')}</span><span class="tactic-copy"><strong>自动${t.name}</strong><small id="${id}-timer"></small></span><i class="tactic-pip" aria-hidden="true"></i></div>`).join('')}
      <div class="tactic flask" id="auto-flask"><span class="tactic-medal">${icon('potion')}</span><span class="tactic-copy"><strong id="flask-label">药剂</strong><small id="flask-timer"></small></span><i class="tactic-pip" aria-hidden="true"></i></div>
    </div>
    <div class="battle-meta">
      <div class="journey-switch">
      ${map?`<button class="journey-chip" data-view="maps">${icon('mountain')}<span>地图仪 · 剩余 <b id="map-run-portals">${map.portals}</b> 道门</span></button><label class="switch-label"><input type="checkbox" data-setting="autoMaps" ${s.autoMaps?'checked':''}>自动续图</label>`:run?`<button class="journey-chip" data-action="expedition">${icon('spark')}<span>战利品已封存 · ${run.camp?'选择下一步':'查看路线'}</span></button>`:s.riftTier?`<button class="journey-chip" data-view="maps">${icon('mountain')}<span>裂隙 ${s.riftTier} 层 · 调整层数</span></button>`:`<label class="switch-label"><input type="checkbox" id="auto-advance" data-setting="autoAdvance" ${auto?'checked':''}>自动推进</label>${hint('击败首领即解锁新区域。自动推进等到下一区域能拿满经验才出发，倒下会退一区，再升两级重试。可随时手动越级。','自动推进规则')}`}
      </div>
      <div class="battle-actions">
        <button class="battle-action" id="rest-heal" data-action="heal" data-tip="战斗外恢复全部生命">${icon('fire')}<span>休整</span><b>免费</b></button>
        <button class="battle-action" data-action="battle-detail">${icon('scroll')}<span>战报</span>${icon('outward')}</button>
      </div>
    </div>
  </section>
  ${routeTools(s,icon)}
  <div class="field-bottom">
    <article class="panel recent-loot"><div class="panel-head"><h2 class="panel-title">${icon('bag')}最近入袋</h2><button class="text-btn" data-view="inventory">行囊 <span class="mono" id="inventory-count">${s.inventory.length}/80</span> ${icon('outward')}</button></div><div class="loot-list" id="recent-loot">${recentLoot()}</div></article>
    <article class="panel field-log"><div class="panel-head"><h2 class="panel-title">${icon('scroll')}战斗纪事</h2><button class="text-btn" data-view="journal">全部 ${icon('outward')}</button></div><div class="combat-log" id="combat-log">${logLines(3)}</div></article>
  </div>`;
}
export function syncField(s,stats,{icon,enemyStatuses}){
  const run=s.expedition.run,e=s.enemy,z=currentArea(s),t=tacticState(s),area=$('battle-field');if(!area)return;
  updateStage(s,t,stats);
  syncResourceHud(s,stats);
  syncStageStatus(s,stats,{icon});
  const goal=run?10:s.activeMap?40:s.riftTier>0?10:20;
  const progress=run?.kills??s.activeMap?.kills??s.zoneKills[s.zoneId]%goal;
  const recovering=s.recovery>0,paused=!s.running;
  area.dataset.state=run?.camp?'camp':recovering?'recover':paused?'idle':e?.isBoss?'boss':'battle';
  text($('combat-status'),run?.camp?'营地抉择':recovering?'复苏中':paused?s.enemy?'已暂停':'营火休整':e?.isBoss?'首领战':'探索中');
  text($('enemy-name'),(e?monsterDisplayName(e):null)||(run?.camp?'安全营地':recovering?'营火复苏':s.running?'寻找目标':z.boss));
  const pack=e?.pack;
  text($('enemy-subtitle'),run?.camp?'撤回领奖或继续深入':recovering?`${Math.ceil(s.recovery)} 秒后恢复生命`:e?e.isBoss?`首领 · Lv.${z.level}`:pack&&pack.size>1?`${pack.phase==='leader'?'主怪 + 随从':(MONSTER_RARITY[e.rarity]?.name||'敌人')+'怪群'} ×${pack.alive}/${pack.size} · Lv.${z.level}`:`${MONSTER_RARITY[e.rarity]?.name||'敌人'} · Lv.${z.level}`:s.running?'前行中':'区域首领');
  const pips=$('enemy-pack-pips');
  if(pips){
    const key=pack&&pack.size>1?`${pack.size}:${pack.alive}:${pack.phase}:${pack.leaderAlive?1:0}`:'';
    if(pips.dataset.key!==key){
      pips.dataset.key=key;
      pips.innerHTML=key?Array.from({length:pack.size},(_,i)=>
        `<i class="${i<pack.alive?'alive':'dead'}${pack.phase==='leader'&&pack.leaderAlive&&i===0?' leader':''}"></i>`).join(''):'';
      pips.setAttribute('aria-label',key?`怪群存活 ${pack.alive} / ${pack.size}`:'');
      pips.dataset.tip=key?(pack.phase==='leader'?'先打主怪，范围伤害清随从':'整群共享血池，成员逐个倒下掉落'):'';
    }
  }
  const glyph=run?.camp||recovering?'fire':e&&!e.isBoss?'skull':'crown';
  if($('enemy-icon').dataset.glyph!==glyph){$('enemy-icon').dataset.glyph=glyph;$('enemy-icon').innerHTML=icon(glyph);}
  $('enemy-name').style.color=e?monsterRarityColor(e):'';text($('enemy-hp-label'),e?`${Math.ceil(e.hp)} / ${e.maxHp}`:'');$('enemy-hp-bar').style.width=e?`${100*e.hp/e.maxHp}%`:'0%';
  const status=e?enemyStatuses():'';if(status!==$('enemy-statuses').dataset.status){$('enemy-statuses').dataset.status=status;$('enemy-statuses').innerHTML=status;}
  text($('zone-progress-label'),`${run?'本站':s.activeMap?'地图':'区域'}遭遇 · ${progress} / ${goal}`);$('zone-progress-bar').style.width=`${progress/goal*100}%`;
  const wait=advanceLevel(s);
  text($('next-encounter'),run?.camp?'已攻克':e?.isBoss?'首领现身':s.autoAdvance&&!run&&!s.activeMap&&s.zoneId<11&&s.bosses[s.zoneId]&&wait>s.level?(wait>100?'请手动再战':`${s.retreat?'退守 · ':''}Lv.${wait} 后过关推进`):progress===goal-1?'下一战 · 首领':`距首领 ${goal-1-progress} 场`);
  const impact=t.danger&&t.heavy;
  const intent=$('enemy-intent');intent.parentElement.classList.toggle('danger',impact);
  text(intent,run?.camp?'战利品已封存':recovering?'等待复苏':!s.equipment.weapon?'缺少主手武器':paused?'战斗已暂停':!e?'搜寻中':`${t.heavy?'重击':e.isBoss?'首领普攻':'敌方攻击'} · ${clock(t.impactIn)}`);
  $('intent-clock').style.width=e?`${Math.min(100,s.enemyTimer/e.interval*100)}%`:'0%';
  const hit=s.lastHit&&s.elapsed-s.lastHit.at<=2?s.lastHit:null;
  const guidance=!run&&!s.activeMap&&s.zoneId<11&&s.bosses[s.zoneId]>0&&!s.autoAdvance;
  const feedback=t.exposed?`破绽 +35% · ${clock(t.exposed)}`:impact&&t.ward.remaining?'护幕已开启':
    run?.camp?'撤回或继续':!s.equipment.weapon?'去行囊装备':recovering?'复苏后可继续战斗':
    paused?(s.riftTier?'可调整裂隙层数':s.enemy?'冷却与遭遇保留':run?'继续前进或放弃':s.activeMap?'传送门与进度保留':'击败首领可选装备'):e?.isBoss?'第三击为重击':
    guidance&&s.level>=wait?'可前往下一区':hit?`${hit.crit?'暴击':'命中'} ${Math.round(hit.amount)}`:'';
  text($('combat-feedback'),feedback);
  for(const id of ['flare','ward']){
    const status=$('auto-'+id),{remaining,cooldown}=t[id];
    status.classList.toggle('casting',remaining>0);
    status.classList.toggle('waiting',cooldown>0&&!remaining);
    const trigger=id==='ward'?'重击前触发':'破绽时触发';
    text($(id+'-timer'),remaining?`生效 ${clock(remaining)}`:cooldown?`冷却 ${clock(cooldown)}`:trigger);
  }
  const flask=$('auto-flask');
  const slots=(s.flasks||[]).filter(slot=>slot.flask);
  const autoSlots=slots.filter(slot=>slot.mode&&slot.mode!=='off');
  const flaskActive=slots.some(slot=>slot.activeUntil>s.elapsed)||s.flaskHealing>0;
  flask.dataset.tip=slots.length?slots.map(slot=>`${flaskName(slot.flask)}：${flaskModeName(slot.mode,slot.threshold)}（充能 ${Math.floor(slot.charges)} / ${flaskChargesMax(slot.flask)}）`).join('\n')+'\n在装备行囊的药剂设置里调整每瓶逻辑。':'未装备药剂，去装备行囊装配并设置喝药逻辑。';
  flask.classList.toggle('casting',flaskActive);
  flask.classList.toggle('waiting',!autoSlots.length);
  text($('flask-label'),slots.length?autoSlots.length?`药剂自动 · ${autoSlots.length} 瓶`:'药剂手动':'未装药剂');
  text($('flask-timer'),flaskActive?'效果生效中':autoSlots.length?`充能 ${Math.floor(autoSlots.reduce((n,slot)=>n+slot.charges,0))} / ${autoSlots.reduce((n,slot)=>n+flaskChargesMax(slot.flask),0)}`:'行囊里设置逻辑');
  $('rest-heal').disabled=!!(s.running||s.enemy||run&&!run.camp||recovering||s.playerHp>=stats.maxHp);
  text($('inventory-count'),`${s.inventory.length}/80`);text($('map-run-portals'),s.activeMap?.portals);
}
function syncResourceHud(s,stats){
  const shieldTarget=stats.barrierMax?(stats.eldritchBattery?'mana':'life'):'';
  const resources=[
    {id:'life',label:'生命',current:s.playerHp,maximum:stats.maxHp,total:stats.fullLife,reserved:Math.max(0,stats.fullLife-stats.maxHp),round:Math.ceil},
    {id:'mana',label:'魔力',current:s.mana,maximum:stats.manaCap,total:stats.maxMana,reserved:Math.max(0,stats.maxMana-stats.manaCap),round:Math.floor},
  ];
  for(const resource of resources){
    const orb=document.getElementById('resource-'+resource.id);if(!orb)continue;
    const total=Math.max(0,resource.total),maximum=Math.max(0,resource.maximum);
    const current=Math.max(0,Math.min(maximum,resource.current));
    const reserved=Math.max(0,resource.reserved);
    const shielded=shieldTarget===resource.id&&stats.barrierMax>0;
    const fill=total?current/total*100:0,reservedFill=total?reserved/total*100:0;
    const amount=resource.round(current),cap=resource.round(maximum);
    const reserveLabel=reserved?'保留 '+Math.ceil(reserved):'';
    orb.style.setProperty('--resource-fill',Math.min(100,fill)+'%');
    orb.style.setProperty('--resource-reserved',Math.min(100,reservedFill)+'%');
    orb.style.setProperty('--resource-shield-fill',shielded&&stats.barrierMax?Math.min(100,s.barrier/stats.barrierMax*100)+'%':'0%');
    orb.classList.toggle('shielded',shielded);
    orb.setAttribute('aria-valuemin','0');orb.setAttribute('aria-valuemax',String(resource.round(total)));
    orb.setAttribute('aria-valuenow',String(amount));
    orb.setAttribute('aria-valuetext',resource.label+' '+amount+' / '+cap+(reserveLabel?'，'+reserveLabel:''));
    text(document.getElementById('resource-'+resource.id+'-value'),amount+' / '+cap);
    const reservedMark=document.getElementById('resource-'+resource.id+'-reserved');
    if(reservedMark)reservedMark.hidden=!reserved;
    const shieldReady=s.elapsed-s.lastDamageAt>=stats.chargeDelay||stats.wickedWard&&s.rechargeStartedAt!==undefined;
    const note=resource.id==='shield'?
      (!maximum?'无护盾':current>=maximum?'已充满':shieldReady?'充能 '+stats.chargeRate.toFixed(1)+' / 秒':'充能中断'):reserveLabel;
    text(document.getElementById('resource-'+resource.id+'-note'),note);
  }
}
export function updateClaims(s){const value=bountyLabel(s);document.querySelectorAll('[data-claim-count]').forEach(el=>text(el,value));}
