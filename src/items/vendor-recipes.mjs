// Merchant exchange: official PoE 3.19 vendor recipes as executable
// exchanges. Inputs auto-match unlocked, unequipped pieces in bag+stash
// (locked/equipped are never consumed); executing truly consumes the
// matched inputs and truly produces the result. Systems this game does
// not have (scrolls, Breach rings, scarabs, nets, sextants, Divine
// Vessel items, divination cards) have no fake entries here.
import {currencyName,grantVendorGains,vendorValue,extractRareSet,rareSetReward} from './vendor.mjs';
import {currencyBalance,spendCurrency} from './currency-wallet.mjs';
import {sellBlockReason} from './sell-eligibility.mjs';
import {baseDefinition,ITEM_BASES_ALL,UNIQUE_BASES} from './item-bases.mjs';
import {pobModsForItem,makePobMod} from './pob-mods.mjs';
import {modNameZh} from './equipment-text.mjs';
import {settleItem,itemSize} from './grid-layout.mjs';
import {createGemInstance,GEM_DEFINITIONS} from '../skills/gem-instances.mjs';
import {FLASK_BASES,generateFlask} from './flasks.mjs';
import {ESSENCES,OILS,CATALYSTS} from '../game/league-panels.mjs';
import {freshEntityId} from '../core/entity-ids.mjs';
import {POB_UNIQUE_BY_ID} from './unique-index.mjs';

export const poolItems=s=>[...(s.inventory||[]),...(s.stash||[])]
  .filter(i=>i&&!sellBlockReason(i));
export const poolFlasks=s=>(s.flaskBag||[]).filter(f=>f&&!sellBlockReason(f));
export function poolGems(s){
  const socketed=new Set();
  for(const item of Object.values(s.equipment||{}))
    for(const id of item?.sockets?.gemIds||[])if(id)socketed.add(id);
  return Object.values(s.gemInstances||{}).filter(g=>g&&!socketed.has(g.id));
}
const league=s=>(s.league??={essences:{},oils:{},catalysts:{}});
const ctxUid=(ctx,prefix)=>typeof ctx?.uid==='function'?ctx.uid(prefix):freshEntityId(prefix);
const affixCount=i=>(i.prefixes||[]).length+(i.suffixes||[]).length;
const baseEn=i=>baseDefinition(i)?.english||'';
const isRing=i=>['ring1','ring2','ring'].includes(i.slot);
const maxLink=i=>Math.max(0,...(i.sockets?.linkGroups||[]).map(g=>g.length));
const socketCount=i=>i.sockets?.colors?.length||0;
const hasRgbLink=i=>(i.sockets?.linkGroups||[]).some(g=>{
  const c=new Set(g.map(x=>i.sockets.colors[x]));
  return c.has('红')&&c.has('绿')&&c.has('蓝');});

// ---- input matchers: {label, need, have(s), take(s,ctx)->taken[]} ----
const cur=(id,need=1)=>({kind:'currency',icon:{type:'currency',id},
  label:`${currencyName(id)} ×${need}`,need,
  have:s=>currencyBalance(s,id),
  take:s=>{spendCurrency(s,id,need);return [{currency:id,count:need}];}});
const items=(label,need,pred,sort,icon)=>({kind:'item',icon:icon||{type:'item'},label,need,
  pick:list=>{let l=list.filter(pred);if(sort)l=[...l].sort(sort);
    return l.length>=need?l.slice(0,need):null;},
  have:s=>poolItems(s).filter(pred).length,
  take:s=>{
    let list=poolItems(s).filter(pred);
    if(sort)list=[...list].sort(sort);
    const taken=list.slice(0,need);
    removeItems(s,taken);return taken;}});
const flasks=(label,need,pred,icon)=>({kind:'flask',icon:icon||{type:'flask'},label,need,
  pick:list=>{const l=list.filter(pred);
    return l.length>=need?l.slice(0,need):null;},
  have:s=>poolFlasks(s).filter(pred).length,
  take:s=>{const taken=poolFlasks(s).filter(pred).slice(0,need);
    s.flaskBag=s.flaskBag.filter(f=>!taken.includes(f));return taken;}});
const gems=(label,need,pred,icon)=>({kind:'gem',icon:icon||{type:'gem'},label,need,
  have:s=>poolGems(s).filter(pred).length,
  take:s=>{const taken=poolGems(s).filter(pred).slice(0,need);
    for(const g of taken)delete s.gemInstances[g.id];return taken;}});
const material=(label,need,map,key)=>({kind:'material',icon:{type:'league',key:`${map}:${key}`},label,need,
  have:s=>league(s)[map]?.[key]||0,
  take:s=>{league(s)[map][key]-=need;return [{material:key,count:need}];}});
function removeItems(s,taken){
  // Consume exactly the matched objects without deleting other pieces.
  const takenSet=new Set(taken);
  s.inventory=(s.inventory||[]).filter(i=>!takenSet.has(i));
  s.stash=(s.stash||[]).filter(i=>!takenSet.has(i));
}
const byLevelAsc=(a,b)=>(a.level||0)-(b.level||0);
// Result descriptors carry the real icon source plus the footprint the
// result occupies in the merchant offer grid (figure 1 top lattice).
const baseByEnglish=new Map([...ITEM_BASES_ALL,...UNIQUE_BASES]
  .map(b=>[b.english,b]));
export function baseResultIcon(english,count=1){
  const def=baseByEnglish.get(english);
  const size=def?itemSize({baseId:def.id,slot:def.slot,
    weaponType:def.weaponType}):{w:1,h:1};
  return {type:'base',english,baseId:def?.id,count,...size};
}
const UNIQUE_SLOT_SIZE={body:[2,3],axe:[2,3],bow:[2,4],staff:[2,4],
  shield:[2,2],belt:[2,1],ring:[1,1],amulet:[1,1],quiver:[2,3],
  sword:[2,3],mace:[2,3],helmet:[2,2],gloves:[2,2],boots:[2,2],
  dagger:[1,3],wand:[1,3],claw:[2,2],sceptre:[2,3]};
export function uniqueResultIcon(uniqueId,count=1){
  // Resolve the unique's real base so family-sized gear (tower shield
  // 2x4, round/kite 2x3) occupies its original footprint, same source
  // as grid and filter Width/Height.
  const def=POB_UNIQUE_BY_ID.get(uniqueId);
  if(def?.baseId){
    const size=itemSize({baseId:def.baseId,slot:def.slot,
      weaponType:def.weaponType});
    return {type:'unique',uniqueId,count,...size};
  }
  const slot=String(uniqueId||'').split('/')[2]||'';
  const [w,h]=UNIQUE_SLOT_SIZE[slot]||[1,1];
  return {type:'unique',uniqueId,count,w,h};
}
const flaskResultIcon=(baseId,count=1)=>
  ({type:'flaskBase',baseId,count,w:1,h:2});
const baseByName=new Map([...ITEM_BASES_ALL,...UNIQUE_BASES]
  .map(b=>[b.name,b]));
const itemResultIcon=item=>({type:'item',item,count:1,
  baseId:item.baseId||baseByName.get(item.baseName)?.id,...itemSize(item)});

// ---- result helpers ----
function grant(s,gains){return grantVendorGains(s,gains);}
function addItem(s,item){
  delete item.pos;s.inventory.push(item);settleItem(s,'bag',item);
  return item;
}
// Build a fresh item on a named base via ctx.makeBaseItem when provided
// (engine), else fall back to generateItem + applyBase in engine action.
function baseItem(s,ctx,english,level,rarity='normal'){
  return ctx.makeBaseItem(s,english,level,rarity);
}
function magicWithMod(s,ctx,item,stat,{tierUpFrom=null,maxTier=2}={}){
  const clone=structuredClone(item);
  clone.id=ctxUid(ctx,'item');
  delete clone.pos;
  if(clone.sockets)clone.sockets.gemIds.fill(null);
  if(Array.isArray(clone.abyssJewels))clone.abyssJewels=clone.abyssJewels.map(()=>null);
  clone.rarity='magic';clone.prefixes=[];clone.suffixes=[];
  delete clone.corrupted;delete clone.mirrored;delete clone.influences;
  delete clone.eldritch;delete clone.enchant;delete clone.anointment;
  const defs=[...pobModsForItem(clone,'prefixes'),...pobModsForItem(clone,'suffixes')]
    .filter(d=>d.stat===stat).sort((a,b)=>a.tier-b.tier);
  if(!defs.length)return null;
  let def;
  if(tierUpFrom==null)def=defs.at(-1);
  else def=defs.filter(d=>d.tier>=maxTier&&d.tier<tierUpFrom).at(-1)
    ||defs.find(d=>d.tier===maxTier)||defs[0];
  const affix=makePobMod(clone,def.id,ctx.rng);
  clone[def.side]=[affix];
  clone.name=def.side==='prefixes'
    ?`${modNameZh(def.name)}${clone.baseName}`
    :`${clone.baseName} · ${modNameZh(def.name)}`;
  return addItem(s,clone);
}
const currentTier=(item,stat)=>{
  const a=[...(item.prefixes||[]),...(item.suffixes||[])].find(x=>x.stat===stat);
  return a?a.tier:null;};

