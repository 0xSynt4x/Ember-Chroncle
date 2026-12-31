// Grid layout data layer for the bag (行囊) and stash (仓库).
//
// Every item in those containers carries a persisted cell position:
//   item.pos = {page, x, y}   // x/y are the top-left cell, 0-based
// Geometry matches the UI lane (src/ui/bag-grid.mjs): the bag is
// 12 cols x 8 rows per page (at least 8 pages, expanding when full) and
// a stash page is 12 cols x 20 rows (竖版，移动端也能看). Callers that know a tighter visible
// column count may pass it as `cols` to canPlace/moveItem. Item-count
// Bag item-count capacity scales with owned pages (see bagItemLimit);
// the stash cap stays as it was. Both coexist with the cell geometry.
//
// Item footprints follow PoE1 base sizes ([width, height] in cells):
// belts are 2 wide x 1 tall; shields vary by family (tower 2x4,
// round/kite 2x3, buckler/spirit/spiked 2x2); thrusting swords are 1x4,
// claws 2x2, sceptres 2x3, daggers and wands 1x3, other one-handers
// 2x3 except the 17 slim 1x3 bases below (oneHandWeaponSize),
// two-handed axe/mace/sword and staves 2x4 with two 1x4 exceptions
// (Corroded Blade, Gnarled Branch; twoHandWeaponSize below),
// bows 2x4 with four
// 2x3 exceptions (Crude/Short/Grove/Thicket, see bowSize below;
// 2026-12-31 user correction, PoE Wiki Bow page + real icon canvas
// ratios), quivers 2x3, flasks/tinctures 1x2, gems/jewels/currency 1x1.
import {baseDefinition} from './item-bases.mjs';
import {FLASK_BASES} from './flasks.mjs';
import {TINCTURE_BASES} from './tinctures.mjs';

export const GRID_BASE_PAGES=8;
export const GRID_MAX_PAGES=128;
export const GRID_CONTAINERS={
  bag:{cols:12,rows:8,pages:GRID_BASE_PAGES,expandablePages:true},
  stash:{cols:12,rows:20,pages:GRID_BASE_PAGES,expandablePages:true},
};
// Legacy stash item-count cap (288 per page x 4 pages). It is NOT
// derived from the current geometry above (12x20 cells, 8+ pages):
// changing the value is a capacity decision, not a refactor. Callers
// must import this (or isStashFull) instead of restating 288*4.
export const STASH_ITEM_LIMIT=288*4;
export const isStashFull=state=>(state.stash||[]).length>=STASH_ITEM_LIMIT;
// Bag capacity is item-count based: 24 pieces per owned page. That was
// the old 4-page bag's 96-piece limit; when the base grew to 8 pages
// (and players add more), pickup must grow with it or the new pages
// stay unusable. Derived from persisted gridPages only -- overflow
// items sitting past the owned pages must not inflate capacity.
export const BAG_ITEMS_PER_PAGE=24;
// Bag item-count limit of a fresh character (base pages, no added
// pages); state creation should import this instead of restating 192.
export const DEFAULT_BAG_ITEM_LIMIT=BAG_ITEMS_PER_PAGE*GRID_BASE_PAGES;
export const bagItemLimit=state=>BAG_ITEMS_PER_PAGE*normalizeGridPages(state).bag;
// Effective limit for fullness checks. state.inventoryLimit is the
// synced cache of bagItemLimit (create/load/add-page refresh it); a
// lower explicit value still caps pickup, a stale higher one cannot
// exceed what the owned pages allow.
export function effectiveBagLimit(state){
  const derived=bagItemLimit(state),explicit=Number(state?.inventoryLimit);
  return Number.isFinite(explicit)?Math.min(derived,Math.max(0,explicit)):derived;
}
export function syncInventoryLimit(state){
  if(state&&typeof state==='object')state.inventoryLimit=bagItemLimit(state);
  return state?.inventoryLimit;
}
// Highest page index an item position may carry: one overflow page
// past the owned-page cap (normalizePos/loops allow page == cap).
const MAX_PAGE_INDEX=GRID_MAX_PAGES;
const ALL_PAGES=Array.from({length:MAX_PAGE_INDEX+1},(_,i)=>i);
const CONTAINER_IDS=Object.keys(GRID_CONTAINERS);


