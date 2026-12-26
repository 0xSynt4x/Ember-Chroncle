// 行囊 / 仓库界面几何（UI 层），坐标存档与移动走数据层 grid-layout.mjs：
//   item.pos = {page, x, y}（0 起），移动用 perform(state,'grid-move',{id,container,x,y,page})，
//   落点校验用 canPlace()，占格尺寸用 itemSize()（按基底类型），无坐标物品由
//   ensureGridLayout() 首-fit 安置。拖到单件物品上时数据层会交换位置，界面据此提示。
//
// 几何与容量口径：
//   - 行囊 4 页 × 12×12 = 576 格（按占格计，武器 2×3/2×4、戒指 1×1、药剂 1×2），
//     页签切换；占格超过时临时扩页显示不丢物品。
//   - state.inventoryLimit（现 96）仍是数据层件数上限，掉落/取出按件数判定，
//     界面同时显示格数（容量条）与件数（悬停说明）。
//   - 仓库每页 12 行，格子与行囊同尺寸（同一 --cell），列数按容器宽度实测：
//     宽度贴合容器、格子数随宽度增减、横向不溢出；至少 4 页、按需扩页，
//     件数上限由数据层判定（现 288×4）。窗口变窄后 x 超出当前列数的物品
//     只在显示层回退到空位，存档坐标不改，变宽后回原位。
import {itemSize,canPlace,ensureGridLayout,containerItems,bagPageCount as dataBagPageCount,stashPageCount as dataStashPageCount} from '../items/grid-layout.mjs';

export const BAG_COLS=12,BAG_ROWS=12,BAG_PAGES=4;
export const BAG_CELLS=BAG_COLS*BAG_ROWS*BAG_PAGES;
export const STASH_ROWS=12,STASH_MIN_PAGES=4,STASH_MAX_COLS=32;
export const GRID_GAP=2,GRID_PAD=2;
export {itemSize,ensureGridLayout};

// 容器宽度能放下多少列同尺寸格子。
export function columnsForWidth(width,cell){
  if(!(width>0)||!(cell>0))return BAG_COLS;
  return Math.max(4,Math.floor((width-GRID_PAD*2+GRID_GAP)/(cell+GRID_GAP)));
}
export const stashDisplayCols=measured=>Math.min(STASH_MAX_COLS,Math.max(4,measured));
export const stashDisplayRows=()=>STASH_ROWS;

const posOf=item=>item.pos||{page:0,x:0,y:0};
export const bagDisplayPos=posOf;
export const bagDataPos=(page,x,y)=>({page,x,y});
export const stashDisplayPos=item=>posOf(item);
export const stashDataPos=(cols,page,x,y)=>({page,x,y});

// 显示布局：Map<id,{page,x,y}>。坐标在显示范围内且不重叠的原样显示；
// 超出当前列数或重叠的回退到同页空位（不够则向下溢出行，横向永不溢出），不改存档坐标。
export function displayLayout(items,cols){
  const display=new Map(),occupied=new Set(),deferred=[];
  const mark=(page,x,y,w,h)=>{for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)occupied.add(`${page}:${x+dx},${y+dy}`);};
  const free=(page,x,y,w,h)=>{
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)if(occupied.has(`${page}:${x+dx},${y+dy}`))return false;
    return true;
  };
  for(const item of items){
    const {w,h}=itemSize(item),p=posOf(item);
    if(p.x>=0&&p.x+w<=cols&&p.y>=0&&free(p.page,p.x,p.y,w,h)){
      display.set(item.id,p);mark(p.page,p.x,p.y,w,h);
    }else deferred.push(item);
  }
  for(const item of deferred){
    const {w,h}=itemSize(item),p=posOf(item);
    let spot=null;
    for(let y=0;!spot;y++)for(let x=0;x+w<=cols;x++)if(free(p.page,x,y,w,h)){spot={page:p.page,x,y};break;}
    display.set(item.id,spot);mark(spot.page,spot.x,spot.y,w,h);
  }
  return display;
}
export const bagLayout=s=>displayLayout(containerItems(s,'bag'),BAG_COLS);
export const stashLayout=(s,cols)=>displayLayout(containerItems(s,'stash'),cols);
export const bagPageCount=s=>Math.max(BAG_PAGES,dataBagPageCount(s));
export const stashPageCount=s=>Math.max(STASH_MIN_PAGES,dataStashPageCount(s));
export const bagOccupiedCells=s=>containerItems(s,'bag').reduce((sum,i)=>sum+itemSize(i).w*itemSize(i).h,0);

// 落点判定（界面提示用）：ok=可放，swap=压住单件可交换，invalid=不可放并给出原因。
// 实际移动仍由数据层 grid-move 复核（容量、交换是否放得下等）。
export function dropVerdict(s,container,item,dataPos,cols){
  const check=canPlace(s,container,item,dataPos,{ignore:new Set([item.id]),cols});
  if(check.ok)return {kind:'ok',conflicts:[]};
  if(check.conflicts.length===1)return {kind:'swap',conflicts:check.conflicts};
  return {kind:'invalid',reason:check.reason,conflicts:check.conflicts};
}