const R=(id,group,name,result,inputs,run,opts={})=>({id,group,name,result,inputs,run,...opts});
const currencyRecipe=(id,name,inputs,gains)=>R(id,'通货兑换',name,
  Object.entries(gains).map(([c,n])=>`${currencyName(c)} ×${n}`).join('、'),
  inputs,(s)=>{grant(s,gains);
    return `兑换完成，获得 ${Object.entries(gains).map(([c,n])=>`${currencyName(c)} ×${n}`).join('、')}。`;},
  {gains,resultIcons:Object.entries(gains).map(([c,n])=>({type:'currency',id:c,count:n}))});

function uniqueRecipe(id,name,uniqueId,inputs,levelOf){
  return R(id,'传奇制作',name,name,inputs,(s,ctx,taken)=>{
    const flat=taken.flat();
    const level=levelOf?levelOf(flat):Math.max(1,...flat.map(i=>i.level||1));
    const item=ctx.generateItem(s,Math.max(level,ctx.uniqueDropLevel(uniqueId)),
      'unique',undefined,undefined,uniqueId);
    addItem(s,item);
    return `商人兑换完成，获得传奇「${item.name}」。`;},
    {resultIcons:[uniqueResultIcon(uniqueId)]});
}
const uniqueNamed=(english,label)=>items(label||`传奇「${english}」`,1,
  i=>i.rarity==='unique'&&!i.corrupted
    &&(i.uniqueId||'').endsWith('/'+english),undefined,
  {type:'unique',english});

