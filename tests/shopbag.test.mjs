import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {wardrobe,bagItems,itemDetail} from '../src/items/wardrobe.mjs';
import {bagPageCount,stashPageCount,addGridPage,bagCells} from '../src/ui/bag-grid.mjs';
import {bagItemLimit,effectiveBagLimit,moveItem} from '../src/items/grid-layout.mjs';
import {sellPreview} from '../src/items/shop.mjs';
import {shopPageView} from '../src/ui/shop-view.mjs';

const filters={rarity:'all',slot:'all',query:'',stashPage:1,bagPage:1,stashCols:12};
const render=(s,extra={})=>wardrobe(s,filters,bagItems(s,filters),{
  esc:String,icon:()=>'',slotIcon:()=>'',flaskRow:'<section>FLASK-ROW</section>',
  flasks:[],flaskCell:()=>'',flaskCount:0,...extra,
});
const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');

test('旧存档 4 页扩 8 页，加页数持久化',()=>{
  const s=createGame('ranger',41);
  delete s.gridPages; // 旧存档无此字段
  const loaded=deserializeGame(serializeGame(s));
  assert.equal(bagPageCount(loaded),8);
  assert.equal(stashPageCount(loaded),8);
  assert.deepEqual(loaded.gridPages,{bag:8,stash:8},'读时写回，下次存档带上');
  assert.equal(addGridPage(loaded,'bag').pages,9);
  assert.equal(addGridPage(loaded,'stash').pages,9);
  assert.equal(addGridPage(loaded,'stash').pages,10);
  const reloaded=deserializeGame(serializeGame(loaded));
  assert.equal(bagPageCount(reloaded),9,'行囊加页数读档保留');
  assert.equal(stashPageCount(reloaded),10,'仓库加页数读档保留');
  assert.equal(bagCells(reloaded),12*8*9,'格数随加页增长');
  // 溢出物品页数不被加页数盖住；非法值钳制。
  reloaded.gridPages={bag:2,stash:9999};
  assert.equal(bagPageCount(reloaded),8);
  assert.equal(stashPageCount(reloaded),128);
});

