// Shop page, official PoE vendor layout (2026-12-30):
//  - buy window split in two pages: active gems / support gems shelf
//    (warehouse frame, slot grid, real icons, currency price corner,
//    hover gem card);
//  - sell window (user figure 1): merchant offer grid on top, your
//    offer grid below, accept bottom-left / cancel bottom-right;
//    paper doll + bag stay on the LEFT of the page (PoE has them on
//    the right, this game on the left), Ctrl+left-click stages bag
//    pieces, recipes auto-match into the merchant offer grid;
//  - recipe guide: every merchant recipe as icon chips with hover
//    detail; currency/gem/material recipes execute from the guide,
//    item recipes auto-stage their inputs into the sell window.
import {shopCatalog,ownedGemCount,SHOP_ATTRIBUTES,SHOP_CURRENCIES} from '../items/shop.mjs';
import {currencyName,vendorValue,gainsText} from '../items/vendor.mjs';
import {gemWarehouseFull} from '../skills/gem-instances.mjs';
import {gemDisplayModel,gemTagZh,requirementMetaHtml} from './gem-display.mjs';
import {gemIcon,currencyIcon,gearIconImg,flaskIcon,leagueIcon,
  uniqueIcon,uniqueIconByEnglish,flaskBaseIcon,baseIcon} from './poe-icon.mjs';
import {vendorRecipeStatus,stagedOffer} from '../items/vendor-recipes.mjs';
import {itemSize} from '../items/grid-layout.mjs';
import {hasSocketedGems} from '../items/socket-layout.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attrClass={red:'red',green:'green',blue:'blue',none:'white'};

// Recipe material/result icon descriptor -> real icon or glyph disc.
export function recipeIconHtml(desc,icon=()=>''){
  if(!desc)return '';
  switch(desc.type){
    case 'currency':return currencyIcon(desc.id)||icon('gem');
    case 'league':return leagueIcon(desc.key)||icon('gem');
    case 'unique':return (desc.uniqueId?uniqueIcon(desc.uniqueId)
      :uniqueIconByEnglish(desc.english))||icon('crown');
    case 'flaskBase':return flaskBaseIcon(desc.baseId)||icon('flask');
    case 'flask':return flaskBaseIcon('life-medium')||icon('flask');
    case 'base':return baseIcon(desc.baseId)||icon('bag');
    case 'item':return (desc.item&&gearIconImg(desc.item))
      ||baseIcon(desc.baseId)||icon('bag');
    case 'gem':return gemIcon('fireball')||icon('gem');
    case 'map':return icon('mountain');
    default:return icon('bag');
  }
}

// ---- buy window -----------------------------------------------------
function gemCard(s,entry,icon){
  const have=s.currency[entry.price.currency]||0;
  const afford=have>=entry.price.count;
  const owned=ownedGemCount(s,entry.id);
  const warehouseFull=gemWarehouseFull(s,entry.id);
  const note=warehouseFull?'仓库已满':afford?'':`持有 ${have}，余额不足`;
  return `<button type="button" class="shop-gem attr-${attrClass[entry.attribute.id]}${afford&&!warehouseFull?'':' cant-afford'}"
    data-action="shop-buy" data-id="${esc(entry.id)}" data-shop-gem="${esc(entry.id)}"
    aria-label="购买${esc(entry.name)}，Lv.${entry.unlockLevel}，${entry.kind==='skill'?'主动':'辅助'}，${esc(entry.price.text)}${owned?`，持有 ${owned}`:''}${note?`，${note}`:''}">
    <span class="shop-gem-disc" aria-hidden="true">${gemIcon(entry.id)||icon(entry.icon)}</span>
    ${owned?`<span class="shop-gem-owned" aria-hidden="true">${owned}</span>`:''}
  </button>`;
}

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

