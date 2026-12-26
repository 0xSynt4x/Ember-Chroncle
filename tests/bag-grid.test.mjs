import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {wardrobe,bagItems,bagSettingsPanel} from '../src/items/wardrobe.mjs';
import {
  BAG_COLS,BAG_ROWS,BAG_PAGES,BAG_CELLS,columnsForWidth,stashDisplayCols,stashDisplayRows,
  bagDisplayPos,bagDataPos,stashDisplayPos,stashDataPos,bagLayout,stashLayout,
  bagPageCount,bagOccupiedCells,dropVerdict,
} from '../src/ui/bag-grid.mjs';

const filters={rarity:'all',slot:'all',query:'',stashPage:1,bagPage:1,stashCols:12};
const render=(s,f=filters,items=bagItems(s,f))=>wardrobe(s,f,items,{
  esc:String,icon:()=>'',slotIcon:()=>'',salvageControl:()=>'',flaskRow:'',
  flasks:(s.flaskBag||[]).filter(fl=>f.rarity==='all'||fl.rarity===f.rarity),flaskCell:(fl,pos)=>`<button class="flask-cell" data-id="${fl.id}" style="grid-column:${pos.x+1}/span 1;grid-row:${pos.y+1}/span 2">F</button>`,
  flaskCount:(s.flaskBag||[]).filter(fl=>f.rarity==='all'||fl.rarity===f.rarity).length,
});

test('行囊容量口径：4 页 × 12 列 × 8 行 = 384 格，按占格计',()=>{
  assert.equal(BAG_COLS,12);assert.equal(BAG_ROWS,8);assert.equal(BAG_PAGES,4);
  assert.equal(BAG_CELLS,384);
  const s=createGame('ranger',31);
  const belt=generateItem(s,10,'rare','belt'); // 2x1
  const ring=generateItem(s,10,'rare','ring1'); // 1x1
  s.inventory.push(belt,ring);
  s.flaskBag=[{id:'f1',baseId:'life-small',name:'life',level:1,rarity:'normal',quality:0,affixes:[]}]; // 1x2
  assert.equal(bagOccupiedCells(s),2+1+2);
  const html=render(s);
  const panel=bagSettingsPanel(s,filters,bagItems(s,filters),{esc:String,icon:()=>'',salvageControl:()=>'',flaskCount:1});
  assert.match(panel,/id="bag-count">5 \/ 384 格</);
  assert.match(panel,/行囊 4 页 × 12×8 = 384 格/);
  assert.equal((html.match(/data-action="bag-page"/g)||[]).length,4);
  assert.match(html,/class="poe-grid bag-grid" data-drop="bag" data-cols="12" data-rows="8" data-page="1"/);
});

test('行囊多页：坐标按 8 行切页，页签切换只显示本页且按坐标定位',()=>{
  const s=createGame('ranger',32);
  const a=generateItem(s,10,'rare','helmet');a.pos={x:3,y:2,page:0};
  const b=generateItem(s,10,'rare','helmet');b.pos={page:1,x:5,y:4}; // 第 2 页
  const c=generateItem(s,10,'rare','ring1');c.pos={page:3,x:0,y:0}; // 第 4 页
  s.inventory.push(a,b,c);
  assert.deepEqual(bagDisplayPos(b),{page:1,x:5,y:4});
  assert.deepEqual(bagDataPos(1,5,4),{page:1,x:5,y:4});
  assert.equal(bagPageCount(s),4);
  const page1=render(s);
  assert.ok(page1.includes(`data-id="${a.id}"`));
  assert.ok(!page1.includes(`data-drag-id="${b.id}"`),'别页物品不在本页显示');
  assert.match(page1,new RegExp(`grid-column:4/span 2;grid-row:3/span 2`));
  const page2=render(s,{...filters,bagPage:2});
  assert.match(page2,/data-page="2"/);
  assert.match(page2,/grid-column:6\/span 2;grid-row:5\/span 2/);
  // 页签角标显示每页件数
  assert.match(page1,/data-action="bag-page" data-id="2"[^>]*>2<b data-page-count="2">1<\/b>/);
});

