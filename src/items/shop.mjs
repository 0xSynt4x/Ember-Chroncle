// Shop: sells level-1 skill gems for currency and buys equipment back
// through the vendor recipes (see vendor.mjs). Bought gems land in the
// gem warehouse (unreferenced gem instances).
//
// Provisional price口径 (2026-12-26, pending user confirmation), by the
// gem's required (unlock) level, one orb per gem:
//   unlock <= 4   蜕变石 (transmute)
//   unlock <= 12  改造石 (alteration)
//   unlock <= 24  机会石 (chance)
//   unlock >  24  点金石 (alchemy)
// Not sold, mirroring the drop pool's special handling and PoE's gem
// vendor: transfigured (alt-x/alt-y), exceptional and Vaal gems, plus
// anything outside the available catalog.
import {SKILLS,SUPPORTS} from '../core/data.mjs';
import {GEM_DEFINITIONS,createGemInstance,isGemAvailable,isSealedGemVariant,gemWarehouseFull,GEM_WAREHOUSE_CAP} from '../skills/gem-instances.mjs';
import {vendorValue,gainsText,currencyName} from './vendor.mjs';
import {post319GemVersion} from '../data/version-exclusions.mjs';
import {hasSocketedGems} from './socket-layout.mjs';

export const SHOP_PRICE_TIERS=[
  {maxUnlock:4,currency:'transmute',count:1},
  {maxUnlock:12,currency:'alteration',count:1},
  {maxUnlock:24,currency:'chance',count:1},
  {maxUnlock:Infinity,currency:'alchemy',count:1},
];
export const SHOP_CURRENCIES=[...new Set(SHOP_PRICE_TIERS.map(t=>t.currency))];

export const SHOP_ATTRIBUTES=[
  {id:'red',name:'力量',color:'红'},
  {id:'green',name:'敏捷',color:'绿'},
  {id:'blue',name:'智慧',color:'蓝'},
  {id:'none',name:'无属性',color:'白'},
];
const attributeOf=gem=>{
  const colors=GEM_DEFINITIONS[gem.id]?.attributeColors||[];
  return SHOP_ATTRIBUTES.find(a=>colors.includes(a.id))||SHOP_ATTRIBUTES.at(-1);
};

export function gemPrice(gem){
  const unlock=gem.unlockLevel||1;
  const tier=SHOP_PRICE_TIERS.find(t=>unlock<=t.maxUnlock);
  return {currency:tier.currency,count:tier.count,
    text:`${currencyName(tier.currency)} ×${tier.count}`};
}

const sellable=gem=>isGemAvailable(gem.id)
  &&!isSealedGemVariant(gem.id)
  &&!post319GemVersion(gem.id)
  &&!(gem.tags||[]).some(tag=>['exceptional','awakened','瓦尔'].includes(tag));

let catalogCache=null;
// Catalog entries: {id,name,kind:'skill'|'support',unlockLevel,attribute,
// price:{currency,count,text},tags}. Sorted by unlock level, then
// attribute (力量/敏捷/智慧/无属性), then kind, then name.
export function shopCatalog(){
  if(catalogCache)return catalogCache;
  const attrRank=id=>SHOP_ATTRIBUTES.findIndex(a=>a.id===id);
  catalogCache=[
    ...SKILLS.filter(sellable).map(gem=>({...gem,kind:'skill'})),
    ...SUPPORTS.filter(sellable).map(gem=>({...gem,kind:'support'})),
  ].map(gem=>({
    id:gem.id,name:gem.name,kind:gem.kind,icon:gem.icon,description:gem.description,
    unlockLevel:gem.unlockLevel||1,
    attribute:attributeOf(gem),
    price:gemPrice(gem),
    tags:gem.tags||[],
  })).sort((a,b)=>a.unlockLevel-b.unlockLevel
    ||attrRank(a.attribute.id)-attrRank(b.attribute.id)
    ||(a.kind===b.kind?0:a.kind==='skill'?-1:1)
    ||a.name.localeCompare(b.name,'zh-CN'));
  return catalogCache;
}
export const shopEntry=id=>shopCatalog().find(entry=>entry.id===id)||null;

export function ownedGemCount(s,definitionId){
  return Object.values(s.gemInstances||{})
    .filter(instance=>instance.definitionId===definitionId).length;
}

// Buy one level-1 copy into the gem warehouse. Returns {ok,message,...}
// without touching state when the gem is not sold or unaffordable.
export function buyGem(s,id){
  const entry=shopEntry(id);
  if(!entry)return {ok:false,message:'商店不出售这颗技能石。'};
  if(gemWarehouseFull(s,entry.id))return {ok:false,entry,
    message:`仓库已有 ${GEM_WAREHOUSE_CAP} 颗${entry.name}，小仓库放不下，先装上或处理掉一颗再买。`};
  const {currency,count,text}=entry.price;
  const have=s.currency[currency]||0;
  if(have<count)return {ok:false,entry,
    message:`余额不足：${entry.name} 需要 ${text}，持有 ${currencyName(currency)} ×${have}。`};
  s.currency[currency]=have-count;
  const instance=createGemInstance(s,entry.id);
  return {ok:true,entry,instance,
    message:`已购买 ${entry.name}（Lv.1），花费 ${text}，已放入技能石仓库。`};
}

function findSellable(s,id){
  const inBag=s.inventory.findIndex(item=>item.id===id);
  if(inBag>=0)return {item:s.inventory[inBag],source:'inventory',index:inBag};
  const inFlasks=(s.flaskBag||[]).findIndex(item=>item.id===id);
  if(inFlasks>=0)return {item:s.flaskBag[inFlasks],source:'flaskBag',index:inFlasks};
  const inStash=(s.stash||[]).findIndex(item=>item.id===id);
  if(inStash>=0)return {item:s.stash[inStash],source:'stash',index:inStash};
  const equipped=Object.values(s.equipment||{}).find(item=>item?.id===id);
  if(equipped)return {item:equipped,source:'equipment'};
  const equippedFlask=(s.flasks||[]).find(slot=>slot?.flask?.id===id)?.flask;
  if(equippedFlask)return {item:equippedFlask,source:'flask-equipped'};
  return null;
}

// Preview what the vendor recipes pay for one dragged piece, before the
// player confirms. Only bag pieces sell: stash pieces must be taken
// out first, equipped pieces unequipped, locked pieces unlocked.
export function sellPreview(s,id){
  const found=findSellable(s,id);
  if(!found)return {ok:false,message:'找不到这件物品。'};
  const {item,source}=found;
  if(source==='stash')return {ok:false,item,source,
    message:`${item.name} 在仓库里，先取出到行囊再出售。`};
  if(source==='equipment')return {ok:false,item,source,
    message:`${item.name} 已装备，先卸下再出售。`};
  if(source==='flask-equipped')return {ok:false,item,source,
    message:`${item.name} 已装配，先卸下再出售。`};
  if(item.protected===true)return {ok:false,item,source,
    message:`${item.name} 已锁定，解锁后才能出售。`};
  if(hasSocketedGems(item))return {ok:false,item,source,
    message:`${item.name} 镶有宝石，先卸下宝石才能出售。`};
  const {gains,recipes}=vendorValue([item]);
  return {ok:true,item,source,gains,recipes,
    text:gainsText(gains)||'无收益',
    message:`出售 ${item.name} 可得 ${gainsText(gains)||'无收益'}。`};
}