// Footprint by base type, [width, height]. Types not listed fall back to
// the slot table in itemSize(). Shield here is only the generic fallback
// for an offhand item with no resolvable base (family unknown); a real
// shield base goes through shieldSize() per family below.
export const SIZE_BY_TYPE={
  'Two Handed Axe':[2,4],'Two Handed Mace':[2,4],'Two Handed Sword':[2,4],
  Bow:[2,4],Staff:[2,4],
  'One Handed Axe':[2,3],'One Handed Mace':[2,3],'One Handed Sword':[2,3],
  Sceptre:[2,3],Quiver:[2,3],'Body Armour':[2,3],
  'Thrusting One Handed Sword':[1,4],
  Dagger:[1,3],Wand:[1,3],
  Claw:[2,2],Shield:[2,2],Helmet:[2,2],Gloves:[2,2],Boots:[2,2],
  Belt:[2,1],
  Amulet:[1,1],Ring:[1,1],
  Flask:[1,2],Tincture:[1,2],
  Gem:[1,1],Jewel:[1,1],Currency:[1,1],Map:[1,1],
};
// Fallback footprints for items whose base does not resolve, derived
// from SIZE_BY_TYPE so the tables cannot drift apart: slot fallbacks
// map each equipment slot to its base type, weapon fallbacks map the
// coarse weaponType to the matching one-handed/base type.
const SLOT_SIZE={helmet:SIZE_BY_TYPE.Helmet,body:SIZE_BY_TYPE['Body Armour'],
  gloves:SIZE_BY_TYPE.Gloves,boots:SIZE_BY_TYPE.Boots,belt:SIZE_BY_TYPE.Belt,
  amulet:SIZE_BY_TYPE.Amulet,ring:SIZE_BY_TYPE.Ring,
  ring1:SIZE_BY_TYPE.Ring,ring2:SIZE_BY_TYPE.Ring};
const WEAPON_TYPE_SIZE={claw:SIZE_BY_TYPE.Claw,dagger:SIZE_BY_TYPE.Dagger,
  wand:SIZE_BY_TYPE.Wand,sceptre:SIZE_BY_TYPE.Sceptre,bow:SIZE_BY_TYPE.Bow,
  staff:SIZE_BY_TYPE.Staff,axe:SIZE_BY_TYPE['One Handed Axe'],
  mace:SIZE_BY_TYPE['One Handed Mace'],sword:SIZE_BY_TYPE['One Handed Sword']};

const flaskBaseIds=new Set(FLASK_BASES.map(b=>b.id));
const tinctureBaseIds=new Set(TINCTURE_BASES.map(b=>b.id));
export const isFlaskItem=item=>!!item&&(item.kind==='tincture'||
  tinctureBaseIds.has(item.baseId)||flaskBaseIds.has(item.baseId));

const size=([w,h])=>({w,h});
// Shield footprint is per family in PoE1, not one size for the class:
// tower shields are the only 2x4 equipment here, round/kite 2x3, and
// buckler/spirit/spiked 2x2. Filter Width/Height reads itemSize, so
// this is the single source for both grid and filter. Family is read
// off the base defence properties (armour-only=tower, armour+evasion=
// round, armour+energy shield=kite, the rest 2x2), which covers every
// shield base incl. Spiked Bundle; the name check is only a fallback
// for a def without properties.
export function shieldSize(def){
  const p=def?.properties||{};
  const armour=!!p.armour,evasion=!!p.evasion,es=!!p.energy_shield;
  if(armour||evasion||es){
    if(armour&&!evasion&&!es)return {w:2,h:4};
    if(armour&&(evasion||es))return {w:2,h:3};
    return {w:2,h:2};
  }
  const name=def?.english||'';
  if(/Tower Shield$/.test(name))return {w:2,h:4};
  if(/(Round|Kite) Shield$/.test(name))return {w:2,h:3};
  return {w:2,h:2};
}
// Bows are 2x4 in PoE1 except four no-implicit bases at 2x3: the
// starter Crude Bow plus the Short/Grove/Thicket set (PoE Wiki Bow
// page; the embedded real icons agree -- 48x96 canvas for 2x4 bows,
// 64x96 for these four). Unique bows inherit their base footprint.
const BOW_2X3=new Set(['Crude Bow','Short Bow','Grove Bow','Thicket Bow']);
export function bowSize(def){
  return BOW_2X3.has(def?.english)?{w:2,h:3}:size(SIZE_BY_TYPE.Bow);
}
// Two-handed axe/mace/sword and staves are 2x4 in PoE1 except two
// slim starter bases at 1x4: Corroded Blade and Gnarled Branch
// (2026-12-31 user-approved full footprint fix; embedded real icons
// agree -- 24x96 canvas for these two, 48x96 for the other 86
// bases incl. unique-only Vaal Axe and the maul family). Unique
// weapons inherit their base footprint.
const TWO_HAND_1X4=new Set(['Corroded Blade','Gnarled Branch']);
const TWO_HAND_TYPES=new Set(
  ['Two Handed Axe','Two Handed Mace','Two Handed Sword','Staff']);
