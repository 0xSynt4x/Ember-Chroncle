import {SLOTS,STAT_NAMES,RATIO_STATS,CURRENCIES,SKILLS,SUPPORTS} from '../core/data.mjs';
import {previewSwap,isRingSlot,equipmentTarget,wearRequirements,wearRequirementStats,compatibleHands} from '../core/engine.mjs';
import {baseDefinition} from './item-bases.mjs';
import {gearStats,catalystEnhancedAffix,catalystEnhancedImplicits,catalystEnhancedCorruptionMods,catalystEnhancedUniqueItem,catalystFixedUniqueLines} from './equipment-stats.mjs';
import {socketBoardHtml, socketOverlayHtml} from '../ui/socket-board.mjs';
import {WEAPON_TYPES} from '../core/class-rules.mjs';
import {gearArt} from '../ui/gear-art.mjs';
import {equipmentPaperDollHtml, equipmentItemCellHtml} from '../ui/paper-doll.mjs';
import {legendFor} from './legends.mjs';
import {pobUniqueLines,pobUniqueDefinition} from './pob-uniques.mjs';
import {eldritchDetails,hasEldritch} from './pob-eldritch.mjs';
import {pobMod,pobModText,pobModLines,pobModsForItem,pobSpecialModsForItem,isUnrevealedVeiled} from './pob-mods.mjs';
import {affixTierClass} from './affix-style.mjs';
import {affixes as mods} from './source-mods.mjs';
import {corruptionLines} from './corruption.mjs';
import {QUALITY_ENCHANTS,catalystById,catalystApplies} from '../game/league-panels.mjs';
// Quality shown on the card/cell: catalyst quality on rings/amulets,
// generic quality elsewhere. Generic quality on jewellery/belts
// (legacy beast-craft stamp) settles nothing and is never shown.
const displayQuality=i=>catalystApplies(i)?i.catalyst.quality
  :['ring','ring1','ring2','amulet','belt'].includes(i.slot)||
    baseDefinition(i)?.type==='Quiver'?0:(i.quality||0);
const QUALITY_ENCHANT_TEXT=Object.fromEntries(QUALITY_ENCHANTS.map(e=>[e.id,e.desc]));
import {modifierGroups} from './affix-groups.mjs';
import {vendorValue,gainsText} from './vendor.mjs';
import {BAG_COLS,BAG_ROWS,STASH_COLS,stashDisplayRows,bagLayout,stashLayout,bagPageCount,stashPageCount,bagOccupiedCells,bagCells,ensureGridLayout} from '../ui/bag-grid.mjs';
import {itemSize,organizeGrid,effectiveBagLimit} from './grid-layout.mjs';
import {abyssSocketCount,socketedAbyssJewels,jewelInAbyssSocket,ABYSS_EYE_NAMES} from '../game/abyss.mjs';
import {jewelName,jewelLines} from '../game/jewels.mjs';
import {requirementLineHtml} from '../ui/gem-display.mjs';
import {itemDisplayName, translatedModText, officialModLine, modNameZh} from './equipment-text.mjs';
import {hasSocketedGems} from './socket-layout.mjs';

const rarity={unique:'传奇',rare:'稀有',magic:'魔法',normal:'普通'};
const slotName=id=>SLOTS.find(s=>s.id===id)?.name;
const kind=i=>WEAPON_TYPES[i.weaponType]?.name||(isRingSlot(i.slot)?'戒指':slotName(i.slot));
// 装备类型中文（弹窗基底下类型行）：图标细长的双手剑（如腐蚀之刃）
// 光看基底名分不清是匕首还是双手剑，类型必须写明。细剑与单手剑
// 同 type，按无力量需求区分（与占格判定同口径）。
export const BASE_TYPE_ZH={
  'One Handed Axe':'单手斧','Two Handed Axe':'双手斧',
  'One Handed Mace':'单手锤','Two Handed Mace':'双手锤',
  'One Handed Sword':'单手剑','Two Handed Sword':'双手剑',
  Bow:'弓',Wand:'魔杖',Staff:'长杖',Sceptre:'权杖',Dagger:'匕首',
  Claw:'爪',Shield:'盾牌',Quiver:'箭袋',Helmet:'头盔',
  'Body Armour':'胸甲',Gloves:'手套',Boots:'鞋子',Belt:'腰带',
  Amulet:'项链',Ring:'戒指',
};
export function baseTypeZh(item){
  const def=baseDefinition(item);
  if(!def)return kind(item)||'';
  if(def.type==='One Handed Sword'&&!def.requirements?.str)return '细剑';
  return BASE_TYPE_ZH[def.type]||kind(item)||'';
}
const number=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
const fmt=(stat,v)=>RATIO_STATS.includes(stat)?`${number.format(v*100)}%`:number.format(v);
const label=a=>officialModLine(STAT_NAMES[a.stat]||a.stat,
  RATIO_STATS.includes(a.stat)?a.value*100:a.value,{percent:RATIO_STATS.includes(a.stat)});
const oneHanded=item=>item.slot==='weapon'&&!baseDefinition(item).twoHanded;

