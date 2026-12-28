// Shop window: skill gems grouped by required level, filterable by
// attribute and kind, plus a drag-in sell counter with a收益 preview.
// Rendered into a non-modal dialog so the bag stays reachable for drags.
import {shopCatalog,ownedGemCount,SHOP_ATTRIBUTES,SHOP_CURRENCIES} from '../items/shop.mjs';
import {currencyName} from '../items/vendor.mjs';
import {gemWarehouseFull} from '../skills/gem-instances.mjs';
import {gemDisplayText} from './gem-display.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attrClass={red:'red',green:'green',blue:'blue',none:'white'};

function gemCard(s,entry){
  const have=s.currency[entry.price.currency]||0;
  const afford=have>=entry.price.count;
  const owned=ownedGemCount(s,entry.id);
  const warehouseFull=gemWarehouseFull(s,entry.id);
  return `<button type="button" class="shop-gem attr-${attrClass[entry.attribute.id]}${afford&&!warehouseFull?'':' cant-afford'}"
    data-action="shop-buy" data-id="${esc(entry.id)}"
    title="${esc(gemDisplayText(entry.id,{level:1,name:entry.name,tags:entry.tags})||entry.name)}\n${esc(entry.price.text)}${warehouseFull?'（仓库已有 6 颗，放不下）':afford?'':`（持有 ${have}，余额不足）`}"
    aria-label="购买${esc(entry.name)}，${esc(entry.price.text)}">
    <span class="shop-gem-disc" aria-hidden="true">${esc(entry.name.slice(0,1))}</span>
    <span class="shop-gem-copy"><b>${esc(entry.name)}</b>
    <small>${entry.kind==='skill'?'主动':'辅助'} · ${entry.attribute.name}${owned?` · 持有 ${owned}`:''}${warehouseFull?' · 仓库已满':''}</small></span>
    <span class="shop-gem-price">${esc(entry.price.text)}</span>
  </button>`;
}

function sellCounter(pendingSell,notice){
  let body;
  if(pendingSell?.ok){
    body=`<div class="shop-sell-preview">
      <b>${esc(pendingSell.item.name)}</b>
      <span>商人回收：<strong class="gold">${esc(pendingSell.text)}</strong></span>
      ${pendingSell.recipes.length?`<small>${pendingSell.recipes.map(esc).join('；')}</small>`:''}
      <span class="shop-sell-actions">
        <button type="button" class="btn primary" data-action="shop-sell-confirm" data-id="${esc(pendingSell.item.id)}">确认出售</button>
        <button type="button" class="btn" data-action="shop-sell-cancel">取消</button>
      </span></div>`;
  }else{
    body=`<p class="shop-sell-hint">把行囊或仓库里的装备、药剂拖到这里售出，确认前先看回收收益。锁定物品不可售；整套稀有配方请用行囊的批量出售。</p>
      ${notice?`<p class="shop-notice" role="alert">${esc(notice)}</p>`:''}`;
  }
  return `<section class="shop-sell" data-drop="shop" aria-label="出售柜台">
    <h3>出售柜台</h3>${body}</section>`;
}

// filters: {attr:'all'|attribute id, kind:'all'|'skill'|'support', query}
export function shopView(s,filters,pendingSell,notice){
  const query=(filters.query||'').trim().toLowerCase();
  const entries=shopCatalog().filter(entry=>
    (filters.attr==='all'||entry.attribute.id===filters.attr)
    &&(filters.kind==='all'||entry.kind===filters.kind)
    &&(!query||entry.name.toLowerCase().includes(query)
      ||entry.tags.some(tag=>String(tag).toLowerCase().includes(query))));
  const byLevel=new Map();
  for(const entry of entries){
    if(!byLevel.has(entry.unlockLevel))byLevel.set(entry.unlockLevel,[]);
    byLevel.get(entry.unlockLevel).push(entry);
  }
  const sections=[...byLevel].map(([level,group])=>`<section class="shop-level">
    <h3>需求等级 ${level}<small>${esc(group[0].price.text)} / 颗</small></h3>
    <div class="shop-gems">${group.map(entry=>gemCard(s,entry)).join('')}</div>
  </section>`).join('');
  const chip=(action,value,label,active)=>`<button type="button" class="filter-btn ${active?'active':''}" data-action="${action}" data-value="${value}" aria-pressed="${active}">${label}</button>`;
  return `<div class="shop">
    <div class="shop-balances" aria-label="通货余额">${SHOP_CURRENCIES.map(id=>
      `<span>${esc(currencyName(id))} <b>${s.currency[id]||0}</b></span>`).join('')}</div>
    ${sellCounter(pendingSell,notice)}
    <div class="shop-tools">
      <div class="filter-group" role="group" aria-label="按属性筛选">
        ${chip('shop-attr','all','全部属性',filters.attr==='all')}
        ${SHOP_ATTRIBUTES.map(a=>chip('shop-attr',a.id,`${a.color} · ${a.name}`,filters.attr===a.id)).join('')}
      </div>
      <div class="filter-group" role="group" aria-label="按类型筛选">
        ${chip('shop-kind','all','全部',filters.kind==='all')}
        ${chip('shop-kind','skill','主动',filters.kind==='skill')}
        ${chip('shop-kind','support','辅助',filters.kind==='support')}
      </div>
      <label class="bag-search shop-search"><input id="shop-search" type="search" aria-label="搜索技能石" placeholder="搜技能石名称" value="${esc(filters.query||'')}"></label>
    </div>
    <div class="shop-catalog">${sections||'<p class="muted">没有符合筛选的技能石。</p>'}</div>
  </div>`;
}