export const VENDOR_RECIPES=[
  // ---- currency exchange (vendor inventory + downgrade) ----
  currencyRecipe('cur-alchemy','点金石',[cur('regret')],{alchemy:1}),
  currencyRecipe('cur-regret','后悔石',[cur('scour',2)],{regret:1}),
  currencyRecipe('cur-scour','重铸石',[cur('chance',4)],{scour:1}),
  currencyRecipe('cur-chance','机会石',[cur('fusing')],{chance:1}),
  currencyRecipe('cur-fusing','链接石',[cur('jeweller',4)],{fusing:1}),
  currencyRecipe('cur-chromatic','幻色石',[cur('jeweller',3)],{chromatic:1}),
  currencyRecipe('cur-jeweller','工匠石',[cur('alteration',2)],{jeweller:1}),
  currencyRecipe('cur-augment','增幅石',[cur('transmute',4)],{augment:1}),
  currencyRecipe('cur-bauble','玻璃弹珠',[cur('whetstone',8)],{bauble:1}),
  currencyRecipe('cur-whetstone','磨刀石',[cur('armourer',3)],{whetstone:1}),
  currencyRecipe('cur-armourer','护甲片',[cur('whetstone')],{armourer:1}),
  currencyRecipe('cur-jeweller-down','工匠石（降级）',
    [cur('fusing'),cur('chromatic')],{jeweller:1}),
  currencyRecipe('cur-mirror','魔镜拆分',[cur('mirror')],
    {exalt:2,regal:5,divine:1}),

  // ---- sockets / quality / single-item ----
  R('sock-rgb','孔位与品质','红绿蓝相连','幻色石 ×1',
    [items('红绿蓝相连装备',1,i=>hasRgbLink(i))],
    s=>{grant(s,{chromatic:1});return '兑换完成，获得幻色石 ×1。';}),
  R('sock-six','孔位与品质','六孔装备','工匠石 ×7',
    [items('六孔装备',1,i=>socketCount(i)>=6)],
    s=>{grant(s,{jeweller:7});return '兑换完成，获得工匠石 ×7。';}),
  R('sock-6link','孔位与品质','六连装备','链接石 ×20',
    [items('六连装备',1,i=>maxLink(i)>=6)],
    s=>{grant(s,{fusing:20});return '兑换完成，获得链接石 ×20。';}),
  R('qual-armour','孔位与品质','防具品质合计','护甲片 ×1',
    [items('品质防具（合计 ≥40% 或单件普通 20%）',1,
      i=>['helmet','body','gloves','boots','offhand'].includes(i.slot)
        &&(i.quality||0)>0)],
    (s,ctx,taken)=>qualityRun(s,taken,'armourer','护甲片')),
  R('qual-weapon','孔位与品质','武器品质合计','磨刀石 ×1',
    [items('品质武器（合计 ≥40% 或单件普通 20%）',1,
      i=>i.slot==='weapon'&&(i.quality||0)>0)],
    (s,ctx,taken)=>qualityRun(s,taken,'whetstone','磨刀石')),
  R('qual-flask','孔位与品质','药剂品质合计','玻璃弹珠 ×1',
    [flasks('品质药剂（合计 ≥40% 或单瓶普通 20%）',1,f=>(f.quality||0)>0)],
    (s,ctx,taken)=>qualityRun(s,taken,'bauble','玻璃弹珠',true)),
  R('qual-gem','孔位与品质','宝石品质合计','宝石匠的棱石 ×1',
    [gems('品质宝石（合计 ≥40% 或单颗 20%）',1,g=>(g.quality||0)>0)],
    (s,ctx,taken)=>qualityRun(s,taken,'gemcutter','宝石匠的棱石',true)),
  R('six-affix','孔位与品质','六词缀稀有','增幅石 ×1',
    [items('六词缀稀有装备',1,i=>i.rarity==='rare'&&affixCount(i)>=6)],
    s=>{grant(s,{augment:1});return '兑换完成，获得增幅石 ×1。';}),
  R('two-affix-rare','孔位与品质','双词缀稀有','重铸石 ×1',
    [items('双词缀稀有装备',1,i=>i.rarity==='rare'&&affixCount(i)===2)],
    s=>{grant(s,{scour:1});return '兑换完成，获得重铸石 ×1。';}),

  // ---- multiple rares ----
  R('same-name-2','稀有组合','同名稀有 ×2','机会石 ×1',
    [items('同名稀有装备',2,i=>i.rarity==='rare')],
    (s,ctx,taken)=>sameNameRun(s,taken,2,{chance:1},'机会石')),
  R('same-name-3','稀有组合','同名稀有 ×3','点金石 ×1',
    [items('同名稀有装备',3,i=>i.rarity==='rare')],
    (s,ctx,taken)=>sameNameRun(s,taken,3,{alchemy:1},'点金石')),
  R('same-name-2q','稀有组合','同名稀有 ×2（均 20% 品质）','点金石 ×1',
    [items('同名 20% 品质稀有',2,i=>i.rarity==='rare'&&(i.quality||0)>=20)],
    (s,ctx,taken)=>sameNameRun(s,taken,2,{alchemy:1},'点金石')),
  R('same-name-3q','稀有组合','同名稀有 ×3（均 20% 品质）','富豪石 ×1',
    [items('同名 20% 品质稀有',3,i=>i.rarity==='rare'&&(i.quality||0)>=20)],
    (s,ctx,taken)=>sameNameRun(s,taken,3,{regal:1},'富豪石')),
  R('straight-flush','稀有组合','同基底白蓝金','增幅石 ×1',
    [items('同基底普通+魔法+稀有',3,i=>['normal','magic','rare'].includes(i.rarity))],
    (s,ctx,taken)=>flushRun(s,taken,{augment:1},'增幅石')),
  R('straight-flush-q','稀有组合','同基底白蓝金（均 20% 品质）','点金石 ×1',
    [items('同基底 20% 品质白蓝金',3,
      i=>['normal','magic','rare'].includes(i.rarity)&&(i.quality||0)>=20)],
    (s,ctx,taken)=>flushRun(s,taken,{alchemy:1},'点金石')),
  R('straight-flush-u','稀有组合','同基底白蓝金橙','机会石 ×5',
    [items('同基底普通+魔法+稀有+传奇',4,
      i=>['normal','magic','rare','unique'].includes(i.rarity))],
    (s,ctx,taken)=>flushRun(s,taken,{chance:5},'机会石 ×5',true)),
  R('rare-set','稀有组合','整套稀有装备','机会/混沌/富豪石（按最低物等）',
    [items('整套稀有（头/胸/手/脚/腰带/项链/戒指×2/武器组）',9,
      i=>i.rarity==='rare'&&!i.corrupted&&!i.mirrored)],
    (s,ctx,taken)=>rareSetRun(s,taken)),
  R('rare-set-influence','稀有组合','整套同势力稀有','崇高石碎片 ×2',
    [items('整套同势力稀有装备',9,
      i=>i.rarity==='rare'&&i.influences?.length)],
    (s,ctx,taken)=>influenceSetRun(s,taken)),
  R('five-to-one-magic','稀有组合','同基底魔法 ×5','同基底魔法 ×1',
    [items('同基底魔法装备',5,i=>i.rarity==='magic')],
    (s,ctx,taken)=>fiveToOneRun(s,ctx,taken,'magic')),
  R('five-to-one-rare','稀有组合','同基底稀有 ×5','同基底稀有 ×1',
    [items('同基底稀有装备',5,i=>i.rarity==='rare')],
    (s,ctx,taken)=>fiveToOneRun(s,ctx,taken,'rare')),

  // ---- basic item production ----
  ...[['ruby','Ruby Ring','红玉戒指','红'],['topaz','Topaz Ring','黄玉戒指','绿'],
      ['sapphire','Sapphire Ring','蓝玉戒指','蓝']].map(([id,en,zh,color])=>
    R('ring-'+id,'基础物品',zh,zh,
      [items('锻铁戒指',1,i=>baseEn(i)==='Iron Ring'),
       gems(`${color}色宝石`,1,g=>(GEM_DEFINITIONS[g.definitionId]?.attributeColors||[])
         .includes({红:'red',绿:'green',蓝:'blue'}[color]))],
      (s,ctx,taken)=>{const item=baseItem(s,ctx,en,taken[0][0].level||1);
        addItem(s,item);return `兑换完成，获得${zh}。`;})),
  R('ring-prismatic','基础物品','三相戒指','三相戒指',
    [items('双玉戒指（三种组合各一）',3,i=>baseEn(i)==='Two-Stone Ring')],
    (s,ctx,taken)=>{
      const combos=new Set(taken[0].map(i=>JSON.stringify(
        (i.implicits||[]).map(x=>x.stat).sort())));
      if(combos.size<3){restoreItems(s,taken.flat());
        return {ok:false,message:'三枚双玉戒指须为三种不同组合。'};}
      const item=baseItem(s,ctx,'Prismatic Ring',
        Math.min(...taken[0].map(i=>i.level||1)));
      addItem(s,item);return '兑换完成，获得三相戒指。';}),
  ...[['coral','Coral','珊瑚'],['paua','Paua','海灵']].map(([id,en,zh])=>
    R('amulet-'+id,'基础物品',`${zh}护身符`,`稀有${zh}护身符`,
      [items('锻铁戒指（魔法/稀有）',7,
         i=>baseEn(i)==='Iron Ring'&&['magic','rare'].includes(i.rarity)),
       items(`稀有${zh}戒指`,1,
         i=>baseEn(i)===en+' Ring'&&i.rarity==='rare')],
      (s,ctx,taken)=>{const item=baseItem(s,ctx,en+' Amulet',
          taken[1][0].level||1,'rare');
        addItem(s,item);return `兑换完成，获得稀有${zh}护身符。`;})),
  R('amulet-onyx','基础物品','黑曜护身符','黑曜护身符',
    [items('任意项链',1,i=>i.slot==='amulet'),
     gems('红色宝石',1,g=>gemColor(g,'red')),
     gems('绿色宝石',1,g=>gemColor(g,'green')),
     gems('蓝色宝石',1,g=>gemColor(g,'blue'))],
    (s,ctx,taken)=>{const item=baseItem(s,ctx,'Onyx Amulet',
        taken[0][0].level||1);
      if(taken[0][0].influences?.length)item.influences=[...taken[0][0].influences];
      addItem(s,item);return '兑换完成，获得黑曜护身符。';}),
  ...[['agate','Agate Amulet','玛瑙护身符','Amber Amulet','Lapis Amulet','琥珀','海玉'],
      ['turquoise','Turquoise Amulet','绿松石护身符','Jade Amulet','Lapis Amulet','翠玉','海玉'],
      ['citrine','Citrine Amulet','黄晶护身符','Amber Amulet','Jade Amulet','琥珀','翠玉']]
    .map(([id,en,zh,a,b,az,bz])=>
    R('amulet-'+id,'基础物品',zh,zh,
      [items(az+'护身符',1,i=>baseEn(i)===a),
       items(bz+'护身符',1,i=>baseEn(i)===b),cur('transmute')],
      (s,ctx,taken)=>{const item=baseItem(s,ctx,en,
          Math.min(taken[0][0].level||1,taken[1][0].level||1),
          taken[0][0].rarity==='rare'||taken[1][0].rarity==='rare'?'rare'
            :taken[0][0].rarity==='magic'||taken[1][0].rarity==='magic'?'magic':'normal');
        addItem(s,item);return `兑换完成，获得${zh}。`;})) ,

  // ---- crafting mods ----
  R('craft-boots-ms','工艺词缀','移速鞋（升一档）','魔法鞋 · 移速升一档',
    [items('鞋子（普通/魔法/稀有）',1,
       i=>i.slot==='boots'&&['normal','magic','rare'].includes(i.rarity)
         &&!i.corrupted),
     cur('augment'),flasks('水银药剂',1,f=>f.baseId==='silver')],
    (s,ctx,taken)=>craftModRun(s,ctx,taken,'movementSpeed',2)),
  ...[['phys','物理','granite','花岗岩药剂','attackMin'],
      ['fire','火焰','ruby','红玉药剂','attackFireMin'],
      ['cold','冰霜','sapphire','蓝玉药剂','attackColdMin'],
      ['lightning','闪电','topaz','黄玉药剂','attackLightningMin']]
    .map(([id,zh,flask,flaskZh,stat])=>
    R('craft-weapon-'+id,'工艺词缀',`武器附加${zh}（升一档）`,
      `魔法武器 · 附加${zh}升一档`,
      [items('武器（普通/魔法/稀有）',1,
         i=>i.slot==='weapon'&&['normal','magic','rare'].includes(i.rarity)
           &&!i.corrupted),
       cur('augment'),flasks(flaskZh,1,f=>f.baseId===flask)],
      (s,ctx,taken)=>craftModRun(s,ctx,taken,stat,id==='phys'?2:3))),
  R('craft-ring-chaos','工艺词缀','混沌抗性戒指/项链（升一档）',
    '魔法戒指/项链 · 混沌抗性升一档',
    [items('戒指/项链（普通/魔法/稀有）',1,
       i=>(isRing(i)||i.slot==='amulet')
         &&['normal','magic','rare'].includes(i.rarity)&&!i.corrupted),
     cur('augment'),flasks('紫晶药剂',1,f=>f.baseId==='amethyst')],
    (s,ctx,taken)=>craftModRun(s,ctx,taken,'chaosResistance',2)),
  R('craft-rustic','工艺词缀','素布腰带物理武器','魔法武器 · 物理伤害提高',
    [items('任意武器',1,i=>i.slot==='weapon'&&!i.corrupted),
     items('素布腰带（魔法/稀有/传奇）',1,
       i=>baseEn(i)==='Rustic Sash'&&i.rarity!=='normal'),
     cur('whetstone')],
    (s,ctx,taken)=>craftModRun(s,ctx,taken,'physicalPct',null,
      {magic:2,rare:1,unique:0}[taken[1][0].rarity])),
  R('craft-chain','工艺词缀','锁链腰带法术武器','魔法武器 · 法术伤害提高',
    [items('法杖/权杖/匕首/长杖',1,
       i=>i.slot==='weapon'&&!i.corrupted
         &&['wand','sceptre','dagger','staff'].includes(i.weaponType)),
     items('锁链腰带（魔法/稀有/传奇）',1,
       i=>baseEn(i)==='Chain Belt'&&i.rarity!=='normal'),
     cur('whetstone')],
    (s,ctx,taken)=>craftModRun(s,ctx,taken,'spellDamagePct',null,
      {magic:2,rare:1,unique:0}[taken[1][0].rarity])),
  ...[['fire','火焰','fire'],['cold','冰霜','cold'],
      ['lightning','闪电','lightning'],['physical','物理','physical'],
      ['chaos','混沌','chaos']].map(([id,zh,tag])=>
    R('craft-plus1-'+id,'工艺词缀',`+1 ${zh}法术宝石武器`,
      `魔法武器 · +1 ${zh}法术宝石等级`,
      [items('普通法杖/权杖/匕首/长杖',1,
         i=>i.slot==='weapon'&&i.rarity==='normal'&&!i.corrupted
           &&['wand','sceptre','dagger','staff'].includes(i.weaponType)),
       gems(`${zh}标签品质宝石（合计 ≥40%）`,1,
         g=>(g.quality||0)>0&&gemHasTag(g,tag))],
      (s,ctx,taken)=>plusOneRun(s,ctx,taken,
        {fire:'allFireSpellGemLevel',cold:'allColdSpellGemLevel',
         lightning:'allLightningSpellGemLevel',physical:'allPhysicalSpellGemLevel',
         chaos:'allChaosSpellGemLevel'}[id]))),
  R('craft-plus1-minion','工艺词缀','+1 召唤宝石头盔',
    '魔法头盔 · +1 召唤宝石等级',
    [items('普通头盔',1,i=>i.slot==='helmet'&&i.rarity==='normal'&&!i.corrupted),
     gems('召唤标签品质宝石（合计 ≥40%）',1,
       g=>(g.quality||0)>0&&gemHasTag(g,'minion'))],
    (s,ctx,taken)=>plusOneRun(s,ctx,taken,'allMinionSkillGemLevel')),

  // ---- flasks ----
  R('flask-hybrid','药剂','混合药剂','混合药剂',
    [cur('fusing'),
     flasks('生命药剂',1,f=>f.baseId?.startsWith('life-')),
     flasks('魔力药剂',1,f=>f.baseId?.startsWith('mana-'))],
    (s,ctx,taken)=>{const life=taken[1][0];
      const tier=life.baseId.replace('life-','');
      const base=FLASK_BASES.find(b=>b.id==='hybrid-'+tier)
        ||FLASK_BASES.find(b=>b.id==='hybrid-small');
      const flask=generateFlask(ctx.rng,life.level||1,ctxUid(ctx,'flask'));
      flask.baseId=base.id;flask.name=base.name;flask.rarity='normal';
      flask.affixes=[];flask.quality=0;s.flaskBag.push(flask);
      return `兑换完成，获得${base.name}。`;}),
  ...[['life','生命'],['mana','魔力'],['hybrid','混合']].map(([kind,zh])=>
    R('flask-up-'+kind,'药剂',`${zh}药剂三合一升阶`,`下一阶${zh}药剂`,
      [flasks(`同基底${zh}药剂`,3,f=>f.baseId?.startsWith(kind+'-'))],
      (s,ctx,taken)=>flaskUpgradeRun(s,ctx,taken,kind,zh))),
  ...[['jade','翠玉药剂','evasion'],['granite','花岗岩药剂','armour']]
    .map(([id,zh,stat])=>
    R('flask-'+id,'药剂',zh,zh,
      ['ruby','sapphire','topaz'].map(base=>
        flasks(`${base}药剂（带${stat==='armour'?'护甲':'闪避'}词缀）`,1,
          f=>f.baseId===base&&(f.affixes||[]).some(a=>
            String(a.stat||'').toLowerCase().includes(stat)))),
      (s,ctx)=>{
        const flask=generateFlask(ctx.rng,1,ctxUid(ctx,'flask'));
        flask.baseId=id;flask.name=zh;flask.rarity='normal';
        flask.affixes=[];flask.quality=0;s.flaskBag.push(flask);
        return `兑换完成，获得${zh}。`;})),
  R('flask-novice','药剂','新手生命药剂','生命药剂 · 召唤物回复',
    [flasks('任意生命药剂',1,f=>f.baseId?.startsWith('life-')&&!f.corrupted),
     cur('transmute'),
     items('白骨法盾（任意稀有度）',1,i=>baseEn(i)==='Bone Spirit Shield')],
    (s,ctx,taken)=>{const flask=structuredClone(taken[0][0]);
      flask.id=ctxUid(ctx,'flask');
      flask.affixes=[...(flask.affixes||[]).filter(a=>a.stat!=='flaskMinionHeal'),
        {id:'vendor-novice',stat:'flaskMinionHeal',value:.5,
         name:'of the Novice',tier:1}];
      if(flask.rarity==='normal')flask.rarity='magic';
      s.flaskBag.push(flask);
      return '兑换完成，获得带召唤物回复词缀的生命药剂。';}),

  // ---- unique crafting ----
  uniqueRecipe('unique-loreweave','织命者','pob/unique/body/Loreweave',
    [items('传奇戒指',60,i=>i.rarity==='unique'&&isRing(i),byLevelAsc)]),
  uniqueRecipe('unique-kingmaker','王者之刃','pob/unique/axe/Kingmaker',
    [uniqueNamed('Soul Taker','传奇「噬魂者」'),
     uniqueNamed('Heartbreaker','传奇「碎心者」'),cur('fusing')]),
  uniqueRecipe('unique-arborix','阿柏力克斯','pob/unique/bow/Arborix',
    [uniqueNamed('Grelwood Shank'),uniqueNamed('Beltimber Blade'),cur('fusing')]),
  uniqueRecipe('unique-duskdawn','黄昏之辉','pob/unique/staff/Duskdawn',
    [uniqueNamed('Shade of Solaris'),uniqueNamed('Light of Lunaris'),cur('fusing')]),
  uniqueRecipe('unique-magna','大日月蚀','pob/unique/shield/Magna Eclipsis',
    [uniqueNamed('Invictus Solaris'),uniqueNamed('Vix Lunaris'),cur('fusing')]),
  uniqueRecipe('unique-retch','干呕','pob/unique/belt/The Retch',
    [uniqueNamed('Feastbind'),uniqueNamed('Faminebind'),cur('fusing')]),
  uniqueRecipe('unique-taming','驯服','pob/unique/ring/The Taming',
    [uniqueNamed("Berek's Respite"),uniqueNamed("Berek's Pass"),
     uniqueNamed("Berek's Grip")]),
  uniqueRecipe('unique-star','瓦尔克拉斯之星','pob/unique/amulet/Star of Wraeclast',
    [items('传奇红玉戒指',1,i=>i.rarity==='unique'&&baseEn(i)==='Ruby Ring'
       &&!i.corrupted),
     items('黑曜护身符（任意稀有度）',1,i=>baseEn(i)==='Onyx Amulet'),
     gems('20 级腐化闪电传送',1,g=>g.definitionId==='lightning-warp'
       &&g.level>=20&&g.corrupted)]),
  uniqueRecipe('unique-hyrri','希里的叮咬','pob/unique/quiver/Hyrri\'s Bite',
    [items('普通鲨牙箭袋',1,i=>baseEn(i)==='Sharktooth Arrow Quiver'
       &&i.rarity==='normal'),
     items('稀有黑曜护身符',1,i=>baseEn(i)==='Onyx Amulet'&&i.rarity==='rare'),
     gems('箭雨宝石（品质 ≥1%）',1,g=>g.definitionId==='rain-of-arrows'
       &&(g.quality||0)>=1),
     cur('chance')]),
  uniqueRecipe('unique-goddess','女神的蔑视','pob/unique/sword/The Goddess Scorned',
    [items('传奇「束缚女神」20% 品质',1,i=>i.rarity==='unique'
       &&(i.uniqueId||'').endsWith('/The Goddess Bound')&&(i.quality||0)>=20),
     items('优雅剑 20% 品质（非传奇）',1,i=>baseEn(i)==='Elegant Sword'
       &&i.rarity!=='unique'&&(i.quality||0)>=20),
     gems('燃烧辅助（品质 ≥1%）',1,g=>/combustion/.test(g.definitionId)
       &&(g.quality||0)>=1),
     cur('fusing')]),
  uniqueRecipe('unique-cameria','卡梅莉亚的贪婪','pob/unique/mace/Cameria\'s Avarice',
    [uniqueNamed("Cameria's Maul"),
     gems('冰霜之刃辅助 20% 品质',1,g=>/ice-bite/.test(g.definitionId)
       &&(g.quality||0)>=20),
     gems('冰霜之锤 20% 品质',1,g=>g.definitionId==='glacial-hammer'
       &&(g.quality||0)>=20),
     gems('冰矛 20% 品质',1,g=>g.definitionId==='ice-spear'
       &&(g.quality||0)>=20)]),
  R('unique-reroll','传奇制作','传奇三换一重骰','同名传奇 ×1（重骰词缀）',
    [items('同名传奇（未腐化）',3,i=>i.rarity==='unique'&&!i.corrupted)],
    (s,ctx,taken)=>{
      const [a,b,c]=taken[0];
      if(!(a.uniqueId===b.uniqueId&&b.uniqueId===c.uniqueId)){
        restoreItems(s,taken.flat());
        return {ok:false,message:'三件须为同名传奇。'};}
      const item=ctx.generateItem(s,Math.max(a.level||1,
        ctx.uniqueDropLevel(a.uniqueId)),'unique',undefined,undefined,a.uniqueId);
      addItem(s,item);
      return `重骰完成，获得传奇「${item.name}」。`;}),

  // ---- gems / maps / materials / bandit ----
  R('gem-level-down','宝石与地图','宝石降 1 级','宝石等级 -1',
    [gems('未腐化宝石（等级 >1）',1,g=>g.level>1&&!g.corrupted),cur('scour')],
    (s,ctx,taken)=>{const g=taken[0][0];g.level-=1;g.xp=0;
      s.gemInstances[g.id]=g;
      return `兑换完成，${gemName(g)} 降至 ${g.level} 级。`;}),
  R('gem-level-reset','宝石与地图','宝石重置 1 级','宝石等级重置为 1',
    [gems('未腐化宝石（等级 >1）',1,g=>g.level>1&&!g.corrupted),cur('regret')],
    (s,ctx,taken)=>{const g=taken[0][0];g.level=1;g.xp=0;
      s.gemInstances[g.id]=g;
      return `兑换完成，${gemName(g)} 重置为 1 级。`;}),
  R('gem-20q','宝石与地图','20 级宝石换 20% 品质','1 级 20% 品质同名宝石',
    [gems('20 级未腐化宝石',1,g=>g.level>=20&&!g.corrupted
       &&(g.quality||0)<20),cur('gemcutter')],
    (s,ctx,taken)=>{const g=taken[0][0];
      createGemInstance(s,g.definitionId,{level:1,quality:20});
      return `兑换完成，获得 1 级 20% 品质${gemName(g)}。`;}),
  R('gem-blink-mirror','宝石与地图','闪现/镜像箭互换','镜像箭 / 闪现箭',
    [gems('闪现箭或镜像箭',1,g=>['blink-arrow','mirror-arrow']
       .includes(g.definitionId)),cur('alteration')],
    (s,ctx,taken)=>{const from=taken[0][0].definitionId;
      const to=from==='blink-arrow'?'mirror-arrow':'blink-arrow';
      createGemInstance(s,to,{level:taken[0][0].level,
        quality:taken[0][0].quality||0});
      return `兑换完成，获得${to==='mirror-arrow'?'镜像箭':'闪现箭'}。`;}),
  R('map-three','宝石与地图','同名地图 ×3 升阶','高一阶地图 ×1',
    [{kind:'material',icon:{type:'map'},label:'同名地图',need:3,
      have:s=>maxGroup((s.maps||[]).map(m=>m.name)),
      take:s=>{const name=bestGroup((s.maps||[]).map(m=>m.name));
        const taken=s.maps.filter(m=>m.name===name).slice(0,3);
        s.maps=s.maps.filter(m=>!taken.includes(m));return taken;}}],
    (s,ctx,taken)=>{const tier=Math.min(16,
        Math.max(...taken[0].map(m=>m.tier))+1);
      const map=ctx.generateMap(s,tier);ctx.storeMap(s,map);
      return `兑换完成，获得 T${tier} 地图「${map.name}」。`;}),
  R('essence-up','宝石与地图','精华三合一升阶','下一阶同种精华',
    [{kind:'material',icon:{type:'league',key:'essences:greed-7'},label:'同种同阶精华',need:3,
      have:s=>Math.max(0,...ESSENCES.filter(e=>e.tier<7)
        .map(e=>essenceHave(s,e))),
      take:s=>{const e=ESSENCES.filter(x=>x.tier<7)
          .find(x=>essenceHave(s,x)>=3);
        essenceTake(s,e,3);return [e];}}],
    (s,ctx,taken)=>{const next=ESSENCES.find(e=>e.type===taken[0][0].type
        &&e.tier===taken[0][0].tier+1);
      league(s).essences[next.key]=(league(s).essences[next.key]||0)+1;
      return `兑换完成，获得${next.nameZh}。`;}),
  R('oil-up','宝石与地图','圣油三合一升阶','下一阶圣油',
    [{kind:'material',icon:{type:'league',key:'oils:golden'},label:'同种圣油',need:3,
      have:s=>Math.max(0,...OILS.slice(0,-1).map(o=>league(s).oils?.[o.id]||0)),
      take:s=>{const o=OILS.slice(0,-1)
          .find(x=>(league(s).oils?.[x.id]||0)>=3);
        league(s).oils[o.id]-=3;return [o];}}],
    (s,ctx,taken)=>{const idx=OILS.findIndex(o=>o.id===taken[0][0].id);
      const next=OILS[idx+1];
      league(s).oils[next.id]=(league(s).oils[next.id]||0)+1;
      return `兑换完成，获得${next.nameZh||next.name}。`;}),
  R('catalyst-reroll','宝石与地图','催化剂三换一','随机催化剂 ×1',
    [{kind:'material',icon:{type:'league',key:'catalysts:abrasive'},label:'同种催化剂',need:3,
      have:s=>Math.max(0,...CATALYSTS.map(c=>league(s).catalysts?.[c.id]||0)),
      take:s=>{const c=CATALYSTS.find(x=>(league(s).catalysts?.[x.id]||0)>=3);
        league(s).catalysts[c.id]-=3;return [c];}}],
    (s,ctx,taken)=>{const pool=CATALYSTS.filter(c=>c.id!==taken[0][0].id);
      const next=pool[Math.floor(ctx.rng()*pool.length)];
      league(s).catalysts[next.id]=(league(s).catalysts[next.id]||0)+1;
      return `兑换完成，获得${next.nameZh||next.name}。`;}),
  ...[['kraityn','克雷顿','Jade Amulet','翠玉'],['alira','阿莉亚','Lapis Amulet','海玉'],
      ['oak','欧克','Amber Amulet','琥珀'],['killAll','杀死全部盗贼','Onyx Amulet','黑曜']]
    .map(([id,zh,en,az])=>
    R('bandit-'+id,'宝石与地图',`盗贼改选 · ${zh}`,`盗贼选择改为${zh}`,
      [cur('regret',20),items(az+'护身符',1,i=>baseEn(i)===en)],
      s=>{s.bandit=id;return `兑换完成，盗贼选择已改为「${zh}」。`;})),
];