export function twoHandWeaponSize(def){
  if(!TWO_HAND_TYPES.has(def?.type))return null;
  return TWO_HAND_1X4.has(def.english)?{w:1,h:4}:size(SIZE_BY_TYPE[def.type]);
}
// One-handed axe/mace/sword and sceptres are 2x3 in PoE1 except 17
// slim bases at 1x3 (2026-12-31 user-approved full footprint fix;
// embedded real icons agree -- 32x96 canvas for these, 64x96 for
// the rest, thrusting swords 24x96=1x4 already handled in itemSize).
// Unique weapons inherit their base footprint, incl. the
// unique-only Ghostflame Blade.
const ONE_HAND_1X3=new Set([
  'Rusted Hatchet',
  'Driftwood Club','Tribal Club','Spiked Club','Petrified Club',
  'Barbed Club','Ancestral Club','Tenderizer',
  'Rusted Sword','Copper Sword','Sabre','Variscite Blade','Cutlass',
  'Gemstone Sword','Corsair Sword','Ghostflame Blade',
  'Driftwood Sceptre',
]);
const ONE_HAND_TYPES=new Set(
  ['One Handed Axe','One Handed Mace','One Handed Sword','Sceptre']);
export function oneHandWeaponSize(def){
  if(!ONE_HAND_TYPES.has(def?.type))return null;
  // Thrusting swords share the One Handed Sword type; dexterity-only
  // ones are 1x4, not part of the 1x3 exception list.
  if(def.type==='One Handed Sword'&&!def.requirements?.str)
    return size(SIZE_BY_TYPE['Thrusting One Handed Sword']);
  return ONE_HAND_1X3.has(def.english)?{w:1,h:3}:size(SIZE_BY_TYPE[def.type]);
}
export function itemSize(item){
  if(!item||typeof item!=='object')return {w:1,h:1};
  if(item.definitionId)return size(SIZE_BY_TYPE.Gem);
  if(isFlaskItem(item))return size(SIZE_BY_TYPE.Flask);
  const def=baseDefinition(item);
  if(def){
    if(def.type==='Shield')return shieldSize(def);
    if(def.type==='Bow')return bowSize(def);
    const twoHand=twoHandWeaponSize(def);
    if(twoHand)return twoHand;
    const oneHand=oneHandWeaponSize(def);
    if(oneHand)return oneHand;
    if(SIZE_BY_TYPE[def.type])return size(SIZE_BY_TYPE[def.type]);
  }
  if(item.slot==='weapon'||item.slot==='offhand'&&item.weaponType){
    if(def?.twoHanded||item.twoHanded)return {w:2,h:4};
    return size(WEAPON_TYPE_SIZE[item.weaponType]||[2,3]);
  }
  if(item.slot==='offhand')return size(SIZE_BY_TYPE.Shield);
  if(SLOT_SIZE[item.slot])return size(SLOT_SIZE[item.slot]);
  // Jewels, currency, maps and anything else without a slot are 1x1.
  return {w:1,h:1};
}

