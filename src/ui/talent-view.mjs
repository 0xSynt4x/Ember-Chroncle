import {CLASSES} from '../core/data.mjs';
import {coreGlyph} from '../items/core-glyph.mjs';
import {TREE_NODES,TREE_BOUNDS,CLASS_START_NODES,shortestTalentRoute,talentRefundImpact,rankedTalentSearch,talentNodeRadius,talentRoad} from '../core/talent-tree.mjs';
import {getStats,passivePoints,refundCost,canRefundNode} from '../core/engine.mjs';
import {clusterSpent} from '../game/jewels.mjs';
import {pathOriginStartIds} from '../core/passive-points.mjs';
import {radiusNodeEffects,leapNodeIds} from '../game/radius-jewels.mjs';

const nodes=new Map(TREE_NODES.map(n=>[n.id,n]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(n);
const kinds={small:'小天赋',travel:'属性通路',notable:'大天赋',keystone:'机制核心',start:'职业起点'};
const nodeType=n=>n.isJewelSocket?'珠宝插槽':kinds[n.kind];
function nodeSource(n){
  return [nodeType(n),n.pobId!=null?`#${n.pobId}`:'',n.pobName!==n.name?n.pobName:''].filter(Boolean).join(' · ');
}
function nodeDescription(n,full=false){
  const copy=`<p>${esc(n.description)}</p>`;
  const limitations=n.limitations?.length?`<p class="talent-limitation">限制：${n.limitations.map(esc).join('；')}</p>`:'';
  if(!n.unsupported?.length)return copy+limitations;
  const notice=`${n.unsupported.length} 条原版效果未生效`;
  if(!full)return `${copy}${limitations}<p class="talent-unsupported">${notice}，详见「属性变化」。</p>`;
  return `${copy}${limitations}<div class="talent-unsupported">${notice}<ul>${n.unsupported.map(line=>`<li>${esc(line)}</li>`).join('')}</ul></div>`;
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

// Self-contained view. Only committed actions leave this module; camera/search/
// hover/trace are transient, never serialized into the player's save.
export function createTalentView({getState,act,icon,openModal,toast}){
  let selected=null,hover=null,query='',trace=[],camera=null,owner=null,controller=null,root=null,svg=null,tooltip=null,drag=null;
  let expanded=false,suppressClick=false,pointers=new Map(),pinch=null;
  let planning=false,steps=[];
  const markers=new Map(),links=new Map();
  let matches=[],shown=0;
  const planned=()=>steps.flat();
  const frontier=()=>[...state().allocated,...planned()];
  const state=()=>getState();
  const nodeId=()=>hover||selected||CLASS_START_NODES[state().classId];
  function reset(){selected=null;hover=null;query='';trace=[];camera=null;expanded=false;owner=null;planning=false;steps=[];}
  function destroy(){controller?.abort();controller=null;tooltip?.remove();tooltip=null;hover=null;pointers.clear();markers.clear();links.clear();drag=null;pinch=null;root=null;svg=null;}
  const routeFor=id=>trace.length?(trace.at(-1)===id?trace:[]):leapNodeIds(state()).has(id)?[id]:shortestTalentRoute(frontier(),state().classId,id,pathOriginStartIds(state()));
  function render(){
    const s=state();if(owner!==s.classId){reset();owner=s.classId;}
    if(!selected)selected=CLASS_START_NODES[s.classId];
    const allocated=new Set(s.allocated),cls=CLASSES.find(c=>c.id===s.classId);
    const lines=nodeDefinitions+roads.map(({a,b,d,main})=>`<path d="${d}" class="tree-connection ${main?'artery':''} ${allocated.has(a)&&allocated.has(b)?'active':''}" data-a="${a}" data-b="${b}"/>`).join('');
    const labels=CLASSES.map(c=>{const n=nodes.get(CLASS_START_NODES[c.id]);return `<text x="${n.x}" y="${n.y+50}" class="tree-label" style="--branch-color:${c.color}">${c.name}</text>`;}).join('');
    const marks=TREE_NODES.map(n=>{
      const r=talentNodeRadius(n),active=allocated.has(n.id);
      const glyph=n.kind==='start'?clsFor(n.branch).icon:n.isJewelSocket?'gem':n.icon;
      const seal=n.kind==='start'||n.kind==='keystone',hit=r+(seal?10:5);
      const badge=seal||n.kind==='notable'?`<svg class="node-glyph" x="${-r*.7}" y="${-r*.7}" width="${r*1.4}" height="${r*1.4}" viewBox="0 0 24 24" aria-hidden="true">${n.kind==='keystone'&&n.effect?coreGlyph(n.effect)||icon(glyph):icon(glyph)}</svg>`:'';
      return `<g class="tree-node ${n.kind} ${n.isJewelSocket?'socket':''} ${active?'allocated':''} ${!active&&n.connections.some(id=>allocated.has(id))?'available':''}" style="--branch-color:${clsFor(n.branch).color}" data-id="${n.id}" data-kind="${n.kind}" role="button" tabindex="${n.id===selected?0:-1}" aria-label="${esc(n.name)} · ${esc(nodeSource(n))} · ${active?'已点亮 · ':''}${esc(n.description)}" aria-pressed="${active}" transform="translate(${n.x} ${n.y})">
        ${seal||active?`<circle class="node-halo" r="${r*2.7}"/>`:''}<circle class="node-hit" r="${hit}"/>
        ${crowns[n.kind]||''}<circle class="node-frame" r="${r}"/>${badge}</g>`;
    }).join('');
    return `<div class="tree-summary"><span><b>${cls.name}</b> · ${TREE_NODES.length} 节点 / ${TREE_NODES.filter(n=>n.kind==='keystone').length} 机制核心</span><span>${TREE_NODES.filter(n=>n.isJewelSocket).length} 个珠宝插槽</span></div><section class="panel tree-panel pob-tree ${expanded?'tree-expanded':''}" aria-label="天赋规划"><div class="tree-tools"><div class="tree-tools-left"><b class="tree-point-count">${passivePoints(s)}<small>点可用</small></b><span>主树 <b>${refundCost(s)}</b> · 星团 ${clusterSpent(s)}<br><small>后悔石 ${s.currency.regret}</small><br><small>满级预算：99 个等级点 + Act 1–10 任务 23 点 + 默认全杀盗贼奖励 1 点 = 123；力量、敏捷、智慧无独立可分配点</small></span></div><div class="tree-actions"><button class="btn small" data-talent="home">${icon('crosshair')}职业起点</button><button class="btn small" data-talent="fit">全图</button><button class="btn small" data-talent="expand" aria-pressed="${expanded}">${expanded?'收起':'展开'}</button><button class="btn small" data-action="refund" ${refundCost(s)?'':'disabled'}>全部返还</button></div></div><div class="talent-route-tools"><label for="talent-search">${icon('crosshair')}<span class="sr-only">搜索天赋名称、效果、英文名或编号</span><input id="talent-search" type="search" autocomplete="off" placeholder="名称、效果或编号" value="${esc(query)}" aria-controls="talent-results"/></label><span id="talent-search-count" aria-live="polite"></span><div class="talent-results" id="talent-results" hidden></div></div><div class="tree-viewport" id="tree-viewport"><svg xmlns="http://www.w3.org/2000/svg" id="tree-svg" class="tree-svg" viewBox="${TREE_BOUNDS.minX} ${TREE_BOUNDS.minY} ${TREE_BOUNDS.maxX-TREE_BOUNDS.minX} ${TREE_BOUNDS.maxY-TREE_BOUNDS.minY}" role="group" tabindex="0" aria-label="天赋树：拖动平移，滚轮缩放；方向键选节点，回车分配，Shift描绘路线"><title>共享天赋树</title><g class="tree-lines">${lines}</g><g>${labels}</g><g class="tree-nodes">${marks}</g></svg><div class="tree-map-controls"><button class="btn small" data-talent="zoom-out" aria-label="缩小星图">−</button><output id="tree-zoom-value">100%</output><button class="btn small" data-talent="zoom-in" aria-label="放大星图">＋</button></div><div class="tree-legend" aria-hidden="true"><span><i class="socket"></i>珠宝插槽</span><span><i></i>小天赋</span><span><i class="notable"></i>大天赋</span><span><i class="keystone"></i>机制核心</span></div></div><div class="talent-route-summary" id="talent-route-summary" aria-live="polite"></div><div class="tree-selection" id="tree-selection"></div><div class="tree-help"><span class="tree-mouse-help">拖动平移 · 滚轮缩放 · 悬停看收益</span><span class="tree-touch-help">拖动平移 · 双指缩放 · 点按预览</span><span>点击分配路线 · Shift 描线 · 返还需确认</span></div></section>`;
  }
  function clsFor(id){return CLASSES.find(c=>c.id===id);}
  function mount(){
    controller=new AbortController();root=document.querySelector('.pob-tree');svg=root?.querySelector('#tree-svg');if(!svg)return;
    const signal=controller.signal;
    for(const el of svg.querySelectorAll('.tree-node'))markers.set(el.dataset.id,el);
    for(const el of svg.querySelectorAll('.tree-connection'))links.set(edgeKey(el.dataset.a,el.dataset.b),el);
    root.querySelector('[data-action="refund"]').disabled=planning||!refundCost(state());
    root.querySelector('.talent-route-tools').insertAdjacentHTML('beforeend',`<button class="btn small" data-talent="plan" aria-pressed="${planning}">${planning?'退出并清空':'试点模式'}</button>`);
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
      selected=n.dataset.id;
      if(root.classList.contains('is-touch')){hover=null;refresh();return;}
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
    matches=rankedTalentSearch(query,frontier(),pathOriginStartIds(state()));
    shown=0;
    root.classList.toggle('is-searching',!!query.trim());
    for(const el of svg.querySelectorAll('.search-match'))el.classList.remove('search-match');
    for(const n of matches)markers.get(n.id).classList.add('search-match');
    root.querySelector('#talent-search-count').textContent=query.trim()?`${matches.length} 个匹配`:'';
    const results=root.querySelector('#talent-results');results.hidden=!show||!query.trim();
    results.replaceChildren();
    if(results.hidden)return;
    if(matches.length)appendResults(results);
    else results.innerHTML='<span class="muted">没有匹配的天赋。试试“生命”或“暴击”。</span>';
  }
  function appendResults(results){
    const batch=matches.slice(shown,shown+40);
    if(!batch.length)return;
    shown+=batch.length;
    results.insertAdjacentHTML('beforeend',batch.map(n=>{
      const cost=n.cost?`${n.cost} 点`:state().allocated.includes(n.id)?'已点亮':'试点中';
      const source=[n.pobName!==n.name?n.pobName:'',n.pobId!=null?`#${n.pobId}`:''].filter(Boolean).join(' · ');
      return `<button class="talent-result" data-talent="target" data-id="${n.id}">${icon(n.isJewelSocket?'gem':n.icon)}<span><b>${esc(n.name)} <small>${esc(source)}</small></b><small>${esc(n.description)}</small></span><small>${cost}</small></button>`;
    }).join(''));
  }
  function extendTrace(id){
    if(frontier().includes(id)){trace=[];return;}
    if(!trace.length){trace=shortestTalentRoute(frontier(),state().classId,id,pathOriginStartIds(state()));return;}
    const at=trace.indexOf(id);if(at>=0){trace=trace.slice(0,at+1);return;}
    if(nodes.get(trace.at(-1)).connections.includes(id))trace.push(id);
  }
  function preview(id){
    const s=state(),node=nodes.get(id),active=s.allocated.includes(id),route=active?[]:routeFor(id),impact=active?talentRefundImpact(s.allocated,s.classId,id,pathOriginStartIds(s)):[];
    const fx=radiusNodeEffects(s).get(id);
    return {s,node:fx?.note?{...node,description:`${node.description}（${fx.note}）`}:node,active,route,impact,start:id===CLASS_START_NODES[s.classId],canPay:route.length>0&&route.length<=passivePoints(s)};
  }
  function summary(p){
    if(planning&&planned().includes(p.node.id))return '已加入试点 · 尚未花点';
    if(planning&&p.active)return '试点期间保留已点天赋，退出试点后可返还。';
    if(planning&&p.route.length)return `追加 ${p.route.length} 点 · 整组共 ${planned().length+p.route.length} 点`;
    if(p.start)return '免费的职业起点 · 满级含全部剧情奖励共 123 点（等级 99 + Act 1–10 任务 23 + 默认全杀盗贼 1）';
    if(p.active)return p.impact.length>1?`返还会断开 ${p.impact.length-1} 个已点节点 · 红色标出依赖，需先返还末端`:`可返还 1 点 · 消耗 1 颗后悔石，持有 ${p.s.currency.regret}`;
    if(!p.route.length)return '描线时只能连接相邻节点；松开 Shift 恢复最短路线。';
    return `${trace.length&&trace.at(-1)===p.node.id?'描绘路线':'最短路线'} ${p.route.length} 点 · 当前可用 ${passivePoints(p.s)} 点${p.canPay?'':` · 还缺 ${Math.max(0,p.route.length-passivePoints(p.s))} 点`}`;
  }
  function statCopy(p){
    if(planning&&p.node)p={...p,active:false,start:false,route:[...planned(),...p.route]};
    if(!p.active&&!p.route.length)return '';
    if(p.start)return '';
    const ids=p.active?p.impact:p.route,changes=talentStatChanges(p.s,ids,p.active),effects=ids.map(id=>nodes.get(id)).filter(n=>n.effect);
    return `<div class="talent-stat-preview"><small>${p.active?'返还影响预览':'整条路线收益预览'} · 不会花点</small>${changes.length?changes.map(c=>`<div class="talent-stat-row" data-stat="${c.key}" data-before="${c.before}" data-after="${c.after}"><span>${c.label}</span><span>${num(c.before*(c.ratio?100:1))}${c.ratio?'%':''} → ${num(c.after*(c.ratio?100:1))}${c.ratio?'%':''}</span><b class="${c.good?'positive':'red'}">${c.delta>0?'+':''}${num(c.delta*(c.ratio?100:1))}${c.ratio?'百分点':''}</b></div>`).join(''):'<p>当前技能的面板属性没有变化。</p>'}${effects.length?`<p class="talent-mechanic-note">${effects.map(n=>`<b>${esc(n.name)}</b>：${esc(n.description)}`).join('<br>')}</p>`:''}<small>参考 DPS 不含持续、周期及条件伤害；机制收益与代价见说明。</small></div>`;
  }
  function refresh(){
    if(!root||!nodes.has(nodeId()))return;const p=preview(nodeId()),draft=planned(),route=new Set([...draft,...p.route]),impact=new Set(planning?[]:p.impact),routeEdges=new Set();
    const connected=new Set(p.s.allocated);
    for(const segment of [...steps,p.route])segment.forEach((id,i)=>{const prev=i?segment[i-1]:nodes.get(id).connections.find(n=>connected.has(n));if(prev)routeEdges.add(edgeKey(id,prev));connected.add(id);});
    const bar=root.querySelector('.talent-draft');bar.hidden=!planning;
    if(planning){
      const missing=draft.length-passivePoints(p.s);
      const html=draft.length?`<b>试点 ${draft.length} 点 · ${missing>0?`还缺 ${missing} 点`:`分配后剩 ${-missing} 点`}</b><button class="text-btn" data-talent="undo">撤销上步</button><button class="text-btn" data-talent="review">整组收益</button><button class="btn primary small" data-talent="apply" ${missing>0?'disabled':''}>确认分配 ${draft.length} 点</button>`:'选择多个目标试点，确认分配才会花点。退出会清空试点。';
      if(bar.dataset.summary!==html){bar.innerHTML=html;bar.dataset.summary=html;}
    }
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
    root.querySelector('#talent-route-summary').innerHTML=`<b>${esc(p.node.name)}</b><span>${esc(summary(p))}</span>${trace.length?'<button class="text-btn" data-talent="clear-trace">取消描线</button>':''}`;
    root.querySelector('#tree-selection').innerHTML=`<div class="talent-selection-copy"><small>${esc(nodeSource(p.node))}${p.active?' · 已点亮':''}</small><h3>${esc(p.node.name)}</h3>${nodeDescription(p.node)}</div><div class="talent-selection-action">${p.start?'<span class="badge">起点不消耗点数</span>':p.active?`<button class="btn" data-talent="refund-node" data-id="${p.node.id}" ${!canRefundNode(p.s,p.node.id)||p.s.currency.regret<1?'disabled':''}>返还 · 1 后悔石</button>`:`<button class="btn primary" data-talent="allocate" data-id="${p.node.id}" ${p.canPay?'':'disabled'}>分配${p.route.length>1?'路线':'天赋'} · ${p.route.length} 点</button>`}<button class="text-btn" data-talent="details" data-id="${p.node.id}">属性变化 ${icon('outward')}</button></div>`;
    if(planning)root.querySelector('.talent-selection-action').innerHTML=`<button class="btn" data-talent="allocate" data-id="${p.node.id}" ${p.route.length?'':'disabled'}>${p.route.length?`加入试点 · ${p.route.length} 点`:p.active?'已点亮':'已在试点中'}</button><button class="text-btn" data-talent="details" data-id="${p.node.id}">属性变化</button>`;
    if(p.node.isJewelSocket){
      root.querySelector('.talent-selection-action').insertAdjacentHTML('beforeend',
        `<button type="button" class="btn small" data-jewel-node="${p.node.id}">查看珠宝</button>`);
    }
  }
  function showTip(el,event){
    if(!tooltip)return;root.querySelector('[aria-describedby="talent-tooltip"]')?.removeAttribute('aria-describedby');el.setAttribute('aria-describedby','talent-tooltip');const p=preview(el.dataset.id);tooltip.innerHTML=`<header><small>${esc(nodeSource(p.node))}${p.active?' · 已点亮':''}</small><h3>${esc(p.node.name)}</h3></header>${nodeDescription(p.node)}<p class="talent-tip-cost">${esc(summary(p))}</p>${statCopy(p)}`;tooltip.hidden=false;
    const rect=el.getBoundingClientRect(),x=event?.clientX??rect.right,y=event?.clientY??rect.top;
    const t=tooltip.getBoundingClientRect();tooltip.style.left=`${Math.max(8,Math.min(innerWidth-t.width-8,x+t.width+24>innerWidth?x-t.width-14:x+18))}px`;tooltip.style.top=`${Math.max(8,Math.min(innerHeight-t.height-8,y+12))}px`;
  }
  function commit(id){
    const p=preview(id);selected=id;hover=null;if(tooltip)tooltip.hidden=true;
    if(planning){if(p.route.length)steps.push([...p.route]);trace=[];search(false);refresh();return;}
    if(p.start){refresh();return;}
    if(p.active){command('refund-node',id);return;}
    if(!p.canPay){toast(summary(p),true);refresh();return;}
    const ids=[...p.route];trace=[];act('allocate-path',{nodeId:id,nodeIds:ids});
    root?.querySelector(`.tree-node[data-id="${id}"]`)?.focus({preventScroll:true});
  }
  function command(action,id,radius){
    switch(action){
      case 'plan':{
        planning=!planning;steps=[];trace=[];hover=null;tooltip.hidden=true;
        root.querySelector('[data-action="refund"]').disabled=planning||!refundCost(state());
        const toggle=root.querySelector('[data-talent="plan"]');toggle.setAttribute('aria-pressed',String(planning));toggle.textContent=planning?'退出并清空':'试点模式';search(false);refresh();break;
      }
      case 'undo':steps.pop();trace=[];hover=null;selected=planned().at(-1)||CLASS_START_NODES[state().classId];search(false);refresh();break;
      case 'review':{
        const route=planned();openModal('整组试点收益',`共 ${route.length} 点 · 尚未分配`,steps.map(segment=>`<p>${esc(nodes.get(segment.at(-1)).name)} · ${segment.length} 点</p>`).join('')+statCopy({s:state(),route}));break;
      }
      case 'apply':{
        const ids=planned();if(!planning||!ids.length||ids.length>passivePoints(state()))break;
        selected=ids.at(-1);command('plan');act('allocate-path',{nodeId:selected,nodeIds:ids});break;
      }
      case 'home':selected=CLASS_START_NODES[state().classId];hover=null;trace=[];focusStart();applyCamera();refresh();break;
      case 'fit':camera.fit=true;applyCamera();break;
      case 'expand':expanded=!expanded;root.classList.toggle('tree-expanded',expanded);root.querySelector('[data-talent="expand"]').textContent=expanded?'收起':'展开';root.querySelector('[data-talent="expand"]').setAttribute('aria-pressed',String(expanded));applyCamera();break;
      case 'zoom-in':zoom(1.25);break;
      case 'zoom-out':zoom(.8);break;
      case 'target':selected=id;hover=null;trace=[];center(id,radius);root.querySelector('#talent-results').hidden=true;refresh();break;
      case 'clear-trace':trace=[];refresh();break;
      case 'allocate':commit(id);break;
      case 'details':{const p=preview(id);openModal(p.node.name,nodeSource(p.node),`${nodeDescription(p.node,true)}<p class="talent-tip-cost">${esc(summary(p))}</p>${statCopy(p)}`);break;}
      case 'refund-node':{
        const p=preview(id);if(!canRefundNode(p.s,id)){toast(p.start?'职业起点不能返还。':summary(p),true);refresh();break;}
        if(p.s.currency.regret<1){toast('返还需要 1 颗后悔石。',true);break;}
        openModal(`返还${p.node.name}？`,'消耗 1 颗后悔石，返还 1 点天赋。',`${nodeDescription(p.node)}${p.node.kind==='notable'&&!p.node.isJewelSocket?'<p class="gold">返还区域内最后一个大天赋会清除该区专精。</p>':''}${statCopy(p)}`,`<button class="btn" data-action="close-modal" autofocus>保留天赋</button><button class="btn primary" data-action="talent-refund-confirm" data-id="${id}">确认消耗 1 颗后悔石</button>`);break;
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
