import {scenery} from './scenery.mjs';
import {hero,fire,sparks,summonArt,summonAccent} from '../combat/actors.mjs';
import {foe} from '../combat/foes.mjs';
import {allyCapacity} from '../combat/allies.mjs';
import {MINION_GEM_DATA} from '../data/minion-gem-data.mjs';

const current=new WeakMap();
const summonState=new WeakMap();
const summonKeys=new WeakMap();
const sourceGems=new Map(MINION_GEM_DATA.map(gem=>[gem.id,gem]));
let nextVisualKey=1;
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const divineSentinelAuraColors={
  'physical-as-fire':'#ff9b54','physical-as-lightning':'#c9d2ff','life-regen':'#8ff4ac',
  'mana-regen':'#7fc9ff','chaos-resistance':'#bfe579','reduced-curse-effect':'#dda7fa'
};
export function landscape(s){
  const zone=sceneId(s);
  return `<div class="stage" aria-hidden="true" data-location="${zone}">
    ${scenery(zone)}${sparks}
    <div class="stage-floor">
      <div class="summon-party" aria-hidden="true"></div>
      <div class="fighter player" id="player-art"><span class="actor-ring"></span>${hero(s.classId,s.equipment.weapon?.weaponType)}<i class="battle-ward"></i></div>
      <div class="fighter rival" id="rival-art"></div>
      ${fire}<div class="skill-trace"></div><div class="contact"></div><div class="damage-float-layer" aria-hidden="true"></div>
    </div>
  </div>`;
}
export function sceneId(s){return s.activeMap?.item.layout??({forge:7,safe:9,abyss:10}[s.expedition.run?.route]??s.zoneId);}
const effectColors={火焰:'#ff9043',闪电:'#c2bdff',冰霜:'#90ebff',混沌:'#bdff74',召唤:'#e2a1ff'};
const liveAnimations=new WeakMap();
function trackAnimation(node,animation){
  const arena=node.closest('.stage');
  if(!arena)return animation;
  const animations=liveAnimations.get(arena)??liveAnimations.set(arena,new Set()).get(arena);
  animations.add(animation);
  const done=()=>animations.delete(animation);
  animation.addEventListener?.('finish',done,{once:true});
  animation.addEventListener?.('cancel',done,{once:true});
  return animation;
}
export function clearStageAnimations(arena=document.querySelector('.stage')){
  if(!arena)return;
  const animations=liveAnimations.get(arena);
  if(animations){for(const animation of animations)animation.cancel();animations.clear();}
  liveAnimations.delete(arena);
  current.delete(arena);summonState.delete(arena);
}
function play(node,frames,duration=300,delay=0){
  if(!node)return;
  node._strikeAnimation?.cancel();
  node._strikeAnimation=trackAnimation(node,node.animate(frames,{duration,delay,easing:'cubic-bezier(.15,.65,.32,1)',id:'strike'}));
}
// 伤害数字独立飘字（2026-12-30 用户拍板）：每个数字一个元素，
// 朝上飘 1.66s 淡化消失，互不覆盖；横向按序号错位防重叠。
export const DAMAGE_FLOAT_MS=1660;
const dotLabels={chaos:'混沌持续',fire:'火焰持续',poison:'毒持续',bleed:'流血持续',cold:'冰霜持续',lightning:'闪电持续',physical:'物理持续'};
const floatPools=new WeakMap();
export const DAMAGE_FLOAT_LIMIT=48;
function spawnFloat(layer,content,{cls='',left=60,seq=0,html=false}={}){
  if(!layer)return;
  const pool=floatPools.get(layer)??floatPools.set(layer,[]).get(layer);
  while(layer.children.length>=DAMAGE_FLOAT_LIMIT){
    const oldest=layer.firstElementChild;
    oldest._floatAnimation?.cancel();oldest.remove();
    if(pool.length<16)pool.push(oldest);
  }
  const node=pool.pop()||document.createElement('b');
  node.className='float-num '+cls;
  if(html)node.innerHTML=content;else node.textContent=content;
  const jitter=((seq*37)%17-8)*0.9;
  node.style.left=(left+jitter)+'%';
  node.style.bottom=`calc(var(--foot) + var(--actor)*.87 + ${(seq*13)%5*4}px)`;
  layer.append(node);
  const animation=trackAnimation(node,node.animate([
    {opacity:0,transform:'translate(-50%, 8px) scale(.72)'},
    {opacity:1,transform:'translate(-50%, -6px) scale(1.12)',offset:.1},
    {opacity:1,transform:'translate(-50%, -38px) scale(1)',offset:.62},
    {opacity:0,transform:'translate(-50%, -68px) scale(.96)'},
  ],{duration:DAMAGE_FLOAT_MS,easing:'cubic-bezier(.15,.65,.32,1)'}));
  node._floatAnimation=animation;
  animation.onfinish=()=>{
    if(node._floatAnimation!==animation)return;
    node._floatAnimation=null;node.remove();if(pool.length<16)pool.push(node);
  };
}
function spawnDamageEvent(layer,event){
  const amount=Math.round(event.amount).toLocaleString('zh-CN');
  if(event.kind==='ally')
    spawnFloat(layer,amount,{cls:'ally-damage-num'+(event.crit?' critical':''),left:50,seq:event.seq});
  else if(event.kind==='dot')
    spawnFloat(layer,`${dotLabels[event.category]||'持续'} ${amount}`,
      {cls:`dot-num dot-${event.category||'chaos'}`,left:60,seq:event.seq});
  else
    spawnFloat(layer,`${event.crit?'暴击 ':''}${amount}`,
      {cls:'direct-num'+(event.crit?' critical':''),left:60,seq:event.seq});
}
function animateMinionExplosion(rival){
  const burst=document.createElement('i');burst.className='minion-explosion';rival.append(burst);
  const animation=trackAnimation(burst,burst.animate([
    {opacity:0,transform:'scale(.12)'},
    {opacity:1,transform:'scale(.82)',offset:.24},
    {opacity:0,transform:'scale(1.65)'},
  ],{duration:460,easing:'cubic-bezier(.15,.65,.32,1)'}));
  animation.onfinish=()=>burst.remove();
}
function summonSource(s,stats){
  const id=s.allies?.sourceSkillId||s.skillId;
  return sourceGems.get(id)||sourceGems.get(stats.minionSpec?.gemId)||
    (id==='summon'?sourceGems.get('summon-skeletons'):null);
}
function summonKind(s,unit,source){
  if(s.allies.mode==='totem')return 'totem';
  const actor=String(unit.actor||'').toLowerCase();
  if(actor.includes('skeletonarcher'))return 'skeleton-archer';
  if(actor.includes('skeletoncaster'))return 'skeleton-mage';
  const declared=String(unit.kind||source?.kind||'').toLowerCase();
  const aliases={warrior:'skeleton',mage:'skeleton-mage',srs:'raging-spirit','skeleton-warrior':'skeleton'};
  if(declared)return aliases[declared]||declared;
  return unit===s.allies.units.at(-1)?'skeleton-mage':'skeleton';
}
function summonKey(unit){
  if(unit.id!==undefined&&unit.id!==null)return String(unit.id);
  if(!summonKeys.has(unit))summonKeys.set(unit,'visual-'+nextVisualKey++);
  return summonKeys.get(unit);
}
function summonPosition(slot,count,mobile,travel){
  const columns=Math.min(count,count>12?(mobile?7:10):count>6?Math.ceil(count/2):count);
  const rows=Math.ceil(count/Math.max(1,columns));
  const row=Math.floor(slot/Math.max(1,columns));
  const rowCount=Math.min(columns,count-row*columns);
  const span=count>12?44:count>6?33:Math.min(mobile?36:34,(count-1)*(mobile?15:11));
  const column=slot%Math.max(1,columns);
  const x=49+(rowCount>1?(column/(rowCount-1)-.5)*span:0)+(row%2?1.6:0)-Math.min(5,travel*8);
  return {x,row:rows-row-1,depth:row};
}
function setSummonAppearance(node,kind,variant,family,actor){
  node.className='summon-unit summon-'+kind;
  node.classList.toggle('summon-small',['raging-spirit','skitterbot','holy-relic','holy-armament'].includes(kind));
  node.classList.toggle('summon-large',['golem','animated-guardian','reaper','zombie','agony-crawler'].includes(kind));
  node.dataset.kind=kind;node.dataset.variant=variant;node.dataset.family=family;node.dataset.actor=actor;
  node.querySelector('.summon-art').outerHTML=summonArt(kind,variant,family,actor);
}
function newSummonNode(kind,key,variant,family,actor){
  const node=document.createElement('div');
  node.dataset.unit=key;
  node.innerHTML=summonArt(kind,variant,family,actor)+'<i class="summon-aura" aria-hidden="true"></i><i class="summon-health"><b></b></i><i class="summon-charge"></i><i class="summon-bolt"></i><small class="summon-time"></small>';
  setSummonAppearance(node,kind,variant,family,actor);
  return node;
}
function retireSummon(node,ready,died){
  if(!ready){node.remove();return;}
  if(node.classList.contains('vanishing'))return;
  node.classList.add('vanishing',died?'summon-death':'summon-despawn');
  const motion=trackAnimation(node,node.animate(died?[
    {opacity:1,transform:'translate(-50%, 0)'},
    {opacity:0,transform:'translate(-42%, 13px) rotate(18deg) scale(.7)'}
  ]:[
    {opacity:1,filter:'brightness(1)'},
    {opacity:0,filter:'brightness(1.8) blur(4px)'}
  ],{duration:died?380:300,easing:'ease-in',fill:'forwards',id:'summon-leave'}));
  motion.onfinish=()=>node.remove();
}
function rangedSummon(node,unit){
  return ['ranged','spell'].includes(unit.attackMode)||['skeleton-archer','skeleton-mage','bow-clone','spectre','totem','holy-relic'].includes(node.dataset.kind);
}
function summonAttack(node,unit,distance){
  const ranged=rangedSummon(node,unit);
  const impact=['slamming','falling','meteor','shattering','eviscerating'].includes(node.dataset.variant);
  const art=node.querySelector('.summon-art');
  const glow='drop-shadow(0 0 9px var(--summon-glow))';
  const frames=ranged?[
    {filter:'brightness(1)',transform:'translateY(0) scale(1)'},
    {filter:'brightness(1.8) '+glow,transform:'translateY(-8%) scale(1.13)',offset:.3},
    {filter:'brightness(1.4) '+glow,transform:'translateY(-3%) scale(1.08)',offset:.55},
    {filter:'brightness(1)',transform:'translateY(0) scale(1)'}
  ]:impact?[
    {filter:'brightness(1)',transform:'translateY(0) scale(1)'},
    {filter:'brightness(1.7) '+glow,transform:'translate(6%, -15%) scale(1.12)',offset:.32},
    {filter:'brightness(1.9) '+glow,transform:'translate(18%, 5%) scale(.96, 1.08)',offset:.66},
    {filter:'brightness(1)',transform:'translateY(0) scale(1)'}
  ]:[
    {filter:'brightness(1)',transform:'translateX(0) scale(1)'},
    {filter:'brightness(1.7) '+glow,transform:'translate(15%, -4%) rotate(9deg) scale(1.1)',offset:.43},
    {filter:'brightness(1.3) '+glow,transform:'translateX(19%) rotate(-3deg) scale(1.05)',offset:.68},
    {filter:'brightness(1)',transform:'translateX(0) scale(1)'}
  ];
  play(art,frames,ranged?390:impact?420:360);
  if(!ranged||distance===undefined)return;
  play(node.querySelector('.summon-bolt'),[{opacity:0,transform:'translateX(0) scaleX(.2)'},{opacity:1,offset:.12},{opacity:0,transform:'translateX('+distance+'px) scaleX(1.1)'}],330);
}
function syncSummons(arena,s,stats,ready){
  const party=arena.querySelector('.summon-party');
  const a=s.allies||{mode:'off',units:[],hits:0};
  const previous=summonState.get(arena),source=summonSource(s,stats);
  const units=(Array.isArray(a.units)?a.units:[]).filter(unit=>unit&&unit.hp>0&&(unit.ttl==null||Number(unit.ttl)>0));
  const active=a.mode!=='off';
  const requested=Number(allyCapacity(a.mode,stats));
  const capacity=active?Math.max(units.length,Number.isFinite(requested)?requested:0):0;
  // Empty parties need no layout measurements or DOM synchronization.
  if(!units.length&&!capacity&&!party.children.length){
    summonState.set(arena,{mode:a.mode,sourceSkillId:a.sourceSkillId,hits:a.hits||0,deaths:a.deaths||0,units:[]});
    return;
  }
  const mobile=units.length?arena.clientWidth<540:false;
  const actorWidth=units.length?(arena.querySelector('.player')?.getBoundingClientRect().width||100):0;
  const rowScale=units.length>12?(mobile?.27:.29):(mobile?.46:.5),desired=new Set();
  const priorByKey=new Map((previous?.units||[]).map(unit=>[unit.key,unit]));
  const nodes=new Map(Array.from(party.querySelectorAll('.summon-unit:not(.vanishing)')).map(node=>[node.dataset.unit,node]));
  const attacks=[];
  party.dataset.formation=active?a.mode:'off';
  party.dataset.count=String(units.length);
  for(let index=0;index<units.length;index++){
    const unit=units[index],kind=summonKind(s,unit,source),key=summonKey(unit),actor=String(unit.actor||'');
    const variant=String(unit.variant||source?.variant||'base'),family=unit.family||source?.sourceFamily||'';
    let node=nodes.get(key);
    if(!node){
      node=newSummonNode(kind,key,variant,family,actor);party.append(node);
      if(ready&&previous)play(node,[{opacity:0,filter:'brightness(2)',transform:'translate(-50%, 9px) scale(.72)'},{opacity:1,filter:'brightness(1)',transform:'translate(-50%, 0) scale(1)'}],300);
    }else if(node.dataset.kind!==kind||node.dataset.variant!==variant||node.dataset.family!==family||node.dataset.actor!==actor){
      setSummonAppearance(node,kind,variant,family,actor);
    }
    desired.add(key);
    node.classList.toggle('crowded',units.length>=4);
    node.classList.toggle('army',units.length>12);
    const position=summonPosition(index,Math.max(1,units.length),mobile,Number(unit.travel)||0);
    node.style.setProperty('--summon-x',position.x+'%');
    node.style.setProperty('--summon-row-offset',(position.row*actorWidth*rowScale)+'px');
    node.style.zIndex=String(position.depth+1);
    const maxHp=Math.max(1,Number(unit.maxHp)||1);
    node.querySelector('.summon-health b').style.width=Math.max(0,Math.min(100,100*unit.hp/maxHp))+'%';
    node.classList.toggle('wounded',unit.hp/maxHp<=.25);
    const interval=Number(unit.interval)||(kind==='totem'?1.5:1);
    const progress=Number.isFinite(unit.actionProgress)?unit.actionProgress:(Number(unit.timer)||0)/interval;
    node.style.setProperty('--summon-charge',Math.round(Math.max(0,Math.min(1,progress))*360)+'deg');
    const ttl=unit.ttl==null?null:Math.max(0,Number(unit.ttl));
    const cooldown=Number(unit.cooldown)||Math.max(0,interval-(Number(unit.timer)||0));
    node.dataset.action=unit.action||(unit.travel>0?'move':'attack');
    node.dataset.cooldown=cooldown.toFixed(2);
    node.querySelector('.summon-time').textContent=ttl===null?'':(ttl<10?ttl.toFixed(1):Math.ceil(ttl))+'s';
    node.classList.toggle('expiring',ttl!==null&&ttl<=3);
    const glow=summonAccent(kind,variant,family,actor);
    node.style.setProperty('--summon-glow',glow);
    // Size lines (Mon'tregul's Grasp zombies, Primordial Chain golems):
    // pure size only changes the model in the original, so the render
    // scale is the real effect in this abstraction.
    const sizePct=kind==='zombie'?(stats.zombieSizePct||0)
      :kind==='golem'?(stats.golemSizePct||0):0;
    node.style.setProperty('--summon-size',String(1+sizePct));
    const auraColor=divineSentinelAuraColors[unit.divineSentinelAura];
    if(auraColor){node.dataset.aura=unit.divineSentinelAura;node.style.setProperty('--summon-aura-color',auraColor);}
    else{delete node.dataset.aura;node.style.removeProperty('--summon-aura-color');}
    const before=priorByKey.get(key);
    const attackAt=Number(unit.lastAttackAt);
    const attacked=unit.lastAttackAt!=null&&attackAt!==before?.lastAttackAt&&
      s.elapsed>=attackAt&&s.elapsed-attackAt<=.5;
    if(ready&&previous&&attacked)attacks.push({node,unit});
  }
  for(const node of party.querySelectorAll('.summon-unit')){
    if(desired.has(node.dataset.unit))continue;
    const old=priorByKey.get(node.dataset.unit);
    const died=old&&Number(a.deaths)>Number(previous?.deaths||0)&&a.mode===previous?.mode&&a.sourceSkillId===previous?.sourceSkillId;
    retireSummon(node,ready,died);
  }
  const missing=Math.max(0,capacity-units.length);
  let vacancy=party.querySelector('.summon-vacancy');
  if(missing){
    if(!vacancy){vacancy=document.createElement('div');vacancy.className='summon-vacancy';vacancy.innerHTML='<i></i><small></small>';party.append(vacancy);}
    const remaining=a.mode==='minion'?Math.max(0,Number(a.castReadyAt||0)-s.elapsed):Math.max(0,Number(a.ready||0)-s.elapsed);
    vacancy.style.setProperty('--summon-x',(units.length?42:49)+'%');
    const unavailable=a.mode==='minion'&&(stats.gemLayout?.mainActive===false||stats.minionReservationActive===false);
    vacancy.querySelector('small').textContent=unavailable?'召唤暂停':remaining>0?'补召 '+remaining.toFixed(1)+'s':missing>1?'待召唤 ×'+missing:'待召唤';
    vacancy.classList.toggle('waiting',remaining>0||unavailable);
    vacancy.classList.toggle('unavailable',unavailable);
  }else vacancy?.remove();
  // Read all projectile geometry together, then start animations. Reading
  // after every individual attack forced repeated style/layout flushes.
  const rangedAttacks=attacks.filter(({node,unit})=>rangedSummon(node,unit));
  if(rangedAttacks.length){
    const target=arena.querySelector('.rival').getBoundingClientRect();
    for(const attack of rangedAttacks){
      const bounds=attack.node.getBoundingClientRect();
      attack.distance=Math.max(12,target.left+target.width*.35-bounds.right);
    }
  }
  for(const {node,unit,distance} of attacks)summonAttack(node,unit,distance);
  summonState.set(arena,{mode:a.mode,sourceSkillId:a.sourceSkillId,hits:a.hits||0,deaths:a.deaths||0,units:units.map(unit=>({key:summonKey(unit),lastAttackAt:unit.lastAttackAt==null?null:Number(unit.lastAttackAt),ttl:unit.ttl==null?null:Number(unit.ttl)}))});
}
export function updateStage(s,t,stats=t){
  const arena=document.querySelector('.stage');if(!arena)return;
  const el=q=>arena.querySelector(q),e=s.enemy,player=el('.player'),rival=el('.rival');
  const prev=current.get(arena),wound=s.lastWound,allyHit=s.lastAllyHit||s.allies?.lastAllyHit;
  const art=e&&`${e.name}:${e.isBoss}`;
  const ready=!reduced.matches&&s.running&&!document.hidden;
  const recent=event=>event&&s.elapsed>=event.at&&s.elapsed-event.at<=.5;
  const float=s.damageFloat,fresh=recent(float)&&prev&&float.at!==prev.hit;
  const playerAction=s.lastPlayerAction,enemyAction=s.lastEnemyAction;
  const playerActed=recent(playerAction)&&prev&&playerAction.seq!==prev.playerActionSeq;
  const enemyActed=recent(enemyAction)&&prev&&enemyAction.seq!==prev.enemyActionSeq&&enemyAction.enemy===e;
  const struck=recent(wound)&&prev&&prev.wound!==wound.at;
  const allyHitAt=Number(allyHit?.at??allyHit?.time);
  const allyEventKey=allyHit?`${allyHit.id||''}:${allyHitAt}:${allyHit.event||''}:${allyHit.actionId||''}`:null;
  const allyStruck=allyHit&&prev&&s.allies?.hits!==prev.allyHits&&Number.isFinite(allyHitAt)&&s.elapsed-allyHitAt<=.5;
  const allyExplosion=allyHit?.event==='death'&&/^DarkMarionetteExplode(?:Perfect)?$/.test(allyHit.actionId||'')&&
    prev&&allyEventKey!==prev.allyEventKey&&Number.isFinite(allyHitAt)&&s.elapsed-allyHitAt<=.5;
  const killed=prev&&s.kills>prev.kills;
  arena.classList.toggle('motion-paused',!ready);
  arena.classList.toggle('at-rest',!e&&!s.running);arena.classList.toggle('fall',!!s.recovery);
  player.classList.toggle('guarded',!!t.ward.remaining);player.classList.toggle('burning',!!t.flare.remaining);
  player.style.setProperty('--character-size',String(1+(stats.characterSizePct||0)));
  rival.classList.toggle('winding',t.heavy&&s.running);rival.classList.toggle('breach',!!t.exposed);
  if(e&&art!==prev?.art){
    rival.innerHTML=foe(sceneId(s),e.name,e.isBoss);rival.classList.toggle('boss',e.isBoss);
    if(ready&&prev)play(rival,[{transform:'translateX(15%)',opacity:.15},{transform:'none',opacity:1}],230);
  }
  if(!e&&(!killed||!ready))rival.replaceChildren();
  if(ready&&playerActed){
    const tags=playerAction.tags,range=tags.includes('投射物')||tags.includes('法术');
    const duration=Math.min(310,Math.max(90,(Number(playerAction.interval)||.4)*900));
    el('.stage-floor').style.setProperty('--effect-color',t.flare.remaining?'#ff9043':effectColors[tags.find(k=>Object.hasOwn(effectColors,k))]||'#ffeaab');
    play(player,[{transform:'translateX(-3%)'},{transform:`translateX(${range?5:22}%) skewX(-5deg)`,offset:.32},{transform:'none'}],duration);
    play(el('.swing'),[{transform:'rotate(-23deg)'},{transform:'rotate(17deg)',offset:.4},{transform:'none'}],duration*.94);
    play(el('.skill-trace'),range?[{opacity:0,transform:'translateX(0) scaleX(.3)'},{opacity:1,offset:.32},{opacity:0,transform:'translateX(154%) scaleX(1.15)'}]:[{opacity:0,transform:'rotate(-20deg) scaleX(.1)'},{opacity:1,offset:.32},{opacity:0,transform:'rotate(7deg) scaleX(2.1)'}],Math.min(250,duration));
  }
  if(ready&&enemyActed)
    play(rival,[{transform:'none'},{transform:'translateX(-17%)',offset:.3},{transform:'none'}],300);
  // Impacts and numbers follow HP loss; actor movement follows real actions.
  // Periodic damage must never restart a weapon swing or a target knockback.
  const rivalArt=el('.foe-art');
  if(ready&&fresh&&float.direct>0){
    play(el('.contact'),[{opacity:1,transform:'scale(.2)'},{opacity:.92,transform:'scale(1)',offset:.22},{opacity:0,transform:'scale(1.4)'}],200,60);
    if(e&&!killed)play(rivalArt,[{transform:'translateX(6%) rotate(4deg)',filter:'brightness(2)'},{transform:'none',filter:'brightness(1)'}],180);
  }
  if(ready&&fresh&&s.damageFloatMode==='merged'){
    // 合并简化：同拍直击+持续合成一个数字（仍飘 1.66s）。
    const crit=float.critDirect>0;
    const parts=[];
    if(float.direct>0)parts.push(`<span class="direct-num">${crit?'暴击 ':''}${Math.round(float.direct).toLocaleString('zh-CN')}</span>`);
    const dotParts=float.dotParts&&Object.keys(float.dotParts).length?float.dotParts:(float.dot>0?{chaos:float.dot}:{});
    for(const [category,amount] of Object.entries(dotParts))
      if(amount>0)parts.push(`<span class="dot-num dot-${category}">${dotLabels[category]||'持续'} ${Math.round(amount).toLocaleString('zh-CN')}</span>`);
    if(float.ally>0)parts.push(`<span class="ally-damage-num">召唤 ${Math.round(float.ally).toLocaleString('zh-CN')}</span>`);
    spawnFloat(el('.damage-float-layer'),parts.join('<span class="damage-plus"> + </span>'),
      {cls:'damage-num'+(crit?' critical':''),left:60,seq:Math.round(float.at*4),html:true});
  }
  // 独立飘字：逐条消费伤害事件（含召唤），每条一个数字。
  const floatEvents=s.damageFloatEvents||[];
  const lastSeq=prev?.floatSeq??(floatEvents.at(-1)?.seq||0);
  if(ready&&prev&&s.damageFloatMode!=='merged'&&s.damageFloatMode!=='hidden')
    for(const event of floatEvents)if(event.seq>lastSeq&&recent(event))spawnDamageEvent(el('.damage-float-layer'),event);
  if(ready&&killed&&!e){
    play(rival,[{opacity:1,transform:'none'},{opacity:0,transform:'translate(18%,8%) rotate(12deg)'}],220);
    const old=rival.firstElementChild;if(old)setTimeout(()=>old.remove(),215);
  }
  if(ready&&struck&&s.damageFloatMode!=='hidden'){
    spawnFloat(el('.damage-float-layer'),wound.amount?`−${Math.ceil(wound.amount).toLocaleString('zh-CN')}`:wound.absorbed?'吸收':'格挡',{cls:'wound-num',left:39,seq:Math.round(wound.at*4)});
  }
  const summonSignature=`${s.allies?.mode||'off'}:${s.allies?.units?.length||0}:${s.allies?.hits||0}:${s.allies?.deaths||0}`;
  if(!prev||prev.summonSignature!==summonSignature||s.elapsed-(prev.summonSyncAt??-1)>=.5){
    syncSummons(arena,s,stats,ready);
    var summonSyncAt=s.elapsed;
  }else var summonSyncAt=prev.summonSyncAt;
  const allyDamage=float&&s.elapsed-float.at<=.5&&float.ally>0?float.ally:Number(allyHit?.amount??allyHit?.damage);
  if(ready&&allyExplosion){
    if(e&&!killed)animateMinionExplosion(rival);
    if(s.damageFloatMode!=='hidden')spawnFloat(el('.damage-float-layer'),'爆炸',{cls:'ally-damage-num critical',left:50,seq:Math.round(allyHitAt*4)});
  }else if(ready&&allyStruck&&allyDamage>0&&e&&!killed){
    play(rivalArt,[{filter:'brightness(1.8) drop-shadow(0 0 5px #6db9ff)',transform:'translateX(3%)'},{filter:'brightness(1)',transform:'none'}],180);
  }
  if(prev&&prev.ready!==ready)for(const animation of liveAnimations.get(arena)||[]){
    if(!ready&&animation.playState==='running')animation.pause();
    else if(ready&&animation.playState==='paused')animation.play();
  }
  current.set(arena,{art,hit:float?.at,wound:wound?.at,playerActionSeq:playerAction?.seq,enemyActionSeq:enemyAction?.seq,allyHits:s.allies?.hits,allyEventKey,kills:s.kills,floatSeq:floatEvents.at(-1)?.seq||lastSeq,ready,summonSignature,summonSyncAt});
}