// The backing arrays of each container, in display order. Bag items
// split across inventory (equipment) and flaskBag (flasks/tinctures);
// every reader/remover goes through this one mapping.
function containerLists(state,container){
  if(container==='bag')return [state.inventory,state.flaskBag];
  if(container==='stash')return [state.stash];
  return [];
}
export function containerItems(state,container){
  return containerLists(state,container).flatMap(list=>list||[]);
}
export function findGridItem(state,id){
  for(const container of CONTAINER_IDS){
    const item=containerItems(state,container).find(i=>i.id===id);
    if(item)return {container,item,kind:isFlaskItem(item)?'flask':'equipment'};
  }
  return null;
}
// The one item lookup for every surface: bag/stash grid, equipped
// gear, equipped flasks and (optionally) the cursor-held entity.
// Returns ownership with the item so callers never re-derive where a
// piece lives with their own inventory/stash/equipment scans — those
// copies drifted (flaskBag and held items were the usual misses).
// `containers` restricts the search (e.g. bag-only actions);
// `held` is a held-slot record {id,item} checked first.
export function locateItem(state,id,{containers=null,held=null}={}){
  if(!state||id==null)return null;
  if(held&&held.id===id&&held.item)
    return {container:'held',source:'held',item:held.item,
      kind:isFlaskItem(held.item)?'flask':'equipment'};
  const wanted=containers?new Set(containers):null;
  const allows=name=>!wanted||wanted.has(name);
  for(const container of CONTAINER_IDS){
    if(!allows(container))continue;
    for(const list of containerLists(state,container)){
      if(!Array.isArray(list))continue;
      const index=list.findIndex(item=>item?.id===id);
      if(index>=0){
        const item=list[index];
        return {container,source:container==='bag'
          ?(list===state.flaskBag?'flaskBag':'inventory'):'stash',
          item,index,list,kind:isFlaskItem(item)?'flask':'equipment'};
      }
    }
  }
  if(allows('equip')||allows('equipment')){
    for(const [slot,item] of Object.entries(state.equipment||{}))
      if(item?.id===id)
        return {container:'equip',source:'equipment',item,slot,
          kind:'equipment'};
  }
  if(allows('flask')){
    const slot=(state.flasks||[]).findIndex(entry=>entry?.flask?.id===id);
    if(slot>=0)
      return {container:'flask',source:'flask-equipped',
        item:state.flasks[slot].flask,slot,kind:'flask'};
  }
  return null;
}
export const findItem=(state,id,options)=>
  locateItem(state,id,options)?.item??null;
export const equippedSlotOf=(state,id)=>
  locateItem(state,id,{containers:['equip']})?.slot??null;
// Every equipment piece wherever it lives (worn, bag, stash) — the
// scan socket/abyss ownership checks share.
export function allEquipment(state){
  return [...Object.values(state?.equipment||{}).filter(Boolean),
    ...(state?.inventory||[]),...(state?.stash||[])];
}
// Remove by identity or id from whichever list/slot holds the piece.
// Returns the locateItem record (with the removed item) or null.
export function removeItem(state,idOrItem){
  const id=typeof idOrItem==='string'?idOrItem:idOrItem?.id;
  const found=locateItem(state,id);
  if(!found)return null;
  if(found.list)found.list.splice(found.index,1);
  else if(found.container==='equip')state.equipment[found.slot]=null;
  else if(found.container==='flask')state.flasks[found.slot].flask=null;
  return found;
}
// Added pages persist on the save as state.gridPages={bag,stash}.
// Old saves (4 pages, no field) expand to the 8-page base on first
// read; the normalized value is written back so the next save keeps it.
const clampPages=value=>{
  const n=Math.floor(Number(value));
  return Number.isFinite(n)?Math.min(GRID_MAX_PAGES,Math.max(GRID_BASE_PAGES,n)):GRID_BASE_PAGES;
};
export function normalizeGridPages(state){
  if(!state||typeof state!=='object')
    return Object.fromEntries(CONTAINER_IDS.map(id=>[id,GRID_BASE_PAGES]));
  const raw=state.gridPages&&typeof state.gridPages==='object'&&!Array.isArray(state.gridPages)
    ?state.gridPages:{};
  state.gridPages=Object.fromEntries(
    CONTAINER_IDS.map(id=>[id,clampPages(raw[id])]));
  return state.gridPages;
}
function pageCount(state,container){
  let pages=Math.max(GRID_CONTAINERS[container].pages,normalizeGridPages(state)[container]);
  for(const item of containerItems(state,container))
    if(Number.isInteger(item.pos?.page))pages=Math.max(pages,item.pos.page+1);
  return pages;
}
export const stashPageCount=state=>pageCount(state,'stash');
export const bagPageCount=state=>pageCount(state,'bag');
// Append one page past everything currently visible (persisted count
// or overflow items, whichever is further) and persist the new count.
export function addGridPage(state,container){
  if(!GRID_CONTAINERS[container])return {ok:false,pages:0,message:'未知容器。'};
  const current=pageCount(state,container);
  if(current>=GRID_MAX_PAGES)return {ok:false,pages:current,message:'页数已达上限。'};
  normalizeGridPages(state)[container]=current+1;
  if(container==='bag')syncInventoryLimit(state);
  return {ok:true,pages:current+1};
}