const mapInfluences={shaper:'塑界者',elder:'裂界者'};
export function influenceName(id){
  return mapInfluences[id]||CURRENCIES.find(c=>c.id===id)?.name.replace('的崇高石','')||id;
}
const ESSENCE_TIER_ZH={Whispering:'低语',Muttering:'呢喃',Weeping:'哀泣',Wailing:'悲鸣',Screaming:'尖啸',Shrieking:'咆哮',Deafening:'震耳'};
const ESSENCE_TYPE_ZH={Hatred:'憎恨',Woe:'悲伤',Greed:'贪婪',Contempt:'蔑视',Sorrow:'悲哀',Anger:'愤怒',Torment:'折磨',Fear:'恐惧',Suffering:'苦难',Rage:'狂怒',Wrath:'愤怒',Doubt:'疑虑',Anguish:'痛苦',Loathing:'厌恶',Spite:'怨恨',Zeal:'热忱',Misery:'苦难',Dread:'恐惧',Scorn:'轻蔑',Envy:'嫉妒',Hysteria:'歇斯底里',Insanity:'疯狂',Horror:'恐惧',Delirium:'谵妄'};
export function essenceNameZh(name){
  const m=/^(?:(\w+) )?Essence of (\w+)$/.exec(name||'');
  if(!m)return '精华';
  return `${m[1]?ESSENCE_TIER_ZH[m[1]]||'':''}${ESSENCE_TYPE_ZH[m[2]]||''}精华`;
}
function sourceName(def,influence=def.influence){
  if(influence)return `势力 · ${influenceName(influence)}`;
  if(def.source==='essence')return `精华 · ${essenceNameZh(def.essenceName)}`;
  return {explicit:'自然生成',veiled:'隐匿',bench:'工艺台'}[def.source];
}