function gemColor(g,color){
  return (GEM_DEFINITIONS[g.definitionId]?.attributeColors||[]).includes(color);}
function gemHasTag(g,tag){
  const def=GEM_DEFINITIONS[g.definitionId];
  return (def?.tags||[]).some(t=>String(t).toLowerCase().includes(tag));}
function gemName(g){return GEM_DEFINITIONS[g.definitionId]?.name||g.definitionId;}
function maxGroup(values){
  const counts=new Map();
  for(const v of values)counts.set(v,(counts.get(v)||0)+1);
  return Math.max(0,...counts.values());}
function bestGroup(values){
  const counts=new Map();
  for(const v of values)counts.set(v,(counts.get(v)||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0];}
function essenceHave(s,e){
  return (league(s).essences?.[e.key]||0)+(league(s).essences?.[e.id]||0);}
function essenceTake(s,e,n){
  for(const key of [e.key,e.id]){
    const take=Math.min(n,league(s).essences?.[key]||0);
    league(s).essences[key]-=take;n-=take;if(!n)break;}}
function restoreItems(s,taken){
  for(const item of taken)if(item?.id&&item.slot)addItem(s,item);}

// Quality recipes consume enough pieces to reach 40% total (or one
// normal 20% piece). The guide matcher guarantees one candidate and
// this step pulls the rest from the pool; the sell window stages every
// piece up front, so taken may already hold the whole combination.
function qualityRun(s,taken,orb,orbZh,flaskOrGem=false){
  const staged=taken.flat();
  const first=staged[0];
  const armourSlots=['helmet','body','gloves','boots','offhand'];
  const pool=flaskOrGem
    ?(first.baseId?poolFlasks(s):poolGems(s))
      .filter(x=>(x.quality||0)>0&&!staged.includes(x))
    :poolItems(s).filter(i=>(i.quality||0)>0&&!staged.includes(i)
      &&(orb==='armourer'?armourSlots.includes(i.slot)
        :orb==='whetstone'?i.slot==='weapon':i.slot===first.slot));
  const single=staged.length===1&&first.rarity==='normal'
    &&(first.quality||0)>=20;
  let total=staged.reduce((n,x)=>n+(x.quality||0),0);
  const extra=[];
  if(!single&&total<40){
    for(const cand of [...pool].sort((a,b)=>(b.quality||0)-(a.quality||0))){
      if(total>=40)break;
      extra.push(cand);total+=cand.quality||0;
    }
    if(total<40){
      if(flaskOrGem){if(first.baseId)s.flaskBag.push(...staged);
        else for(const g of staged)s.gemInstances[g.id]=g;}
      else restoreItems(s,staged);
      return {ok:false,message:`品质合计不足 40%（当前可凑 ${total}%），未消耗。`};
    }
    if(flaskOrGem){
      if(first.baseId)s.flaskBag=s.flaskBag.filter(f=>!extra.includes(f));
      else for(const g of extra)delete s.gemInstances[g.id];
    }else removeItems(s,extra);
  }
  grant(s,{[orb]:1});
  return `兑换完成，获得${orbZh} ×1。`;
}
function sameNameRun(s,taken,need,gains,label){
  const name=bestGroup(poolItems(s).concat(taken.flat())
    .filter(i=>i.rarity==='rare').map(i=>i.name));
  const all=[...taken.flat(),
    ...poolItems(s).filter(i=>i.rarity==='rare'&&i.name===name)];
  const chosen=all.filter(i=>i.name===name).slice(0,need);
  if(chosen.length<need){
    restoreItems(s,taken.flat());
    return {ok:false,message:`同名稀有不足 ${need} 件，未消耗。`};}
  removeItems(s,chosen.filter(i=>!taken.flat().includes(i)));
  grant(s,gains);
  return `兑换完成，获得${label}。`;
}
function flushRun(s,taken,gains,label,withUnique=false){
  const rarities=withUnique?['normal','magic','rare','unique']
    :['normal','magic','rare'];
  const all=[...taken.flat(),...poolItems(s)];
  const byBase=new Map();
  for(const item of all){
    if(!rarities.includes(item.rarity))continue;
    if(!byBase.has(item.baseName))byBase.set(item.baseName,new Map());
    const m=byBase.get(item.baseName);
    if(!m.has(item.rarity))m.set(item.rarity,item);
  }
  const found=[...byBase.values()].find(m=>rarities.every(r=>m.has(r)));
  if(!found){restoreItems(s,taken.flat());
    return {ok:false,message:'没有同基底的完整稀有度组合，未消耗。'};}
  const chosen=rarities.map(r=>found.get(r));
  removeItems(s,chosen.filter(i=>!taken.flat().includes(i)));
  grant(s,gains);
  return `兑换完成，获得${label}。`;
}
function rareSetRun(s,taken){
  const pool=[...taken.flat(),...poolItems(s)
    .filter(i=>i.rarity==='rare'&&!i.corrupted&&!i.mirrored)];
  const set=extractRareSet([...pool]);
  if(!set){restoreItems(s,taken.flat());
    return {ok:false,message:'整套稀有不完整（缺部位），未消耗。'};}
  removeItems(s,set.filter(i=>!taken.flat().includes(i)));
  const {lowest,orb,count}=rareSetReward(set);
  grant(s,{[orb]:count});
  return `整套兑换完成（最低物等 ${lowest}），获得${currencyName(orb)} ×${count}。`;
}
function influenceSetRun(s,taken){
  const influences=['shaper','elder','crusader','redeemer','hunter','warlord'];
  for(const inf of influences){
    const pool=[...taken.flat(),...poolItems(s)]
      .filter(i=>i.rarity==='rare'&&i.influences?.includes(inf));
    const set=extractRareSet([...pool]);
    if(set){
      removeItems(s,set.filter(i=>!taken.flat().includes(i)));
      grant(s,{'exalt-shard':2});
      return '势力整套兑换完成，获得崇高石碎片 ×2。';}
  }
  restoreItems(s,taken.flat());
  return {ok:false,message:'没有整套同势力稀有装备，未消耗。'};
}
function fiveToOneRun(s,ctx,taken,rarity){
  const all=[...taken.flat(),...poolItems(s).filter(i=>i.rarity===rarity)];
  const name=bestGroup(all.map(i=>i.baseName));
  const chosen=all.filter(i=>i.baseName===name).slice(0,5);
  if(chosen.length<5){restoreItems(s,taken.flat());
    return {ok:false,message:`同基底${rarity==='rare'?'稀有':'魔法'}不足 5 件，未消耗。`};}
  removeItems(s,chosen.filter(i=>!taken.flat().includes(i)));
  const level=Math.min(...chosen.map(i=>i.level||1));
  const item=baseItem(s,ctx,baseEn(chosen[0]),level,rarity);
  addItem(s,item);
  return `五换一完成，获得${item.name}。`;
}
function craftModRun(s,ctx,taken,stat,maxTier,fixedTierFrom=null){
  const item=taken[0][0];
  const from=fixedTierFrom!=null?fixedTierFrom+2:currentTier(item,stat);
  const made=magicWithMod(s,ctx,item,stat,
    {tierUpFrom:from,maxTier:maxTier??1});
  if(!made){restoreItems(s,[item]);
    return {ok:false,message:'该基底无法生成目标词缀，未消耗装备（通货/药剂已消耗）。'};}
  return `工艺完成，获得${made.name}。`;
}
function plusOneRun(s,ctx,taken,stat){
  // Quality gems must total 40%: pull more matching gems if needed.
  const first=taken[1][0];
  let total=first.quality||0;const extra=[];
  if(total<40){
    for(const g of poolGems(s)){
      if(total>=40)break;
      if((g.quality||0)>0){extra.push(g);total+=g.quality||0;}
    }
    if(total<40){restoreItems(s,[taken[0][0]]);
      s.gemInstances[first.id]=first;
      return {ok:false,message:`品质宝石合计不足 40%（当前 ${total}%），未消耗。`};}
    for(const g of extra)delete s.gemInstances[g.id];
  }
  const made=magicWithMod(s,ctx,taken[0][0],stat,{});
  if(!made){restoreItems(s,[taken[0][0]]);
    return {ok:false,message:'该基底无法生成 +1 宝石等级词缀。'};}
  return `工艺完成，获得${made.name}。`;
}
function flaskUpgradeRun(s,ctx,taken,kind,zh){
  const all=[...taken.flat(),...poolFlasks(s)
    .filter(f=>f.baseId?.startsWith(kind+'-'))];
  const baseId=bestGroup(all.map(f=>f.baseId));
  const chosen=all.filter(f=>f.baseId===baseId).slice(0,3);
  const order=FLASK_BASES.filter(b=>b.id.startsWith(kind+'-'));
  const idx=order.findIndex(b=>b.id===baseId);
  if(chosen.length<3||idx<0||idx>=order.length-1
      ||(kind!=='hybrid'&&/divine|eternal/.test(order[idx+1].id))){
    s.flaskBag.push(...taken.flat());
    return {ok:false,message:`同基底${zh}药剂不足 3 瓶或已到可合成上限，未消耗。`};}
  s.flaskBag=s.flaskBag.filter(f=>!chosen.includes(f)
    ||taken.flat().includes(f));
  s.flaskBag=s.flaskBag.filter(f=>!taken.flat().includes(f));
  const next=order[idx+1];
  const flask=generateFlask(ctx.rng,
    Math.min(...chosen.map(f=>f.level||1)),ctxUid(ctx,'flask'));
  flask.baseId=next.id;flask.name=next.name;
  flask.rarity=chosen.every(f=>f.rarity==='magic')?'magic':'normal';
  flask.affixes=flask.rarity==='magic'?flask.affixes||[]:[];
  flask.quality=0;s.flaskBag.push(flask);
  return `兑换完成，获得${next.name}。`;
}

export function vendorRecipeStatus(s){
  const itemPool=poolItems(s),flaskPool=poolFlasks(s);
  const matchers=new Map(stagedMatchers().map(m=>[m.recipe.id,m]));
  return VENDOR_RECIPES.map(recipe=>{
    const inputs=recipe.inputs.map(input=>({
      label:input.label,need:input.need,kind:input.kind||'custom',
      icon:input.icon||null,
      have:Math.min(input.have(s),input.need)}));
    const matcher=matchers.get(recipe.id);
    return {id:recipe.id,group:recipe.group,name:recipe.name,
      result:recipe.result,resultIcons:recipe.resultIcons||null,inputs,
      stageable:inputs.every(i=>i.kind==='item'||i.kind==='flask'),
      ready:inputs.every(i=>i.have>=i.need)
        &&(!matcher||Boolean(matcher.find(itemPool,flaskPool)))};
  });
}
export function executeVendorRecipe(s,id,ctx){
  const recipe=VENDOR_RECIPES.find(r=>r.id===id);
  if(!recipe)return {ok:false,message:'未知兑换配方。'};
  for(const input of recipe.inputs)
    if(input.have(s)<input.need)
      return {ok:false,message:`材料不足：${input.label}（持有 ${input.have(s)}/${input.need}）。`};
  // The guide and sell window must select the same complete combination.
  // Match before consuming, then run only against those exact pieces.
  const matcher=stagedMatchers().find(m=>m.recipe===recipe);
  if(matcher){
    const found=matcher.find(poolItems(s),poolFlasks(s));
    if(!found)return {ok:false,message:'材料不符合该配方的组合要求，未消耗。'};
    const selected=new Set(found.taken.flat());
    if(found.flaskTaken)s.flaskBag=s.flaskBag.filter(f=>!selected.has(f));
    else removeItems(s,[...selected]);
    const result=runMatchedRecipe(s,recipe,found.taken,ctx);
    return result&&typeof result==='object'?result:{ok:true,message:result};
  }
  const taken=recipe.inputs.map(input=>input.take(s,ctx));
  const result=recipe.run(s,ctx,taken);
  if(result&&typeof result==='object')return result;
  return {ok:true,message:result};
}


const curIcon=(id,count=1)=>({type:'currency',id,count,w:1,h:1});
const RESULT_ICONS={
  'sock-rgb':[curIcon('chromatic')],'sock-six':[curIcon('jeweller',7)],
  'sock-6link':[curIcon('fusing',20)],'qual-armour':[curIcon('armourer')],
  'qual-weapon':[curIcon('whetstone')],'qual-flask':[curIcon('bauble')],
  'qual-gem':[curIcon('gemcutter')],'six-affix':[curIcon('augment')],
  'two-affix-rare':[curIcon('scour')],'same-name-2':[curIcon('chance')],
  'same-name-3':[curIcon('alchemy')],'same-name-2q':[curIcon('alchemy')],
  'same-name-3q':[curIcon('regal')],'straight-flush':[curIcon('augment')],
  'straight-flush-q':[curIcon('alchemy')],
  'straight-flush-u':[curIcon('chance',5)],
  'rare-set':[curIcon('chaos')],
  'rare-set-influence':[curIcon('exalt-shard',2)],
  'five-to-one-magic':[{type:'item',slot:'body',w:2,h:3}],
  'five-to-one-rare':[{type:'item',slot:'body',w:2,h:3}],
  'ring-ruby':[baseResultIcon('Ruby Ring')],
  'ring-topaz':[baseResultIcon('Topaz Ring')],
  'ring-sapphire':[baseResultIcon('Sapphire Ring')],
  'ring-prismatic':[baseResultIcon('Prismatic Ring')],
  'amulet-coral':[baseResultIcon('Coral Amulet')],
  'amulet-paua':[baseResultIcon('Paua Amulet')],
  'amulet-onyx':[baseResultIcon('Onyx Amulet')],
  'amulet-agate':[baseResultIcon('Agate Amulet')],
  'amulet-turquoise':[baseResultIcon('Turquoise Amulet')],
  'amulet-citrine':[baseResultIcon('Citrine Amulet')],
  'craft-boots-ms':[{type:'item',slot:'boots',w:2,h:2}],
  'craft-ring-chaos':[baseResultIcon('Coral Ring')],
  'craft-plus1-minion':[{type:'item',slot:'helmet',w:2,h:2}],
  'flask-hybrid':[flaskResultIcon('hybrid-small')],
  'flask-up-life':[flaskResultIcon('life-medium')],
  'flask-up-mana':[flaskResultIcon('mana-medium')],
  'flask-up-hybrid':[flaskResultIcon('hybrid-medium')],
  'flask-jade':[flaskResultIcon('jade')],
  'flask-granite':[flaskResultIcon('granite')],
  'flask-novice':[flaskResultIcon('life-medium')],
  'unique-reroll':[{type:'item',slot:'body',w:2,h:3}],
  'gem-level-down':[{type:'gem',w:1,h:1}],
  'gem-level-reset':[{type:'gem',w:1,h:1}],
  'gem-20q':[{type:'gem',w:1,h:1}],
  'gem-blink-mirror':[{type:'gem',w:1,h:1}],
  'map-three':[{type:'map',w:1,h:1}],
  'essence-up':[{type:'league',key:'essences:greed-7',w:1,h:1}],
  'oil-up':[{type:'league',key:'oils:golden',w:1,h:1}],
  'catalyst-reroll':[{type:'league',key:'catalysts:abrasive',w:1,h:1}],
  'bandit-kraityn':[baseResultIcon('Jade Amulet')],
  'bandit-alira':[baseResultIcon('Lapis Amulet')],
  'bandit-oak':[baseResultIcon('Amber Amulet')],
  'bandit-killAll':[baseResultIcon('Onyx Amulet')],
};
for(const id of ['craft-weapon-phys','craft-weapon-fire','craft-weapon-cold',
  'craft-weapon-lightning','craft-rustic','craft-chain','craft-plus1-fire',
  'craft-plus1-cold','craft-plus1-lightning','craft-plus1-physical',
  'craft-plus1-chaos'])
  RESULT_ICONS[id]=[{type:'item',slot:'weapon',w:2,h:3}];
for(const recipe of VENDOR_RECIPES)
  if(!recipe.resultIcons&&RESULT_ICONS[recipe.id])
    recipe.resultIcons=RESULT_ICONS[recipe.id];

// ---- sell window (official vendor window): staged bag items/flasks,
// recipes auto-match against exactly what was put in the window; the
// rest pays the ordinary vendor value (rare set + per-item recipes).
const groupBy=(list,key)=>{const m=new Map();
  for(const x of list){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x);}
  return m;};
