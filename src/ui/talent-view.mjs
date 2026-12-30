import {CLASSES} from '../core/data.mjs';
import {coreGlyph} from '../items/core-glyph.mjs';
import {TREE_NODES,TREE_NODE_BY_ID,TREE_BOUNDS,CLASS_START_NODES,shortestTalentRoute,talentRefundImpact,rankedTalentSearch,talentNodeRadius,talentRoad} from '../core/talent-tree.mjs';
import {getStats,passivePoints,refundCost,canRefundNode} from '../core/engine.mjs';
import {clusterSpent} from '../game/jewels.mjs';
import {pathOriginStartIds} from '../core/passive-points.mjs';
import {radiusNodeEffects,leapNodeIds} from '../game/radius-jewels.mjs';
import {escHtml as esc, formatNumber2 as num} from '../core/util.mjs';
import {TREE_NODE_NAMES_ZH} from '../data/display-names-zh.mjs';
import {ascLineZh} from '../data/asc-lines-zh.mjs';
export const treeNodeDisplayName=n=>TREE_NODE_NAMES_ZH[n.name]||n.name;

const nodes=TREE_NODE_BY_ID;
const kinds={small:'小天赋',travel:'属性通路',notable:'大天赋',keystone:'机制核心',start:'职业起点'};
const nodeType=n=>n.isJewelSocket?'珠宝插槽':kinds[n.kind];
function nodeSource(n){
  return nodeType(n);
}
function nodeDescription(n,full=false){
  const copy=`<p>${esc(n.description)}</p>`;
  const limitations=n.limitations?.length?`<p class="talent-limitation">限制：${n.limitations.map(esc).join('；')}</p>`:'';
  if(!n.unsupported?.length)return copy+limitations;
  const notice=`${n.unsupported.length} 条原版效果未生效`;
  if(!full)return `${copy}${limitations}<p class="talent-unsupported">${notice}，详见「属性变化」。</p>`;
  return `${copy}${limitations}<div class="talent-unsupported">${notice}<ul>${n.unsupported.map(line=>`<li>${esc(ascLineZh(line))}</li>`).join('')}</ul></div>`;
}
const edgeKey=(a,b)=>[a,b].sort().join('|');
const edges=TREE_NODES.flatMap(n=>n.connections.filter(id=>id>n.id).map(id=>[n,nodes.get(id)]));
const roads=edges.map(([a,b])=>({a:a.id,b:b.id,d:talentRoad(a,b),main:a.branch!==b.branch||a.kind==='travel'||b.kind==='travel'||a.connections.length>2&&b.connections.length>2}));
const crowns={
  start:`<circle class="node-crown" r="29"/><path class="node-crown" d="M0 -34 10 -24 25 -25 24 -10 34 0 24 10 25 25 10 24 0 34 -10 24 -25 25 -24 10 -34 0 -24 -10 -25 -25 -10 -24Z"/><circle class="bezel" r="27"/>`,
  keystone:`<path class="node-crown" d="M0 -29 9 -20 22 -13 22 13 9 20 0 29 -9 20 -22 13 -22 -13 -9 -20Z M-26 0 -13 -22 13 -22 26 0 13 22 -13 22Z"/><circle class="bezel" r="23"/>`,
  notable:`<circle class="node-crown" r="17"/><path class="bezel" d="M-5 -16 0 -20 5 -16 M-5 16 0 20 5 16"/>`,
  travel:`<path class="node-crown" d="M0 -11 11 0 0 11 -11 0Z"/>`,
};
// Keep SVG gradients available to node seals without adding decorative geometry.
const nodeDefinitions=`<defs>
  <radialGradient id="tree-onyx" cx="38%" cy="26%"><stop stop-color="#654a34"/><stop offset=".68" stop-color="#33271f"/><stop offset="1" stop-color="#131416"/></radialGradient>
  <linearGradient id="tree-brass" x2=".35" y2="1"><stop stop-color="#ffe4a7"/><stop offset=".42" stop-color="#b08449"/><stop offset=".72" stop-color="#78522a"/><stop offset="1" stop-color="#d1a361"/></linearGradient>
  <radialGradient id="tree-halo"><stop stop-color="#edaa4644"/><stop offset="1" stop-color="#edaa4600"/></radialGradient>
  </defs>`;