const isInt=v=>Number.isInteger(v);
export function normalizePos(pos,container){
  if(!pos||typeof pos!=='object')return null;
  const page=pos.page??0;
  if(!isInt(pos.x)||!isInt(pos.y)||!isInt(page))return null;
  if(pos.x<0||pos.y<0||page<0||page>MAX_PAGE_INDEX)return null;
  return {page,x:pos.x,y:pos.y};
}
function inBounds(container,item,pos,cols){
  const spec=GRID_CONTAINERS[container];
  if(!spec||!pos)return false;
  const {w,h}=itemSize(item);
  return pos.x+w<=(cols??spec.cols)&&pos.y+h<=spec.rows;
}
const rectOf=(item,pos)=>({item,x:pos.x,y:pos.y,page:pos.page,...itemSize(item)});
const overlaps=(a,b)=>a.page===b.page&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;

function placedRects(state,container,ignoreIds=new Set()){
  const rects=[];
  for(const item of containerItems(state,container)){
    if(ignoreIds.has(item.id))continue;
    const pos=normalizePos(item.pos,container);
    if(pos&&inBounds(container,item,pos))rects.push(rectOf(item,pos));
  }
  return rects;
}
function conflictsIn(rects,container,item,pos){
  const rect=rectOf(item,pos);
  return rects.filter(r=>overlaps(rect,r)).map(r=>r.item);
}

// Can `item` sit at `pos` in `container` without leaving the grid or
// overlapping another item? `ignore` holds item ids to disregard (the
// moving item itself, and a swap partner).
export function canPlace(state,container,item,pos,{ignore=new Set(),cols}={}){
  const normalized=normalizePos(pos,container);
  if(!GRID_CONTAINERS[container])return {ok:false,reason:'未知容器。',conflicts:[]};
  if(!normalized||!inBounds(container,item,normalized,cols))
    return {ok:false,reason:'超出格子范围。',conflicts:[]};
  const conflicts=conflictsIn(placedRects(state,container,ignore),container,item,normalized);
  if(conflicts.length)return {ok:false,reason:'与其它物品重叠。',conflicts};
  return {ok:true,pos:normalized,conflicts:[]};
}

// First position (page, then top-to-bottom, then left-to-right) whose
// w x h footprint satisfies isFree(pos), or null. The one scan order
// shared by freeSpotIn, createBagLayout and ensureGridLayout.
function firstFreeSpot(container,w,h,isFree,pages=ALL_PAGES){
  const spec=GRID_CONTAINERS[container];
  for(const page of pages)
    for(let y=0;y+h<=spec.rows;y++)
      for(let x=0;x+w<=spec.cols;x++){
        const pos={page,x,y};
        if(isFree(pos))return pos;
      }
  return null;
}
function freeSpotIn(container,item,rects,{page}={}){
  const {w,h}=itemSize(item);
  const cells=new Set();
  for(const r of rects)
    for(let y=r.y;y<r.y+r.h;y++)
      for(let x=r.x;x<r.x+r.w;x++)cells.add(r.page+':'+x+','+y);
  return firstFreeSpot(container,w,h,pos=>{
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)
      if(cells.has(pos.page+':'+(pos.x+dx)+','+(pos.y+dy)))return false;
    return true;
  },page!==undefined?[page]:ALL_PAGES);
}
// First free cell (page, then top-to-bottom, then left-to-right) that fits
// the item in the container, or null when the container cannot hold it.
export function findFreeSpot(state,container,item,{page}={}){
  if(!GRID_CONTAINERS[container])return null;
  return freeSpotIn(container,item,placedRects(state,container,new Set([item.id])),{page});
}

// Give an item that just entered a container a position: keep its existing
// one when it is still valid and free (unequipping back into its old
// spot), otherwise take the first free spot.
export function settleItem(state,container,item){
  const pos=normalizePos(item.pos,container);
  if(pos&&canPlace(state,container,item,pos,{ignore:new Set([item.id])}).ok){
    item.pos=pos;return pos;
  }
  const spot=findFreeSpot(state,container,item);
  if(spot)item.pos=spot;else delete item.pos;
  return spot;
}

