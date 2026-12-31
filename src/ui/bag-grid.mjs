// 行囊 / 仓库界面几何（UI 层），坐标存档与移动走数据层 grid-layout.mjs：
//   item.pos = {page, x, y}（0 起），移动用 perform(state,'grid-move',{id,container,x,y,page})，
//   落点校验用 canPlace()，占格尺寸用 itemSize()（按基底类型），无坐标物品由
//   ensureGridLayout() 首-fit 安置。拖到单件物品上时数据层会交换位置，界面据此提示。
//
// 几何与容量口径：
//   - 行囊 8 页起 × 12 列 × 8 行（按占格计，武器 2×3、戒指 1×1、
//     药剂 1×2），页签横滚切换、「+」加页；占格超过时临时扩页显示不丢物品。
//   - 行囊件数上限随页数走：每页 24 件（8 页 192 件，加页 +24），
//     数据层 bagItemLimit/effectiveBagLimit 判定掉落/取出，
//     界面同时显示格数（容量条）与件数（悬停说明）。
//   - 仓库每页 12 列 × 20 行（竖版，与行囊同宽，移动端也能看），格子与
//     行囊同尺寸（同一 --cell）；8 页起、「+」加页，件数上限由数据层判定。
//   - 加页数存 state.gridPages（数据层 normalizeGridPages/addGridPage），
//     旧存档无此字段时按 8 页扩，读时写回、随下次存档持久化。
import {itemSize,canPlace,ensureGridLayout,containerItems,findFreeSpot,GRID_BASE_PAGES,GRID_MAX_PAGES,normalizeGridPages,addGridPage,bagPageCount as dataBagPageCount,stashPageCount as dataStashPageCount} from '../items/grid-layout.mjs';

export const BAG_COLS=12,BAG_ROWS=8,BAG_PAGES=GRID_BASE_PAGES;
export const BAG_CELLS=BAG_COLS*BAG_ROWS*BAG_PAGES;
export const STASH_COLS=12,STASH_ROWS=20,STASH_MIN_PAGES=GRID_BASE_PAGES,STASH_MAX_COLS=STASH_COLS;
export {GRID_MAX_PAGES,normalizeGridPages,addGridPage};
export const GRID_GAP=2,GRID_PAD=2;
export {itemSize,ensureGridLayout,findFreeSpot};

// The one pixel geometry for every grid surface: pitch/cell from a
// rendered grid width, footprint pixels, pointer -> cell, and the
// drop-ghost box. Drag clone, ghost preview and cell picking all read
// these so the preview can never drift from the landing cell.
export function gridMetrics(width,cols=BAG_COLS){
  const pitch=(width-GRID_PAD*2+GRID_GAP)/Math.max(1,cols);
  return {pitch,cell:pitch-GRID_GAP,cols};
}
export const footprintPixels=(w,h,cell)=>({
  width:w*cell+(w-1)*GRID_GAP,height:h*cell+(h-1)*GRID_GAP});
export function gridCellAtPoint({rect,scrollLeft=0,scrollTop=0,cols,rows,page=0},x,y){
  const {pitch,cell}=gridMetrics(rect.width,cols);
  return {
    x:Math.round((x-rect.left+scrollLeft-GRID_PAD)/pitch),
    y:Math.round((y-rect.top+scrollTop-GRID_PAD)/pitch),
    cols,rows,page,cell,pitch,
  };
}
export const gridPlacementStyle=(pos,w,h)=>pos
  ?`grid-column:${pos.x+1}/span ${w};grid-row:${pos.y+1}/span ${h}`
  :`grid-column:span ${w};grid-row:span ${h}`;
export function dropGhostBox(at,w,h){
  const {width,height}=footprintPixels(w,h,at.cell);
  return {
    left:GRID_PAD+Math.min(Math.max(at.x,0),at.cols-w)*at.pitch,
    top:GRID_PAD+Math.min(Math.max(at.y,0),at.rows-h)*at.pitch,
    width,height,
  };
}
// 容器宽度能放下多少列同尺寸格子。
export function columnsForWidth(width,cell){
  if(!(width>0)||!(cell>0))return BAG_COLS;
  return Math.max(4,Math.floor((width-GRID_PAD*2+GRID_GAP)/(cell+GRID_GAP)));
}
// 仓库固定 12 列，不再随容器宽度增减。
export const stashDisplayCols=()=>STASH_COLS;
export const stashDisplayRows=()=>STASH_ROWS;

const posOf=item=>item.pos||{page:0,x:0,y:0};
export const bagDisplayPos=posOf;

// 显示布局：Map<id,{page,x,y}>。坐标在显示范围内且不重叠的原样显示；
// 超出列数/行数或重叠的回退到空位（本页放不下顺延到后续页），
// 不改存档坐标。行界必须守：越界物品会被格阵 overflow 裁掉一截，
// 看起来像占格少了（装备越界显示被裁）。
export function displayLayout(items,cols,rows=Infinity){
  const display=new Map(),occupied=new Set(),deferred=[];
  const mark=(page,x,y,w,h)=>{for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)occupied.add(`${page}:${x+dx},${y+dy}`);};
  const free=(page,x,y,w,h)=>{
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)if(occupied.has(`${page}:${x+dx},${y+dy}`))return false;
    return true;
  };
  for(const item of items){
    const {w,h}=itemSize(item),p=posOf(item);
    if(p.x>=0&&p.x+w<=cols&&p.y>=0&&p.y+h<=rows&&free(p.page,p.x,p.y,w,h)){
      display.set(item.id,p);mark(p.page,p.x,p.y,w,h);
    }else deferred.push(item);
  }
  for(const item of deferred){
    const {w,h}=itemSize(item),p=posOf(item);
    let spot=null;
    for(let page=p.page;!spot;page++)
      for(let y=0;y+h<=rows&&!spot;y++)for(let x=0;x+w<=cols;x++)
        if(free(page,x,y,w,h)){spot={page,x,y};break;}
    display.set(item.id,spot);mark(spot.page,spot.x,spot.y,w,h);
  }
  return display;
}
export const bagLayout=s=>displayLayout(containerItems(s,'bag'),BAG_COLS,BAG_ROWS);
export const stashLayout=(s,cols)=>displayLayout(containerItems(s,'stash'),cols,STASH_ROWS);
export const bagPageCount=s=>Math.max(BAG_PAGES,dataBagPageCount(s));
export const stashPageCount=s=>Math.max(STASH_MIN_PAGES,dataStashPageCount(s));
// 格数随加页增长（容量条口径）；BAG_CELLS 是 8 页基准值。
export const bagCells=s=>BAG_COLS*BAG_ROWS*bagPageCount(s);
export const bagOccupiedCells=s=>containerItems(s,'bag').reduce((sum,i)=>sum+itemSize(i).w*itemSize(i).h,0);

// 落点判定（界面提示用）：ok=可放，swap=压住单件可交换，invalid=不可放并给出原因。
// 实际移动仍由数据层 grid-move 复核（容量、交换是否放得下等）。
export function dropVerdict(s,container,item,dataPos,cols){
  const check=canPlace(s,container,item,dataPos,{ignore:new Set([item.id]),cols});
  if(check.ok)return {kind:'ok',conflicts:[]};
  if(check.conflicts.length===1)return {kind:'swap',conflicts:check.conflicts};
  return {kind:'invalid',reason:check.reason,conflicts:check.conflicts};
}
