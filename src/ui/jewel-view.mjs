import {TREE_NODES,shortestTalentRoute} from '../core/talent-tree.mjs';
import {SOCKETS,socketUnlocked,jewelName,jewelLines,clusterNodeList} from '../game/jewels.mjs';

const facets=`<path fill="currentColor" d="M-10 -3 -5 -9H5L10 -3 0 10Z"/><path fill="#fff" opacity=".45" d="M-10 -3 -5 -9H5L1 -3Z"/><path fill="#11101c" opacity=".52" d="M10 -3 0 10 3 -3 5 -9ZM-10 -3H-4L0 10Z"/>`;
const icon=color=>`<svg class="jewel-icon" xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24" aria-hidden="true" style="color:${color}">${facets}</svg>`;
const kindName={normal:'普通珠宝',abyss:'深渊珠宝',cluster:'星团珠宝'};
const rarityName={normal:'普通',magic:'魔法',rare:'稀有'};

export function mountJewels({state,act,openModal,closeModal,locate,esc}){
  const root=document.querySelector('.pob-tree'),svg=root?.querySelector('#tree-svg');
  if(!svg||root.querySelector('[data-jewels]'))return;
  const bag=()=>state.jewelBag||[];
  const current=slot=>bag().find(j=>j.id===state.jewels?.[slot.branch]);
  const ready=slot=>socketUnlocked(state,slot.branch);
  const owner=j=>SOCKETS.find(slot=>current(slot)===j);
  const costs=new Map();
  function cost(slot){
    if(!costs.has(slot))costs.set(slot,shortestTalentRoute(state.allocated,state.classId,slot.nodeId).length);
    return costs.get(slot);
  }
  const lines=j=>jewelLines(j).map(line=>`<small>${esc(line)}</small>`).join('');
  const tools=root.querySelector('.tree-actions');
  tools.insertAdjacentHTML('afterbegin',`<button class="btn small" data-jewels>${icon('var(--tree-gold)')}珠宝 ${SOCKETS.filter(current).length}/${SOCKETS.length} · 仓库 ${bag().length}</button>`);
  tools.querySelector('[data-jewels]').onclick=overview;

  function overview(){
    const socketRows=SOCKETS.map(slot=>{
      const jewel=current(slot);
      const status=jewel?esc(jewelName(jewel)):ready(slot)?'空槽':`还需 ${cost(slot)} 点`;
      return `<div class="school-row"><div><b>${slot.label}</b><small>${status}</small>${jewel?lines(jewel):''}</div>
        <button class="btn small" data-jewel-socket="${esc(slot.branch)}" ${ready(slot)?'':'disabled'}>${jewel?'更换/取下':'镶嵌'}</button>
        <button class="btn small" data-jewel-locate="${slot.nodeId}">定位</button></div>`;
    }).join('');
    const bagRows=bag().map(j=>{
      const held=owner(j);
      const craft=j.kind==='cluster'
        ?`<button class="btn small" data-jewel-craft="chaos" data-id="${esc(j.id)}" ${held||!state.currency.chaos?'disabled':''}>混沌重铸</button>`
        :j.rarity==='magic'?`<button class="btn small" data-jewel-craft="alteration" data-id="${esc(j.id)}" ${held||!state.currency.alteration?'disabled':''}>改造重铸</button>`
        :j.rarity==='rare'?`<button class="btn small" data-jewel-craft="chaos" data-id="${esc(j.id)}" ${held||!state.currency.chaos?'disabled':''}>混沌重铸</button>`
        :`<button class="btn small" data-jewel-craft="alchemy" data-id="${esc(j.id)}" ${held||!state.currency.alchemy?'disabled':''}>点金升稀有</button>`;
      return `<div class="school-row"><div><b>${esc(jewelName(j))}</b><small>${kindName[j.kind]} · ${rarityName[j.rarity]||''} · 物等 ${j.level}${held?' · 已镶嵌':''}</small>${lines(j)}</div>${craft}</div>`;
    }).join('');
    openModal('珠宝','普通/深渊/星团珠宝按原版词缀掉落；镶入已点亮的珠宝插槽生效，星团节点另花天赋点。',
      `<h3>插槽</h3><div class="jewel-list">${socketRows}</div><h3>珠宝仓库（${bag().length}）</h3><div class="jewel-list">${bagRows||'<p class="muted">尚无珠宝，击败首领有几率掉落。</p>'}</div>`);
    document.querySelectorAll('[data-jewel-socket]').forEach(b=>b.onclick=()=>socketMenu(b.dataset.jewelSocket));
    document.querySelectorAll('[data-jewel-locate]').forEach(b=>b.onclick=()=>{closeModal();locate(b.dataset.jewelLocate);});
    document.querySelectorAll('[data-jewel-craft]').forEach(b=>b.onclick=()=>{if(act('jewel-craft',{id:b.dataset.id,currency:b.dataset.jewelCraft}).ok)overview();});
  }
  function socketMenu(branch){
    const slot=SOCKETS.find(s=>s.branch===branch),jewel=current(slot);
    const options=bag().filter(j=>!owner(j)).map(j=>
      `<div class="school-row"><div><b>${esc(jewelName(j))}</b><small>${kindName[j.kind]} · 物等 ${j.level}</small>${lines(j)}</div>
       <button class="btn small primary" data-jewel-set="${esc(j.id)}">镶嵌</button></div>`).join('');
    const cluster=jewel?.kind==='cluster'?`<h3>星团节点</h3>${clusterNodeList(jewel).map(node=>{
      const on=(state.clusterAlloc?.[branch]||[]).includes(node.index);
      return `<div class="school-row"><div><b>${on?'✓ ':''}${esc(node.name)}${node.kind==='notable'?' · 大点':''}</b>${node.lines.map(l=>`<small>${esc(l)}</small>`).join('')}</div>
        <button class="btn small" data-cluster-node="${node.index}">${on?'返还':'点亮（1 点）'}</button></div>`;
    }).join('')}`:'';
    openModal(slot.label,jewel?`当前：${jewelName(jewel)}`:'选择一颗珠宝镶嵌。',
      `${jewel?lines(jewel):''}${cluster}<h3>仓库珠宝</h3>${options||'<p class="muted">仓库里没有未镶嵌的珠宝。</p>'}`,
      `<button class="btn" data-jewel-back>返回</button>${jewel?'<button class="btn" data-jewel-remove>取下珠宝</button>':''}`);
    document.querySelector('[data-jewel-back]').onclick=overview;
    document.querySelector('[data-jewel-remove]')?.addEventListener('click',()=>{if(act('jewel',{branch,id:null}).ok)overview();});
    document.querySelectorAll('[data-jewel-set]').forEach(b=>b.onclick=()=>{if(act('jewel',{branch,id:b.dataset.jewelSet}).ok)socketMenu(branch);});
    document.querySelectorAll('[data-cluster-node]').forEach(b=>b.onclick=()=>{if(act('cluster',{branch,index:Number(b.dataset.clusterNode)}).ok)socketMenu(branch);});
  }
}