// filters: {attr:'all'|attribute id, kind:'skill'|'support', query}
export function shopView(s,filters,pendingSell,notice,icon=()=>''){
  const query=(filters.query||'').trim().toLowerCase();
  const entries=shopCatalog().filter(entry=>
    (filters.attr==='all'||entry.attribute.id===filters.attr)
    &&entry.kind===(filters.kind==='support'?'support':'skill')
    &&(!query||entry.name.toLowerCase().includes(query)
      ||entry.tags.some(tag=>String(tag).toLowerCase().includes(query))));
  // Figure 2: one continuous merchant lattice, gems packed tight,
  // price only in the hover card; search highlight bar at the bottom.
  const cells=entries.map(entry=>gemCard(s,entry,icon)).join('');
  const empties='<span class="shop-lattice-empty" aria-hidden="true"></span>'
    .repeat(Math.max(0,Math.ceil(Math.max(entries.length,60)/12)*12-entries.length));
  const chip=(value,label,active,dot)=>`<button type="button" class="shop-attr-dot-btn${active?' active':''}" data-action="shop-attr" data-value="${value}" aria-pressed="${active}" aria-label="${label}" data-tip="${label}">${dot?`<span class="shop-attr-dot dot-${dot}"></span>`:'<span class="shop-attr-dot dot-all"></span>'}</button>`;
  return `<div class="shop shop-buy">
    <div class="shop-buy-head"><span class="shop-sell-title">${filters.kind==='support'?'辅助技能':'主动技能'}</span></div>
    <div class="shop-buy-grid" aria-label="商人货架">${cells}${empties}</div>
    ${notice?`<p class="shop-notice" role="alert">${esc(notice)}</p>`:''}
    <div class="shop-buy-foot">
      <div class="shop-attr-dots" role="group" aria-label="按属性筛选">
        ${chip('all','全部',filters.attr==='all')}
        ${SHOP_ATTRIBUTES.map(a=>chip(a.id,a.name,filters.attr===a.id,attrClass[a.id])).join('')}
      </div>
      <label class="shop-highlight"><span aria-hidden="true">◎</span><input id="shop-search" type="search" aria-label="高亮搜索技能石" placeholder="高亮：输入关键词" value="${esc(filters.query||'')}"></label>
      <span class="shop-balances" aria-label="通货余额">${SHOP_CURRENCIES.map(id=>
        `<span class="shop-balance" data-tip="${esc(currencyName(id))}">${currencyIcon(id)}<b>${s.currency[id]||0}</b></span>`).join('')}</span>
    </div>
  </div>`;
}

// ---- sell window ----------------------------------------------------
function pieceSlot(item,{staged=false,inWindow=false,locked=false,action,icon}={}){
  const isFlask=!!item.baseId&&!item.slot;
  const {w,h}=inWindow?itemSize(item):{w:1,h:1};
  const art=isFlask?flaskIcon(item):gearIconImg(item);
  const socketed=!isFlask&&hasSocketedGems(item);
  return `<button type="button" class="shop-piece rarity-${esc(item.rarity||'normal')}${staged&&!inWindow?' staged':''}${locked?' locked':''}"
    data-action="${action}" data-id="${esc(item.id)}" data-kind="${isFlask?'flask':'item'}"
    ${isFlask?`data-drag-flask="${esc(item.id)}"`:`data-drag-id="${esc(item.id)}"`}
    ${inWindow?`style="grid-column:span ${w};grid-row:span ${h}"`:''}
    ${isFlask?`data-flask-tip="${esc(item.id)}"`:'data-hover-item'}
    data-shop-price="${esc(socketed?'镶有宝石不可出售，先卸下宝石':gainsText(isFlask?stagedOffer([],[item]).gains:vendorValue([item]).gains))}"
    aria-label="${esc(item.name)}${locked?'，已锁定不可出售':socketed?'，镶有宝石不可出售，先卸下宝石':staged?'，已放入出售窗，点击拿起':'，放入出售窗'}">
    <span class="shop-piece-art">${art||icon(isFlask?'flask':'bag')}</span>
    ${locked?`<span class="shop-piece-lock">${icon('lock')}</span>`:''}
    ${staged&&!inWindow?'<span class="shop-piece-check">✓</span>':''}
  </button>`;
}

function sellWindowView(s,{stagedItemIds=[],stagedFlaskIds=[],notice='',icon=()=>'',matchedRecipeIds}={}){
  const stagedItems=stagedItemIds.map(id=>(s.inventory||[])
    .find(i=>i.id===id)).filter(Boolean);
  const stagedFlasks=stagedFlaskIds.map(id=>(s.flaskBag||[])
    .find(f=>f.id===id)).filter(Boolean);
  const staged=[...stagedItems,...stagedFlasks];
  const offer=stagedOffer(stagedItems,stagedFlasks);
  // Figure 1 top grid: merchant offer adapts to the trade result.
  // Equipment/flask results occupy their real footprint with the real
  // icon; currency results appear once as the total gains per kind
  // (recipe currency is already inside offer.gains, never duplicated).
  const resultCells=offer.matches.flatMap(m=>(m.offer||[]).map(d=>{
    const w=d.w||1,h=d.h||1;
    return {area:w*h,html:`<span class="shop-offer-cell shop-offer-result"
      data-offer-recipe="${esc(m.recipe.id)}"
      style="grid-column:span ${w};grid-row:span ${h}"
      data-tip="${esc(m.recipe.name)} → ${esc(m.recipe.result)}">${recipeIconHtml(d,icon)}${d.count>1?`<b>×${d.count}</b>`:''}</span>`};
  }));
  const gainCells=Object.entries(offer.gains).filter(([,n])=>n>0)
    .map(([id,n])=>({area:1,html:`<span class="shop-offer-cell" data-currency-tooltip="${esc(id)}" data-tip="${esc(currencyName(id))} ×${n}">${currencyIcon(id)}<b>${n}</b></span>`}));
  const offerCells=[...resultCells,...gainCells];
  const offerArea=offerCells.reduce((n,c)=>n+c.area,0);
  const lattice=(cells,area=0)=>cells.join('')
    +'<span class="shop-lattice-empty" aria-hidden="true"></span>'
      .repeat(Math.max(0,60-Math.max(area,cells.length)));
  return `<div class="shop-sell-window" data-drop="shop" aria-label="商人出售窗">
    <div class="shop-sell-head"><span class="shop-sell-title">出售</span></div>
    <h3 class="shop-offer-label">商人出价</h3>
    <div class="shop-offer-grid" aria-label="商人出价">${lattice(
      offerCells.map(c=>c.html),offerArea)}</div>
    <h3 class="shop-offer-label">你的出价</h3>
    <div class="shop-your-grid" aria-label="你的出价">${lattice(
      staged.map(item=>pieceSlot(item,{staged:true,inWindow:true,
        action:'shop-stage-toggle',icon})),
      staged.reduce((n,item)=>{const {w,h}=itemSize(item);return n+w*h;},0))}</div>
    ${notice?`<p class="shop-notice" role="alert">${esc(notice)}</p>`:''}
    <div class="shop-window-actions">
      <button type="button" class="shop-accept" data-action="shop-sell-accept"
        ${staged.length?'':'disabled'} aria-label="接受，全部出售">接受</button>
      <button type="button" class="shop-cancel" data-action="shop-sell-return"
        ${staged.length?'':'disabled'} aria-label="取消，全部返回背包">取消</button>
    </div>
  </div>`;
}