// 基底隐式在数据层按 stat 平铺（一条词缀可拆成下限/上限或混合
// 属性两个 stat），显示必须按原版合并回一行：附加伤害成对显示
// 「攻击附加物理伤害 1–4」，混合属性/双抗/护甲+闪避同值合并名称，
// 不许把下限/上限拆成两行隐式。
function mergedImplicit(mods){
  if(mods.length===1)return {type:'隐式',text:label(mods[0]),name:mods[0].name,mod:mods[0]};
  const names=mods.map(mod=>STAT_NAMES[mod.stat]||mod.name||mod.stat);
  const [a,b]=mods;
  if(mods.length===2&&a.stat.endsWith('Min')&&b.stat===`${a.stat.slice(0,-3)}Max`){
    return {type:'隐式',text:officialModLine(names[0].replace(/下限$/,''),
      `${fmt(a.stat,a.value)}–${fmt(b.stat,b.value)}`,{pair:true}),
      name:names.join(' '),
      more:`范围 下限 ${fmt(a.stat,a.min)}–${fmt(a.stat,a.max)} · 上限 ${fmt(b.stat,b.min)}–${fmt(b.stat,b.max)}`};
  }
  if(mods.every(mod=>mod.value===a.value)){
    let suffix='';
    while(names.every(name=>name.length>suffix.length+1&&name.endsWith(names[0].slice(-(suffix.length+1)))))
      suffix=names[0].slice(-(suffix.length+1));
    const merged=names.map(name=>suffix?name.slice(0,-suffix.length):name).join('与')+suffix;
    return {type:'隐式',text:officialModLine(merged,
      RATIO_STATS.includes(a.stat)?a.value*100:a.value,{percent:RATIO_STATS.includes(a.stat)}),name:names.join(' '),
      more:a.max>a.min?`范围 ${fmt(a.stat,a.min)}–${fmt(a.stat,a.max)}`:''};
  }
  return {type:'隐式',text:mods.map(label).join(' · '),name:names.join(' ')};
}
function innate(item){
  const extra=[];
  if(item.anointment)extra.push({type:'涂油',text:item.anointment.notable,name:item.anointment.desc||item.anointment.notable});
  if(item.qualityEnchant)extra.push({type:'附魔',text:QUALITY_ENCHANT_TEXT[item.qualityEnchant.type]||item.qualityEnchant.type,name:'品质附魔'});
  if(item.corruptionMods?.length){
    return [...extra,...corruptionLines({...item,corruptionMods:catalystEnhancedCorruptionMods(item)}).filter(line=>line.text).map(line=>({type:'腐化',text:line.text,name:line.name}))];
  }
  if(item.uniqueId)return extra;
  if(hasEldritch(item))return [...extra,...eldritchDetails(item)];
  // 按基底定义的词缀边界切分平铺 stat：混合隐式（附加伤害+穿透）
  // 同 id 拆成两条定义，原版就是两行，不能只按 id 合并成一行。
  const def=baseDefinition(item);
  const implicits=catalystEnhancedImplicits(item);
  if(def&&def.implicits.reduce((n,mod)=>n+mod.stats.length,0)===implicits.length){
    let index=0;
    return [...extra,...def.implicits.map(mod=>{
      const group=implicits.slice(index,index+mod.stats.length);
      index+=mod.stats.length;
      return mergedImplicit(group);
    })];
  }
  const groups=[];
  for(const mod of implicits){
    const last=groups.at(-1);
    if(last&&mod.id&&last[0].id===mod.id)last.push(mod);
    else groups.push([mod]);
  }
  return [...extra,...groups.map(mergedImplicit)];
}
// 隐式行数按合并后的词缀条数计，不按平铺 stat 数。
export function implicitLineCount(item){
  return baseDefinition(item)?.implicits.length??new Set(item.implicits.map(mod=>mod.id)).size;
}
function statuses(i){
  const flags=legendFor(i)?.flags||[];
  const influences=i.influences.map(influenceName);
  if(flags.includes('Shaper Item'))influences.push(mapInfluences.shaper);
  if(flags.includes('Elder Item'))influences.push(mapInfluences.elder);
  return [i.protected&&'已锁定',i.corrupted&&'已腐化',i.mirrored&&'镜像',
    (i.bench||mods(i).some(a=>a.crafted))&&'打造保留',...new Set(influences),
    !i.uniqueId&&i.influences.some(id=>mapInfluences[id])&&'异界地图掉落'].filter(Boolean);
}
function baseLines(i){return Object.entries(i.base).map(([stat,value])=>({stat,value}));}
// 行囊不自动整理：按入袋顺序原样显示，整理只在玩家点「自动整理」时发生。
export function bagItems(s,{slot,rarity:r,query}){
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const tiers=words.filter(word=>/^t\d+$/.test(word));
  return s.inventory.filter(i=>{
    if(r!=='all'&&r!==i.rarity)return false;
    if(slot!=='all'&&slot!==i.slot&&!(isRingSlot(slot)&&isRingSlot(i.slot))&&!(slot==='offhand'&&oneHanded(i)))return false;
    if(!words.length)return true;
    const legend=legendFor(i);
    const identity=[i.name,i.baseName,baseDefinition(i).english,kind(i),rarity[i.rarity],legend?.english,...i.influences,...statuses(i)].join(' ').toLowerCase();
    const searchMod=a=>{
      if(isUnrevealedVeiled(a))return '隐匿词缀 veiled';
      const def=pobMod(a.id);
      return [a.name,pobModText(a),sourceName(def,a.influence),...modifierGroups(def),...def.lines].join(' ').toLowerCase();
    };
    if(tiers.length){
      // Match the tier and effect on one modifier, including secondary effects of hybrids.
      return mods(i).some(a=>{
        if(!tiers.includes(`t${a.tier}`))return false;
        const text=searchMod(a);
        return words.every(w=>tiers.includes(w)||identity.includes(w)||text.includes(w));
      });
    }
    const text=[identity,...mods(i).map(searchMod),...innate(i).flatMap(line=>[line.type,line.text,line.name]),
      ...pobUniqueLines(i).filter(line=>!(i.corruptionMods?.length&&line.implicit)).flatMap(line=>[line.text,line.original]),...baseLines(i).map(label)].join(' ').toLowerCase();
    return words.every(word=>text.includes(word));
  });
}
const rarityRank=r=>Object.keys(rarity).indexOf(r);
const slotRank=i=>{const n=SLOTS.findIndex(s=>s.id===i.slot||(isRingSlot(s.id)&&isRingSlot(i.slot)));return n<0?SLOTS.length:n;};
// 手动整理：装备按部位→稀有度→物等，药剂按种类→稀有度→物等。就地重排入袋顺序。
export function organizeBag(s){
  s.inventory.sort((a,b)=>slotRank(a)-slotRank(b)||rarityRank(a.rarity)-rarityRank(b.rarity)
    ||b.level-a.level||a.name.localeCompare(b.name,'zh-CN'));
  (s.flaskBag||[]).sort((a,b)=>String(a.baseId).localeCompare(String(b.baseId))
    ||rarityRank(a.rarity)-rarityRank(b.rarity)||b.level-a.level||a.name.localeCompare(b.name,'zh-CN'));
  // Reset manual grid positions and repack in the sorted order.
  organizeGrid(s,'bag');
  return {items:s.inventory.length,flasks:(s.flaskBag||[]).length};
}
export function bagCard(s,i,esc,preferred){
  const {required,missing,ok,message}=wearRequirements(s,i,preferred);
  const levelOnly=missing.level&&!missing.strength&&!missing.dexterity&&!missing.intelligence;
  const issue=ok?'':message;
  const implicit=innate(i).map(line=>line.text);
  const special=statuses(i);
  const highlights=i.uniqueId?[...implicit,...pobUniqueLines(catalystEnhancedUniqueItem(i)).filter(line=>line.mapped).map(line=>line.text)]:
    [...mods(i).sort((a,b)=>a.tier-b.tier).map(a=>isUnrevealedVeiled(a)?'隐匿词缀':pobModText(catalystEnhancedAffix(i,a))),...implicit,...baseLines(i).map(label)];
  return `<button class="item-card loot ${i.rarity}" data-hover-item data-id="${esc(i.id)}" ${levelOnly?`data-level="${required.level}"`:''}>
    <span class="relic">${gearArt(i)}${socketOverlayHtml(s,i)}</span><span class="loot-copy"><b>${esc(itemDisplayName(i,legendFor(i)))}</b><small>${kind(i)} · ${rarity[i.rarity]} · 物等 ${i.level}${displayQuality(i)?` · +${displayQuality(i)}%`:''}</small>
    <span>${esc(highlights.slice(0,2).join(' · ')||'无额外属性')}</span>${issue?`<em>${esc(issue)}</em>`:''}${special.length?`<small class="gold">${esc(special.join(' · '))}</small>`:''}</span></button>`;
}
export function emptyBag(s){return `<div class="empty-state">${s.inventory.length?'无匹配<button class="text-btn" data-action="bag-reset">清空</button>':'空<button class="text-btn" data-view="explore">探索</button>'}</div>`;}
// Paper-doll slot dimensions only; bag/stash footprints come from
// itemSize() in grid-layout.mjs (per base type, PoE1 sizes).
export const SLOT_SIZE={weapon:[2,4],offhand:[2,4],helmet:[2,2],body:[2,3],gloves:[2,2],boots:[2,2],belt:[2,1],amulet:[1,1],ring1:[1,1],ring2:[1,1],ring:[1,1]};
export function gridCell(s,i,esc,preferred,pos,reqCache){
  const {w,h}=itemSize(i);
  let stats;
  if(reqCache){
    const slot=preferred||equipmentTarget(s,i);
    const dropOffhand=slot==='weapon'&&!compatibleHands(i,s.equipment.offhand);
    const key=slot+'|'+(dropOffhand?1:0);
    if(!reqCache.has(key))reqCache.set(key,wearRequirementStats(s,slot,dropOffhand));
    stats=reqCache.get(key);
    var ok=wearRequirements(s,i,slot,stats).ok;
  }else var {ok}=wearRequirements(s,i,preferred);
  const place=pos?`grid-column:${pos.x+1}/span ${w};grid-row:${pos.y+1}/span ${h}`:`grid-column:span ${w};grid-row:span ${h}`;
  const cell=equipmentItemCellHtml(s,i,{esc,className:'grid-item',suffixClass:ok?'':'unusable',attrs:`data-drag-id="${esc(i.id)}" data-hover-item data-id="${esc(i.id)}"`,ariaLabel:`${itemDisplayName(i,legendFor(i))}${ok?'':'，需求未满足'}`,extra:`${!ok?'<small class="req-mark" aria-hidden="true">!</small>':''}${displayQuality(i)?`<small>+${displayQuality(i)}%</small>`:''}`});
  return `<span class="grid-cell-wrap" data-id="${esc(i.id)}" style="${place}">${cell}</span>`;
}
// Bag/craft paper doll via the shared component (src/ui/paper-doll.mjs);
// when the stash skill tab is active the same left column renders in
// skill mode (interactive socket board) instead of drag/equip mode.
function paperDoll(s,f,{esc,icon,slotIcon,dollMode='bag',revealedSlot=null,focusedGemId=null,selectedSocket=null}){
  if(dollMode==='skill')
    return equipmentPaperDollHtml(s,{slots:SLOTS,esc,icon,slotIcon,mode:'skill',
      focusedGemId,selectedSocket,revealedSlot,itemLabel:i=>itemDisplayName(i,legendFor(i))});
  return equipmentPaperDollHtml(s,{slots:SLOTS,esc,icon,slotIcon,mode:'bag',
    selectedSlot:f.slot,itemLabel:i=>itemDisplayName(i,legendFor(i))});
}
// 行囊设置弹窗内容：筛选/搜索/过滤器/整理/批量出售全收进弹窗，
// 行囊本体只留页签+设置按钮。紧凑排版，图标与颜色代替说明文字。
export function bagSettingsPanel(s,f,items,{esc,icon,lootControl=()=>'',flaskCount=0}){
  const bagAll=[...s.inventory,...(s.flaskBag||[])];
  const rarityCount=id=>id==='all'?bagAll.length:bagAll.filter(i=>i.rarity===id).length;
  const usedCells=bagOccupiedCells(s),pages=bagPageCount(s),cells=bagCells(s);
  const fillPct=Math.min(100,Math.round(usedCells/cells*100));
  const filtered=f.rarity!=='all'||f.slot!=='all'||f.query.trim();
  return `<div class="bag-settings-panel">
    <div class="bag-settings-capacity" data-tip="行囊 ${pages} 页 × ${BAG_COLS}×${BAG_ROWS} = ${cells} 格（按占格计）；装备件数 ${s.inventory.length} / ${effectiveBagLimit(s)}">
      <span class="bag-capacity-bar"><span style="width:${fillPct}%"></span></span>
      <span id="bag-count">${usedCells} / ${cells} 格</span>
      <span class="bag-results" id="bag-results" aria-live="polite">${items.length+flaskCount} 件</span>
    </div>
    <div class="bag-rarity-tabs" role="group" aria-label="按稀有度筛选">${Object.entries({all:'全部',...rarity}).map(([id,n])=>`<button class="filter-btn rarity-tab tab-${id} ${f.rarity===id?'active':''}" data-action="filter" data-value="${id}" aria-pressed="${f.rarity===id}"><i></i>${n}<b>${rarityCount(id)}</b></button>`).join('')}</div>
    <label class="bag-search">${icon('eye')}<input id="bag-search" type="search" aria-label="搜索名称、基底或词缀" placeholder="搜名称 / 基底 / 词缀" value="${esc(f.query)}"><button type="button" class="bag-search-clear" data-action="bag-reset" data-tip="清空筛选" aria-label="清空筛选" ${filtered?'':'hidden'}>${icon('close')}</button></label>
    <div class="bag-settings-row">
      ${lootControl()}
      <span class="bag-actions-spacer"></span>
      <button class="bag-action" data-action="legends">${icon('book')}<span>图鉴</span></button>
      <button class="bag-action" data-action="bag-organize">${icon('refresh')}<span>整理</span></button>
      <button class="bag-action danger bulk-salvage-trigger" data-action="salvage-bulk" data-tip="出售行囊全部${f.rarity==='all'?'物品':rarity[f.rarity]+'物品'}（锁定、镶宝石不卖）" ${bagAll.some(i=>f.rarity==='all'||i.rarity===f.rarity)?'':'disabled'}>${icon('hammer')}<span>出售${f.rarity==='all'?'全部':rarity[f.rarity]}</span></button>
    </div>
  </div>`;
}
// rightHtml/shopOpen：行囊页点 ￥ 后右侧仓库区整体换成商店（app 传入
// shopView 渲染结果）；hideStash 的铸造页无右侧区，不出 ￥ 与留白。
export function wardrobe(s,f,items,{esc,icon,slotIcon,flaskRow='',flaskCells='',flaskCount=0,flasks=null,flaskCell=null,hideStash=false,shopOpen=false,rightHtml='',leftHtml='',stashOnly=false,dollMode='bag',revealedSlot=null,focusedGemId=null,selectedSocket=null,reqCache:sharedReqCache=null}){
  const preferred=f.slot==='all'?undefined:f.slot;
  const reqCache=sharedReqCache||new Map();
  ensureGridLayout(s);
  const stash=s.stash||[];
  const stashCols=STASH_COLS,stashRows=stashDisplayRows(stashCols);
  const stashPages=stashPageCount(s);
  const stashPage=Math.min(Math.max(1,f.stashPage||1),stashPages);
  const stashPos=stashLayout(s,stashCols);
  const stashPageItems=stash.filter(i=>stashPos.get(i.id)?.page===stashPage-1);
  const stashCount=n=>stash.filter(i=>stashPos.get(i.id)?.page===n).length;
  const bagPos=bagLayout(s);
  const bagPages=bagPageCount(s,bagPos);
  const bagPage=Math.min(Math.max(1,f.bagPage||1),bagPages);
  const pageItems=items.filter(i=>bagPos.get(i.id)?.page===bagPage-1);
  const pageFlasks=(flasks||[]).filter(fl=>bagPos.get(fl.id)?.page===bagPage-1);
  const flaskHtml=flasks&&flaskCell?pageFlasks.map(fl=>flaskCell(fl,bagPos.get(fl.id))).join(''):flaskCells;
  // 页签角标是当前筛选下每页的件数，搜到别页的物品时一眼能看到在哪页。
  const bagCount=n=>items.filter(i=>bagPos.get(i.id)?.page===n).length+(flasks||[]).filter(fl=>bagPos.get(fl.id)?.page===n).length;
  const filtered=f.rarity!=='all'||f.slot!=='all'||f.query.trim();
  // 页签条：8 页起横向滚动（箭头滚条、「+」加一页并持久化），不再换行撑高。
  const pageBar=(action,container,label,pages,current,count,extra='',groupLabel)=>{
    const tabs=Array.from({length:pages},(_,n)=>
      `<button class="page-tab ${current===n+1?'active':''}" data-action="${action}" data-id="${n+1}" aria-pressed="${current===n+1}" aria-label="第 ${n+1} 页，${count(n)} 件">${n+1}<b data-page-count="${n+1}">${count(n)}</b></button>`).join('');
    return `<div class="shopbag-pagebar">
      <button type="button" class="shopbag-arrow" data-action="shopbag-scroll" data-target="${action}" data-dir="-1" aria-label="${label}页签向左滚动">‹</button>
      <div class="page-tabs shopbag-tabs" data-shopbag-tabs="${action}" role="group" aria-label="${groupLabel||label+'页'}">${tabs}</div>
      <button type="button" class="shopbag-arrow" data-action="shopbag-scroll" data-target="${action}" data-dir="1" aria-label="${label}页签向右滚动">›</button>
      <button type="button" class="shopbag-add" data-action="shopbag-add-page" data-id="${container}" data-tip="加一页${label}" aria-label="加一页${label}">+</button>
      ${extra}</div>`;
  };
  const right=hideStash?'':rightHtml?`<div class="poe-stash poe-stash-custom">${rightHtml}</div>`:`<div class="poe-stash">
  <div class="bag-bar-compact stash-bar">${pageBar('stash-page','stash','仓库',stashPages,stashPage,stashCount,'',`仓库页，共 ${stash.length} 件`)}</div>
  <div class="poe-grid stash-grid" data-drop="stash" data-cols="${stashCols}" data-rows="${stashRows}" data-page="${stashPage}" style="--stash-cols:${stashCols}">${stashPageItems.map(i=>gridCell(s,i,esc,undefined,stashPos.get(i.id),reqCache)).join('')}</div>
  </div>`;
  if(stashOnly)return right;
  return `<section class="wardrobe poe-inventory${hideStash?'':' shopbag-wardrobe'}${leftHtml?' has-pob-sidebar':''}">
  ${leftHtml}
  <div class="poe-left-column">${paperDoll(s,f,{esc,icon,slotIcon,dollMode,revealedSlot,focusedGemId,selectedSocket})}${flaskRow}
  ${hideStash?'':'<div class="shopbag-spacer" aria-hidden="true"></div>'}
  <div class="poe-bag">
  <div class="bag-bar-compact">
    ${pageBar('bag-page','bag','行囊',bagPages,bagPage,bagCount,`<button type="button" class="bag-settings-btn${filtered?' filtered':''}" data-action="bag-settings" data-tip="行囊设置${filtered?'（筛选生效中）':''}" aria-label="行囊设置">${icon('settings')}${filtered?'<i></i>':''}</button>`)}
  </div>
  <div class="poe-grid bag-grid" data-drop="bag" data-cols="${BAG_COLS}" data-rows="${BAG_ROWS}" data-page="${bagPage}">${pageItems.map(i=>gridCell(s,i,esc,preferred,bagPos.get(i.id),reqCache)).join('')}${flaskHtml}</div>
  </div></div>
  ${right}</section>`;
}
function rangeText(def){
  return def.effects.map((effect,index)=>{
    if(!effect.stats)return `${translatedModText(effect.text, def.ranges.slice(effect.offset).map(r=>r.min===r.max?r.min:`${r.min}–${r.max}`)) ?? effect.text}（未结算）`;
    const end=def.effects[index+1]?.offset??def.ranges.length;
    const ranges=def.ranges.slice(effect.offset,end).map(({min,max})=>
      min===max?min:`${min}–${max}`);
    return effect.pair
      ? officialModLine(effect.label,ranges.join(' 至 '),{pair:true})
      : officialModLine(effect.label,ranges[0],{percent:effect.scale===100});
  }).join(' · ');
}