// Batch layout for offline loot settlement: occupancy is built once
// and updated per retained item instead of rebuilding placed rects
// for every one of up to 400 drops. Placement order (page, then
// top-to-bottom, then left-to-right) and the valid/in-bounds caliber
// match settleItem exactly; cell counts keep overlapping legacy
// positions correct when a replaced item releases its cells.
export function createBagLayout(state){
  const counts=new Map();
  const counted=new WeakSet();
  const key=(page,x,y)=>page+':'+x+','+y;
  const add=(item,delta)=>{
    const pos=normalizePos(item.pos,'bag');
    if(!pos||!inBounds('bag',item,pos))return false;
    const {w,h}=itemSize(item);
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++){
      const k=key(pos.page,pos.x+dx,pos.y+dy);
      const next=(counts.get(k)||0)+delta;
      if(next>0)counts.set(k,next);else counts.delete(k);
    }
    if(delta>0)counted.add(item);else counted.delete(item);
    return true;
  };
  const cellsFree=(item,pos,w,h)=>{
    const self=counted.has(item)?1:0;
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)
      if((counts.get(key(pos.page,pos.x+dx,pos.y+dy))||0)>self)return false;
    return true;
  };
  for(const item of containerItems(state,'bag'))add(item,1);
  return {
    release(item){if(counted.has(item))add(item,-1);},
    settle(item){
      const {w,h}=itemSize(item);
      const existing=normalizePos(item.pos,'bag');
      if(existing&&inBounds('bag',item,existing)&&cellsFree(item,existing,w,h)){
        item.pos=existing;
        if(!counted.has(item))add(item,1);
        return item.pos;
      }
      if(counted.has(item))add(item,-1);
      const spot=firstFreeSpot('bag',w,h,pos=>cellsFree(item,pos,w,h));
      if(spot){item.pos=spot;add(item,1);return item.pos;}
      delete item.pos;return null;
    },
  };
}

// Repair pass used on save/load and before manual moves: items with a
// valid, non-overlapping position keep it (first one wins); missing,
// invalid or colliding positions are auto-arranged into free spots. This
// is what gives old saves without coordinates a layout.
export function ensureGridLayout(state){
  const report={};
  for(const container of CONTAINER_IDS){
    // Occupancy set instead of pairwise rect checks: with a full bag +
    // stash the O(n^2) conflict scan ran on every wardrobe render
    // (pickup/drop) and dominated the frame.
    const occupied=new Set();
    const cellsFree=(pos,w,h)=>{
      for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)
        if(occupied.has(pos.page+':'+(pos.x+dx)+','+(pos.y+dy)))return false;
      return true;
    };
    const mark=(pos,w,h)=>{
      for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)
        occupied.add(pos.page+':'+(pos.x+dx)+','+(pos.y+dy));
    };
    let kept=0,repaired=0;
    for(const item of containerItems(state,container)){
      const {w,h}=itemSize(item);
      const pos=normalizePos(item.pos,container);
      if(pos&&inBounds(container,item,pos)&&cellsFree(pos,w,h)){
        item.pos=pos;mark(pos,w,h);kept++;
      }else{
        const spot=firstFreeSpot(container,w,h,pos=>cellsFree(pos,w,h));
        if(spot){item.pos=spot;mark(spot,w,h);}
        else delete item.pos;
        repaired++;
      }
    }
    report[container]={kept,repaired};
  }
  return report;
}

export function validateGridLayout(state){
  const problems=[];
  for(const container of CONTAINER_IDS){
    const rects=[];
    for(const item of containerItems(state,container)){
      const pos=normalizePos(item.pos,container);
      if(!pos){problems.push({container,id:item.id,reason:'缺少有效坐标'});continue;}
      if(!inBounds(container,item,pos)){
        problems.push({container,id:item.id,reason:'坐标越界'});continue;
      }
      const rect=rectOf(item,pos);
      for(const other of rects)
        if(overlaps(rect,other))
          problems.push({container,id:item.id,reason:`与 ${other.item.id} 重叠`});
      rects.push(rect);
    }
  }
  return {ok:!problems.length,problems};
}