test('跨页拖拽落点走 grid-move：任意格位、交换、非法不落',()=>{
  const s=createGame('ranger',33);
  const a=generateItem(s,10,'rare','helmet');a.pos={x:0,y:0,page:0};
  const b=generateItem(s,10,'rare','helmet');b.pos={page:2,x:4,y:0}; // 第 3 页
  s.inventory.push(a,b);
  // 落点判定：空位 ok、压单件 swap、越界 invalid
  assert.equal(dropVerdict(s,'bag',a,bagDataPos(2,8,6)).kind,'ok');
  assert.equal(dropVerdict(s,'bag',a,bagDataPos(2,8,7)).kind,'invalid','超出 8 行越界');
  assert.equal(dropVerdict(s,'bag',a,bagDataPos(2,4,0)).kind,'swap');
  assert.equal(dropVerdict(s,'bag',a,{x:11,y:0,page:0}).kind,'invalid');
  // 跨页移到第 3 页空位
  const target=bagDataPos(2,8,6);
  assert.equal(perform(s,'grid-move',{id:a.id,container:'bag',...target}).ok,true);
  assert.deepEqual(bagDisplayPos(a),{page:2,x:8,y:6});
  // 压到 b 身上交换
  assert.equal(perform(s,'grid-move',{id:a.id,container:'bag',...bagDataPos(2,4,0)}).ok,true);
  assert.deepEqual(bagDisplayPos(a),{page:2,x:4,y:0});
  assert.deepEqual(bagDisplayPos(b),{page:2,x:8,y:6});
  // 仓库跨页同理
  assert.equal(perform(s,'grid-move',{id:a.id,container:'stash',x:10,y:18,page:2}).ok,true);
  assert.ok(s.stash.includes(a));
  assert.deepEqual(a.pos,{page:2,x:10,y:18});
});

test('仓库固定 12 列 × 20 行（竖版）：同 cell、与行囊同宽',()=>{
  assert.equal(columnsForWidth(1204,48),24);
  assert.equal(stashDisplayCols(40),12);
  assert.equal(stashDisplayCols(18),12);
  assert.equal(stashDisplayCols(8),12);
  assert.equal(stashDisplayRows(12),20);
  const item={id:'x',slot:'helmet',pos:{page:1,x:10,y:18}};
  assert.deepEqual(stashDisplayPos(item,12),{page:1,x:10,y:18});
  assert.deepEqual(stashDataPos(12,1,10,18),{page:1,x:10,y:18});
  const s=createGame('ranger',34);
  const helm=generateItem(s,10,'rare','helmet');helm.pos={page:0,x:10,y:18};
  s.stash=[helm];
  const html=render(s);
  assert.match(html,/class="poe-grid stash-grid" data-drop="stash" data-cols="12" data-rows="20" data-page="1" style="--stash-cols:12"/);
  assert.match(html,/grid-column:11\/span 2;grid-row:19\/span 2/);
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  assert.doesNotMatch(css,/\.stash-grid\{--cell:/);
  assert.match(css,/\.stash-grid\{grid-template-columns:repeat\(var\(--stash-cols,12\),var\(--cell\)\);width:fit-content;max-width:100%;overflow-x:auto\}/);
  assert.match(css,/\.stash-grid\{grid-template-rows:repeat\(20,var\(--cell\)\)\}/);
  assert.match(css,/\.bag-grid\{grid-template-rows:repeat\(8,var\(--cell\)\)/);
});

test('仓库坐标超出 12×20 时回退安置到空位，不丢物品',()=>{
  const s=createGame('ranger',35);
  const helm=generateItem(s,10,'rare','helmet');helm.pos={page:0,x:15,y:25};
  s.stash=[helm];
  const shown=stashLayout(s,12).get(helm.id);
  assert.ok(shown.x+2<=12&&shown.y+2<=20,`回退后应在 12×20 内，实际 ${shown.x},${shown.y}`);
  assert.match(render(s),/data-cols="12" data-rows="20"/);
});

test('行囊物品与药剂同板按坐标显示，筛选不打乱坐标',()=>{
  const s=createGame('ranger',36);
  const belt=generateItem(s,10,'rare','belt');belt.pos={x:6,y:6,page:0};
  s.inventory.push(belt);
  s.flaskBag=[{id:'f1',baseId:'life-small',name:'life',level:1,rarity:'magic',quality:0,affixes:[],pos:{x:0,y:0,page:0}}];
  const layout=bagLayout(s);
  assert.deepEqual(layout.get(belt.id),{page:0,x:6,y:6});
  assert.deepEqual(layout.get('f1'),{page:0,x:0,y:0});
  const html=render(s,{...filters,rarity:'rare'});
  assert.match(html,/grid-column:7\/span 2;grid-row:7\/span 1/);
  assert.ok(!html.includes('data-id="f1"'),'筛选掉的药剂不显示但坐标保留');
  assert.deepEqual(s.flaskBag[0].pos,{x:0,y:0,page:0});
});