let matcherCache;
function stagedMatchers(){
  if(matcherCache)return matcherCache;
  const byId=id=>VENDOR_RECIPES.find(r=>r.id===id);
  const M=(id,gains,find,offer)=>({recipe:byId(id),gains,find,offer});
  const sameName=(need,quality)=>items=>{
    const pool=items.filter(i=>i.rarity==='rare'
      &&(!quality||(i.quality||0)>=20));
    for(const group of groupBy(pool,i=>i.name).values())
      if(group.length>=need)return {taken:[group.slice(0,need)]};
    return null;};
  const flush=(rarities,quality)=>items=>{
    for(const group of groupBy(items.filter(i=>rarities.includes(i.rarity)
      &&(!quality||(i.quality||0)>=20)),
      i=>i.baseName).values()){
      const chosen=rarities.map(r=>group.find(i=>i.rarity===r));
      if(chosen.every(Boolean))return {taken:[chosen]};}
    return null;};
  const five=rarity=>items=>{
    for(const group of groupBy(items.filter(i=>i.rarity===rarity),
      i=>i.baseName).values())
      if(group.length>=5){
        const taken=group.slice(0,5);
        return {taken:[taken],offer:[itemResultIcon(taken[0])]};}
    return null;};
  const named=english=>items=>items.find(i=>i.rarity==='unique'
    &&!i.corrupted&&(i.uniqueId||'').endsWith('/'+english))||null;
  // Quality total: one normal 20% piece, or enough pieces to reach
  // 40% (highest quality first so the window keeps the leftovers).
  const qualityTotal=pred=>list=>{
    const pool=list.filter(x=>pred(x)&&(x.quality||0)>0);
    const single=pool.find(x=>x.rarity==='normal'&&(x.quality||0)>=20);
    if(single)return {taken:[[single]]};
    const chosen=[];let total=0;
    for(const cand of [...pool].sort((a,b)=>(b.quality||0)-(a.quality||0))){
      if(total>=40)break;
      chosen.push(cand);total+=cand.quality||0;
    }
    return total>=40?{taken:[chosen]}:null;};
  const armourSlots=['helmet','body','gloves','boots','offhand'];
  // Specific combinations match before generic same-name/flush ones,
  // so staging a recipe from the guide yields that recipe's result.
  return matcherCache=[
    M('unique-loreweave',null,items=>{
      const rings=items.filter(i=>i.rarity==='unique'&&isRing(i))
        .sort(byLevelAsc);
      return rings.length>=60?{taken:[rings.slice(0,60)]}:null;}),
    M('unique-taming',null,items=>{
      const parts=["Berek's Respite","Berek's Pass","Berek's Grip"]
        .map(en=>named(en)(items));
      return parts.every(Boolean)?{taken:parts.map(p=>[p])}:null;}),
    M('unique-reroll',null,items=>{
      for(const group of groupBy(items.filter(i=>i.rarity==='unique'
        &&!i.corrupted),i=>i.uniqueId).values())
        if(group.length>=3){
          const taken=group.slice(0,3);
          return {taken:[taken],offer:[itemResultIcon(taken[0])]};}
      return null;}),
    M('rare-set-influence',{'exalt-shard':2},items=>{
      for(const inf of ['shaper','elder','crusader','redeemer','hunter','warlord']){
        const set=extractRareSet(items.filter(i=>i.rarity==='rare'
          &&i.influences?.includes(inf)));
        if(set)return {taken:[set]};}
      return null;}),
    M('rare-set',null,items=>{
      const set=extractRareSet(items.filter(i=>i.rarity==='rare'
        &&!i.corrupted&&!i.mirrored));
      if(!set)return null;
      const {orb,count}=rareSetReward(set);
      return {taken:[set],gains:{[orb]:count}};}),
    M('qual-armour',{armourer:1},
      qualityTotal(i=>armourSlots.includes(i.slot))),
    M('qual-weapon',{whetstone:1},qualityTotal(i=>i.slot==='weapon')),
    M('qual-flask',{bauble:1},(items,flasks)=>{
      const found=qualityTotal(()=>true)(flasks);
      return found?{...found,flaskTaken:true}:null;}),
    ...[['amulet-coral','Coral Ring'],['amulet-paua','Paua Ring']]
      .map(([id,ring])=>M(id,null,items=>{
        const iron=items.filter(i=>baseEn(i)==='Iron Ring'
          &&['magic','rare'].includes(i.rarity));
        const rare=items.find(i=>baseEn(i)===ring&&i.rarity==='rare');
        return iron.length>=7&&rare
          ?{taken:[iron.slice(0,7),[rare]]}:null;})),
    M('ring-prismatic',null,items=>{
      const rings=items.filter(i=>baseEn(i)==='Two-Stone Ring');
      const seen=new Map();
      for(const ring of rings){
        const combo=JSON.stringify((ring.implicits||[])
          .map(x=>x.stat).sort());
        if(!seen.has(combo))seen.set(combo,ring);}
      return seen.size>=3?{taken:[[...seen.values()].slice(0,3)]}:null;}),
    ...['life','mana','hybrid'].map(kind=>M('flask-up-'+kind,null,
      (items,flasks)=>{
        const order=FLASK_BASES.filter(b=>b.id.startsWith(kind+'-'));
        for(const group of groupBy(flasks.filter(f=>
          f.baseId?.startsWith(kind+'-')),f=>f.baseId).values()){
          const idx=order.findIndex(b=>b.id===group[0].baseId);
          if(group.length>=3&&idx>=0&&idx<order.length-1
            &&(kind==='hybrid'||!/divine|eternal/.test(order[idx+1].id)))
            return {taken:[group.slice(0,3)],flaskTaken:true,
              offer:[flaskResultIcon(order[idx+1].id)]};}
        return null;})),
    ...[['flask-jade','evasion'],['flask-granite','armour']]
      .map(([id,stat])=>M(id,null,(items,flasks)=>{
        const parts=['ruby','sapphire','topaz'].map(base=>
          flasks.find(f=>f.baseId===base&&(f.affixes||[]).some(a=>
            String(a.stat||'').toLowerCase().includes(stat))));
        return parts.every(Boolean)
          ?{taken:parts.map(p=>[p]),flaskTaken:true}:null;})),
    M('five-to-one-rare',null,five('rare')),
    M('five-to-one-magic',null,five('magic')),
    M('straight-flush-u',{chance:5},flush(['normal','magic','rare','unique'])),
    M('straight-flush-q',{alchemy:1},flush(['normal','magic','rare'],true)),
    M('straight-flush',{augment:1},flush(['normal','magic','rare'])),
    M('same-name-3q',{regal:1},sameName(3,true)),
    M('same-name-3',{alchemy:1},sameName(3,false)),
    M('same-name-2q',{alchemy:1},sameName(2,true)),
    M('same-name-2',{chance:1},sameName(2,false)),
  ].filter(m=>m.recipe);
}
// Preview the vendor offer for the staged window contents.
export function stagedOffer(items,flasks){
  let restItems=[...items],restFlasks=[...flasks];
  const matches=[];
  for(const matcher of stagedMatchers()){
    for(;;){
      const found=matcher.find(restItems,restFlasks);
      if(!found)break;
      const consumedItems=found.flaskTaken?[]:found.taken.flat();
      const consumedFlasks=found.flaskTaken?found.taken.flat():[];
      restItems=restItems.filter(i=>!consumedItems.includes(i));
      restFlasks=restFlasks.filter(f=>!consumedFlasks.includes(f));
      matches.push({recipe:matcher.recipe,taken:found.taken,
        flaskTaken:!!found.flaskTaken,
        gains:found.gains??matcher.gains,
        // Item/flask results occupy offer-grid cells at their real
        // footprint; currency results are represented once by the
        // total gains cells, never duplicated per recipe.
        offer:found.offer??matcher.offer
          ??(matcher.recipe.resultIcons||[])
            .filter(d=>d.type!=='currency'),
        items:consumedItems,flasks:consumedFlasks});
    }
  }
  const rest=vendorValue([...restItems,...restFlasks]);
  const gains={...rest.gains};
  for(const m of matches)for(const [id,n] of Object.entries(m.gains||{}))
    gains[id]=(gains[id]||0)+n;
  return {matches,restItems,restFlasks,gains,
    recipes:[...matches.map(m=>`${m.recipe.name} → ${m.recipe.result}`),
      ...rest.recipes]};
}
// Execute the staged sale: matched recipes run with the pool restricted
// to exactly the consumed pieces (nothing outside the window is eaten),
// the rest pays ordinary vendor value. Staged pieces must be in the bag.
export function executeStagedSale(s,itemIds,flaskIds,ctx){
  const items=(itemIds||[]).map(id=>(s.inventory||[]).find(i=>i.id===id));
  const flasks=(flaskIds||[]).map(id=>(s.flaskBag||[]).find(f=>f.id===id));
  if(items.some(i=>!i)||flasks.some(f=>!f))
    return {ok:false,message:'出售窗里有物品不在行囊中，未出售。'};
  const selected=new Set([...items,...flasks]);
  if(selected.size!==items.length+flasks.length)
    return {ok:false,message:'出售窗里有重复物品，未出售。'};
  if([...items,...flasks].some(i=>sellBlockReason(i)==='protected'))
    return {ok:false,message:'出售窗里有锁定物品，解锁后才能出售。'};
  if(items.some(i=>sellBlockReason(i)==='socketed'))
    return {ok:false,message:'出售窗里有镶宝石装备，先卸下宝石才能出售。'};
  if(!items.length&&!flasks.length)
    return {ok:false,message:'出售窗是空的。'};
  const offer=stagedOffer(items,flasks);
  s.inventory=s.inventory.filter(i=>!selected.has(i));
  s.flaskBag=(s.flaskBag||[]).filter(f=>!selected.has(f));
  const messages=[];
  for(const match of offer.matches){
    const result=runMatchedRecipe(s,match.recipe,match.taken,ctx);
    messages.push(result&&typeof result==='object'?result.message:result);
  }
  const restGains=vendorValue([...offer.restItems,...offer.restFlasks]).gains;
  const received=grantVendorGains(s,restGains);
  const gainsText=Object.entries(received).filter(([,n])=>n>0)
    .map(([id,n])=>`${currencyName(id)} ×${n}`).join('、');
  if(gainsText)messages.push(`出售其余 ${offer.restItems.length
    +offer.restFlasks.length} 件，获得 ${gainsText}。`);
  return {ok:true,offer,message:messages.filter(Boolean).join(' ')};
}

