import {ZONES} from '../core/data.mjs';
import {TREE_NODES,shortestTalentRoute,talentNodeRadius} from '../core/talent-tree.mjs';
import {JEWELS,SOCKETS,jewelEffect,jewelUnlocked,socketUnlocked} from '../game/jewels.mjs';

const nodes=new Map(TREE_NODES.map(n=>[n.id,n]));
const jewels=new Map(JEWELS.map(j=>[j.id,j]));
const facets=`<path fill="currentColor" d="M-10 -3 -5 -9H5L10 -3 0 10Z"/><path fill="#fff" opacity=".45" d="M-10 -3 -5 -9H5L1 -3Z"/><path fill="#11101c" opacity=".52" d="M10 -3 0 10 3 -3 5 -9ZM-10 -3H-4L0 10Z"/>`;
const icon=color=>`<svg class="jewel-icon" xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24" aria-hidden="true" style="color:${color}">${facets}</svg>`;

export function mountJewels({state,act,openModal,closeModal,locate,esc}){
  const root=document.querySelector('.pob-tree'),svg=root?.querySelector('#tree-svg');
  if(!svg||root.querySelector('[data-jewels]'))return;
  const current=slot=>jewels.get(state.jewels?.[slot.branch]);
  const ready=slot=>socketUnlocked(state,slot.branch);
  const known=j=>jewelUnlocked(state,j.id);
  const owner=j=>SOCKETS.find(slot=>current(slot)===j);
  const costs=new Map();
  function cost(slot){
    if(!costs.has(slot))costs.set(slot,shortestTalentRoute(state.allocated,state.classId,slot.nodeId).length);
    return costs.get(slot);
  }
  const suggested=slot=>current(slot)||JEWELS.find(j=>known(j)&&!owner(j))||JEWELS.find(known)||JEWELS[0];
  const summary=slot=>current(slot)?.name||(ready(slot)?'空槽':`还需 ${cost(slot)} 点`);
  const tools=root.querySelector('.tree-actions');
  tools.insertAdjacentHTML('afterbegin',`<button class="btn small" data-jewels>${icon('var(--tree-gold)')}珠宝 ${SOCKETS.filter(current).length}/${SOCKETS.length}</button>`);
  tools.querySelector('[data-jewels]').onclick=overview;

  const viewport=root.querySelector('.tree-viewport');
  viewport.insertAdjacentHTML('beforeend','<div class="jewel-inspect" hidden></div>');
  const strip=viewport.querySelector('.jewel-inspect');
  svg.querySelector('.tree-lines').insertAdjacentHTML('beforebegin','<g class="jewel-radius" aria-hidden="true"></g>');
  const range=svg.querySelector('.jewel-radius');
  function clear(){
    strip.hidden=true;range.replaceChildren();
  }
  function highlight(slot,j){
    const effect=jewelEffect(state,slot.branch,j.id);
    range.style.color=j.color;
    range.innerHTML=`<circle class="jewel-boundary" cx="${slot.x}" cy="${slot.y}" r="${j.radius}"/>`+effect.ids.map(id=>{
      const n=nodes.get(id);
      return `<circle class="jewel-lit" cx="${n.x}" cy="${n.y}" r="${talentNodeRadius(n)+5}"/>`;
    }).join('');
    strip.hidden=false;
    strip.innerHTML=`<div>${icon(j.color)}<b>${current(slot)===j?'已镶嵌':'预览'} · ${esc(j.name)}</b> #${slot.pobId}<br>${esc(effect.text)} · ${effect.count} 点</div>
      <button class="btn small" data-jewel-edit>查看</button><button class="btn small" data-jewel-clear aria-label="关闭珠宝范围">×</button>`;
    const edit=strip.querySelector('[data-jewel-edit]');
    edit.onclick=()=>detail(slot,j);
    strip.querySelector('[data-jewel-clear]').onclick=clear;
    edit.focus({preventScroll:true});
  }
  svg.addEventListener('pointerdown',clear);
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!strip.hidden){e.stopPropagation();clear();}},true);
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-jewel-node]');
    if(button)detail(SOCKETS.find(slot=>slot.nodeId===button.dataset.jewelNode));
  });

  function overview(){
    clear();
    const slots=[...SOCKETS].sort((a,b)=>Number(ready(b))-Number(ready(a))||cost(a)-cost(b));
    const rows=slots.map(slot=>`<button class="jewel-row" data-jewel-open="${slot.branch}">${icon(current(slot)?.color||'var(--muted)')}<span>${esc(slot.label)}</span><b>${esc(summary(slot))}</b></button>`).join('');
    openModal(`星盘珠宝 · 已收集 ${JEWELS.filter(known).length}/${JEWELS.length}`,'剧情区域首通获得珠宝。点亮插槽后可免费镶嵌，返还该点时自动取下。',`<div class="jewel-list">${rows}</div>`);
    const list=document.querySelector('#modal .jewel-list');
    list.onclick=e=>{const row=e.target.closest('[data-jewel-open]');if(row)detail(slots.find(s=>s.branch===row.dataset.jewelOpen));};
    list.querySelector('button').focus({preventScroll:true});
  }
  function detail(slot,initial=suggested(slot)){
    clear();
    const old=current(slot),branch=slot.branch;
    const options=JEWELS.map(j=>{
      const used=owner(j);
      const tag=!known(j)?`首通${ZONES[j.zoneId].name}`:used?(used===slot?'已镶嵌':`#${used.pobId} 已用`):'可用';
      return `<option value="${esc(j.id)}" ${j===initial?'selected':''}>${esc(j.name)} · ${esc(tag)}</option>`;
    }).join('');
    const body=`<div class="jewel-detail"><label for="jewel-pick">选择珠宝</label><select id="jewel-pick" class="select">${options}</select><div class="jewel-preview" aria-live="polite"></div></div>`;
    const actions=`<button class="btn" data-jewel-back>全部插槽</button><button class="btn" data-jewel-locate>定位范围</button>${old?'<button class="btn" data-jewel-remove>取下</button>':''}<button class="btn primary" data-jewel-apply>${old?'替换':'镶嵌'}</button>`;
    openModal(esc(slot.label),ready(slot)?`当前：${esc(summary(slot))} · 可免费换拆`:`点亮此插槽还需 ${cost(slot)} 点天赋。`,body,actions);
    const modal=document.querySelector('#modal'),pick=modal.querySelector('#jewel-pick');
    const selected=()=>jewels.get(pick.value);
    const apply=modal.querySelector('[data-jewel-apply]');
    function update(){
      const j=selected(),used=owner(j),effect=jewelEffect(state,branch,j.id);
      const hint=!known(j)?`首通「${ZONES[j.zoneId].name}」后获得。`:used&&used!==slot?`请先从「${used.label}」取下。`:'';
      const coverage=effect.total?`已点亮 ${effect.count}/${effect.total} 个有效节点`:'范围内无对应天赋，仅获得基础收益';
      apply.disabled=!ready(slot)||!!used||!known(j);
      modal.querySelector('.jewel-preview').innerHTML=`<h3>${icon(j.color)}${esc(j.name)}</h3><p>${esc(j.description)}</p><p class="muted">半径 ${j.radius} · ${coverage}</p><p class="gold">${j===old?'当前收益':'预计收益'}：${esc(effect.text)}</p>${old&&old!==j?`<p>替换将移除：${esc(jewelEffect(state,branch,old.id).text)}</p>`:''}${hint?`<p class="gold">${esc(hint)}</p>`:''}`;
    }
    pick.onchange=update;update();pick.focus({preventScroll:true});
    modal.querySelector('[data-jewel-back]').onclick=overview;
    modal.querySelector('[data-jewel-locate]').onclick=()=>{
      const jewel=selected();
      closeModal();
      locate(slot.nodeId,jewel.radius);
      viewport.scrollIntoView({block:'center'});
      highlight(slot,jewel);
    };
    apply.onclick=()=>act('jewel',{branch,id:selected().id},{close:true});
    if(old)modal.querySelector('[data-jewel-remove]').onclick=()=>act('jewel',{branch,id:null},{close:true});
  }
}