function modInfo(def){
  return `${sourceName(def)} · 物等 ${def.level} 起 · 权重 ${def.weight}`;
}

function affixGuide(item,pool,esc){
  if(item.uniqueId||!pool.length)return '';
  const occupied=new Map();
  for(const affix of mods(item)){
    for(const group of modifierGroups(affix))occupied.set(group,affix);
  }
  const best=new Map();
  for(const def of pool){
    if(!best.has(def.series)||best.get(def.series).tier>def.tier)best.set(def.series,def);
  }
  const rows=Array.from(best.values(),def=>{
    const existing=modifierGroups(def).map(group=>occupied.get(group)).find(Boolean);
    const conflict=existing?`与已有 T${existing.tier} 词缀互斥`:'';
    const side=def.side==='prefixes'?'前缀':'后缀';
    return `<li><span>${esc(rangeText(def))}<small>${side} · T${def.tier} · ${esc(modInfo(def))}</small></span>${conflict?`<b>${esc(conflict)}</b>`:''}</li>`;
  }).join('');
  const tier=Math.min(...pool.map(def=>def.tier));
  return `<details class="affix-guide"><summary>可洗词缀 · 最高 T${tier}</summary><ul>${rows}</ul></details>`;
}

// showSockets 只给点击详情弹窗：悬停卡只剩属性文本，孔与连接改在装备
// 图标上悬停覆盖显示（socketOverlayHtml）；铸造中央位同为图标+悬停覆盖。
function plate(s,i,caption,{esc,detail,advanced=false,slot,pool,showSockets=false,compareLabel=''}){
  const {required,available}=wearRequirements(s,i,slot);
  // Official format: quality / damage / crit / speed / range / defence
  // each on its own line, final values after quality and local mods,
  // modified values blue, unmodified white. Requirements one line,
  // unmet entries red.
  const requirementHtml=`<div class="plate-requirements">${requirementLineHtml(required,available)}</div>`;
  const props=gearStats(i,s,true).properties||{defence:{}};
  const propValue=(value,modified,cls='')=>
    `<span class="prop-value${modified?' prop-modified':''}${cls?` ${cls}`:''}">${esc(value)}</span>`;
  const propLine=(name,value,modified=false,cls='')=>
    `<div class="prop-line">${esc(name)}：${propValue(value,modified,cls)}</div>`;
  const propertyLines=[];
  if(catalystApplies(i))
    propertyLines.push(propLine(`品质（${catalystById(i.catalyst.id)?.label||'催化词缀'}）`,`+${i.catalyst.quality}%`,true));
  else if(displayQuality(i))
    propertyLines.push(propLine('品质',`+${displayQuality(i)}%`,true));
  if(props.weapon){
    const w=props.weapon;
    propertyLines.push(propLine('物理伤害',`${Math.round(w.physicalMin)}–${Math.round(w.physicalMax)}`,w.physicalModified));
    const elemental=Object.entries(w.elemental||{}).filter(([element])=>element!=='Chaos');
    if(elemental.length)propertyLines.push(`<div class="prop-line">元素伤害：${elemental.map(([element,[min,max]])=>
      propValue(`${Math.round(min)}–${Math.round(max)}`,true,`prop-${element.toLowerCase()}`)).join('，')}</div>`);
    if(w.elemental?.Chaos)propertyLines.push(propLine('混沌伤害',
      `${Math.round(w.elemental.Chaos[0])}–${Math.round(w.elemental.Chaos[1])}`,true,'prop-chaos'));
    propertyLines.push(propLine('暴击率',`${(w.crit*100).toFixed(2)}%`,w.critModified));
    propertyLines.push(propLine('每秒攻击次数',w.speed.toFixed(2),w.speedModified));
    if(w.range)propertyLines.push(propLine('武器范围',`${number.format(w.range)} 米`));
  }
  for(const [key,name] of [['armor','护甲'],['evasionRating','闪避值'],['energyShield','能量护盾'],['ward','结界']]){
    const entry=props.defence?.[key];
    if(entry)propertyLines.push(propLine(name,number.format(Math.round(entry.value)),entry.modified));
  }
  if(props.block)propertyLines.push(propLine('格挡几率',`${number.format(Math.round(props.block.value*1000)/10)}%`,props.block.modified));
  if(props.movementSpeed)propertyLines.push(propLine('移动速度',`${number.format(props.movementSpeed*100)}%`));
  const properties=propertyLines.join('');
  const special=statuses(i);
  // Default tooltip has no affix labels; Alt advanced shows the
  // prefix/suffix, tier, source and roll ranges. Tier backgrounds and
  // category text colours are a boundary and stay in both views.
  const renderRoll=(title,text,more='',cls='')=>advanced&&title
    ?`<div class="roll${cls?` ${cls}`:''}"><b>${esc(title)}</b><span>${esc(text)}${more?`<small>${esc(more)}</small>`:''}</span></div>`
    :`<div class="roll${cls?` ${cls}`:''} roll-plain"><span>${esc(text)}</span></div>`;
  // 词缀默认加色（2026-12-29 定版）：阶级底色重要 T1 紫、其他 T1
  // 青绿、T2 蓝作背景/边线/标签；类别正文色（武器红/元素蓝/法术绿/
  // 全域紫/有效生命橘/速度青绿/召唤粉/数量金）只给该底子最高档 T1
  // （加粗）与次高档 T2（不加粗），T3+ 原版蓝，不做通用配色。原版
  // 正文：隐式/显式/传奇蓝，工艺/附魔浅蓝，已揭露普通蓝，分裂金，
  // 腐化隐式蓝（状态行红），异能焚界红/灭界青；分裂/工艺/精华等
  // 原版特殊色优先于类别色。未揭露隐匿为原版马赛克，前缀宽后缀窄。
  const innateClass=(type,text)=>type==='腐化'?'roll-corrupted'
    :type==='附魔'||type==='涂油'?'roll-enchant'
    :type==='异能'?(String(text).startsWith('焚界者')?'roll-eldritch-ember':'roll-eldritch-ichor'):'';
  const row=(a,type)=>{
    const range=Number.isFinite(a.min)&&a.max>a.min?`范围 ${fmt(a.stat,a.min)}–${fmt(a.stat,a.max)}`:'';
    return renderRoll(type,label(a),[a.name!==STAT_NAMES[a.stat]&&a.name,range].filter(Boolean).join(' · '),innateClass(type,label(a)));
  };
  const explicit=(affix,side)=>{
    // An unrevealed veiled modifier is unknown: original mosaic graphic,
    // wider for a prefix and thinner for a suffix. The text stays in the
    // DOM for accessibility/search but is visually covered by CSS.
    if(isUnrevealedVeiled(affix))
      return renderRoll([side,'隐匿',affix.fractured&&'分裂'].filter(Boolean).join(' '),
        side==='前'?'隐匿前缀':'隐匿后缀','',
        `roll-veiled roll-veiled-${side==='前'?'prefix':'suffix'}${affix.fractured?' roll-fractured':''}`);
    const spec=pobMod(affix.id);
    const zhName=modNameZh(affix.name);
    const title=[side==='前'?'前缀':'后缀',`T${affix.tier}`,/[A-Za-z]{2,}/.test(zhName)?'':zhName,
      affix.fractured&&'分裂',affix.crafted&&'工艺',affix.unveiled&&'已揭露',affix.elevated&&'升华'].filter(Boolean).join(' ');
    let more='';
    if(advanced){
      const options=spec.source==='explicit'?(pool??=pobModsForItem(i)):pobSpecialModsForItem(i,spec.source);
      const entry=options.find(def=>def.id===affix.id);
      more=[entry&&modInfo(entry),`范围 ${rangeText(spec)}`].filter(Boolean).join(' · ');
    }
    const cls=[affixTierClass(affix,spec),
      affix.fractured?'roll-fractured':affix.crafted?'roll-crafted':affix.unveiled?'roll-unveiled':affix.artisan==='essence'?'roll-essence':'',
      affix.elevated&&'roll-elevated',
      affix.influence&&`roll-influence-${affix.influence}`].filter(Boolean).join(' ');
    return pobModLines(catalystEnhancedAffix(i,affix)).map((line,index)=>
      renderRoll(index?'':title,line,index?'':more,cls)).join('');
  };
  const implicit=innate(i),legend=legendFor(i);
  const legendLines=pobUniqueLines(catalystEnhancedUniqueItem(i));
  // Fixed-value unique lines enhanced by the catalyst: rewrite the
  // shown amount to the enhanced value settlement uses. legendLines
  // aligns with def.lines minus corruption-replaced implicits.
  const fixedUnique=catalystFixedUniqueLines(i);
  if(fixedUnique.length){
    const def=pobUniqueDefinition(i);
    const visible=def.lines.map((line,index)=>index)
      .filter(index=>!(def.lines[index].implicit&&i.corruptionMods?.length));
    for(const entry of fixedUnique){
      const shown=legendLines[visible.indexOf(entry.index)];
      if(!shown)continue;
      let text=shown.text;
      for(const {raw,enhanced} of entry.numbers){
        const sign=Math.sign(entry.scale)||1;
        // Reduced lines show the magnitude ("降低 10%"), so fall back
        // to the absolute token when the signed one is absent.
        let from=String(raw*sign),to=String(enhanced*sign);
        if(!text.includes(from)){from=String(Math.abs(raw));to=String(Math.abs(enhanced));}
        const at=text.lastIndexOf(from);
        if(at>=0)text=text.slice(0,at)+to+text.slice(at+from.length);
      }
      shown.text=text;
    }
  }
  const uniqueRows=implicit=>legendLines.filter(line=>line.implicit===implicit).map(line=>
    renderRoll(implicit?'隐式':'传奇',line.text,'',implicit?'':'roll-unique')).join('');
  const innates=implicit.map(({type,text,name,mod,more})=>mod?row(mod,type)
    :renderRoll(type,advanced?text:text.replace(/^(焚界者|灭界者) \d+ 阶 · /,''),
      more||name,innateClass(type,text))).join('')+uniqueRows(true);
  const explicits=legend?uniqueRows(false):i.prefixes.map(a=>explicit(a,'前')).join('')+i.suffixes.map(a=>explicit(a,'后')).join('');
  const displayName=itemDisplayName(i,legendFor(i));
  const nameLine=i.rarity==='normal'?i.baseName:displayName.replace(` · ${i.baseName}`,'');
  const baseLine=['rare','unique'].includes(i.rarity)?i.baseName:'';
  const shownSpecial=advanced?special:special.filter(status=>['已腐化','镜像'].includes(status));
  return `<section class="plate ${i.rarity}${compareLabel?` plate-${compareLabel==='已装备'?'equipped':'new'}`:''}" aria-label="${esc(caption)}"><header>
    <h3>${esc(nameLine)}</h3>${baseLine&&baseLine!==nameLine?`<div class="plate-base">${esc(baseLine)}</div>`:''}<div class="plate-type">${esc(baseTypeZh(i))}</div></header>
  <div class="foundation">
  ${properties}
  ${requirementHtml}
  ${showSockets?socketBoardHtml(s,i):''}</div>
  ${innates||i.enchant?`<div class="innate">${innates}${i.enchant?row({stat:i.slot==='weapon'?'damagePct':'hpPct',value:i.enchant},'附魔'):''}</div>`:''}
  ${explicits?`<div class="explicit">${explicits}</div>`:''}
  ${abyssSocketCount(i)?`<div class="abyss-sockets">${socketedAbyssJewels(s,i).map((jewel,index)=>{
    const subsumed=i.subsumedModifiers?.[index];
    return renderRoll(`深渊孔 ${index+1}`,subsumed?'已吞噬 · 词缀保留':jewel?`${ABYSS_EYE_NAMES[jewel.base]||''} · ${jewelName(jewel)}`:'空孔');
  }).join('')}</div>`:''}
  <div class="plate-item-level">物品等级：${i.level}</div>
  ${shownSpecial.length?`<footer class="gold">${shownSpecial.map(status=>`<span class="plate-status${['已腐化','镜像'].includes(status)?' plate-status-red':''}">${esc(status)}</span>`).join(' · ')}</footer>`:''}
  ${compareLabel?`<footer class="plate-compare-label">${esc(compareLabel)}</footer>`:''}</section>`;
}
// Abyssal socket panel in the click detail card: each hole shows its
// jewel (click to unsocket) and the free abyss jewels in the jewel bag
// (click to socket into the first empty hole, or replace via unsocket).
function abyssSocketPanel(s,i,esc){
  const socketed=socketedAbyssJewels(s,i);
  const firstEmpty=socketed.findIndex((jewel,index)=>!jewel&&!i.subsumedModifiers?.[index]);
  const candidates=(s.jewelBag||[]).filter(jewel=>jewel.kind==='abyss'
    &&!Object.values(s.jewels||{}).includes(jewel.id)
    &&!jewelInAbyssSocket(s,jewel.id));
  const holes=socketed.map((jewel,index)=>{
    const subsumed=i.subsumedModifiers?.[index];
    if(subsumed)return `<div class="roll"><b>深渊孔 ${index+1}</b><span>已吞噬 · 词缀保留</span></div>`;
    if(jewel)return `<div class="roll"><b>深渊孔 ${index+1}</b><span>${esc(`${ABYSS_EYE_NAMES[jewel.base]||''} · ${jewelName(jewel)}`)}<small class="jewel-affix-lines">${esc(jewelLines(jewel).join(' · '))}</small></span><button class="btn" data-action="abyss-unsocket" data-id="${esc(i.id)}" data-index="${index}">卸下</button></div>`;
    return `<div class="roll"><b>深渊孔 ${index+1}</b><span>空孔</span></div>`;
  }).join('');
  const list=candidates.length?candidates.map(jewel=>
    `<button class="btn" data-action="abyss-socket" data-id="${esc(i.id)}" data-index="${firstEmpty}" data-jewel="${esc(jewel.id)}" ${firstEmpty<0?'disabled':''} data-tip="${esc(jewelLines(jewel).join(' · '))}">${esc(`${ABYSS_EYE_NAMES[jewel.base]||''} · ${jewelName(jewel)}`)}</button>`).join('')
    :'<span class="muted">无深渊珠宝</span>';
  return `<div class="abyss-panel">${holes}<div class="abyss-candidates">${list}</div></div>`;
}
// Hover (detail=false) compares against the worn piece in the target
// slot: candidate plate + worn plate, each labelled at the bottom
// （新装备 / 已装备）, no stat-delta row (2026-12-30). The hover layer
// orders the pair so the candidate sits on the mouse side. The click
// detail card (detail=true) stays single-item with affix guide/actions;
// advanced=true is the hover card with expanded roll ranges.
export function itemDetail(s,i,preferred,esc,{detail=false,advanced=false}={}){
  const equipped=Object.keys(s.equipment).find(k=>s.equipment[k]?.id===i.id);
  const slot=equipped||equipmentTarget(s,i,preferred),name=slotName(slot),id=esc(i.id);
  const pool=detail&&!i.uniqueId?pobModsForItem(i):undefined;
  const swap=equipped?null:previewSwap(s,i,slot);
  const old=!detail&&!equipped?s.equipment[slot]:null;
  const caption=`${equipped?'已装备':old?'新装备':'装备'} · ${name}`;
  const warnings=[];
  if(swap?.reason)warnings.push(swap.reason);
  if(swap?.ok&&swap.skillId!==s.skillId)warnings.push(swap.skillId
    ?`主技能将切换为${SKILLS.find(k=>k.id===swap.skillId)?.name}`
    :'原技能随装备卸下，自动释放将取消');
  if(swap?.removed.length)warnings.push(`将卸下辅助 ${swap.removed.map(id=>SUPPORTS.find(k=>k.id===id)?.name).join('、')}`);
  const panels=old?`<div class="plates paired">${plate(s,i,caption,{esc,advanced,slot,compareLabel:'新装备'})}${plate(s,old,`已装备 · ${name}`,{esc,advanced,slot,compareLabel:'已装备'})}</div>`
    :plate(s,i,caption,{esc,detail,advanced,slot,pool,showSockets:detail});
  const abyssPanel=detail&&abyssSocketCount(i)?abyssSocketPanel(s,i,esc):'';
  const html=`<div class="inspection" style="overflow-wrap:anywhere" data-inspect="${id}" data-slot="${slot}">${warnings.length?`<div class="swap-warning">${esc(warnings.join(' · '))}</div>`:''}${panels}${abyssPanel}${pool?affixGuide(i,pool,esc):''}</div>`;
  if(!detail)return {html};
  const full=s.inventory.length>=effectiveBagLimit(s);
  const inStash=(s.stash||[]).some(x=>x.id===i.id),inBag=s.inventory.some(x=>x.id===i.id);
  const stashBtn=inStash?`<button class="btn" data-action="stash-take" data-id="${id}" ${full?'disabled':''}>${full?'行囊已满':'取出'}</button>`:inBag?`<button class="btn" data-action="stash-put" data-id="${id}">存入仓库</button>`:'';
  const actions=`${stashBtn}${equipped?'':`<button class="btn" data-action="protect" data-id="${id}" aria-pressed="${!!i.protected}">${i.protected?'解锁':'锁定'}</button>${inStash?'':`<button class="btn" data-action="salvage" data-id="${id}" ${i.protected||hasSocketedGems(i)?'disabled':''}>${hasSocketedGems(i)?'镶有宝石不可出售':`出售 · ${esc(gainsText(vendorValue([i]).gains)||'无收益')}`}</button>`}`}<button class="btn" data-action="open-craft" data-id="${id}">工坊</button>${equipped?`<button class="btn primary" data-action="unequip" data-id="${id}" ${full?'disabled':''}>${full?'行囊已满':'卸下'}</button>`:`<button class="btn primary" data-action="equip" data-id="${id}" data-slot="${slot}" ${swap.ok?'':'disabled'}>装备到${name}</button>`}`;
  return {title:name,html,actions};
}