function runMatchedRecipe(s,recipe,taken,ctx){
  const saved={inventory:s.inventory,stash:s.stash,flaskBag:s.flaskBag};
  s.inventory=[];s.stash=[];s.flaskBag=[];
  let result,producedItems,producedFlasks;
  try{
    result=recipe.run(s,ctx,taken);
    producedItems=s.inventory;producedFlasks=s.flaskBag;
  }finally{
    s.inventory=saved.inventory;s.stash=saved.stash;s.flaskBag=saved.flaskBag;
  }
  for(const item of producedItems)addItem(s,item);
  s.flaskBag.push(...producedFlasks);
  return result;
}

// Guide click on an item/flask recipe: which bag pieces go into the
// sell window. Only bag pieces can be staged; stash pieces must be
// taken out first. Returns null when the bag alone cannot fill it.
export function stageRecipeInputs(s,id){
  const recipe=VENDOR_RECIPES.find(r=>r.id===id);
  if(!recipe||!recipe.inputs.every(i=>i.kind==='item'||i.kind==='flask'))
    return null;
  let bagItems=(s.inventory||[]).filter(i=>!sellBlockReason(i));
  let bagFlasks=(s.flaskBag||[]).filter(f=>!sellBlockReason(f));
  const matcher=stagedMatchers().find(m=>m.recipe.id===id);
  if(matcher){
    const found=matcher.find(bagItems,bagFlasks);
    if(!found)return null;
    const flat=found.taken.flat();
    return found.flaskTaken
      ?{itemIds:[],flaskIds:flat.map(f=>f.id)}
      :{itemIds:flat.map(i=>i.id),flaskIds:[]};
  }
  const itemIds=[],flaskIds=[];
  for(const input of recipe.inputs){
    const picked=input.pick(input.kind==='item'?bagItems:bagFlasks);
    if(!picked)return null;
    if(input.kind==='item'){itemIds.push(...picked.map(i=>i.id));
      bagItems=bagItems.filter(i=>!picked.includes(i));}
    else{flaskIds.push(...picked.map(f=>f.id));
      bagFlasks=bagFlasks.filter(f=>!picked.includes(f));}
  }
  return {itemIds,flaskIds};
}