export function talentStatChanges(state,ids,remove=false){
  const selected=new Set(ids),allocated=remove?state.allocated.filter(id=>!selected.has(id)):[...state.allocated,...ids.filter(id=>!state.allocated.includes(id))];
  const before=getStats(state),after=getStats({...state,allocated});
  return [['dps','直击参考 DPS',false],['maxHp','最大生命',false],['armor','护甲',false],['energyShield','能量护盾',false],['critChance','暴击率',true],['critMulti','暴击倍率',true],['evasion','闪避率',true],['resistance','平均元素抗性',true],['regen','每秒回复',false],['interval','行动间隔（秒）',false],['accuracy','命中值',false],
    ['hitChance','命中率',true],['block','攻击格挡',true],['spellBlock','法术格挡',true],['reduction','护甲减伤',true],['barrierMax','屏障上限',false],['maxMana','最大魔力',false],['strength','力量',false],['dexterity','敏捷',false],['intelligence','智慧',false],
    ['suppression','法术压制率',true],['manaBeforeLife','魔力分担',true],
    ['chargeRate','每秒护盾充能',false],['energyShieldRechargePct','护盾充能加成',true],
    ['lifeLeechCap','每秒生命偷取上限',false],['manaLeechCap','每秒魔力偷取上限',false],
    ['lifeLeechSpeedPct','生命偷取速度加成',true],['manaLeechSpeedPct','魔力偷取速度加成',true],
    ['lifeOnKill','击杀回复生命',false],['manaOnKill','击杀回复魔力',false],
    ['fireResistance','火焰抗性',true],['coldResistance','冰霜抗性',true],['lightningResistance','闪电抗性',true],
    ['maxFireResistance','火焰抗性上限加成',true],['maxColdResistance','冰霜抗性上限加成',true],['maxLightningResistance','闪电抗性上限加成',true],
    ['physicalPct','物理伤害加成',true],['coldPct','冰霜伤害加成',true],['lightningPct','闪电伤害加成',true],['chaosPct','混沌伤害加成',true],['chaosResistance','混沌抗性',true],['areaPct','范围伤害加成',true],['dotMultiplier','持续伤害加成倍率',true],['nativeDotRate','技能持续秒伤',false],
    ['manaCost','主技能消耗',false],['manaRegen','魔力秒回',false],['manaPerHit','命中回蓝',false],['manaReservationEfficiency','技能魔力保留效率',true],['manaCap','可用魔力上限',false],
    ['attackPct','攻击伤害加成',true],['meleePct','近战伤害加成',true],['projectilePct','投射物伤害加成',true],['minionPct','召唤伤害加成',true],['firePct','火焰伤害加成',true],['dotPct','持续伤害加成',true],['poisonPct','中毒伤害加成',true],['ignitePct','点燃伤害加成',true],['bleedPct','流血伤害加成',true],['flaskPct','生命药剂回复加成',true],['lifeOnHit','攻击命中回复',false],['stunDuration','晕眩时长加成',true],['stunRecovery','晕眩恢复加成',true],['stunThresholdReduction','敌人晕眩门槛降低',true]].flatMap(([key,label,ratio])=>{
    const delta=after[key]-before[key];
    return !Number.isFinite(delta)||Math.abs(delta)<.0001?[]:[{key,label,before:before[key],after:after[key],delta,ratio,good:key==='interval'||key==='manaCost'?delta<0:delta>0}];
  });
}

// Clicking a node never allocates a whole route (that is PoB behaviour, not
// the game's): a distant node becomes a planned endpoint, an adjacent node
// stages exactly one point, and staged points apply on confirm. Planning
// chains: the next target's route continues from the nearest planned
// endpoint instead of restarting from the allocated frontier, otherwise a
// multi-target plan can never be built up segment by segment.
export function talentClickOutcome({active,staged,planned,routeLength,availablePoints,removable}){
  if(staged)return removable?'unstage':'select';
  if(active||planned)return 'select';
  if(routeLength===1&&availablePoints>0)return 'stage';
  return 'plan';
}
// Shortest continuation segment to target from the nearest planned endpoint.
// `already` holds allocated/staged/planned nodes: they cost no new points,
// so segments are compared by how many new nodes they add.
export function planSegmentFromEndpoints(endpoints,classId,target,already=new Set()){
  let best=null;
  for(const origin of endpoints){
    if(origin===target)return {origin,segment:[],newNodes:[]};
    const segment=shortestTalentRoute([origin],classId,target);
    if(!segment.length)continue;
    const fresh=segment.filter(id=>!already.has(id));
    if(!best||fresh.length<best.newNodes.length)best={origin,segment,newNodes:fresh};
  }
  return best;
}
export function canUnstageTalent(allocated,staged,id){
  const rest=staged.filter(x=>x!==id),reached=new Set(allocated),pending=new Set(rest);
  let grew=true;
  while(grew){grew=false;for(const x of [...pending])if(nodes.get(x)?.connections.some(n=>reached.has(n))){reached.add(x);pending.delete(x);grew=true;}}
  return pending.size===0;
}