test('行囊页：无￥商店切换（商店独立页）、左栏留白、页签箭头滚动+加页',()=>{
  const s=createGame('ranger',42);
  const html=render(s);
  assert.doesNotMatch(html,/shopbag-toggle|shopbag-yen/,'商店已领出独立页');
  assert.match(html,/data-action="bag-settings"/);
  const row=html.indexOf('FLASK-ROW'),spacer=html.indexOf('shopbag-spacer'),bag=html.indexOf('poe-bag');
  assert.ok(row>=0&&spacer>row&&bag>spacer,'留白在药剂行与行囊之间（左栏中间）');
  assert.equal((html.match(/data-action="shopbag-scroll"/g)||[]).length,4,'行囊/仓库各一对滚动箭头');
  assert.match(html,/data-action="shopbag-add-page" data-id="bag"/);
  assert.match(html,/data-action="shopbag-add-page" data-id="stash"/);
  assert.match(html,/data-shopbag-tabs="bag-page"/);
  assert.match(html,/data-shopbag-tabs="stash-page"/);
  assert.match(html,/class="poe-grid stash-grid"/,'默认右侧是仓库');
  // PC 对齐：左栏拉伸同高 + spacer 弹性撑开；页签横滚不换行。
  assert.match(css,/@media\(min-width:1101px\)\{\s*\.shopbag-wardrobe\{align-items:stretch\}/);
  assert.match(css,/\.shopbag-spacer\{display:block;flex:1 1 auto;min-height:calc\(2\*var\(--cell\)\)/);
  assert.match(css,/\.shopbag-tabs\{[^}]*flex-wrap:nowrap;overflow-x:auto/);
});

test('行囊右侧仓库常显，商店货架含柜台说明',()=>{
  const s=createGame('ranger',43);
  const shop=shopPageView(s,{tab:'sell',filters:{attr:'all',query:''}});
  const html=render(s);
  assert.match(html,/class="poe-grid stash-grid"/,'仓库常显');
  assert.match(shop,/商人出价/,'出售窗商人出价区');
  assert.match(shop,/你的出价/,'出售窗你的出价区');
  assert.doesNotMatch(shop,/Ctrl \+ 左键把行囊物品放进来|✅|❌/,'出售减文字无说明无 emoji');
  assert.equal((shop.match(/shop-lattice-empty/g)||[]).length,120,'上下各 12×5 格阵');
  assert.match(shop,/接受/);assert.match(shop,/取消/);
  const staged=shopPageView(s,{tab:'sell',filters:{attr:'all',query:''},
    stagedItemIds:[generateItem(s,40,'rare','body')].map(i=>{s.inventory.push(i);return i.id;})});
  assert.match(staged,/grid-column:span 2;grid-row:span 3/,'2x3 占格跨格不只占一格');
  const guide=shopPageView(s,{tab:'guide',filters:{attr:'all',query:''}});
  assert.match(guide,/shop-recipe-grid/);
  assert.doesNotMatch(guide,/shop-recipe-name|shop-exchange-group/,'配方说明只图标悬浮无多字');
  const craft=render(s,{hideStash:true});
  assert.doesNotMatch(craft,/shopbag-toggle|shopbag-spacer/);
});

test('商店独立页导航，只能行囊出售',()=>{
  assert.doesNotMatch(app,/shop-dialog|shop-open|openShop|closeShop/);
  assert.match(app,/\['shop','gem','商人商店'\]/,'导航有商店独立页');
  assert.match(app,/case 'shop-tab':/);
  assert.match(app,/case 'shop-exchange':/);
  assert.match(app,/case 'shopbag-add-page':/);
  assert.match(app,/DROP_ZONE_KINDS=\{shop:\['item','flask'\]/,'柜台只收装备/药剂');
  assert.match(app,/zone!=='shop'\|\|d\.from==='bag'\|\|d\.from==='shop'/,'柜台只收行囊来源');
  assert.match(app,/只能从行囊出售，仓库\/已装备的先取出或卸下/);
  const s=createGame('ranger',44);
  const inBag=generateItem(s,20,'rare','helmet');s.inventory.push(inBag);
  assert.equal(sellPreview(s,inBag.id).ok,true,'行囊可售');
  const inStash=generateItem(s,20,'rare','boots');s.stash.push(inStash);
  assert.equal(sellPreview(s,inStash.id).ok,false,'仓库不可售');
  assert.equal(perform(s,'shop-sell',{id:inStash.id}).ok,false);
  assert.equal(sellPreview(s,s.equipment.weapon.id).ok,false,'已装备不可售');
  // 详情弹窗：仓库物品无出售按钮，行囊物品有。
  const stashDetail=itemDetail(s,inStash,undefined,String,{detail:true});
  assert.doesNotMatch(stashDetail.actions,/data-action="salvage"/);
  const bagDetail=itemDetail(s,inBag,undefined,String,{detail:true});
  assert.match(bagDetail.actions,/data-action="salvage"/);
});

test('行囊容量随页数走：8 页 192 件，加页 +24，满后加页可继续拾取',()=>{
  const s=createGame('ranger',45);
  assert.equal(bagItemLimit(s),192,'8 页 × 24 件/页（旧 4 页 96 件口径）');
  assert.equal(s.inventoryLimit,192,'建角同步上限');
  assert.equal(effectiveBagLimit(s),192);
  // Fill the bag to the 8-page limit with 1x1 rings.
  const ring=id=>({id,slot:'ring1',name:id,rarity:'normal',level:1});
  for(let i=0;i<192;i++)s.inventory.push(ring('fill-'+i));
  const extra=ring('extra');extra.pos={page:0,x:0,y:0};s.stash.push(extra);
  assert.equal(moveItem(s,'extra','bag',{page:8,x:0,y:0}).ok,false,'192 件已满，取出被拒');
  assert.equal(addGridPage(s,'bag').pages,9);
  assert.equal(s.inventoryLimit,216,'加页同步上限 +24');
  assert.equal(effectiveBagLimit(s),216);
  assert.equal(moveItem(s,'extra','bag',{page:8,x:0,y:0}).ok,true,'加页后新页可拾取');
  assert.equal(s.inventory.length,193);
});

test('超过旧 96 件上限的行囊可存读，旧存档上限按页数刷新',()=>{
  const s=createGame('ranger',46);
  for(let i=0;i<120;i++)s.inventory.push(generateItem(s,1,'normal','boots'));
  const raw=JSON.parse(serializeGame(s));
  raw.inventoryLimit=96;          // 修复前存档的旧上限
  raw.gridPages={bag:9,stash:8};  // 玩家已加过一页
  const loaded=deserializeGame(JSON.stringify(raw));
  assert.equal(loaded.inventory.length,120,'120 件不再被旧 96 校验拒绝');
  assert.equal(loaded.inventoryLimit,216,'读档按 9 页刷新上限');
  assert.equal(effectiveBagLimit(loaded),216);
});

test('出售窗已放入装备/药剂从左行囊消失，取消返回',()=>{
  // renderShop must exclude staged ids from the left bag lists.
  assert.match(app,/filteredBagFlasks\(\)\.filter\(f=>!stagedFlasks\.has\(f\.id\)\)/,
    '已放入药剂不进左行囊');
  assert.match(app,/filteredInventoryItems\(\)\.filter\(i=>!stagedItems\.has\(i\.id\)\)/,
    '已放入装备不进左行囊');
  assert.match(app,/case 'shop-sell-return':\s*\n\s*stagedItemIds=\[\];stagedFlaskIds=\[\]/,
    '取消清空放入列表，物品返回行囊');
  const s=createGame('ranger',47);
  const item=generateItem(s,20,'rare','body');s.inventory.push(item);
  const flask={id:'staged-flask',name:'生命药剂',baseId:'life-medium',
    rarity:'normal',level:1,quality:0,affixes:[]};
  s.flaskBag.push(flask);
  const left=(stagedIds,stagedFlaskIds)=>wardrobe(s,filters,
    bagItems(s,filters).filter(i=>!stagedIds.includes(i.id)),
    {esc:String,icon:()=>'',slotIcon:()=>'',flaskRow:'',
     flasks:s.flaskBag.filter(f=>!stagedFlaskIds.includes(f.id)),
     flaskCell:f=>`<span data-bag-flask="${f.id}"></span>`,
     flaskCount:1,hideStash:true});
  const stagedHtml=left([item.id],[flask.id]);
  assert.doesNotMatch(stagedHtml,new RegExp(`data-id="${item.id}"`),
    '放入后左行囊无该装备');
  assert.doesNotMatch(stagedHtml,/data-bag-flask="staged-flask"/,
    '放入后左行囊无该药剂');
  const returnedHtml=left([],[]);
  assert.match(returnedHtml,new RegExp(`data-id="${item.id}"`),
    '取消后装备返回行囊');
  assert.match(returnedHtml,/data-bag-flask="staged-flask"/,
    '取消后药剂返回行囊');
  // Accept still sells for real.
  assert.ok(perform(s,'shop-sell-staged',
    {itemIds:[item.id],flaskIds:[flask.id]}).ok);
  assert.ok(!s.inventory.some(i=>i.id===item.id),'接受后装备真出售');
  assert.ok(!s.flaskBag.some(f=>f.id===flask.id),'接受后药剂真出售');
});