// Occupied cells of one page as a Map of "x,y" -> item id, for UI hints.
export function gridOccupancy(state,container,page=0){
  const cells=new Map();
  for(const rect of placedRects(state,container)){
    if(rect.page!==page)continue;
    for(let y=rect.y;y<rect.y+rect.h;y++)
      for(let x=rect.x;x<rect.x+rect.w;x++)cells.set(x+','+y,rect.item.id);
  }
  return cells;
}

function removeFromContainer(state,container,item){
  for(const list of containerLists(state,container)){
    if(!Array.isArray(list))continue;
    const index=list.indexOf(item);
    if(index>=0){list.splice(index,1);return true;}
  }
  return false;
}
function addToContainer(state,container,item){
  if(container==='stash'){(state.stash??=[]).push(item);return;}
  if(isFlaskItem(item)){(state.flaskBag??=[]).push(item);return;}
  (state.inventory??=[]).push(item);
}
function capacityError(state,container,item){
  if(container==='stash'&&isStashFull(state))return '仓库已满。';
  if(container==='bag'&&!isFlaskItem(item)&&
    (state.inventory||[]).length>=effectiveBagLimit(state))return '行囊已满，请先腾出一个位置。';
  return null;
}

// Move an item to a cell, within its container or across bag<->stash.
// Dropping onto exactly one other item swaps the two positions when the
// other item fits in the vacated spot; dropping onto several items, out
// of bounds, or into a full container is rejected without side effects.
// Returns {ok, message, pos?, swapped?}.
export function moveItem(state,id,toContainer,pos,{cols}={}){
  if(!GRID_CONTAINERS[toContainer])return {ok:false,message:'未知容器。'};
  ensureGridLayout(state);
  const found=findGridItem(state,id);
  if(!found)return {ok:false,message:'找不到这件物品。'};
  const {container:fromContainer,item}=found;
  const target=normalizePos(pos,toContainer);
  if(!target||!inBounds(toContainer,item,target,cols))
    return {ok:false,message:'超出格子范围。'};
  if(toContainer==='stash'&&isFlaskItem(item))
    return {ok:false,message:'药剂不能存入仓库。'};
  const fromPos={...item.pos};
  if(fromContainer===toContainer&&fromPos.x===target.x&&fromPos.y===target.y&&
    fromPos.page===target.page)return {ok:true,message:'位置未变化。',pos:target};
  const conflicts=conflictsIn(
    placedRects(state,toContainer,new Set([item.id])),toContainer,item,target);
  if(conflicts.length>1)return {ok:false,message:'目标位置压住了多件物品，无法交换。'};
  if(conflicts.length===1){
    const other=conflicts[0];
    if(fromContainer==='stash'&&isFlaskItem(other))
      return {ok:false,message:'药剂不能存入仓库。'};
    // The other item must fit in the vacated spot, ignoring both movers.
    const ignore=new Set([item.id,other.id]);
    const fits=inBounds(fromContainer,other,fromPos)&&
      !conflictsIn(placedRects(state,fromContainer,ignore),fromContainer,other,fromPos).length;
    if(!fits)return {ok:false,message:'对方放不进腾出的位置，无法交换。'};
    if(fromContainer!==toContainer){
      removeFromContainer(state,fromContainer,item);
      removeFromContainer(state,toContainer,other);
      addToContainer(state,toContainer,item);
      addToContainer(state,fromContainer,other);
    }
    item.pos=target;other.pos=fromPos;
    return {ok:true,message:`已与 ${other.name||other.id} 交换位置。`,pos:target,swapped:other.id};
  }
  if(fromContainer!==toContainer){
    const full=capacityError(state,toContainer,item);
    if(full)return {ok:false,message:full};
    removeFromContainer(state,fromContainer,item);
    addToContainer(state,toContainer,item);
  }
  item.pos=target;
  return {ok:true,message:'已移动。',pos:target};
}

// Auto-organize: clear every position in the container and repack in the
// given order (default: current container order). Array order itself is
// left to the caller (see organizeBag in wardrobe.mjs).
export function organizeGrid(state,container,compare){
  const items=containerItems(state,container);
  if(compare)items.sort(compare);
  const settled=[];
  for(const item of items){
    const spot=freeSpotIn(container,item,settled);
    if(spot){item.pos=spot;settled.push(rectOf(item,spot));}
    else delete item.pos;
  }
  return {container,items:items.length};
}
