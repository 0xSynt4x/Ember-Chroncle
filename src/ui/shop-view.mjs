// Shop panel: skill gems grouped by required level, filterable by
// attribute and kind, plus a drag-in sell counter with a收益 preview.
// Rendered inline in place of the stash column on the inventory page
// (￥ toggle); only bag pieces can be sold here.
import {shopCatalog,ownedGemCount,SHOP_ATTRIBUTES,SHOP_CURRENCIES} from '../items/shop.mjs';
import {currencyName} from '../items/vendor.mjs';
import {gemWarehouseFull} from '../skills/gem-instances.mjs';
import {gemDisplayModel,gemTagZh,requirementMetaHtml} from './gem-display.mjs';
import {gemIcon} from './poe-icon.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attrClass={red:'red',green:'green',blue:'blue',none:'white'};

// Icon tile only: icon + small name + price badge. Details live in the
// hover card (shopGemTip), shown by the shared hover system and hidden
// as soon as the pointer leaves the tile (never pinned).
function gemCard(s,entry,icon){
  const have=s.currency[entry.price.currency]||0;
  const afford=have>=entry.price.count;
  const owned=ownedGemCount(s,entry.id);
  const warehouseFull=gemWarehouseFull(s,entry.id);
  const note=warehouseFull?'仓库已满':afford?'':`持有 ${have}，余额不足`;
  return `<button type="button" class="shop-gem attr-${attrClass[entry.attribute.id]}${afford&&!warehouseFull?'':' cant-afford'}"
    data-action="shop-buy" data-id="${esc(entry.id)}" data-shop-gem="${esc(entry.id)}"
    aria-label="购买${esc(entry.name)}，${entry.kind==='skill'?'主动':'辅助'}，${esc(entry.price.text)}${owned?`，持有 ${owned}`:''}${note?`，${note}`:''}">
    <span class="shop-gem-disc" aria-hidden="true">${gemIcon(entry.id)||icon(entry.icon)}</span>
    <span class="shop-gem-name">${esc(entry.name)}</span>
    ${owned?`<span class="shop-gem-owned" aria-hidden="true">${owned}</span>`:''}
    <span class="shop-gem-price">${esc(entry.price.text.replace('石',''))}</span>
  </button>`;
}

// Unified gem card (same markup as skill tiles) at the sold level 1,
// plus the price line. Rendered by the shared hover system.
export function shopGemTip(s,entry,icon=()=>'',stats){
  const model=gemDisplayModel(entry.id,{level:1,name:entry.name,description:entry.description,tags:entry.tags});
  const have=s.currency[entry.price.currency]||0;
  const owned=ownedGemCount(s,entry.id);
  const chips=(model?.tags?.length?model.tags:entry.tags).map(tag=>`<span class="gem-chip">${esc(gemTagZh(tag))}</span>`).join('');
  const meta=requirementMetaHtml(model,{level:s.level,strength:stats?.strength,dexterity:stats?.dexterity,intelligence:stats?.intelligence},esc);
  return `<div class="gem-card">
    <div class="hover-name" style="color:var(--gem-color,#cfc8b4)">${gemIcon(entry.id)||icon(entry.icon)}${esc(entry.name)}<span class="gem-card-level">等级1</span></div>
    <div class="gem-chips">${chips}</div>
    ${meta}
    ${model?.description?`<p class="gem-effect">${esc(model.description)}</p>`:''}
    ${model?.statLines.length?`<p class="gem-effect">${model.statLines.map(esc).join('<br>')}</p>`:''}
    ${model?.qualityLines.length?`<div class="gem-card-note">${model.qualityLines.map(esc).join('<br>')}</div>`:''}
    <div class="gem-card-status">${esc(entry.price.text)} · 持有 ${have}${owned?` · 已拥有 ${owned} 颗`:''}</div>
  </div>`;
}

function sellCounter(pendingSell,notice){
  let body;
  if(pendingSell?.ok){
    body=`<div class="shop-sell-preview">
      <b>${esc(pendingSell.item.name)}</b>
      <span>回收 <strong class="gold">${esc(pendingSell.text)}</strong></span>
      ${pendingSell.recipes.length?`<small>${pendingSell.recipes.map(esc).join('；')}</small>`:''}
      <span class="shop-sell-actions">
        <button type="button" class="btn primary" data-action="shop-sell-confirm" data-id="${esc(pendingSell.item.id)}">确认出售</button>
        <button type="button" class="btn" data-action="shop-sell-cancel">取消</button>
      </span></div>`;
  }else{
    body=`<p class="shop-sell-hint">拖入出售 · <kbd>Ctrl</kbd> 点击直售</p>
      ${notice?`<p class="shop-notice" role="alert">${esc(notice)}</p>`:''}`;
  }
  return `<section class="shop-sell shopbag-sell" data-drop="shop" aria-label="出售柜台，只能出售行囊物品；拖入出售，或按住 Ctrl 点击行囊物品直接出售">
    <h3>出售柜台</h3>${body}</section>`;
}

// filters: {attr:'all'|attribute id, kind:'all'|'skill'|'support', query}
export function shopView(s,filters,pendingSell,notice,icon=()=>''){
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
    <h3>Lv.${level}</h3>
    <div class="shop-gems">${group.map(entry=>gemCard(s,entry,icon)).join('')}</div>
  </section>`).join('');
  const chip=(action,value,label,active)=>`<button type="button" class="filter-btn ${active?'active':''}" data-action="${action}" data-value="${value}" aria-pressed="${active}">${label}</button>`;
  return `<div class="shop shopbag-panel">
    <div class="shopbag-head"><h2>￥ 商店</h2><span>只能出售行囊物品</span></div>
    <div class="shop-balances" aria-label="通货余额">${SHOP_CURRENCIES.map(id=>
      `<span>${esc(currencyName(id))} <b>${s.currency[id]||0}</b></span>`).join('')}</div>
    ${sellCounter(pendingSell,notice)}
    <div class="shop-tools">
      <div class="filter-group" role="group" aria-label="按属性筛选">
        ${chip('shop-attr','all','全部',filters.attr==='all')}
        ${SHOP_ATTRIBUTES.map(a=>chip('shop-attr',a.id,`${a.color} · ${a.name}`,filters.attr===a.id)).join('')}
      </div>
      <div class="filter-group" role="group" aria-label="按类型筛选">
        ${chip('shop-kind','all','全部',filters.kind==='all')}
        ${chip('shop-kind','skill','主动',filters.kind==='skill')}
        ${chip('shop-kind','support','辅助',filters.kind==='support')}
      </div>
      <label class="bag-search shop-search"><input id="shop-search" type="search" aria-label="搜索技能石" placeholder="搜名称" value="${esc(filters.query||'')}"></label>
    </div>
    <div class="shop-catalog">${sections||'<p class="muted">无匹配</p>'}</div>
  </div>`;
}
