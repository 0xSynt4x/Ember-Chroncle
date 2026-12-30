import {shortestTalentRoute} from '../core/talent-tree.mjs';
import {SOCKETS, socketUnlocked, jewelName, jewelLineDetails, clusterNodeList} from '../game/jewels.mjs';
import {radiusPreviewLines} from '../game/radius-jewels.mjs';
import {pathOriginStartIds} from '../core/passive-points.mjs';
import {jewelIcon} from './poe-icon.mjs';
import {RARITY_NAMES as rarityName} from '../core/util.mjs';

const facets=`<path fill="currentColor" d="M-10 -3 -5 -9H5L10 -3 0 10Z"/><path fill="#fff" opacity=".45" d="M-10 -3 -5 -9H5L1 -3Z"/><path fill="#11101c" opacity=".52" d="M10 -3 0 10 3 -3 5 -9ZM-10 -3H-4L0 10Z"/>`;
const icon=color=>`<svg class="jewel-icon" xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24" aria-hidden="true" style="color:${color}">${facets}</svg>`;
const kindName={normal:'普通珠宝',abyss:'深渊珠宝',cluster:'星团珠宝'};
const jewelTitle=j=>`${j.rarity==='unique'?'【传奇】':''}${jewelName(j)}`;
const CRAFTS=[
  ['transmute','蜕变',j=>j.rarity==='normal'],
  ['alteration','改造',j=>j.rarity==='magic'],
  ['augment','增幅',j=>j.rarity==='magic'],
  ['regal','富豪',j=>j.rarity==='magic'],
  ['alchemy','点金',j=>j.rarity==='normal'],
  ['chaos','混沌',j=>j.rarity==='rare'],
  ['exalt','崇高',j=>j.rarity==='rare'],
  ['annul','剥离',j=>j.affixes.length>0],
  ['scour','重铸',j=>j.rarity!=='normal'],
  ['divine','神圣',j=>j.affixes.length>0],
  ['vaal','瓦尔腐化',()=>true],
];