// Self-contained view. Only committed actions leave this module; camera/search/
// hover/trace are transient, never serialized into the player's save.
export function createTalentView({getState,act,icon,openModal,toast}){
  let selected=null,hover=null,query='',trace=[],camera=null,owner=null,controller=null,root=null,svg=null,tooltip=null,drag=null;
  let expanded=false,suppressClick=false,pointers=new Map(),pinch=null;
  let steps=[],planSegments=[];
  const markers=new Map(),links=new Map();
  let matches=[],shown=0;
  const planned=()=>steps;
  const frontier=()=>[...state().allocated,...planned()];
  const state=()=>getState();
  const nodeId=()=>hover||selected||CLASS_START_NODES[state().classId];
  // Planned route nodes still costing points (not allocated, not staged).
  const planNodes=()=>{const done=new Set(frontier());return [...new Set(planSegments.flat())].filter(id=>!done.has(id));};
  const planEndpoints=()=>planSegments.map(segment=>segment.at(-1)).filter(Boolean);
  function reset(){selected=null;hover=null;query='';trace=[];camera=null;expanded=false;owner=null;steps=[];planSegments=[];}
  function destroy(){controller?.abort();controller=null;tooltip?.remove();tooltip=null;hover=null;pointers.clear();markers.clear();links.clear();drag=null;pinch=null;root=null;svg=null;}
  // Route shown for a target: existing planned segments plus the shortest
  // continuation from the nearest planned endpoint (or, with no plan yet,
  // from the allocated/staged frontier). `stageLength` stays the distance
  // from allocated/staged nodes, because only those can stage a point.
  function planPreviewFor(id){
    const s=state(),done=new Set(frontier()),existing=planNodes();
    const stageLength=leapNodeIds(s).has(id)?1:shortestTalentRoute(frontier(),s.classId,id,pathOriginStartIds(s)).length;
    if(trace.length){
      const segment=trace.includes(id)?[]:planSegmentFromEndpoints([trace.at(-1)],s.classId,id,new Set([...done,...trace]))?.segment||[];
      const route=[...new Set([...trace,...segment])].filter(x=>!done.has(x));
      return {route,segment,origin:trace.at(-1),stageLength,inPlan:trace.includes(id),planCount:route.length};
    }
    if(!planSegments.length||!existing.length){
      const segment=leapNodeIds(s).has(id)?[id]:shortestTalentRoute(frontier(),s.classId,id,pathOriginStartIds(s));
      return {route:segment.filter(x=>!done.has(x)),segment,origin:null,stageLength,inPlan:false,planCount:0};
    }
    const already=new Set([...done,...existing]);
    const next=existing.includes(id)?null:planSegmentFromEndpoints(planEndpoints(),s.classId,id,already);
    const segment=next?.segment||[];
    const route=[...new Set([...existing,...segment])].filter(x=>!done.has(x));
    return {route,segment,origin:next?.origin||null,stageLength,inPlan:existing.includes(id),planCount:existing.length};
  }
  function render(){
    const s=state();if(owner!==s.classId){reset();owner=s.classId;}
    if(!selected)selected=CLASS_START_NODES[s.classId];
    const allocated=new Set(s.allocated);
    const lines=nodeDefinitions+roads.map(({a,b,d,main})=>`<path d="${d}" class="tree-connection ${main?'artery':''} ${allocated.has(a)&&allocated.has(b)?'active':''}" data-a="${a}" data-b="${b}"/>`).join('');
    const labels=CLASSES.map(c=>{const n=nodes.get(CLASS_START_NODES[c.id]);return `<text x="${n.x}" y="${n.y+50}" class="tree-label" style="--branch-color:${c.color}">${c.name}</text>`;}).join('');
    const marks=TREE_NODES.map(n=>{
      const r=talentNodeRadius(n),active=allocated.has(n.id);
      const glyph=n.kind==='start'?clsFor(n.branch).icon:n.isJewelSocket?'gem':n.icon;
      const seal=n.kind==='start'||n.kind==='keystone',hit=r+(seal?10:5);
      const badge=seal||n.kind==='notable'?`<svg class="node-glyph" x="${-r*.7}" y="${-r*.7}" width="${r*1.4}" height="${r*1.4}" viewBox="0 0 24 24" aria-hidden="true">${n.kind==='keystone'&&n.effect?coreGlyph(n.effect)||icon(glyph):icon(glyph)}</svg>`:'';
      return `<g class="tree-node ${n.kind} ${n.isJewelSocket?'socket':''} ${active?'allocated':''} ${!active&&n.connections.some(id=>allocated.has(id))?'available':''}" style="--branch-color:${clsFor(n.branch).color}" data-id="${n.id}" data-kind="${n.kind}" role="button" tabindex="${n.id===selected?0:-1}" aria-label="${esc(treeNodeDisplayName(n))} · ${esc(nodeSource(n))} · ${active?'已点亮 · ':''}${esc(n.description)}" aria-pressed="${active}" transform="translate(${n.x} ${n.y})">
        ${seal||active?`<circle class="node-halo" r="${r*2.7}"/>`:''}<circle class="node-hit" r="${hit}"/>
        ${crowns[n.kind]||''}<circle class="node-frame" r="${r}"/>${badge}</g>`;
    }).join('');
    return `<section class="panel tree-panel pob-tree ${expanded?'tree-expanded':''}" aria-label="天赋规划"><div class="tree-overlay-bar"><div class="tree-tools-left"><b class="tree-point-count">${icon('spark')}${passivePoints(s)}<small>点</small></b><span class="tree-entry-actions"></span></div><div class="talent-route-tools"><label for="talent-search"><span class="sr-only">搜索天赋名称、效果、英文名或编号</span><input id="talent-search" type="search" autocomplete="off" placeholder="搜名称 / 效果" value="${esc(query)}" aria-controls="talent-results"/></label><span id="talent-search-count" aria-live="polite"></span><div class="talent-results" id="talent-results" hidden></div></div><div class="tree-actions"><div class="tree-map-controls"><button class="btn small" data-talent="zoom-out" aria-label="缩小星图">−</button><output id="tree-zoom-value">100%</output><button class="btn small" data-talent="zoom-in" aria-label="放大星图">＋</button></div><button class="btn small" data-talent="home" aria-label="回到起点" data-tip="起点">${icon('crosshair')}</button><button class="btn small" data-talent="fit">全图</button><button class="btn small" data-talent="expand" aria-pressed="${expanded}">${expanded?'收起':'展开'}</button><button class="btn small" data-action="refund" ${refundCost(s)?'':'disabled'}>全部返还</button></div></div><div class="tree-viewport" id="tree-viewport"><svg xmlns="http://www.w3.org/2000/svg" id="tree-svg" class="tree-svg" viewBox="${TREE_BOUNDS.minX} ${TREE_BOUNDS.minY} ${TREE_BOUNDS.maxX-TREE_BOUNDS.minX} ${TREE_BOUNDS.maxY-TREE_BOUNDS.minY}" role="group" tabindex="0" aria-label="天赋树：拖动平移，滚轮缩放；点远节点定规划终点，路线从最近规划终点接着算，相邻节点逐点暂存，确认后生效"><g class="tree-lines">${lines}</g><g>${labels}</g><g class="tree-nodes">${marks}</g></svg><div class="tree-legend"><span><i class="socket"></i>珠宝</span><span><i></i>小点</span><span><i class="notable"></i>大点</span><span><i class="keystone"></i>核心</span><span class="tree-legend-counts">已分配 ${refundCost(s)} · 星团 ${clusterSpent(s)} · 后悔石 ${s.currency.regret}</span></div></div><div class="talent-route-summary" id="talent-route-summary" aria-live="polite"></div><div class="tree-selection" id="tree-selection"></div><div class="tree-help"><span>拖动 · 滚轮/双指缩放 · 点远节点定终点 · 路线接着算 · 相邻逐点加 · 确认生效</span></div></section>`;
  }
  function clsFor(id){return CLASSES.find(c=>c.id===id);}
  function mount(){
    controller=new AbortController();root=document.querySelector('.pob-tree');svg=root?.querySelector('#tree-svg');if(!svg)return;
    const signal=controller.signal;
    for(const el of svg.querySelectorAll('.tree-node'))markers.set(el.dataset.id,el);
    for(const el of svg.querySelectorAll('.tree-connection'))links.set(edgeKey(el.dataset.a,el.dataset.b),el);
    root.querySelector('[data-action="refund"]').disabled=steps.length>0||!refundCost(state());
    root.querySelector('#talent-route-summary').insertAdjacentHTML('beforebegin','<div class="talent-draft" hidden></div>');
    const listen=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal});
    root.classList.toggle('is-touch',matchMedia('(pointer:coarse)').matches);
    listen(root,'pointerdown',e=>root.classList.toggle('is-touch',e.pointerType==='touch'));
    tooltip=document.createElement('div');tooltip.id='talent-tooltip';tooltip.className='talent-tooltip';tooltip.role='tooltip';tooltip.hidden=true;document.body.append(tooltip);
    if(!camera)focusStart();
    applyCamera();search(false);refresh();
    listen(root,'input',e=>{if(e.target.id==='talent-search'){query=e.target.value;search();}});
    listen(root,'focusin',e=>{if(e.target.id==='talent-search'&&query)search();});
    const results=root.querySelector('#talent-results');
    listen(results,'scroll',()=>{
      if(results.scrollHeight-results.clientHeight-results.scrollTop<180)appendResults(results);
    });
    listen(document,'pointerdown',e=>{
      if(!e.target.closest('.talent-route-tools'))results.hidden=true;
    });
    listen(root,'click',e=>{
      const control=e.target.closest('[data-talent]');if(control){e.stopPropagation();command(control.dataset.talent,control.dataset.id);return;}
      const n=e.target.closest('.tree-node');if(!n)return;e.stopPropagation();
      if(suppressClick){suppressClick=false;return;}
      selected=n.dataset.id;hover=null;
      commit(selected);
    });
    listen(root,'pointerover',e=>{const n=e.target.closest('.tree-node');if(!n||n.contains(e.relatedTarget)||drag?.moved||e.pointerType==='touch')return;hover=n.dataset.id;if(e.shiftKey)extendTrace(hover);refresh();showTip(n,e);});
    listen(root,'pointerout',e=>{const n=e.target.closest('.tree-node');if(!n||n.contains(e.relatedTarget))return;hover=null;if(tooltip)tooltip.hidden=true;refresh();});
    listen(root,'focusin',e=>{const n=e.target.closest('.tree-node');if(!n)return;selected=n.dataset.id;refresh();if(n.matches(':focus-visible'))showTip(n);});
    listen(root,'focusout',e=>{if(e.target.closest('.tree-node')&&tooltip)tooltip.hidden=true;});
    listen(root,'keydown',keydown);
    listen(document,'keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='Escape'){trace=[];hover=null;tooltip.hidden=true;if(expanded)command('expand');refresh();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();root.querySelector('#talent-search').focus();}});
    listen(document,'keyup',e=>{if(e.key==='Shift'&&trace.length){trace=[];refresh();}});
    listen(window,'blur',()=>{trace=[];hover=null;tooltip.hidden=true;refresh();});
    listen(svg,'wheel',e=>{e.preventDefault();zoom(Math.exp(-Math.sign(e.deltaY)*.15*(e.shiftKey?2:1)),e.clientX,e.clientY);},{passive:false});
    listen(svg,'pointerdown',e=>{
      if(e.button!==0)return;if(!pointers.size)suppressClick=false;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={distance:Math.hypot(a.x-b.x,a.y-b.y)};suppressClick=true;}
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    });
    listen(window,'pointermove',e=>{
      if(!pointers.has(e.pointerId))return;
      const previous=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pointers.size===2&&pinch){const [a,b]=[...pointers.values()],distance=Math.hypot(a.x-b.x,a.y-b.y);zoom(distance/Math.max(1,pinch.distance),(a.x+b.x)/2,(a.y+b.y)/2);pinch.distance=distance;return;}
      if(!drag||drag.id!==e.pointerId)return;
      if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
      if(!drag.moved){drag.moved=true;svg.setPointerCapture(e.pointerId);root.classList.add('is-dragging');}
      const rect=svg.getBoundingClientRect();camera.fit=false;camera.x-=(e.clientX-previous.x)*camera.w/rect.width;camera.y-=(e.clientY-previous.y)*camera.w/rect.width;applyCamera();tooltip.hidden=true;
    });
    const release=e=>{pointers.delete(e.pointerId);if(pointers.size<2)pinch=null;if(drag?.id===e.pointerId){if(drag.moved)suppressClick=true;drag=null;root.classList.remove('is-dragging');}if(e.type==='pointercancel')suppressClick=true;};
    listen(window,'pointerup',release);listen(window,'pointercancel',release);
    listen(window,'resize',()=>applyCamera());
  }
  function fitWidth(rect){return Math.max(TREE_BOUNDS.maxX-TREE_BOUNDS.minX,(TREE_BOUNDS.maxY-TREE_BOUNDS.minY)*rect.width/Math.max(rect.height,1));}
  function focusStart(){
    const n=nodes.get(CLASS_START_NODES[state().classId]);
    const area=[n,...n.connections.map(id=>nodes.get(id))];
    const xs=area.map(node=>node.x),ys=area.map(node=>node.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const scale=Math.min(svg.clientWidth<650?1.04:.76,
      svg.clientWidth/(right-left+104),svg.clientHeight/(bottom-top+145));
    camera={x:(left+right)/2,y:(top+bottom)/2+20,w:svg.clientWidth/scale};
  }
  function applyCamera(){
    if(!svg||!camera)return;
    const rect=svg.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    if(camera.fit){
      camera.w=fitWidth(rect);
      camera.x=(TREE_BOUNDS.minX+TREE_BOUNDS.maxX)/2;
      camera.y=(TREE_BOUNDS.minY+TREE_BOUNDS.maxY)/2;
    }else if(camera.viewportWidth)camera.w*=rect.width/camera.viewportWidth;
    camera.viewportWidth=rect.width;
    camera.x=Math.max(TREE_BOUNDS.minX-200,Math.min(TREE_BOUNDS.maxX+200,camera.x));camera.y=Math.max(TREE_BOUNDS.minY-200,Math.min(TREE_BOUNDS.maxY+200,camera.y));
    const height=camera.w*rect.height/rect.width,scale=rect.width/camera.w;
    svg.setAttribute('viewBox',`${camera.x-camera.w/2} ${camera.y-height/2} ${camera.w} ${height}`);
    svg.dataset.detail=scale<.42?'atlas':scale<.79?'roads':'near';
    const output=root.querySelector('#tree-zoom-value');if(output)output.textContent=`${Math.round(scale*100)}%`;
  }
  function zoom(factor,x,y){
    if(!svg||!Number.isFinite(factor))return;const rect=svg.getBoundingClientRect(),old=camera.w,w=Math.max(rect.width/3,Math.min(fitWidth(rect),old/factor)),px=((x??rect.x+rect.width/2)-rect.x)/rect.width-.5,py=((y??rect.y+rect.height/2)-rect.y)/rect.width-rect.height/rect.width/2;
    camera.fit=w===fitWidth(rect);
    camera.x+=px*(old-w);camera.y+=py*(old-w);camera.w=w;applyCamera();if(tooltip)tooltip.hidden=true;
  }
  function center(id,radius=0){
    const n=nodes.get(id);
    if(!n)return;
    const width=svg.clientWidth;
    let w=Math.min(camera?.w||Infinity,width/1.16);
    if(radius>0){
      // Keep the whole jewel range between the preview strip and map controls.
      const diameter=2*(radius+16);
      const usableHeight=Math.max(1,svg.clientHeight-160);
      w=Math.max(w,diameter,diameter*width/usableHeight);
    }
    camera={x:n.x,y:n.y,w};
    applyCamera();
  }
  function search(show=true){
    matches=rankedTalentSearch(query,[...frontier(),...planNodes()],pathOriginStartIds(state()));
    shown=0;
    root.classList.toggle('is-searching',!!query.trim());
    for(const el of svg.querySelectorAll('.search-match'))el.classList.remove('search-match');
    for(const n of matches)markers.get(n.id).classList.add('search-match');
    root.querySelector('#talent-search-count').textContent=query.trim()?`${matches.length}`:'';
    const results=root.querySelector('#talent-results');results.hidden=!show||!query.trim();
    results.replaceChildren();
    if(results.hidden)return;
    if(matches.length)appendResults(results);
    else results.innerHTML='<span class="muted">无匹配</span>';
  }
  function appendResults(results){
    const batch=matches.slice(shown,shown+40);
    if(!batch.length)return;
    shown+=batch.length;
    results.insertAdjacentHTML('beforeend',batch.map(n=>{
      const cost=n.cost?`${n.cost} 点`:state().allocated.includes(n.id)?'已点亮':steps.includes(n.id)?'待确认':'规划中';
      const source=nodeType(n);
      return `<button class="talent-result" data-talent="target" data-id="${n.id}">${icon(n.isJewelSocket?'gem':n.icon)}<span><b>${esc(treeNodeDisplayName(n))} <small>${esc(source)}</small></b><small>${esc(n.description)}</small></span><small>${cost}</small></button>`;
    }).join(''));
  }
  function extendTrace(id){
    if(frontier().includes(id)){trace=[];return;}
    if(!trace.length){
      // Start描线 from the nearest planned endpoint when a plan exists.
      trace=planNodes().length
        ?planSegmentFromEndpoints(planEndpoints(),state().classId,id,new Set([...frontier(),...planNodes()]))?.segment||[]
        :shortestTalentRoute(frontier(),state().classId,id,pathOriginStartIds(state()));
      return;
    }
    const at=trace.indexOf(id);if(at>=0){trace=trace.slice(0,at+1);return;}
    // Continue from the trace endpoint: append the shortest segment to the
    // hovered node instead of requiring node-by-node hovering.
    const next=planSegmentFromEndpoints([trace.at(-1)],state().classId,id,new Set([...frontier(),...trace]));
    if(next)trace=[...trace,...next.segment.filter(x=>!trace.includes(x))];
  }
  function preview(id){
    const s=state(),node=nodes.get(id),active=s.allocated.includes(id),staged=steps.includes(id);
    const plan=active||staged?{route:planNodes(),segment:[],origin:null,stageLength:0,inPlan:false,planCount:planNodes().length}:planPreviewFor(id);
    const impact=active?talentRefundImpact(s.allocated,s.classId,id,pathOriginStartIds(s)):[];
    const fx=radiusNodeEffects(s).get(id);
    return {s,node:fx?.note?{...node,description:`${node.description}（${fx.note}）`}:node,active,staged,...plan,impact,start:id===CLASS_START_NODES[s.classId],canStage:plan.stageLength===1&&steps.length<passivePoints(s)};
  }
  function summary(p){
    if(p.staged)return `待确认 ${steps.length} 点 · 点「确认加点」生效`;
    if(p.start)return '起点 · 共 123 点';
    if(p.active)return p.impact.length>1?`断开 ${p.impact.length-1} 个 · 先返末端`:`返还 1 点 · 1 后悔石（持有 ${p.s.currency.regret}）`;
    if(!p.route.length)return '只能连相邻点';
    if(p.stageLength===1)return p.canStage?`相邻 · 可加点（可用 ${passivePoints(p.s)-steps.length} 点）`:'天赋点不足';
    if(p.inPlan)return `规划路线 ${p.route.length} 点 · 沿路线逐点加`;
    if(p.planCount)return `规划共 ${p.route.length} 点 · 从「${nodes.get(p.origin)?.name||'规划终点'}」接着算 · 点它定为下一终点`;
    return `最短路线 ${p.route.length} 点 · 点它定为规划终点，沿路线逐点加`;
  }
  function statCopy(p){
    if(p.staged)p={...p,active:false,start:false,route:[...steps]};
    if(!p.active&&!p.route.length)return '';
    if(p.start)return '';
    const ids=p.active?p.impact:[...new Set([...steps,...p.route])],changes=talentStatChanges(p.s,ids,p.active),effects=ids.map(id=>nodes.get(id)).filter(n=>n.effect);
    return `<div class="talent-stat-preview"><small>${p.active?'返还预览':p.staged?'待确认预览':'路线预览'}</small>${changes.length?changes.map(c=>`<div class="talent-stat-row" data-stat="${c.key}" data-before="${c.before}" data-after="${c.after}"><span>${c.label}</span><span>${num(c.before*(c.ratio?100:1))}${c.ratio?'%':''} → ${num(c.after*(c.ratio?100:1))}${c.ratio?'%':''}</span><b class="${c.good?'positive':'red'}">${c.delta>0?'+':''}${num(c.delta*(c.ratio?100:1))}${c.ratio?'百分点':''}</b></div>`).join(''):'<p>无面板变化</p>'}${effects.length?`<p class="talent-mechanic-note">${effects.map(n=>`<b>${esc(treeNodeDisplayName(n))}</b>：${esc(n.description)}`).join('<br>')}</p>`:''}</div>`;
  }
  function refresh(){
    if(!root||!nodes.has(nodeId()))return;const p=preview(nodeId()),draft=planned(),route=new Set([...draft,...p.route]),impact=new Set(p.impact),routeEdges=new Set();
    const connected=new Set(p.s.allocated);
    for(const segment of [steps,...planSegments,trace,p.segment])segment.forEach((id,i)=>{const prev=i?segment[i-1]:(segment===p.segment&&p.origin)||nodes.get(id).connections.find(n=>connected.has(n));if(prev)routeEdges.add(edgeKey(id,prev));connected.add(id);});
    const bar=root.querySelector('.talent-draft');bar.hidden=!draft.length;
    if(draft.length){
      const html=`<b>待确认 ${draft.length} 点 · 剩 ${passivePoints(p.s)-draft.length} 点</b><button class="text-btn" data-talent="undo">撤销上步</button><button class="text-btn" data-talent="clear">清空</button><button class="text-btn" data-talent="review">收益预览</button><button class="btn primary small" data-talent="apply">确认加点 ${draft.length} 点</button>`;
      if(bar.dataset.summary!==html){bar.innerHTML=html;bar.dataset.summary=html;}
    }
    const refundAll=root.querySelector('[data-action="refund"]');if(refundAll)refundAll.disabled=draft.length>0||!refundCost(p.s);
    for(const el of svg.querySelectorAll('.route,.refund-impact'))el.classList.remove('route','refund-impact');
    const previous=svg.querySelector('.tree-node.selected');
    if(previous?.dataset.id!==selected){
      previous?.classList.remove('selected');
      previous?.setAttribute('tabindex','-1');
      markers.get(selected).classList.add('selected');
      markers.get(selected).setAttribute('tabindex','0');
    }
    for(const id of route)markers.get(id).classList.add('route');
    for(const key of routeEdges)links.get(key)?.classList.add('route');
    if(impact.size>1)for(const id of impact){
      markers.get(id).classList.add('refund-impact');
      for(const neighbor of nodes.get(id).connections){
        if(p.s.allocated.includes(neighbor))links.get(edgeKey(id,neighbor))?.classList.add('refund-impact');
      }
    }
    root.querySelector('#talent-route-summary').innerHTML=`<span>${esc(summary(p))}</span>${planNodes().length?'<button class="text-btn" data-talent="clear-plan">取消规划</button>':''}${trace.length?'<button class="text-btn" data-talent="clear-trace">取消描线</button>':''}`;
    const action=p.start?'<span class="badge">起点 · 免费</span>'
      :p.active?`<button class="btn" data-talent="refund-node" data-id="${p.node.id}" ${steps.length||!canRefundNode(p.s,p.node.id)||p.s.currency.regret<1?'disabled':''}>返还 · 1 后悔石</button>`
      :p.staged?`<button class="btn" data-talent="unstage" data-id="${p.node.id}" ${canUnstageTalent(p.s.allocated,steps,p.node.id)?'':'disabled'}>撤销此点</button>`
      :p.stageLength===1?`<button class="btn primary" data-talent="allocate" data-id="${p.node.id}" ${p.canStage?'':'disabled'}>加点 · 1 点</button>`
      :`<button class="btn" disabled>${p.planCount?`规划共 ${p.route.length} 点`:`最短路线 ${p.route.length} 点`}</button>`;
    root.querySelector('#tree-selection').innerHTML=`<div class="talent-selection-copy"><small>${esc(nodeSource(p.node))}${p.active?' · 已点亮':p.staged?' · 待确认':p.inPlan?' · 规划中':''}</small><h3>${esc(treeNodeDisplayName(p.node))}</h3>${nodeDescription(p.node)}</div><div class="talent-selection-action">${action}<button class="text-btn" data-talent="details" data-id="${p.node.id}">属性变化 ${icon('outward')}</button></div>`;
    if(p.node.isJewelSocket){
      root.querySelector('.talent-selection-action').insertAdjacentHTML('beforeend',
        `<button type="button" class="btn small" data-jewel-node="${p.node.id}">珠宝</button>`);
    }
  }
  function showTip(el,event){
    if(!tooltip)return;root.querySelector('[aria-describedby="talent-tooltip"]')?.removeAttribute('aria-describedby');el.setAttribute('aria-describedby','talent-tooltip');const p=preview(el.dataset.id);tooltip.innerHTML=`<h3>${esc(treeNodeDisplayName(p.node))}</h3><p>${esc(p.node.description)}</p>`;tooltip.hidden=false;
    const rect=el.getBoundingClientRect(),x=event?.clientX??rect.right,y=event?.clientY??rect.top;
    const t=tooltip.getBoundingClientRect();tooltip.style.left=`${Math.max(8,Math.min(innerWidth-t.width-8,x+t.width+24>innerWidth?x-t.width-14:x+18))}px`;tooltip.style.top=`${Math.max(8,Math.min(innerHeight-t.height-8,y+12))}px`;
  }
  function commit(id){
    const p=preview(id);selected=id;hover=null;if(tooltip)tooltip.hidden=true;
    // Clicking the描线 endpoint turns the trace into a planned segment.
    if(trace.length&&id===trace.at(-1)&&!p.active&&!p.staged){planSegments.push([...trace]);trace=[];search(false);refresh();return;}
    const outcome=p.start?'select':talentClickOutcome({active:p.active,staged:p.staged,planned:p.inPlan,routeLength:p.stageLength,availablePoints:passivePoints(p.s)-steps.length,removable:p.staged&&canUnstageTalent(p.s.allocated,steps,id)});
    if(outcome==='stage'){steps.push(id);trace=[];search(false);}
    else if(outcome==='unstage'){steps=steps.filter(x=>x!==id);trace=[];search(false);}
    else if(outcome==='plan'&&p.segment.length){planSegments.push([...p.segment]);trace=[];search(false);}
    refresh();
  }
  function command(action,id,radius){
    switch(action){
      case 'clear':steps=[];trace=[];hover=null;search(false);refresh();break;
      case 'unstage':if(canUnstageTalent(state().allocated,steps,id)){steps=steps.filter(x=>x!==id);trace=[];search(false);}refresh();break;
      case 'undo':steps.pop();trace=[];hover=null;selected=planned().at(-1)||CLASS_START_NODES[state().classId];search(false);refresh();break;
      case 'review':{
        const route=planned();openModal('待确认收益',`${route.length} 点`,route.map(x=>`<p>${esc(treeNodeDisplayName(nodes.get(x)))} · 1 点</p>`).join('')+statCopy({s:state(),route,staged:true}));break;
      }
      case 'apply':{
        const ids=[...planned()];if(!ids.length||ids.length>passivePoints(state()))break;
        selected=ids.at(-1);steps=[];trace=[];act('allocate-path',{nodeId:selected,nodeIds:ids});break;
      }
      case 'home':selected=CLASS_START_NODES[state().classId];hover=null;trace=[];focusStart();applyCamera();refresh();break;
      case 'fit':camera.fit=true;applyCamera();break;
      case 'expand':expanded=!expanded;root.classList.toggle('tree-expanded',expanded);root.querySelector('[data-talent="expand"]').textContent=expanded?'收起':'展开';root.querySelector('[data-talent="expand"]').setAttribute('aria-pressed',String(expanded));applyCamera();break;
      case 'zoom-in':zoom(1.25);break;
      case 'zoom-out':zoom(.8);break;
      case 'target':selected=id;hover=null;trace=[];center(id,radius);root.querySelector('#talent-results').hidden=true;refresh();break;
      case 'clear-trace':trace=[];refresh();break;
      case 'clear-plan':planSegments=[];trace=[];hover=null;search(false);refresh();break;
      case 'allocate':commit(id);break;
      case 'details':{const p=preview(id);openModal(treeNodeDisplayName(p.node),nodeSource(p.node),`${nodeDescription(p.node,true)}<p class="talent-tip-cost">${esc(summary(p))}</p>${statCopy(p)}`);break;}
      case 'refund-node':{
        const p=preview(id);if(!canRefundNode(p.s,id)){toast(p.start?'起点不能返还':summary(p),true);refresh();break;}
        if(p.s.currency.regret<1){toast('需要 1 后悔石',true);break;}
        openModal(`返还${treeNodeDisplayName(p.node)}？`,'1 后悔石 · 返还 1 点',`${nodeDescription(p.node)}${p.node.kind==='notable'&&!p.node.isJewelSocket?'<p class="gold">返还区域内最后一个大天赋会清除该区专精。</p>':''}${statCopy(p)}`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="talent-refund-confirm" data-id="${id}">确认返还</button>`);break;
      }
    }
  }
  function keydown(e){
    if(e.target.matches('input')){if(e.isComposing)return;if(e.key==='Escape'){e.stopPropagation();query='';e.target.value='';search();svg.focus();}if(e.key==='Enter'){const first=rankedTalentSearch(query,frontier())[0];if(first){e.preventDefault();command('target',first.id);root.querySelector(`.tree-node[data-id="${first.id}"]`)?.focus({preventScroll:true});}}return;}
    const id=e.target.closest('.tree-node')?.dataset.id||selected;
    if((e.key==='Enter'||e.key===' ')&&e.target.closest('.tree-node')){e.preventDefault();e.stopImmediatePropagation();commit(id);return;}
    if(e.key==='Home'){e.preventDefault();command('home');return;}
    if(['+','=','PageUp','-','PageDown'].includes(e.key)){e.preventDefault();zoom(['-','PageDown'].includes(e.key)?.8:1.25);return;}
    if(!e.key.startsWith('Arrow'))return;e.preventDefault();const from=nodes.get(id);if(!from)return;
    const dx=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0,dy=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
    const next=TREE_NODES.filter(n=>(n.x-from.x)*dx+(n.y-from.y)*dy>0).map(n=>({n,score:Math.hypot(n.x-from.x,n.y-from.y)*(1+2*Math.abs((n.x-from.x)*dy-(n.y-from.y)*dx)/Math.max(1,(n.x-from.x)*dx+(n.y-from.y)*dy))})).sort((a,b)=>a.score-b.score)[0]?.n;
    if(next){selected=next.id;if(e.shiftKey)extendTrace(next.id);refresh();const el=root.querySelector(`.tree-node[data-id="${next.id}"]`);el.focus({preventScroll:true});const r=el.getBoundingClientRect(),v=svg.getBoundingClientRect();if(r.x<v.x||r.right>v.right||r.y<v.y||r.bottom>v.bottom)center(next.id);}
  }
  return {render,mount,destroy,reset,locate:(id,radius)=>command('target',id,radius)};
}