// ---- recipe guide ---------------------------------------------------
function guideView(s,{notice='',icon=()=>'',stagedItemIds=[],stagedFlaskIds=[]}={}){
  const status=vendorRecipeStatus(s);
  // Icon-only tiles: result icon large, material icons small beneath;
  // name/progress/result only in hover, no visible text.
  const inputChip=i=>`<span class="shop-recipe-input${i.have>=i.need?' met':''}">${recipeIconHtml(i.icon,icon)}${i.need>1?`<b>${i.need}</b>`:''}</span>`;
  const resultIcon=r=>r.resultIcons?.length
    ?recipeIconHtml(r.resultIcons[0],icon)
    :icon('gem');
  const tiles=status.map(r=>`<button type="button"
      class="shop-recipe-tile${r.ready?' ready':''}" data-action="shop-guide-recipe"
      data-id="${esc(r.id)}" ${r.ready?'':'disabled'}
      data-tip="${esc(r.name)}：${esc(r.inputs.map(i=>`${i.label} ${i.have}/${i.need}`).join(' + '))} → ${esc(r.result)}${r.ready?(r.stageable?'（点击放入出售窗）':'（点击兑换）'):''}"
      aria-label="${esc(r.name)}：${esc(r.inputs.map(i=>`${i.label} ${i.have}/${i.need}`).join('，'))}，获得${esc(r.result)}">
      <span class="shop-recipe-result">${resultIcon(r)}</span>
      <span class="shop-recipe-inputs">${r.inputs.map(inputChip).join('')}</span>
    </button>`).join('');
  return `<div class="shop-guide">
    ${notice?`<p class="shop-notice" role="alert">${esc(notice)}</p>`:''}
    <div class="shop-recipe-grid">${tiles}</div></div>`;
}

// ---- page -----------------------------------------------------------
export function shopTabs(active){
  const tabs=[['active','主动技能','transmute'],['support','辅助技能','alteration'],
    ['sell','出售','chaos'],['guide','配方说明','exalt']];
  return `<div class="craft-panel-tabs shop-tabs" role="tablist" aria-label="商店面板">${tabs.map(([id,label,cur])=>
    `<button type="button" role="tab" class="craft-panel-tab${id===active?' active':''}"
      data-action="shop-tab" data-id="${id}" aria-selected="${id===active}"
      ><span class="craft-tab-medallion">${currencyIcon(cur)}</span><span class="craft-tab-label">${label}</span></button>`).join('')}</div>`;
}
export function shopPageView(s,{tab='active',filters,notice='',icon=()=>'',
  exchangeNotice='',stagedItemIds=[],stagedFlaskIds=[],leftHtml=''}={}){
  const kind=tab==='support'?'support':'skill';
  const body=tab==='sell'
    ?sellWindowView(s,{stagedItemIds,stagedFlaskIds,notice:exchangeNotice,icon})
    :tab==='guide'
      ?guideView(s,{notice:exchangeNotice,icon,stagedItemIds,stagedFlaskIds})
      :shopView(s,{...filters,kind},null,notice,icon);
  // Paper doll + bag on the left, merchant window on the right.
  return `<div class="shop-layout"><div class="shop-left">${leftHtml}</div>
    <section class="shop-page" aria-label="商店">${shopTabs(tab)}${body}</section></div>`;
}