// The tree page re-renders its whole DOM on every render(), so
// mountJewels runs again each time; keep exactly one document
// listener (the newest closure) instead of stacking stale ones
// that would each reopen the jewel modal on one click.
let jewelNodeHandler=null;
export function mountJewels({state,act,openModal,closeModal,locate,esc}){
  const root=document.querySelector('.pob-tree'),svg=root?.querySelector('#tree-svg');
  if(!svg||root.querySelector('[data-jewels]'))return;
  const bag=()=>state.jewelBag||[];
  const current=key=>bag().find(j=>j.id===state.jewels?.[key]);
  const ready=slot=>socketUnlocked(state,slot.branch);
  const owner=j=>Object.entries(state.jewels||{}).find(([,id])=>id===j.id)?.[0];
  const costs=new Map();
  function cost(slot){
    if(!costs.has(slot))costs.set(slot,shortestTalentRoute(state.allocated,state.classId,slot.nodeId,pathOriginStartIds(state)).length);
    return costs.get(slot);
  }
  const lines=(j,branch)=>[...jewelLineDetails(j),
    ...(branch?radiusPreviewLines(state,j,branch).map(text=>({text,kind:'preview'})):[])]
    .map(line=>`<small class="jewel-line jewel-line-${line.kind}">${esc(line.text)}</small>`).join('');
  const tools=root.querySelector('.tree-entry-actions');
  if(!tools)return;
  tools.insertAdjacentHTML('beforeend',`<button class="btn small" data-jewels>${icon('var(--tree-gold)')}珠宝 ${Object.keys(state.jewels||{}).length} 已镶 · 仓库 ${bag().length}</button>`);
  tools.querySelector('[data-jewels]').onclick=overview;
  if(jewelNodeHandler)document.removeEventListener('click',jewelNodeHandler);
  jewelNodeHandler=e=>{const b=e.target.closest('[data-jewel-node]');if(b)overview();};
  document.addEventListener('click',jewelNodeHandler);

  function overview(){
    const socketRows=SOCKETS.map(slot=>{
      const jewel=current(slot.branch);
      const status=jewel?esc(jewelName(jewel)):ready(slot)?'空槽':`还需 ${cost(slot)} 点`;
      return `<div class="school-row"><div><b>${slot.label}</b><small>${status}</small>${jewel?lines(jewel,slot.branch):''}</div>
        <button class="btn small" data-jewel-socket="${esc(slot.branch)}" ${ready(slot)?'':'disabled'}>${jewel?'更换':'镶嵌'}</button>
        <button class="btn small" data-jewel-locate="${slot.nodeId}">定位</button></div>`;
    }).join('');
    const bagRows=bag().map(j=>{
      const held=owner(j);
      const craft=j.rarity==='unique'||j.corrupted?''
        :CRAFTS.filter(([id,,when])=>when(j)).map(([id,label])=>
          `<button class="btn small" data-jewel-craft="${id}" data-id="${esc(j.id)}" ${held||!state.currency[id]?'disabled':''}>${label}（${state.currency[id]||0}）</button>`).join('');
      return `<div class="school-row"><div><b>${jewelIcon(j.unique)}${esc(jewelTitle(j))}</b><small>${kindName[j.kind]} · ${rarityName[j.rarity]||''} · 物等 ${j.level}${held?' · 已镶嵌':''}</small>${lines(j)}</div><div>${craft}</div></div>`;
    }).join('');
    openModal('珠宝','',
      `<h3>插槽</h3><div class="jewel-list">${socketRows}</div><h3>仓库（${bag().length}）</h3><div class="jewel-list">${bagRows||'<p class="muted">无珠宝</p>'}</div>`);
    document.querySelectorAll('[data-jewel-socket]').forEach(b=>b.onclick=()=>socketMenu(b.dataset.jewelSocket));
    document.querySelectorAll('[data-jewel-locate]').forEach(b=>b.onclick=()=>{closeModal();locate(b.dataset.jewelLocate);});
    document.querySelectorAll('[data-jewel-craft]').forEach(b=>b.onclick=()=>{if(act('jewel-craft',{id:b.dataset.id,currency:b.dataset.jewelCraft}).ok)overview();});
  }
  function socketMenu(branch){
    const jewel=current(branch);
    const options=bag().filter(j=>!owner(j)).map(j=>
      `<div class="school-row"><div><b>${jewelIcon(j.unique)}${esc(jewelTitle(j))}</b><small>${kindName[j.kind]} · ${rarityName[j.rarity]||''} · 物等 ${j.level}</small>${lines(j)}</div>
       <button class="btn small primary" data-jewel-set="${esc(j.id)}">镶嵌</button></div>`).join('');
    const cluster=jewel?.kind==='cluster'?`<h3>星团节点</h3>${clusterNodeList(jewel).map(node=>{
      const on=(state.clusterAlloc?.[branch]||[]).includes(node.index);
      const nested=node.kind==='socket'&&on?current(`${branch}/${node.index}`):null;
      const kindLabel=node.kind==='notable'?' · 大点':node.kind==='keystone'?' · 基石'
        :node.kind==='socket'?' · 插槽':'';
      return `<div class="school-row"><div><b>${on?'✓ ':''}${esc(node.displayName||node.name)}${kindLabel}</b>${(node.displayLines||node.lines).map(l=>`<small>${esc(l)}</small>`).join('')}${nested?`<small>已镶：${esc(jewelName(nested))}</small>`:''}</div>
        <div><button class="btn small" data-cluster-node="${node.index}">${on?'返还':'点亮 · 1 点'}</button>
        ${node.kind==='socket'&&on?`<button class="btn small" data-nested-socket="${esc(branch)}/${node.index}">${nested?'更换':'镶嵌'}</button>`:''}</div></div>`;
    }).join('')}`:'';
    const parent=branch.includes('/')?branch.slice(0,branch.lastIndexOf('/')):null;
    openModal(parent?'星团插槽':(SOCKETS.find(s=>s.branch===branch)?.label||branch),
      jewel?jewelName(jewel):'',
      `${jewel?lines(jewel,branch):''}${cluster}<h3>仓库</h3>${options||'<p class="muted">无可镶嵌珠宝</p>'}`,
      `<button class="btn" data-jewel-back>返回</button>${jewel?'<button class="btn" data-jewel-remove>取下</button>':''}`);
    document.querySelector('[data-jewel-back]').onclick=()=>parent?socketMenu(parent):overview();
    document.querySelector('[data-jewel-remove]')?.addEventListener('click',()=>{if(act('jewel',{branch,id:null}).ok)socketMenu(branch);});
    document.querySelectorAll('[data-jewel-set]').forEach(b=>b.onclick=()=>{if(act('jewel',{branch,id:b.dataset.jewelSet}).ok)socketMenu(branch);});
    document.querySelectorAll('[data-cluster-node]').forEach(b=>b.onclick=()=>{if(act('cluster',{branch,index:Number(b.dataset.clusterNode)}).ok)socketMenu(branch);});
    document.querySelectorAll('[data-nested-socket]').forEach(b=>b.onclick=()=>socketMenu(b.dataset.nestedSocket));
  }
}
